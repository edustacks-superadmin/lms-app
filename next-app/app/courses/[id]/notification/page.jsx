'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { supabase } from '@/supabaseClient';
import SendNotificationModal from '@/components/SendNotificationModal';
import { ArrowLeft, Loader2 } from 'lucide-react';

export default function CourseNotificationPage() {
    const params = useParams();
    const searchParams = useSearchParams();
    const router = useRouter();

    const courseId = params?.id;
    const contentId = params?.contentId || searchParams?.get('contentId');
    const chapterIdParam = params?.chapterId || searchParams?.get('chapterId');

    const [loading, setLoading] = useState(true);
    const [course, setCourse] = useState(null);
    const [chapter, setChapter] = useState(null);
    const [content, setContent] = useState(null);

    useEffect(() => {
        const loadDetails = async () => {
            if (!courseId) return;
            setLoading(true);
            try {
                // Fetch course
                const { data: courseData } = await supabase
                    .from('courses')
                    .select('id, title')
                    .eq('id', courseId)
                    .maybeSingle();
                setCourse(courseData || null);

                // Fetch content if provided
                if (contentId) {
                    const { data: contentData } = await supabase
                        .from('chapter_contents')
                        .select('id, title, chapter_id')
                        .eq('id', contentId)
                        .maybeSingle();
                    setContent(contentData || null);

                    const resolvedChapterId = contentData?.chapter_id || chapterIdParam;
                    if (resolvedChapterId) {
                        const { data: chapterData } = await supabase
                            .from('chapters')
                            .select('id, name')
                            .eq('id', resolvedChapterId)
                            .maybeSingle();
                        setChapter(chapterData || null);
                    }
                } else if (chapterIdParam) {
                    const { data: chapterData } = await supabase
                        .from('chapters')
                        .select('id, name')
                        .eq('id', chapterIdParam)
                        .maybeSingle();
                    setChapter(chapterData || null);
                }
            } catch (err) {
                console.error('Error loading notification details:', err);
            } finally {
                setLoading(false);
            }
        };

        loadDetails();
    }, [courseId, contentId, chapterIdParam]);

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
                <Loader2 size={32} className="animate-spin text-emerald-600 mb-3" />
                <p className="text-sm text-slate-500 font-medium">Loading notification settings...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6">
            <div className="max-w-4xl mx-auto mb-4">
                <button
                    onClick={() => router.back()}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors"
                >
                    <ArrowLeft size={16} />
                    Back to Course Content
                </button>
            </div>

            <SendNotificationModal
                isOpen={true}
                isPage={true}
                onClose={() => router.back()}
                contentId={content?.id || contentId}
                contentName={content?.title || ''}
                chapterName={chapter?.name || ''}
                chapterId={chapter?.id || chapterIdParam}
                courseId={courseId}
                courseName={course?.title || ''}
                onSuccess={() => {
                    setTimeout(() => {
                        router.push(`/courses/${courseId}/chapters`);
                    }, 1800);
                }}
            />
        </div>
    );
}
