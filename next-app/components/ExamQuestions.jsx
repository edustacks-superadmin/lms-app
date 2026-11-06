'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Plus, Trash2, X, Layers, AlertCircle, FileQuestion, FolderOpen, CheckCircle, Tag, Edit2, Search } from 'lucide-react';
import { useExams } from '../context/ExamContext';
import { useQuestionFolders } from '../context/QuestionFolderContext';
import MathText from './MathText';
import QuestionSelector from './QuestionSelector';
import FolderQuestionSelector from './FolderQuestionSelector';
import SectionManager from './SectionManager';
import QuestionUsages from './QuestionUsages';

const ExamQuestions = ({ examId }) => {
    const params = useParams();
    const id = examId || params?.id;
    const router = useRouter();
    const { getExamById, fetchExamQuestions, addQuestionToExam, removeQuestionFromExam, bulkRemoveQuestionsFromExam, getExamSections, updateQuestionSection } = useExams();
    const { getQuestionsUsage } = useQuestionFolders();
    const [exam, setExam] = useState(null);
    const [examQuestions, setExamQuestions] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [loading, setLoading] = useState(true);
    const [showQuestionSelector, setShowQuestionSelector] = useState(false);
    const [showFolderSelector, setShowFolderSelector] = useState(false);
    const [selectedQuestionIds, setSelectedQuestionIds] = useState(new Set());
    const [sections, setSections] = useState([]);
    const [showSectionManager, setShowSectionManager] = useState(false);
    const [questionUsage, setQuestionUsage] = useState({});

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

    const filteredExamQuestions = examQuestions.filter(eq => {
        if (!searchTerm.trim()) return true;
        const term = searchTerm.toLowerCase().trim();
        const q = eq.questions || {};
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
    });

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
                            onClick={() => router.push(`/exams/${id}`)}
                            className="p-1.5 sm:p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-500 hover:text-slate-700 shrink-0 mt-0.5 sm:mt-0"
                            title="Back to Exam"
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
                                {searchTerm.trim() ? `${filteredExamQuestions.length} / ${examQuestions.length}` : examQuestions.length}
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

                {/* Search & Select All Row */}
                {examQuestions.length > 0 && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 pt-3 border-t border-slate-100">
                        <div className="relative flex-1 w-full sm:max-w-md">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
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

                        <div className="flex items-center gap-2 px-3 py-1.5 sm:py-2 bg-slate-50 rounded-lg border border-slate-200 self-start sm:self-auto shrink-0">
                            <input
                                type="checkbox"
                                checked={isAllSelected}
                                onChange={toggleSelectAll}
                                id="select-all-exam"
                                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 transition-all cursor-pointer accent-blue-600"
                            />
                            <label htmlFor="select-all-exam" className="text-xs sm:text-sm font-medium text-slate-600 cursor-pointer select-none">
                                Select All {searchTerm.trim() ? `(${filteredExamQuestions.length})` : ''}
                            </label>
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
                        <p className="text-slate-600 text-sm font-medium">No questions matched your search &quot;{searchTerm}&quot;.</p>
                        <button
                            onClick={() => setSearchTerm('')}
                            className="mt-3 px-3.5 py-1.5 text-xs text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg font-medium transition-colors cursor-pointer"
                        >
                            Clear Search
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
                                            <MathText>{eq.questions?.question_text}</MathText>
                                        </div>

                                        {/* Options Grid */}
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3 mb-3 sm:mb-4">
                                            {eq.questions?.options && eq.questions.options.map((option) => (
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
                                                <MathText>{eq.questions.explanation}</MathText>
                                            </div>
                                        )}

                                        {/* Footer with Usages, Metadata, and Edit / Delete Actions */}
                                        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 pt-3 border-t border-slate-100 text-xs sm:text-sm">
                                            <div className="flex flex-wrap items-center gap-2.5 sm:gap-4 text-slate-500">
                                                <QuestionUsages usages={questionUsage[eq.question_id] || []} />

                                                {eq.questions?.percentage_correct !== null && eq.questions?.percentage_correct !== undefined && (
                                                    <div className="flex items-center gap-1 text-emerald-600 font-semibold">
                                                        <CheckCircle size={13} />
                                                        <span>{eq.questions.percentage_correct}% Accuracy</span>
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
                                                <button
                                                    onClick={() => router.push(`/questions/edit/${eq.question_id || eq.questions?.id}?returnUrl=${encodeURIComponent(`/exams/${id}/questions`)}`)}
                                                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs sm:text-sm text-blue-600 font-medium rounded-lg hover:bg-blue-50 transition-colors cursor-pointer"
                                                    title="Edit Question"
                                                >
                                                    <Edit2 size={13} /> <span>Edit</span>
                                                </button>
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
        </div>
    );
};

export default ExamQuestions;
