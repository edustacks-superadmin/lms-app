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

        // Parallelize the queries for performance
        const [
            { count: totalCourses, error: totalError },
            { count: activeCourses, error: activeError },
            { count: archivedCourses, error: archivedError }
        ] = await Promise.all([
            // Total Courses
            supabaseAdmin
                .from('courses')
                .select('*', { count: 'exact', head: true })
                .eq('institute_id', instituteId),

            // Active Courses
            supabaseAdmin
                .from('courses')
                .select('*', { count: 'exact', head: true })
                .eq('institute_id', instituteId)
                .or('is_archived.is.null,is_archived.eq.false'),

            // Archived Courses
            supabaseAdmin
                .from('courses')
                .select('*', { count: 'exact', head: true })
                .eq('institute_id', instituteId)
                .eq('is_archived', true)
        ]);

        if (totalError || activeError || archivedError) {
            console.error('Error fetching stats:', totalError || activeError || archivedError);
        }

        // Count unique learners across courses in this institute (via direct enrollments and batch assignments)
        let totalLearnersCount = 0;
        try {
            const [directRes, batchCoursesRes] = await Promise.all([
                supabaseAdmin
                    .from('enrollments')
                    .select('member_id, courses!inner(institute_id)')
                    .eq('courses.institute_id', instituteId),
                supabaseAdmin
                    .from('batch_courses')
                    .select('batch_id, courses!inner(institute_id)')
                    .eq('courses.institute_id', instituteId)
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

        return NextResponse.json({
            totalCourses: totalCourses || 0,
            activeCourses: activeCourses || 0,
            archivedCourses: archivedCourses || 0,
            totalLearners: totalLearnersCount || 0
        });

    } catch (error) {
        console.error('API Error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
