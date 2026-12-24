'use client';

import React, { useEffect, useState } from 'react';
import { Sparkles, X, RefreshCw, AlertTriangle, TrendingUp, CheckCircle2, Target, Lightbulb, Loader2 } from 'lucide-react';

export default function ExamAiAnalysisModal({ isOpen, onClose, attemptId, examId, examTitle }) {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [analysis, setAnalysis] = useState(null);
    const [isCached, setIsCached] = useState(false);

    const runAnalysis = async (forceRefresh = false) => {
        if (!attemptId && !examId) return;
        setLoading(true);
        setError('');
        try {
            const res = await fetch('/api/student/exam/analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ attemptId, examId, forceRefresh }),
            });
            const data = await res.json();
            if (!res.ok || !data?.success) {
                throw new Error(data?.error || 'Could not generate AI analysis');
            }
            setAnalysis(data.analysis);
            setIsCached(Boolean(data.cached));
        } catch (err) {
            setError(err?.message || 'Something went wrong while analyzing your exam.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (isOpen) {
            runAnalysis(false);
        }
    }, [isOpen, attemptId, examId]);

    if (!isOpen) return null;

    const severityBadge = (sev) => {
        if (sev === 'high') return 'bg-red-100 text-red-700 border-red-200';
        if (sev === 'medium') return 'bg-amber-100 text-amber-800 border-amber-200';
        return 'bg-sky-100 text-sky-700 border-sky-200';
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 no-print">
            <div className="bg-white w-full max-w-3xl max-h-[90vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
                {/* Header */}
                <div className="px-6 py-4 bg-gradient-to-r from-indigo-600 via-blue-600 to-sky-600 text-white flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2 rounded-xl bg-white/15 shrink-0">
                            <Sparkles size={20} />
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-lg font-bold m-0 truncate">AI Exam Diagnostic</h2>
                            <p className="text-xs text-blue-100 m-0 truncate">{examTitle || 'Exam Analysis'}</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        {analysis && !loading && (
                            <button
                                onClick={() => runAnalysis(true)}
                                title="Re-analyze attempt"
                                className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1.5 border-none cursor-pointer transition-colors"
                            >
                                <RefreshCw size={13} />
                                {isCached ? 'Refresh' : 'Re-run'}
                            </button>
                        )}
                        <button
                            onClick={onClose}
                            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white border-none cursor-pointer transition-colors"
                        >
                            <X size={18} />
                        </button>
                    </div>
                </div>

                {/* Body */}
                <div className="p-6 overflow-y-auto space-y-5 flex-1 bg-slate-50/70">
                    {loading && (
                        <div className="py-16 flex flex-col items-center justify-center text-center gap-3">
                            <Loader2 size={36} className="animate-spin text-indigo-600" />
                            <div className="text-base font-bold text-slate-800">Analyzing your answers &amp; mistake patterns...</div>
                            <div className="text-xs text-slate-500 max-w-md">
                                Checking topic accuracy, negative-marking impact, and recurring conceptual traps.
                            </div>
                        </div>
                    )}

                    {!loading && error && (
                        <div className="p-5 bg-red-50 border border-red-200 rounded-xl text-red-800 flex flex-col gap-3">
                            <div className="flex items-center gap-2 font-bold text-sm">
                                <AlertTriangle size={18} />
                                <span>Analysis Failed</span>
                            </div>
                            <p className="text-sm m-0">{error}</p>
                            <button
                                onClick={() => runAnalysis(true)}
                                className="self-start px-4 py-2 bg-red-600 text-white rounded-lg text-xs font-semibold border-none cursor-pointer hover:bg-red-700"
                            >
                                Try Again
                            </button>
                        </div>
                    )}

                    {!loading && !error && analysis && (
                        <>
                            {/* Persona & Headline */}
                            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
                                <div className="flex items-center justify-between flex-wrap gap-2">
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                        <Target size={13} />
                                        {analysis.personaLabel}
                                    </span>
                                    {analysis.stats && (
                                        <span className="text-xs font-semibold text-slate-500">
                                            {analysis.stats.correct}✓ &nbsp;•&nbsp; {analysis.stats.wrong}✕ &nbsp;•&nbsp; {analysis.stats.skipped} Skipped &nbsp;•&nbsp; {analysis.stats.accuracy}% Accuracy
                                        </span>
                                    )}
                                </div>
                                <h3 className="text-lg font-extrabold text-slate-900 m-0 leading-snug">
                                    {analysis.headline}
                                </h3>
                                <p className="text-sm text-slate-600 m-0 leading-relaxed">
                                    {analysis.summary}
                                </p>
                            </div>

                            {/* Score Boost Potential */}
                            {analysis.scoreBoost && (
                                <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-2xl p-4 flex items-center justify-between gap-4 flex-wrap">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2.5 rounded-xl bg-emerald-600 text-white shrink-0">
                                            <TrendingUp size={20} />
                                        </div>
                                        <div>
                                            <div className="text-xs font-bold uppercase tracking-wide text-emerald-700">Score Recovery Potential</div>
                                            <div className="text-sm font-semibold text-slate-800 mt-0.5">{analysis.scoreBoost.message}</div>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-xs text-slate-500 line-through mr-2">{analysis.scoreBoost.currentScore}</span>
                                        <span className="text-2xl font-black text-emerald-700">{analysis.scoreBoost.potentialScore}</span>
                                        <span className="text-xs text-slate-500 ml-1">/ {analysis.stats?.totalMarks}</span>
                                    </div>
                                </div>
                            )}

                            {/* Top Pain Points */}
                            {Array.isArray(analysis.painPoints) && analysis.painPoints.length > 0 && (
                                <div className="space-y-3">
                                    <h4 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider m-0">
                                        Top Pain Points &amp; Recurring Traps
                                    </h4>
                                    <div className="space-y-2.5">
                                        {analysis.painPoints.map((p, idx) => (
                                            <div key={idx} className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs space-y-2">
                                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                                    <div className="font-bold text-slate-900 text-sm">{p.title}</div>
                                                    <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border uppercase ${severityBadge(p.severity)}`}>
                                                        {p.severity || 'medium'} • {p.wrongCount} Qs
                                                    </span>
                                                </div>
                                                <p className="text-xs text-slate-600 m-0">{p.whyItHappened}</p>
                                                <div className="text-xs font-semibold text-indigo-700 bg-indigo-50/70 rounded-lg px-3 py-2">
                                                    Fix: {p.fixAction}
                                                </div>
                                                {Array.isArray(p.questionNumbers) && p.questionNumbers.length > 0 && (
                                                    <div className="flex items-center gap-1.5 flex-wrap pt-1">
                                                        <span className="text-[11px] text-slate-400 font-semibold">Questions:</span>
                                                        {p.questionNumbers.map((qNum) => (
                                                            <span key={qNum} className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                                                                Q#{qNum}
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* 3-Step Action Plan */}
                            {Array.isArray(analysis.actionPlan) && analysis.actionPlan.length > 0 && (
                                <div className="space-y-2.5">
                                    <h4 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider m-0">
                                        Your Recovery Plan
                                    </h4>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                        {analysis.actionPlan.map((stepObj, i) => (
                                            <div key={i} className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs space-y-1.5">
                                                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-blue-600">
                                                    <CheckCircle2 size={14} />
                                                    Step {stepObj.step || i + 1}
                                                </div>
                                                <div className="text-sm font-bold text-slate-900">{stepObj.title}</div>
                                                <div className="text-xs text-slate-600 leading-relaxed">{stepObj.detail}</div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Study Tip */}
                            {analysis.studyTip && (
                                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
                                    <Lightbulb size={18} className="text-amber-600 shrink-0 mt-0.5" />
                                    <div className="text-xs text-amber-900 leading-relaxed">
                                        <span className="font-bold">Exam-Hall Tip: </span>
                                        {analysis.studyTip}
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
