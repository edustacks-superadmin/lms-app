'use client';

import React, { useState, useEffect } from 'react';
import {
    Sparkles,
    Calendar,
    Clock,
    Send,
    Plus,
    Trash2,
    CheckCircle,
    RefreshCw,
    BookOpen,
    HelpCircle,
    Smartphone,
    AlertCircle,
    Check,
    X,
    Eye
} from 'lucide-react';

export default function DailyAutomationTab() {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modalOpen, setModalOpen] = useState(false);
    const [previewItem, setPreviewItem] = useState(null);
    const [triggering, setTriggering] = useState(null); // 'morning' | 'evening' | itemId
    const [generatingNews, setGeneratingNews] = useState(false);

    // Form state
    const [formType, setFormType] = useState('current_affairs'); // 'current_affairs' | 'daily_mcq'
    const [formDate, setFormDate] = useState(() => {
        const d = new Date();
        return d.toISOString().split('T')[0];
    });
    const [formTitle, setFormTitle] = useState('');
    const [formSummary, setFormSummary] = useState('');
    // For Current Affairs
    const [formPoints, setFormPoints] = useState('');
    // For MCQ
    const [formQuestion, setFormQuestion] = useState('');
    const [formOptionA, setFormOptionA] = useState('');
    const [formOptionB, setFormOptionB] = useState('');
    const [formOptionC, setFormOptionC] = useState('');
    const [formOptionD, setFormOptionD] = useState('');
    const [formCorrect, setFormCorrect] = useState('A');
    const [formExplanation, setFormExplanation] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        fetchScheduledItems();
    }, []);

    const fetchScheduledItems = async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/admin/daily-content?limit=30');
            const data = await res.json();
            if (data.success) {
                setItems(data.items || []);
            }
        } catch (err) {
            console.error('Error fetching scheduled daily content:', err);
        }
        setLoading(false);
    };

    const handleAutoGenerateNews = async (targetDate = null) => {
        setGeneratingNews(true);
        try {
            const dateToSend = targetDate || formDate || new Date().toISOString().split('T')[0];
            const res = await fetch('/api/admin/daily-content/generate-news', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ publish_date: dateToSend, institute_id: 10 })
            });
            const data = await res.json();
            if (data.success) {
                alert(`Generated Current Affairs for ${dateToSend}!\nTitle: ${data.item?.title}`);
                fetchScheduledItems();
                if (modalOpen && formType === 'current_affairs') {
                    setFormTitle(data.item?.title || '');
                    setFormSummary(data.item?.summary || '');
                    setFormPoints(data.item?.content_data?.points?.join('\n\n') || '');
                }
            } else {
                alert('Generation failed: ' + (data.error || 'Unknown error'));
            }
        } catch (err) {
            alert('Error generating news: ' + err.message);
        }
        setGeneratingNews(false);
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (!formTitle.trim()) {
            alert('Please provide a title');
            return;
        }

        setSaving(true);
        try {
            let contentData = {};
            if (formType === 'current_affairs') {
                const points = formPoints
                    .split('\n')
                    .map(p => p.trim())
                    .filter(Boolean);
                contentData = {
                    points,
                    notes: formPoints
                };
            } else {
                const options = [
                    { label: 'A', text: formOptionA, is_correct: formCorrect === 'A' },
                    { label: 'B', text: formOptionB, is_correct: formCorrect === 'B' },
                    { label: 'C', text: formOptionC, is_correct: formCorrect === 'C' },
                    { label: 'D', text: formOptionD, is_correct: formCorrect === 'D' },
                ].filter(o => o.text.trim().length > 0);

                contentData = {
                    question_text: formQuestion,
                    options,
                    answer: formCorrect,
                    explanation: formExplanation
                };
            }

            const payload = {
                publish_date: formDate,
                type: formType,
                title: formTitle,
                summary: formSummary,
                content_data: contentData
            };

            const res = await fetch('/api/admin/daily-content', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const result = await res.json();
            if (result.success) {
                alert('Scheduled content saved successfully!');
                setModalOpen(false);
                resetForm();
                fetchScheduledItems();
            } else {
                alert('Failed to save: ' + (result.error || 'Unknown error'));
            }
        } catch (err) {
            alert('Error saving content: ' + err.message);
        }
        setSaving(false);
    };

    const resetForm = () => {
        setFormTitle('');
        setFormSummary('');
        setFormPoints('');
        setFormQuestion('');
        setFormOptionA('');
        setFormOptionB('');
        setFormOptionC('');
        setFormOptionD('');
        setFormCorrect('A');
        setFormExplanation('');
    };

    const handleDelete = async (id) => {
        if (!confirm('Are you sure you want to delete this scheduled item?')) return;
        try {
            const res = await fetch(`/api/admin/daily-content?id=${id}`, { method: 'DELETE' });
            const result = await res.json();
            if (result.success) {
                fetchScheduledItems();
            } else {
                alert('Failed to delete: ' + result.error);
            }
        } catch (err) {
            alert('Error deleting: ' + err.message);
        }
    };

    const triggerManualPush = async (type, force = false, dryRun = false) => {
        const actionLabel = dryRun ? 'Dry Run Simulation' : force ? 'Force Broadcast' : 'Dispatch';
        if (!dryRun && !confirm(`Are you sure you want to trigger ${actionLabel} for ${type === 'current_affairs' ? 'Morning Current Affairs' : 'Evening Daily MCQ'}?`)) {
            return;
        }

        setTriggering(type);
        try {
            const url = `/api/cron/daily-notifications?type=${type}${force ? '&force=true' : ''}${dryRun ? '&dryRun=true' : ''}`;
            const res = await fetch(url);
            const data = await res.json();
            if (data.success) {
                alert(dryRun
                    ? `[Dry Run Passed] Would notify ${data.recipientsCount} devices!\nTitle: "${data.content?.title}"`
                    : `Notification sent successfully to ${data.successCount} devices! (Failed: ${data.failedCount || 0})`
                );
                fetchScheduledItems();
            } else {
                alert(`Dispatch failed: ${data.error || data.message}`);
            }
        } catch (err) {
            alert('Error triggering dispatch: ' + err.message);
        }
        setTriggering(null);
    };

    return (
        <div className="space-y-6">
            {/* Top Overview Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Morning Card */}
                <div className="bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200/80 rounded-xl p-5 shadow-sm">
                    <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-700">
                                <BookOpen className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="font-semibold text-slate-800 flex items-center gap-2">
                                    Morning Current Affairs
                                    <span className="text-xs bg-amber-200 text-amber-900 font-semibold px-2 py-0.5 rounded-full">
                                        8:00 AM IST
                                    </span>
                                </h3>
                                <p className="text-xs text-slate-600 mt-0.5">
                                    Broadcast daily news notes & key points to students
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="mt-4 pt-4 border-t border-amber-200/60 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-slate-500 flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                            Auto-fetches daily news with Gemini AI if not queued
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                onClick={() => handleAutoGenerateNews()}
                                disabled={generatingNews}
                                className="text-xs font-semibold px-2.5 py-1.5 bg-white border border-amber-300 text-amber-900 rounded-lg hover:bg-amber-100 transition flex items-center gap-1.5"
                                title="Fetch Google News RSS & synthesize 4-5 exam points using Gemini AI"
                            >
                                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                                {generatingNews ? 'Generating...' : 'AI Auto-Fetch'}
                            </button>
                            <button
                                onClick={() => triggerManualPush('current_affairs', false, true)}
                                disabled={triggering === 'current_affairs'}
                                className="text-xs font-medium px-2.5 py-1.5 bg-white border border-amber-300 text-amber-800 rounded-lg hover:bg-amber-100 transition"
                            >
                                Test Dry Run
                            </button>
                            <button
                                onClick={() => triggerManualPush('current_affairs', true, false)}
                                disabled={triggering === 'current_affairs'}
                                className="text-xs font-semibold px-3 py-1.5 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition flex items-center gap-1.5 shadow-sm"
                            >
                                <Send className="w-3 h-3" />
                                {triggering === 'current_affairs' ? 'Sending...' : 'Broadcast Now'}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Evening Card */}
                <div className="bg-gradient-to-br from-indigo-50 to-blue-50 border border-indigo-200/80 rounded-xl p-5 shadow-sm">
                    <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-700">
                                <HelpCircle className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="font-semibold text-slate-800 flex items-center gap-2">
                                    Evening Daily MCQ
                                    <span className="text-xs bg-indigo-200 text-indigo-900 font-semibold px-2 py-0.5 rounded-full">
                                        6:00 PM IST
                                    </span>
                                </h3>
                                <p className="text-xs text-slate-600 mt-0.5">
                                    Question of the Day (Auto-fallback to Question Bank)
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="mt-4 pt-4 border-t border-indigo-200/60 flex items-center justify-between">
                        <span className="text-xs text-slate-500 flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                            Auto-fills if not queued
                        </span>
                        <div className="flex gap-2">
                            <button
                                onClick={() => triggerManualPush('daily_mcq', false, true)}
                                disabled={triggering === 'daily_mcq'}
                                className="text-xs font-medium px-2.5 py-1.5 bg-white border border-indigo-300 text-indigo-800 rounded-lg hover:bg-indigo-100 transition"
                            >
                                Test Dry Run
                            </button>
                            <button
                                onClick={() => triggerManualPush('daily_mcq', true, false)}
                                disabled={triggering === 'daily_mcq'}
                                className="text-xs font-semibold px-3 py-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition flex items-center gap-1.5 shadow-sm"
                            >
                                <Send className="w-3 h-3" />
                                {triggering === 'daily_mcq' ? 'Sending...' : 'Broadcast Now'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Main Scheduled Items Table Header */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="p-4 border-b border-slate-100 flex flex-wrap gap-3 justify-between items-center bg-slate-50/50">
                    <div>
                        <h2 className="font-bold text-slate-800 text-base">📅 Scheduled Daily Queue</h2>
                        <p className="text-xs text-slate-500">
                            Queue custom Current Affairs notes and MCQs in advance for any date
                        </p>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={fetchScheduledItems}
                            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition"
                            title="Refresh"
                        >
                            <RefreshCw className="w-4 h-4" />
                        </button>
                        <button
                            onClick={() => {
                                resetForm();
                                setModalOpen(true);
                            }}
                            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-lg transition shadow-sm"
                        >
                            <Plus className="w-4 h-4" />
                            Schedule Content
                        </button>
                    </div>
                </div>

                {loading ? (
                    <div className="p-12 text-center text-slate-400">Loading daily scheduled items...</div>
                ) : items.length === 0 ? (
                    <div className="p-12 text-center">
                        <Calendar className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                        <p className="text-slate-600 font-medium">No scheduled items found</p>
                        <p className="text-slate-400 text-xs mt-1">
                            Click &ldquo;Schedule Content&rdquo; above to queue Current Affairs or MCQs.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] font-semibold border-b border-slate-100">
                                <tr>
                                    <th className="px-4 py-3">Date</th>
                                    <th className="px-4 py-3">Type</th>
                                    <th className="px-4 py-3">Title & Summary</th>
                                    <th className="px-4 py-3 text-center">Push Status</th>
                                    <th className="px-4 py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {items.map(item => (
                                    <tr key={item.id} className="hover:bg-slate-50/70 transition">
                                        <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">
                                            {item.publish_date}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            {item.type === 'current_affairs' ? (
                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                                    📰 Current Affairs
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200">
                                                    🎯 Daily MCQ
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 max-w-md">
                                            <div className="font-semibold text-slate-800 truncate">{item.title}</div>
                                            {item.summary && (
                                                <div className="text-xs text-slate-500 truncate mt-0.5">{item.summary}</div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-center whitespace-nowrap">
                                            {item.push_sent ? (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-50 text-green-700 text-xs rounded-full font-medium border border-green-200">
                                                    <CheckCircle className="w-3.5 h-3.5 text-green-600" />
                                                    Sent to {item.push_sent_count} devices
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 text-slate-600 text-xs rounded-full font-medium">
                                                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                                                    Scheduled
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-right whitespace-nowrap">
                                            <div className="flex items-center justify-end gap-1.5">
                                                <button
                                                    onClick={() => setPreviewItem(item)}
                                                    className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded transition"
                                                    title="Preview Content"
                                                >
                                                    <Eye className="w-4 h-4" />
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(item.id)}
                                                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition"
                                                    title="Delete"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Modal: Schedule Content */}
            {modalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full p-6 my-8 border border-slate-200 max-h-[90vh] overflow-y-auto">
                        <div className="flex justify-between items-center pb-4 border-b border-slate-100">
                            <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2">
                                <Sparkles className="w-5 h-5 text-blue-600" />
                                Schedule Daily Content
                            </h3>
                            <button
                                onClick={() => setModalOpen(false)}
                                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSave} className="mt-4 space-y-4">
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                                        Publish Date
                                    </label>
                                    <input
                                        type="date"
                                        value={formDate}
                                        onChange={(e) => setFormDate(e.target.value)}
                                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                                        Content Type
                                    </label>
                                    <select
                                        value={formType}
                                        onChange={(e) => setFormType(e.target.value)}
                                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 font-medium"
                                    >
                                        <option value="current_affairs">📰 Current Affairs (Morning)</option>
                                        <option value="daily_mcq">🎯 Daily MCQ (Evening)</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                    Notification Title
                                </label>
                                <input
                                    type="text"
                                    value={formTitle}
                                    onChange={(e) => setFormTitle(e.target.value)}
                                    placeholder={formType === 'current_affairs' ? "e.g., 📰 Daily Current Affairs: 3 Nov" : "e.g., 🎯 Question of the Day: History"}
                                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                                    required
                                />
                            </div>

                            {formType === 'current_affairs' && (
                                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <Sparkles className="w-4 h-4 text-amber-600" />
                                        <span className="text-xs text-amber-900 font-medium">Auto-fetch real news via Google RSS & Gemini</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleAutoGenerateNews(formDate)}
                                        disabled={generatingNews}
                                        className="px-2.5 py-1 text-xs font-semibold bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition shadow-sm"
                                    >
                                        {generatingNews ? 'Generating...' : 'Fill with AI'}
                                    </button>
                                </div>
                            )}

                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                    Teaser / Summary (Appears in Push Notification Body)
                                </label>
                                <input
                                    type="text"
                                    value={formSummary}
                                    onChange={(e) => setFormSummary(e.target.value)}
                                    placeholder="Short headline or teaser (approx 10-15 words)"
                                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                                />
                            </div>

                            {formType === 'current_affairs' ? (
                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                                        Key Points / Notes (1 point per line)
                                    </label>
                                    <textarea
                                        rows={6}
                                        value={formPoints}
                                        onChange={(e) => setFormPoints(e.target.value)}
                                        placeholder="• India's GDP growth projected at 7.2% for 2026&#10;• PM inaugurates new high-speed rail corridor&#10;• ISRO announces launch window for solar mission"
                                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                            ) : (
                                <div className="space-y-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                                            Question Text
                                        </label>
                                        <textarea
                                            rows={2}
                                            value={formQuestion}
                                            onChange={(e) => setFormQuestion(e.target.value)}
                                            placeholder="What was the theme of World Environment Day?"
                                            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                                        />
                                    </div>

                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                                                Option A
                                            </label>
                                            <input
                                                type="text"
                                                value={formOptionA}
                                                onChange={(e) => setFormOptionA(e.target.value)}
                                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-sm"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                                                Option B
                                            </label>
                                            <input
                                                type="text"
                                                value={formOptionB}
                                                onChange={(e) => setFormOptionB(e.target.value)}
                                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-sm"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                                                Option C
                                            </label>
                                            <input
                                                type="text"
                                                value={formOptionC}
                                                onChange={(e) => setFormOptionC(e.target.value)}
                                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-sm"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                                                Option D
                                            </label>
                                            <input
                                                type="text"
                                                value={formOptionD}
                                                onChange={(e) => setFormOptionD(e.target.value)}
                                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-sm"
                                            />
                                        </div>
                                    </div>

                                    <div className="flex gap-4 items-center">
                                        <div className="flex-1">
                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                Correct Answer
                                            </label>
                                            <select
                                                value={formCorrect}
                                                onChange={(e) => setFormCorrect(e.target.value)}
                                                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-sm font-semibold"
                                            >
                                                <option value="A">Option A</option>
                                                <option value="B">Option B</option>
                                                <option value="C">Option C</option>
                                                <option value="D">Option D</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                                            Explanation / Solution
                                        </label>
                                        <textarea
                                            rows={2}
                                            value={formExplanation}
                                            onChange={(e) => setFormExplanation(e.target.value)}
                                            placeholder="Detailed explanation of the correct answer..."
                                            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                                        />
                                    </div>
                                </div>
                            )}

                            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setModalOpen(false)}
                                    className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg text-sm font-medium transition"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                                >
                                    {saving ? 'Saving...' : 'Save & Schedule'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal: Content Preview */}
            {previewItem && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200">
                        <div className="flex justify-between items-start pb-3 border-b border-slate-100">
                            <div>
                                <span className="text-xs uppercase font-semibold text-blue-600 tracking-wider">
                                    {previewItem.publish_date} &bull; {previewItem.type === 'current_affairs' ? 'Current Affairs' : 'Daily MCQ'}
                                </span>
                                <h3 className="font-bold text-base text-slate-800 mt-1">{previewItem.title}</h3>
                            </div>
                            <button
                                onClick={() => setPreviewItem(null)}
                                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="mt-4 space-y-3 max-h-[60vh] overflow-y-auto">
                            {previewItem.summary && (
                                <p className="text-xs text-slate-500 italic bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                                    Notification Summary: &ldquo;{previewItem.summary}&rdquo;
                                </p>
                            )}

                            {previewItem.type === 'current_affairs' ? (
                                <div className="space-y-2">
                                    <h4 className="text-xs font-semibold text-slate-700 uppercase">Key Points:</h4>
                                    {previewItem.content_data?.points && Array.isArray(previewItem.content_data.points) ? (
                                        <ul className="space-y-1.5">
                                            {previewItem.content_data.points.map((pt, idx) => (
                                                <li key={idx} className="text-xs text-slate-700 flex items-start gap-2 bg-amber-50/50 p-2 rounded border border-amber-100">
                                                    <span className="text-amber-600 font-bold">&bull;</span>
                                                    <span>{pt}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <p className="text-xs text-slate-600 whitespace-pre-line">
                                            {previewItem.content_data?.notes || 'No points recorded.'}
                                        </p>
                                    )}
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    <div
                                        className="text-xs font-medium text-slate-800 bg-indigo-50/40 p-3 rounded-lg border border-indigo-100"
                                        dangerouslySetInnerHTML={{ __html: previewItem.content_data?.question_text || '' }}
                                    />
                                    {previewItem.content_data?.options && (
                                        <div className="space-y-1.5">
                                            {previewItem.content_data.options.map((opt, i) => (
                                                <div
                                                    key={i}
                                                    className={`px-3 py-2 text-xs rounded-lg border flex items-center justify-between ${
                                                        opt.is_correct
                                                            ? 'bg-green-50 border-green-300 text-green-900 font-semibold'
                                                            : 'bg-white border-slate-200 text-slate-700'
                                                    }`}
                                                >
                                                    <span>
                                                        <strong>{opt.label}.</strong> {opt.text || opt.raw_text}
                                                    </span>
                                                    {opt.is_correct && (
                                                        <span className="text-[10px] bg-green-200 text-green-800 px-1.5 py-0.5 rounded">
                                                            Correct
                                                        </span>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                    {previewItem.content_data?.explanation && (
                                        <div className="p-3 bg-slate-50 rounded-lg text-xs text-slate-600 border border-slate-200">
                                            <strong>Explanation:</strong>
                                            <div
                                                className="mt-1"
                                                dangerouslySetInnerHTML={{ __html: previewItem.content_data.explanation }}
                                            />
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="mt-5 pt-3 border-t border-slate-100 flex justify-end">
                            <button
                                onClick={() => setPreviewItem(null)}
                                className="px-4 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-lg text-xs font-medium transition"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
