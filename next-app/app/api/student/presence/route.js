import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

const VALID_PLATFORMS = new Set(['web', 'android', 'ios', 'mobile']);
const VALID_ACTIVITIES = new Set([
    'browsing',
    'course',
    'video',
    'pdf',
    'enotes',
    'exam',
    'exam_review',
    'daily_mcq'
]);

const cleanStr = (val, maxLen = 200) => {
    if (val === null || val === undefined) return null;
    const s = String(val).trim();
    return s ? s.slice(0, maxLen) : null;
};

const toIntOrNull = (val) => {
    if (val === null || val === undefined || val === '') return null;
    const n = parseInt(val, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * POST /api/student/presence
 * Lightweight single-row-per-student UPSERT for live activity tracking.
 * Also supports offline beacon (`{ offline: true }`) to mark the user as just left.
 */
export async function POST(request) {
    try {
        const auth = await getAuthenticatedUser();
        if (!auth.isAuthenticated || !auth.member) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        let body = {};
        try {
            body = await request.json();
        } catch {
            return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
        }

        const memberId = auth.member.id;
        const instituteId = BigInt(auth.member.institute_id || body.instituteId || 10);

        if (body.offline === true) {
            await prisma.$executeRawUnsafe(
                `UPDATE public.member_live_activity
                 SET last_seen_at = NOW() - INTERVAL '3 minutes'
                 WHERE member_id = $1`,
                memberId
            );
            return NextResponse.json({ success: true, offline: true });
        }

        const rawPlatform = String(body.platform || 'web').toLowerCase();
        const platform = VALID_PLATFORMS.has(rawPlatform) ? rawPlatform : 'web';

        const rawActivity = String(body.activityType || 'browsing').toLowerCase();
        let activityType = VALID_ACTIVITIES.has(rawActivity) ? rawActivity : 'browsing';

        let courseId = toIntOrNull(body.courseId);
        let courseTitle = cleanStr(body.courseTitle, 255);
        let chapterId = toIntOrNull(body.chapterId);
        let chapterTitle = cleanStr(body.chapterTitle, 255);
        const contentId = toIntOrNull(body.contentId);
        let contentTitle = cleanStr(body.contentTitle, 255);
        const examId = toIntOrNull(body.examId);
        let examTitle = cleanStr(body.examTitle, 255);
        const screenPath = cleanStr(body.screenPath, 255);

        // Enrich missing titles cleanly via single indexed lookups when only IDs are known
        if (contentId && (!contentTitle || !courseId || !courseTitle || !chapterId)) {
            const contentRow = await prisma.chapter_contents.findUnique({
                where: { id: contentId },
                select: {
                    title: true,
                    type: true,
                    chapter_id: true,
                    chapters: {
                        select: {
                            id: true,
                            name: true,
                            course_id: true,
                            courses: { select: { id: true, title: true } }
                        }
                    }
                }
            });

            if (contentRow) {
                contentTitle = contentTitle || cleanStr(contentRow.title, 255);
                if (rawActivity === 'browsing' && contentRow.type) {
                    const rawType = String(contentRow.type).toLowerCase();
                    const mapped = rawType === 'ebooklet' ? 'enotes' : rawType === 'file' ? 'pdf' : rawType;
                    if (VALID_ACTIVITIES.has(mapped)) activityType = mapped;
                }
                chapterId = chapterId || contentRow.chapter_id || contentRow.chapters?.id || null;
                chapterTitle = chapterTitle || cleanStr(contentRow.chapters?.name, 255);
                courseId = courseId || contentRow.chapters?.course_id || contentRow.chapters?.courses?.id || null;
                courseTitle = courseTitle || cleanStr(contentRow.chapters?.courses?.title, 255);
            }
        }

        if (chapterId && (!chapterTitle || !courseId || !courseTitle)) {
            const chRow = await prisma.chapters.findUnique({
                where: { id: chapterId },
                select: {
                    name: true,
                    course_id: true,
                    courses: { select: { id: true, title: true } }
                }
            });
            if (chRow) {
                chapterTitle = chapterTitle || cleanStr(chRow.name, 255);
                courseId = courseId || chRow.course_id || chRow.courses?.id || null;
                courseTitle = courseTitle || cleanStr(chRow.courses?.title, 255);
            }
        }

        if (courseId && !courseTitle) {
            const courseRow = await prisma.courses.findUnique({
                where: { id: courseId },
                select: { title: true }
            });
            if (courseRow) {
                courseTitle = cleanStr(courseRow.title, 255);
            }
        }

        if (examId && !examTitle) {
            const examRow = await prisma.exams.findUnique({
                where: { id: examId },
                select: { title: true }
            });
            if (examRow) {
                examTitle = cleanStr(examRow.title, 255);
            }
        }

        await prisma.$executeRawUnsafe(
            `INSERT INTO public.member_live_activity (
                member_id, institute_id, platform, activity_type,
                course_id, course_title, chapter_id, chapter_title,
                content_id, content_title, exam_id, exam_title,
                screen_path, session_started_at, last_seen_at
            ) VALUES (
                $1, $2, $3, $4,
                $5, $6, $7, $8,
                $9, $10, $11, $12,
                $13, NOW(), NOW()
            )
            ON CONFLICT (member_id) DO UPDATE SET
                institute_id = EXCLUDED.institute_id,
                platform = EXCLUDED.platform,
                activity_type = EXCLUDED.activity_type,
                course_id = EXCLUDED.course_id,
                course_title = EXCLUDED.course_title,
                chapter_id = EXCLUDED.chapter_id,
                chapter_title = EXCLUDED.chapter_title,
                content_id = EXCLUDED.content_id,
                content_title = EXCLUDED.content_title,
                exam_id = EXCLUDED.exam_id,
                exam_title = EXCLUDED.exam_title,
                screen_path = EXCLUDED.screen_path,
                session_started_at = CASE
                    WHEN public.member_live_activity.last_seen_at < NOW() - INTERVAL '5 minutes'
                      OR public.member_live_activity.activity_type IS DISTINCT FROM EXCLUDED.activity_type
                      OR public.member_live_activity.course_id IS DISTINCT FROM EXCLUDED.course_id
                      OR public.member_live_activity.content_id IS DISTINCT FROM EXCLUDED.content_id
                      OR public.member_live_activity.exam_id IS DISTINCT FROM EXCLUDED.exam_id
                    THEN NOW()
                    ELSE public.member_live_activity.session_started_at
                END,
                last_seen_at = NOW()`,
            memberId,
            instituteId,
            platform,
            activityType,
            courseId,
            courseTitle,
            chapterId,
            chapterTitle,
            contentId,
            contentTitle,
            examId,
            examTitle,
            screenPath
        );

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Presence POST error:', error);
        return NextResponse.json({ error: error.message || 'Internal error' }, { status: 500 });
    }
}
