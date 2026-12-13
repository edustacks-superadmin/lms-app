import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const instituteId = searchParams.get('institute_id');

        if (!instituteId) {
            return NextResponse.json({ error: 'Institute ID is required' }, { status: 400 });
        }

        // Fetch all course IDs and archive status in one lightweight query
        const { data: coursesList, error: coursesError } = await supabaseAdmin
            .from('courses')
            .select('id, is_archived')
            .eq('institute_id', instituteId);

        if (coursesError) {
            console.error('Error fetching course stats:', coursesError);
            return NextResponse.json({ error: coursesError.message }, { status: 500 });
        }

        const allCourses = coursesList || [];
        const totalCourses = allCourses.length;
        const archivedCourses = allCourses.filter(c => c.is_archived === true).length;
        const activeCourses = totalCourses - archivedCourses;
        const courseIds = allCourses.map(c => c.id);

        // Count unique learners across courses in this institute (via direct enrollments and batch assignments)
        let totalLearnersCount = 0;
        if (courseIds.length > 0) {
            try {
                const [directRes, batchCoursesRes] = await Promise.all([
                    supabaseAdmin
                        .from('enrollments')
                        .select('member_id')
                        .in('course_id', courseIds),
                    supabaseAdmin
                        .from('batch_courses')
                        .select('batch_id')
                        .in('course_id', courseIds)
                ]);

                const uniqueLearnerIds = new Set();
                (directRes.data || []).forEach(e => {
                    if (e.member_id) uniqueLearnerIds.add(e.member_id);
                });

                const batchIds = [...new Set((batchCoursesRes.data || []).map(bc => bc.batch_id))];
                if (batchIds.length > 0) {
                    const { data: batchMembers } = await supabaseAdmin
                        .from('batch_members')
                        .select('member_id')
                        .in('batch_id', batchIds);

                    (batchMembers || []).forEach(bm => {
                        if (bm.member_id) uniqueLearnerIds.add(bm.member_id);
                    });
                }

                totalLearnersCount = uniqueLearnerIds.size;
            } catch (e) {
                console.error('Error calculating total learners:', e);
            }
        }

        return NextResponse.json(
            {
                totalCourses,
                activeCourses,
                archivedCourses,
                totalLearners: totalLearnersCount || 0
            },
            {
                headers: {
                    'Cache-Control': 'private, max-age=30, stale-while-revalidate=60'
                }
            }
        );

    } catch (error) {
        console.error('API Error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
