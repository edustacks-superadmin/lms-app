import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const status = searchParams.get('status') || 'running';
        const page = parseInt(searchParams.get('page')) || 1;
        const search = searchParams.get('search') || searchParams.get('q') || '';
        const instituteId = searchParams.get('instituteId');
        const pageSize = 20;

        const from = (page - 1) * pageSize;
        const to = from + pageSize - 1;

        const courseId = searchParams.get('courseId');

        // Fetch paginated exams first without heavy nested joins (avoids statement timeout on 3,400+ rows)
        let query = supabaseAdmin
            .from('exams')
            .select('*', { count: 'exact' });

        // Apply search filter if provided
        if (search) {
            query = query.ilike('title', `%${search.trim()}%`);
        }

        // Filter by status based on dates
        const now = new Date().toISOString();

        // Filter by institute
        if (instituteId) {
            query = query.eq('institute_id', instituteId);
        }

        // Filter by course - check all sources (direct course_id, course_exams join, and chapter_contents)
        if (courseId) {
            const courseExamIds = new Set();
            
            // 1. Direct course_id on exams
            const { data: directMatches } = await supabaseAdmin
                .from('exams')
                .select('id')
                .eq('course_id', courseId);
            if (directMatches) directMatches.forEach(m => courseExamIds.add(m.id));

            // 2. course_exams join table
            const { data: ceMatches } = await supabaseAdmin
                .from('course_exams')
                .select('exam_id')
                .eq('course_id', courseId);
            if (ceMatches) ceMatches.forEach(m => courseExamIds.add(m.exam_id));

            // 3. Via chapters -> chapter_contents
            const { data: chapterMatches } = await supabaseAdmin
                .from('chapters')
                .select('id')
                .eq('course_id', courseId);
            if (chapterMatches && chapterMatches.length > 0) {
                const chapterIds = chapterMatches.map(c => c.id);
                const { data: ccMatches } = await supabaseAdmin
                    .from('chapter_contents')
                    .select('exam_id')
                    .in('chapter_id', chapterIds)
                    .eq('type', 'exam')
                    .not('exam_id', 'is', null);
                if (ccMatches) ccMatches.forEach(m => courseExamIds.add(m.exam_id));
            }

            const validCourseExamIds = Array.from(courseExamIds);
            if (validCourseExamIds.length === 0) {
                return NextResponse.json({
                    exams: [],
                    pagination: {
                        currentPage: 1, pageSize, totalCount: 0, totalPages: 0, hasNext: false, hasPrev: false
                    }
                });
            }
            query = query.in('id', validCourseExamIds);
        }

        // Filter by tags
        const tagIds = searchParams.get('tags');
        if (tagIds) {
            const tagsArray = tagIds.split(',');
            const { data: tagMatches, error: tagError } = await supabaseAdmin
                .from('exam_tags')
                .select('exam_id')
                .in('tag_id', tagsArray);

            if (!tagError && tagMatches) {
                const validExamIds = tagMatches.map(t => t.exam_id);
                if (validExamIds.length === 0) {
                    return NextResponse.json({
                        exams: [],
                        pagination: {
                            currentPage: 1, pageSize, totalCount: 0, totalPages: 0, hasNext: false, hasPrev: false
                        }
                    });
                }
                query = query.in('id', validExamIds);
            }
        }

        if (status === 'running') {
            query = query
                .or(`start_date.lte.${now},start_date.is.null`)
                .or(`end_date.gte.${now},end_date.is.null`);
        } else if (status === 'upcoming') {
            query = query.gt('start_date', now);
        } else if (status === 'completed') {
            query = query
                .not('end_date', 'is', null)
                .lt('end_date', now);
        }

        // Apply pagination and ordering
        const { data: rawExams, error, count } = await query
            .range(from, to)
            .order('start_date', { ascending: false, nullsFirst: false })
            .order('created_at', { ascending: false });

        if (error) {
            console.error('Database error:', error);
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        const examIds = (rawExams || []).map(e => e.id);
        const directCourseIds = [...new Set((rawExams || []).map(e => e.course_id).filter(Boolean))];

        // Fetch course relations and attempt counts only for the current page's 20 exams
        const [ceRes, directCoursesRes, ccRes, countsRes] = examIds.length > 0
            ? await Promise.all([
                supabaseAdmin
                    .from('course_exams')
                    .select('exam_id, courses(id, title)')
                    .in('exam_id', examIds),
                directCourseIds.length > 0
                    ? supabaseAdmin
                        .from('courses')
                        .select('id, title')
                        .in('id', directCourseIds)
                    : Promise.resolve({ data: [] }),
                supabaseAdmin
                    .from('chapter_contents')
                    .select('exam_id, chapters(courses(id, title))')
                    .in('exam_id', examIds)
                    .eq('type', 'exam'),
                supabaseAdmin
                    .from('exam_attempts')
                    .select('exam_id')
                    .in('exam_id', examIds),
            ])
            : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];

        const ceByExam = new Map();
        for (const row of ceRes.data || []) {
            if (!row.courses) continue;
            if (!ceByExam.has(row.exam_id)) ceByExam.set(row.exam_id, []);
            ceByExam.get(row.exam_id).push(row.courses);
        }

        const directCourseMap = new Map((directCoursesRes.data || []).map(c => [c.id, c]));

        const ccByExam = new Map();
        for (const row of ccRes.data || []) {
            const c = row.chapters?.courses;
            if (!c) continue;
            if (!ccByExam.has(row.exam_id)) ccByExam.set(row.exam_id, []);
            ccByExam.get(row.exam_id).push(c);
        }

        const countsMap = (countsRes.data || []).reduce((acc, curr) => {
            acc[curr.exam_id] = (acc[curr.exam_id] || 0) + 1;
            return acc;
        }, {});

        // Post-process exams to consolidate course information
        const exams = (rawExams || []).map(exam => {
            const courseMap = new Map();

            for (const c of ceByExam.get(exam.id) || []) {
                courseMap.set(c.id, c);
            }
            if (exam.course_id && directCourseMap.has(exam.course_id)) {
                const c = directCourseMap.get(exam.course_id);
                courseMap.set(c.id, c);
            }
            for (const c of ccByExam.get(exam.id) || []) {
                courseMap.set(c.id, c);
            }

            return {
                ...exam,
                attempts_count: countsMap[exam.id] || 0,
                course_exams: Array.from(courseMap.values()).map(course => ({
                    courses: course,
                    course_id: course.id
                }))
            };
        });

        const totalPages = Math.ceil((count || 0) / pageSize);

        return NextResponse.json({
            exams,
            pagination: {
                currentPage: page,
                pageSize,
                totalCount: count || 0,
                totalPages,
                hasNext: page < totalPages,
                hasPrev: page > 1
            }
        });

    } catch (error) {
        console.error('API error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch exams' },
            { status: 500 }
        );
    }
}

export async function POST(request) {
    try {
        const body = await request.json();
        const { tags, ...examData } = body;

        // Ensure institute_id is present
        if (!examData.institute_id) {
            return NextResponse.json({ error: 'Institute ID is required' }, { status: 400 });
        }

        // Ensure start_date defaults to current timestamp if missing
        if (!examData.start_date) {
            examData.start_date = new Date().toISOString();
        }

        // Ensure restrict_copy_paste defaults to true
        if (examData.restrict_copy_paste === undefined) {
            examData.restrict_copy_paste = true;
        }

        // Sanitize slug: never allow empty string "" to avoid unique constraint violations
        if ('slug' in examData) {
            if (!examData.slug || !examData.slug.toString().trim()) {
                examData.slug = null;
            } else {
                examData.slug = examData.slug.toString().trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
            }
        }

        const { data, error } = await supabaseAdmin
            .from('exams')
            .insert([examData])
            .select()
            .single();

        if (error) {
            console.error('Database error (create exam):', error);
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        if (tags && tags.length > 0) {
            const tagRows = tags.map(tagId => ({
                exam_id: data.id,
                tag_id: tagId,
                institute_id: examData.institute_id
            }));
            const { error: tagError } = await supabaseAdmin.from('exam_tags').insert(tagRows);
            if (tagError) console.error('Error inserting tags:', tagError);
        }

        return NextResponse.json(data);

    } catch (error) {
        console.error('API error (create exam):', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
