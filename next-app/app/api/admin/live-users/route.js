import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

const LIVE_THRESHOLD_SECONDS = 120; // <= 2 minutes ago = actively live now

/**
 * GET /api/admin/live-users
 * Returns live and recently active users along with their current course/content/exam.
 */
export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const instituteIdParam = searchParams.get('instituteId');
        const windowMinutes = Math.min(Math.max(parseInt(searchParams.get('windowMinutes') || '15', 10) || 15, 2), 1440);
        const activityFilter = (searchParams.get('activityType') || 'all').toLowerCase();
        const platformFilter = (searchParams.get('platform') || 'all').toLowerCase();
        const roleFilter = (searchParams.get('roleFilter') || 'students').toLowerCase();
        const statusFilter = (searchParams.get('status') || 'all').toLowerCase(); // 'all' | 'live' | 'recent'
        const courseIdFilter = searchParams.get('courseId') ? parseInt(searchParams.get('courseId'), 10) : null;
        const search = (searchParams.get('search') || '').trim().toLowerCase();

        if (!instituteIdParam) {
            return NextResponse.json({
                success: true,
                summary: {
                    liveNowCount: 0,
                    recentCount: 0,
                    webLiveCount: 0,
                    mobileLiveCount: 0,
                    activityBreakdown: {},
                    topCourses: []
                },
                courses: [],
                users: []
            });
        }

        const instituteId = BigInt(parseInt(instituteIdParam, 10));
        const cutoffDate = new Date(Date.now() - windowMinutes * 60 * 1000);

        const rows = await prisma.member_live_activity.findMany({
            where: {
                institute_id: instituteId,
                last_seen_at: { gte: cutoffDate }
            },
            include: {
                member: {
                    select: {
                        id: true,
                        first_name: true,
                        last_name: true,
                        display_name: true,
                        email: true,
                        phone_number: true,
                        photo_url: true,
                        role: true
                    }
                }
            },
            orderBy: { last_seen_at: 'desc' },
            take: 500
        });

        const nowMs = Date.now();

        // Role filtering before computing summary counts so admin noise doesn't skew student metrics
        const roleFilteredRows = rows.filter((row) => {
            const role = String(row.member?.role || 'student').toLowerCase();
            if (roleFilter === 'students') return role === 'student';
            return true;
        });

        // Build summary and course dropdown across the active window
        let liveNowCount = 0;
        let recentCount = 0;
        let webLiveCount = 0;
        let mobileLiveCount = 0;
        const activityBreakdown = {};
        const courseCountsMap = new Map();

        const normalizedUsers = roleFilteredRows.map((row) => {
            const lastSeenMs = new Date(row.last_seen_at).getTime();
            const startedMs = new Date(row.session_started_at).getTime();
            const secondsAgo = Math.max(0, Math.floor((nowMs - lastSeenMs) / 1000));
            const durationSeconds = Math.max(0, Math.floor((lastSeenMs - startedMs) / 1000));
            const isLive = secondsAgo <= LIVE_THRESHOLD_SECONDS;

            if (isLive) {
                liveNowCount += 1;
                if (row.platform === 'web') webLiveCount += 1;
                else mobileLiveCount += 1;

                const act = row.activity_type || 'browsing';
                activityBreakdown[act] = (activityBreakdown[act] || 0) + 1;
            } else {
                recentCount += 1;
            }

            if (row.course_id && row.course_title) {
                const existing = courseCountsMap.get(row.course_id) || {
                    courseId: row.course_id,
                    courseTitle: row.course_title,
                    liveCount: 0,
                    totalCount: 0
                };
                existing.totalCount += 1;
                if (isLive) existing.liveCount += 1;
                courseCountsMap.set(row.course_id, existing);
            }

            const fullName = [row.member?.first_name, row.member?.last_name]
                .filter(Boolean)
                .join(' ')
                .trim() || row.member?.display_name || row.member?.email?.split('@')[0] || `Member #${row.member_id}`;

            return {
                memberId: row.member_id,
                isLive,
                secondsAgo,
                durationSeconds,
                platform: row.platform,
                activityType: row.activity_type,
                courseId: row.course_id,
                courseTitle: row.course_title,
                chapterId: row.chapter_id,
                chapterTitle: row.chapter_title,
                contentId: row.content_id,
                contentTitle: row.content_title,
                examId: row.exam_id,
                examTitle: row.exam_title,
                screenPath: row.screen_path,
                sessionStartedAt: row.session_started_at,
                lastSeenAt: row.last_seen_at,
                member: {
                    id: row.member?.id || row.member_id,
                    name: fullName,
                    email: row.member?.email || '',
                    phone: row.member?.phone_number || '',
                    photoUrl: row.member?.photo_url || null,
                    role: row.member?.role || 'student'
                }
            };
        });

        const activeCourses = Array.from(courseCountsMap.values()).sort(
            (a, b) => b.liveCount - a.liveCount || b.totalCount - a.totalCount
        );

        // Apply UI filters to user table list
        const filteredUsers = normalizedUsers.filter((u) => {
            if (statusFilter === 'live' && !u.isLive) return false;
            if (statusFilter === 'recent' && u.isLive) return false;
            if (activityFilter !== 'all' && u.activityType !== activityFilter) return false;
            if (platformFilter === 'web' && u.platform !== 'web') return false;
            if (platformFilter === 'mobile' && u.platform === 'web') return false;
            if (courseIdFilter && u.courseId !== courseIdFilter) return false;

            if (search) {
                const haystack = [
                    u.member.name,
                    u.member.email,
                    u.member.phone,
                    u.courseTitle,
                    u.chapterTitle,
                    u.contentTitle,
                    u.examTitle
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                if (!haystack.includes(search)) return false;
            }
            return true;
        });

        return NextResponse.json({
            success: true,
            liveThresholdSeconds: LIVE_THRESHOLD_SECONDS,
            windowMinutes,
            summary: {
                liveNowCount,
                recentCount,
                webLiveCount,
                mobileLiveCount,
                activityBreakdown,
                topCourses: activeCourses.slice(0, 6)
            },
            courses: activeCourses,
            users: filteredUsers
        });
    } catch (error) {
        console.error('Admin Live Users GET error:', error);
        return NextResponse.json({ error: error.message || 'Failed to fetch live users' }, { status: 500 });
    }
}
