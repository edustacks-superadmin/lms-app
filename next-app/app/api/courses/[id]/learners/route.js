import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(req, { params }) {
    try {
        const { id } = await params;
        const courseId = parseInt(id);

        if (isNaN(courseId)) {
            return NextResponse.json({ error: 'Invalid course ID' }, { status: 400 });
        }

        // 1. Fetch direct enrollments
        const directEnrollments = await prisma.enrollments.findMany({
            where: { course_id: courseId },
            orderBy: { enrolled_at: 'desc' }
        });

        // 2. Fetch batches associated with this course
        const batchCourses = await prisma.batch_courses.findMany({
            where: { course_id: courseId }
        });
        const batchIds = batchCourses.map(bc => bc.batch_id);

        const course = await prisma.courses.findUnique({
            where: { id: courseId },
            select: { allowed_batches: true }
        });
        if (Array.isArray(course?.allowed_batches)) {
            course.allowed_batches.forEach(bId => {
                if (!batchIds.includes(bId)) batchIds.push(bId);
            });
        }

        let batchMembers = [];
        if (batchIds.length > 0) {
            batchMembers = await prisma.batch_members.findMany({
                where: { batch_id: { in: batchIds } },
                select: { member_id: true, created_at: true }
            });
        }

        // Map unique members and their join dates
        const memberMap = new Map();

        directEnrollments.forEach(e => {
            if (e.member_id) {
                memberMap.set(e.member_id, {
                    enrollment_id: e.id,
                    joined_at: e.enrolled_at || e.last_accessed_at,
                    status: e.status || 'active'
                });
            }
        });

        batchMembers.forEach(bm => {
            if (bm.member_id && !memberMap.has(bm.member_id)) {
                memberMap.set(bm.member_id, {
                    enrollment_id: `bm-${bm.member_id}`,
                    joined_at: bm.created_at,
                    status: 'active'
                });
            }
        });

        const memberIds = Array.from(memberMap.keys());
        if (memberIds.length === 0) {
            return NextResponse.json([]);
        }

        // 3. Fetch student details (Members)
        const students = await prisma.members.findMany({
            where: { id: { in: memberIds } },
            select: {
                id: true,
                auth_user_id: true,
                first_name: true,
                last_name: true,
                display_name: true,
                email: true,
                photo_url: true,
                phone_number: true
            }
        });

        // 4. Get course chapters and content stats
        const chapters = await prisma.chapters.findMany({
            where: { course_id: courseId },
            select: { id: true }
        });
        const chapterIds = chapters.map(c => c.id);

        let totalContent = 0;
        let totalExams = 0;
        let examIds = [];

        if (chapterIds.length > 0) {
            const contents = await prisma.chapter_contents.findMany({
                where: { chapter_id: { in: chapterIds } },
                select: { id: true, type: true, exam_id: true }
            });
            totalContent = contents.length;
            totalExams = contents.filter(c => c.type === 'exam').length;
            examIds = contents.filter(c => c.type === 'exam' && c.exam_id).map(c => c.exam_id);
        }

        // 5. Get exam attempts for students in this course
        const examAttempts = examIds.length > 0 ? await prisma.exam_attempts.findMany({
            where: {
                member_id: { in: memberIds },
                exam_id: { in: examIds }
            },
            select: {
                member_id: true,
                exam_id: true
            }
        }) : [];

        // Group exam attempts by student
        const examsByStudent = {};
        examAttempts.forEach(attempt => {
            if (!examsByStudent[attempt.member_id]) {
                examsByStudent[attempt.member_id] = new Set();
            }
            examsByStudent[attempt.member_id].add(attempt.exam_id);
        });

        // 6. Merge Data
        const learnerData = memberIds.map(mId => {
            const info = memberMap.get(mId) || {};
            const student = students.find(s => s.id === mId);
            const studentExams = examsByStudent[mId];
            const examsCompleted = studentExams ? studentExams.size : 0;

            const progressPercent = totalExams > 0
                ? Math.min(100, Math.round((examsCompleted / totalExams) * 100))
                : 0;

            return {
                enrollment_id: info.enrollment_id,
                joined_at: info.joined_at,
                status: info.status || 'active',
                progress: progressPercent,
                exams_completed: examsCompleted,
                total_exams: totalExams,
                attachments_viewed: examsCompleted,
                total_attachments: totalContent,
                student: student || {
                    id: mId,
                    display_name: 'Student #' + mId,
                    email: `user-${mId}@example.com`
                }
            };
        });

        return NextResponse.json(learnerData);

    } catch (error) {
        console.error('Error fetching learners:', error);
        return NextResponse.json({ error: 'Internal Server Error', details: error.message }, { status: 500 });
    }
}
