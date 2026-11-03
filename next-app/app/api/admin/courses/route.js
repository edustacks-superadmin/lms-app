import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const page = parseInt(searchParams.get('page') || '1');
        const limit = parseInt(searchParams.get('limit') || '10');
        const search = searchParams.get('search') || searchParams.get('q') || '';
        const instituteId = searchParams.get('institute_id');
        const tagsParam = searchParams.get('tags'); // comma-separated tag IDs
        const archivedParam = searchParams.get('archived'); // 'true', 'false', or 'all'

        console.log(`API/courses: Search term: '${search}', Institute: ${instituteId}, Tags: ${tagsParam}, Archived: ${archivedParam}`);

        if (!instituteId) {
            return NextResponse.json({ error: 'Institute ID is required' }, { status: 400 });
        }

        const from = (page - 1) * limit;
        const to = from + limit - 1;

        // If tags filter is provided, first find course IDs that have those tags
        let filteredCourseIds = null;
        if (tagsParam) {
            const tagIds = tagsParam.split(',').map(id => parseInt(id)).filter(id => !isNaN(id));
            if (tagIds.length > 0) {
                const { data: taggedCourses, error: tagError } = await supabaseAdmin
                    .from('course_tags')
                    .select('course_id')
                    .in('tag_id', tagIds);

                if (tagError) {
                    console.error('Error fetching tagged courses:', tagError);
                } else {
                    // Get unique course IDs that have any of the selected tags
                    filteredCourseIds = [...new Set(taggedCourses.map(tc => tc.course_id))];
                    console.log(`API/courses: Found ${filteredCourseIds.length} courses with selected tags`);
                }
            }
        }

        let query = supabaseAdmin
            .from('courses')
            .select('*, chapters(count), enrollments(count)', { count: 'exact' })
            .eq('institute_id', instituteId);

        // Apply archived filter
        // Default: show only non-archived courses
        // archived=true: show only archived courses
        // archived=all: show all courses regardless of archived status
        if (archivedParam === 'true') {
            query = query.eq('is_archived', true);
        } else if (archivedParam !== 'all') {
            // Default: show only non-archived (or where is_archived is null for backward compatibility)
            query = query.or('is_archived.is.null,is_archived.eq.false');
        }

        // Apply access / visibility filter (Free vs Private)
        const accessParam = searchParams.get('access') || searchParams.get('access_type');
        if (accessParam === 'free' || accessParam === 'public') {
            query = query.eq('is_public', true);
        } else if (accessParam === 'private') {
            query = query.or('is_public.is.null,is_public.eq.false');
        }

        // Apply tag filter if provided
        if (filteredCourseIds !== null) {
            if (filteredCourseIds.length === 0) {
                // No courses match the tag filter, return empty result
                return NextResponse.json({
                    data: [],
                    count: 0,
                    page,
                    totalPages: 0
                });
            }
            query = query.in('id', filteredCourseIds);
        }

        // Apply Search
        if (search) {
            const cleanSearch = search.trim();
            if (cleanSearch) {
                // In PostgREST .or() syntax, parentheses (), commas, and colons are syntax operators.
                // Wrapping the pattern in double quotes ensures PostgREST treats them as literal characters.
                const escapedSearch = cleanSearch.replace(/"/g, '\\"');
                query = query.or(`title.ilike."%${escapedSearch}%",description.ilike."%${escapedSearch}%"`);
            }
        }

        // Apply Pagination & Ordering
        // Order by 'order' field first (for drag-drop), then by created_at descending
        query = query
            .order('order', { ascending: true })
            .order('created_at', { ascending: false })
            .range(from, to);

        const { data, error, count } = await query;

        if (error) {
            console.error('Error fetching courses:', error);
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        // Fetch tags, direct enrollments, and batch associations to calculate true learner count
        let enrichedData = data || [];
        if (enrichedData.length > 0) {
            const courseIds = enrichedData.map(c => c.id);

            const [tagsRes, directRes, batchCoursesRes] = await Promise.all([
                supabaseAdmin
                    .from('course_tags')
                    .select('course_id, tag_id')
                    .in('course_id', courseIds),
                supabaseAdmin
                    .from('enrollments')
                    .select('course_id, member_id')
                    .in('course_id', courseIds),
                supabaseAdmin
                    .from('batch_courses')
                    .select('course_id, batch_id')
                    .in('course_id', courseIds)
            ]);

            const tagsData = tagsRes.data || [];
            const directEnrollments = directRes.data || [];
            const batchCourses = batchCoursesRes.data || [];

            // Build tags map
            const tagsMap = {};
            tagsData.forEach(item => {
                if (!tagsMap[item.course_id]) {
                    tagsMap[item.course_id] = [];
                }
                tagsMap[item.course_id].push({ tag_id: item.tag_id });
            });

            // Collect batch IDs associated with each course
            const courseBatchMap = {};
            const allBatchIds = new Set();

            batchCourses.forEach(bc => {
                if (!courseBatchMap[bc.course_id]) courseBatchMap[bc.course_id] = new Set();
                courseBatchMap[bc.course_id].add(bc.batch_id);
                allBatchIds.add(bc.batch_id);
            });

            enrichedData.forEach(c => {
                if (Array.isArray(c.allowed_batches)) {
                    c.allowed_batches.forEach(bId => {
                        if (!courseBatchMap[c.id]) courseBatchMap[c.id] = new Set();
                        courseBatchMap[c.id].add(bId);
                        allBatchIds.add(bId);
                    });
                }
            });

            // Fetch batch members for all gathered batches
            const batchMembersMap = {};
            if (allBatchIds.size > 0) {
                const { data: batchMembers } = await supabaseAdmin
                    .from('batch_members')
                    .select('batch_id, member_id')
                    .in('batch_id', Array.from(allBatchIds));

                batchMembers?.forEach(bm => {
                    if (!batchMembersMap[bm.batch_id]) batchMembersMap[bm.batch_id] = new Set();
                    batchMembersMap[bm.batch_id].add(bm.member_id);
                });
            }

            // Map direct enrollments
            const directEnrollmentsMap = {};
            directEnrollments.forEach(de => {
                if (!directEnrollmentsMap[de.course_id]) directEnrollmentsMap[de.course_id] = new Set();
                directEnrollmentsMap[de.course_id].add(de.member_id);
            });

            // Calculate total unique learners per course
            const courseLearnersMap = {};
            courseIds.forEach(cId => {
                const uniqueLearners = new Set(directEnrollmentsMap[cId] || []);
                const batches = courseBatchMap[cId] || new Set();
                batches.forEach(bId => {
                    const members = batchMembersMap[bId] || new Set();
                    members.forEach(m => uniqueLearners.add(m));
                });
                courseLearnersMap[cId] = uniqueLearners.size;
            });

            // Merge tags and counts into course data
            enrichedData = enrichedData.map(course => {
                const learnerCount = courseLearnersMap[course.id] || 0;
                return {
                    ...course,
                    course_tags: tagsMap[course.id] || [],
                    chapters_count: course.chapters ? course.chapters[0]?.count : 0,
                    learners: learnerCount,
                    enrollments_count: learnerCount
                };
            });
        }

        return NextResponse.json({
            data: enrichedData,
            count,
            page,
            totalPages: Math.ceil(count / limit)
        });

    } catch (error) {
        console.error('API Error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
