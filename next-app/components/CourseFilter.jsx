'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Search, X, ChevronDown, Check, BookOpen } from 'lucide-react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useInstitute } from '../context/InstituteContext';

const CourseFilter = () => {
    const router = useRouter();
    const searchParams = useSearchParams();
    const pathname = usePathname();
    const { institute } = useInstitute();

    // Dropdown State
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef(null);

    // Data State
    const [courses, setCourses] = useState([]);
    const [loading, setLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(true);

    // Derived state
    const currentCourseId = searchParams.get('courseId');
    const selectedCourse = courses.find(c => String(c.id) === String(currentCourseId));

    // Close dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Fetch courses with debounce
    useEffect(() => {
        const timer = setTimeout(() => {
            if (isOpen) {
                fetchCourses(1, true);
            }
        }, 300);
        return () => clearTimeout(timer);
    }, [searchTerm, institute?.id, isOpen]);

    // Initial fetch for pre-selected course
    useEffect(() => {
        const fetchInitialCourse = async () => {
            if (currentCourseId && !selectedCourse && !loading) {
                try {
                    const response = await fetch(`/api/admin/courses/${currentCourseId}`);
                    if (response.ok) {
                        const courseData = await response.json();
                        if (courseData) {
                            setCourses(prev => {
                                if (prev.some(c => String(c.id) === String(courseData.id))) return prev;
                                return [courseData, ...prev];
                            });
                        }
                    }
                } catch (error) {
                    console.error('Error fetching initial course:', error);
                }
            }
        };

        if (currentCourseId) {
            fetchInitialCourse();
        }
    }, [currentCourseId]);

    const fetchCourses = async (pageNum, reset = false) => {
        if (!institute?.id) return;

        setLoading(true);
        try {
            const params = new URLSearchParams({
                page: pageNum.toString(),
                limit: '15',
                search: searchTerm,
                institute_id: institute.id,
                archived: 'false'
            });

            const response = await fetch(`/api/admin/courses?${params}`);
            const data = await response.json();

            if (data.data) {
                setCourses(prev => {
                    const newCourses = reset ? data.data : [...prev, ...data.data];
                    return Array.from(new Map(newCourses.map(c => [c.id, c])).values());
                });
                setHasMore(data.pagination?.hasNext || false);
                setPage(pageNum);
            }
        } catch (error) {
            console.error('Error fetching courses:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleCourseSelect = (course) => {
        const params = new URLSearchParams(searchParams.toString());
        if (!course) {
            params.delete('courseId');
        } else {
            if (String(course.id) === String(currentCourseId)) {
                params.delete('courseId'); // Toggle off if clicked again
            } else {
                params.set('courseId', String(course.id));
            }
        }
        params.set('page', '1');
        setIsOpen(false);
        setSearchTerm('');
        router.push(`${pathname}?${params.toString()}`);
    };

    const loadMore = (e) => {
        e.stopPropagation();
        if (!loading && hasMore) {
            fetchCourses(page + 1);
        }
    };

    const selectedTitle = selectedCourse ? selectedCourse.title : (currentCourseId ? 'Loading course...' : 'All Courses');

    return (
        <div className="mt-auto pt-4" ref={containerRef}>
            <div className="flex items-center justify-between gap-2 mb-2 px-1">
                <div className="flex items-center gap-2">
                    <BookOpen size={14} className="text-slate-400" />
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Filter by Course</span>
                </div>
                {currentCourseId && (
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            handleCourseSelect(null);
                        }}
                        className="text-[10px] text-red-500 hover:bg-red-50 px-1.5 py-0.5 rounded font-medium transition-colors cursor-pointer"
                    >
                        Clear
                    </button>
                )}
            </div>

            <div className="relative">
                {/* Trigger Button */}
                <button
                    type="button"
                    onClick={() => setIsOpen(!isOpen)}
                    title={selectedTitle}
                    className={`
                        w-full flex items-center justify-between px-3 py-2.5 bg-white border rounded-xl text-xs sm:text-sm transition-all duration-200 cursor-pointer
                        ${isOpen ? 'border-blue-500 ring-2 ring-blue-500/10' : 'border-slate-200 hover:border-slate-300'}
                        ${currentCourseId ? 'text-blue-700 bg-blue-50/50 border-blue-200 font-medium' : 'text-slate-600'}
                    `}
                >
                    <span className="truncate pr-2 text-left" title={selectedTitle}>
                        {selectedTitle}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                        {currentCourseId && (
                            <span
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handleCourseSelect(null);
                                }}
                                className="p-0.5 hover:bg-blue-100 rounded text-slate-400 hover:text-slate-600"
                                title="Clear course filter"
                            >
                                <X size={13} />
                            </span>
                        )}
                        <ChevronDown size={16} className={`text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                    </div>
                </button>

                {/* Dropdown Menu - Extended width with clean multi-line display */}
                {isOpen && (
                    <div className="absolute z-50 bottom-full left-0 w-[320px] sm:w-[380px] md:w-[420px] max-w-[calc(100vw-32px)] mb-2 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-100 origin-bottom">
                        {/* Search Input */}
                        <div className="p-2.5 border-b border-slate-100 bg-slate-50/50">
                            <div className="relative">
                                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    autoFocus
                                    placeholder="Search courses (e.g. 509, JDO, Civil)..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                                />
                            </div>
                        </div>

                        {/* List */}
                        <div className="max-h-[280px] overflow-y-auto p-1.5 custom-scrollbar">
                            <style jsx>{`
                                .custom-scrollbar::-webkit-scrollbar { width: 5px; }
                                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                                .custom-scrollbar::-webkit-scrollbar-thumb { background-color: #cbd5e1; border-radius: 4px; }
                            `}</style>

                            <button
                                type="button"
                                onClick={() => handleCourseSelect(null)}
                                className={`
                                    w-full text-left px-3 py-2 rounded-lg text-xs sm:text-sm flex items-center justify-between hover:bg-slate-50 transition-colors mb-1 cursor-pointer
                                    ${!currentCourseId ? 'bg-blue-50 text-blue-700 font-semibold border border-blue-200/50' : 'text-slate-600'}
                                `}
                            >
                                <span className="font-medium">All Courses</span>
                                {!currentCourseId && <Check size={14} className="text-blue-600" />}
                            </button>

                            {courses.map(course => {
                                const isSelected = String(currentCourseId) === String(course.id);
                                return (
                                    <button
                                        key={course.id}
                                        type="button"
                                        onClick={() => handleCourseSelect(course)}
                                        title={course.title}
                                        className={`
                                            w-full text-left px-3 py-2.5 rounded-lg text-xs sm:text-sm flex items-start justify-between gap-2 hover:bg-slate-50 transition-colors mb-1 cursor-pointer
                                            ${isSelected ? 'bg-blue-50 text-blue-700 font-medium border border-blue-200/70' : 'text-slate-700 hover:text-slate-900'}
                                        `}
                                    >
                                        <div className="flex-1 min-w-0 pr-1">
                                            <div className="whitespace-normal break-words leading-snug">
                                                {course.title}
                                            </div>
                                            {course.course_code && (
                                                <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                                                    Code: {course.course_code}
                                                </div>
                                            )}
                                        </div>
                                        {isSelected && <Check size={15} className="text-blue-600 shrink-0 mt-0.5" />}
                                    </button>
                                );
                            })}

                            {loading && (
                                <div className="text-xs text-center py-3 text-slate-400 flex items-center justify-center gap-2">
                                    <div className="w-3.5 h-3.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                                    <span>Loading courses...</span>
                                </div>
                            )}

                            {!loading && courses.length === 0 && (
                                <div className="text-xs text-center py-4 text-slate-400">No courses found</div>
                            )}

                            {!loading && hasMore && (
                                <button
                                    type="button"
                                    onClick={loadMore}
                                    className="w-full text-xs text-blue-600 hover:bg-blue-50 py-2 rounded-lg mt-1 font-medium transition-colors cursor-pointer"
                                >
                                    Load more...
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default CourseFilter;
