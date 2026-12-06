'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Plus, Trash2, X, Layers, AlertCircle, FileQuestion, FolderOpen, CheckCircle, Tag, Edit2, Search, PieChart, Scale, ShieldAlert, RefreshCw, Zap, Copy, Filter, Sparkles, FileText } from 'lucide-react';
import { useExams } from '../context/ExamContext';
import { useQuestionFolders } from '../context/QuestionFolderContext';
import MathText from './MathText';
import QuestionSelector from './QuestionSelector';
import FolderQuestionSelector from './FolderQuestionSelector';
import SectionManager from './SectionManager';
import QuestionUsages from './QuestionUsages';
import BulkAIExplanationModal from './BulkAIExplanationModal';
import ClassifyFolderSubjectsModal from './ClassifyFolderSubjectsModal';
import { isNatQuestion } from '../utils/natEvaluator';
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

const ExamQuestions = ({ examId }) => {
    const params = useParams();
    const id = examId || params?.id;
    const router = useRouter();
    const { getExamById, fetchExamQuestions, addQuestionToExam, removeQuestionFromExam, bulkRemoveQuestionsFromExam, getExamSections, updateQuestionSection } = useExams();
    const { getQuestionsUsage } = useQuestionFolders();
    const [exam, setExam] = useState(null);
    const [examQuestions, setExamQuestions] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedSubject, setSelectedSubject] = useState('all');
    const [selectedAccuracy, setSelectedAccuracy] = useState('all');
    const [sortOrder, setSortOrder] = useState('default');
    const [loading, setLoading] = useState(true);
    const [showQuestionSelector, setShowQuestionSelector] = useState(false);
    const [showFolderSelector, setShowFolderSelector] = useState(false);
    const [selectedQuestionIds, setSelectedQuestionIds] = useState(new Set());
    const [sections, setSections] = useState([]);
    const [showSectionManager, setShowSectionManager] = useState(false);
    const [questionUsage, setQuestionUsage] = useState({});

    // Option distribution rebalancer state (Plan A & Plan B)
    const [showRebalanceModal, setShowRebalanceModal] = useState(false);
    const [rebalanceLoading, setRebalanceLoading] = useState(false);
    const [rebalanceExecuting, setRebalanceExecuting] = useState(false);
    const [rebalanceData, setRebalanceData] = useState(null);
    const [newExamTitle, setNewExamTitle] = useState('');
    const [selectedPlan, setSelectedPlan] = useState('in_place'); // 'in_place' (Plan B) | 'plan_a' (Plan A)

    // AI Tools modal states
    const [showBulkAIModal, setShowBulkAIModal] = useState(false);
    const [bulkModalInitialMode, setBulkModalInitialMode] = useState('explanations_only');
    const [showClassifyModal, setShowClassifyModal] = useState(false);

    // Re-score state
    const [isRescoring, setIsRescoring] = useState(false);
    const [rescoreFeedback, setRescoreFeedback] = useState(null);

    const handleRescoreExam = async () => {
        if (!id) return;
        const confirmed = window.confirm(
            `Are you sure you want to re-score this exam?\n\nThis will re-evaluate online student attempts against the latest answer keys and recalculate student scores and question accuracies.\n\nNote: Offline/manual scores are kept safe and will not be overwritten or deleted.`
        );
        if (!confirmed) return;

        setIsRescoring(true);
        setRescoreFeedback(null);
        try {
            const res = await fetch(`/api/exams/${id}/rescore`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to re-score exam');

            const offlineMsg = data.offlineAttemptsSkipped > 0 ? ` (${data.offlineAttemptsSkipped} offline score${data.offlineAttemptsSkipped > 1 ? 's' : ''} preserved)` : '';
            setRescoreFeedback({
                type: 'success',
                message: `Successfully re-scored ${data.attemptsRescored} student attempts${offlineMsg} across ${data.questionsReevaluated} questions. Accuracies updated!`
            });
            await loadQuestions();
        } catch (err) {
            setRescoreFeedback({
                type: 'error',
                message: err.message || 'Failed to re-score exam'
            });
        } finally {
            setIsRescoring(false);
        }
    };

    useEffect(() => {
        loadExamData();
    }, [id]);

    const loadExamData = async () => {
        setLoading(true);
        const examData = await getExamById(id);
        if (examData) {
            setExam(examData);
            loadQuestions();
        }
        setLoading(false);
    };

    const loadQuestions = async () => {
        if (!id) return;
        const questions = await fetchExamQuestions(id);
        setExamQuestions(questions || []);
        setSelectedQuestionIds(new Set()); // Reset selection on load

        // Load sections
        const sectionsData = await getExamSections(id);
        setSections(sectionsData || []);

        // Fetch usage
        if (questions && questions.length > 0) {
            const questionIds = questions.map(q => q.question_id);
            const result = await getQuestionsUsage(questionIds);

            if (result.success && result.data) {
                const usageMap = {};
                result.data.forEach(item => {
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
    };

    const handleAddQuestions = async (selectedQuestions) => {
        let questionIds = [];
        if (selectedQuestions.length > 0) {
            if (typeof selectedQuestions[0] === 'object') {
                questionIds = selectedQuestions.map(q => q.id);
            } else {
                questionIds = selectedQuestions;
            }
        }

        try {
            for (const qId of questionIds) {
                if (!examQuestions.find(eq => eq.question_id === qId)) {
                    await addQuestionToExam(id, qId, exam.marks_per_question || 1, examQuestions.length + 1);
                }
            }
            loadQuestions();
            setShowQuestionSelector(false);
            setShowFolderSelector(false);
        } catch (error) {
            console.error('Error adding questions:', error);
        }
    };

    const handleRemoveQuestion = async (questionId) => {
        if (!window.confirm('Are you sure you want to remove this question from this exam?')) return;
        try {
            await removeQuestionFromExam(id, questionId);
            loadQuestions();
        } catch (error) {
            console.error('Error removing question:', error);
        }
    };

    const handleBulkDelete = async () => {
        if (selectedQuestionIds.size === 0) return;

        if (window.confirm(`Are you sure you want to remove ${selectedQuestionIds.size} questions from this exam?`)) {
            try {
                await bulkRemoveQuestionsFromExam(id, Array.from(selectedQuestionIds));
                loadQuestions();
            } catch (error) {
                console.error('Error bulk removing questions:', error);
            }
        }
    };

    // Extract unique subjects with counts
    const availableSubjects = useMemo(() => {
        const subjMap = new Map();
        examQuestions.forEach(eq => {
            const sName = eq.questions?.subjects?.name || eq.questions?.subject?.name || eq.questions?.subject;
            if (sName && String(sName).trim()) {
                const trimmed = String(sName).trim();
                subjMap.set(trimmed, (subjMap.get(trimmed) || 0) + 1);
            }
        });
        return Array.from(subjMap.entries()).map(([name, count]) => ({ name, count }));
    }, [examQuestions]);

    const isFiltered = Boolean(searchTerm.trim() || selectedSubject !== 'all' || selectedAccuracy !== 'all' || sortOrder !== 'default');

    const filteredExamQuestions = useMemo(() => {
        let result = examQuestions.filter(eq => {
            const q = eq.questions || {};

            // 1. Subject filter
            if (selectedSubject !== 'all') {
                const sName = q.subjects?.name || q.subject?.name || q.subject || '';
                if (sName !== selectedSubject) return false;
            }

            // 2. Accuracy filter
            if (selectedAccuracy !== 'all') {
                const acc = q.percentage_correct;
                const hasAcc = acc !== null && acc !== undefined && !isNaN(Number(acc));
                if (selectedAccuracy === 'no_data') {
                    if (hasAcc) return false;
                } else if (!hasAcc) {
                    return false;
                } else {
                    const num = Number(acc);
                    if (selectedAccuracy === 'very_low' && num >= 30) return false;
                    if (selectedAccuracy === 'low' && (num < 30 || num >= 50)) return false;
                    if (selectedAccuracy === 'medium' && (num < 50 || num > 70)) return false;
                    if (selectedAccuracy === 'high' && num <= 70) return false;
                }
            }

            // 3. Search term filter
            if (searchTerm.trim()) {
                const term = searchTerm.toLowerCase().trim();
                const qText = (q.question_text || '').toLowerCase();
                const qId = String(eq.question_id || q.id || '');
                const subject = (q.subjects?.name || q.subject?.name || q.subject || '').toLowerCase();
                const explanation = (q.explanation || '').toLowerCase();
                const optionsText = (q.options || []).map(opt => opt.option_text || '').join(' ').toLowerCase();
                const tagsText = (q.tags || []).map(t => t.tag_name || '').join(' ').toLowerCase();

                return (
                    qText.includes(term) ||
                    qId.includes(term) ||
                    subject.includes(term) ||
                    explanation.includes(term) ||
                    optionsText.includes(term) ||
                    tagsText.includes(term)
                );
            }

            return true;
        });

        // 4. Sort
        if (sortOrder === 'accuracy_asc') {
            result = [...result].sort((a, b) => {
                const accA = a.questions?.percentage_correct != null ? Number(a.questions.percentage_correct) : 999;
                const accB = b.questions?.percentage_correct != null ? Number(b.questions.percentage_correct) : 999;
                return accA - accB;
            });
        } else if (sortOrder === 'accuracy_desc') {
            result = [...result].sort((a, b) => {
                const accA = a.questions?.percentage_correct != null ? Number(a.questions.percentage_correct) : -1;
                const accB = b.questions?.percentage_correct != null ? Number(b.questions.percentage_correct) : -1;
                return accB - accA;
            });
        }

        return result;
    }, [examQuestions, selectedSubject, selectedAccuracy, searchTerm, sortOrder]);

    const isAllSelected = filteredExamQuestions.length > 0 && filteredExamQuestions.every(eq => selectedQuestionIds.has(eq.question_id));

    const toggleSelectAll = () => {
        if (isAllSelected) {
            setSelectedQuestionIds(prev => {
                const next = new Set(prev);
                filteredExamQuestions.forEach(eq => next.delete(eq.question_id));
                return next;
            });
        } else {
            setSelectedQuestionIds(prev => {
                const next = new Set(prev);
                filteredExamQuestions.forEach(eq => next.add(eq.question_id));
                return next;
            });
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

    const optionDistribution = React.useMemo(() => {
        const counts = { a: 0, b: 0, c: 0, d: 0, other: 0, total: 0 };
        (examQuestions || []).forEach(eq => {
            const opts = sortOptions(eq.questions?.options);
            const correct = opts.find(o => o.is_correct);
            if (correct) {
                counts.total++;
                const l = (correct.option_label || '').trim().toLowerCase();
                if (counts[l] !== undefined) {
                    counts[l]++;
                } else {
                    counts.other++;
                }
            }
        });

        const getPct = (val) => counts.total > 0 ? Math.round((val / counts.total) * 100) : 0;

        return {
            a: { count: counts.a, pct: getPct(counts.a) },
            b: { count: counts.b, pct: getPct(counts.b) },
            c: { count: counts.c, pct: getPct(counts.c) },
            d: { count: counts.d, pct: getPct(counts.d) },
            other: { count: counts.other, pct: getPct(counts.other) },
            total: counts.total
        };
    }, [examQuestions]);

    const openRebalanceModal = async () => {
        setShowRebalanceModal(true);
        setRebalanceLoading(true);
        setSelectedPlan('in_place'); // Default to seamless In-Place Plan B
        try {
            const res = await fetch(`/api/exams/${id}/rebalance`);
            const data = await res.json();
            if (data.error) throw new Error(data.error);
            setRebalanceData(data);
            setNewExamTitle(`${data.title || exam?.title || 'Exam'} (Balanced)`);
        } catch (err) {
            console.error('Failed to load rebalance preview:', err);
            alert('Failed to check rebalance preview: ' + err.message);
            setShowRebalanceModal(false);
        } finally {
            setRebalanceLoading(false);
        }
    };

    const handleExecuteRebalance = async () => {
        setRebalanceExecuting(true);
        try {
            const res = await fetch(`/api/exams/${id}/rebalance`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    mode: selectedPlan,
                    newTitle: selectedPlan === 'plan_a' ? (newExamTitle.trim() || undefined) : undefined
                })
            });
            const result = await res.json();
            if (!res.ok || result.error) throw new Error(result.error || 'Failed to rebalance exam');

            alert(result.message || 'Exam successfully rebalanced!');
            setShowRebalanceModal(false);

            if (result.cloned && result.newExamId) {
                router.push(`/exams/${result.newExamId}/questions`);
            } else {
                loadQuestions();
            }
        } catch (err) {
            console.error('Error executing rebalance:', err);
            alert('Failed to execute rebalance: ' + err.message);
        } finally {
            setRebalanceExecuting(false);
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[300px] sm:min-h-[400px]">
                <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4"></div>
                <p className="text-slate-500 font-medium text-sm">Loading exam data...</p>
            </div>
        );
    }

    return (
        <div className="space-y-4 sm:space-y-6 animate-in fade-in slide-in-from-bottom-5 duration-300 w-full min-w-0">
            {/* Header Section */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-3.5 sm:p-6 w-full">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                    <div className="flex items-start sm:items-center gap-3">
                        <button
                            onClick={() => router.push('/exams')}
                            className="p-1.5 sm:p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-500 hover:text-slate-700 shrink-0 mt-0.5 sm:mt-0"
                            title="Back to Exams"
                        >
                            <ArrowLeft size={20} className="sm:w-6 sm:h-6" />
                        </button>
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-0.5 sm:mb-1">
                                <FileQuestion size={13} />
                                <span>Exam Questions</span>
                            </div>
                            <h1 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight break-words">
                                {exam?.title}
                            </h1>
                        </div>
                    </div>

                    <button
                        onClick={() => setShowSectionManager(true)}
                        className="flex items-center justify-center gap-2 px-3 sm:px-4 py-2 bg-white border border-slate-300 text-slate-700 font-medium rounded-lg hover:bg-slate-50 transition-colors shadow-sm text-xs sm:text-sm shrink-0 w-full sm:w-auto"
                    >
                        <Layers size={15} />
                        Manage Sections
                    </button>
                </div>
            </div>

            {/* Sections Overview - Grid Layout */}
            {sections.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 w-full">
                    {sections.map(section => (
                        <div key={section.id} className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 sm:p-5 hover:border-blue-300 transition-colors">
                            <div className="flex justify-between items-start mb-2.5 sm:mb-3">
                                <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                                    <Layers size={18} />
                                </div>
                                <span className="text-xs font-semibold px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full">
                                    {examQuestions.filter(q => q.section_id === section.id).length} Qs
                                </span>
                            </div>
                            <h3 className="font-bold text-slate-800 text-sm sm:text-base mb-1">{section.section_name}</h3>
                            <p className="text-xs sm:text-sm text-slate-500 mb-3 sm:mb-4">
                                {section.total_marks ? `${section.total_marks} marks total` : 'No total marks set'}
                            </p>
                            <button
                                onClick={() => router.push(`/exams/${id}/sections/${section.id}`)}
                                className="w-full py-1.5 sm:py-2 px-3 bg-white border border-slate-200 text-slate-700 text-xs sm:text-sm font-medium rounded-lg hover:bg-slate-50 hover:text-blue-600 hover:border-blue-200 transition-all flex items-center justify-center gap-1.5"
                            >
                                <span>Manage Questions</span> <ArrowLeft size={13} className="rotate-180" />
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {/* All Questions Management & Search Card */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-3.5 sm:p-5 w-full min-w-0 space-y-3 sm:space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
                    <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
                        <h3 className="text-base sm:text-lg font-semibold text-slate-800 flex items-center gap-2">
                            All Questions
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800">
                                {isFiltered ? `${filteredExamQuestions.length} / ${examQuestions.length}` : examQuestions.length}
                            </span>
                        </h3>
                    </div>

                    <div className="flex items-center gap-2 w-full md:w-auto">
                        {selectedQuestionIds.size > 0 && (
                            <button
                                onClick={handleBulkDelete}
                                className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 bg-red-600 text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-red-700 transition-colors shadow-sm cursor-pointer"
                            >
                                <Trash2 size={15} />
                                <span>Delete ({selectedQuestionIds.size})</span>
                            </button>
                        )}
                        <button
                            onClick={() => setShowFolderSelector(true)}
                            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 bg-white border border-slate-300 text-slate-700 text-xs sm:text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors shadow-sm cursor-pointer"
                        >
                            <FolderOpen size={15} />
                            <span>From Folder</span>
                        </button>
                        <button
                            onClick={() => setShowQuestionSelector(true)}
                            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-600 text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors shadow-sm cursor-pointer"
                        >
                            <Plus size={15} />
                            <span>Browse All</span>
                        </button>
                    </div>
                </div>

                {/* Correct Options Distribution & Rebalancer Bar */}
                {examQuestions.length > 0 && (
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3 bg-slate-50/90 rounded-lg border border-slate-200">
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                            <span className="text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1.5 shrink-0">
                                <PieChart size={14} className="text-blue-600" />
                                Correct Keys:
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-white border border-slate-200 text-slate-700 shadow-2xs">
                                    <span className="w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] flex items-center justify-center font-bold">A</span>
                                    <span>{optionDistribution.a.count} ({optionDistribution.a.pct}%)</span>
                                </span>
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-white border border-slate-200 text-slate-700 shadow-2xs">
                                    <span className="w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] flex items-center justify-center font-bold">B</span>
                                    <span>{optionDistribution.b.count} ({optionDistribution.b.pct}%)</span>
                                </span>
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-white border border-slate-200 text-slate-700 shadow-2xs">
                                    <span className="w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] flex items-center justify-center font-bold">C</span>
                                    <span>{optionDistribution.c.count} ({optionDistribution.c.pct}%)</span>
                                </span>
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-white border border-slate-200 text-slate-700 shadow-2xs">
                                    <span className="w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] flex items-center justify-center font-bold">D</span>
                                    <span>{optionDistribution.d.count} ({optionDistribution.d.pct}%)</span>
                                </span>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto shrink-0">
                            <button
                                onClick={handleRescoreExam}
                                disabled={isRescoring}
                                className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium rounded-lg shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                                title="Re-evaluate all past student attempts against current answer keys and update question accuracies"
                            >
                                <RefreshCw size={13} className={isRescoring ? 'animate-spin text-blue-600' : 'text-slate-500'} />
                                <span>{isRescoring ? 'Re-scoring...' : 'Re-score Exam'}</span>
                            </button>
                            <button
                                onClick={openRebalanceModal}
                                className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-medium rounded-lg shadow-sm transition-all cursor-pointer"
                                title="Rebalance options to equal 25% distribution across A, B, C, D"
                            >
                                <Scale size={13} />
                                <span>Rebalance Options</span>
                            </button>
                        </div>
                    </div>
                )}

                {/* AI Tools & Selection Actions Toolbar */}
                {examQuestions.length > 0 && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-0.5">
                                AI Tools
                            </span>
                            <button
                                onClick={() => {
                                    setBulkModalInitialMode('explanations_only');
                                    setShowBulkAIModal(true);
                                }}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs sm:text-sm font-semibold rounded-lg hover:bg-indigo-100 transition-colors cursor-pointer"
                                title="Generate AI explanations for questions in this exam"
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
                                title="AI Distractor Balancer: Equalize option lengths and eliminate giveaway tells across exam questions"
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
                                        <span>Img→Text ({selectedQuestionIds.size})</span>
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                )}

                {/* Search, Filter & Select All Row */}
                {examQuestions.length > 0 && (
                    <div className="flex flex-col gap-2.5 pt-3 border-t border-slate-100">
                        <div className="flex flex-wrap items-center gap-2.5">
                            {/* Search Input */}
                            <div className="relative flex-1 min-w-[200px]">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                                <input
                                    type="text"
                                    placeholder="Search questions in this exam..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none text-xs sm:text-sm text-slate-700 placeholder:text-slate-400 transition-all"
                                />
                                {searchTerm && (
                                    <button
                                        onClick={() => setSearchTerm('')}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-200/50"
                                        title="Clear search"
                                    >
                                        <X size={14} />
                                    </button>
                                )}
                            </div>

                            {/* Subject Filter Dropdown */}
                            {availableSubjects.length > 0 && (
                                <div className="w-full sm:w-auto min-w-[150px]">
                                    <select
                                        value={selectedSubject}
                                        onChange={(e) => setSelectedSubject(e.target.value)}
                                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none font-medium transition-all cursor-pointer"
                                    >
                                        <option value="all">All Subjects ({examQuestions.length})</option>
                                        {availableSubjects.map((s) => (
                                            <option key={s.name} value={s.name}>
                                                {s.name} ({s.count})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {/* Accuracy Filter Dropdown */}
                            <div className="w-full sm:w-auto min-w-[170px]">
                                <select
                                    value={selectedAccuracy}
                                    onChange={(e) => setSelectedAccuracy(e.target.value)}
                                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none font-medium transition-all cursor-pointer"
                                >
                                    <option value="all">All Accuracy Levels</option>
                                    <option value="very_low">Hard (&lt; 30% Accuracy)</option>
                                    <option value="low">Challenging (30% - 50%)</option>
                                    <option value="medium">Moderate (50% - 70%)</option>
                                    <option value="high">Easy (&gt; 70% Accuracy)</option>
                                    <option value="no_data">No Accuracy Data</option>
                                </select>
                            </div>

                            {/* Sort Order Dropdown */}
                            <div className="w-full sm:w-auto min-w-[170px]">
                                <select
                                    value={sortOrder}
                                    onChange={(e) => setSortOrder(e.target.value)}
                                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none font-medium transition-all cursor-pointer"
                                >
                                    <option value="default">Sort: Exam Order</option>
                                    <option value="accuracy_asc">Accuracy: Lowest First</option>
                                    <option value="accuracy_desc">Accuracy: Highest First</option>
                                </select>
                            </div>

                            {/* Active Filter Reset Button */}
                            {isFiltered && (
                                <button
                                    onClick={() => {
                                        setSearchTerm('');
                                        setSelectedSubject('all');
                                        setSelectedAccuracy('all');
                                        setSortOrder('default');
                                    }}
                                    className="px-2.5 py-1.5 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg font-medium transition-colors flex items-center gap-1 cursor-pointer"
                                    title="Reset all filters"
                                >
                                    <X size={13} />
                                    <span>Reset Filters</span>
                                </button>
                            )}

                            {/* Select All */}
                            <div className="flex items-center gap-2 px-3 py-1.5 sm:py-2 bg-slate-50 rounded-lg border border-slate-200 ml-auto shrink-0">
                                <input
                                    type="checkbox"
                                    checked={isAllSelected}
                                    onChange={toggleSelectAll}
                                    id="select-all-exam"
                                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 transition-all cursor-pointer accent-blue-600"
                                />
                                <label htmlFor="select-all-exam" className="text-xs sm:text-sm font-medium text-slate-600 cursor-pointer select-none">
                                    Select All {isFiltered ? `(${filteredExamQuestions.length})` : ''}
                                </label>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Selectors Area */}
            {showQuestionSelector && (
                <div className="border border-blue-200 rounded-xl overflow-hidden bg-blue-50/30">
                    <div className="px-3.5 py-2.5 sm:px-4 sm:py-3 bg-blue-50 border-b border-blue-100 flex justify-between items-center">
                        <h3 className="text-xs sm:text-sm font-bold text-blue-800 flex items-center gap-2">
                            <Plus size={15} />
                            Add Questions to Exam
                        </h3>
                        <button
                            onClick={() => setShowQuestionSelector(false)}
                            className="p-1 hover:bg-blue-100 rounded-full text-blue-400 hover:text-blue-600 transition-colors"
                        >
                            <X size={16} />
                        </button>
                    </div>
                    <div className="p-3 sm:p-4 bg-white">
                        <QuestionSelector
                            onSelect={handleAddQuestions}
                            selectedQuestionIds={examQuestions.map(q => q.question_id)}
                        />
                    </div>
                </div>
            )}

            {showFolderSelector && (
                <div>
                    <FolderQuestionSelector
                        onQuestionsSelected={handleAddQuestions}
                        onClose={() => setShowFolderSelector(false)}
                    />
                </div>
            )}

            {/* Rescore Feedback Banner */}
            {rescoreFeedback && (
                <div className={`p-3.5 rounded-xl flex items-center justify-between text-xs sm:text-sm shadow-2xs ${
                    rescoreFeedback.type === 'success' 
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
                        : 'bg-red-50 text-red-800 border border-red-200'
                }`}>
                    <div className="flex items-center gap-2">
                        {rescoreFeedback.type === 'success' ? (
                            <CheckCircle size={18} className="text-emerald-600 shrink-0" />
                        ) : (
                            <AlertCircle size={18} className="text-red-600 shrink-0" />
                        )}
                        <span className="font-medium">{rescoreFeedback.message}</span>
                    </div>
                    <button
                        onClick={() => setRescoreFeedback(null)}
                        className="p-1 hover:bg-black/5 rounded-full transition-colors cursor-pointer ml-2"
                        title="Dismiss"
                    >
                        <X size={15} />
                    </button>
                </div>
            )}

            {/* Questions List (Separate Section - Excluded from the Toolbar Card) */}
            <div className="space-y-3.5 sm:space-y-4 w-full min-w-0">
                {examQuestions.length === 0 ? (
                    <div className="text-center py-12 sm:py-16 bg-white rounded-xl border border-slate-200 border-dashed p-6">
                        <div className="w-12 h-12 sm:w-16 sm:h-16 bg-slate-50 text-slate-300 rounded-full flex items-center justify-center mx-auto mb-3 sm:mb-4 shadow-sm border border-slate-100">
                            <FileQuestion size={28} className="sm:w-8 sm:h-8" />
                        </div>
                        <h3 className="text-base sm:text-lg font-medium text-slate-900 mb-1">No questions added yet</h3>
                        <p className="text-xs sm:text-sm text-slate-500 mb-4 sm:mb-6">
                            Start building your exam by adding questions from the bank or folders.
                        </p>
                        <div className="flex flex-wrap justify-center gap-2 sm:gap-3">
                            <button
                                onClick={() => setShowFolderSelector(true)}
                                className="px-3 sm:px-4 py-2 bg-white border border-slate-300 text-slate-700 text-xs sm:text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors shadow-sm cursor-pointer"
                            >
                                Add from Folder
                            </button>
                            <button
                                onClick={() => setShowQuestionSelector(true)}
                                className="px-3 sm:px-4 py-2 bg-blue-600 text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors shadow-sm cursor-pointer"
                            >
                                Browse Question Bank
                            </button>
                        </div>
                    </div>
                ) : filteredExamQuestions.length === 0 ? (
                    <div className="text-center py-10 bg-white rounded-xl border border-slate-200 shadow-sm p-6">
                        <p className="text-slate-600 text-sm font-medium">No questions matched the active filters.</p>
                        <button
                            onClick={() => {
                                setSearchTerm('');
                                setSelectedSubject('all');
                                setSelectedAccuracy('all');
                                setSortOrder('default');
                            }}
                            className="mt-3 px-3.5 py-1.5 text-xs text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg font-medium transition-colors cursor-pointer"
                        >
                            Reset Filters
                        </button>
                    </div>
                ) : (
                    filteredExamQuestions.map((eq) => {
                        const originalIndex = examQuestions.findIndex(q => q.question_id === eq.question_id) + 1;
                        return (
                            <div
                                key={eq.id || eq.question_id}
                                className={`
                                    group relative bg-white border rounded-xl p-3.5 sm:p-5 shadow-sm transition-all duration-200 w-full min-w-0
                                    ${selectedQuestionIds.has(eq.question_id) ? 'border-blue-500 ring-1 ring-blue-500 bg-blue-50/10' : 'border-slate-200 hover:border-blue-300'}
                                `}
                            >
                                <div className="flex items-start gap-2.5 sm:gap-4 w-full min-w-0">
                                    <div className="pt-1 shrink-0">
                                        <input
                                            type="checkbox"
                                            checked={selectedQuestionIds.has(eq.question_id)}
                                            onChange={() => toggleSelectQuestion(eq.question_id)}
                                            className="w-4 h-4 sm:w-5 sm:h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 transition-all cursor-pointer accent-blue-600"
                                        />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        {/* Header Row */}
                                        <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-3">
                                            <span className="text-xs sm:text-sm font-bold text-slate-900 bg-slate-100 px-2 sm:px-2.5 py-0.5 rounded-md min-w-[32px] text-center border border-slate-200 shrink-0">
                                                {originalIndex}
                                            </span>
                                            <a
                                                href={`/questions/edit/${eq.question_id || eq.questions?.id}?returnUrl=${encodeURIComponent(`/exams/${id}/questions`)}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-md text-[11px] sm:text-xs font-mono font-bold bg-slate-100 text-slate-700 hover:text-blue-600 hover:bg-blue-50 border border-slate-200 hover:border-blue-200 transition-colors shrink-0"
                                                title="Click to edit Question in new tab"
                                            >
                                                ID: #{eq.question_id || eq.questions?.id}
                                            </a>
                                            <span className="inline-flex items-center px-2 sm:px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-100 uppercase tracking-wide shrink-0">
                                                {eq.questions?.question_type?.split(',')[0] || 'MCQ'}
                                            </span>
                                            <span className="inline-flex items-center px-2 sm:px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                                                Mark: {eq.marks || 0}
                                            </span>
                                            {(eq.questions?.subjects?.name || eq.questions?.subject?.name || eq.questions?.subject) && (
                                                <span
                                                    className="inline-flex items-center px-2 sm:px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100 max-w-full sm:max-w-md truncate shrink-0"
                                                    title={eq.questions.subjects?.name || eq.questions.subject?.name || eq.questions.subject}
                                                >
                                                    {eq.questions.subjects?.name || eq.questions.subject?.name || eq.questions.subject}
                                                </span>
                                            )}
                                        </div>

                                        {/* Question Text */}
                                        <div className="text-sm sm:text-base font-medium text-slate-800 mb-3 sm:mb-4 leading-relaxed min-w-0 break-words overflow-x-auto">
                                            <MathText formatQuestion>{eq.questions?.question_text}</MathText>
                                        </div>

                                        {/* Options Grid */}
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3 mb-3 sm:mb-4">
                                            {eq.questions?.options && sortOptions(eq.questions.options).map((option) => (
                                                <div
                                                    key={option.id}
                                                    className={`
                                                        flex items-center gap-2.5 sm:gap-3 p-2.5 rounded-lg border text-xs sm:text-sm min-w-0
                                                        ${option.is_correct
                                                            ? 'bg-emerald-50 border-emerald-200'
                                                            : 'bg-white border-slate-200 hover:border-slate-300'}
                                                    `}
                                                >
                                                    <span className={`
                                                        w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0
                                                        ${option.is_correct ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500'}
                                                    `}>
                                                        {option.option_label}
                                                    </span>
                                                    <span className={`flex-1 min-w-0 break-words overflow-hidden ${option.is_correct ? 'text-emerald-800 font-medium' : 'text-slate-600'}`}>
                                                        <MathText>{option.option_text}</MathText>
                                                    </span>
                                                    {option.is_correct && <CheckCircle size={15} className="text-emerald-600 shrink-0" />}
                                                </div>
                                            ))}
                                        </div>

                                        {/* Explanation */}
                                        {eq.questions?.explanation && (
                                            <div className="mb-3 sm:mb-4 p-3 sm:p-4 bg-slate-50 border border-slate-100 rounded-lg text-xs sm:text-sm text-slate-700 leading-relaxed min-w-0 break-words overflow-hidden">
                                                <span className="font-semibold text-slate-900 block mb-1">Explanation:</span>
                                                <MathText>{stripExplanationHeader(eq.questions.explanation)}</MathText>
                                            </div>
                                        )}

                                        {/* Footer with Usages, Metadata, and Edit / Delete Actions */}
                                        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 pt-3 border-t border-slate-100 text-xs sm:text-sm">
                                            <div className="flex flex-wrap items-center gap-2.5 sm:gap-4 text-slate-500">
                                                <QuestionUsages usages={questionUsage[eq.question_id] || []} />

                                                {eq.questions?.percentage_correct !== null && eq.questions?.percentage_correct !== undefined && (
                                                    <div className={`flex items-center gap-1 font-semibold ${
                                                        Number(eq.questions.percentage_correct) < 35 ? 'text-amber-600' : 'text-emerald-600'
                                                    }`}>
                                                        <CheckCircle size={13} />
                                                        <span>{eq.questions.percentage_correct}% Accuracy</span>
                                                        {Number(eq.questions.percentage_correct) < 35 && (
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setBulkModalInitialMode('balance_options');
                                                                    setSelectedQuestionIds(new Set([eq.question_id || eq.questions?.id]));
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

                                                {eq.questions?.tags && eq.questions.tags.length > 0 && (
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {eq.questions.tags.map(tag => (
                                                            <span key={tag.id} className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 text-slate-600 text-xs rounded-full border border-slate-200">
                                                                <Tag size={10} /> {tag.tag_name}
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>

                                            <div className="flex items-center gap-1.5 sm:gap-2 ml-auto">
                                                {(() => {
                                                    const qObj = eq.questions || {};
                                                    const opts = qObj.options || qObj.question_options || [];
                                                    const googleUrl = buildGoogleQuestionSearchUrl(
                                                        qObj.question_text,
                                                        isNatQuestion(qObj) ? [] : sortOptions(opts)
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
                                                    href={`/questions/edit/${eq.question_id || eq.questions?.id}?returnUrl=${encodeURIComponent(`/exams/${id}/questions`)}`}
                                                    onClick={(e) => {
                                                        if (e.ctrlKey || e.metaKey || e.button === 1) return;
                                                        e.preventDefault();
                                                        router.push(`/questions/edit/${eq.question_id || eq.questions?.id}?returnUrl=${encodeURIComponent(`/exams/${id}/questions`)}`);
                                                    }}
                                                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs sm:text-sm text-blue-600 font-medium rounded-lg hover:bg-blue-50 transition-colors cursor-pointer"
                                                    title="Edit Question (Ctrl+Click to open in new tab)"
                                                >
                                                    <Edit2 size={13} /> <span>Edit</span>
                                                </a>
                                                <button
                                                    onClick={() => handleRemoveQuestion(eq.question_id)}
                                                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs sm:text-sm text-red-600 font-medium rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                                                    title="Remove Question from Exam"
                                                >
                                                    <Trash2 size={13} /> <span>Delete</span>
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            {/* Section Manager Modal */}
            <SectionManager
                examId={id}
                isOpen={showSectionManager}
                onClose={() => setShowSectionManager(false)}
                onSectionsUpdated={loadQuestions}
            />

            {/* Option Rebalance Modal (Plan A & Plan B) */}
            {showRebalanceModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg sm:max-w-xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
                        {/* Modal Header */}
                        <div className="px-5 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between shrink-0">
                            <div className="flex items-center gap-2.5">
                                <div className="p-2 bg-blue-100 text-blue-700 rounded-lg">
                                    <Scale size={18} />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-slate-900">Rebalance Option Distribution</h3>
                                    <p className="text-xs text-slate-500">Balances answer keys towards ~25% each (A, B, C, D)</p>
                                </div>
                            </div>
                            <button
                                onClick={() => !rebalanceExecuting && setShowRebalanceModal(false)}
                                className="p-1 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-200/50 transition-colors cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-5 space-y-4 overflow-y-auto">
                            {rebalanceLoading ? (
                                <div className="py-8 flex flex-col items-center justify-center text-slate-500">
                                    <RefreshCw className="w-6 h-6 animate-spin text-blue-600 mb-2" />
                                    <p className="text-xs font-medium">Analyzing question distribution...</p>
                                </div>
                            ) : rebalanceData ? (
                                <>
                                    {/* Distribution Comparison Grid */}
                                    <div className="grid grid-cols-4 gap-2 text-center">
                                        {['a', 'b', 'c', 'd'].map(opt => {
                                            const curr = rebalanceData.currentCounts[opt] || 0;
                                            const tgt = rebalanceData.targetCounts[opt] || 0;
                                            const isChanged = curr !== tgt;
                                            return (
                                                <div key={opt} className={`p-2.5 rounded-xl border ${isChanged ? 'bg-blue-50/50 border-blue-200' : 'bg-slate-50 border-slate-200'}`}>
                                                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-xs font-bold inline-flex items-center justify-center mb-1 uppercase">
                                                        {opt}
                                                    </span>
                                                    <div className="text-xs font-semibold text-slate-700">
                                                        {curr} <span className="text-slate-400 font-normal">→</span> <span className="text-blue-700 font-bold">{tgt}</span>
                                                    </div>
                                                    <div className="text-[10px] text-slate-500 mt-0.5">
                                                        Target: ~{Math.round((tgt / (rebalanceData.totalQuestions || 1)) * 100)}%
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {/* Stats Highlights */}
                                    <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-50 rounded-lg text-xs text-slate-600 border border-slate-200">
                                        <span>Total Questions: <strong>{rebalanceData.totalQuestions}</strong></span>
                                        <span>Swaps needed: <strong className="text-blue-600 font-bold">{rebalanceData.rebalancedCount}</strong></span>
                                        {rebalanceData.lockedCount > 0 && (
                                            <span title="Locked questions with 'All of the above' or 'Both A and B' are kept in original place">
                                                Locked: <strong className="text-amber-700">{rebalanceData.lockedCount}</strong>
                                            </span>
                                        )}
                                    </div>

                                    {/* Student Attempts Status Banner */}
                                    {rebalanceData.attemptsCount > 0 ? (
                                        <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <ShieldAlert size={16} className="text-amber-600 shrink-0" />
                                                <span className="truncate">
                                                    <strong>{rebalanceData.attemptsCount} student attempt{rebalanceData.attemptsCount > 1 ? 's' : ''}</strong> recorded for this exam
                                                </span>
                                            </div>
                                            <span className="px-2 py-0.5 bg-amber-200/80 text-amber-950 font-bold text-[10px] rounded-full shrink-0 uppercase tracking-wide">
                                                Active Attempts
                                            </span>
                                        </div>
                                    ) : (
                                        <div className="p-3 bg-emerald-50/80 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
                                            <CheckCircle size={16} className="text-emerald-600 shrink-0" />
                                            <span><strong>0 student attempts</strong> recorded. Safe for instant update.</span>
                                        </div>
                                    )}

                                    {/* Strategy Choice Section */}
                                    <div className="space-y-2.5 pt-1">
                                        <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                                            Select Rebalance Strategy
                                        </label>

                                        {/* Plan B: In-Place Rebalance Card */}
                                        <div
                                            onClick={() => setSelectedPlan('in_place')}
                                            className={`p-3.5 rounded-xl border-2 transition-all cursor-pointer ${
                                                selectedPlan === 'in_place'
                                                    ? 'border-blue-600 bg-blue-50/40 shadow-xs'
                                                    : 'border-slate-200 hover:border-slate-300 bg-white'
                                            }`}
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex items-start gap-2.5">
                                                    <div className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                                                        selectedPlan === 'in_place' ? 'border-blue-600 bg-blue-600' : 'border-slate-300'
                                                    }`}>
                                                        {selectedPlan === 'in_place' && <div className="w-1.5 h-1.5 bg-white rounded-full"></div>}
                                                    </div>
                                                    <div>
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900">
                                                                <Zap size={15} className="text-blue-600" />
                                                                <span>Plan B: In-Place Rebalance</span>
                                                            </div>
                                                            <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-[10px] font-bold rounded-full">
                                                                Recommended • Seamless
                                                            </span>
                                                        </div>
                                                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                                                            Rebalances this exam directly without creating duplicates. The exam ID, URL, course, and chapter remain completely unchanged.
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>

                                            {rebalanceData.attemptsCount > 0 && (
                                                <div className="mt-2.5 ml-6 p-2 bg-emerald-50/80 border border-emerald-200/80 rounded-lg text-[11px] text-emerald-900 flex items-start gap-1.5">
                                                    <CheckCircle size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                                                    <span>
                                                        <strong>Automatic Attempt Remapping:</strong> All <strong>{rebalanceData.attemptsCount}</strong> student attempts will have their answer options remapped to the new positions so previous scores and answers stay 100% accurate!
                                                    </span>
                                                </div>
                                            )}
                                        </div>

                                        {/* Plan A: Clone & Rebalance Card */}
                                        <div
                                            onClick={() => setSelectedPlan('plan_a')}
                                            className={`p-3.5 rounded-xl border-2 transition-all cursor-pointer ${
                                                selectedPlan === 'plan_a'
                                                    ? 'border-indigo-600 bg-indigo-50/40 shadow-xs'
                                                    : 'border-slate-200 hover:border-slate-300 bg-white'
                                            }`}
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex items-start gap-2.5">
                                                    <div className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                                                        selectedPlan === 'plan_a' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'
                                                    }`}>
                                                        {selectedPlan === 'plan_a' && <div className="w-1.5 h-1.5 bg-white rounded-full"></div>}
                                                    </div>
                                                    <div className="flex-1">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900">
                                                                <Copy size={15} className="text-indigo-600" />
                                                                <span>Plan A: Clone to New Exam</span>
                                                            </div>
                                                            <span className="px-2 py-0.5 bg-indigo-100 text-indigo-700 text-[10px] font-bold rounded-full">
                                                                Archive / Duplicate
                                                            </span>
                                                        </div>
                                                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                                                            Leaves this existing exam and its attempts untouched, and creates a separate balanced clone in Draft mode.
                                                        </p>

                                                        {selectedPlan === 'plan_a' && (
                                                            <div className="mt-2.5 pt-2.5 border-t border-indigo-200/60" onClick={(e) => e.stopPropagation()}>
                                                                <label className="block text-[11px] font-bold text-indigo-950 uppercase mb-1">
                                                                    New Balanced Exam Title
                                                                </label>
                                                                <input
                                                                    type="text"
                                                                    value={newExamTitle}
                                                                    onChange={(e) => setNewExamTitle(e.target.value)}
                                                                    className="w-full px-3 py-1.5 bg-white border border-indigo-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                                                                />
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </>
                            ) : null}
                        </div>

                        {/* Modal Footer */}
                        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5 shrink-0">
                            <button
                                onClick={() => setShowRebalanceModal(false)}
                                disabled={rebalanceExecuting}
                                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 rounded-lg hover:bg-slate-200/50 transition-colors cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleExecuteRebalance}
                                disabled={rebalanceLoading || rebalanceExecuting || (rebalanceData && rebalanceData.isAlreadyBalanced)}
                                className={`flex items-center gap-1.5 px-4 py-2 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm transition-all cursor-pointer ${
                                    selectedPlan === 'in_place'
                                        ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700'
                                        : 'bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700'
                                }`}
                            >
                                {rebalanceExecuting ? (
                                    <>
                                        <RefreshCw size={13} className="animate-spin" />
                                        <span>{selectedPlan === 'in_place' ? 'Rebalancing In-Place & Remapping...' : 'Creating Balanced Clone...'}</span>
                                    </>
                                ) : (
                                    <>
                                        {selectedPlan === 'in_place' ? <Zap size={13} /> : <Copy size={13} />}
                                        <span>
                                            {rebalanceData?.isAlreadyBalanced
                                                ? 'Already Balanced'
                                                : (selectedPlan === 'in_place' ? 'Confirm & Rebalance In-Place (Plan B)' : 'Confirm & Clone (Plan A)')}
                                        </span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Bulk AI Explanation Modal */}
            {showBulkAIModal && (
                <BulkAIExplanationModal
                    isOpen={showBulkAIModal}
                    onClose={() => setShowBulkAIModal(false)}
                    examId={id}
                    examName={exam?.title || ''}
                    selectedQuestionIds={Array.from(selectedQuestionIds)}
                    initialMode={bulkModalInitialMode}
                    onComplete={() => {
                        loadQuestions();
                    }}
                />
            )}

            {/* AI Classify Subjects Modal */}
            {showClassifyModal && (
                <ClassifyFolderSubjectsModal
                    isOpen={showClassifyModal}
                    onClose={() => setShowClassifyModal(false)}
                    examId={id}
                    totalQuestions={examQuestions.length}
                    onComplete={() => {
                        loadQuestions();
                    }}
                />
            )}
        </div>
    );
};

export default ExamQuestions;
