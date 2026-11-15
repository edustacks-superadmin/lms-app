'use client';

import React, { useState, useEffect, useRef } from 'react';
import { 
    Search, Clock, Info, Edit, Trash2, BarChart3, 
    FileQuestion, Copy, FileDown, Play, Printer, 
    MoreVertical, Table, LayoutGrid, X, Award 
} from 'lucide-react';
import { useExams } from '../context/ExamContext';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { exportExamToPDF } from '../utils/pdfExport';
import DeleteConfirmationModal from './DeleteConfirmationModal';
import PrintPreviewModal from './PrintPreviewModal';
import RecordOfflineAttemptModal from './RecordOfflineAttemptModal';
import AdvancedPagination from './AdvancedPagination';
import { useInstitute } from '../context/InstituteContext';
import { SkeletonList } from './SkeletonLoader';

const ExamList = ({ activeTab = 'running', selectedCourses = [], selectedTags = [] }) => {
    const { deleteExam, cloneExam, fetchExamQuestions } = useExams();
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { institute } = useInstitute();
    const initialSearch = searchParams.get('search') || searchParams.get('q') || '';
    const [searchQuery, setSearchQuery] = useState(initialSearch);
    const [debouncedSearchQuery, setDebouncedSearchQuery] = useState(initialSearch);
    const isTypingRef = useRef(false);
    const [isSearching, setIsSearching] = useState(false);
    const [deleteModal, setDeleteModal] = useState({ isOpen: false, exam: null });
    const [printModal, setPrintModal] = useState({ isOpen: false, exam: null });
    const [offlineModal, setOfflineModal] = useState({ isOpen: false, exam: null });
    const [activeMenuId, setActiveMenuId] = useState(null);
    const [viewMode, setViewMode] = useState('table'); // 'table' or 'cards'

    // Load saved view mode preference
    useEffect(() => {
        try {
            const saved = localStorage.getItem('exams_view_mode');
            if (saved === 'cards' || saved === 'table') {
                setViewMode(saved);
            }
        } catch (e) {}
    }, []);

    const handleViewModeChange = (mode) => {
        setViewMode(mode);
        try {
            localStorage.setItem('exams_view_mode', mode);
        } catch (e) {}
    };

    // Initialize page from URL or default to 1
    const [currentPage, setCurrentPage] = useState(() => {
        const pageParam = searchParams.get('page');
        return pageParam ? parseInt(pageParam) : 1;
    });

    const [itemsPerPage, setItemsPerPage] = useState(20);
    const [exams, setExams] = useState([]);
    const [loading, setLoading] = useState(true);
    const [pagination, setPagination] = useState({
        currentPage: 1,
        totalPages: 0,
        totalCount: 0,
        hasNext: false,
        hasPrev: false
    });

    // Sync state when URL search parameter changes externally (e.g. browser back/forward)
    useEffect(() => {
        if (isTypingRef.current) return;
        const urlSearch = searchParams.get('search') || searchParams.get('q') || '';
        if (urlSearch !== searchQuery) {
            setSearchQuery(urlSearch);
            setDebouncedSearchQuery(urlSearch);
        }
    }, [searchParams]);

    // Debounce Search & sync to URL smoothly without interrupting typing
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearchQuery(searchQuery);

            const currentUrlSearch = searchParams.get('search') || searchParams.get('q') || '';
            const trimmed = searchQuery.trim();
            if (trimmed !== currentUrlSearch) {
                const params = new URLSearchParams(searchParams.toString());
                if (trimmed) {
                    params.set('search', trimmed);
                    params.delete('q');
                } else {
                    params.delete('search');
                    params.delete('q');
                }
                params.set('page', '1');
                setCurrentPage(1);
                router.replace(`${pathname}?${params.toString()}`, { scroll: false });
            }
            setTimeout(() => {
                isTypingRef.current = false;
            }, 150);
        }, 500);

        return () => clearTimeout(timer);
    }, [searchQuery]);

    // Stable URL filter params
    const courseParam = searchParams.get('courseId') || '';
    const tagsParam = searchParams.get('tags') || '';
    const [filteredCourseName, setFilteredCourseName] = useState('');

    useEffect(() => {
        if (!courseParam) {
            setFilteredCourseName('');
            return;
        }
        const fetchCourseInfo = async () => {
            try {
                const res = await fetch(`/api/admin/courses/${courseParam}`);
                if (res.ok) {
                    const data = await res.json();
                    if (data?.title) setFilteredCourseName(data.title);
                }
            } catch (err) {
                console.error('Error fetching filtered course:', err);
            }
        };
        fetchCourseInfo();
    }, [courseParam]);

    const clearCourseFilter = () => {
        const params = new URLSearchParams(searchParams.toString());
        params.delete('courseId');
        params.set('page', '1');
        router.push(`${pathname}?${params.toString()}`);
    };

    // Fetch exams from API
    useEffect(() => {
        if (institute?.id) {
            fetchExams();
        }
    }, [activeTab, currentPage, debouncedSearchQuery, institute?.id, courseParam, tagsParam]);

    const fetchExams = async () => {
        // Only trigger full skeleton loader on initial blank load
        if (exams.length === 0) {
            setLoading(true);
        } else {
            setIsSearching(true);
        }
        try {
            const params = new URLSearchParams({
                status: activeTab,
                page: currentPage.toString(),
                ...(debouncedSearchQuery && { search: debouncedSearchQuery }),
                instituteId: institute?.id
            });

            // Add course filter from URL
            if (courseParam) {
                params.set('courseId', courseParam);
            }

            // Add tags filter from URL
            if (tagsParam) {
                params.set('tags', tagsParam);
            }

            const response = await fetch(`/api/exams?${params}`);
            const data = await response.json();

            if (data.exams) {
                setExams(data.exams);
                setPagination(data.pagination);
            }
        } catch (error) {
            console.error('Error fetching exams:', error);
        } finally {
            setLoading(false);
            setIsSearching(false);
        }
    };

    const handleDeleteClick = (exam) => {
        setDeleteModal({ isOpen: true, exam });
    };

    const handleDeleteConfirm = async () => {
        if (deleteModal.exam) {
            try {
                await deleteExam(deleteModal.exam.id);
                setExams(prev => prev.filter(e => e.id !== deleteModal.exam.id));
                setDeleteModal({ isOpen: false, exam: null });
                fetchExams();
            } catch (error) {
                console.error('Error deleting exam:', error);
                alert('Failed to delete exam');
            }
        }
    };

    const handleClone = async (id) => {
        if (!window.confirm('Are you sure you want to clone this exam?')) return;
        try {
            setLoading(true);
            await cloneExam(id);
            await fetchExams();
            alert('Exam cloned successfully!');
        } catch (error) {
            console.error('Error cloning exam:', error);
            alert('Failed to clone exam');
        } finally {
            setLoading(false);
        }
    };

    const handleExportPDF = async (exam) => {
        try {
            setLoading(true);
            const questions = await fetchExamQuestions(exam.id);
            if (!questions || questions.length === 0) {
                alert('No questions found for this exam.');
                return;
            }
            await exportExamToPDF(exam, questions);
        } catch (error) {
            console.error('Error exporting PDF:', error);
            alert('Failed to export PDF');
        } finally {
            setLoading(false);
        }
    };

    const handleTakeExam = (exam) => {
        const previewUrl = `/student/exam/${exam.id}/take`;
        window.open(previewUrl, '_blank');
    };

    // Track initial mount to prevent resetting page on load
    const isFirstRun = useRef(true);

    // Reset to page 1 when tab or filters change
    useEffect(() => {
        if (isFirstRun.current) {
            isFirstRun.current = false;
            return;
        }

        // Only reset if we are NOT already on page 1
        if (currentPage !== 1) {
            setCurrentPage(1);
            const params = new URLSearchParams(searchParams.toString());
            params.set('page', '1');
            router.replace(`${pathname}?${params.toString()}`, { scroll: false });
        }
    }, [activeTab, selectedCourses, selectedTags]);

    const handlePageChange = (newPage) => {
        setCurrentPage(newPage);
        const params = new URLSearchParams(searchParams.toString());
        params.set('page', newPage.toString());
        router.push(`${pathname}?${params.toString()}`);
    };

    const handleItemsPerPageChange = (newItemsPerPage) => {
        setItemsPerPage(newItemsPerPage);
        setCurrentPage(1);
    };

    // Cleaned Action Buttons Component
    const renderActionButtons = (exam, isNearBottom = false) => {
        const isMenuOpen = activeMenuId === exam.id;
        return (
            <div className="flex items-center justify-end gap-1 sm:gap-1.5 relative">
                <button
                    type="button"
                    className="px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors flex items-center gap-1 sm:gap-1.5 shrink-0 cursor-pointer"
                    onClick={(e) => {
                        e.stopPropagation();
                        router.push(`/exams/${exam.id}/statistics`);
                    }}
                    title="View Statistics"
                >
                    <BarChart3 size={15} />
                    <span className="hidden md:inline">Stats</span>
                    {exam.attempts_count > 0 && (
                        <span className="px-1.5 py-0.2 bg-blue-600 text-white rounded-full text-[10px] leading-tight font-bold">
                            {exam.attempts_count}
                        </span>
                    )}
                </button>

                <button
                    type="button"
                    className="px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors flex items-center gap-1 sm:gap-1.5 shrink-0 cursor-pointer"
                    onClick={(e) => {
                        e.stopPropagation();
                        router.push(`/exams/${exam.id}/questions`);
                    }}
                    title="Manage Questions"
                >
                    <FileQuestion size={15} />
                    <span className="hidden md:inline">Questions</span>
                </button>

                <button
                    type="button"
                    className="p-1.5 text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors flex items-center justify-center shrink-0 cursor-pointer"
                    onClick={(e) => {
                        e.stopPropagation();
                        router.push(`/exams/edit/${exam.id}`);
                    }}
                    title="Edit Exam"
                >
                    <Edit size={15} />
                </button>

                {/* More Options Dropdown */}
                <div className="relative">
                    <button
                        type="button"
                        className={`p-1.5 rounded-lg border transition-colors flex items-center justify-center shrink-0 ${
                            isMenuOpen 
                                ? 'bg-blue-50 text-blue-700 border-blue-300 ring-2 ring-blue-100' 
                                : 'text-gray-500 hover:text-gray-900 bg-gray-50 hover:bg-gray-100 border-gray-200'
                        }`}
                        onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setActiveMenuId(isMenuOpen ? null : exam.id);
                        }}
                        title="More Options"
                    >
                        <MoreVertical size={15} />
                    </button>

                    {isMenuOpen && (
                        <>
                            {/* Backdrop to capture outside clicks reliably without document-level event listener traps */}
                            <div 
                                className="fixed inset-0 z-40 bg-transparent"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveMenuId(null);
                                }} 
                            />

                            <div
                                onClick={(e) => e.stopPropagation()}
                                className={`absolute right-0 ${
                                    isNearBottom 
                                        ? 'bottom-full mb-1.5 origin-bottom-right' 
                                        : 'top-full mt-1.5 origin-top-right'
                                } w-48 bg-white rounded-xl shadow-2xl border border-gray-200 py-1.5 z-50 text-left ring-1 ring-black/5 animate-in fade-in zoom-in-95 duration-100`}
                            >
                                <button
                                    type="button"
                                    onClick={() => {
                                        setActiveMenuId(null);
                                        handleTakeExam(exam);
                                    }}
                                    className="w-full px-3 py-2 text-xs font-medium text-gray-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2.5 transition-colors"
                                >
                                    <Play size={14} className="text-emerald-600" />
                                    <span>Preview Test</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setActiveMenuId(null);
                                        handleClone(exam.id);
                                    }}
                                    className="w-full px-3 py-2 text-xs font-medium text-gray-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2.5 transition-colors"
                                >
                                    <Copy size={14} className="text-orange-600" />
                                    <span>Clone Exam</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setActiveMenuId(null);
                                        handleExportPDF(exam);
                                    }}
                                    className="w-full px-3 py-2 text-xs font-medium text-gray-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2.5 transition-colors"
                                >
                                    <FileDown size={14} className="text-purple-600" />
                                    <span>Export PDF</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setActiveMenuId(null);
                                        setPrintModal({ isOpen: true, exam });
                                    }}
                                    className="w-full px-3 py-2 text-xs font-medium text-gray-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2.5 transition-colors"
                                >
                                    <Printer size={14} className="text-slate-600" />
                                    <span>Print Preview</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setActiveMenuId(null);
                                        setOfflineModal({ isOpen: true, exam });
                                    }}
                                    className="w-full px-3 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-50 flex items-center gap-2.5 transition-colors"
                                >
                                    <Award size={14} className="text-emerald-600" />
                                    <span>Record Offline Score</span>
                                </button>
                                <div className="border-t border-gray-100 my-1"></div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setActiveMenuId(null);
                                        handleDeleteClick(exam);
                                    }}
                                    className="w-full px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 flex items-center gap-2.5 transition-colors"
                                >
                                    <Trash2 size={14} />
                                    <span>Delete Exam</span>
                                </button>
                            </div>
                        </>
                    )}
                </div>
            </div>
        );
    };

    return (
        <div className="w-full">
            {/* Top Controls */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 sm:mb-6 gap-3 sm:gap-4">
                <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-gray-900">
                        {activeTab === 'running' ? 'Running Tests' : activeTab === 'upcoming' ? 'Upcoming Tests' : 'Completed Tests'}
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                        Showing {pagination.totalCount > 0 ? ((currentPage - 1) * 20) + 1 : 0}-{Math.min(currentPage * 20, pagination.totalCount)} of {pagination.totalCount} {activeTab} exams
                    </p>
                </div>

                <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
                    {/* Search Input with Clear Button */}
                    <div className="relative flex-1 sm:w-64 md:w-80">
                        <input
                            type="text"
                            placeholder="Search exams..."
                            value={searchQuery}
                            onChange={(e) => {
                                isTypingRef.current = true;
                                setSearchQuery(e.target.value);
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    setDebouncedSearchQuery(searchQuery);
                                }
                            }}
                            className="w-full pl-4 pr-16 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-sm"
                        />
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-gray-400">
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        isTypingRef.current = false;
                                        setSearchQuery('');
                                        setDebouncedSearchQuery('');
                                    }}
                                    className="text-gray-400 hover:text-gray-600 p-0.5 rounded transition-colors cursor-pointer"
                                    title="Clear search"
                                >
                                    <X size={14} />
                                </button>
                            )}
                            {isSearching || (loading && exams.length === 0) ? (
                                <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                            ) : (
                                <Search size={16} />
                            )}
                        </div>
                    </div>

                    {/* Record Offline Attempt Button */}
                    <button
                        type="button"
                        onClick={() => setOfflineModal({ isOpen: true, exam: null })}
                        className="px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:scale-95 transition-all shadow-sm flex items-center gap-1.5 shrink-0 cursor-pointer"
                        title="Record an offline test score or mock test"
                    >
                        <Award size={14} />
                        <span className="hidden sm:inline">Offline Attempt</span>
                        <span className="sm:hidden">Offline</span>
                    </button>

                    {/* View Mode Toggle: Table / Cards */}
                    <div className="inline-flex items-center bg-gray-100 p-1 rounded-lg border border-gray-200 shrink-0">
                        <button
                            type="button"
                            onClick={() => handleViewModeChange('table')}
                            className={`px-2 py-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-1 cursor-pointer ${
                                viewMode === 'table'
                                    ? 'bg-white text-gray-900 shadow-sm font-semibold'
                                    : 'text-gray-600 hover:text-gray-900'
                            }`}
                            title="Compact Table View"
                        >
                            <Table size={14} />
                            <span className="hidden sm:inline">Table</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleViewModeChange('cards')}
                            className={`px-2 py-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-1 cursor-pointer ${
                                viewMode === 'cards'
                                    ? 'bg-white text-gray-900 shadow-sm font-semibold'
                                    : 'text-gray-600 hover:text-gray-900'
                            }`}
                            title="Card View"
                        >
                            <LayoutGrid size={14} />
                            <span className="hidden sm:inline">Cards</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Active URL Filters Pill Bar */}
            {(courseParam || tagsParam) && (
                <div className="flex flex-wrap items-center gap-2 mb-3 px-1 animate-in fade-in duration-200">
                    <span className="text-xs text-gray-500 font-medium">Filtered by:</span>
                    {courseParam && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 shadow-xs">
                            <span className="max-w-[280px] sm:max-w-md truncate" title={filteredCourseName || `Course #${courseParam}`}>
                                Course: {filteredCourseName || `#${courseParam}`}
                            </span>
                            <button
                                type="button"
                                onClick={clearCourseFilter}
                                className="p-0.5 hover:bg-blue-200/70 rounded-full transition-colors cursor-pointer text-blue-600 hover:text-blue-800"
                                title="Remove course filter"
                            >
                                <X size={13} />
                            </button>
                        </span>
                    )}
                    {tagsParam && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200 shadow-xs">
                            <span>Tags Filter</span>
                            <button
                                type="button"
                                onClick={() => {
                                    const params = new URLSearchParams(searchParams.toString());
                                    params.delete('tags');
                                    params.set('page', '1');
                                    router.push(`${pathname}?${params.toString()}`);
                                }}
                                className="p-0.5 hover:bg-slate-200 rounded-full transition-colors cursor-pointer text-slate-500 hover:text-slate-800"
                                title="Remove tags filter"
                            >
                                <X size={13} />
                            </button>
                        </span>
                    )}
                </div>
            )}

            {/* Exam Items Content */}
            {loading ? (
                <SkeletonList count={5} />
            ) : exams.length === 0 ? (
                <div className="p-12 text-center bg-gray-50 rounded-xl border border-dashed border-gray-200 text-gray-500">
                    {searchQuery
                        ? 'No exams match your search.'
                        : `No ${activeTab} exams found.`}
                </div>
            ) : viewMode === 'table' ? (
                /* Compact Table View */
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto overflow-y-visible w-full">
                        <table className="w-full text-left border-collapse min-w-[640px]">
                            <thead>
                                <tr className="bg-slate-50/80 border-b border-gray-200 text-gray-500 text-[11px] uppercase font-bold tracking-wider">
                                    <th className="py-3 px-4 w-12 text-center">#</th>
                                    <th className="py-3 px-4 min-w-[320px]">Exam & Course</th>
                                    <th className="py-3 px-4 whitespace-nowrap">Format</th>
                                    <th className="py-3 px-4 whitespace-nowrap">Schedule</th>
                                    <th className="py-3 px-4 text-center whitespace-nowrap">Attempts</th>
                                    <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 text-sm">
                                {exams.map((exam, index) => {
                                    const rowNumber = ((currentPage - 1) * 20) + index + 1;
                                    const isNearBottom = index >= exams.length - 4 && exams.length > 4;
                                    const isRowMenuOpen = activeMenuId === exam.id;

                                    return (
                                        <tr 
                                            key={exam.id} 
                                            className={`hover:bg-slate-50/80 transition-colors group ${
                                                isRowMenuOpen ? 'relative z-30 bg-blue-50/30' : ''
                                            }`}
                                        >
                                            {/* S.No */}
                                            <td className="py-3.5 px-4 text-center text-xs text-gray-400 font-mono">
                                                {rowNumber}
                                            </td>

                                            {/* Exam Title & Course */}
                                            <td className="py-3.5 px-4">
                                                <div className="flex items-start gap-2 mb-1">
                                                    <span
                                                        onClick={() => router.push(`/exams/edit/${exam.id}`)}
                                                        className="font-semibold text-gray-900 group-hover:text-blue-600 cursor-pointer transition-colors leading-snug line-clamp-2"
                                                        title={exam.title}
                                                    >
                                                        {exam.title}
                                                    </span>
                                                    <span className={`shrink-0 px-2 py-0.2 text-[10px] font-bold rounded-full border ${
                                                        exam.is_active
                                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                            : 'bg-amber-50 text-amber-700 border-amber-200'
                                                    }`}>
                                                        {exam.is_active ? 'Active' : 'Draft'}
                                                    </span>
                                                </div>

                                                <div className="text-xs text-gray-500 flex items-center gap-1.5 flex-wrap">
                                                    {exam.course_exams && exam.course_exams.length > 0 ? (
                                                        exam.course_exams.map((ce, idx) => (
                                                            <span key={ce.courses?.id || idx} className="flex items-center">
                                                                {idx > 0 && <span className="mr-1 text-gray-300">•</span>}
                                                                <span
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        router.push(`/courses/${ce.courses?.id}/chapters`);
                                                                    }}
                                                                    title={ce.courses?.title}
                                                                    className="text-blue-600 hover:underline cursor-pointer font-medium break-words leading-relaxed"
                                                                >
                                                                    {ce.courses?.title}
                                                                </span>
                                                            </span>
                                                        ))
                                                    ) : (
                                                        <span className="text-gray-400 italic">Not assigned to course</span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Questions, Marks & Duration */}
                                            <td className="py-3.5 px-4 whitespace-nowrap text-xs text-gray-600">
                                                <div>
                                                    <span className="font-semibold text-gray-900">{exam.number_of_questions || 0}</span> Qs • <span className="font-semibold text-gray-900">{exam.total_marks || 0}</span> marks
                                                </div>
                                                <div className="text-gray-400 mt-0.5">{exam.duration_minutes} mins</div>
                                            </td>

                                            {/* Schedule Date */}
                                            <td className="py-3.5 px-4 whitespace-nowrap text-xs text-gray-600">
                                                <div className="font-medium text-gray-900">
                                                    {exam.start_date ? new Date(exam.start_date).toLocaleDateString('en-GB', {
                                                        day: '2-digit', month: 'short', year: 'numeric'
                                                    }) : 'N/A'}
                                                </div>
                                                <div className="text-gray-400 mt-0.5">
                                                    {exam.start_date ? new Date(exam.start_date).toLocaleTimeString('en-GB', {
                                                        hour: '2-digit', minute: '2-digit', hour12: true
                                                    }) : ''}
                                                </div>
                                            </td>

                                            {/* Attempts */}
                                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                                                <button
                                                    onClick={() => router.push(`/exams/${exam.id}/statistics`)}
                                                    className={`px-2.5 py-1 rounded-full text-xs font-bold transition-all ${
                                                        exam.attempts_count > 0
                                                            ? 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 hover:scale-105 active:scale-95'
                                                            : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                                                    }`}
                                                    title="View Statistics"
                                                >
                                                    {exam.attempts_count || 0} {exam.attempts_count === 1 ? 'Attempt' : 'Attempts'}
                                                </button>
                                            </td>

                                            {/* Actions */}
                                            <td className={`py-3.5 px-4 text-right whitespace-nowrap ${
                                                isRowMenuOpen ? 'relative z-40' : ''
                                            }`}>
                                                {renderActionButtons(exam, isNearBottom)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : (
                /* Card View with Aligned Badge & Clean Actions */
                <div className="flex flex-col gap-4">
                    {exams.map((exam, index) => {
                        const isNearBottom = index >= exams.length - 3 && exams.length > 3;
                        return (
                            <div
                                key={exam.id}
                                className="group flex flex-col xl:flex-row gap-4 sm:gap-6 p-3.5 sm:p-5 bg-white border border-gray-200 rounded-xl shadow-xs hover:shadow-md hover:border-blue-200 transition-all"
                            >
                                <div className="flex-1 min-w-0">
                                    {/* Title and Badge Perfectly Aligned */}
                                    <div className="flex items-start justify-between gap-3 mb-2">
                                        <h3
                                            className="text-base sm:text-lg font-bold text-gray-900 group-hover:text-blue-600 cursor-pointer transition-colors leading-snug"
                                            onClick={() => router.push(`/exams/edit/${exam.id}`)}
                                        >
                                            {exam.title}
                                        </h3>
                                        <span className={`shrink-0 px-2.5 py-0.5 text-xs font-semibold rounded-full border ${
                                            exam.is_active
                                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                : 'bg-amber-50 text-amber-700 border-amber-200'
                                        }`}>
                                            {exam.is_active ? 'Active' : 'Draft'}
                                        </span>
                                    </div>

                                    <div className="text-sm text-gray-500 mb-2 flex items-center gap-2">
                                        <span className="font-medium text-gray-400 text-xs uppercase tracking-wider">Course:</span>
                                        {exam.course_exams && exam.course_exams.length > 0 ? (
                                            <div className="flex flex-wrap gap-1">
                                                {exam.course_exams.map((ce, idx) => (
                                                    <span key={ce.courses?.id || idx} className="flex items-center">
                                                        {idx > 0 && <span className="mr-1 text-gray-300">•</span>}
                                                        <span
                                                            className="text-blue-600 hover:underline cursor-pointer font-medium break-words leading-relaxed"
                                                            title={ce.courses?.title}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                router.push(`/courses/${ce.courses?.id}/chapters`);
                                                            }}
                                                        >
                                                            {ce.courses?.title}
                                                        </span>
                                                    </span>
                                                ))}
                                            </div>
                                        ) : (
                                            <span className="text-gray-400 italic text-xs">Not assigned to any course</span>
                                        )}
                                    </div>

                                    <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-gray-600 mt-2">
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-gray-400">Start:</span>
                                            <span className="font-medium text-gray-900">
                                                {exam.start_date ? new Date(exam.start_date).toLocaleString('en-GB', {
                                                    day: '2-digit', month: 'short', year: 'numeric',
                                                    hour: '2-digit', minute: '2-digit', hour12: true
                                                }) : 'N/A'}
                                            </span>
                                        </div>
                                        {exam.end_date && (
                                            <div className="flex items-center gap-1.5">
                                                <span className="text-gray-400">End:</span>
                                                <span className="font-medium text-gray-900">
                                                    {new Date(exam.end_date).toLocaleString('en-GB', {
                                                        day: '2-digit', month: 'short', year: 'numeric',
                                                        hour: '2-digit', minute: '2-digit', hour12: true
                                                    })}
                                                </span>
                                            </div>
                                        )}
                                    </div>

                                    {exam.description && (
                                        <p className="mt-2.5 text-xs sm:text-sm text-gray-500 line-clamp-2">
                                            {exam.description}
                                        </p>
                                    )}
                                </div>

                                <div className="flex flex-col sm:flex-row xl:flex-col justify-between items-start sm:items-center xl:items-end gap-4 border-t xl:border-t-0 xl:border-l border-gray-100 pt-4 xl:pt-0 xl:pl-6 shrink-0">
                                    <div className="flex flex-wrap sm:flex-col gap-y-2 gap-x-4 text-xs text-gray-600">
                                        <div className="flex items-center gap-1.5">
                                            <Clock size={14} className="text-gray-400" />
                                            <span>{exam.duration_minutes} mins</span>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <Info size={14} className="text-gray-400" />
                                            <span>{exam.total_marks || 0} marks • {exam.number_of_questions || 0} Qs</span>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <BarChart3 size={14} className="text-gray-400" />
                                            <button
                                                onClick={() => router.push(`/exams/${exam.id}/statistics`)}
                                                className={`font-semibold hover:underline ${exam.attempts_count > 0 ? 'text-blue-600' : 'text-gray-500'}`}
                                            >
                                                {exam.attempts_count || 0} Attempts
                                            </button>
                                        </div>
                                    </div>

                                    {renderActionButtons(exam, isNearBottom)}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Pagination Controls */}
            {pagination.totalPages > 1 && (
                <div className="mt-8">
                    <AdvancedPagination
                        currentPage={currentPage}
                        totalPages={pagination.totalPages}
                        totalItems={pagination.totalCount}
                        itemsPerPage={itemsPerPage}
                        onPageChange={handlePageChange}
                        onItemsPerPageChange={handleItemsPerPageChange}
                        pageSizeOptions={[10, 20, 50, 100]}
                    />
                </div>
            )}

            {/* Print Preview Modal */}
            <PrintPreviewModal
                isOpen={printModal.isOpen}
                onClose={() => setPrintModal({ isOpen: false, exam: null })}
                exam={printModal.exam}
                onPreview={(queryString) => {
                    window.open(`/exams/${printModal.exam.id}/print?${queryString}`, '_blank');
                }}
            />

            {/* Delete Confirmation Modal */}
            <DeleteConfirmationModal
                isOpen={deleteModal.isOpen}
                onClose={() => setDeleteModal({ isOpen: false, exam: null })}
                onConfirm={handleDeleteConfirm}
                title="Delete Exam"
                message="Deleting this exam will remove all associated questions and student results. This action cannot be undone."
                itemName={deleteModal.exam?.title}
                confirmText="Delete Exam"
            />

            {/* Record Offline Attempt Modal */}
            <RecordOfflineAttemptModal
                isOpen={offlineModal.isOpen}
                initialExam={offlineModal.exam}
                onClose={() => setOfflineModal({ isOpen: false, exam: null })}
                onSuccess={() => {}}
            />
        </div>
    );
};

export default ExamList;
