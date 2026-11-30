'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import { ArrowLeft, Plus, X, Save, CheckCircle, Eye, Code, Tag, Trash2, Sparkles, Loader2, Folder, FolderOpen, FileText, Search, ExternalLink, ScanText, Scale } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { useQuestions } from '../context/QuestionContext';
import { useSubjects } from '../context/SubjectContext';
import { useQuestionFolders } from '../context/QuestionFolderContext';
import MathText from './MathText';
import RichTextEditor from './RichTextEditor';
import TagSelector from './TagSelector';
import { useTags } from '../context/TagContext';
import AiRectifyModal from './AiRectifyModal';
import AiBalanceOptionsModal from './AiBalanceOptionsModal';
import { buildSubjectTreeOptions } from '../lib/subjectHierarchy';
import { isNatQuestion, parseNatTarget, normalizeQuestionType, resolveMarks } from '../utils/natEvaluator';

const CreateQuestion = ({ questionId }) => {
    const params = useParams();
    const id = questionId || params?.id;
    const router = useRouter();
    const searchParams = useSearchParams();
    const folderId = searchParams.get('folderId');
    const returnUrl = searchParams.get('returnUrl');

    const { addQuestion, updateQuestion, fetchQuestionById, questions, fetchQuestions } = useQuestions();
    const { subjects, fetchSubjects } = useSubjects();
    const { folders, fetchFolders, addQuestionToFolder, removeQuestionFromFolder, getQuestionUsage } = useQuestionFolders();
    const { tags: allTags, fetchTags: fetchSystemTags } = useTags();

    const [formData, setFormData] = useState({
        question_text: '',
        question_type: 'MCQ, Single Correct Question',
        subject_id: '',
        difficulty_level: '',
        explanation: '',
        answer: '',
        marks: 1
    });

    const [natMode, setNatMode] = useState('exact'); // 'exact' | 'range'
    const [natExact, setNatExact] = useState('');
    const [natMin, setNatMin] = useState('');
    const [natMax, setNatMax] = useState('');

    const [options, setOptions] = useState([
        { option_label: 'a', option_text: '', is_correct: false },
        { option_label: 'b', option_text: '', is_correct: false },
        { option_label: 'c', option_text: '', is_correct: false },
        { option_label: 'd', option_text: '', is_correct: false }
    ]);

    const [tags, setTags] = useState([]);
    const [tagInput, setTagInput] = useState('');
    const [selectedFolders, setSelectedFolders] = useState([]);
    const [currentFolderUsage, setCurrentFolderUsage] = useState([]);
    const [linkedExams, setLinkedExams] = useState([]);

    const subjectOptions = useMemo(() => {
        return buildSubjectTreeOptions(subjects);
    }, [subjects]);
    const [allAvailableFolders, setAllAvailableFolders] = useState([]);
    const [folderSearchTerm, setFolderSearchTerm] = useState('');
    const [loadingFolders, setLoadingFolders] = useState(false);
    const [error, setError] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [loading, setLoading] = useState(() => Boolean(questionId || params?.id));

    // AI Rectify States
    const [isAiAnalyzing, setIsAiAnalyzing] = useState(false);
    const [aiModalOpen, setAiModalOpen] = useState(false);
    const [aiResult, setAiResult] = useState(null);
    const [aiSuccessMessage, setAiSuccessMessage] = useState(null);

    // AI Balance Options States
    const [isBalancingOptions, setIsBalancingOptions] = useState(false);
    const [balanceModalOpen, setBalanceModalOpen] = useState(false);
    const [balanceResult, setBalanceResult] = useState(null);

    // Batch Option Images to LaTeX state
    const [convertingOptionImages, setConvertingOptionImages] = useState(false);
    const [ocrBatchMsg, setOcrBatchMsg] = useState(null);
    const [allowNoAnswer, setAllowNoAnswer] = useState(false);

    useEffect(() => {
        fetchSubjects();
        fetchFolders();
        fetchSystemTags();

        // Fetch full searchable list of question folders for the picker
        const loadAllFolders = async () => {
            setLoadingFolders(true);
            try {
                const { data, error } = await supabase
                    .from('question_folders')
                    .select('id, name')
                    .order('name', { ascending: true });
                if (!error && data) {
                    setAllAvailableFolders(data);
                }
            } catch (e) {
                console.error('Error fetching question folders:', e);
            } finally {
                setLoadingFolders(false);
            }
        };
        loadAllFolders();
    }, []);

    useEffect(() => {
        if (folderId) {
            const numId = Number(folderId);
            setSelectedFolders(prev => [...new Set([...prev.map(Number), numId])]);
        }
    }, [folderId]);

    useEffect(() => {
        const loadQuestionData = async () => {
            if (id) {
                setLoading(true);
                const result = await fetchQuestionById(id);
                if (result.success && result.data) {
                    const question = result.data;
                    const isNat = isNatQuestion(question);
                    const loadedType = normalizeQuestionType(question.question_type, question);
                    const resolvedMarks = question.marks != null
                        ? Number(question.marks)
                        : Number(resolveMarks(question));
                    const finalMarks = Number.isFinite(resolvedMarks) && resolvedMarks > 0 ? resolvedMarks : 1;
                    setFormData({
                        question_text: question.question_text || '',
                        question_type: loadedType,
                        subject_id: question.subject_id || '',
                        difficulty_level: question.difficulty_level || '',
                        explanation: question.explanation || '',
                        answer: question.answer || '',
                        marks: finalMarks
                    });

                    if (isNat) {
                        const target = parseNatTarget(question);
                        if (target?.type === 'range') {
                            setNatMode('range');
                            setNatMin(String(target.min));
                            setNatMax(String(target.max));
                            setNatExact('');
                            setAllowNoAnswer(false);
                        } else if (target?.type === 'exact') {
                            setNatMode('exact');
                            setNatExact(String(target.value));
                            setNatMin('');
                            setNatMax('');
                            setAllowNoAnswer(false);
                        } else if (!question.answer) {
                            setAllowNoAnswer(true);
                        }
                    }

                    if (!isNat && question.options && question.options.length > 0) {
                        const hasCorrect = question.options.some(opt => Boolean(opt.is_correct));
                        if (!hasCorrect) {
                            setAllowNoAnswer(true);
                        }
                        setOptions(question.options.map((opt, idx) => ({
                            option_label: opt.option_label || String.fromCharCode(97 + idx),
                            option_text: opt.option_text || '',
                            is_correct: Boolean(opt.is_correct),
                            id: opt.id
                        })));
                    }

                    if (question.tags && question.tags.length > 0) {
                        setTags(question.tags.map(t => t.tag_name));
                    }

                    // 1. Fetch folder usage for this question
                    const usageResult = await getQuestionUsage(id);
                    if (usageResult.success && usageResult.data) {
                        const folderIds = usageResult.data.map(item => Number(item.folder_id));
                        setSelectedFolders(folderIds);
                        setCurrentFolderUsage(usageResult.data);

                        // Ensure any assigned folder is included in available folders list
                        setAllAvailableFolders(prev => {
                            const existingIds = new Set(prev.map(f => Number(f.id)));
                            const missing = usageResult.data
                                .filter(item => !existingIds.has(Number(item.folder_id)))
                                .map(item => ({
                                    id: Number(item.folder_id),
                                    name: item.question_folders?.name || `Folder #${item.folder_id}`
                                }));
                            return missing.length > 0 ? [...missing, ...prev] : prev;
                        });
                    }

                    // 2. Fetch linked exams for this question
                    try {
                        const { data: eqData } = await supabase
                            .from('exam_questions')
                            .select('exam_id')
                            .eq('question_id', id);
                        if (eqData && eqData.length > 0) {
                            const examIds = [...new Set(eqData.map(e => e.exam_id).filter(Boolean))];
                            const { data: examData } = await supabase
                                .from('exams')
                                .select('id, title')
                                .in('id', examIds);
                            setLinkedExams(examData || []);
                        }
                    } catch (e) {
                        console.error('Error fetching linked exams:', e);
                    }
                }
                setLoading(false);
            }
        };
        loadQuestionData();
    }, [id]);

    // Computed folders list: floats selected folders to the top and filters by search term
    const displayedFolders = useMemo(() => {
        let list = allAvailableFolders.length > 0 ? allAvailableFolders : folders;

        if (folderSearchTerm.trim()) {
            const term = folderSearchTerm.trim().toLowerCase();
            list = list.filter(f => (f.name || '').toLowerCase().includes(term));
        }

        return [...list].sort((a, b) => {
            const aSelected = selectedFolders.some(fId => Number(fId) === Number(a.id));
            const bSelected = selectedFolders.some(fId => Number(fId) === Number(b.id));
            if (aSelected && !bSelected) return -1;
            if (!aSelected && bSelected) return 1;
            return (a.name || '').localeCompare(b.name || '');
        });
    }, [allAvailableFolders, folders, folderSearchTerm, selectedFolders]);

    const handleOptionChange = (index, field, value) => {
        if (field === 'is_correct' && value) {
            setAllowNoAnswer(false);
        }
        setOptions(prevOptions => {
            if (prevOptions[index] && prevOptions[index][field] === value) {
                return prevOptions;
            }
            const isMultiple = formData.question_type?.toLowerCase().includes('multiple');
            return prevOptions.map((opt, i) => {
                if (i !== index) {
                    if (field === 'is_correct' && value && !isMultiple) {
                        return { ...opt, is_correct: false };
                    }
                    return opt;
                }
                return { ...opt, [field]: value };
            });
        });
    };

    const addOption = () => {
        setOptions(prevOptions => {
            const nextCharCode = 97 + prevOptions.length;
            const nextLabel = String.fromCharCode(nextCharCode);
            return [
                ...prevOptions,
                { option_label: nextLabel, option_text: '', is_correct: false }
            ];
        });
    };

    const removeOption = (indexToRemove) => {
        setOptions(prevOptions => {
            if (prevOptions.length <= 2) {
                setError('A question must have at least 2 options.');
                return prevOptions;
            }
            const filtered = prevOptions.filter((_, idx) => idx !== indexToRemove);
            return filtered.map((opt, idx) => ({
                ...opt,
                option_label: String.fromCharCode(97 + idx)
            }));
        });
    };

    const optionsWithImageCount = useMemo(() => {
        return (options || []).filter(opt => /<img\b/i.test(opt.option_text || '')).length;
    }, [options]);

    const handleConvertAllOptionImages = async () => {
        if (convertingOptionImages || optionsWithImageCount === 0) return;
        setConvertingOptionImages(true);
        setOcrBatchMsg(null);
        setError(null);
        try {
            const res = await fetch('/api/admin/questions/image-to-latex', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ options })
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Failed to convert option images');
            }
            if (data.options && Array.isArray(data.options)) {
                setOptions(data.options);
                const count = data.convertedCount ?? optionsWithImageCount;
                setOcrBatchMsg(`Successfully transcribed and converted ${count} formula image${count > 1 ? 's' : ''} to LaTeX math!`);
                setTimeout(() => setOcrBatchMsg(null), 8000);
            }
        } catch (err) {
            console.error('Batch image to LaTeX error:', err);
            setError(err.message || 'Failed to convert option images to LaTeX');
        } finally {
            setConvertingOptionImages(false);
        }
    };

    const addTag = () => {
        if (tagInput.trim() && !tags.includes(tagInput.trim())) {
            setTags([...tags, tagInput.trim()]);
            setTagInput('');
        }
    };

    const removeTag = (tagToRemove) => {
        setTags(tags.filter(tag => tag !== tagToRemove));
    };

    const handleAiRectify = async () => {
        setIsAiAnalyzing(true);
        setError(null);
        setAiSuccessMessage(null);
        try {
            const selectedSubject = subjects?.find(s => s.id == formData.subject_id);
            const isNat = isNatQuestion({ ...formData, options });
            const currentNatAns = formData.answer || (natMode === 'range' ? `${natMin} to ${natMax}` : natExact);

            const payload = {
                question_text: formData.question_text,
                question_type: formData.question_type,
                subject: selectedSubject ? selectedSubject.name : '',
                options: isNat ? [] : options,
                answer: currentNatAns,
                natExact,
                natMin,
                natMax,
                natMode,
                explanation: formData.explanation
            };

            const res = await fetch('/api/admin/questions/ai-rectify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const rawText = await res.text();
            let data = null;
            try {
                data = rawText ? JSON.parse(rawText) : null;
            } catch {
                data = null;
            }

            if (!res.ok || !data?.success) {
                const fallbackMsg = res.status >= 500
                    ? `Server error (${res.status}): Request timed out or AI upstream failed. Please try again.`
                    : `Failed to rectify question with AI (HTTP ${res.status})`;
                throw new Error(data?.error || fallbackMsg);
            }

            setAiResult(data);
            setAiModalOpen(true);
        } catch (err) {
            console.error('AI rectify error:', err);
            setError(err.message || 'AI rectification failed. Please try again.');
        } finally {
            setIsAiAnalyzing(false);
        }
    };

    const handleApplyAiChanges = (rectified) => {
        if (!rectified) return;

        const isNat = isNatQuestion({ ...formData, options });

        if (rectified.question_text !== undefined) {
            setFormData(prev => ({
                ...prev,
                question_text: rectified.question_text,
                explanation: rectified.explanation !== undefined ? rectified.explanation : prev.explanation
            }));
        }

        if (isNat) {
            // For NAT questions: ensure options remain empty and update the numerical answer
            setOptions([]);
            const newAns = rectified.nat_answer || rectified.answer;
            if (newAns) {
                const cleanAns = String(newAns).trim();
                setFormData(prev => ({ ...prev, answer: cleanAns }));

                const rangeMatch = cleanAns.match(/^(-?\d+(?:\.\d+)?)\s+to\s+(-?\d+(?:\.\d+)?)$/i);
                if (rangeMatch) {
                    setNatMode('range');
                    setNatMin(rangeMatch[1]);
                    setNatMax(rangeMatch[2]);
                    setNatExact('');
                } else {
                    setNatMode('exact');
                    setNatExact(cleanAns);
                    setNatMin('');
                    setNatMax('');
                }
            }
            setAiSuccessMessage('AI rectifications applied to editor! Verified NAT question text, formula, and numerical answer key.');
            setTimeout(() => setAiSuccessMessage(null), 8000);
            return;
        }

        if (rectified.options && rectified.options.length > 0) {
            const correctTarget = rectified.correct_answer
                ? String(rectified.correct_answer).toLowerCase().trim()
                : null;

            setOptions(prevOptions => {
                return rectified.options.map((opt, idx) => {
                    const label = (opt.option_label || String.fromCharCode(97 + idx)).toLowerCase().trim();
                    const isCorrect = correctTarget
                        ? (label === correctTarget || opt.is_correct === true)
                        : Boolean(opt.is_correct);

                    return {
                        option_label: label,
                        option_text: opt.option_text || '',
                        is_correct: isCorrect,
                        id: prevOptions[idx]?.id
                    };
                });
            });
        }

        setAiSuccessMessage('AI rectifications applied to editor! Review your fields below and click "Save Question" to save.');
        setTimeout(() => setAiSuccessMessage(null), 8000);
    };

    const handleAiBalanceOptions = async () => {
        const hasCorrect = options.some(opt => Boolean(opt.is_correct));
        if (!hasCorrect && !allowNoAnswer) {
            setError('Please mark the correct answer circle first so the AI knows which option to preserve.');
            return;
        }

        setIsBalancingOptions(true);
        setError(null);

        try {
            const payload = {
                questionId: id || null,
                questionData: {
                    question_text: formData.question_text,
                    options,
                    explanation: formData.explanation
                }
            };

            const res = await fetch('/api/admin/questions/ai-balance-options', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const data = await res.json();
            if (!res.ok || !data?.success) {
                throw new Error(data?.error || `Failed to balance options (HTTP ${res.status})`);
            }

            setBalanceResult(data);
            setBalanceModalOpen(true);
        } catch (err) {
            console.error('AI balance error:', err);
            setError(err.message || 'AI distractor balancing failed. Please try again.');
        } finally {
            setIsBalancingOptions(false);
        }
    };

    const handleApplyBalancedOptions = (newOptions) => {
        if (!Array.isArray(newOptions) || newOptions.length === 0) return;
        setOptions(prevOptions => {
            return newOptions.map((opt, idx) => ({
                option_label: opt.option_label || String.fromCharCode(97 + idx),
                option_text: opt.option_text || '',
                is_correct: Boolean(opt.is_correct),
                id: prevOptions[idx]?.id
            }));
        });
        setBalanceModalOpen(false);
        setAiSuccessMessage('Balanced options applied to editor! Click "Save Question" to commit.');
        setTimeout(() => setAiSuccessMessage(null), 8000);
    };

    const handleMarksChange = (val) => {
        const numVal = val === '' ? '' : Number(val);
        setFormData(prev => {
            let updatedText = prev.question_text || '';
            if (numVal && updatedText && /\(\s*[12]\s*Marks?\s*\)/i.test(updatedText)) {
                updatedText = updatedText.replace(/\(\s*[12]\s*Marks?\s*\)/i, `(${numVal} Mark${numVal === 1 ? '' : 's'})`);
            }
            return {
                ...prev,
                marks: numVal,
                question_text: updatedText
            };
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        setSubmitting(true);

        const isNat = isNatQuestion({ ...formData, options });
        const resolvedMarks = formData.marks != null && formData.marks !== '' ? Number(formData.marks) : 1;
        let payloadFormData = {
            ...formData,
            question_type: isNat ? 'NAT' : formData.question_type,
            marks: resolvedMarks
        };
        let cleanedOptions = [];

        if (isNat) {
            if (!allowNoAnswer) {
                if (natMode === 'exact') {
                    const num = Number(String(natExact).trim());
                    if (String(natExact).trim() === '' || !Number.isFinite(num)) {
                        setError('Please enter a valid numerical answer (or check "No Answer Key").');
                        setSubmitting(false);
                        return;
                    }
                    payloadFormData.answer = String(natExact).trim();
                } else {
                    const minVal = Number(String(natMin).trim());
                    const maxVal = Number(String(natMax).trim());
                    if (String(natMin).trim() === '' || String(natMax).trim() === '' || !Number.isFinite(minVal) || !Number.isFinite(maxVal)) {
                        setError('Please enter valid minimum and maximum numerical bounds.');
                        setSubmitting(false);
                        return;
                    }
                    const low = Math.min(minVal, maxVal);
                    const high = Math.max(minVal, maxVal);
                    payloadFormData.answer = `${low} to ${high}`;
                }
            } else {
                payloadFormData.answer = '';
            }
        } else {
            const hasCorrectAnswer = options.some(opt => opt.is_correct);
            if (!hasCorrectAnswer && !allowNoAnswer) {
                setError('Please mark at least one correct answer, or check "No Answer Key" for cancelled/discrepancy questions.');
                setSubmitting(false);
                return;
            }

            cleanedOptions = options.map(opt => ({
                ...opt,
                option_text: (opt.option_text || '')
                    .replace(/class=["']MsoNormal["']/gi, '')
                    .replace(/style=["']\s*["']/gi, '')
                    .replace(/[\r\n]+/g, ' ')
                    .replace(/[ ]{2,}/g, ' ')
                    .trim()
            }));
        }

        const result = id
            ? await updateQuestion(id, payloadFormData, cleanedOptions, tags)
            : await addQuestion(payloadFormData, cleanedOptions, tags);

        if (result.success) {
            const questionId = id || result.data.id;

            const currentUsage = await getQuestionUsage(questionId);
            const currentFolderIds = currentUsage.success ? currentUsage.data.map(item => Number(item.folder_id)) : [];
            const selectedFolderIds = selectedFolders.map(Number);

            for (const fId of selectedFolderIds) {
                if (!currentFolderIds.includes(fId)) {
                    await addQuestionToFolder(questionId, fId);
                }
            }

            for (const fId of currentFolderIds) {
                if (!selectedFolderIds.includes(fId)) {
                    await removeQuestionFromFolder(questionId, fId);
                }
            }

            if (returnUrl) {
                router.push(returnUrl);
            } else if (folderId && !id) {
                router.push(`/questions/folders/${folderId}`);
            } else {
                router.push('/questions');
            }
        } else {
            setError(result.error);
        }

        setSubmitting(false);
    };

    if (loading) {
        return (
            <div className="max-w-5xl mx-auto p-16 text-center text-gray-500 flex flex-col items-center justify-center gap-3">
                <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
                <p className="text-sm font-medium">Loading question details...</p>
            </div>
        );
    }

    return (
        <div className="max-w-5xl mx-auto p-4 sm:p-6 pb-20">
            <div className="mb-6">
                <button
                    onClick={() => {
                        if (returnUrl) {
                            router.push(returnUrl);
                        } else {
                            router.back();
                        }
                    }}
                    className="flex items-center gap-2 text-gray-500 hover:text-blue-600 transition-colors bg-transparent border-none cursor-pointer"
                >
                    <ArrowLeft size={20} /> Back
                </button>
            </div>

            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 m-0">
                    {id ? 'Edit Question' : 'Add New Question'}
                </h1>
                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={handleAiRectify}
                        disabled={isAiAnalyzing || submitting}
                        className="px-4 py-2.5 bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 text-white rounded-lg font-medium shadow-md shadow-indigo-600/20 hover:from-purple-700 hover:to-blue-700 active:scale-[0.98] transition-all disabled:opacity-70 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
                        title="Audit, detect issues, and polish with AI"
                    >
                        {isAiAnalyzing ? (
                            <>
                                <Loader2 size={18} className="animate-spin" />
                                <span>Analyzing with AI...</span>
                            </>
                        ) : (
                            <>
                                <Sparkles size={18} className="text-yellow-300" />
                                <span>AI Rectify</span>
                            </>
                        )}
                    </button>
                    <button
                        onClick={handleSubmit}
                        disabled={submitting || isAiAnalyzing}
                        className="px-6 py-2.5 bg-blue-600 text-white rounded-lg font-medium shadow-lg shadow-blue-600/20 hover:bg-blue-700 active:scale-[0.98] transition-all disabled:opacity-70 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
                    >
                        <Save size={18} />
                        {submitting ? 'Saving...' : 'Save Question'}
                    </button>
                </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                <div className="p-6 sm:p-8">
                    {/* Question Associations Banner (Folders & Linked Exams) */}
                    {id && (
                        <div className="mb-6 p-4 sm:p-5 bg-gradient-to-r from-blue-50/80 via-indigo-50/50 to-slate-50 rounded-2xl border border-blue-100/90 shadow-2xs flex flex-col gap-3">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                {/* Folders */}
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-900 uppercase tracking-wider mb-2">
                                        <Folder size={14} className="text-blue-600" />
                                        <span>Belongs to Question Folder(s) ({currentFolderUsage.length})</span>
                                    </div>
                                    {currentFolderUsage.length > 0 ? (
                                        <div className="flex flex-wrap gap-2">
                                            {currentFolderUsage.map(fu => (
                                                <Link
                                                    key={fu.folder_id}
                                                    href={`/questions/folders/${fu.folder_id}`}
                                                    target="_blank"
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-blue-700 border border-blue-200 shadow-2xs hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-all group"
                                                    title="Click to open this folder in a new tab"
                                                >
                                                    <FolderOpen size={13} className="text-blue-500 group-hover:text-white" />
                                                    <span className="truncate max-w-[280px] sm:max-w-[360px]">
                                                        {fu.question_folders?.name || `Folder #${fu.folder_id}`}
                                                    </span>
                                                    <ExternalLink size={11} className="opacity-60 group-hover:opacity-100 shrink-0" />
                                                </Link>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="text-xs text-slate-400 italic m-0">
                                            Not assigned to any question folder yet. Select a folder on the right to link it.
                                        </p>
                                    )}
                                </div>

                                {/* Linked Exams */}
                                {linkedExams.length > 0 && (
                                    <div className="md:border-l md:border-blue-200/60 md:pl-5 md:max-w-[45%]">
                                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-indigo-900 uppercase tracking-wider mb-2">
                                            <FileText size={14} className="text-indigo-600" />
                                            <span>Used in Exam(s) ({linkedExams.length})</span>
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            {linkedExams.map(ex => (
                                                <Link
                                                    key={ex.id}
                                                    href={`/exams/${ex.id}/questions`}
                                                    target="_blank"
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-indigo-700 border border-indigo-200 shadow-2xs hover:bg-indigo-600 hover:text-white hover:border-indigo-600 transition-all group"
                                                    title="Click to view exam questions"
                                                >
                                                    <FileText size={13} className="text-indigo-500 group-hover:text-white" />
                                                    <span className="truncate max-w-[240px]">{ex.title}</span>
                                                    <ExternalLink size={11} className="opacity-60 group-hover:opacity-100 shrink-0" />
                                                </Link>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                    {aiSuccessMessage && (
                        <div className="p-4 mb-6 bg-emerald-50 text-emerald-800 rounded-lg border border-emerald-200 text-sm flex items-center justify-between shadow-sm">
                            <div className="flex items-center gap-2">
                                <CheckCircle size={18} className="text-emerald-600" />
                                <span>{aiSuccessMessage}</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setAiSuccessMessage(null)}
                                className="text-emerald-500 hover:text-emerald-700 p-1"
                            >
                                <X size={16} />
                            </button>
                        </div>
                    )}

                    {error && (
                        <div className="p-4 mb-6 bg-red-50 text-red-700 rounded-lg border border-red-200 text-sm flex flex-wrap items-center justify-between gap-3 shadow-sm">
                            <div className="flex items-center gap-2">
                                <X size={16} className="shrink-0 text-red-500" />
                                <span>{error}</span>
                            </div>
                            {!options.some(opt => opt.is_correct) && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setAllowNoAnswer(true);
                                        setError(null);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 active:scale-95 text-white rounded-lg text-xs font-bold shrink-0 transition-all cursor-pointer shadow-sm"
                                >
                                    <span>Submit without answer key</span>
                                </button>
                            )}
                        </div>
                    )}

                    <form onSubmit={handleSubmit}>
                        {/* Question Text */}
                        <div className="mb-6">
                            <label className="block text-sm font-semibold text-gray-700 mb-2">
                                Question Text *
                            </label>
                            <div className="border border-gray-200 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500 transition-all">
                                <RichTextEditor
                                    value={formData.question_text}
                                    onChange={(content) => setFormData(prev => ({ ...prev, question_text: content }))}
                                    placeholder="Enter your question here..."
                                    height="110px"
                                    formatQuestion
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-6">
                            {/* Question Type */}
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-2">
                                    Question Type
                                </label>
                                <select
                                    className="w-full p-2.5 border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-sm"
                                    value={normalizeQuestionType(formData.question_type, { ...formData, options })}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setFormData(prev => ({ ...prev, question_type: val }));
                                        if (isNatQuestion({ question_type: val })) {
                                            const target = parseNatTarget({ ...formData, question_type: val });
                                            if (target?.type === 'range') {
                                                setNatMode('range');
                                                setNatMin(String(target.min));
                                                setNatMax(String(target.max));
                                                setNatExact('');
                                                setAllowNoAnswer(false);
                                            } else if (target?.type === 'exact') {
                                                setNatMode('exact');
                                                setNatExact(String(target.value));
                                                setNatMin('');
                                                setNatMax('');
                                                setAllowNoAnswer(false);
                                            }
                                        }
                                    }}
                                >
                                    <option value="MCQ, Single Correct Question">MCQ, Single Correct Question</option>
                                    <option value="MCQ, Multiple Correct Questions">MCQ, Multiple Correct Questions</option>
                                    <option value="NAT, Numerical Answer Type">NAT, Numerical Answer Type</option>
                                </select>
                            </div>

                            {/* Marks / Weightage */}
                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <label className="block text-sm font-semibold text-gray-700">
                                        Marks / Weightage *
                                    </label>
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => handleMarksChange(1)}
                                            className={`px-2.5 py-0.5 text-xs font-bold rounded-md transition-all cursor-pointer ${
                                                Number(formData.marks) === 1
                                                    ? 'bg-blue-600 text-white shadow-xs'
                                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                            }`}
                                            title="1 Mark Question (standard GATE 1 Mark)"
                                        >
                                            1 Mark
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleMarksChange(2)}
                                            className={`px-2.5 py-0.5 text-xs font-bold rounded-md transition-all cursor-pointer ${
                                                Number(formData.marks) === 2
                                                    ? 'bg-blue-600 text-white shadow-xs'
                                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                            }`}
                                            title="2 Marks Question (standard GATE 2 Marks)"
                                        >
                                            2 Marks
                                        </button>
                                    </div>
                                </div>
                                <div className="relative">
                                    <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        value={formData.marks ?? 1}
                                        onChange={(e) => handleMarksChange(e.target.value)}
                                        placeholder="1 or 2"
                                        className="w-full p-2.5 pr-14 border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-mono font-medium text-gray-900 text-sm"
                                    />
                                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-400 pointer-events-none">
                                        Marks
                                    </span>
                                </div>
                            </div>

                            {/* Difficulty Level */}
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-2">
                                    Difficulty Level
                                </label>
                                <select
                                    className="w-full p-2.5 border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-sm"
                                    value={formData.difficulty_level}
                                    onChange={(e) => setFormData(prev => ({ ...prev, difficulty_level: e.target.value }))}
                                >
                                    <option value="">Select difficulty</option>
                                    <option value="Easy">Easy</option>
                                    <option value="Medium">Medium</option>
                                    <option value="Hard">Hard</option>
                                </select>
                            </div>
                        </div>

                        {/* Subject */}
                        <div className="mb-8">
                            <label className="block text-sm font-semibold text-gray-700 mb-2">
                                Subject
                            </label>
                            <select
                                className="w-full md:w-1/2 p-2.5 border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                                value={formData.subject_id}
                                onChange={(e) => setFormData(prev => ({ ...prev, subject_id: e.target.value }))}
                            >
                                <option value="">Select a subject</option>
                                {subjectOptions.map(subject => (
                                    <option key={subject.id} value={subject.id}>
                                        {subject.displayLabel}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Options */}
                        <div className="mb-8 bg-gray-50/50 p-5 sm:p-6 rounded-2xl border border-gray-100">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <label className="text-base font-bold text-gray-800 flex items-center gap-2 m-0">
                                        Answer Options
                                        <span className="text-xs font-normal text-gray-500 bg-white px-2 py-0.5 rounded border border-gray-200">
                                            Click circle to mark correct
                                        </span>
                                    </label>
                                    <label
                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-all select-none shadow-sm ${
                                            allowNoAnswer
                                                ? 'bg-amber-100 text-amber-900 border-amber-300 ring-2 ring-amber-400/30'
                                                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'
                                        }`}
                                        title="Enable to submit question without any correct answer key (e.g. for cancelled, discrepancy, or bonus questions)"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={allowNoAnswer}
                                            onChange={(e) => {
                                                const checked = e.target.checked;
                                                setAllowNoAnswer(checked);
                                                if (checked) {
                                                    setOptions(prev => prev.map(o => ({ ...o, is_correct: false })));
                                                    setError(null);
                                                }
                                            }}
                                            className="w-3.5 h-3.5 rounded text-amber-600 focus:ring-amber-500 border-gray-300 cursor-pointer"
                                        />
                                        <span>No Answer Key (Cancelled / Discrepancy)</span>
                                    </label>
                                </div>
                                {!isNatQuestion({ ...formData, options }) && (
                                <div className="flex items-center gap-2">
                                    {optionsWithImageCount > 0 && (
                                        <button
                                            type="button"
                                            disabled={convertingOptionImages}
                                            onClick={handleConvertAllOptionImages}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 hover:from-emerald-100 hover:to-teal-100 text-emerald-800 font-bold rounded-lg text-xs transition-all border border-emerald-300 shadow-sm cursor-pointer active:scale-95 disabled:opacity-60"
                                            title="Automatically transcribe and convert formula/diagram images in all options to LaTeX math"
                                        >
                                            {convertingOptionImages ? (
                                                <>
                                                    <Loader2 size={14} className="animate-spin text-emerald-600" />
                                                    <span>Converting ({optionsWithImageCount}) to LaTeX...</span>
                                                </>
                                            ) : (
                                                <>
                                                    <ScanText size={14} className="text-emerald-700" />
                                                    <span>Convert Option Images to LaTeX ({optionsWithImageCount})</span>
                                                </>
                                            )}
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        disabled={isBalancingOptions || convertingOptionImages}
                                        onClick={handleAiBalanceOptions}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-indigo-50 via-purple-50 to-indigo-50 hover:from-indigo-100 hover:to-purple-100 text-indigo-700 font-bold rounded-lg text-xs transition-all border border-indigo-200 shadow-sm cursor-pointer active:scale-95 disabled:opacity-60"
                                        title="AI Distractor Balancer: Rewrites incorrect options to match correct answer's length and eliminate giveaway tells"
                                    >
                                        {isBalancingOptions ? (
                                            <>
                                                <Loader2 size={14} className="animate-spin text-indigo-600" />
                                                <span>Balancing Options...</span>
                                            </>
                                        ) : (
                                            <>
                                                <Scale size={14} className="text-indigo-600" />
                                                <span>AI Balance Options</span>
                                            </>
                                        )}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={addOption}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 font-semibold rounded-lg text-xs transition-all border border-blue-200 hover:border-blue-300 cursor-pointer shadow-sm active:scale-[0.98]"
                                    >
                                        <Plus size={15} />
                                        Add Option ({String.fromCharCode(65 + options.length)})
                                    </button>
                                </div>
                                )}
                            </div>

                            {ocrBatchMsg && (
                                <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-medium flex items-center gap-2">
                                    <CheckCircle size={15} className="text-emerald-600 shrink-0" />
                                    <span>{ocrBatchMsg}</span>
                                </div>
                            )}

                            {isNatQuestion({ ...formData, options }) ? (
                                <div className="bg-white border border-blue-200 rounded-xl p-5 space-y-4">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div>
                                            <h3 className="text-sm font-bold text-gray-900">Numerical Answer Key (NAT)</h3>
                                            <p className="text-xs text-gray-500">Enter an exact numerical value or an inclusive min–max range (as in GATE exams).</p>
                                        </div>
                                        <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-1">
                                            <button
                                                type="button"
                                                onClick={() => setNatMode('exact')}
                                                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer border-none ${
                                                    natMode === 'exact' ? 'bg-blue-600 text-white shadow-xs' : 'bg-transparent text-gray-600 hover:text-gray-900'
                                                }`}
                                            >
                                                Exact Value
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setNatMode('range')}
                                                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer border-none ${
                                                    natMode === 'range' ? 'bg-blue-600 text-white shadow-xs' : 'bg-transparent text-gray-600 hover:text-gray-900'
                                                }`}
                                            >
                                                Range (Min to Max)
                                            </button>
                                        </div>
                                    </div>

                                    {!allowNoAnswer && (
                                        natMode === 'exact' ? (
                                            <div className="max-w-xs">
                                                <label className="block text-xs font-semibold text-gray-700 mb-1.5">Correct Numerical Value</label>
                                                <input
                                                    type="number"
                                                    step="any"
                                                    value={natExact}
                                                    onChange={(e) => {
                                                        setNatExact(e.target.value);
                                                        if (allowNoAnswer) setAllowNoAnswer(false);
                                                    }}
                                                    placeholder="e.g., 15.5"
                                                    className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                                />
                                            </div>
                                        ) : (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg">
                                                <div>
                                                    <label className="block text-xs font-semibold text-gray-700 mb-1.5">Minimum Accepted Value</label>
                                                    <input
                                                        type="number"
                                                        step="any"
                                                        value={natMin}
                                                        onChange={(e) => {
                                                            setNatMin(e.target.value);
                                                            if (allowNoAnswer) setAllowNoAnswer(false);
                                                        }}
                                                        placeholder="e.g., 29"
                                                        className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-semibold text-gray-700 mb-1.5">Maximum Accepted Value</label>
                                                    <input
                                                        type="number"
                                                        step="any"
                                                        value={natMax}
                                                        onChange={(e) => {
                                                            setNatMax(e.target.value);
                                                            if (allowNoAnswer) setAllowNoAnswer(false);
                                                        }}
                                                        placeholder="e.g., 30"
                                                        className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                                    />
                                                </div>
                                            </div>
                                        )
                                    )}
                                </div>
                            ) : (
                            <>
                            <div className="space-y-3">
                                {options.map((option, index) => (
                                    <div key={index} className="group">
                                        <div className="flex gap-3 items-center">
                                            <button
                                                type="button"
                                                className={`
                                                    w-9 h-9 min-w-[2.25rem] rounded-full flex items-center justify-center font-bold text-base transition-all shadow-sm cursor-pointer border-none
                                                    ${option.is_correct
                                                        ? 'bg-emerald-500 text-white shadow-emerald-500/30 ring-2 ring-emerald-500 ring-offset-2'
                                                        : 'bg-white text-gray-400 border border-gray-200 hover:border-gray-300 hover:text-gray-600'}
                                                `}
                                                onClick={() => handleOptionChange(index, 'is_correct', !option.is_correct)}
                                                title="Click to mark as correct"
                                            >
                                                {option.option_label.toUpperCase()}
                                            </button>

                                            <div className="flex-1 border border-gray-200 rounded-lg bg-white overflow-hidden group-focus-within:ring-2 group-focus-within:ring-blue-500/20 group-focus-within:border-blue-500 transition-all">
                                                <RichTextEditor
                                                    value={option.option_text}
                                                    onChange={(content) => handleOptionChange(index, 'option_text', content)}
                                                    placeholder={`Option ${option.option_label.toUpperCase()}`}
                                                    height="50px"
                                                />
                                            </div>

                                            <div className="flex items-center gap-1 min-w-[36px] justify-center">
                                                {option.is_correct && (
                                                    <CheckCircle className="text-emerald-500 animate-in fade-in zoom-in duration-200" size={20} />
                                                )}
                                                {options.length > 2 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => removeOption(index)}
                                                        className="w-7 h-7 flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors cursor-pointer border-none bg-transparent"
                                                        title={`Delete Option ${option.option_label.toUpperCase()}`}
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div className="mt-4 pt-3 border-t border-gray-200/60 flex items-center justify-between text-xs text-gray-500">
                                <span>Options: {options.map(o => o.option_label.toUpperCase()).join(', ')}</span>
                                <button
                                    type="button"
                                    onClick={addOption}
                                    className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 font-semibold cursor-pointer border-none bg-transparent hover:underline"
                                >
                                    <Plus size={14} /> Add Option ({String.fromCharCode(65 + options.length)})
                                </button>
                            </div>
                            </>
                            )}
                        </div>

                        {/* Explanation */}
                        <div className="mb-8">
                            <label className="block text-sm font-semibold text-gray-700 mb-2">
                                Explanation (Optional)
                            </label>
                            <div className="border border-gray-200 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500 transition-all">
                                <RichTextEditor
                                    value={formData.explanation}
                                    onChange={(content) => setFormData(prev => ({ ...prev, explanation: content }))}
                                    placeholder="Explain why the answer is correct..."
                                    height="90px"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            {/* Tags */}
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-2">
                                    Tags
                                </label>

                                <div className="mb-4 bg-gray-50 p-3 rounded-lg border border-gray-200">
                                    <label className="block text-xs font-bold text-gray-500 mb-2 uppercase tracking-wide">
                                        Select from System Tags
                                    </label>
                                    <TagSelector
                                        type="question"
                                        showSelected={false}
                                        selectedTags={allTags && tags ? tags.map(tName => allTags.find(t => t.name === tName)?.id).filter(id => id !== undefined) : []}
                                        onChange={(newIds) => {
                                             const selectedNames = newIds.map(id => allTags.find(t => t.id === id)?.name).filter(Boolean);
                                             const currentCustomTags = tags.filter(tName => !allTags.some(t => t.name === tName));
                                             setTags([...currentCustomTags, ...selectedNames]);
                                        }}
                                    />
                                </div>

                                <div className="flex gap-2 mb-3">
                                    <input
                                        type="text"
                                        value={tagInput}
                                        onChange={(e) => setTagInput(e.target.value)}
                                        onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())}
                                        placeholder="Add a tag..."
                                        className="flex-1 p-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                    />
                                    <button
                                        type="button"
                                        onClick={addTag}
                                        className="px-4 py-2 bg-blue-50 text-blue-600 font-medium rounded-lg hover:bg-blue-100 transition-colors"
                                    >
                                        Add
                                    </button>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {tags.map(tag => (
                                        <span
                                            key={tag}
                                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium bg-gray-100 text-gray-700 border border-gray-200"
                                        >
                                            <Tag size={12} className="text-gray-400" />
                                            {tag}
                                            <X
                                                size={14}
                                                className="cursor-pointer text-gray-400 hover:text-red-500 transition-colors"
                                                onClick={() => removeTag(tag)}
                                            />
                                        </span>
                                    ))}
                                    {tags.length === 0 && <span className="text-gray-400 text-sm italic">No tags added</span>}
                                </div>
                            </div>

                            {/* Folders */}
                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <label className="text-sm font-semibold text-gray-700 m-0 flex items-center gap-1.5">
                                        <Folder size={15} className="text-blue-600" />
                                        <span>Add / Assign to Folders</span>
                                    </label>
                                    {selectedFolders.length > 0 && (
                                        <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                                            {selectedFolders.length} selected
                                        </span>
                                    )}
                                </div>

                                {/* Folder Quick Search */}
                                <div className="relative mb-2">
                                    <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                                    <input
                                        type="text"
                                        placeholder="Search 1,400+ folders..."
                                        value={folderSearchTerm}
                                        onChange={(e) => setFolderSearchTerm(e.target.value)}
                                        className="w-full pl-8 pr-7 py-1.5 text-xs border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all placeholder:text-gray-400"
                                    />
                                    {folderSearchTerm && (
                                        <button
                                            type="button"
                                            onClick={() => setFolderSearchTerm('')}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5 rounded cursor-pointer"
                                        >
                                            <X size={12} />
                                        </button>
                                    )}
                                </div>

                                {/* Folder List (Selected Floated to Top) */}
                                <div className="border border-gray-200 rounded-lg max-h-56 overflow-y-auto bg-gray-50/50 p-2">
                                    {loadingFolders ? (
                                        <div className="flex items-center justify-center gap-2 py-6 text-xs text-gray-400">
                                            <Loader2 size={14} className="animate-spin text-blue-500" />
                                            <span>Loading folders...</span>
                                        </div>
                                    ) : displayedFolders.length === 0 ? (
                                        <div className="text-xs text-gray-400 text-center py-4">
                                            {folderSearchTerm ? `No folders matching "${folderSearchTerm}"` : 'No folders available.'}
                                        </div>
                                    ) : (
                                        displayedFolders.map(folder => {
                                            const isChecked = selectedFolders.some(fId => Number(fId) === Number(folder.id));
                                            return (
                                                <label
                                                    key={folder.id}
                                                    className={`flex items-center gap-2.5 p-2 rounded-md cursor-pointer transition-all mb-1 last:mb-0 border ${
                                                        isChecked
                                                            ? 'bg-blue-50/90 text-blue-900 border-blue-200 font-medium shadow-2xs'
                                                            : 'bg-white hover:bg-gray-50 text-gray-700 border-gray-100 hover:border-gray-200'
                                                    }`}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={isChecked}
                                                        onChange={(e) => {
                                                            const fId = Number(folder.id);
                                                            if (e.target.checked) {
                                                                setSelectedFolders(prev => [...new Set([...prev.map(Number), fId])]);
                                                            } else {
                                                                setSelectedFolders(prev => prev.filter(id => Number(id) !== fId));
                                                            }
                                                        }}
                                                        className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 shrink-0"
                                                    />
                                                    <span className="text-xs leading-snug flex-1 break-words">{folder.name}</span>
                                                    {isChecked && (
                                                        <span className="text-[10px] uppercase tracking-wider font-bold text-blue-700 bg-white px-1.5 py-0.5 rounded border border-blue-200 shrink-0">
                                                            Assigned
                                                        </span>
                                                    )}
                                                </label>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        </div>
                    </form>
                </div>
            </div>

            <AiRectifyModal
                isOpen={aiModalOpen}
                onClose={() => setAiModalOpen(false)}
                onApply={handleApplyAiChanges}
                currentData={{
                    question_text: formData.question_text,
                    question_type: formData.question_type,
                    options: options,
                    answer: formData.answer || (natMode === 'range' ? `${natMin} to ${natMax}` : natExact),
                    explanation: formData.explanation
                }}
                aiResult={aiResult}
            />

            <AiBalanceOptionsModal
                isOpen={balanceModalOpen}
                onClose={() => setBalanceModalOpen(false)}
                onApply={handleApplyBalancedOptions}
                flawsDetected={balanceResult?.flawsDetected}
                balancingStrategy={balanceResult?.balancingStrategy}
                originalOptions={balanceResult?.originalOptions || options}
                balancedOptions={balanceResult?.balancedOptions || []}
                onRebalance={handleAiBalanceOptions}
            />
        </div>
    );
};

export default CreateQuestion;
