'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
    Sparkles, X, Layers, CheckCircle2, AlertCircle, Loader2, Play, Pause,
    RotateCcw, Trash2, Edit3, BookOpen, Clock, BrainCircuit, Check,
    FileText, ChevronRight, Plus, ExternalLink, Zap, HelpCircle, Eye
} from 'lucide-react';
import MathText from './MathText';
import { useToast } from '../context/ToastContext';

export default function AiExamGeneratorModal({ isOpen, onClose, initialCourseId, initialChapterId, onExamCreated }) {
    const { showToast } = useToast();

    // Mode: 'single' | 'bulk'
    const [activeTab, setActiveTab] = useState('single');

    // Global Metadata (courses, chapters, subjects)
    const [metaLoading, setMetaLoading] = useState(false);
    const [courses, setCourses] = useState([]);
    const [chapters, setChapters] = useState([]);
    const [subjects, setSubjects] = useState([]);

    // ----------------------------------------------------
    // SINGLE TOPIC STATE
    // ----------------------------------------------------
    // Step: 1 = input, 2 = configure & tune, 3 = review questions, 4 = published
    const [singleStep, setSingleStep] = useState(1);
    const [singleTopic, setSingleTopic] = useState('');
    const [singleReference, setSingleReference] = useState('');
    const [analyzing, setAnalyzing] = useState(false);

    // Config form
    const [examTitle, setExamTitle] = useState('');
    const [selectedSubjectId, setSelectedSubjectId] = useState('');
    const [questionsCount, setQuestionsCount] = useState(20);
    const [toughness, setToughness] = useState('Competitive Exam Mix');
    const [examStandard, setExamStandard] = useState('TNPSC / APPSC / SSC-JE');
    const [durationMinutes, setDurationMinutes] = useState(25);
    const [negativeMarks, setNegativeMarks] = useState(0.33);
    const [selectedCourseId, setSelectedCourseId] = useState(initialCourseId || '');
    const [selectedChapterId, setSelectedChapterId] = useState(initialChapterId || '');
    const [createSubChapter, setCreateSubChapter] = useState(false);
    const [subChapterName, setSubChapterName] = useState('');
    const [selectedProvider, setSelectedProvider] = useState('nvidia');

    // Questions Review State
    const [generating, setGenerating] = useState(false);
    const [generatedQuestions, setGeneratedQuestions] = useState([]);
    const [editingIndex, setEditingIndex] = useState(null);
    const [saving, setSaving] = useState(false);
    const [savedExamInfo, setSavedExamInfo] = useState(null);
    const [regeneratingIndex, setRegeneratingIndex] = useState(null);

    // ----------------------------------------------------
    // BULK AUTONOMOUS STATE
    // ----------------------------------------------------
    const [bulkTopicsText, setBulkTopicsText] = useState('');
    const [bulkParsedTopics, setBulkParsedTopics] = useState([]);
    const [bulkCount, setBulkCount] = useState(15);
    const [bulkToughness, setBulkToughness] = useState('Competitive Exam Mix');
    const [bulkStandard, setBulkStandard] = useState('TNPSC / APPSC / SSC-JE');
    const [bulkProvider, setBulkProvider] = useState('nvidia');
    const [bulkCourseId, setBulkCourseId] = useState(initialCourseId || '');
    const [bulkChapterId, setBulkChapterId] = useState(initialChapterId || '');
    const [bulkChapterStrategy, setBulkChapterStrategy] = useState('subchapter'); // 'subchapter' | 'chapter' | 'standalone'

    // Queue & Runner state
    const [bulkQueue, setBulkQueue] = useState([]); // [{ id, topic, status: 'pending'|'running'|'done'|'failed', examId, title, error }]
    const [isRunning, setIsRunning] = useState(false);
    const isRunningRef = useRef(false);
    const concurrencyLimit = 2; // Process 2 topics concurrently

    // Load Metadata on open
    useEffect(() => {
        if (isOpen) {
            fetchMeta();
        }
    }, [isOpen]);

    const fetchMeta = async () => {
        setMetaLoading(true);
        try {
            const res = await fetch('/api/admin/ai-exam/meta');
            const data = await res.json();
            if (data.success) {
                setCourses(data.courses || []);
                setChapters(data.chapters || []);
                setSubjects(data.subjects || []);
                if (initialCourseId) setSelectedCourseId(initialCourseId);
                if (initialChapterId) setSelectedChapterId(initialChapterId);
            }
        } catch (err) {
            console.error('Error fetching meta:', err);
        } finally {
            setMetaLoading(false);
        }
    };

    // Filtered chapters for single & bulk
    const filteredChapters = chapters.filter(c => !selectedCourseId || c.course_id === Number(selectedCourseId));
    const bulkFilteredChapters = chapters.filter(c => !bulkCourseId || c.course_id === Number(bulkCourseId));

    // Parse bulk topics whenever text changes
    useEffect(() => {
        if (!bulkTopicsText.trim()) {
            setBulkParsedTopics([]);
            return;
        }
        const lines = bulkTopicsText
            .split('\n')
            .map(line => line.replace(/^[\d\s.\-):*]+/, '').trim())
            .filter(line => line.length > 2);
        // Deduplicate
        const unique = Array.from(new Set(lines));
        setBulkParsedTopics(unique);
    }, [bulkTopicsText]);

    // ----------------------------------------------------
    // SINGLE TOPIC ACTIONS
    // ----------------------------------------------------
    const handleAnalyzeSingleTopic = async () => {
        if (!singleTopic.trim()) {
            showToast?.('Please enter a topic', 'error');
            return;
        }
        setAnalyzing(true);
        try {
            const res = await fetch('/api/admin/ai-exam/analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    topic: singleTopic,
                    referenceText: singleReference,
                    provider: selectedProvider
                })
            });
            const data = await res.json();
            if (data.success && data.analysis) {
                const a = data.analysis;
                setExamTitle(a.suggestedTitle || singleTopic);
                if (a.suggestedSubjectId) setSelectedSubjectId(a.suggestedSubjectId);
                if (a.suggestedCourseId && !selectedCourseId) setSelectedCourseId(a.suggestedCourseId);
                // Keep user's chosen questions count intact and calculate duration
                setDurationMinutes(Math.round(questionsCount * 1.25));
                setSingleStep(2);
            } else {
                // Fallback to manual step 2
                setExamTitle(singleTopic);
                setSingleStep(2);
            }
        } catch (err) {
            console.error('Analyze error:', err);
            setExamTitle(singleTopic);
            setSingleStep(2);
        } finally {
            setAnalyzing(false);
        }
    };

    const handleGenerateSingleQuestions = async () => {
        setGenerating(true);
        try {
            const subjectObj = subjects.find(s => s.id === Number(selectedSubjectId));
            const res = await fetch('/api/admin/ai-exam/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    topic: singleTopic,
                    count: questionsCount,
                    toughness,
                    examStandard,
                    referenceText: singleReference,
                    subjectName: subjectObj?.name || '',
                    provider: selectedProvider
                })
            });
            const data = await res.json();
            if (data.success && data.questions) {
                setGeneratedQuestions(data.questions);
                setSingleStep(3);
                showToast?.(`Generated ${data.questions.length} questions successfully!`, 'success');
            } else {
                throw new Error(data.error || 'Failed to generate questions');
            }
        } catch (err) {
            console.error('Generation error:', err);
            showToast?.(err.message, 'error');
        } finally {
            setGenerating(false);
        }
    };

    const handleRegenerateQuestion = async (idx) => {
        setRegeneratingIndex(idx);
        try {
            const target = generatedQuestions[idx];
            const res = await fetch('/api/admin/ai-exam/regenerate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    topic: singleTopic,
                    existingQuestion: target,
                    reason: 'Provide a fresh, distinct conceptual or numerical question with unique options',
                    toughness,
                    examStandard,
                    provider: selectedProvider
                })
            });
            const data = await res.json();
            if (data.success && data.question) {
                const updated = [...generatedQuestions];
                updated[idx] = data.question;
                setGeneratedQuestions(updated);
                showToast?.(`Question #${idx + 1} regenerated!`, 'success');
            } else {
                throw new Error(data.error || 'Failed to regenerate question');
            }
        } catch (err) {
            showToast?.(err.message, 'error');
        } finally {
            setRegeneratingIndex(null);
        }
    };

    const handleDeleteQuestion = (idx) => {
        const updated = generatedQuestions.filter((_, i) => i !== idx);
        setGeneratedQuestions(updated);
    };

    const handlePublishSingleExam = async () => {
        if (!examTitle.trim()) {
            showToast?.('Exam title is required', 'error');
            return;
        }
        if (generatedQuestions.length === 0) {
            showToast?.('At least 1 question is required', 'error');
            return;
        }

        setSaving(true);
        try {
            const res = await fetch('/api/admin/ai-exam/publish', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: examTitle,
                    durationMinutes,
                    marksPerQuestion: 1,
                    negativeMarks,
                    subjectId: selectedSubjectId ? Number(selectedSubjectId) : 5,
                    questions: generatedQuestions,
                    courseId: selectedCourseId ? Number(selectedCourseId) : null,
                    chapterId: selectedChapterId ? Number(selectedChapterId) : null,
                    subChapterName,
                    createSubChapter
                })
            });

            const data = await res.json();
            if (data.success && data.exam) {
                setSavedExamInfo(data.exam);
                setSingleStep(4);
                showToast?.('Exam created & published successfully!', 'success');
                onExamCreated?.(data.exam);
            } else {
                throw new Error(data.error || 'Failed to publish exam');
            }
        } catch (err) {
            showToast?.(err.message, 'error');
        } finally {
            setSaving(false);
        }
    };

    // ----------------------------------------------------
    // BULK AUTONOMOUS RUNNER
    // ----------------------------------------------------
    const startBulkQueue = () => {
        if (bulkParsedTopics.length === 0) {
            showToast?.('Please paste at least one topic', 'error');
            return;
        }

        // Initialize queue
        const initialQueue = bulkParsedTopics.map((topic, i) => ({
            id: i + 1,
            topic,
            status: 'pending',
            examId: null,
            title: topic,
            error: null
        }));

        setBulkQueue(initialQueue);
        setIsRunning(true);
        isRunningRef.current = true;
    };

    // Queue worker effect
    useEffect(() => {
        if (!isRunning) return;

        const processNextInQueue = async () => {
            if (!isRunningRef.current) return;

            // Find currently running count
            const currentlyRunning = bulkQueue.filter(q => q.status === 'running').length;
            if (currentlyRunning >= concurrencyLimit) return;

            // Find next pending item
            const nextIndex = bulkQueue.findIndex(q => q.status === 'pending');
            if (nextIndex === -1) {
                // If no pending items and none running, we're all done!
                if (currentlyRunning === 0) {
                    setIsRunning(false);
                    isRunningRef.current = false;
                    showToast?.('All topics processed!', 'success');
                }
                return;
            }

            // Mark item as running
            const targetItem = bulkQueue[nextIndex];
            setBulkQueue(prev => {
                const copy = [...prev];
                copy[nextIndex] = { ...copy[nextIndex], status: 'running' };
                return copy;
            });

            try {
                const res = await fetch('/api/admin/ai-exam/bulk-generate', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        topic: targetItem.topic,
                        count: bulkCount,
                        toughness: bulkToughness,
                        examStandard: bulkStandard,
                        provider: bulkProvider,
                        courseId: bulkCourseId || null,
                        chapterId: bulkChapterStrategy === 'standalone' ? null : (bulkChapterId || null),
                        createSubChapter: bulkChapterStrategy === 'subchapter',
                        subChapterName: bulkChapterStrategy === 'subchapter' ? targetItem.topic : ''
                    })
                });

                const data = await res.json();
                if (data.success) {
                    setBulkQueue(prev => {
                        const copy = [...prev];
                        copy[nextIndex] = {
                            ...copy[nextIndex],
                            status: 'done',
                            examId: data.examId,
                            title: data.title
                        };
                        return copy;
                    });
                } else {
                    throw new Error(data.error || 'Generation failed');
                }
            } catch (err) {
                setBulkQueue(prev => {
                    const copy = [...prev];
                    copy[nextIndex] = {
                        ...copy[nextIndex],
                        status: 'failed',
                        error: err.message
                    };
                    return copy;
                });
            }
        };

        const interval = setInterval(processNextInQueue, 800);
        return () => clearInterval(interval);
    }, [isRunning, bulkQueue]);

    const handleRetryFailedBulkItem = (index) => {
        setBulkQueue(prev => {
            const copy = [...prev];
            copy[index] = { ...copy[index], status: 'pending', error: null };
            return copy;
        });
        setIsRunning(true);
        isRunningRef.current = true;
    };

    const handlePauseBulk = () => {
        setIsRunning(false);
        isRunningRef.current = false;
    };

    const handleResumeBulk = () => {
        setIsRunning(true);
        isRunningRef.current = true;
    };

    if (!isOpen) return null;

    const completedCount = bulkQueue.filter(q => q.status === 'done').length;
    const progressPercent = bulkQueue.length > 0 ? Math.round((completedCount / bulkQueue.length) * 100) : 0;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-blue-50 via-white to-indigo-50/50">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20">
                            <Sparkles className="w-5 h-5 animate-pulse" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                                AI Exam Generator
                                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">Agentic</span>
                            </h2>
                            <p className="text-xs text-slate-500">Autonomous & Interactive MCQ Paper Setter for TNPSC, APPSC, SSC-JE</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Tabs */}
                <div className="flex border-b border-slate-200 bg-slate-50/70 px-6 pt-2">
                    <button
                        type="button"
                        onClick={() => setActiveTab('single')}
                        className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
                            activeTab === 'single'
                                ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg shadow-sm'
                                : 'border-transparent text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        <BrainCircuit className="w-4 h-4 text-blue-600" />
                        Interactive Studio (1 Topic)
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('bulk')}
                        className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
                            activeTab === 'bulk'
                                ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg shadow-sm'
                                : 'border-transparent text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        <Zap className="w-4 h-4 text-amber-500" />
                        Autonomous Bulk Generator (10 - 100+ Topics)
                    </button>
                </div>

                {/* Modal Body */}
                <div className="flex-1 overflow-y-auto p-6">
                    {/* ==================================================== */}
                    {/* TAB 1: SINGLE TOPIC INTERACTIVE STUDIO */}
                    {/* ==================================================== */}
                    {activeTab === 'single' && (
                        <div>
                            {/* Step Indicator */}
                            <div className="flex items-center justify-between max-w-xl mx-auto mb-6 px-4">
                                {[
                                    { s: 1, label: 'Topic & Notes' },
                                    { s: 2, label: 'Tuning & Target' },
                                    { s: 3, label: 'Review Questions' },
                                    { s: 4, label: 'Published' }
                                ].map((stepItem, idx) => (
                                    <React.Fragment key={stepItem.s}>
                                        <div className="flex flex-col items-center gap-1">
                                            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                                                singleStep === stepItem.s
                                                    ? 'bg-blue-600 text-white ring-4 ring-blue-100'
                                                    : singleStep > stepItem.s
                                                    ? 'bg-emerald-600 text-white'
                                                    : 'bg-slate-200 text-slate-500'
                                            }`}>
                                                {singleStep > stepItem.s ? <Check className="w-4 h-4" /> : stepItem.s}
                                            </div>
                                            <span className={`text-[11px] font-medium ${singleStep === stepItem.s ? 'text-blue-700' : 'text-slate-500'}`}>
                                                {stepItem.label}
                                            </span>
                                        </div>
                                        {idx < 3 && <div className={`flex-1 h-0.5 mx-2 ${singleStep > idx + 1 ? 'bg-emerald-500' : 'bg-slate-200'}`} />}
                                    </React.Fragment>
                                ))}
                            </div>

                            {/* SINGLE STEP 1: TOPIC INPUT */}
                            {singleStep === 1 && (
                                <div className="max-w-2xl mx-auto space-y-5">
                                    <div>
                                        <label className="block text-sm font-bold text-slate-800 mb-1">
                                            Topic or Concept Title <span className="text-red-500">*</span>
                                        </label>
                                        <input
                                            type="text"
                                            value={singleTopic}
                                            onChange={e => setSingleTopic(e.target.value)}
                                            placeholder="e.g. Planimeter and Pantograph – Errors, Formula & Operation"
                                            className="w-full px-4 py-3 border border-slate-300 rounded-xl text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none text-base font-medium shadow-sm"
                                            autoFocus
                                        />
                                        <p className="text-xs text-slate-500 mt-1.5">
                                            Type any engineering or general studies topic. The AI will analyze and format questions according to your exam pattern.
                                        </p>
                                    </div>

                                    <div>
                                        <label className="block text-sm font-semibold text-slate-700 mb-1">
                                            Optional Reference Notes / Syllabus / Textbook Snippet
                                        </label>
                                        <textarea
                                            rows={4}
                                            value={singleReference}
                                            onChange={e => setSingleReference(e.target.value)}
                                            placeholder="Paste relevant textbook text, bullet points, formula references, or syllabus constraints (optional)..."
                                            className="w-full px-4 py-3 border border-slate-300 rounded-xl text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm font-mono shadow-sm"
                                        />
                                        <p className="text-xs text-slate-500 mt-1">
                                            If provided, the AI prioritizes questions strictly from this source material.
                                        </p>
                                    </div>

                                    {/* Quick Settings in Step 1 */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                                                Questions to Generate
                                            </label>
                                            <div className="flex items-center gap-1.5">
                                                {[10, 15, 20, 25, 30].map(c => (
                                                    <button
                                                        key={c}
                                                        type="button"
                                                        onClick={() => {
                                                            setQuestionsCount(c);
                                                            setDurationMinutes(Math.round(c * 1.25));
                                                        }}
                                                        className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                                                            questionsCount === c
                                                                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                                        }`}
                                                    >
                                                        {c}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                                                Exam Standard / Pattern
                                            </label>
                                            <select
                                                value={examStandard}
                                                onChange={e => setExamStandard(e.target.value)}
                                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 bg-white"
                                            >
                                                <option value="TNPSC / APPSC / SSC-JE">TNPSC / APPSC / SSC-JE</option>
                                                <option value="APPSC AEE / AE">APPSC AEE / AE Civil</option>
                                                <option value="TNPSC AE & Combined Engg">TNPSC AE & Civil Assistant Engineer</option>
                                                <option value="SSC-JE Technical">SSC-JE Civil Engineering</option>
                                                <option value="GATE / ESE">GATE / ESE Civil</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between pt-4 border-t border-slate-200">
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-semibold text-slate-600">Engine:</span>
                                            <select
                                                value={selectedProvider}
                                                onChange={e => setSelectedProvider(e.target.value)}
                                                className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 bg-white"
                                            >
                                                <option value="nvidia">🟢 NVIDIA (Llama 3.3 70B - Recommended)</option>
                                                <option value="groq">⚡ Groq (Ultra-Fast ~3s)</option>
                                                <option value="deepseek">🧠 DeepSeek (Deep Reasoning)</option>
                                            </select>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={handleAnalyzeSingleTopic}
                                            disabled={analyzing || !singleTopic.trim()}
                                            className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-md shadow-blue-500/20 disabled:opacity-50 transition-all cursor-pointer"
                                        >
                                            {analyzing ? (
                                                <>
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                    Analyzing Topic with AI...
                                                </>
                                            ) : (
                                                <>
                                                    Continue to Configure
                                                    <ChevronRight className="w-4 h-4" />
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* SINGLE STEP 2: CONFIGURE & TUNE */}
                            {singleStep === 2 && (
                                <div className="max-w-2xl mx-auto space-y-5">
                                    <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl flex items-center justify-between">
                                        <div className="text-xs text-blue-900">
                                            <span className="font-bold">Topic:</span> {singleTopic}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setSingleStep(1)}
                                            className="text-xs text-blue-600 hover:text-blue-800 font-semibold underline"
                                        >
                                            Change Topic
                                        </button>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                                            Suggested Exam Title
                                        </label>
                                        <input
                                            type="text"
                                            value={examTitle}
                                            onChange={e => setExamTitle(e.target.value)}
                                            className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-slate-900 font-semibold text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                                                Subject
                                            </label>
                                            <select
                                                value={selectedSubjectId}
                                                onChange={e => setSelectedSubjectId(e.target.value)}
                                                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-800 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                            >
                                                <option value="">-- Select Subject --</option>
                                                {subjects.map(s => (
                                                    <option key={s.id} value={s.id}>{s.name}</option>
                                                ))}
                                            </select>
                                        </div>

                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                                                Exam Pattern / Standard
                                            </label>
                                            <select
                                                value={examStandard}
                                                onChange={e => setExamStandard(e.target.value)}
                                                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-800 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                            >
                                                <option value="TNPSC / APPSC / SSC-JE">TNPSC / APPSC / SSC-JE</option>
                                                <option value="TNPSC AE & Combined Engg">TNPSC AE & Civil Assistant Engineer</option>
                                                <option value="APPSC AEE / AE">APPSC AEE & General Studies</option>
                                                <option value="SSC-JE Technical">SSC-JE Civil Engineering</option>
                                                <option value="GATE / ESE">GATE / Engineering Services (ESE)</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                        <div>
                                            <div className="flex items-center justify-between mb-1">
                                                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                                                    Number of MCQs
                                                </label>
                                                <span className="text-xs font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
                                                    {questionsCount} Qs
                                                </span>
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {[10, 15, 20, 25, 30, 40].map(c => (
                                                    <button
                                                        key={c}
                                                        type="button"
                                                        onClick={() => {
                                                            setQuestionsCount(c);
                                                            setDurationMinutes(Math.round(c * 1.25));
                                                        }}
                                                        className={`flex-1 min-w-[32px] py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                                                            questionsCount === c
                                                                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                                                        }`}
                                                    >
                                                        {c}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                                                Difficulty Toughness
                                            </label>
                                            <select
                                                value={toughness}
                                                onChange={e => setToughness(e.target.value)}
                                                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-800 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                            >
                                                <option value="Competitive Exam Mix">Competitive Exam Mix (Recommended)</option>
                                                <option value="Easy">Foundational / Easy</option>
                                                <option value="Medium">Standard Conceptual</option>
                                                <option value="Hard">Advanced / Tricky</option>
                                            </select>
                                        </div>

                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                                                Duration (Minutes)
                                            </label>
                                            <input
                                                type="number"
                                                min={5}
                                                max={180}
                                                value={durationMinutes}
                                                onChange={e => setDurationMinutes(e.target.value)}
                                                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-800 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                            />
                                        </div>
                                    </div>

                                    {/* Course & Chapter Destination */}
                                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                                        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                                            <BookOpen className="w-4 h-4 text-blue-600" />
                                            Course & Curriculum Placement
                                        </h4>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-medium text-slate-600 mb-1">Attach to Course</label>
                                                <select
                                                    value={selectedCourseId}
                                                    onChange={e => {
                                                        setSelectedCourseId(e.target.value);
                                                        setSelectedChapterId('');
                                                    }}
                                                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white text-slate-800"
                                                >
                                                    <option value="">-- No Course (Standalone) --</option>
                                                    {courses.map(c => (
                                                        <option key={c.id} value={c.id}>{c.title}</option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-medium text-slate-600 mb-1">Attach to Chapter</label>
                                                <select
                                                    value={selectedChapterId}
                                                    onChange={e => setSelectedChapterId(e.target.value)}
                                                    disabled={!selectedCourseId}
                                                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white text-slate-800 disabled:opacity-50"
                                                >
                                                    <option value="">-- No Chapter (Course Exams Only) --</option>
                                                    {filteredChapters.map(ch => (
                                                        <option key={ch.id} value={ch.id}>
                                                            {ch.parent_id ? `↳ ${ch.name}` : ch.name}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>

                                        {selectedChapterId && (
                                            <div className="pt-2">
                                                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={createSubChapter}
                                                        onChange={e => setCreateSubChapter(e.target.checked)}
                                                        className="rounded text-blue-600 focus:ring-blue-500"
                                                    />
                                                    Create a new Sub-Chapter inside this chapter for this exam
                                                </label>
                                                {createSubChapter && (
                                                    <input
                                                        type="text"
                                                        placeholder="Sub-chapter title (e.g. Planimeter & Pantograph)"
                                                        value={subChapterName}
                                                        onChange={e => setSubChapterName(e.target.value)}
                                                        className="mt-2 w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-800"
                                                    />
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex items-center justify-between pt-4 border-t border-slate-200">
                                        <button
                                            type="button"
                                            onClick={() => setSingleStep(1)}
                                            className="px-4 py-2 text-slate-600 hover:text-slate-800 text-sm font-semibold"
                                        >
                                            Back
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleGenerateSingleQuestions}
                                            disabled={generating}
                                            className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-md shadow-blue-500/20 disabled:opacity-50 transition-all cursor-pointer"
                                        >
                                            {generating ? (
                                                <>
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                    Generating {questionsCount} MCQs with {selectedProvider.toUpperCase()}...
                                                </>
                                            ) : (
                                                <>
                                                    <Sparkles className="w-4 h-4" />
                                                    Generate {questionsCount} MCQs Now
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* SINGLE STEP 3: REVIEW & EDIT QUESTIONS */}
                            {singleStep === 3 && (
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between bg-slate-50 p-4 rounded-xl border border-slate-200">
                                        <div>
                                            <h3 className="text-base font-bold text-slate-900">{examTitle}</h3>
                                            <p className="text-xs text-slate-500">
                                                {generatedQuestions.length} Questions Generated • {toughness} • Standard: {examStandard}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setSingleStep(2)}
                                                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg bg-white"
                                            >
                                                Back to Config
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handlePublishSingleExam}
                                                disabled={saving || generatedQuestions.length === 0}
                                                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md shadow-emerald-500/20 disabled:opacity-50 transition-all cursor-pointer"
                                            >
                                                {saving ? (
                                                    <>
                                                        <Loader2 className="w-4 h-4 animate-spin" />
                                                        Publishing Exam...
                                                    </>
                                                ) : (
                                                    <>
                                                        <CheckCircle2 className="w-4 h-4" />
                                                        Publish Exam ({generatedQuestions.length} MCQs)
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    </div>

                                    {/* Question Cards List */}
                                    <div className="space-y-4">
                                        {generatedQuestions.map((q, idx) => (
                                            <div key={q.id || idx} className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm hover:border-slate-300 transition-all">
                                                <div className="flex items-start justify-between gap-4 mb-2">
                                                    <div className="flex items-center gap-2">
                                                        <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs flex items-center justify-center border border-blue-200">
                                                            Q{idx + 1}
                                                        </span>
                                                        <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                                            {q.difficulty_level || 'Medium'}
                                                        </span>
                                                    </div>

                                                    <div className="flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRegenerateQuestion(idx)}
                                                            disabled={regeneratingIndex === idx}
                                                            title="Regenerate this question with AI"
                                                            className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                                                        >
                                                            {regeneratingIndex === idx ? (
                                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                            ) : (
                                                                <RotateCcw className="w-3.5 h-3.5" />
                                                            )}
                                                            Regenerate
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteQuestion(idx)}
                                                            title="Delete this question"
                                                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                </div>

                                                {/* Question Text */}
                                                <div className="text-sm font-medium text-slate-900 mb-3 pl-1">
                                                    <MathText>{q.question_text}</MathText>
                                                </div>

                                                {/* Options Grid */}
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-3">
                                                    {(q.options || []).map(opt => (
                                                        <div
                                                            key={opt.label}
                                                            className={`p-2.5 rounded-lg border text-xs flex items-center gap-2 ${
                                                                opt.is_correct
                                                                    ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950 font-semibold'
                                                                    : 'bg-slate-50 border-slate-200 text-slate-700'
                                                            }`}
                                                        >
                                                            <span className={`w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center ${
                                                                opt.is_correct ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                                                            }`}>
                                                                {opt.label}
                                                            </span>
                                                            <span className="flex-1"><MathText>{opt.text}</MathText></span>
                                                            {opt.is_correct && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                                                        </div>
                                                    ))}
                                                </div>

                                                {/* Explanation Box */}
                                                {q.explanation && (
                                                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
                                                        <span className="font-bold text-slate-900">Explanation: </span>
                                                        <MathText>{q.explanation}</MathText>
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* SINGLE STEP 4: SUCCESS */}
                            {singleStep === 4 && (
                                <div className="max-w-md mx-auto text-center py-10 space-y-4">
                                    <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
                                        <CheckCircle2 className="w-8 h-8" />
                                    </div>
                                    <h3 className="text-xl font-bold text-slate-900">Exam Successfully Published!</h3>
                                    <p className="text-sm text-slate-600">
                                        <strong>{savedExamInfo?.title}</strong> with {savedExamInfo?.questionsCount} MCQs is now live and available.
                                    </p>
                                    <div className="pt-4 flex items-center justify-center gap-3">
                                        <a
                                            href={`/exams/${savedExamInfo?.examId}/questions`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold flex items-center gap-1.5 shadow"
                                        >
                                            Open in Exam Editor
                                            <ExternalLink className="w-3.5 h-3.5" />
                                        </a>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSingleStep(1);
                                                setSingleTopic('');
                                                setSingleReference('');
                                                setGeneratedQuestions([]);
                                            }}
                                            className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-sm font-semibold"
                                        >
                                            Generate Another Exam
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* ==================================================== */}
                    {/* TAB 2: AUTONOMOUS BULK GENERATOR (10 - 100+ TOPICS) */}
                    {/* ==================================================== */}
                    {activeTab === 'bulk' && (
                        <div className="space-y-6">
                            {/* Top input & batch configuration */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                                {/* Left 7 cols: Topic Input */}
                                <div className="lg:col-span-7 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <label className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                            <FileText className="w-4 h-4 text-blue-600" />
                                            Paste Topics / Syllabus (One per line)
                                        </label>
                                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                                            {bulkParsedTopics.length} Topics Detected
                                        </span>
                                    </div>
                                    <textarea
                                        rows={8}
                                        value={bulkTopicsText}
                                        onChange={e => setBulkTopicsText(e.target.value)}
                                        disabled={isRunning}
                                        placeholder={`1. Introduction to Surveying & Principles
2. Scales, Representative Fraction & Verniers
3. Chain Surveying - Instruments & Ranging
4. Chain Surveying - Errors and Corrections
5. Compass Surveying - Prismatic vs Surveyor's Compass
...
100. Electronic Distance Measurement (EDM)`}
                                        className="w-full px-4 py-3 border border-slate-300 rounded-xl text-slate-800 text-sm font-mono focus:ring-2 focus:ring-blue-500 focus:outline-none shadow-sm disabled:bg-slate-50"
                                    />
                                    <p className="text-xs text-slate-500">
                                        💡 Numbers, bullets, and dashes are cleaned automatically. Each line creates an independent, complete exam.
                                    </p>
                                </div>

                                {/* Right 5 cols: Global Configuration */}
                                <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
                                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                                        <Layers className="w-4 h-4 text-indigo-600" />
                                        Batch Execution Settings
                                    </h4>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 mb-1">Questions / Exam</label>
                                            <select
                                                value={bulkCount}
                                                onChange={e => setBulkCount(Number(e.target.value))}
                                                disabled={isRunning}
                                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-800"
                                            >
                                                <option value={10}>10 MCQs</option>
                                                <option value={15}>15 MCQs</option>
                                                <option value={20}>20 MCQs</option>
                                                <option value={30}>30 MCQs</option>
                                            </select>
                                        </div>

                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 mb-1">AI Engine</label>
                                            <select
                                                value={bulkProvider}
                                                onChange={e => setBulkProvider(e.target.value)}
                                                disabled={isRunning}
                                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-800"
                                            >
                                                <option value="nvidia">🟢 NVIDIA (Llama 3.3 70B - Recommended)</option>
                                                <option value="groq">⚡ Groq (Fastest)</option>
                                                <option value="deepseek">🧠 DeepSeek</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 mb-1">Target Course</label>
                                        <select
                                            value={bulkCourseId}
                                            onChange={e => {
                                                setBulkCourseId(e.target.value);
                                                setBulkChapterId('');
                                            }}
                                            disabled={isRunning}
                                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-800"
                                        >
                                            <option value="">-- No Course (Standalone) --</option>
                                            {courses.map(c => (
                                                <option key={c.id} value={c.id}>{c.title}</option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 mb-1">Curriculum Organization</label>
                                        <select
                                            value={bulkChapterStrategy}
                                            onChange={e => setBulkChapterStrategy(e.target.value)}
                                            disabled={isRunning || !bulkCourseId}
                                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-800 disabled:opacity-50"
                                        >
                                            <option value="subchapter">Auto-create a Sub-chapter for each topic</option>
                                            <option value="chapter">Place all exams under chosen Chapter</option>
                                            <option value="standalone">Standalone exams (no chapter contents)</option>
                                        </select>
                                    </div>

                                    {bulkChapterStrategy === 'chapter' && bulkCourseId && (
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 mb-1">Target Chapter</label>
                                            <select
                                                value={bulkChapterId}
                                                onChange={e => setBulkChapterId(e.target.value)}
                                                disabled={isRunning}
                                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white text-slate-800"
                                            >
                                                <option value="">-- Select Chapter --</option>
                                                {bulkFilteredChapters.map(ch => (
                                                    <option key={ch.id} value={ch.id}>
                                                        {ch.parent_id ? `↳ ${ch.name}` : ch.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    )}

                                    {/* Action Buttons */}
                                    <div className="pt-2">
                                        {!isRunning && bulkQueue.length === 0 && (
                                            <button
                                                type="button"
                                                onClick={startBulkQueue}
                                                disabled={bulkParsedTopics.length === 0}
                                                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-blue-500/20 disabled:opacity-50 transition-all cursor-pointer"
                                            >
                                                <Play className="w-4 h-4" />
                                                Start Autonomous Generation ({bulkParsedTopics.length} Topics)
                                            </button>
                                        )}

                                        {isRunning && (
                                            <button
                                                type="button"
                                                onClick={handlePauseBulk}
                                                className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                                            >
                                                <Pause className="w-4 h-4" />
                                                Pause Queue
                                            </button>
                                        )}

                                        {!isRunning && bulkQueue.length > 0 && bulkQueue.some(q => q.status === 'pending') && (
                                            <button
                                                type="button"
                                                onClick={handleResumeBulk}
                                                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                                            >
                                                <Play className="w-4 h-4" />
                                                Resume Generation
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Autonomous Execution Live Queue & Progress */}
                            {bulkQueue.length > 0 && (
                                <div className="space-y-4 pt-4 border-t border-slate-200">
                                    {/* Progress Header */}
                                    <div className="bg-slate-900 text-white p-4 rounded-xl flex flex-col md:flex-row items-center justify-between gap-4 shadow-md">
                                        <div>
                                            <h4 className="font-bold text-sm flex items-center gap-2">
                                                Autonomous Batch Progress
                                                {isRunning && <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-ping" />}
                                            </h4>
                                            <p className="text-xs text-slate-300">
                                                {completedCount} of {bulkQueue.length} exams completed ({progressPercent}%)
                                            </p>
                                        </div>

                                        <div className="w-full md:w-64 bg-slate-800 rounded-full h-3.5 overflow-hidden p-0.5 border border-slate-700">
                                            <div
                                                className="bg-gradient-to-r from-blue-500 to-emerald-400 h-full rounded-full transition-all duration-300"
                                                style={{ width: `${progressPercent}%` }}
                                            />
                                        </div>
                                    </div>

                                    {/* Live Item Queue Grid */}
                                    <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                                        {bulkQueue.map((item, idx) => (
                                            <div
                                                key={item.id}
                                                className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs transition-all ${
                                                    item.status === 'done'
                                                        ? 'bg-emerald-50/60 border-emerald-200 text-slate-800'
                                                        : item.status === 'running'
                                                        ? 'bg-blue-50/80 border-blue-300 text-blue-900 shadow-sm animate-pulse'
                                                        : item.status === 'failed'
                                                        ? 'bg-red-50/70 border-red-200 text-red-900'
                                                        : 'bg-white border-slate-200 text-slate-600'
                                                }`}
                                            >
                                                <div className="flex items-center gap-2.5 flex-1 min-w-0">
                                                    <span className="w-6 h-6 rounded-md bg-slate-100 font-bold flex items-center justify-center text-[10px] text-slate-700 shrink-0">
                                                        #{idx + 1}
                                                    </span>
                                                    <span className="font-semibold truncate">
                                                        {item.title || item.topic}
                                                    </span>
                                                </div>

                                                <div className="flex items-center gap-2 shrink-0">
                                                    {item.status === 'done' && (
                                                        <span className="flex items-center gap-1.5 font-bold text-emerald-700">
                                                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                                            Exam #{item.examId}
                                                            <a
                                                                href={`/exams/${item.examId}/questions`}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="ml-1 text-blue-600 hover:text-blue-800 underline"
                                                            >
                                                                View
                                                            </a>
                                                        </span>
                                                    )}

                                                    {item.status === 'running' && (
                                                        <span className="flex items-center gap-1.5 font-bold text-blue-700">
                                                            <Loader2 className="w-4 h-4 animate-spin" />
                                                            Generating MCQs...
                                                        </span>
                                                    )}

                                                    {item.status === 'failed' && (
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-red-600 font-medium truncate max-w-[150px]">
                                                                {item.error || 'Failed'}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRetryFailedBulkItem(idx)}
                                                                className="px-2 py-1 bg-red-100 hover:bg-red-200 text-red-800 rounded font-bold text-[11px]"
                                                            >
                                                                Retry
                                                            </button>
                                                        </div>
                                                    )}

                                                    {item.status === 'pending' && (
                                                        <span className="text-slate-400 font-medium">Queued</span>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
