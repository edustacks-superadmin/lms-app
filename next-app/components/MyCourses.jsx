'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../supabaseClient';
import SimpleCoursesListView from './SimpleCoursesListView';
import { BookOpen, Award, Search, X, Filter, ArrowUpDown, Book, FileText } from 'lucide-react';

const CourseThumbnail = ({ src, alt, isCompleted }) => {
    const [imgError, setImgError] = useState(false);

    return (
        <div className="relative">
            {src && !imgError ? (
                <img
                    src={src}
                    alt={alt}
                    className="course-list-thumbnail"
                    onError={() => setImgError(true)}
                />
            ) : (
                <div className="course-list-thumbnail flex items-center justify-center">
                    <Book size={20} className="text-gray-400" />
                </div>
            )}
            {isCompleted && (
                <div className="absolute -top-1 -right-1 bg-emerald-500 rounded-full p-0.5 border-2 border-white">
                    <Award size={12} className="text-white" />
                </div>
            )}
        </div>
    );
};

const MyCourses = () => {
    const { user } = useAuth();
    const router = useRouter();
    const [courses, setCourses] = useState([]);
    const [allTags, setAllTags] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [activeFilter, setActiveFilter] = useState('all');
    const [sortBy, setSortBy] = useState('newest');

    useEffect(() => {
        if (user?.email) {
            fetchEnrolledCourses();
        }
    }, [user?.email]);

    const fetchEnrolledCourses = async () => {
        try {
            const [{ data: tagsData }, { data: member, error: memberError }, { data: publicCoursesData, error: publicCoursesError }] = await Promise.all([
                supabase.from('tags').select('id, name, color'),
                supabase.from('members').select('id, email').eq('email', user.email).single(),
                supabase.from('courses').select('*, chapters(id, chapter_contents(count))').eq('is_public', true)
            ]);

            if (tagsData) setAllTags(tagsData);

            if (memberError) throw memberError;
            if (!member) {
                setLoading(false);
                return;
            }

            const [
                { data: batchMemberships, error: batchMemberError },
                { data: subscriptions, error: subError },
                { data: manualEnrollments, error: enrollError },
                { data: orders, error: ordersError }
            ] = await Promise.all([
                supabase.from('batch_members').select('batch_id').eq('member_id', member.id),
                supabase.from('subscriptions').select('batch_id, status, expires_on').eq('member_id', member.id),
                supabase
                    .from('enrollments')
                    .select(`
                        *,
                        courses:course_id (
                            *,
                            chapters:chapters(id, chapter_contents(count))
                        )
                    `)
                    .eq('member_id', member.id)
                    .in('status', ['active', 'completed']),
                supabase.from('orders').select('product_id').eq('member_id', member.id).eq('status', 'completed')
            ]);

            if (batchMemberError) console.error('Error fetching batch memberships:', batchMemberError);
            if (subError) console.error('Error fetching subscriptions:', subError);
            if (enrollError) throw enrollError;
            if (ordersError) console.error('Error fetching orders:', ordersError);

            const studentBatches = (batchMemberships || []).map(bm => bm.batch_id);
            const today = new Date().toISOString().split('T')[0];
            const validBatches = (subscriptions || [])
                .filter(sub => {
                    if (!studentBatches.includes(sub.batch_id)) return false;
                    if (sub.status !== 'Active') return false;
                    if (sub.expires_on && sub.expires_on < today) return false;
                    return true;
                })
                .map(sub => sub.batch_id);

            const purchasedProductIds = (orders || []).map(o => o.product_id).filter(Boolean);

            const [batchLinksRes, batchAllowedRes, productCoursesRes] = await Promise.all([
                validBatches.length > 0
                    ? supabase.from('batch_courses').select('course_id').in('batch_id', validBatches)
                    : Promise.resolve({ data: [], error: null }),
                validBatches.length > 0
                    ? supabase.from('courses').select('*, chapters(id, chapter_contents(count))').overlaps('allowed_batches', validBatches)
                    : Promise.resolve({ data: [], error: null }),
                purchasedProductIds.length > 0
                    ? supabase.from('courses').select('*, chapters(id, chapter_contents(count))').overlaps('allowed_products', purchasedProductIds)
                    : Promise.resolve({ data: [], error: null })
            ]);

            let batchCourses = [];
            if (batchLinksRes.error) {
                console.error('Error fetching batch courses:', batchLinksRes.error);
            } else if (batchLinksRes.data && batchLinksRes.data.length > 0) {
                const courseIds = batchLinksRes.data.map(bc => bc.course_id);
                const { data: courseData, error: courseError } = await supabase
                    .from('courses')
                    .select('*, chapters(id, chapter_contents(count))')
                    .in('id', courseIds);

                if (courseError) {
                    console.error('Error fetching batch courses data:', courseError);
                } else {
                    batchCourses = (courseData || []).map(course => ({
                        id: `batch-${course.id}`,
                        course_id: course.id,
                        progress: 0,
                        status: 'active',
                        enrolled_at: new Date().toISOString(),
                        source: 'batch',
                        courses: course
                    }));
                }
            }

            if (batchAllowedRes.error) {
                console.error('Error fetching batch-allowed courses:', batchAllowedRes.error);
            } else if (batchAllowedRes.data && batchAllowedRes.data.length > 0) {
                const existingIds = new Set(batchCourses.map(bc => bc.course_id));
                const newCourses = batchAllowedRes.data
                    .filter(c => !existingIds.has(c.id))
                    .map(course => ({
                        id: `batch-allowed-${course.id}`,
                        course_id: course.id,
                        progress: 0,
                        status: 'active',
                        enrolled_at: new Date().toISOString(),
                        source: 'batch',
                        courses: course
                    }));
                batchCourses = [...batchCourses, ...newCourses];
            }

            let productCourses = [];
            if (productCoursesRes.error) {
                console.error('Error fetching product-allowed courses:', productCoursesRes.error);
            } else if (productCoursesRes.data && productCoursesRes.data.length > 0) {
                productCourses = productCoursesRes.data.map(course => ({
                    id: `product-allowed-${course.id}`,
                    course_id: course.id,
                    progress: 0,
                    status: 'active',
                    enrolled_at: new Date().toISOString(),
                    source: 'product',
                    courses: course
                }));
            }

            let publicCourses = [];
            if (publicCoursesError) {
                console.error('Error fetching public courses:', publicCoursesError);
            } else if (publicCoursesData && publicCoursesData.length > 0) {
                publicCourses = publicCoursesData.map(course => ({
                    id: `public-${course.id}`,
                    course_id: course.id,
                    progress: 0,
                    status: 'active',
                    enrolled_at: new Date().toISOString(),
                    source: 'public',
                    courses: course
                }));
            }

            const allCourses = [
                ...(manualEnrollments || []),
                ...batchCourses,
                ...productCourses,
                ...publicCourses
            ];

            const courseMap = new Map();
            allCourses.forEach(enrollment => {
                const courseId = enrollment.course_id;
                if (!courseMap.has(courseId)) {
                    courseMap.set(courseId, enrollment);
                } else if (enrollment.source !== 'batch' && enrollment.source !== 'public') {
                    courseMap.set(courseId, enrollment);
                }
            });

            const uniqueCourses = Array.from(courseMap.values());

            // Derive chapter & content counts from the already-fetched nested relation (avoids N+1 queries)
            const coursesWithChapters = uniqueCourses.map((enrollment) => {
                const chapters = enrollment.courses?.chapters || [];
                const totalChapters = chapters.length;
                const totalContents = chapters.reduce((sum, ch) => {
                    const cnt = Array.isArray(ch.chapter_contents) ? (ch.chapter_contents[0]?.count ?? 0) : 0;
                    return sum + Number(cnt || 0);
                }, 0);

                return {
                    ...enrollment,
                    totalChapters,
                    totalContents
                };
            });

            if (coursesWithChapters.length === 0 && user.email === 'student@demo.com') {
                const mockCourses = [
                    {
                        id: 'mock-1',
                        course_id: 'c1',
                        progress: 45,
                        status: 'active',
                        enrolled_at: new Date().toISOString(),
                        totalChapters: 12,
                        courses: {
                            id: 'c1',
                            title: 'Complete React Developer Course 2024',
                            thumbnail_url: 'https://img.youtube.com/vi/bMknfKXIFA8/maxresdefault.jpg',
                            description: 'Master React from scratch',
                            instructor_name: 'Sarah Smith',
                            duration: '12h 30m'
                        }
                    },
                    {
                        id: 'mock-2',
                        course_id: 'c2',
                        progress: 100,
                        status: 'completed',
                        enrolled_at: new Date(Date.now() - 86400000 * 10).toISOString(),
                        totalChapters: 8,
                        courses: {
                            id: 'c2',
                            title: 'Advanced JavaScript Concepts',
                            thumbnail_url: 'https://img.youtube.com/vi/2pL28CcEijU/maxresdefault.jpg',
                            description: 'Deep dive into JS',
                            instructor_name: 'John Doe',
                            duration: '8h 15m'
                        }
                    },
                    {
                        id: 'mock-3',
                        course_id: 'c3',
                        progress: 0,
                        status: 'active',
                        enrolled_at: new Date(Date.now() - 86400000).toISOString(),
                        totalChapters: 20,
                        courses: {
                            id: 'c3',
                            title: 'Python for Data Science',
                            thumbnail_url: 'https://img.youtube.com/vi/rfscVS0vtbw/maxresdefault.jpg',
                            description: 'Learn Python for AI',
                            instructor_name: 'Alice Johnson',
                            duration: '15h 45m'
                        }
                    }
                ];
                setCourses(mockCourses);
            } else {
                setCourses(coursesWithChapters);
            }
        } catch (error) {
            console.error('Error fetching courses:', error);
        } finally {
            setLoading(false);
        }
    };

    const getProgressStatus = (progress) => {
        if (progress === 0) return { text: 'Not Started', color: '#999' };
        if (progress === 100) return { text: 'Completed', color: '#10b981' };
        return { text: 'In Progress', color: '#0088cc' };
    };

    const formatDate = (dateString) => {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    };

    const allTagsMap = useMemo(() => {
        return new Map((allTags || []).map(t => [Number(t.id), t]));
    }, [allTags]);

    const getCourseTags = useCallback((course) => {
        if (!course) return [];
        if (Array.isArray(course.tags) && course.tags.length > 0) {
            return course.tags
                .map(id => allTagsMap.get(Number(id)))
                .filter(Boolean);
        }
        return [];
    }, [allTagsMap]);

    const dynamicTags = useMemo(() => {
        const tagMap = new Map();
        courses.forEach(item => {
            const course = item.courses || item;
            getCourseTags(course).forEach(tag => {
                if (!tag?.name) return;
                const existing = tagMap.get(tag.id);
                if (existing) {
                    existing.count++;
                } else {
                    tagMap.set(tag.id, {
                        id: tag.id,
                        name: tag.name.trim(),
                        color: tag.color || '#2563EB',
                        count: 1
                    });
                }
            });
        });
        return Array.from(tagMap.values())
            .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
            .map(tag => ({
                key: `tag:${tag.id}`,
                label: tag.name,
                color: tag.color,
                count: tag.count
            }));
    }, [courses, getCourseTags]);

    const categories = useMemo(() => {
        const catMap = new Map();
        courses.forEach(item => {
            const course = item.courses || item;
            const cat = course?.category?.trim();
            if (cat && cat.toLowerCase() !== 'general') {
                catMap.set(cat, (catMap.get(cat) || 0) + 1);
            }
        });
        return Array.from(catMap.entries()).map(([name, count]) => ({
            key: `cat:${name}`,
            label: name,
            count,
        }));
    }, [courses]);

    const filterTabs = useMemo(() => {
        const tabs = [
            { key: 'all', label: 'All', count: courses.length },
            { key: 'in_progress', label: 'In Progress', count: courses.filter(e => (e.progress || 0) > 0 && (e.progress || 0) < 100).length },
            { key: 'completed', label: 'Completed', count: courses.filter(e => (e.progress || 0) === 100).length },
        ].filter(t => t.key === 'all' || t.count > 0);
        return [...tabs, ...dynamicTags, ...categories];
    }, [courses, dynamicTags, categories]);

    const filteredCourses = useMemo(() => {
        return courses
            .filter(enrollment => {
                const c = enrollment.courses || {};
                const tags = getCourseTags(c);
                const searchLower = searchTerm.trim().toLowerCase();
                const matchesSearch = !searchLower || (
                    (c.title || '').toLowerCase().includes(searchLower) ||
                    (c.instructor_name || '').toLowerCase().includes(searchLower) ||
                    (c.category || '').toLowerCase().includes(searchLower) ||
                    (c.description || '').toLowerCase().includes(searchLower) ||
                    tags.some(t => (t.name || '').toLowerCase().includes(searchLower))
                );

                let matchesFilter = true;
                if (activeFilter === 'in_progress') {
                    matchesFilter = (enrollment.progress || 0) > 0 && (enrollment.progress || 0) < 100;
                } else if (activeFilter === 'completed') {
                    matchesFilter = (enrollment.progress || 0) === 100;
                } else if (activeFilter.startsWith('tag:')) {
                    const targetTagId = Number(activeFilter.slice(4));
                    matchesFilter = tags.some(t => Number(t.id) === targetTagId);
                } else if (activeFilter.startsWith('cat:')) {
                    const targetCat = activeFilter.slice(4).toLowerCase();
                    matchesFilter = (c.category || '').trim().toLowerCase() === targetCat;
                }

                return matchesSearch && matchesFilter;
            })
            .sort((a, b) => {
                if (sortBy === 'newest') {
                    return new Date(b.enrolled_at || 0) - new Date(a.enrolled_at || 0);
                } else if (sortBy === 'oldest') {
                    return new Date(a.enrolled_at || 0) - new Date(b.enrolled_at || 0);
                } else if (sortBy === 'alphabetical') {
                    return (a.courses?.title || '').localeCompare(b.courses?.title || '');
                } else if (sortBy === 'progress_high') {
                    return (b.progress || 0) - (a.progress || 0);
                } else if (sortBy === 'progress_low') {
                    return (a.progress || 0) - (b.progress || 0);
                }
                return 0;
            });
    }, [courses, searchTerm, activeFilter, sortBy, getCourseTags]);

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px] text-base text-gray-500">
                Loading courses...
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-100 via-indigo-50/70 to-sky-100/70 rounded-2xl">
        <div className="py-8 px-6 max-w-[1400px] mx-auto min-h-screen">
            {/* Header Section */}
            <div className="mb-12 pb-6 border-b-2 border-gray-100">
                <div className="flex justify-between items-start flex-wrap gap-6 mb-6">
                    <div className="flex-1 min-w-[250px]">
                        <div className="flex items-center gap-3 mb-3">
                            <BookOpen size={36} className="text-[var(--primary-color)]" />
                            <h1 className="text-4xl font-bold text-gray-900 m-0 leading-tight">
                                My Courses
                            </h1>
                        </div>
                        <p className="text-base text-gray-500 m-0 font-medium">
                            {filteredCourses.length} {filteredCourses.length === 1 ? 'course' : 'courses'} enrolled
                        </p>
                    </div>

                    {/* Search & Sort Controls */}
                    <div className="flex items-center gap-3 flex-wrap">
                        <div className="relative min-w-[260px] flex-1 max-w-[360px]">
                            <input
                                type="text"
                                placeholder="Search courses, tags, categories..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full py-3 px-4 pl-11 rounded-xl border border-gray-200 text-sm outline-none transition-all bg-white shadow-xs focus:border-blue-500"
                            />
                            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">
                                <Search size={18} />
                            </div>
                            {searchTerm && (
                                <button
                                    onClick={() => setSearchTerm('')}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 bg-gray-100 border-none rounded-md text-gray-500 cursor-pointer p-1 flex items-center justify-center transition-colors hover:bg-gray-200"
                                >
                                    <X size={15} />
                                </button>
                            )}
                        </div>

                        <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl px-3 py-2.5 shadow-xs">
                            <ArrowUpDown size={15} className="text-gray-400" />
                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value)}
                                aria-label="Sort courses"
                                className="text-sm font-medium text-gray-700 bg-transparent border-none outline-none cursor-pointer"
                            >
                                <option value="newest">Newest Enrolled</option>
                                <option value="alphabetical">A – Z</option>
                                <option value="progress_high">Highest Progress</option>
                                <option value="progress_low">Lowest Progress</option>
                                <option value="oldest">Oldest Enrolled</option>
                            </select>
                        </div>
                    </div>
                </div>

                {/* Filter Chips (All, Progress, Tags, Categories — matching Mobile App) */}
                {filterTabs.length > 1 && (
                    <div className="flex items-center gap-2 flex-wrap pt-2">
                        {filterTabs.map((tab) => {
                            const isActive = activeFilter === tab.key;
                            return (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => setActiveFilter(tab.key)}
                                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                                        isActive
                                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                    }`}
                                >
                                    <span>{tab.label}</span>
                                    <span
                                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                                            isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                                        }`}
                                    >
                                        {tab.count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Course Grid/List */}
            {courses.length === 0 ? (
                <div className="text-center py-20 px-8 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-300">
                    <BookOpen size={64} className="text-gray-300 mb-5 mx-auto" />
                    <h3 className="text-[22px] font-semibold mb-3 text-gray-700">
                        No courses yet
                    </h3>
                    <p className="text-gray-500 text-base max-w-[400px] mx-auto">
                        You haven't enrolled in any courses yet. Start your learning journey today!
                    </p>
                </div>
            ) : filteredCourses.length === 0 ? (
                <div className="text-center py-20 px-8 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-300">
                    <div className="mb-5 text-gray-300 flex justify-center">
                        <Search size={64} />
                    </div>
                    <h3 className="text-[22px] font-semibold mb-3 text-gray-700">
                        No matches found
                    </h3>
                    <p className="text-gray-500 text-base mb-6">
                        We couldn't find any courses matching "{searchTerm}".
                    </p>
                    <button
                        onClick={() => {
                            setSearchTerm('');
                            setActiveFilter('all');
                        }}
                        className="py-3 px-6 bg-[var(--primary-color)] border-none rounded-lg text-white text-[15px] font-semibold cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-lg"
                    >
                        Reset Filters
                    </button>
                </div>
            ) : (
                <SimpleCoursesListView courses={filteredCourses} />
            )}
        </div>
        </div>
    );
};

export default MyCourses;
