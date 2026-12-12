'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useParams, useRouter, usePathname, useSearchParams } from 'next/navigation';
import { ArrowLeft, Search, Trash2, Plus, X, Edit2, Upload, CheckCircle, FileQuestion, Filter, Sparkles, Zap, FileText, ExternalLink, BookOpen, ChevronDown, ChevronRight, Scale, Target, Hash, Check } from 'lucide-react';
import { useQuestionFolders } from '../context/QuestionFolderContext';
import { useQuestions } from '../context/QuestionContext';
import MathText from './MathText';
import AdvancedPagination from './AdvancedPagination';
import QuestionUsages from './QuestionUsages';
import ClassifyFolderSubjectsModal from './ClassifyFolderSubjectsModal';
import BulkAIExplanationModal from './BulkAIExplanationModal';
import { splitDescriptionAndLinks } from './LinkifiedText';
import { isNatQuestion, parseNatTarget, formatNatAnswerDisplay, resolveMarks } from '../utils/natEvaluator';
import { buildGoogleQuestionSearchUrl } from '../utils/googleQuestionSearch';

const sortOptions = (options) => {
    if (!options || !Array.isArray(options)) return [];
    return [...options].sort((a, b) => {
        if (a.option_order != null && b.option_order != null && a.option_order !== b.option_order) {
            return Number(a.option_order) - Number(b.option_order);
        }
        const labelA = (a.option_label || '').toLowerCase();
        const labelB = (b.option_label || '').toLowerCase();
        return labelA.localeCompare(labelB);
    });
};

const stripExplanationHeader = (text) => {
    if (!text || typeof text !== 'string') return text;
    return text
        .replace(/^\s*<p[^>]*>\s*<(?:strong|b)>\s*Explanation\s*[:\-]?\s*<\/(?:strong|b)>\s*(?:<br\s*\/?>)?\s*/i, '<p>')
        .replace(/^\s*<p[^>]*>\s*<(?:strong|b)>\s*Explanation\s*[:\-]?\s*<\/(?:strong|b)>\s*<\/p>\s*/i, '')
        .replace(/^\s*<p[^>]*>\s*Explanation\s*[:\-]?\s*<\/p>\s*/i, '')
        .replace(/^\s*(?:\*\*)?Explanation\s*[:\-]?(?:\*\*)?\s*(?:<br\s*\/?>)?\s*/i, '')
        .trim();
};

const FolderQuestions = () => {
    const { id } = useParams();
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const currentQuery = searchParams?.toString() ? `?${searchParams.toString()}` : '';
    const currentUrl = `${pathname}${currentQuery}`;
    const returnUrl = searchParams.get('returnUrl') || '/questions/folders';
    const urlPage = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const urlPerPage = Math.max(1, parseInt(searchParams.get('perPage') || '50', 10) || 50);
    const urlSearch = searchParams.get('search') || '';
    const urlSubjectId = searchParams.get('subjectId') || searchParams.get('subject_id') || '';
    const { folders, getFolderDetails, getFolderQuestions, removeQuestionFromFolder, addQuestionToFolder, reorderFolderQuestions, bulkRemoveQuestionsFromFolder, getQuestionsUsage } = useQuestionFolders();
    const { questions: allQuestions, fetchQuestions } = useQuestions();

    // Optimistically initialize from context if available
    const [folder, setFolder] = useState(() => folders.find(f => f.id === id) || null);
    const [folderQuestions, setFolderQuestions] = useState([]);
    const [folderSubjects, setFolderSubjects] = useState([]);
    const [selectedSubjectId, setSelectedSubjectId] = useState(urlSubjectId);
    const [isSubjectDropdownOpen, setIsSubjectDropdownOpen] = useState(false);
    const [subjectFilterSearch, setSubjectFilterSearch] = useState('');
    const [expandedSubjectNodes, setExpandedSubjectNodes] = useState(new Set());
    const subjectDropdownRef = useRef(null);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState(urlSearch);
    const [showAddModal, setShowAddModal] = useState(false);
    const [showClassifyModal, setShowClassifyModal] = useState(false);
    const [showBulkAIModal, setShowBulkAIModal] = useState(false);
    const [bulkModalInitialMode, setBulkModalInitialMode] = useState('explanations_only');
    const [draggedIndex, setDraggedIndex] = useState(null);
    const [draggableIndex, setDraggableIndex] = useState(null);
    const [selectedQuestionIds, setSelectedQuestionIds] = useState(new Set());

    const [dragOverIndex, setDragOverIndex] = useState(null);
    const [expandedQuestionIds, setExpandedQuestionIds] = useState(new Set());
    const [questionUsage, setQuestionUsage] = useState({});

    // Pagination State synced with URL
    const [currentPage, setCurrentPage] = useState(urlPage);
    const [perPage, setPerPage] = useState(urlPerPage);
    const [totalQuestions, setTotalQuestions] = useState(0);

    const updateFolderUrl = ({
        page: nextPage = currentPage,
        perPage: nextPerPage = perPage,
        search: nextSearch = searchTerm,
        subjectId: nextSubjectId = selectedSubjectId
    }, { replace = false } = {}) => {
        const params = new URLSearchParams(searchParams?.toString() || '');
        params.set('page', String(nextPage));
        if (nextPerPage !== 50) {
            params.set('perPage', String(nextPerPage));
        } else {
            params.delete('perPage');
        }
        if (nextSearch) {
            params.set('search', nextSearch);
        } else {
            params.delete('search');
        }
        if (nextSubjectId) {
            params.set('subjectId', nextSubjectId);
        } else {
            params.delete('subjectId');
            params.delete('subject_id');
        }
        const qs = params.toString();
        const target = qs ? `${pathname}?${qs}` : pathname;
        if (replace) {
            router.replace(target);
        } else {
            router.push(target);
        }
    };

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (subjectDropdownRef.current && !subjectDropdownRef.current.contains(e.target)) {
                setIsSubjectDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const subjectTree = useMemo(() => {
        const byId = new Map();
        const childrenByParent = new Map();
        (folderSubjects || []).forEach(s => byId.set(String(s.id), s));
        (folderSubjects || []).forEach(s => {
            const pid = s.parent_id ? String(s.parent_id) : null;
            if (pid && byId.has(pid)) {
                if (!childrenByParent.has(pid)) childrenByParent.set(pid, []);
                childrenByParent.get(pid).push(s);
            }
        });
        childrenByParent.forEach(list => list.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)));
        const roots = (folderSubjects || [])
            .filter(s => !s.parent_id || !byId.has(String(s.parent_id)))
            .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
        const totalTagged = roots.reduce((acc, r) => acc + (r.count || 0), 0);
        return { byId, childrenByParent, roots, totalTagged };
    }, [folderSubjects]);

    const selectedSubjectLabel = useMemo(() => {
        if (!selectedSubjectId) {
            return `All Subjects${subjectTree.totalTagged > 0 ? ` (${subjectTree.totalTagged})` : ''}`;
        }
        const found = subjectTree.byId.get(String(selectedSubjectId));
        return found ? `${found.name} (${found.count})` : 'Filtered Subject';
    }, [selectedSubjectId, subjectTree]);

    const handleSelectSubjectFilter = (val) => {
        setSelectedSubjectId(val);
        setCurrentPage(1);
        setIsSubjectDropdownOpen(false);
        updateFolderUrl({ page: 1, perPage, search: searchTerm, subjectId: val }, { replace: true });
    };

    const toggleSubjectNodeExpand = (nodeId, e) => {
        e.stopPropagation();
        setExpandedSubjectNodes(prev => {
            const next = new Set(prev);
            if (next.has(nodeId)) next.delete(nodeId);
            else next.add(nodeId);
            return next;
        });
    };

    useEffect(() => {
        setCurrentPage((prev) => (prev === urlPage ? prev : urlPage));
        setPerPage((prev) => (prev === urlPerPage ? prev : urlPerPage));
        setSearchTerm((prev) => (prev === urlSearch ? prev : urlSearch));
        setSelectedSubjectId((prev) => (prev === urlSubjectId ? prev : urlSubjectId));
    }, [urlPage, urlPerPage, urlSearch, urlSubjectId]);

    // Fetch specific folder details on mount to ensure fresh data
    useEffect(() => {
        const fetchDetails = async () => {
            const result = await getFolderDetails(id);
            if (result.success) {
                setFolder(result.data);
            }
        };
        fetchDetails();
    }, [id]);

    useEffect(() => {
        loadFolderQuestions();
    }, [id, currentPage, perPage, searchTerm, selectedSubjectId]);

    const loadFolderQuestions = async () => {
        setLoading(true);
        const result = await getFolderQuestions(id, {
            page: currentPage,
            limit: perPage,
            search: searchTerm,
            subjectId: selectedSubjectId
        });
        if (result.success) {
            setFolderQuestions(result.data);
            setTotalQuestions(result.count || 0);
            if (result.availableSubjects) {
                setFolderSubjects(result.availableSubjects);
            }
            setSelectedQuestionIds(new Set());

            if (result.data && result.data.length > 0) {
                const questionIds = result.data.map(q => q.question_id);
                const usageResult = await getQuestionsUsage(questionIds);

                if (usageResult.success && usageResult.data) {
                    const usageMap = {};
                    usageResult.data.forEach(item => {
                        if (!usageMap[item.question_id]) {
                            usageMap[item.question_id] = [];
                        }
                        usageMap[item.question_id].push(item);
                    });
                    setQuestionUsage(usageMap);
                }
            } else {
                setQuestionUsage({});
            }
        }
        setLoading(false);
    };

    const handleRemoveQuestion = async (questionId) => {
        if (window.confirm('Remove this question from the folder?')) {
            const result = await removeQuestionFromFolder(questionId, id);
            if (result.success) {
                loadFolderQuestions();
            }
        }
    };

    const handleBulkDelete = async () => {
        if (selectedQuestionIds.size === 0) return;

        if (window.confirm(`Are you sure you want to remove ${selectedQuestionIds.size} questions from this folder?`)) {
            const result = await bulkRemoveQuestionsFromFolder(Array.from(selectedQuestionIds), id);
            if (result.success) {
                loadFolderQuestions();
            }
        }
    };

    const toggleSelectAll = () => {
        if (selectedQuestionIds.size === folderQuestions.length) {
            setSelectedQuestionIds(new Set());
        } else {
            setSelectedQuestionIds(new Set(folderQuestions.map(q => q.question_id)));
        }
    };

    const toggleSelectQuestion = (qId) => {
        setSelectedQuestionIds(prev => {
            const newSet = new Set(prev);
            if (newSet.has(qId)) {
                newSet.delete(qId);
            } else {
                newSet.add(qId);
            }
            return newSet;
        });
    };

    const handleDragStart = (e, index) => {
        setDraggedIndex(index);
        e.dataTransfer.effectAllowed = 'move';
    };

    const handleDragOver = (e, index) => {
        e.preventDefault();
        setDragOverIndex(index);
    };

    const handleDragEnd = async () => {
        setDraggableIndex(null);
        if (draggedIndex === null || dragOverIndex === null || draggedIndex === dragOverIndex) {
            setDraggedIndex(null);
            setDragOverIndex(null);
            return;
        }

        const reordered = [...folderQuestions];
        const [removed] = reordered.splice(draggedIndex, 1);
        reordered.splice(dragOverIndex, 0, removed);

        setFolderQuestions(reordered);
        setDraggedIndex(null);
        setDragOverIndex(null);

        await reorderFolderQuestions(id, reordered, (currentPage - 1) * perPage);
    };

    const { urls: descriptionUrls, summary: descriptionSummary } = splitDescriptionAndLinks(folder?.description);

    return (
        <div className="space-y-4 sm:space-y-6 animate-in fade-in slide-in-from-bottom-5 duration-300 w-full min-w-0">
            {/* Two-Row Structured Header */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 sm:p-5 flex flex-col gap-3.5 w-full">
                {/* Row 1: Full-Width Folder Identity & Metadata */}
                <div className="flex items-start gap-3 w-full min-w-0">
                    <button
                        onClick={() => router.push(returnUrl)}
                        className="p-2 hover:bg-slate-100 rounded-lg transition-colors text-slate-500 hover:text-slate-700 shrink-0 mt-0.5 cursor-pointer"
                        title="Back to Folders"
                    >
                        <ArrowLeft size={20} />
                    </button>
                    <div className="flex-1 min-w-0">
                        <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight break-words leading-snug">
                            {folder ? folder.name : 'Loading...'}
                        </h1>
                        <div className="flex flex-wrap items-center gap-2 mt-1.5">
                            {!loading && totalQuestions > 0 && (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                                    {totalQuestions} Qns
                                </span>
                            )}
                            {descriptionUrls.map((url, idx) => (
                                <a
                                    key={idx}
                                    href={url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={url}
                                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors shrink-0"
                                >
                                    <FileText size={12} />
                                    <span>{/\.pdf($|\?)/i.test(url) ? (descriptionUrls.length > 1 ? `Official PDF ${idx + 1}` : 'Official PDF') : 'Reference Link'}</span>
                                    <ExternalLink size={11} />
                                </a>
                            ))}
                            <p className="text-xs sm:text-sm text-slate-500 leading-snug">
                                {descriptionSummary || (descriptionUrls.length === 0 ? 'Manage questions within this folder' : '')}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Row 2: Grouped Action Toolbar */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-3.5 border-t border-slate-100">
                    {/* Left Group: AI Tools & Selection Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="hidden xl:inline text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-0.5">
                            AI Tools
                        </span>
                        <button
                            onClick={() => {
                                setBulkModalInitialMode('explanations_only');
                                setShowBulkAIModal(true);
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs sm:text-sm font-semibold rounded-lg hover:bg-indigo-100 transition-colors cursor-pointer"
                            title="Generate AI explanations for questions in this folder"
                        >
                            <Zap size={14} />
                            <span>Explain All</span>
                        </button>
                        <button
                            onClick={() => setShowClassifyModal(true)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs sm:text-sm font-semibold rounded-lg hover:bg-indigo-100 transition-colors cursor-pointer"
                            title="Auto-classify question subjects with AI"
                        >
                            <Sparkles size={14} />
                            <span>Auto-Classify</span>
                        </button>
                        <button
                            onClick={() => {
                                setBulkModalInitialMode('image_to_text');
                                setShowBulkAIModal(true);
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-800 border border-amber-200 text-xs sm:text-sm font-semibold rounded-lg hover:bg-amber-100 transition-colors cursor-pointer"
                            title="Convert image-based MCQ stems & options into clean editable text (preserves diagrams)"
                        >
                            <FileText size={14} />
                            <span>Image → Text</span>
                        </button>
                        <button
                            onClick={() => {
                                setBulkModalInitialMode('balance_options');
                                setShowBulkAIModal(true);
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs sm:text-sm font-semibold rounded-lg hover:bg-indigo-100 transition-colors cursor-pointer"
                            title="AI Distractor Balancer: Equalize option lengths and eliminate giveaway tells across folder questions"
                        >
                            <Scale size={14} />
                            <span>Balance Distractors</span>
                        </button>

                        {selectedQuestionIds.size > 0 && (
                            <>
                                <span className="hidden sm:inline-block h-5 w-px bg-slate-200 mx-0.5" />
                                <button
                                    onClick={() => {
                                        setBulkModalInitialMode('balance_options');
                                        setShowBulkAIModal(true);
                                    }}
                                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs sm:text-sm font-semibold rounded-lg hover:bg-indigo-100 transition-colors cursor-pointer"
                                    title="Balance option lengths and remove giveaway tells for selected questions"
                                >
                                    <Scale size={14} />
                                    <span>Balance Options ({selectedQuestionIds.size})</span>
                                </button>
                                <button
                                    onClick={() => {
                                        setBulkModalInitialMode('explanations_only');
                                        setShowBulkAIModal(true);
                                    }}
                                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-purple-50 text-purple-700 border border-purple-200 text-xs sm:text-sm font-semibold rounded-lg hover:bg-purple-100 transition-colors cursor-pointer"
                                    title="Generate AI explanations for selected questions"
                                >
                                    <Sparkles size={14} />
                                    <span>AI Explain ({selectedQuestionIds.size})</span>
                                </button>
                                <button
                                    onClick={() => {
                                        setBulkModalInitialMode('image_to_text');
                                        setShowBulkAIModal(true);
                                    }}
                                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-800 border border-amber-200 text-xs sm:text-sm font-semibold rounded-lg hover:bg-amber-100 transition-colors cursor-pointer"
                                    title="Convert selected image MCQs & options into editable text"
                                >
                                    <FileText size={14} />
                                    <span>Image → Text ({selectedQuestionIds.size})</span>
                                </button>
                                <button
                                    onClick={handleBulkDelete}
                                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-red-50 text-red-700 border border-red-200 text-xs sm:text-sm font-semibold rounded-lg hover:bg-red-100 transition-colors cursor-pointer"
                                >
                                    <Trash2 size={14} />
                                    <span>Delete ({selectedQuestionIds.size})</span>
                                </button>
                            </>
                        )}
                    </div>

                    {/* Right Group: Content Management (Secondary Outline + Single Primary CTA) */}
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            onClick={() => router.push(`/questions/folders/${id}/bulk-upload`)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 text-slate-700 text-xs sm:text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                            <Upload size={14} />
                            <span>Bulk Upload</span>
                        </button>
                        <button
                            onClick={() => setShowAddModal(true)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 text-slate-700 text-xs sm:text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                            <Plus size={14} />
                            <span>Add Existing</span>
                        </button>
                        <button
                            onClick={() => router.push(`/questions/create?folderId=${id}&returnUrl=${encodeURIComponent(currentUrl)}`)}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 bg-blue-600 text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-blue-700 transition-colors shadow-sm cursor-pointer"
                        >
                            <Plus size={15} />
                            <span>Create New</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Search and Filters */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-3 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 w-full">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 w-full min-w-0">
                    <div className="relative flex-1 min-w-[220px]">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                        <input
                            type="text"
                            placeholder="Search questions in this folder..."
                            value={searchTerm}
                            onChange={(e) => {
                                const val = e.target.value;
                                setSearchTerm(val);
                                setCurrentPage(1);
                                updateFolderUrl({ page: 1, perPage, search: val, subjectId: selectedSubjectId }, { replace: true });
                            }}
                            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none text-xs sm:text-sm text-slate-600 placeholder:text-slate-400 transition-all"
                        />
                    </div>

                    {/* Hierarchical Subject Filter Dropdown */}
                    <div className="flex items-center gap-1.5 shrink-0">
                        <div className="relative min-w-[230px] max-w-xs w-full sm:w-auto" ref={subjectDropdownRef}>
                            <button
                                type="button"
                                onClick={() => setIsSubjectDropdownOpen(prev => !prev)}
                                className={`w-full pl-8 pr-8 py-2 border rounded-lg text-xs sm:text-sm font-semibold outline-none cursor-pointer transition-all text-left flex items-center justify-between ${
                                    selectedSubjectId
                                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                                }`}
                                title="Filter questions in this folder by subject"
                            >
                                <BookOpen className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                                <span className="truncate">{selectedSubjectLabel}</span>
                                <ChevronDown className={`absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none transition-transform ${isSubjectDropdownOpen ? 'rotate-180' : ''}`} size={14} />
                            </button>

                            {isSubjectDropdownOpen && (
                                <div className="absolute right-0 top-full mt-1.5 w-80 sm:w-96 max-h-96 flex flex-col bg-white border border-slate-200 rounded-xl shadow-xl z-30 overflow-hidden">
                                    <div className="p-2 border-b border-slate-100 bg-slate-50/70">
                                        <div className="relative">
                                            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                            <input
                                                type="text"
                                                value={subjectFilterSearch}
                                                onChange={(e) => setSubjectFilterSearch(e.target.value)}
                                                placeholder="Search subject, unit, or topic..."
                                                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                                            />
                                        </div>
                                    </div>
                                    <div className="overflow-y-auto p-1.5 space-y-0.5">
                                        <button
                                            type="button"
                                            onClick={() => handleSelectSubjectFilter('')}
                                            className={`w-full px-2.5 py-2 rounded-lg text-xs flex items-center justify-between cursor-pointer ${
                                                !selectedSubjectId
                                                    ? 'bg-blue-50 text-blue-800 font-semibold'
                                                    : 'hover:bg-slate-50 text-slate-700 font-medium'
                                            }`}
                                        >
                                            <span>All Subjects</span>
                                            <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                                                {subjectTree.totalTagged}
                                            </span>
                                        </button>

                                        {(() => {
                                            const term = subjectFilterSearch.trim().toLowerCase();
                                            const matchesBranch = (node) => {
                                                if (!term) return true;
                                                if (node.name.toLowerCase().includes(term)) return true;
                                                const kids = subjectTree.childrenByParent.get(String(node.id)) || [];
                                                return kids.some(matchesBranch);
                                            };

                                            const renderNode = (node, depth = 0) => {
                                                if (!matchesBranch(node)) return null;
                                                const kids = subjectTree.childrenByParent.get(String(node.id)) || [];
                                                const visibleKids = kids.filter(matchesBranch);
                                                const isExpanded = term ? true : (depth === 0 ? !expandedSubjectNodes.has(`collapsed:${node.id}`) : expandedSubjectNodes.has(String(node.id)));
                                                const isSelected = String(selectedSubjectId) === String(node.id);

                                                return (
                                                    <div key={node.id}>
                                                        <div
                                                            onClick={() => handleSelectSubjectFilter(String(node.id))}
                                                            style={{ paddingLeft: `${8 + depth * 14}px` }}
                                                            className={`pr-2 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                                                isSelected
                                                                    ? 'bg-emerald-50 text-emerald-900 font-semibold'
                                                                    : depth === 0
                                                                    ? 'hover:bg-slate-50 text-slate-900 font-semibold'
                                                                    : depth === 1
                                                                    ? 'hover:bg-slate-50 text-slate-700 font-medium'
                                                                    : 'hover:bg-slate-50 text-slate-600'
                                                            }`}
                                                        >
                                                            <div className="flex items-center gap-1.5 min-w-0">
                                                                {visibleKids.length > 0 ? (
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            if (depth === 0) {
                                                                                e.stopPropagation();
                                                                                setExpandedSubjectNodes(prev => {
                                                                                    const next = new Set(prev);
                                                                                    const key = `collapsed:${node.id}`;
                                                                                    if (next.has(key)) next.delete(key);
                                                                                    else next.add(key);
                                                                                    return next;
                                                                                });
                                                                            } else {
                                                                                toggleSubjectNodeExpand(String(node.id), e);
                                                                            }
                                                                        }}
                                                                        className="p-0.5 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-200/60 shrink-0"
                                                                    >
                                                                        {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                                                    </button>
                                                                ) : (
                                                                    <span className="w-4 text-center text-slate-300 shrink-0">{depth > 0 ? '↳' : ''}</span>
                                                                )}
                                                                <span className="truncate" title={node.name}>{node.name}</span>
                                                            </div>
                                                            <div className="flex items-center gap-1.5 shrink-0">
                                                                {isSelected && <Check size={12} className="text-emerald-600" />}
                                                                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                                                                    isSelected ? 'bg-emerald-200/70 text-emerald-900' : 'bg-slate-100 text-slate-600'
                                                                }`}>
                                                                    {node.count}
                                                                </span>
                                                            </div>
                                                        </div>
                                                        {isExpanded && visibleKids.length > 0 && (
                                                            <div className="space-y-0.5">
                                                                {visibleKids.map(k => renderNode(k, depth + 1))}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            };

                                            return subjectTree.roots.map(r => renderNode(r, 0));
                                        })()}
                                    </div>
                                </div>
                            )}
                        </div>

                        {selectedSubjectId && (
                            <button
                                type="button"
                                onClick={() => handleSelectSubjectFilter('')}
                                className="px-2.5 py-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1 shrink-0"
                                title="Clear subject filter"
                            >
                                <X size={13} />
                                <span className="hidden sm:inline">Clear</span>
                            </button>
                        )}
                    </div>
                </div>

                {folderQuestions.length > 0 && (
                    <div className="flex items-center gap-2 px-3 py-1.5 sm:py-2 bg-slate-50 rounded-lg border border-slate-200 self-start md:self-auto shrink-0">
                        <input
                            type="checkbox"
                            checked={selectedQuestionIds.size === folderQuestions.length && folderQuestions.length > 0}
                            onChange={toggleSelectAll}
                            id="select-all"
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 transition-all cursor-pointer accent-blue-600"
                        />
                        <label htmlFor="select-all" className="text-xs sm:text-sm font-medium text-slate-700 cursor-pointer select-none">
                            Select All Questions
                        </label>
                    </div>
                )}
            </div>

            {/* Active Subject Filter Banner */}
            {selectedSubjectId && (
                <div className="bg-emerald-50/90 border border-emerald-200 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-emerald-900 animate-in fade-in slide-in-from-top-1 duration-150">
                    <div className="flex items-center gap-2 min-w-0">
                        <BookOpen size={15} className="text-emerald-700 shrink-0" />
                        <span className="font-medium text-emerald-800">Filtered by:</span>
                        <span className="font-bold text-emerald-950 truncate">
                            {folderSubjects.find(s => String(s.id) === String(selectedSubjectId))?.name || `Subject #${selectedSubjectId}`}
                        </span>
                        <span className="bg-emerald-200/80 text-emerald-900 font-bold px-2 py-0.5 rounded-full text-[11px] shrink-0">
                            {totalQuestions} Qns
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            setSelectedSubjectId('');
                            setCurrentPage(1);
                            updateFolderUrl({ page: 1, perPage, search: searchTerm, subjectId: '' }, { replace: true });
                        }}
                        className="text-emerald-700 hover:text-emerald-900 font-bold flex items-center gap-1 hover:underline cursor-pointer shrink-0"
                    >
                        <X size={13} />
                        <span>Show All Subjects</span>
                    </button>
                </div>
            )}

            {/* Questions List */}
            {loading ? (
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-12 flex flex-col items-center justify-center text-center">
                    <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4"></div>
                    <p className="text-slate-500 font-medium">Loading questions...</p>
                </div>
            ) : (
                <div className="space-y-4">
                    {folderQuestions.map((item, index) => {
                        const question = item.questions;
                        const isSelected = selectedQuestionIds.has(item.question_id);
                        const isDragging = draggedIndex === index;

                        return (
                            <div
                                key={item.question_id}
                                draggable={!searchTerm && draggableIndex === index}
                                onDragStart={(e) => handleDragStart(e, index)}
                                onDragOver={(e) => handleDragOver(e, index)}
                                onDragEnd={handleDragEnd}
                                className={`
                                    bg-white rounded-xl shadow-sm border transition-all duration-200 relative overflow-hidden group select-text
                                    ${isSelected ? 'border-blue-500 ring-1 ring-blue-500' : 'border-slate-200 hover:border-blue-300'}
                                    ${isDragging ? 'opacity-50 scale-[0.99]' : 'opacity-100'}
                                `}
                            >
                                {/* Drag Handle - hovering or grabbing this handle enables dragging; everywhere else allows native text selection */}
                                {!searchTerm && (
                                    <div
                                        onMouseEnter={() => setDraggableIndex(index)}
                                        onMouseLeave={() => setDraggableIndex(null)}
                                        className="h-2.5 bg-slate-100 w-full cursor-grab active:cursor-grabbing hover:bg-blue-100 transition-colors border-b border-slate-200 flex items-center justify-center group/handle select-none"
                                        title="Drag handle to reorder question"
                                    >
                                        <div className="w-10 h-1 bg-slate-300 rounded-full group-hover/handle:bg-blue-400 transition-colors" />
                                    </div>
                                )}

                                <div className="p-3.5 sm:p-6 min-w-0">
                                    {/* Header Row */}
                                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-3 sm:mb-4">
                                        <div className="flex items-center gap-2 shrink-0">
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onChange={() => toggleSelectQuestion(item.question_id)}
                                                className="w-4 h-4 sm:w-5 sm:h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 transition-all cursor-pointer accent-blue-600"
                                            />
                                            <span className="text-xs sm:text-sm font-bold text-slate-900 bg-slate-100 px-2 sm:px-2.5 py-0.5 rounded-md min-w-[32px] text-center border border-slate-200">
                                                {index + 1 + (currentPage - 1) * perPage}
                                            </span>
                                        </div>

                                        <a
                                            href={`/questions/edit/${item.question_id}?returnUrl=${encodeURIComponent(currentUrl)}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-md text-[11px] sm:text-xs font-mono font-bold bg-slate-100 text-slate-700 hover:text-blue-600 hover:bg-blue-50 border border-slate-200 hover:border-blue-200 transition-colors shrink-0"
                                            title="Click to edit Question"
                                        >
                                            ID: #{item.question_id}
                                        </a>
                                        <span className={`inline-flex items-center px-2 sm:px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-bold uppercase tracking-wide shrink-0 ${
                                            isNatQuestion(question)
                                                ? 'bg-purple-100 text-purple-800 border border-purple-200'
                                                : 'bg-blue-50 text-blue-700 border border-blue-100'
                                        }`}>
                                            {isNatQuestion(question) ? 'NAT' : (question?.question_type?.split(',')[0] || 'MCQ')}
                                        </span>
                                        <span className={`inline-flex items-center px-2 sm:px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-bold shrink-0 ${
                                            Number(resolveMarks(question)) === 2
                                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                                : 'bg-slate-100 text-slate-700 border border-slate-200'
                                        }`} title="Question Marks">
                                            {Number(resolveMarks(question)) === 1 ? '1 Mark' : `${resolveMarks(question)} Marks`}
                                        </span>
                                        {(question?.subjects || question?.subject) && (() => {
                                            const subId = String(question.subjects?.id || question.subject_id || '');
                                            const subName = question.subjects?.name || question.subject;
                                            const isCurrentFilter = subId && String(selectedSubjectId) === subId;

                                            return (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const nextId = isCurrentFilter ? '' : subId;
                                                        setSelectedSubjectId(nextId);
                                                        setCurrentPage(1);
                                                        updateFolderUrl({ page: 1, perPage, search: searchTerm, subjectId: nextId }, { replace: true });
                                                    }}
                                                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-semibold max-w-full sm:max-w-md truncate shrink-0 transition-all cursor-pointer ${
                                                        isCurrentFilter
                                                            ? 'bg-emerald-600 text-white ring-2 ring-emerald-500/30 shadow-sm'
                                                            : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 hover:text-emerald-900 border border-emerald-200'
                                                    }`}
                                                    title={isCurrentFilter ? 'Click to show all subjects' : `Click to filter by: ${subName}`}
                                                >
                                                    <BookOpen size={11} className="shrink-0" />
                                                    <span className="truncate">{subName}</span>
                                                    {isCurrentFilter && <X size={11} className="shrink-0 ml-0.5" />}
                                                </button>
                                            );
                                        })()}
                                    </div>

                                    {/* Question Text */}
                                    <div className="text-sm sm:text-base font-medium text-slate-800 mb-3 sm:mb-4 leading-relaxed min-w-0 break-words overflow-x-auto">
                                        <MathText formatQuestion>{question?.question_text}</MathText>
                                    </div>

                                    {/* Options Grid or NAT Answer Box */}
                                    {isNatQuestion(question) ? (
                                        <div className="mb-3 sm:mb-4 p-3 sm:p-3.5 bg-gradient-to-r from-purple-50/80 via-indigo-50/50 to-blue-50/40 border border-purple-200/90 rounded-xl flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                                            <div className="flex items-center gap-2.5">
                                                <span className="w-8 h-8 rounded-lg bg-purple-600 text-white flex items-center justify-center text-sm font-bold font-mono shadow-xs shrink-0">
                                                    #
                                                </span>
                                                <div>
                                                    <div className="text-[11px] font-bold uppercase tracking-wider text-purple-950 flex items-center gap-1.5">
                                                        <span>Numerical Answer Key (NAT)</span>
                                                        <span className="text-[10px] font-semibold text-purple-700 bg-purple-100/90 px-1.5 py-0.2 rounded border border-purple-200">
                                                            Fill In Blank
                                                        </span>
                                                    </div>
                                                    <div className="text-xs text-slate-600 mt-0.5">
                                                        {parseNatTarget(question)?.type === 'range' ? 'Accepted Inclusive Range:' : 'Correct Numerical Value:'}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border-2 border-purple-300 rounded-lg text-sm sm:text-base font-bold font-mono text-purple-950 shadow-xs">
                                                    <Target size={15} className="text-purple-600 shrink-0" />
                                                    {formatNatAnswerDisplay(question) || (question.answer ? String(question.answer) : 'N/A')}
                                                </span>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3 mb-3 sm:mb-4">
                                            {question?.options && sortOptions(question.options).map((option) => (
                                                <div
                                                    key={option.id}
                                                    className={`
                                                        flex items-center gap-2.5 sm:gap-3 p-2.5 rounded-lg border text-xs sm:text-sm min-w-0 transition-colors
                                                        ${option.is_correct
                                                            ? 'bg-emerald-50 border-emerald-200'
                                                            : 'bg-white border-slate-200 hover:border-slate-300'}
                                                    `}
                                                >
                                                    <div className={`
                                                        w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0
                                                        ${option.is_correct ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500'}
                                                    `}>
                                                        {option.option_label}
                                                    </div>
                                                    <div className={`flex-1 min-w-0 break-words overflow-hidden ${option.is_correct ? 'text-emerald-800 font-medium' : 'text-slate-600'}`}>
                                                        <MathText>{option.option_text}</MathText>
                                                    </div>
                                                    {option.is_correct && <CheckCircle size={15} className="text-emerald-600 shrink-0" />}
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {/* Explanation Section */}
                                    {question?.explanation && (
                                        <div className="mb-3 sm:mb-4 p-3 sm:p-4 bg-slate-50 border border-slate-100 rounded-lg text-xs sm:text-sm text-slate-700 leading-relaxed min-w-0 break-words overflow-hidden">
                                            <span className="font-semibold text-slate-900 block mb-1">Explanation:</span>
                                            <MathText>{stripExplanationHeader(question.explanation)}</MathText>
                                        </div>
                                    )}

                                    {/* Footer Bar */}
                                    <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 pt-3 border-t border-slate-100 text-xs sm:text-sm">
                                        <div className="flex flex-wrap items-center gap-2.5 sm:gap-4 text-slate-500">
                                            <div className="flex items-center gap-1">
                                                <span className="font-semibold text-slate-600">Marks:</span>
                                                <span>{resolveMarks(question)}</span>
                                            </div>
                                            {question?.percentage_correct !== null && question?.percentage_correct !== undefined && (
                                                <div className={`flex items-center gap-1 font-semibold ${
                                                    Number(question.percentage_correct) < 35 ? 'text-amber-600' : 'text-emerald-600'
                                                }`}>
                                                    <CheckCircle size={13} />
                                                    <span>{question.percentage_correct}% Accuracy</span>
                                                    {Number(question.percentage_correct) < 35 && (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setBulkModalInitialMode('balance_options');
                                                                setSelectedQuestionIds(new Set([item.question_id || question.id]));
                                                                setShowBulkAIModal(true);
                                                            }}
                                                            className="ml-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200 inline-flex items-center gap-1 cursor-pointer hover:bg-amber-200 transition-colors"
                                                            title="Low accuracy (< 35%): Distractors may be misleading or have giveaway tells. Click to balance options."
                                                        >
                                                            <Scale size={11} />
                                                            <span>Balance</span>
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                            <QuestionUsages usages={questionUsage[item.question_id] || []} />
                                        </div>

                                        <div className="flex items-center gap-1.5 sm:gap-2 ml-auto">
                                            {(() => {
                                                const googleUrl = buildGoogleQuestionSearchUrl(
                                                    question.question_text,
                                                    isNatQuestion(question) ? [] : sortOptions(question.options)
                                                );
                                                if (!googleUrl) return null;
                                                return (
                                                    <a
                                                        href={googleUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="flex items-center gap-1 px-2.5 py-1.5 text-xs sm:text-sm text-slate-600 hover:text-blue-600 font-medium rounded-lg hover:bg-blue-50 transition-colors cursor-pointer"
                                                        title="Search this question on Google"
                                                    >
                                                        <Search size={13} /> <span>Google</span>
                                                    </a>
                                                );
                                            })()}
                                            <a
                                                href={`/questions/edit/${item.question_id}?returnUrl=${encodeURIComponent(currentUrl)}`}
                                                onClick={(e) => {
                                                    if (e.ctrlKey || e.metaKey || e.button === 1) return;
                                                    e.preventDefault();
                                                    router.push(`/questions/edit/${item.question_id}?returnUrl=${encodeURIComponent(currentUrl)}`);
                                                }}
                                                className="flex items-center gap-1 px-2.5 py-1.5 text-xs sm:text-sm text-blue-600 font-medium rounded-lg hover:bg-blue-50 transition-colors cursor-pointer"
                                                title="Edit Question (Ctrl+Click to open in new tab)"
                                            >
                                                <Edit2 size={13} /> <span>Edit</span>
                                            </a>
                                            <button
                                                onClick={() => handleRemoveQuestion(item.question_id)}
                                                className="flex items-center gap-1 px-2.5 py-1.5 text-xs sm:text-sm text-red-600 font-medium rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                                                title="Remove from Folder"
                                            >
                                                <Trash2 size={13} /> <span>Delete</span>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}

                    {folderQuestions.length === 0 && (
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-12 text-center">
                            <div className="w-16 h-16 bg-slate-50 text-slate-300 rounded-full flex items-center justify-center mx-auto mb-4">
                                <FileQuestion size={32} />
                            </div>
                            <h3 className="text-lg font-medium text-slate-900 mb-1">No questions found</h3>
                            <p className="text-slate-500">
                                {searchTerm ? 'Try adjusting your search terms.' : 'This folder is empty. Add questions to get started.'}
                            </p>
                        </div>
                    )}
                </div>
            )}

            {/* Pagination */}
            {!loading && totalQuestions > 0 && (
                <div className="py-4">
                    <AdvancedPagination
                        currentPage={currentPage}
                        totalPages={Math.ceil(totalQuestions / perPage)}
                        totalItems={totalQuestions}
                        itemsPerPage={perPage}
                        onPageChange={(nextPage) => {
                            setCurrentPage(nextPage);
                            updateFolderUrl({ page: nextPage, perPage, search: searchTerm });
                        }}
                        onItemsPerPageChange={(newPerPage) => {
                            setPerPage(newPerPage);
                            setCurrentPage(1);
                            updateFolderUrl({ page: 1, perPage: newPerPage, search: searchTerm });
                        }}
                        pageSizeOptions={[50, 100, 200, 500]}
                    />
                </div>
            )}

            {/* Add Questions Modal */}
            {showAddModal && (
                <AddQuestionsModal
                    folderId={id}
                    existingQuestionIds={folderQuestions.map(q => q.question_id)}
                    onClose={() => setShowAddModal(false)}
                    onSuccess={() => {
                        setShowAddModal(false);
                        loadFolderQuestions();
                    }}
                />
            )}

            {/* AI Classify Subjects Modal */}
            {showClassifyModal && (
                <ClassifyFolderSubjectsModal
                    isOpen={showClassifyModal}
                    onClose={() => setShowClassifyModal(false)}
                    folderId={id}
                    totalQuestions={totalQuestions}
                    onComplete={() => {
                        loadFolderQuestions();
                    }}
                />
            )}

            {/* Bulk AI Explanation & Rectify Modal */}
            {showBulkAIModal && (
                <BulkAIExplanationModal
                    isOpen={showBulkAIModal}
                    onClose={() => setShowBulkAIModal(false)}
                    folderId={id}
                    folderName={folder?.name || ''}
                    selectedQuestionIds={Array.from(selectedQuestionIds)}
                    initialMode={bulkModalInitialMode}
                    onComplete={() => {
                        loadFolderQuestions();
                    }}
                />
            )}
        </div>
    );
};

const AddQuestionsModal = ({ folderId, existingQuestionIds, onClose, onSuccess }) => {
    const { questions, fetchQuestions, totalCount } = useQuestions();
    const { addQuestionToFolder } = useQuestionFolders();
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedIds, setSelectedIds] = useState([]);
    const [adding, setAdding] = useState(false);
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const load = async () => {
            setLoading(true);
            await fetchQuestions({ page, perPage: 50, search: searchTerm });
            setLoading(false);
        }
        load();
    }, [page, searchTerm]);

    const handleAdd = async () => {
        setAdding(true);
        for (const qId of selectedIds) {
            await addQuestionToFolder(qId, folderId);
        }
        setAdding(false);
        onSuccess();
    };

    const availableQuestions = questions.filter(q => !existingQuestionIds.includes(q.id));

    return (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200" onClick={onClose}>
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl h-[80vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
                {/* Modal Header */}
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                    <div>
                        <h2 className="text-xl font-bold text-slate-800">Add Questions to Folder</h2>
                        <p className="text-sm text-slate-500">Select questions from the bank to add</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-slate-200 rounded-full transition-colors text-slate-400 hover:text-slate-600"
                    >
                        <X size={24} />
                    </button>
                </div>

                {/* Search Bar */}
                <div className="p-4 border-b border-slate-100 bg-white">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                        <input
                            type="text"
                            placeholder="Search available questions..."
                            value={searchTerm}
                            onChange={(e) => {
                                setSearchTerm(e.target.value);
                                setPage(1);
                            }}
                            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none text-sm"
                        />
                    </div>
                </div>

                {/* Questions List */}
                <div className="flex-1 overflow-y-auto p-2 bg-slate-50">
                    {loading ? (
                        <div className="flex flex-col items-center justify-center h-full text-slate-500">
                            <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-2"></div>
                            <p className="text-sm font-medium">Loading questions...</p>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {availableQuestions.map(question => {
                                const isSelected = selectedIds.includes(question.id);
                                return (
                                    <label
                                        key={question.id}
                                        className={`
                                            flex items-start gap-4 p-4 rounded-lg border cursor-pointer transition-all
                                            ${isSelected ? 'bg-blue-50 border-blue-200 shadow-sm' : 'bg-white border-slate-200 hover:border-blue-300'}
                                        `}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={isSelected}
                                            onChange={(e) => {
                                                if (e.target.checked) {
                                                    setSelectedIds([...selectedIds, question.id]);
                                                } else {
                                                    setSelectedIds(selectedIds.filter(id => id !== question.id));
                                                }
                                            }}
                                            className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 transition-all cursor-pointer accent-blue-600 mt-0.5"
                                        />
                                        <div className="flex-1">
                                            <div className="text-sm text-slate-800 font-medium mb-1 line-clamp-2">
                                                {question.question_text || "No text content"}
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 uppercase tracking-wide border border-slate-200">
                                                    {question.question_type}
                                                </span>
                                                {question.marks && (
                                                    <span className="text-xs text-slate-500">
                                                        {question.marks} Marks
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </label>
                                );
                            })}
                            {availableQuestions.length === 0 && (
                                <div className="flex flex-col items-center justify-center h-40 text-slate-500">
                                    <Filter size={24} className="mb-2 opacity-50" />
                                    <p>No matching questions found.</p>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="p-4 bg-white border-t border-slate-100 flex flex-col gap-4">
                    {totalCount > 50 && (
                        <div className="flex justify-center">
                            <AdvancedPagination currentPage={page} totalPages={Math.ceil(totalCount / 50)} totalItems={totalCount} itemsPerPage={50} onPageChange={setPage} size="sm" />
                        </div>
                    )}

                    <div className="flex items-center justify-between pt-2">
                        <div className="text-sm font-medium text-slate-600">
                            <span className="text-blue-600 font-bold">{selectedIds.length}</span> question{selectedIds.length !== 1 && 's'} selected
                        </div>
                        <div className="flex items-center gap-3">
                            <button
                                onClick={onClose}
                                className="px-5 py-2.5 text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 font-medium transition-colors text-sm"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleAdd}
                                disabled={selectedIds.length === 0 || adding}
                                className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium transition-all shadow-sm hover:shadow-md disabled:opacity-70 disabled:cursor-not-allowed text-sm"
                            >
                                {adding ? (
                                    <>
                                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                        Adding...
                                    </>
                                ) : (
                                    <>
                                        <Plus size={18} />
                                        Add Selected
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default FolderQuestions;
