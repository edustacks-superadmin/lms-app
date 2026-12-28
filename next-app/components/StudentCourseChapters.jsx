'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../supabaseClient';
import { Book, ChevronRight, FileText, Folder, ArrowLeft, ShieldAlert, MonitorDown, Sparkles, ArrowUpRight } from 'lucide-react';
import { isDesktopClient, isCourseAccessibleOnClient, DESKTOP_APP_DOWNLOAD_URL, DESKTOP_MAC_DOWNLOAD_URL } from '../lib/platformAccess';

const StudentCourseChapters = ({ courseId }) => {
    const router = useRouter();
    const [chapters, setChapters] = useState([]);
    const [loading, setLoading] = useState(true);
    const [course, setCourse] = useState(null);
    const [accessDenied, setAccessDenied] = useState(false);
    const [bestUpgrade, setBestUpgrade] = useState(null);
    const isDesktop = isDesktopClient();

    useEffect(() => {
        const fetchChapters = async () => {
            if (!courseId) return;

            try {
                const { data: courseData, error: courseError } = await supabase
                    .from('courses')
                    .select('title, platform_availability')
                    .eq('id', courseId)
                    .single();

                if (courseError) throw courseError;

                const platformAvailability = courseData?.platform_availability || {};

                if (!isCourseAccessibleOnClient(platformAvailability)) {
                    setCourse(courseData);
                    setAccessDenied(true);
                    setLoading(false);
                    return;
                }

                if (courseData) setCourse(courseData);

                // Fire-and-forget: track student course open & check Course Upgrade Credit eligibility
                (async () => {
                    try {
                        const { data: { user } } = await supabase.auth.getUser();
                        if (!user?.email) return;
                        const [{ data: m }, upgRes] = await Promise.all([
                            supabase.from('members').select('id').eq('email', user.email).maybeSingle(),
                            fetch(`/api/student/upgrade-options?email=${encodeURIComponent(user.email)}&courseId=${courseId}`).then(r => r.json()).catch(() => null),
                        ]);
                        if (m?.id) {
                            await supabase.rpc('track_course_open', { p_member_id: m.id, p_course_id: Number(courseId) });
                        }
                        if (upgRes?.success && upgRes?.bestUpgrade) {
                            setBestUpgrade(upgRes.bestUpgrade);
                        }
                    } catch { /* non-blocking */ }
                })();

                const { data, error } = await supabase
                    .from('chapters')
                    .select(`
                        id,
                        name,
                        icon,
                        order,
                        parent_id,
                        chapter_contents (count)
                    `)
                    .eq('course_id', courseId)
                    .order('order', { ascending: true });

                if (error) throw error;

                // Filter to only ROOT chapters (parent_id is null/falsy)
                const allChapters = data || [];
                const rootChapters = allChapters.filter(ch => !ch.parent_id);

                const formattedChapters = rootChapters.map(ch => {
                    const directCount = ch.chapter_contents ? ch.chapter_contents[0]?.count || 0 : 0;
                    const subChapters = allChapters.filter(sub => sub.parent_id === ch.id);
                    const subContentsCount = subChapters.reduce((acc, sub) => {
                        const count = sub.chapter_contents ? sub.chapter_contents[0]?.count || 0 : 0;
                        return acc + count;
                    }, 0);

                    return {
                        ...ch,
                        title: ch.name,
                        image: ch.icon,
                        directContentsCount: directCount,
                        subChaptersCount: subChapters.length,
                        totalContentsCount: directCount + subContentsCount
                    };
                });

                setChapters(formattedChapters);
            } catch (err) {
                console.error('Error fetching chapters:', err);
            } finally {
                setLoading(false);
            }
        };

        fetchChapters();
    }, [courseId]);

    if (loading) {
        return (
            <div className="p-10 text-center text-gray-500">
                Loading chapters...
            </div>
        );
    }

    if (accessDenied) {
        return (
            <div className="py-8 px-6 max-w-[600px] mx-auto min-h-screen flex items-center justify-center">
                <div className="text-center py-12 px-8 bg-red-50 rounded-2xl border border-red-200">
                    <div className="inline-flex p-4 bg-red-100 rounded-full mb-6">
                        <ShieldAlert size={48} className="text-red-600" />
                    </div>
                    <h2 className="text-2xl font-bold text-red-800 mb-4">
                        Access Restricted
                    </h2>
                    <p className="text-red-900 text-base mb-6 leading-relaxed">
                        {isDesktop
                            ? 'This course is not available on the Desktop App. Please access it using an enabled platform.'
                            : 'This course is not available on web browsers. Please access it using the Desktop App or Mobile App.'}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-3">
                        {!isDesktop && (
                            <>
                                <a
                                    href={DESKTOP_APP_DOWNLOAD_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-2 py-3 px-6 bg-blue-600 text-white rounded-lg text-sm font-semibold transition-colors hover:bg-blue-700"
                                >
                                    <MonitorDown size={16} />
                                    Download for Windows
                                </a>
                                <a
                                    href={DESKTOP_MAC_DOWNLOAD_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-2 py-3 px-6 bg-slate-800 text-white rounded-lg text-sm font-semibold transition-colors hover:bg-slate-900"
                                >
                                    <MonitorDown size={16} />
                                    Download for Mac
                                </a>
                            </>
                        )}
                        <button
                            onClick={() => router.push('/student/courses')}
                            className="py-3 px-6 bg-red-600 text-white border-none rounded-lg text-sm font-semibold cursor-pointer transition-colors hover:bg-red-700"
                        >
                            Back to My Courses
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="py-8 px-6 max-w-[1000px] mx-auto min-h-screen">
            {/* Header */}
            <div className="mb-8">
                <button
                    onClick={() => router.push('/student/courses')}
                    className="flex items-center gap-2 bg-transparent border-none text-gray-500 cursor-pointer text-sm mb-4 p-0 hover:text-gray-700"
                >
                    <ArrowLeft size={16} /> Back to Courses
                </button>
                <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-blue-50 rounded-lg text-blue-600">
                        <Book size={24} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 m-0">
                            {course?.title || 'Course Chapters'}
                        </h1>
                        <p className="text-gray-500 mt-1 text-sm">
                            {chapters.length} {chapters.length === 1 ? 'Chapter' : 'Chapters'}
                        </p>
                    </div>
                </div>
            </div>

            {/* Course Upgrade Credit Banner */}
            {bestUpgrade && (
                <div className="mb-6 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                        <div className="p-2.5 rounded-xl bg-amber-500 text-white shrink-0 shadow-sm">
                            <Sparkles size={20} />
                        </div>
                        <div>
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold uppercase tracking-wide mb-1.5">
                                Upgrade Credit Ready: ₹{bestUpgrade.creditAmount} Adjusted
                            </div>
                            <h3 className="text-base font-bold text-slate-900 m-0">
                                Upgrade to {bestUpgrade.product.title}
                            </h3>
                            <p className="text-xs text-slate-600 mt-1 mb-0">
                                Pay only the difference to unlock <span className="font-semibold text-slate-800">{bestUpgrade.newCoursesCount} more {bestUpgrade.newCoursesCount === 1 ? 'course' : 'courses'}</span> ({bestUpgrade.totalCoursesCount} total in combo).
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right">
                            <div className="text-xs text-slate-400 line-through font-medium">₹{bestUpgrade.product.price}</div>
                            <div className="text-2xl font-black text-amber-700 leading-none">₹{bestUpgrade.upgradePrice}</div>
                        </div>
                        <button
                            onClick={() => router.push(`/student/checkout?productId=${bestUpgrade.product.id}&upgrade=1`)}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition-all cursor-pointer shadow-sm"
                        >
                            Upgrade Now <ArrowUpRight size={16} />
                        </button>
                    </div>
                </div>
            )}

            {/* Chapters List */}
            {chapters.length === 0 ? (
                <div className="text-center py-16 px-6 bg-gray-50 rounded-xl border border-gray-200">
                    <Folder size={48} className="text-gray-300 mb-4 mx-auto" />
                    <h3 className="text-lg font-semibold text-gray-700 mb-2">
                        No chapters yet
                    </h3>
                    <p className="text-gray-500 text-sm">
                        This course doesn't have any chapters published yet.
                    </p>
                </div>
            ) : (
                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
                    {chapters.map((chapter, index) => (
                        <div
                            key={chapter.id}
                            onClick={() => router.push(`/student/course/${courseId}/chapter/${chapter.id}`)}
                            className={`py-5 px-6 cursor-pointer transition-colors flex items-center gap-4 hover:bg-gray-50 ${index < chapters.length - 1 ? 'border-b border-gray-100' : ''}`}
                        >
                            {/* Chapter Number/Icon */}
                            <div className="w-10 h-10 rounded-lg bg-green-50 text-green-600 flex items-center justify-center shrink-0 font-semibold">
                                {index + 1}
                            </div>

                            {/* Chapter Info */}
                            <div className="flex-1 min-w-0">
                                <h3 className="text-base font-semibold text-gray-900 m-0 mb-1 truncate">
                                    {chapter.title}
                                </h3>
                                <div className="flex items-center gap-2 text-xs text-gray-500">
                                    {chapter.subChaptersCount > 0 ? (
                                        <div className="flex items-center gap-1.5 text-xs text-blue-600 font-medium">
                                            <Folder size={14} className="text-blue-500" />
                                            <span>
                                                {chapter.subChaptersCount} {chapter.subChaptersCount === 1 ? 'Sub-chapter' : 'Sub-chapters'}
                                                {chapter.totalContentsCount > 0 && ` • ${chapter.totalContentsCount} Contents`}
                                            </span>
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-1.5 text-xs text-gray-500">
                                            <FileText size={14} className="text-gray-400" />
                                            <span>{chapter.directContentsCount} {chapter.directContentsCount === 1 ? 'Content' : 'Contents'}</span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <ChevronRight size={20} className="text-gray-400 shrink-0" />
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default StudentCourseChapters;
