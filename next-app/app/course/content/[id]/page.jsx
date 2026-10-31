import { redirect, notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function ContentRedirectPage({ params }) {
    const resolvedParams = await params;
    const contentId = parseInt(resolvedParams?.id);

    if (!contentId || isNaN(contentId)) {
        notFound();
    }

    // Fetch content and its chapter / course
    const { data: content, error } = await supabaseAdmin
        .from('chapter_contents')
        .select(`
            id,
            type,
            exam_id,
            chapter_id,
            chapters:chapter_id (
                id,
                course_id
            )
        `)
        .eq('id', contentId)
        .maybeSingle();

    if (error || !content) {
        notFound();
    }

    const chapterId = content.chapter_id;
    const courseId = content.chapters?.course_id;

    if (content.type === 'exam' && content.exam_id) {
        redirect(`/student/exam/${content.exam_id}?courseId=${courseId || ''}`);
    }

    if (courseId && chapterId) {
        redirect(`/student/course/${courseId}/chapter/${chapterId}?contentId=${contentId}`);
    } else if (courseId) {
        redirect(`/student/course/${courseId}?contentId=${contentId}`);
    }

    redirect(`/student/dashboard`);
}
