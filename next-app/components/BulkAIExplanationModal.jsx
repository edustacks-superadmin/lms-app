'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
    Sparkles, X, Check, AlertCircle, CheckCircle2,
    Loader2, ArrowRight, Zap, BookOpen, CheckSquare, Square,
    RefreshCw, PauseCircle, PlayCircle, ShieldCheck, AlertTriangle, LayoutList, FileText, Scale
} from 'lucide-react';

export default function BulkAIExplanationModal({
    isOpen,
    onClose,
    folderId,
    folderName = '',
    examId,
    examName = '',
    selectedQuestionIds = [],
    initialMode = 'explanations_only',
    onComplete
}) {
    const isExam = Boolean(examId);
    const entityLabel = isExam ? 'exam' : 'folder';
    const entityTitle = isExam ? (examName || '') : (folderName || '');
    const apiBase = isExam ? `/api/exams/${examId}/bulk-ai-explanations` : `/api/folders/${folderId}/bulk-ai-explanations`;

    // Mode state: 'explanations_only' | 'full_rectify' | 'format_questions' | 'image_to_text'
    const [mode, setMode] = useState(initialMode);
    const [provider, setProvider] = useState(initialMode === 'image_to_text' ? 'gemini' : 'nvidia');

    // Scope state: 'selected' | 'only_missing' | 'all'
    const [scope, setScope] = useState(selectedQuestionIds && selectedQuestionIds.length > 0 ? 'selected' : 'only_missing');

    // Stats from API
    const [stats, setStats] = useState({
        totalQuestions: 0,
        withoutExplanationCount: 0,
        withExplanationCount: 0,
        withImagesCount: 0,
        folderName: folderName || '',
        examName: examName || ''
    });
    const [isLoadingStats, setIsLoadingStats] = useState(false);

    // Processing State
    const [isProcessing, setIsProcessing] = useState(false);
    const [progress, setProgress] = useState(0);
    const [processedCount, setProcessedCount] = useState(0);
    const [totalToProcess, setTotalToProcess] = useState(0);
    const [currentStatus, setCurrentStatus] = useState('');
    const [error, setError] = useState(null);
    const [rectifiedCount, setRectifiedCount] = useState(0);
    const [skippedCount, setSkippedCount] = useState(0);

    // Results state
    const [isCompleted, setIsCompleted] = useState(false);
    const [recentExplanations, setRecentExplanations] = useState([]);

    const abortRef = useRef(false);

    useEffect(() => {
        if (isOpen) {
            abortRef.current = false;
            setIsProcessing(false);
            setIsCompleted(false);
            setProgress(0);
            setProcessedCount(0);
            setRectifiedCount(0);
            setRecentExplanations([]);
            setError(null);
            setCurrentStatus('');
            setMode(initialMode || 'explanations_only');
            setProvider(initialMode === 'image_to_text' ? 'gemini' : 'nvidia');
            if (selectedQuestionIds && selectedQuestionIds.length > 0) {
                setScope('selected');
            } else {
                setScope('only_missing');
            }
            fetchStats();
        }
    }, [isOpen, folderId, examId, initialMode]);

    const fetchStats = async () => {
        setIsLoadingStats(true);
        try {
            const res = await fetch(apiBase);
            if (res.ok) {
                const data = await res.json();
                if (data.success) {
                    setStats(data);
                }
            }
        } catch (e) {
            console.warn('Failed to load bulk explanation stats:', e);
        } finally {
            setIsLoadingStats(false);
        }
    };

    const handleStartProcessing = async () => {
        setIsProcessing(true);
        setError(null);
        setProgress(0);
        setProcessedCount(0);
        setRectifiedCount(0);
        setSkippedCount(0);
        setRecentExplanations([]);
        abortRef.current = false;

        try {
            // 1. Get Target Questions
            setCurrentStatus('Finding target questions...');
            const targetRes = await fetch(apiBase, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'get_targets',
                    onlyMissing: mode !== 'format_questions' && mode !== 'balance_options' && scope === 'only_missing',
                    selectedIds: scope === 'selected' ? selectedQuestionIds : [],
                    mode
                })
            });

            if (!targetRes.ok) {
                const errData = await targetRes.json().catch(() => ({}));
                throw new Error(errData.error || 'Failed to retrieve target questions');
            }

            const targetData = await targetRes.json();
            const targetIds = targetData.questionIds || [];

            if (targetIds.length === 0) {
                setError(
                    mode === 'image_to_text' && scope === 'only_missing'
                        ? `No questions with images found in this ${entityLabel}!`
                        : scope === 'only_missing'
                            ? `All questions in this ${entityLabel} already have explanations! Choose "All questions in ${entityLabel}" to regenerate.`
                            : 'No matching questions found to process.'
                );
                setIsProcessing(false);
                return;
            }

            setTotalToProcess(targetIds.length);
            const BATCH_SIZE = mode === 'image_to_text' ? 2 : mode === 'format_questions' ? 25 : 5;
            let totalRectified = 0;
            const logSamples = [];

            // 2. Loop through batches sequentially
            for (let i = 0; i < targetIds.length; i += BATCH_SIZE) {
                if (abortRef.current) {
                    setCurrentStatus('Processing stopped by user.');
                    break;
                }

                const batchIds = targetIds.slice(i, i + BATCH_SIZE);
                const currentBatchNum = Math.floor(i / BATCH_SIZE) + 1;
                const totalBatches = Math.ceil(targetIds.length / BATCH_SIZE);

                setCurrentStatus(`${mode === 'image_to_text' ? 'Converting images to text for questions' : mode === 'format_questions' ? 'Formatting questions' : mode === 'balance_options' ? 'Balancing option distractors for questions' : 'Generating explanations for questions'} ${i + 1}–${Math.min(i + BATCH_SIZE, targetIds.length)} of ${targetIds.length} (Batch ${currentBatchNum}/${totalBatches})...`);

                let batchRes = await fetch(apiBase, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'process_batch',
                        questionIds: batchIds,
                        mode,
                        provider
                    })
                });

                if (!batchRes.ok) {
                    console.warn(`Batch ${currentBatchNum} failed, retrying in 1.5s...`);
                    await new Promise(res => setTimeout(res, 1500));
                    batchRes = await fetch(apiBase, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            action: 'process_batch',
                            questionIds: batchIds,
                            mode,
                            provider
                        })
                    });
                }

                if (!batchRes.ok) {
                    const errJson = await batchRes.json().catch(() => ({}));
                    console.warn(`Batch ${currentBatchNum} skipped due to error:`, errJson.error);
                    setSkippedCount(prev => prev + batchIds.length);
                    setCurrentStatus(`Batch ${currentBatchNum} had an issue (${errJson.error || 'Server busy'}). Skipping to next batch...`);
                    const completed = Math.min(i + BATCH_SIZE, targetIds.length);
                    setProcessedCount(completed);
                    setProgress(Math.round((completed / targetIds.length) * 100));
                    continue;
                }

                const batchResult = await batchRes.json();
                if (batchResult.results) {
                    batchResult.results.forEach(r => {
                        if (r.rectified) totalRectified++;
                        if (logSamples.length < 5 && r.explanation_preview) {
                            logSamples.push({
                                id: r.question_id,
                                text: r.question_text,
                                preview: r.explanation_preview
                            });
                        }
                    });
                    setRecentExplanations([...logSamples]);
                }

                const completed = Math.min(i + BATCH_SIZE, targetIds.length);
                setProcessedCount(completed);
                setRectifiedCount(totalRectified);
                setProgress(Math.round((completed / targetIds.length) * 100));
            }

            if (!abortRef.current) {
                setIsCompleted(true);
                setCurrentStatus('All explanations generated and saved successfully!');
            }
        } catch (err) {
            console.error('Bulk AI explanation error:', err);
            setError(err.message || 'An error occurred during AI processing');
        } finally {
            setIsProcessing(false);
        }
    };

    const handleStop = () => {
        abortRef.current = true;
        setCurrentStatus('Stopping after current batch completes...');
    };

    if (!isOpen) return null;

    const canSelectSelectedScope = selectedQuestionIds && selectedQuestionIds.length > 0;
    const resolvedTitle = isExam ? (examName || stats.examName || stats.folderName) : (folderName || stats.folderName);

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-indigo-50/70 via-purple-50/50 to-white">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-gradient-to-br from-indigo-600 to-purple-600 text-white rounded-xl shadow-md shadow-indigo-500/20">
                            <Sparkles size={20} className="animate-pulse" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-lg font-bold text-slate-800">Bulk AI Explanation & Rectify</h2>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-100 text-indigo-700 uppercase tracking-wide">
                                    KaTeX Math
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                                {resolvedTitle ? `${isExam ? 'Exam' : 'Folder'}: ${resolvedTitle}` : 'Generate comprehensive step-by-step explanations'}
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        disabled={isProcessing}
                        className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body Content */}
                <div className="p-6 overflow-y-auto space-y-5 flex-1">
                    {/* Stats Ribbon */}
                    <div className="grid grid-cols-3 gap-3">
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center">
                            <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Total Questions</div>
                            <div className="text-lg font-bold text-slate-800 mt-0.5">
                                {isLoadingStats ? <Loader2 size={16} className="inline animate-spin text-slate-400" /> : stats.totalQuestions}
                            </div>
                        </div>
                        <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/80 text-center">
                            <div className="text-[11px] font-medium text-emerald-700 uppercase tracking-wider">Has Explanation</div>
                            <div className="text-lg font-bold text-emerald-800 mt-0.5">
                                {isLoadingStats ? <Loader2 size={16} className="inline animate-spin text-emerald-400" /> : stats.withExplanationCount}
                            </div>
                        </div>
                        <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/80 text-center">
                            <div className="text-[11px] font-medium text-amber-700 uppercase tracking-wider">Missing Explanation</div>
                            <div className="text-lg font-bold text-amber-800 mt-0.5">
                                {isLoadingStats ? <Loader2 size={16} className="inline animate-spin text-amber-400" /> : stats.withoutExplanationCount}
                            </div>
                        </div>
                    </div>

                    {!isProcessing && !isCompleted && (
                        <>
                            {/* Mode Selection */}
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                                    1. Select Processing Mode
                                </label>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <label
                                        onClick={() => setMode('explanations_only')}
                                        className={`relative p-3.5 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                                            mode === 'explanations_only'
                                                ? 'border-indigo-600 bg-indigo-50/40 shadow-sm'
                                                : 'border-slate-200 hover:border-slate-300 bg-white'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between">
                                            <div className="flex items-center gap-2">
                                                <div className={`p-1.5 rounded-lg ${mode === 'explanations_only' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                                                    <BookOpen size={16} />
                                                </div>
                                                <span className="font-semibold text-sm text-slate-800">Explanations Only</span>
                                            </div>
                                            <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                                                mode === 'explanations_only' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'
                                            }`}>
                                                {mode === 'explanations_only' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                                            </div>
                                        </div>
                                        <p className="text-xs text-slate-500 mt-2">
                                            Generates step-by-step academic explanation with formulas and calculations. Preserves existing correct answer option.
                                        </p>
                                        <span className="inline-block mt-2 text-[10px] font-semibold text-indigo-700 bg-indigo-100/70 px-2 py-0.5 rounded w-fit">
                                            Recommended & Safe
                                        </span>
                                    </label>

                                    <label
                                        onClick={() => {
                                            setMode('format_questions');
                                            if (scope === 'only_missing') {
                                                setScope(canSelectSelectedScope ? 'selected' : 'all');
                                            }
                                        }}
                                        className={`relative p-3.5 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                                            mode === 'format_questions'
                                                ? 'border-emerald-600 bg-emerald-50/40 shadow-sm'
                                                : 'border-slate-200 hover:border-slate-300 bg-white'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between">
                                            <div className="flex items-center gap-2">
                                                <div className={`p-1.5 rounded-lg ${mode === 'format_questions' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                                                    <LayoutList size={16} />
                                                </div>
                                                <span className="font-semibold text-sm text-slate-800">Format Questions</span>
                                            </div>
                                            <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                                                mode === 'format_questions' ? 'border-emerald-600 bg-emerald-600' : 'border-slate-300'
                                            }`}>
                                                {mode === 'format_questions' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                                            </div>
                                        </div>
                                        <p className="text-xs text-slate-500 mt-2">
                                            Formats Match the Following tables, Assertion [A] / Reason [R], and Statements cleanly. Keeps answers & explanations intact.
                                        </p>
                                        <span className="inline-block mt-2 text-[10px] font-semibold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded w-fit">
                                            Match · A/R · Statements
                                        </span>
                                    </label>

                                    <label
                                        onClick={() => setMode('full_rectify')}
                                        className={`relative p-3.5 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                                            mode === 'full_rectify'
                                                ? 'border-purple-600 bg-purple-50/40 shadow-sm'
                                                : 'border-slate-200 hover:border-slate-300 bg-white'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between">
                                            <div className="flex items-center gap-2">
                                                <div className={`p-1.5 rounded-lg ${mode === 'full_rectify' ? 'bg-purple-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                                                    <Zap size={16} />
                                                </div>
                                                <span className="font-semibold text-sm text-slate-800">Full Rectify</span>
                                            </div>
                                            <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                                                mode === 'full_rectify' ? 'border-purple-600 bg-purple-600' : 'border-slate-300'
                                            }`}>
                                                {mode === 'full_rectify' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                                            </div>
                                        </div>
                                        <p className="text-xs text-slate-500 mt-2">
                                            Formats question layout, verifies the correct option key, fixes discrepancies, and regenerates the explanation.
                                        </p>
                                        <span className="inline-block mt-2 text-[10px] font-semibold text-purple-700 bg-purple-100/70 px-2 py-0.5 rounded w-fit">
                                            Answer + Layout Audit
                                        </span>
                                    </label>

                                    <label
                                        onClick={() => {
                                            setMode('image_to_text');
                                            setProvider('gemini');
                                        }}
                                        className={`relative p-3.5 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                                            mode === 'image_to_text'
                                                ? 'border-amber-600 bg-amber-50/40 shadow-sm'
                                                : 'border-slate-200 hover:border-slate-300 bg-white'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between">
                                            <div className="flex items-center gap-2">
                                                <div className={`p-1.5 rounded-lg ${mode === 'image_to_text' ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                                                    <FileText size={16} />
                                                </div>
                                                <span className="font-semibold text-sm text-slate-800">Image → Text (OCR)</span>
                                            </div>
                                            <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                                                mode === 'image_to_text' ? 'border-amber-600 bg-amber-600' : 'border-slate-300'
                                            }`}>
                                                {mode === 'image_to_text' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                                            </div>
                                        </div>
                                        <p className="text-xs text-slate-500 mt-2">
                                            Transcribes image MCQs &amp; options into clean bilingual text. Keeps charts/diagrams as images &amp; preserves answer keys.
                                        </p>
                                        <span className="inline-block mt-2 text-[10px] font-semibold text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded w-fit">
                                            Vision OCR · Preserves Diagrams
                                        </span>
                                    </label>

                                    <label
                                        onClick={() => {
                                            setMode('balance_options');
                                            setProvider('groq');
                                            if (scope === 'only_missing') {
                                                setScope(canSelectSelectedScope ? 'selected' : 'all');
                                            }
                                        }}
                                        className={`relative p-3.5 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                                            mode === 'balance_options'
                                                ? 'border-indigo-600 bg-indigo-50/40 shadow-sm'
                                                : 'border-slate-200 hover:border-slate-300 bg-white'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between">
                                            <div className="flex items-center gap-2">
                                                <div className={`p-1.5 rounded-lg ${mode === 'balance_options' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                                                    <Scale size={16} />
                                                </div>
                                                <span className="font-semibold text-sm text-slate-800">AI Distractor Balancer</span>
                                            </div>
                                            <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                                                mode === 'balance_options' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'
                                            }`}>
                                                {mode === 'balance_options' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                                            </div>
                                        </div>
                                        <p className="text-xs text-slate-500 mt-2">
                                            Rewrites &amp; expands incorrect options to match correct answer length, eliminating giveaways &amp; guessable tells. Keeps correct key intact.
                                        </p>
                                        <span className="inline-block mt-2 text-[10px] font-semibold text-indigo-700 bg-indigo-100/70 px-2 py-0.5 rounded w-fit">
                                            Anti-Guess Rigor · Preserves Answer
                                        </span>
                                    </label>
                                </div>
                            </div>

                            {/* Scope Selection */}
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                                    2. Questions Scope
                                </label>
                                <div className="space-y-2 bg-slate-50/80 p-3 rounded-xl border border-slate-200">
                                    {canSelectSelectedScope && (
                                        <label className="flex items-center gap-2.5 cursor-pointer text-xs font-medium text-slate-700 hover:text-slate-900">
                                            <input
                                                type="radio"
                                                name="scope"
                                                value="selected"
                                                checked={scope === 'selected'}
                                                onChange={() => setScope('selected')}
                                                className="w-4 h-4 text-indigo-600 border-slate-300 focus:ring-indigo-500"
                                            />
                                            <span>
                                                Selected questions only (<strong className="text-indigo-600">{selectedQuestionIds.length}</strong> questions selected)
                                            </span>
                                        </label>
                                    )}

                                    {mode !== 'format_questions' && (
                                        <label className="flex items-center gap-2.5 cursor-pointer text-xs font-medium text-slate-700 hover:text-slate-900">
                                            <input
                                                type="radio"
                                                name="scope"
                                                value="only_missing"
                                                checked={scope === 'only_missing'}
                                                onChange={() => setScope('only_missing')}
                                                className="w-4 h-4 text-indigo-600 border-slate-300 focus:ring-indigo-500"
                                            />
                                            <span>
                                                {mode === 'image_to_text'
                                                    ? `Only questions containing images (${stats.withImagesCount || 0} questions)`
                                                    : `Only questions missing explanations (${stats.withoutExplanationCount} questions)`}
                                            </span>
                                        </label>
                                    )}

                                    <label className="flex items-center gap-2.5 cursor-pointer text-xs font-medium text-slate-700 hover:text-slate-900">
                                        <input
                                            type="radio"
                                            name="scope"
                                            value="all"
                                            checked={scope === 'all'}
                                            onChange={() => setScope('all')}
                                            className="w-4 h-4 text-indigo-600 border-slate-300 focus:ring-indigo-500"
                                        />
                                        <span>
                                            {mode === 'format_questions'
                                                ? `All questions in this ${entityLabel} (${stats.totalQuestions} questions - formats Match, A/R & Statements; preserves explanations)`
                                                : `All questions in this ${entityLabel} (${stats.totalQuestions} questions - will overwrite existing explanations)`}
                                        </span>
                                    </label>
                                </div>
                            </div>


                            {/* AI Engine Selection */}
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                                        3. AI Engine / Model
                                    </label>
                                    <span className="text-[11px] text-slate-500">Auto-failover enabled</span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <label
                                        onClick={() => setProvider('nvidia')}
                                        className={`p-2.5 rounded-xl border-2 transition-all cursor-pointer flex items-center justify-between ${
                                            provider === 'nvidia'
                                                ? 'border-indigo-600 bg-indigo-50/50 shadow-xs'
                                                : 'border-slate-200 hover:border-slate-300 bg-white'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm">🟢</span>
                                            <div>
                                                <div className="text-xs font-bold text-slate-800">NVIDIA Nemotron 70B</div>
                                                <div className="text-[10px] text-slate-500">High accuracy cloud model</div>
                                            </div>
                                        </div>
                                        <div className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${
                                            provider === 'nvidia' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'
                                        }`}>
                                            {provider === 'nvidia' && <div className="w-1 h-1 rounded-full bg-white" />}
                                        </div>
                                    </label>

                                    <label
                                        onClick={() => setProvider('ollama')}
                                        className={`p-2.5 rounded-xl border-2 transition-all cursor-pointer flex items-center justify-between ${
                                            provider === 'ollama'
                                                ? 'border-indigo-600 bg-indigo-50/50 shadow-xs'
                                                : 'border-slate-200 hover:border-slate-300 bg-white'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm">💻</span>
                                            <div>
                                                <div className="text-xs font-bold text-slate-800">Local Ollama (Qwen 2.5 7B)</div>
                                                <div className="text-[10px] text-emerald-600 font-semibold">100% Free / Local CPU</div>
                                            </div>
                                        </div>
                                        <div className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${
                                            provider === 'ollama' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'
                                        }`}>
                                            {provider === 'ollama' && <div className="w-1 h-1 rounded-full bg-white" />}
                                        </div>
                                    </label>

                                    <label
                                        onClick={() => setProvider('groq')}
                                        className={`p-2.5 rounded-xl border-2 transition-all cursor-pointer flex items-center justify-between ${
                                            provider === 'groq'
                                                ? 'border-indigo-600 bg-indigo-50/50 shadow-xs'
                                                : 'border-slate-200 hover:border-slate-300 bg-white'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm">⚡</span>
                                            <div>
                                                <div className="text-xs font-bold text-slate-800">Groq (Llama 3.1 8B)</div>
                                                <div className="text-[10px] text-slate-500">Ultra-fast ~2-3s</div>
                                            </div>
                                        </div>
                                        <div className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${
                                            provider === 'groq' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'
                                        }`}>
                                            {provider === 'groq' && <div className="w-1 h-1 rounded-full bg-white" />}
                                        </div>
                                    </label>

                                    <label
                                        onClick={() => setProvider('deepseek')}
                                        className={`p-2.5 rounded-xl border-2 transition-all cursor-pointer flex items-center justify-between ${
                                            provider === 'deepseek'
                                                ? 'border-indigo-600 bg-indigo-50/50 shadow-xs'
                                                : 'border-slate-200 hover:border-slate-300 bg-white'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm">🧠</span>
                                            <div>
                                                <div className="text-xs font-bold text-slate-800">DeepSeek Chat</div>
                                                <div className="text-[10px] text-slate-500">Deep reasoning engine</div>
                                            </div>
                                        </div>
                                        <div className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${
                                            provider === 'deepseek' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'
                                        }`}>
                                            {provider === 'deepseek' && <div className="w-1 h-1 rounded-full bg-white" />}
                                        </div>
                                    </label>

                                    <label
                                        onClick={() => setProvider('gemini')}
                                        className={`p-2.5 rounded-xl border-2 transition-all cursor-pointer flex items-center justify-between sm:col-span-2 ${
                                            provider === 'gemini'
                                                ? 'border-amber-600 bg-amber-50/50 shadow-xs'
                                                : 'border-slate-200 hover:border-slate-300 bg-white'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm">👁️</span>
                                            <div>
                                                <div className="text-xs font-bold text-slate-800">Gemini Vision (Multimodal OCR)</div>
                                                <div className="text-[10px] text-slate-500">Reads question &amp; option images directly (required for Image → Text)</div>
                                            </div>
                                        </div>
                                        <div className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${
                                            provider === 'gemini' ? 'border-amber-600 bg-amber-600' : 'border-slate-300'
                                        }`}>
                                            {provider === 'gemini' && <div className="w-1 h-1 rounded-full bg-white" />}
                                        </div>
                                    </label>
                                </div>
                            </div>

                            {/* Quality notice */}
                            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-blue-50/60 border border-blue-200/80 text-blue-900 text-xs">
                                <ShieldCheck size={16} className="text-blue-600 shrink-0 mt-0.5" />
                                <div>
                                    <span className="font-semibold">Academic KaTeX Formatting:</span> Explanations will automatically include mathematical notation (e.g. <code className="bg-blue-100 px-1 py-0.5 rounded text-[11px]">$$V = \frac{"{"}\sqrt{"{"}2{"}"}{"}"}{"{"}12{"}"} a^3$$</code>), given parameters, step-by-step logic, and final conclusions without raw option letter dependencies.
                                </div>
                            </div>
                        </>
                    )}

                    {/* Progress View */}
                    {isProcessing && (
                        <div className="space-y-4 py-4 animate-in fade-in">
                            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                                <span>{mode === 'format_questions' ? 'Formatting Question Layouts...' : 'Generating AI Explanations...'}</span>
                                <span className="text-indigo-600 font-bold">{progress}%</span>
                            </div>

                            <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200 shadow-inner">
                                <div
                                    className="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-600 transition-all duration-300 rounded-full relative"
                                    style={{ width: `${progress}%` }}
                                >
                                    <div className="absolute inset-0 bg-white/20 animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/30 to-transparent"></div>
                                </div>
                            </div>

                            <div className="flex items-center justify-between text-xs text-slate-500">
                                <span>
                                    Processed <strong className="text-slate-800">{processedCount}</strong> of <strong className="text-slate-800">{totalToProcess}</strong> questions
                                </span>
                                {(mode === 'full_rectify' || mode === 'format_questions') && rectifiedCount > 0 && (
                                    <span className="text-purple-600 font-medium">
                                        {mode === 'format_questions' ? `Formatted: ${rectifiedCount}` : `Rectified answers: ${rectifiedCount}`}
                                    </span>
                                )}
                            </div>

                            {currentStatus && (
                                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
                                    <Loader2 size={14} className="animate-spin text-indigo-600 shrink-0" />
                                    <span className="truncate">{currentStatus}</span>
                                </div>
                            )}

                            {recentExplanations.length > 0 && (
                                <div className="space-y-1.5 mt-2">
                                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Live Sample</div>
                                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
                                        <div className="font-medium text-slate-800 truncate">
                                            #{recentExplanations[recentExplanations.length - 1].id}: {recentExplanations[recentExplanations.length - 1].text}
                                        </div>
                                        <div className="text-slate-500 line-clamp-2 italic">
                                            {recentExplanations[recentExplanations.length - 1].preview}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Completion View */}
                    {isCompleted && (
                        <div className="space-y-4 py-4 text-center animate-in zoom-in-95 duration-200">
                            <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-sm">
                                <CheckCircle2 size={32} />
                            </div>
                            <div>
                                <h3 className="text-base font-bold text-slate-800">Processing Completed Successfully!</h3>
                                <p className="text-xs text-slate-500 mt-1">
                                    {mode === 'format_questions'
                                        ? `Checked ${processedCount} question${processedCount !== 1 ? 's' : ''} and reformatted ${rectifiedCount} Match / Assertion-Reason / Statement question(s).`
                                        : <>Added detailed KaTeX explanations to {processedCount} question{processedCount !== 1 ? 's' : ''}.{rectifiedCount > 0 && ` Verified and rectified ${rectifiedCount} correct answer option(s).`}</>
                                    }
                                </p>
                            </div>

                            <div className="p-4 bg-emerald-50/70 rounded-xl border border-emerald-200 text-left text-xs text-emerald-900 space-y-1">
                                <div className="font-semibold">Summary:</div>
                                <div>• Total Questions Processed: <strong>{processedCount}</strong></div>
                                {mode === 'format_questions' ? (
                                    <div>• Questions Reformatted (Match / A-R / Statements): <strong>{rectifiedCount}</strong></div>
                                ) : (
                                    <div>• Explanations Added / Updated: <strong>{processedCount - skippedCount}</strong></div>
                                )}
                                {mode === 'full_rectify' && <div>• Answers Corrected / Rectified: <strong>{rectifiedCount}</strong></div>}
                                {skippedCount > 0 && <div>• Skipped questions (due to provider issues): <strong className="text-amber-700">{skippedCount}</strong></div>}
                                <div>• {mode === 'format_questions' ? 'Match Tables, Assertion-Reason & Statement Layout: Applied' : 'KaTeX Math & Step Formatting: Applied'}</div>
                            </div>
                        </div>
                    )}

                    {/* Error Banner */}
                    {error && (
                        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2">
                            <AlertCircle size={15} className="shrink-0 mt-0.5" />
                            <div className="flex-1">{error}</div>
                        </div>
                    )}
                </div>

                {/* Footer Controls */}
                <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between">
                    {!isCompleted ? (
                        <>
                            <button
                                onClick={onClose}
                                disabled={isProcessing}
                                className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-600 hover:text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50 cursor-pointer"
                            >
                                Cancel
                            </button>

                            {isProcessing ? (
                                <button
                                    onClick={handleStop}
                                    className="flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-red-600 hover:text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors cursor-pointer"
                                >
                                    <PauseCircle size={15} />
                                    <span>Stop Early</span>
                                </button>
                            ) : (
                                <button
                                    onClick={handleStartProcessing}
                                    disabled={isLoadingStats || (mode !== 'format_questions' && scope === 'only_missing' && stats.withoutExplanationCount === 0)}
                                    className="flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 rounded-xl shadow-md shadow-indigo-500/25 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                >
                                    <Sparkles size={16} />
                                    <span>
                                        {mode === 'full_rectify'
                                            ? 'Start Full Rectify'
                                            : mode === 'format_questions'
                                                ? 'Format Questions'
                                                : 'Generate Explanations'}
                                    </span>
                                </button>
                            )}
                        </>
                    ) : (
                        <div className="flex items-center justify-end w-full">
                            <button
                                onClick={() => {
                                    if (onComplete) onComplete();
                                    onClose();
                                }}
                                className="flex items-center gap-2 px-6 py-2.5 text-xs sm:text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
                            >
                                <Check size={16} />
                                <span>Done & View Questions</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
