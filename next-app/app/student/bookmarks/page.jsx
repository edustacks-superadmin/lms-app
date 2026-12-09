'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import Link from 'next/link';
import { supabase } from '../../../supabaseClient';
import { useAuth } from '../../../context/AuthContext';
import { useInstitute } from '../../../context/InstituteContext';
import {
    Bookmark,
    Flag,
    Trash2,
    ChevronDown,
    ChevronUp,
    Check,
    AlertCircle,
    X,
    Search,
    Filter,
    ArrowUpDown,
    RotateCcw,
    BookOpen,
    Flame,
    FileText,
    ExternalLink,
    Loader2,
} from 'lucide-react';
import MathText from '../../../components/MathText';
import { getQuestionOptionsByIds, submitQuestionReport } from '../../actions/questions';

export default function BookmarksPage() {
    const { user } = useAuth();
    const { institute } = useInstitute();

    const [activeTab, setActiveTab] = useState('questions'); // 'questions' | 'daily' | 'enotes'
    const [memberId, setMemberId] = useState(null);

    // Tab 1: Questions
    const [loading, setLoading] = useState(true);
    const [questions, setQuestions] = useState([]);
    const [expandedQuestions, setExpandedQuestions] = useState(new Set());
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedSubject, setSelectedSubject] = useState('All');
    const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'oldest' | 'subject'
    const [currentPage, setCurrentPage] = useState(1);
    const questionsPerPage = 10;

    // Tab 2: Daily Practice
    const [loadingDaily, setLoadingDaily] = useState(false);
    const [dailyBookmarks, setDailyBookmarks] = useState([]);
    const [dailyFilter, setDailyFilter] = useState('all'); // 'all' | 'daily_mcq' | 'current_affairs'
    const [expandedDailyIds, setExpandedDailyIds] = useState(new Set());

    // Tab 3: eNotes & Reads
    const [loadingDocs, setLoadingDocs] = useState(false);
    const [docBookmarks, setDocBookmarks] = useState([]);

    // Undo Toast
    const [undoState, setUndoState] = useState(null);
    const undoTimerRef = useRef(null);

    // Report Modal State
    const [reportModalVisible, setReportModalVisible] = useState(false);
    const [reportText, setReportText] = useState('');
    const [reportQuestionId, setReportQuestionId] = useState(null);
    const [submittingReport, setSubmittingReport] = useState(false);
    const [reportType, setReportType] = useState('Flag Content (Inappropriate/Irrelevant)');

    const reportOptions = [
        'Flag Content (Inappropriate/Irrelevant)',
        'Question Error (Wrong answer/Typo)',
        'General Feedback',
    ];

    useEffect(() => {
        if (user) {
            initializeHub();
        }
        return () => {
            if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

    const showUndoToast = (payload) => {
        if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
        setUndoState(payload);
        undoTimerRef.current = setTimeout(() => {
            setUndoState(null);
        }, 6000);
    };

    const initializeHub = async () => {
        try {
            setLoading(true);
            let { data: memberData } = await supabase
                .from('members')
                .select('id')
                .eq('auth_user_id', user.id)
                .maybeSingle();

            if (!memberData) {
                const { data: emailMember } = await supabase
                    .from('members')
                    .select('id')
                    .eq('email', user.email)
                    .maybeSingle();
                memberData = emailMember;
            }
            if (!memberData) throw new Error('Member not found');

            setMemberId(memberData.id);

            await Promise.all([
                fetchQuestionBookmarks(memberData.id),
                fetchDailyBookmarks(memberData.id),
                fetchDocBookmarks(),
            ]);
        } catch (err) {
            console.error('Error initializing bookmarks hub:', err);
            setLoading(false);
        }
    };

    const fetchQuestionBookmarks = async (mId) => {
        try {
            setLoading(true);
            const { data: bookmarkData, error: bmError } = await supabase
                .from('bookmarks')
                .select('question_id, created_at')
                .eq('member_id', mId)
                .order('created_at', { ascending: false });

            if (bmError) throw bmError;
            if (!bookmarkData || bookmarkData.length === 0) {
                setQuestions([]);
                return;
            }

            const createdAtMap = {};
            const questionIds = [];
            bookmarkData.forEach((b) => {
                questionIds.push(b.question_id);
                createdAtMap[b.question_id] = b.created_at;
            });

            const { data: questionsData, error: qError } = await supabase
                .from('questions')
                .select('id, question_text, explanation, subject_id')
                .in('id', questionIds);

            if (qError) throw qError;

            const optionsData = await getQuestionOptionsByIds(questionIds);
            const optionsMap = {};
            (optionsData || []).forEach((opt) => {
                if (!optionsMap[opt.question_id]) optionsMap[opt.question_id] = [];
                optionsMap[opt.question_id].push(opt);
            });

            const subjectIds = [...new Set((questionsData || []).map((q) => q.subject_id).filter(Boolean))];
            const subjectMap = {};
            if (subjectIds.length > 0) {
                const { data: subjectsData } = await supabase
                    .from('subjects')
                    .select('id, name, parent_id')
                    .in('id', subjectIds);

                if (subjectsData) {
                    const parentIds = [...new Set(subjectsData.map((s) => s.parent_id).filter(Boolean))];
                    const parentMap = {};
                    if (parentIds.length > 0) {
                        const { data: parentsData } = await supabase
                            .from('subjects')
                            .select('id, name')
                            .in('id', parentIds);
                        (parentsData || []).forEach((p) => {
                            parentMap[p.id] = p.name;
                        });
                    }
                    subjectsData.forEach((s) => {
                        subjectMap[s.id] = {
                            name: s.name,
                            parentName: s.parent_id ? parentMap[s.parent_id] : null,
                        };
                    });
                }
            }

            const formatted = (questionsData || []).map((q) => {
                const opts = (optionsMap[q.id] || []).slice().sort((a, b) =>
                    (a.option_label || '').localeCompare(b.option_label || '')
                );
                const subj = subjectMap[q.subject_id];
                const fullSubject = subj ? (subj.parentName ? `${subj.parentName} - ${subj.name}` : subj.name) : null;
                return {
                    ...q,
                    options: opts,
                    subjectName: fullSubject,
                    bookmarkedAt: createdAtMap[q.id] || null,
                };
            });

            // Preserve newest order initially
            const orderIdx = new Map(questionIds.map((id, i) => [id, i]));
            formatted.sort((a, b) => (orderIdx.get(a.id) ?? 0) - (orderIdx.get(b.id) ?? 0));
            setQuestions(formatted);
        } catch (err) {
            console.error('Error fetching question bookmarks:', err);
        } finally {
            setLoading(false);
        }
    };

    const fetchDailyBookmarks = async (mId) => {
        try {
            setLoadingDaily(true);
            const instId = institute?.id || 10;
            const res = await fetch(`/api/daily-content/bookmark?memberId=${mId}&instituteId=${instId}`);
            if (res.ok) {
                const data = await res.json();
                setDailyBookmarks(data.bookmarks || []);
            }
        } catch (err) {
            console.error('Error fetching daily bookmarks:', err);
        } finally {
            setLoadingDaily(false);
        }
    };

    const fetchDocBookmarks = async () => {
        if (typeof window === 'undefined') return;
        try {
            setLoadingDocs(true);
            const entries = [];
            const contentIdsToFetch = [];

            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (!key) continue;

                if (key.startsWith('enotes_progress_')) {
                    try {
                        const raw = JSON.parse(localStorage.getItem(key) || '{}');
                        const bookmarkCount = Array.isArray(raw.bookmarks) ? raw.bookmarks.length : 0;
                        if (bookmarkCount > 0) {
                            const idStr = key.replace('enotes_progress_', '');
                            const numId = /^\d+$/.test(idStr) ? Number(idStr) : null;
                            if (numId) contentIdsToFetch.push(numId);
                            entries.push({
                                storageKey: key,
                                kind: 'enotes',
                                contentId: numId,
                                title: idStr.replace(/_/g, ' '),
                                bookmarkCount,
                                activeIndex: raw.activeIndex || 0,
                                rawValue: localStorage.getItem(key),
                            });
                        }
                    } catch {}
                } else if (key.startsWith('ebooklet_view_')) {
                    try {
                        const raw = JSON.parse(localStorage.getItem(key) || '{}');
                        if (raw.lastPage && raw.lastPage > 1) {
                            const idStr = key.replace('ebooklet_view_', '');
                            const numId = /^\d+$/.test(idStr) ? Number(idStr) : null;
                            if (numId) contentIdsToFetch.push(numId);
                            entries.push({
                                storageKey: key,
                                kind: 'ebooklet',
                                contentId: numId,
                                title: `PYQ E-Booklet #${idStr}`,
                                lastPage: raw.lastPage,
                                pageSize: raw.pageSize || 20,
                                rawValue: localStorage.getItem(key),
                            });
                        }
                    } catch {}
                }
            }

            if (contentIdsToFetch.length > 0) {
                const { data: contents } = await supabase
                    .from('chapter_contents')
                    .select('id, title, type, chapters(id, name, courses(id, title))')
                    .in('id', [...new Set(contentIdsToFetch)]);

                const metaMap = new Map((contents || []).map((c) => [c.id, c]));
                entries.forEach((entry) => {
                    const meta = entry.contentId ? metaMap.get(entry.contentId) : null;
                    if (meta) {
                        entry.title = meta.title || entry.title;
                        entry.courseTitle = meta.chapters?.courses?.title || null;
                        entry.chapterTitle = meta.chapters?.name || null;
                    }
                });
            }

            setDocBookmarks(entries);
        } catch (err) {
            console.error('Error fetching doc bookmarks:', err);
        } finally {
            setLoadingDocs(false);
        }
    };

    const toggleExpand = (qId) => {
        setExpandedQuestions((prev) => {
            const next = new Set(prev);
            if (next.has(qId)) next.delete(qId);
            else next.add(qId);
            return next;
        });
    };

    const toggleDailyExpand = (id) => {
        setExpandedDailyIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleRemoveQuestionBookmark = async (q) => {
        if (!memberId) return;
        setQuestions((prev) => prev.filter((item) => item.id !== q.id));
        try {
            const { error } = await supabase
                .from('bookmarks')
                .delete()
                .eq('member_id', memberId)
                .eq('question_id', q.id);
            if (error) throw error;

            showUndoToast({
                type: 'question',
                label: 'Question bookmark removed',
                item: q,
            });
        } catch (err) {
            console.error('Error removing bookmark:', err);
            setQuestions((prev) => [q, ...prev]);
        }
    };

    const handleRemoveDailyBookmark = async (item) => {
        if (!memberId) return;
        const contentId = item.id || item.content_id;
        setDailyBookmarks((prev) => prev.filter((b) => (b.id || b.content_id) !== contentId));
        try {
            await fetch('/api/daily-content/bookmark', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    memberId,
                    contentId,
                    instituteId: institute?.id || 10,
                }),
            });
            showUndoToast({
                type: 'daily',
                label: 'Daily bookmark removed',
                item,
            });
        } catch (err) {
            console.error('Error removing daily bookmark:', err);
            setDailyBookmarks((prev) => [item, ...prev]);
        }
    };

    const handleRemoveDocBookmark = (doc) => {
        setDocBookmarks((prev) => prev.filter((d) => d.storageKey !== doc.storageKey));
        try {
            localStorage.removeItem(doc.storageKey);
            showUndoToast({
                type: 'doc',
                label: 'Saved reading item removed',
                item: doc,
            });
        } catch {}
    };

    const handleUndo = async () => {
        if (!undoState) return;
        const current = undoState;
        setUndoState(null);
        if (undoTimerRef.current) clearTimeout(undoTimerRef.current);

        if (current.type === 'question' && memberId) {
            setQuestions((prev) => [current.item, ...prev]);
            await supabase.from('bookmarks').insert({
                member_id: memberId,
                question_id: current.item.id,
            });
        } else if (current.type === 'daily' && memberId) {
            setDailyBookmarks((prev) => [current.item, ...prev]);
            await fetch('/api/daily-content/bookmark', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    memberId,
                    contentId: current.item.id || current.item.content_id,
                    instituteId: institute?.id || 10,
                }),
            });
        } else if (current.type === 'doc') {
            try {
                if (current.item.rawValue) {
                    localStorage.setItem(current.item.storageKey, current.item.rawValue);
                }
                setDocBookmarks((prev) => [current.item, ...prev]);
            } catch {}
        }
    };

    const handleOpenReport = (qId) => {
        setReportQuestionId(qId);
        setReportText('');
        setReportType('Flag Content (Inappropriate/Irrelevant)');
        setReportModalVisible(true);
    };

    const submitReport = async () => {
        if (!reportText.trim()) {
            alert('Please enter a reason or details for reporting.');
            return;
        }
        try {
            setSubmittingReport(true);
            const fullReason = `[${reportType}] ${reportText}`;
            const result = await submitQuestionReport({
                questionId: reportQuestionId,
                userEmail: user.email,
                reason: fullReason,
            });
            if (!result.success) throw new Error(result.error);
            setReportModalVisible(false);
        } catch (err) {
            console.error('Error submitting report:', err);
            alert('Failed to submit report. Please try again.');
        } finally {
            setSubmittingReport(false);
        }
    };

    // Subjects + Filtered & Sorted Questions
    const uniqueSubjects = useMemo(
        () => ['All', ...new Set(questions.map((q) => q.subjectName).filter(Boolean))],
        [questions]
    );

    const filteredQuestions = useMemo(() => {
        const list = questions.filter((q) => {
            const matchesSubject = selectedSubject === 'All' || q.subjectName === selectedSubject;
            const searchLower = searchTerm.toLowerCase();
            const matchesSearch =
                !searchLower ||
                (q.question_text || '').toLowerCase().includes(searchLower) ||
                (q.subjectName || '').toLowerCase().includes(searchLower) ||
                (q.options || []).some((opt) => (opt.option_text || '').toLowerCase().includes(searchLower));
            return matchesSubject && matchesSearch;
        });

        return [...list].sort((a, b) => {
            if (sortBy === 'oldest') {
                return new Date(a.bookmarkedAt || 0) - new Date(b.bookmarkedAt || 0);
            }
            if (sortBy === 'subject') {
                return (a.subjectName || 'zzz').localeCompare(b.subjectName || 'zzz');
            }
            return new Date(b.bookmarkedAt || 0) - new Date(a.bookmarkedAt || 0);
        });
    }, [questions, selectedSubject, searchTerm, sortBy]);

    const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / questionsPerPage));
    const currentQuestions = filteredQuestions.slice(
        (currentPage - 1) * questionsPerPage,
        currentPage * questionsPerPage
    );

    const filteredDailyBookmarks = useMemo(() => {
        if (dailyFilter === 'all') return dailyBookmarks;
        return dailyBookmarks.filter((item) => {
            const t = item.type || item.content_type;
            return t === dailyFilter;
        });
    }, [dailyBookmarks, dailyFilter]);

    return (
        <div className="min-h-screen bg-slate-50/70 p-4 sm:p-6 lg:p-8">
            <div className="w-full max-w-7xl mx-auto space-y-6">
                {/* Header & 3-Tab Hub */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                            <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
                                <Bookmark className="w-6 h-6" />
                            </div>
                            <div>
                                <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                                    Revision Hub &amp; Bookmarks
                                </h1>
                                <p className="text-xs sm:text-sm text-slate-500">
                                    {questions.length} Questions • {dailyBookmarks.length} Daily Notes • {docBookmarks.length} Saved Reads
                                </p>
                            </div>
                        </div>

                        {/* 3-Tab Switcher */}
                        <div className="bg-slate-100 p-1 rounded-xl flex items-center gap-1 self-start md:self-auto">
                            <button
                                type="button"
                                onClick={() => setActiveTab('questions')}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                                    activeTab === 'questions'
                                        ? 'bg-white text-blue-700 shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                <Bookmark size={15} />
                                <span>Questions</span>
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-blue-100 text-blue-700">
                                    {questions.length}
                                </span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab('daily')}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                                    activeTab === 'daily'
                                        ? 'bg-white text-orange-700 shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                <Flame size={15} />
                                <span>Daily Practice</span>
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-orange-100 text-orange-700">
                                    {dailyBookmarks.length}
                                </span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab('enotes')}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                                    activeTab === 'enotes'
                                        ? 'bg-white text-indigo-700 shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                <BookOpen size={15} />
                                <span>eNotes &amp; Reads</span>
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-indigo-100 text-indigo-700">
                                    {docBookmarks.length}
                                </span>
                            </button>
                        </div>
                    </div>

                    {/* Tab 1 Filters: Search + Subject + Sort */}
                    {activeTab === 'questions' && questions.length > 0 && (
                        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100">
                            <div className="relative flex-1 min-w-[240px]">
                                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    placeholder="Search saved questions..."
                                    value={searchTerm}
                                    onChange={(e) => {
                                        setSearchTerm(e.target.value);
                                        setCurrentPage(1);
                                    }}
                                    className="w-full pl-10 pr-8 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                />
                                {searchTerm && (
                                    <button
                                        onClick={() => {
                                            setSearchTerm('');
                                            setCurrentPage(1);
                                        }}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                )}
                            </div>

                            <div className="relative min-w-[180px]">
                                <Filter className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <select
                                    value={selectedSubject}
                                    onChange={(e) => {
                                        setSelectedSubject(e.target.value);
                                        setCurrentPage(1);
                                    }}
                                    className="w-full pl-9 pr-8 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                                >
                                    {uniqueSubjects.map((subj) => (
                                        <option key={subj} value={subj}>
                                            {subj === 'All' ? 'All Subjects' : subj}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="relative min-w-[160px]">
                                <ArrowUpDown className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <select
                                    value={sortBy}
                                    onChange={(e) => {
                                        setSortBy(e.target.value);
                                        setCurrentPage(1);
                                    }}
                                    aria-label="Sort bookmarked questions"
                                    className="w-full pl-9 pr-8 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                                >
                                    <option value="newest">Newest Saved</option>
                                    <option value="oldest">Oldest Saved</option>
                                    <option value="subject">By Subject</option>
                                </select>
                            </div>
                        </div>
                    )}

                    {/* Tab 2 Filters */}
                    {activeTab === 'daily' && dailyBookmarks.length > 0 && (
                        <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                            {[
                                { key: 'all', label: 'All' },
                                { key: 'daily_mcq', label: 'Daily MCQ' },
                                { key: 'current_affairs', label: 'Daily News' },
                            ].map((chip) => (
                                <button
                                    key={chip.key}
                                    type="button"
                                    onClick={() => setDailyFilter(chip.key)}
                                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                                        dailyFilter === chip.key
                                            ? 'bg-orange-600 text-white border-orange-600'
                                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                    }`}
                                >
                                    {chip.label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* TAB 1: QUESTIONS */}
                {activeTab === 'questions' && (
                    loading ? (
                        <div className="flex flex-col items-center justify-center min-h-[300px] gap-3 text-slate-500">
                            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                            <p className="text-sm font-medium">Loading saved questions...</p>
                        </div>
                    ) : questions.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs">
                            <Bookmark className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                            <h3 className="text-lg font-bold text-slate-800 mb-1">No Bookmarks Yet</h3>
                            <p className="text-sm text-slate-500 max-w-md mx-auto">
                                Bookmark questions during exams or PYQ booklets to review them here.
                            </p>
                        </div>
                    ) : filteredQuestions.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs">
                            <Search className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                            <h3 className="text-lg font-bold text-slate-800 mb-1">No Matching Questions</h3>
                            <button
                                onClick={() => {
                                    setSearchTerm('');
                                    setSelectedSubject('All');
                                    setCurrentPage(1);
                                }}
                                className="mt-3 px-4 py-2 bg-blue-50 text-blue-600 rounded-xl text-sm font-semibold hover:bg-blue-100"
                            >
                                Clear Filters
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {currentQuestions.map((q, index) => {
                                const isExpanded = expandedQuestions.has(q.id);
                                const globalIndex = (currentPage - 1) * questionsPerPage + index + 1;
                                return (
                                    <div key={q.id} className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
                                        <div className="flex items-start justify-between gap-4 mb-4">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                                                    Question {globalIndex}
                                                </span>
                                                {q.subjectName && (
                                                    <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-700 rounded-md text-xs font-semibold">
                                                        {q.subjectName}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() => handleOpenReport(q.id)}
                                                    className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                                                    title="Report Issue"
                                                >
                                                    <Flag className="w-4 h-4" />
                                                </button>
                                                <button
                                                    onClick={() => handleRemoveQuestionBookmark(q)}
                                                    className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                                    title="Remove Bookmark"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>

                                        <div className="text-slate-900 font-medium text-base mb-5 leading-relaxed">
                                            <MathText>{q.question_text}</MathText>
                                        </div>

                                        <div className="space-y-2.5 mb-5">
                                            {(q.options || []).map((opt) => {
                                                const isCorrect = opt.is_correct;
                                                return (
                                                    <div
                                                        key={opt.id}
                                                        className={`flex items-start gap-3 p-3.5 rounded-xl border ${
                                                            isCorrect
                                                                ? 'bg-emerald-50/70 border-emerald-500 text-emerald-950'
                                                                : 'bg-slate-50/50 border-slate-200 text-slate-700'
                                                        }`}
                                                    >
                                                        <span className={`font-bold text-sm mt-0.5 ${isCorrect ? 'text-emerald-700' : 'text-slate-500'}`}>
                                                            {opt.option_label}.
                                                        </span>
                                                        <div className="flex-1 text-sm leading-relaxed">
                                                            <MathText>{opt.option_text}</MathText>
                                                        </div>
                                                        {isCorrect && <Check className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />}
                                                    </div>
                                                );
                                            })}
                                        </div>

                                        {q.explanation && (
                                            <div>
                                                <button
                                                    onClick={() => toggleExpand(q.id)}
                                                    className="flex items-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                                                >
                                                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                                    {isExpanded ? 'Hide Explanation' : 'Show Explanation'}
                                                </button>
                                                {isExpanded && (
                                                    <div className="mt-3 p-4 bg-blue-50/50 rounded-xl border border-blue-100 text-sm text-slate-700 leading-relaxed">
                                                        <p className="font-bold text-blue-900 mb-1.5 text-xs uppercase tracking-wider">Explanation</p>
                                                        <MathText>{q.explanation}</MathText>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}

                            {totalPages > 1 && (
                                <div className="flex items-center justify-between bg-white px-5 py-3.5 rounded-xl border border-slate-200">
                                    <span className="text-sm text-slate-500">
                                        Page <span className="font-bold text-slate-800">{currentPage}</span> of{' '}
                                        <span className="font-bold text-slate-800">{totalPages}</span>
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={() => {
                                                setCurrentPage((p) => Math.max(1, p - 1));
                                                window.scrollTo({ top: 0, behavior: 'smooth' });
                                            }}
                                            disabled={currentPage === 1}
                                            className="px-3.5 py-1.5 bg-slate-100 text-slate-700 rounded-lg text-sm font-semibold disabled:opacity-50 hover:bg-slate-200 cursor-pointer"
                                        >
                                            Previous
                                        </button>
                                        <button
                                            onClick={() => {
                                                setCurrentPage((p) => Math.min(totalPages, p + 1));
                                                window.scrollTo({ top: 0, behavior: 'smooth' });
                                            }}
                                            disabled={currentPage === totalPages}
                                            className="px-3.5 py-1.5 bg-blue-600 text-white rounded-lg text-sm font-semibold disabled:opacity-50 hover:bg-blue-700 cursor-pointer"
                                        >
                                            Next
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )
                )}

                {/* TAB 2: DAILY PRACTICE */}
                {activeTab === 'daily' && (
                    loadingDaily ? (
                        <div className="flex flex-col items-center justify-center min-h-[300px] gap-3 text-slate-500">
                            <Loader2 className="w-8 h-8 animate-spin text-orange-600" />
                            <p className="text-sm font-medium">Loading saved Daily MCQs &amp; News...</p>
                        </div>
                    ) : filteredDailyBookmarks.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs">
                            <Flame className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                            <h3 className="text-lg font-bold text-slate-800 mb-1">No Daily Bookmarks Yet</h3>
                            <p className="text-sm text-slate-500 max-w-md mx-auto">
                                Bookmark any Daily MCQ or Daily News item from the Daily MCQs &amp; News page to revise it here.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {filteredDailyBookmarks.map((item, idx) => {
                                const id = item.id || item.content_id || idx;
                                const isMcq = item.type === 'daily_mcq' || item.content_type === 'daily_mcq';
                                const cd = item.content_data || {};
                                const isExpanded = expandedDailyIds.has(id);

                                return (
                                    <div key={id} className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-3">
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-2">
                                                <span
                                                    className={`px-2.5 py-0.5 rounded-md text-xs font-bold uppercase ${
                                                        isMcq ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'
                                                    }`}
                                                >
                                                    {isMcq ? 'Daily MCQ' : 'Daily News'}
                                                </span>
                                                {item.publish_date && (
                                                    <span className="text-xs font-medium text-slate-400">{item.publish_date}</span>
                                                )}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveDailyBookmark(item)}
                                                className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                                title="Remove Bookmark"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>

                                        {isMcq ? (
                                            <div className="space-y-2">
                                                <div className="text-sm sm:text-base font-semibold text-slate-900">
                                                    <MathText>{cd.question || item.title || ''}</MathText>
                                                </div>
                                                {cd.answer && (
                                                    <p className="text-xs font-bold text-emerald-700">
                                                        Correct Answer: Option {cd.answer}
                                                    </p>
                                                )}
                                                {cd.explanation && (
                                                    <div>
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleDailyExpand(id)}
                                                            className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
                                                        >
                                                            {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                                            {isExpanded ? 'Hide Explanation' : 'Show Explanation'}
                                                        </button>
                                                        {isExpanded && (
                                                            <div className="mt-2 p-3.5 rounded-xl bg-blue-50/50 border border-blue-100 text-xs sm:text-sm text-slate-700">
                                                                <MathText>{cd.explanation}</MathText>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="space-y-2 text-sm text-slate-700">
                                                {(cd.points || []).map((pt, pIdx) => (
                                                    <p key={pIdx} className="leading-relaxed">
                                                        <span className="font-bold text-emerald-700 mr-1.5">{pIdx + 1}.</span>
                                                        {pt}
                                                    </p>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )
                )}

                {/* TAB 3: ENOTES & READS */}
                {activeTab === 'enotes' && (
                    loadingDocs ? (
                        <div className="flex flex-col items-center justify-center min-h-[300px] gap-3 text-slate-500">
                            <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                            <p className="text-sm font-medium">Loading saved eNotes &amp; Reads...</p>
                        </div>
                    ) : docBookmarks.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs">
                            <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                            <h3 className="text-lg font-bold text-slate-800 mb-1">No Saved eNotes or Reads Yet</h3>
                            <p className="text-sm text-slate-500 max-w-md mx-auto">
                                Bookmark topics inside any eNotes reader or browse pages in a PYQ E-Booklet to resume them from here.
                            </p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {docBookmarks.map((doc) => {
                                const href =
                                    doc.kind === 'enotes' && doc.contentId
                                        ? `/enotes/${doc.contentId}`
                                        : doc.kind === 'ebooklet' && doc.contentId
                                        ? `/ebooklet/${doc.contentId}`
                                        : '/student/courses';
                                return (
                                    <div
                                        key={doc.storageKey}
                                        className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex items-center justify-between gap-4"
                                    >
                                        <div className="flex items-start gap-3.5 min-w-0">
                                            <div
                                                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                                                    doc.kind === 'enotes'
                                                        ? 'bg-indigo-100 text-indigo-600'
                                                        : 'bg-purple-100 text-purple-600'
                                                }`}
                                            >
                                                {doc.kind === 'enotes' ? <BookOpen size={20} /> : <FileText size={20} />}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-bold text-slate-900 truncate">{doc.title}</p>
                                                {doc.courseTitle && (
                                                    <p className="text-xs text-slate-500 truncate mt-0.5">{doc.courseTitle}</p>
                                                )}
                                                <p className="text-xs font-semibold text-indigo-600 mt-1">
                                                    {doc.kind === 'enotes'
                                                        ? `${doc.bookmarkCount} bookmarked topic(s)`
                                                        : `Resume from Page ${doc.lastPage}`}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            <Link
                                                href={href}
                                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors"
                                            >
                                                <span>Open</span>
                                                <ExternalLink size={13} />
                                            </Link>
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveDocBookmark(doc)}
                                                className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                                title="Remove"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )
                )}
            </div>

            {/* Undo Toast */}
            {undoState && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-4 px-5 py-3 rounded-xl bg-slate-900 text-white shadow-xl border border-slate-700">
                    <span className="text-xs sm:text-sm font-medium">{undoState.label}</span>
                    <button
                        type="button"
                        onClick={handleUndo}
                        className="inline-flex items-center gap-1 text-xs font-bold text-amber-400 hover:text-amber-300 cursor-pointer"
                    >
                        <RotateCcw size={14} />
                        <span>UNDO</span>
                    </button>
                </div>
            )}

            {/* Report Issue Modal */}
            {reportModalVisible && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                                <AlertCircle className="w-5 h-5 text-amber-500" />
                                Report Issue
                            </h3>
                            <button
                                onClick={() => setReportModalVisible(false)}
                                className="text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Issue Type</label>
                                <select
                                    value={reportType}
                                    onChange={(e) => setReportType(e.target.value)}
                                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:border-blue-500"
                                >
                                    {reportOptions.map((opt) => (
                                        <option key={opt} value={opt}>
                                            {opt}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Details</label>
                                <textarea
                                    rows={4}
                                    value={reportText}
                                    onChange={(e) => setReportText(e.target.value)}
                                    placeholder="Describe the error or feedback..."
                                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:border-blue-500 resize-none"
                                />
                            </div>

                            <div className="flex justify-end gap-3 pt-2">
                                <button
                                    onClick={() => setReportModalVisible(false)}
                                    className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={submitReport}
                                    disabled={submittingReport}
                                    className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
                                >
                                    {submittingReport ? 'Submitting...' : 'Submit Report'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
