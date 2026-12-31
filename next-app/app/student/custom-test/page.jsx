'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { CheckCircle2, Clock, Lock, Play, RotateCcw, ShieldCheck, XCircle, Loader2 } from 'lucide-react';

export default function DesktopCustomTestPage() {
    const { user } = useAuth();
    const memberId = user?.id || 0;

    const [meta, setMeta] = useState(null);
    const [loadingMeta, setLoadingMeta] = useState(true);
    const [selectedSubjects, setSelectedSubjects] = useState([]);
    const [filter, setFilter] = useState('unattempted');
    const [count, setCount] = useState(10);
    const [mode, setMode] = useState('exam');
    const [error, setError] = useState('');
    const [generating, setGenerating] = useState(false);

    // Active test state
    const [sessionToken, setSessionToken] = useState('');
    const [questions, setQuestions] = useState([]);
    const [answers, setAnswers] = useState({});
    const [secondsLeft, setSecondsLeft] = useState(0);
    const [submitting, setSubmitting] = useState(false);
    const [result, setResult] = useState(null);

    const loadMeta = async () => {
        setLoadingMeta(true);
        try {
            const res = await fetch(`/api/student/custom-test?memberId=${memberId}`);
            const d = await res.json();
            if (d.success) {
                setMeta(d);
                if (selectedSubjects.length === 0 && Array.isArray(d.subjects) && d.subjects.length > 0) {
                    setSelectedSubjects([d.subjects[0].id]);
                }
            }
        } catch {
            // ignore
        } finally {
            setLoadingMeta(false);
        }
    };

    useEffect(() => {
        loadMeta();
    }, [memberId]);

    useEffect(() => {
        if (questions.length === 0 || result || mode !== 'exam') return;
        const timer = setInterval(() => {
            setSecondsLeft((s) => {
                if (s <= 1) {
                    clearInterval(timer);
                    handleSubmitTest();
                    return 0;
                }
                return s - 1;
            });
        }, 1000);
        return () => clearInterval(timer);
    }, [questions.length, result, mode]);

    const toggleSubject = (subj) => {
        if (subj.locked) return;
        setSelectedSubjects((prev) =>
            prev.includes(subj.id)
                ? prev.length > 1 ? prev.filter((id) => id !== subj.id) : prev
                : [...prev, subj.id]
        );
    };

    const handleStart = async () => {
        setError('');
        setGenerating(true);
        try {
            const res = await fetch('/api/student/custom-test', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'generate',
                    memberId,
                    subjectIds: selectedSubjects,
                    filter,
                    count,
                    mode,
                }),
            });
            const d = await res.json();
            if (!res.ok || !d.success) {
                setError(d.error || 'Could not generate test');
                return;
            }
            setSessionToken(d.sessionToken);
            setQuestions(d.questions || []);
            setAnswers({});
            setResult(null);
            setSecondsLeft((d.durationMinutes || 12) * 60);
        } catch {
            setError('Network error. Please try again.');
        } finally {
            setGenerating(false);
        }
    };

    const handleSubmitTest = async () => {
        if (submitting || !sessionToken) return;
        setSubmitting(true);
        try {
            const res = await fetch('/api/student/custom-test', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'grade', sessionToken, answers }),
            });
            const d = await res.json();
            if (d.success) {
                setResult(d);
                loadMeta();
            } else {
                setError(d.error || 'Grading failed');
            }
        } catch {
            setError('Failed to submit test');
        } finally {
            setSubmitting(false);
        }
    };

    const resetBuilder = () => {
        setQuestions([]);
        setResult(null);
        setAnswers({});
        setSessionToken('');
        setError('');
    };

    if (loadingMeta) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            </div>
        );
    }

    // Result Scorecard View
    if (result) {
        const s = result.summary;
        return (
            <div className="max-w-4xl mx-auto p-6 space-y-6">
                <div className="bg-slate-900 text-white rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <p className="text-xs font-bold uppercase text-amber-400">Custom Test Scorecard</p>
                        <h1 className="text-3xl font-black mt-1">{s.score} / {s.maxScore}</h1>
                        <p className="text-sm text-slate-300 mt-1">
                            Correct: {s.correct} · Wrong: {s.wrong} · Skipped: {s.skipped}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={resetBuilder}
                        className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-bold flex items-center gap-2"
                    >
                        <RotateCcw className="w-4 h-4" />
                        Create Another Test
                    </button>
                </div>

                <div className="space-y-4">
                    {result.review.map((r, idx) => (
                        <div key={r.id} className="bg-white rounded-2xl border border-slate-200 p-5">
                            <div className="flex items-start justify-between gap-3">
                                <p className="font-bold text-slate-900">Q{idx + 1}. {r.questionText}</p>
                                {r.isCorrect ? (
                                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                                ) : (
                                    <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                                )}
                            </div>
                            <p className="text-sm font-semibold text-emerald-700 mt-2">
                                Correct Answer: {r.correctLabel}) {r.correctText}
                            </p>
                            {r.explanation && (
                                <p className="text-xs text-slate-600 mt-2 bg-slate-50 p-3 rounded-xl">
                                    {r.explanation}
                                </p>
                            )}
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    // Active Test Runner View
    if (questions.length > 0) {
        const mins = Math.floor(secondsLeft / 60);
        const secs = String(secondsLeft % 60).padStart(2, '0');
        return (
            <div className="max-w-4xl mx-auto p-6 space-y-5">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between sticky top-2 z-10 shadow-sm">
                    <div className="font-bold text-slate-900">
                        Custom Test ({Object.keys(answers).length}/{questions.length} answered)
                    </div>
                    <div className="flex items-center gap-3">
                        {mode === 'exam' && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-50 text-amber-800 font-mono text-sm font-bold">
                                <Clock className="w-4 h-4" /> {mins}:{secs}
                            </span>
                        )}
                        <button
                            type="button"
                            onClick={handleSubmitTest}
                            disabled={submitting}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
                        >
                            {submitting ? 'Grading...' : 'Submit Test'}
                        </button>
                    </div>
                </div>

                {questions.map((q, idx) => (
                    <div key={q.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                        <p className="font-bold text-slate-900">Q{idx + 1}. {q.questionText}</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {q.options.map((opt) => {
                                const picked = answers[String(q.id)] === opt.id;
                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => setAnswers((prev) => ({ ...prev, [String(q.id)]: opt.id }))}
                                        className={`p-3 rounded-xl border text-left text-sm font-medium transition ${
                                            picked
                                                ? 'bg-blue-50 border-blue-600 text-blue-950 font-bold'
                                                : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                                        }`}
                                    >
                                        <span className="font-black mr-2">{opt.label})</span>
                                        {opt.text}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </div>
        );
    }

    // Builder Setup View
    const isPaid = Boolean(meta?.isPaid);
    const remaining = Math.max(0, (meta?.dailyLimit || 2) - (meta?.usedToday || 0));

    return (
        <div className="max-w-5xl mx-auto p-6 space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-black text-slate-900">Custom Test Builder</h1>
                        <p className="text-sm text-slate-500">Create your own personalized mock test from the PYQ bank</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className={`px-3 py-1 rounded-full text-xs font-extrabold ${isPaid ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                            {isPaid ? 'PRO UNLOCKED' : 'FREE PREVIEW'} · {remaining}/{meta?.dailyLimit} Left Today
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                            <ShieldCheck className="w-4 h-4" /> Anti-Abuse Protected
                        </span>
                    </div>
                </div>

                {error && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm font-semibold text-rose-700">
                        {error}
                    </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 space-y-2">
                        <h2 className="text-xs font-bold uppercase text-slate-500">1. Pick Subjects</h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {(meta?.subjects || []).map((s) => {
                                const active = selectedSubjects.includes(s.id);
                                return (
                                    <button
                                        key={s.id}
                                        type="button"
                                        disabled={s.locked}
                                        onClick={() => toggleSubject(s)}
                                        className={`p-3 rounded-xl border text-left flex items-center justify-between transition ${
                                            s.locked
                                                ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                                                : active
                                                    ? 'bg-blue-50 border-blue-600 text-blue-950 font-bold'
                                                    : 'bg-white border-slate-200 hover:border-blue-400'
                                        }`}
                                    >
                                        <span className="text-sm">{s.name}</span>
                                        {s.locked ? <Lock className="w-4 h-4 text-slate-400" /> : <span className="text-xs font-black">{active ? '✓' : '+'}</span>}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="lg:col-span-5 space-y-4">
                        <div>
                            <h2 className="text-xs font-bold uppercase text-slate-500 mb-2">2. Question Filter</h2>
                            <div className="grid grid-cols-2 gap-2">
                                {[
                                    { id: 'unattempted', label: 'Fresh PYQs', lock: false },
                                    { id: 'wrong', label: 'Wrong Only', lock: !isPaid },
                                    { id: 'bookmarked', label: 'Bookmarked', lock: false },
                                    { id: 'all', label: 'All PYQs', lock: false },
                                ].map((f) => (
                                    <button
                                        key={f.id}
                                        type="button"
                                        disabled={f.lock}
                                        onClick={() => setFilter(f.id)}
                                        className={`py-2 px-3 rounded-xl border text-xs font-bold transition ${
                                            f.lock
                                                ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                                                : filter === f.id
                                                    ? 'bg-blue-600 text-white border-blue-600'
                                                    : 'bg-white border-slate-200'
                                        }`}
                                    >
                                        {f.lock ? '🔒 ' : ''}{f.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div>
                            <h2 className="text-xs font-bold uppercase text-slate-500 mb-2">3. Question Count</h2>
                            <div className="flex gap-2">
                                {[10, 25, 50].map((c) => {
                                    const locked = c > (meta?.maxQuestions || 10);
                                    return (
                                        <button
                                            key={c}
                                            type="button"
                                            disabled={locked}
                                            onClick={() => setCount(c)}
                                            className={`flex-1 py-2 rounded-xl border text-xs font-extrabold ${
                                                locked
                                                    ? 'bg-slate-50 border-slate-200 opacity-55 cursor-not-allowed'
                                                    : count === c
                                                        ? 'bg-blue-600 text-white border-blue-600'
                                                        : 'bg-white border-slate-200'
                                            }`}
                                        >
                                            {locked ? '🔒 ' : ''}{c} Qs
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div>
                            <h2 className="text-xs font-bold uppercase text-slate-500 mb-2">4. Test Mode</h2>
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setMode('exam')}
                                    className={`py-2 rounded-xl border text-xs font-bold ${mode === 'exam' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-slate-200'}`}
                                >
                                    ⏱️ Timed Exam (-0.33)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMode('practice')}
                                    className={`py-2 rounded-xl border text-xs font-bold ${mode === 'practice' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-slate-200'}`}
                                >
                                    💡 Tutor Mode
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                    <p className="text-xs text-slate-500">
                        Excluded from official rankings · Graded server-side
                    </p>
                    <button
                        type="button"
                        onClick={handleStart}
                        disabled={generating || !memberId}
                        className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-extrabold flex items-center gap-2 disabled:opacity-60"
                    >
                        {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                        {generating ? 'Generating...' : `Start ${count}-Question Custom Test`}
                    </button>
                </div>
            </div>
        </div>
    );
}
