'use client';

import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { Search, Plus, MoreVertical, Book, Copy, RefreshCw, Layers, Edit, Trash2, Users, Clock, Lock, Menu, Eye, GripVertical, LayoutGrid, BookOpen, GraduationCap, Globe } from 'lucide-react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import Link from 'next/link';
import { useCourses } from '../context/CourseContext';
import { supabase } from '../supabaseClient';
import AdvancedPagination from './AdvancedPagination';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import CourseStats from './CourseStats';

const CourseList = ({ sortBy: propSortBy = '', accessFilter = 'all', onAccessChange }) => {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();

    const {
        courses,
        reorderCourses,
        page,
        totalPages,
        totalItems,
        limit,
        goToPage,
        searchCourses,
        changeItemsPerPage,
        fetchCourses,
        toggleCoursePublicStatus,
        loading
    } = useCourses();

    const [cloneModalOpen, setCloneModalOpen] = useState(false);
    const [courseToClone, setCourseToClone] = useState(null);
    const [cloneName, setCloneName] = useState('');
    const [cloning, setCloning] = useState(false);
    const urlSearch = searchParams.get('search') || searchParams.get('q') || '';
    const [searchInput, setSearchInput] = useState(urlSearch);
    const lastCommittedSearch = useRef(urlSearch);
    const lastFetchedKey = useRef('');
    const [activeMenuId, setActiveMenuId] = useState(null);

    const commitSearch = useCallback((query) => {
        const trimmed = (query ?? '').trim();
        lastCommittedSearch.current = trimmed;

        // Synchronize browser URL
        const params = new URLSearchParams(searchParams.toString());
        if (trimmed) {
            params.set('search', trimmed);
            params.delete('q');
        } else {
            params.delete('search');
            params.delete('q');
        }
        params.delete('page'); // Reset to page 1 on new search

        const queryString = params.toString();
        const newUrl = `${pathname}${queryString ? `?${queryString}` : ''}`;
        router.replace(newUrl, { scroll: false });

        const tagsParam = searchParams.get('tags');
        const tags = tagsParam ? tagsParam.split(',').map(Number).filter(Boolean) : [];
        const accessParam = searchParams.get('access') || accessFilter || 'all';

        lastFetchedKey.current = `1|${trimmed}|${tagsParam || ''}|${accessParam}`;
        fetchCourses(1, trimmed, limit, tags, false, accessParam);
    }, [searchParams, pathname, router, accessFilter, limit, fetchCourses]);

    // Keep searchInput in sync if the URL changes externally (e.g. Browser Back / Forward)
    useEffect(() => {
        const currentUrlSearch = searchParams.get('search') || searchParams.get('q') || '';
        if (currentUrlSearch !== lastCommittedSearch.current) {
            setSearchInput(currentUrlSearch);
            lastCommittedSearch.current = currentUrlSearch;
        }
    }, [searchParams]);

    // Debounced search typing (350ms)
    useEffect(() => {
        const currentUrlSearch = searchParams.get('search') || searchParams.get('q') || '';
        if (searchInput.trim() === currentUrlSearch.trim()) {
            return;
        }

        const timer = setTimeout(() => {
            commitSearch(searchInput);
        }, 350);

        return () => clearTimeout(timer);
    }, [searchInput, searchParams, commitSearch]);

    // Data fetching on mount and whenever searchParams or filters change (e.g. Back/Forward, tags, access, page)
    useEffect(() => {
        const pageParam = parseInt(searchParams.get('page')) || 1;
        const searchParam = searchParams.get('search') || searchParams.get('q') || '';
        const tagsParam = searchParams.get('tags') || '';
        const accessParam = searchParams.get('access') || accessFilter || 'all';
        const currentFetchKey = `${pageParam}|${searchParam}|${tagsParam}|${accessParam}`;

        if (lastFetchedKey.current !== currentFetchKey) {
            lastFetchedKey.current = currentFetchKey;
            const tags = tagsParam ? tagsParam.split(',').map(Number).filter(Boolean) : [];
            fetchCourses(pageParam, searchParam, limit, tags, false, accessParam);
        }
    }, [searchParams, accessFilter, limit, fetchCourses]);

    const handleClearSearch = () => {
        setSearchInput('');
        commitSearch('');
    };

    const handleRefresh = () => {
        const pageParam = parseInt(searchParams.get('page')) || 1;
        const searchParam = searchParams.get('search') || searchParams.get('q') || '';
        const tagsParam = searchParams.get('tags');
        const tags = tagsParam ? tagsParam.split(',').map(Number).filter(Boolean) : [];
        const accessParam = searchParams.get('access') || accessFilter || 'all';
        fetchCourses(pageParam, searchParam, limit, tags, false, accessParam);
    };

    const handlePageChange = (newPage) => {
        const params = new URLSearchParams(searchParams.toString());
        params.set('page', newPage.toString());
        router.push(`${pathname}?${params.toString()}`);
    };

    const sortBy = propSortBy;

    const displayedCourses = useMemo(() => {
        let result = courses;
        if (sortBy) {
            result = [...result];
            switch (sortBy) {
                case 'title-asc': result.sort((a, b) => a.title.localeCompare(b.title)); break;
                case 'title-desc': result.sort((a, b) => b.title.localeCompare(a.title)); break;
                case 'newest': result.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)); break;
                case 'oldest': result.sort((a, b) => new Date(a.created_at) - new Date(b.created_at)); break;
                default: break;
            }
        }
        return result;
    }, [courses, sortBy]);

    const onDragEnd = (result) => {
        if (!result.destination) return;
        reorderCourses(result.source.index, result.destination.index);
    };

    const handleCloneClick = (e, course) => {
        e.stopPropagation();
        setCourseToClone(course);
        setCloneName(`${course.title} (Copy)`);
        setCloneModalOpen(true);
        setActiveMenuId(null);
    };

    const handleCloneCourse = async () => {
        if (!courseToClone || !cloneName.trim()) {
            alert('Please enter a course name');
            return;
        }

        try {
            setCloning(true);
            const { data: newCourse, error: courseError } = await supabase
                .from('courses')
                .insert({
                    title: cloneName.trim(),
                    description: courseToClone.description,
                    allowed_batches: [],
                    allowed_products: [],
                    allowed_devices: courseToClone.allowed_devices,
                    video_watch_count: courseToClone.video_watch_count,
                    image: courseToClone.image,
                    video_watch_time_limit: courseToClone.video_watch_time_limit,
                    access_control: courseToClone.access_control,
                    allowed_network: courseToClone.allowed_network,
                    category: courseToClone.category,
                    level: courseToClone.level,
                    duration: courseToClone.duration
                })
                .select()
                .single();

            if (courseError) throw courseError;

            const { data: chapters, error: chaptersError } = await supabase
                .from('chapters')
                .select('*')
                .eq('course_id', courseToClone.id)
                .order('order');

            if (chaptersError) throw chaptersError;

            for (const chapter of chapters) {
                const { data: newChapter, error: chapterError } = await supabase
                    .from('chapters')
                    .insert({
                        course_id: newCourse.id,
                        title: chapter.title,
                        order: chapter.order,
                        description: chapter.description
                    })
                    .select()
                    .single();

                if (chapterError) throw chapterError;

                const { data: contentItems, error: contentError } = await supabase
                    .from('chapter_contents')
                    .select('*')
                    .eq('chapter_id', chapter.id)
                    .order('order');

                if (contentError) throw contentError;

                if (contentItems && contentItems.length > 0) {
                    const newContent = [];
                    for (const item of contentItems) {
                        let newExamId = item.exam_id;
                        if (item.type === 'exam' && item.exam_id) {
                            try {
                                const { data: originalExam } = await supabase.from('exams').select('*').eq('id', item.exam_id).single();
                                if (originalExam) {
                                    const { id, created_at, updated_at, ...examData } = originalExam;
                                    const { data: newExam } = await supabase.from('exams').insert({ ...examData, title: `${originalExam.title} (Copy)`, is_active: false }).select().single();
                                    if (newExam) {
                                        newExamId = newExam.id;
                                        const { data: examQuestions } = await supabase.from('exam_questions').select('*').eq('exam_id', item.exam_id);
                                        if (examQuestions?.length) {
                                            await supabase.from('exam_questions').insert(examQuestions.map(eq => ({ exam_id: newExam.id, question_id: eq.question_id, marks: eq.marks, order: eq.order })));
                                        }
                                    }
                                }
                            } catch (err) { console.error('Error cloning exam:', err); }
                        }
                        newContent.push({
                            chapter_id: newChapter.id, title: item.title, type: item.type, content_url: item.content_url, content_data: item.content_data, description: item.description, exam_id: newExamId, order: item.order
                        });
                    }
                    await supabase.from('chapter_contents').insert(newContent);
                }
            }
            alert(`Course "${cloneName}" has been successfully cloned!`);
            setCloneModalOpen(false);
            setCourseToClone(null);
            setCloneName('');
            window.location.reload();
        } catch (error) {
            console.error('Error cloning course:', error);
            alert('Failed to clone course: ' + error.message);
        } finally {
            setCloning(false);
        }
    };

    const toggleMenu = (e, id) => {
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }
        const targetId = id != null ? String(id) : null;
        setActiveMenuId(prev => (prev === targetId ? null : targetId));
    };

    // Assuming `filteredCourses` is `displayedCourses` for the purpose of this edit
    const filteredCourses = displayedCourses;
    const handleDragEnd = onDragEnd; // Renaming for consistency with the provided snippet

    return (
        <div className="flex-1 w-full max-w-7xl mx-auto">
            {/* Stats Dashboard */}
            <CourseStats />

            {/* Unified Card Container */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col mt-6">
                {/* Header / Top Controls */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 p-3.5 sm:p-4 border-b border-slate-100 bg-white first:rounded-t-xl">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                        <div>
                            <h2 className="text-lg sm:text-xl font-bold text-slate-800">Course Management</h2>
                            <p className="text-slate-500 text-xs mt-0.5">Manage your courses, chapters, and content efficiently.</p>
                        </div>

                        {/* Quick Access Filter Tabs */}
                        <div className="inline-flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs self-start sm:self-center overflow-x-auto max-w-full">
                            <button
                                type="button"
                                onClick={() => onAccessChange && onAccessChange('all')}
                                className={`px-3 py-1 rounded-md font-medium transition-all ${
                                    accessFilter === 'all'
                                        ? 'bg-white text-slate-900 shadow-sm font-semibold'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                All
                            </button>
                            <button
                                type="button"
                                onClick={() => onAccessChange && onAccessChange('private')}
                                className={`px-3 py-1 rounded-md font-medium transition-all flex items-center gap-1.5 ${
                                    accessFilter === 'private'
                                        ? 'bg-white text-slate-900 shadow-sm font-semibold'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                <Lock size={12} className={accessFilter === 'private' ? 'text-amber-600' : 'text-slate-400'} />
                                <span>Private</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => onAccessChange && onAccessChange('free')}
                                className={`px-3 py-1 rounded-md font-medium transition-all flex items-center gap-1.5 ${
                                    accessFilter === 'free'
                                        ? 'bg-white text-blue-700 shadow-sm font-semibold'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                <span className={`w-1.5 h-1.5 rounded-full ${accessFilter === 'free' ? 'bg-emerald-500' : 'bg-slate-400'}`}></span>
                                <span>Free / Public</span>
                            </button>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3 w-full lg:w-auto">
                        <div className="relative flex-1 lg:w-64 group flex items-center gap-2">
                            <div className="relative flex-1">
                                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                                <input
                                    type="text"
                                    placeholder="Search courses..."
                                    value={searchInput}
                                    onChange={(e) => setSearchInput(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            commitSearch(searchInput);
                                        }
                                    }}
                                    className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all text-sm placeholder:text-slate-400"
                                />
                            </div>
                            {searchInput && (
                                <button
                                    type="button"
                                    onClick={handleClearSearch}
                                    className="text-[10px] font-bold text-slate-400 hover:text-blue-500 uppercase tracking-widest px-2 whitespace-nowrap cursor-pointer"
                                >
                                    Clear
                                </button>
                            )}
                        </div>

                        <button
                            type="button"
                            onClick={handleRefresh}
                            className="p-2 text-slate-500 hover:text-blue-600 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer shrink-0"
                            title="Refresh List"
                        >
                            <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
                        </button>

                        <button
                            className="px-3.5 sm:px-4 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 shadow-sm transition-all flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium cursor-pointer shrink-0"
                            onClick={() => router.push('/courses/create')}
                        >
                            <Plus size={16} /> <span>New Course</span>
                        </button>
                    </div>
                </div>

                {/* Course List */}
                <div className="flex-1 overflow-visible min-h-[400px]">
                    {loading && courses.length === 0 ? (
                        <div className="p-12 text-center text-slate-500">
                            <RefreshCw className="animate-spin mb-2 mx-auto" />
                            Loading courses...
                        </div>
                    ) : filteredCourses.length === 0 ? (
                        <div className="p-12 text-center text-slate-500">
                            <LayoutGrid size={32} className="mx-auto mb-3 opacity-20" />
                            <p>No courses found matching your search.</p>
                        </div>
                    ) : (
                        <DragDropContext onDragEnd={handleDragEnd}>
                            <Droppable droppableId="courses-list">
                                {(provided) => (
                                    <div
                                        {...provided.droppableProps}
                                        ref={provided.innerRef}
                                        className="divide-y divide-slate-100"
                                    >
                                        {filteredCourses.map((course, index) => (
                                            <Draggable key={course.id.toString()} draggableId={course.id.toString()} index={index}>
                                                {(provided, snapshot) => (
                                                    <div
                                                        ref={provided.innerRef}
                                                        {...provided.draggableProps}
                                                        className={`flex items-center gap-3 sm:gap-4 p-3 sm:p-4 hover:bg-slate-50 transition-colors group ${snapshot.isDragging ? 'bg-blue-50 shadow-lg ring-1 ring-blue-200' : ''}`}
                                                        style={{
                                                            ...provided.draggableProps.style,
                                                            zIndex: String(activeMenuId) === String(course.id) ? 50 : (snapshot.isDragging ? 50 : 1),
                                                            position: 'relative'
                                                        }}
                                                    >
                                                        {/* Drag Handle & Index */}
                                                        <div
                                                            {...provided.dragHandleProps}
                                                            className="flex items-center gap-1.5 sm:gap-3 w-7 sm:w-12 shrink-0 text-slate-400 cursor-grab active:cursor-grabbing"
                                                        >
                                                            <GripVertical size={16} className="hover:text-slate-600 hidden sm:block" />
                                                            <span className="text-xs font-mono w-4">{index + 1}</span>
                                                        </div>

                                                        {/* Thumbnail */}
                                                        <Link
                                                            href={`/courses/${course.id}/chapters`}
                                                            prefetch={false}
                                                            className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 relative block hover:ring-2 hover:ring-blue-400/50 transition-all cursor-pointer"
                                                            title="Open Chapters"
                                                        >
                                                            {course.thumbnail || course.image ? (
                                                                <img src={course.thumbnail || course.image} alt="" className="w-full h-full object-cover" />
                                                            ) : (
                                                                <div className="w-full h-full flex items-center justify-center text-slate-300">
                                                                    <BookOpen size={18} className="sm:w-5 sm:h-5" />
                                                                </div>
                                                            )}
                                                        </Link>

                                                        {/* Course Info */}
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex items-center gap-2 mb-0.5">
                                                                <Link
                                                                    href={`/courses/${course.id}/chapters`}
                                                                    prefetch={false}
                                                                    className="font-semibold text-slate-900 truncate hover:text-blue-600 transition-colors text-sm sm:text-base block"
                                                                    title="Open Chapters"
                                                                >
                                                                    {course.title}
                                                                </Link>
                                                                <button
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        toggleCoursePublicStatus(course.id);
                                                                    }}
                                                                    className={`hidden sm:inline-flex px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase tracking-widest border transition-all hover:scale-105 active:scale-95 shrink-0 cursor-pointer ${course.is_public
                                                                        ? 'bg-emerald-50 text-emerald-600 border-emerald-200 hover:bg-emerald-100'
                                                                        : 'bg-slate-50 text-slate-400 border-slate-200 hover:bg-slate-100'
                                                                        }`}
                                                                    title={course.is_public ? 'Click to make Private' : 'Click to make Public'}
                                                                >
                                                                    {course.is_public ? 'Public' : 'Private'}
                                                                </button>
                                                            </div>
                                                            <div className="flex items-center gap-2 sm:gap-3 text-xs text-slate-500 flex-wrap">
                                                                <Link
                                                                    href={`/courses/${course.id}/learners`}
                                                                    prefetch={false}
                                                                    onClick={(e) => e.stopPropagation()}
                                                                    className="flex items-center gap-1 hover:text-blue-600 hover:underline transition-colors"
                                                                    title="View Enrolled Learners"
                                                                >
                                                                    <Users size={12} />
                                                                    <span>{course.enrollments_count ?? course.learners ?? 0} Learners</span>
                                                                </Link>
                                                                <div className="w-1 h-1 rounded-full bg-slate-300" />
                                                                <div className="flex items-center gap-1">
                                                                    <BookOpen size={12} />
                                                                    <span>{course.chapters_count || 0} Chapters</span>
                                                                </div>
                                                                {course.price > 0 && (
                                                                    <>
                                                                        <div className="w-1 h-1 rounded-full bg-slate-300" />
                                                                        <span className="font-medium text-slate-700">₹{course.price}</span>
                                                                    </>
                                                                )}
                                                            </div>
                                                        </div>

                                                        {/* Mobile Actions Dropdown (sm:hidden) */}
                                                        <div className="relative shrink-0 sm:hidden">
                                                            <button
                                                                type="button"
                                                                onClick={(e) => toggleMenu(e, course.id)}
                                                                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                                                    String(activeMenuId) === String(course.id)
                                                                        ? 'bg-slate-200 text-slate-900 shadow-inner'
                                                                        : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                                                                }`}
                                                                title="More Actions"
                                                                aria-label="More Actions"
                                                            >
                                                                <MoreVertical size={18} />
                                                            </button>

                                                            {String(activeMenuId) === String(course.id) && (
                                                                <>
                                                                    <div
                                                                        className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[1px]"
                                                                        onClick={(e) => {
                                                                            e.preventDefault();
                                                                            e.stopPropagation();
                                                                            setActiveMenuId(null);
                                                                        }}
                                                                    />
                                                                    <div className="absolute right-0 top-full mt-1.5 w-52 bg-white border border-slate-200 rounded-xl shadow-2xl z-50 py-1.5 text-xs animate-in fade-in zoom-in-95 duration-100 divide-y divide-slate-100">
                                                                        <div className="py-1">
                                                                            <button
                                                                                type="button"
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    setActiveMenuId(null);
                                                                                    router.push(`/courses/${course.id}/chapters`);
                                                                                }}
                                                                                className="flex items-center gap-2.5 px-3.5 py-2.5 w-full text-left text-slate-700 hover:bg-slate-50 hover:text-purple-600 font-medium cursor-pointer"
                                                                            >
                                                                                <Layers size={15} className="text-purple-500 shrink-0" /> Manage Chapters
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    setActiveMenuId(null);
                                                                                    router.push(`/courses/${course.id}/settings`);
                                                                                }}
                                                                                className="flex items-center gap-2.5 px-3.5 py-2.5 w-full text-left text-slate-700 hover:bg-slate-50 hover:text-blue-600 font-medium cursor-pointer"
                                                                            >
                                                                                <Edit size={15} className="text-blue-500 shrink-0" /> Course Settings
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    setActiveMenuId(null);
                                                                                    router.push(`/courses/${course.id}/learners`);
                                                                                }}
                                                                                className="flex items-center gap-2.5 px-3.5 py-2.5 w-full text-left text-slate-700 hover:bg-slate-50 hover:text-emerald-600 font-medium cursor-pointer"
                                                                            >
                                                                                <GraduationCap size={15} className="text-emerald-500 shrink-0" /> Enrolled Learners
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    setActiveMenuId(null);
                                                                                    router.push(`/courses/${course.id}/clone`);
                                                                                }}
                                                                                className="flex items-center gap-2.5 px-3.5 py-2.5 w-full text-left text-slate-700 hover:bg-slate-50 hover:text-green-600 font-medium cursor-pointer"
                                                                            >
                                                                                <Copy size={15} className="text-green-500 shrink-0" /> Clone Course
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    setActiveMenuId(null);
                                                                                    router.push(`/courses/${course.id}/access-control`);
                                                                                }}
                                                                                className="flex items-center gap-2.5 px-3.5 py-2.5 w-full text-left text-slate-700 hover:bg-slate-50 hover:text-amber-600 font-medium cursor-pointer"
                                                                            >
                                                                                <Lock size={15} className="text-amber-500 shrink-0" /> Access Control
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    setActiveMenuId(null);
                                                                                    toggleCoursePublicStatus(course.id);
                                                                                }}
                                                                                className="flex items-center gap-2.5 px-3.5 py-2.5 w-full text-left text-slate-700 hover:bg-slate-50 font-medium cursor-pointer sm:hidden"
                                                                            >
                                                                                {course.is_public ? (
                                                                                    <>
                                                                                        <Lock size={15} className="text-slate-400 shrink-0" />
                                                                                        <span>Make Private</span>
                                                                                    </>
                                                                                ) : (
                                                                                    <>
                                                                                        <Globe size={15} className="text-emerald-500 shrink-0" />
                                                                                        <span className="text-emerald-700">Make Public</span>
                                                                                    </>
                                                                                )}
                                                                            </button>
                                                                        </div>
                                                                        <div className="py-1">
                                                                            <button
                                                                                type="button"
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    setActiveMenuId(null);
                                                                                    router.push(`/courses/${course.id}/delete`);
                                                                                }}
                                                                                className="flex items-center gap-2.5 px-3.5 py-2.5 w-full text-left text-red-600 hover:bg-red-50 font-medium cursor-pointer"
                                                                            >
                                                                                <Trash2 size={15} className="shrink-0" /> Delete Course
                                                                            </button>
                                                                        </div>
                                                                    </div>
                                                                </>
                                                            )}
                                                        </div>

                                                        {/* Desktop Actions - All Inline (hidden sm:flex) */}
                                                        <div className="hidden sm:flex items-center gap-1 ml-4 shrink-0">
                                                            <button
                                                                onClick={() => router.push(`/courses/${course.id}/settings`)}
                                                                className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                                                                title="Settings"
                                                            >
                                                                <Edit size={16} />
                                                            </button>
                                                            <button
                                                                onClick={() => router.push(`/courses/${course.id}/chapters`)}
                                                                className="p-2 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-all sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                                                                title="Manage Content"
                                                            >
                                                                <Layers size={16} />
                                                            </button>
                                                            <button
                                                                onClick={() => router.push(`/courses/${course.id}/learners`)}
                                                                className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-all sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                                                                title="View Learners"
                                                            >
                                                                <GraduationCap size={16} />
                                                            </button>
                                                            <button
                                                                onClick={() => router.push(`/courses/${course.id}/clone`)}
                                                                className="p-2 text-slate-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-all sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                                                                title="Clone Course"
                                                            >
                                                                <Copy size={16} />
                                                            </button>
                                                            <button
                                                                onClick={() => router.push(`/courses/${course.id}/access-control`)}
                                                                className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-all sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                                                                title="Access Control"
                                                            >
                                                                <Lock size={16} />
                                                            </button>
                                                            <button
                                                                onClick={() => router.push(`/courses/${course.id}/delete`)}
                                                                className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                                                                title="Delete"
                                                            >
                                                                <Trash2 size={16} />
                                                            </button>
                                                        </div>
                                                    </div>
                                                )}
                                            </Draggable>
                                        ))}
                                        {provided.placeholder}
                                    </div>
                                )}
                            </Droppable>
                        </DragDropContext>
                    )}
                </div>
            </div>

            {/* Pagination & Modals */}
            <div className="mt-8">
                {totalPages > 0 && <AdvancedPagination currentPage={page} totalPages={totalPages} totalItems={totalItems} itemsPerPage={limit} onPageChange={handlePageChange} onItemsPerPageChange={changeItemsPerPage} pageSizeOptions={[10, 20, 50, 100]} />}
            </div>

            {cloneModalOpen && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[9999] flex items-center justify-center p-4"> {/* Increased Z-Index */}
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 md:p-8">
                        <div className="flex items-center gap-3 mb-6">
                            <div className="w-10 h-10 bg-blue-50 rounded-full flex items-center justify-center"><Copy size={20} className="text-blue-600" /></div>
                            <h2 className="text-2xl font-bold text-slate-900">Clone Course</h2>
                        </div>
                        <p className="text-slate-600 mb-6">Create a copy of <strong className="text-slate-900">{courseToClone?.title}</strong>.</p>
                        <div className="mb-8">
                            <label className="block text-sm font-semibold text-slate-700 mb-2">New Course Name</label>
                            <input type="text" value={cloneName} onChange={(e) => setCloneName(e.target.value)} placeholder="e.g., Python Masterclass (Cohort 2)" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium" autoFocus onKeyPress={(e) => { if (e.key === 'Enter' && !cloning) { handleCloneCourse(); } }} />
                        </div>
                        <div className="flex justify-end gap-3">
                            <button onClick={() => { setCloneModalOpen(false); setCourseToClone(null); setCloneName(''); }} disabled={cloning} className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-medium hover:bg-slate-50">Cancel</button>
                            <button onClick={handleCloneCourse} disabled={cloning || !cloneName.trim()} className="px-5 py-2.5 rounded-xl bg-blue-600 text-white font-medium hover:bg-blue-700 shadow-lg shadow-blue-500/30 disabled:opacity-50 transition-all flex items-center gap-2">{cloning ? 'Cloning...' : 'Clone Course'}</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CourseList;
