'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
    Bot,
    Plus,
    RefreshCw,
    CheckCircle2,
    AlertTriangle,
    Trash2,
    Edit3,
    Send,
    Users,
    Phone,
    MessageSquare,
    Sparkles,
} from 'lucide-react';

const PRESETS = [
    {
        label: 'Geology',
        slug: 'geology',
        name: 'Geology AI Mentor',
        state: 'Tamil Nadu / All India',
        exam_category: 'TNPSC / GSI / GATE Geology',
        subject_stream: 'Geology',
        language_mode: 'Tanglish / English',
        ai_model: 'gemini-2.5-flash',
        store_keywords: 'geology',
        coupon_code: 'GEO50',
        quiz_topics: [
            'Physical Geology & Geomorphology',
            'Mineralogy & Crystallography',
            'Igneous, Sedimentary & Metamorphic Petrology',
            'Structural Geology & Tectonics',
            'Stratigraphy & Paleontology of India',
            'Hydrogeology & Engineering Geology',
        ].join('\n'),
        system_prompt: 'Focus on TNPSC Geology, GATE GG, and UPSC Combined Geo-Scientist exams. Give crisp mineral/rock examples and standard geological principles.',
    },
    {
        label: 'TRB Physics',
        slug: 'trb-physics',
        name: 'TRB Physics AI Mentor',
        state: 'Tamil Nadu',
        exam_category: 'TN TRB PG / Polytechnic Physics',
        subject_stream: 'Physics',
        language_mode: 'Tanglish / Tamil / English',
        ai_model: 'gemini-2.5-flash',
        store_keywords: 'physics, trb',
        coupon_code: 'TRB50',
        quiz_topics: [
            'Classical Mechanics (Lagrangian & Hamiltonian)',
            'Electromagnetic Theory (Maxwell Equations)',
            'Quantum Mechanics (Operators & Perturbation)',
            'Thermodynamics & Statistical Physics',
            'Solid State Physics & Electronics',
            'Nuclear & Atomic Physics',
        ].join('\n'),
        system_prompt: 'Focus on TN TRB PG Physics and Polytechnic TRB Physics syllabus. Emphasize key formulas, dimensional checks, and standard numericals.',
    },
    {
        label: 'GATE Maths',
        slug: 'gate-maths',
        name: 'GATE Mathematics AI Mentor',
        state: 'All India',
        exam_category: 'GATE Mathematics (MA) & Engg Maths',
        subject_stream: 'Mathematics',
        language_mode: 'English',
        ai_model: 'gemini-2.5-flash',
        store_keywords: 'math, gate',
        coupon_code: 'GATE50',
        quiz_topics: [
            'Linear Algebra (Eigenvalues, Rank, Vector Spaces)',
            'Calculus & Real Analysis (Convergence, Maxima/Minima)',
            'Complex Analysis (Cauchy Integral, Residues)',
            'Ordinary & Partial Differential Equations',
            'Probability, Statistics & Numerical Methods',
        ].join('\n'),
        system_prompt: 'Focus on GATE Mathematics (MA) and Engineering Mathematics. Keep proofs and calculations concise using plain Unicode math.',
    },
    {
        label: 'General Studies',
        slug: 'general-studies',
        name: 'General Studies AI Mentor',
        state: 'Tamil Nadu / All India',
        exam_category: 'TNPSC GS / Group 1, 2, 4 & SSC GS',
        subject_stream: 'General Studies',
        language_mode: 'Tanglish / Tamil / English',
        ai_model: 'gemini-2.5-flash',
        store_keywords: 'general studies, gs, tnpsc',
        coupon_code: 'GS50',
        quiz_topics: [
            'Indian Polity & Constitution (Articles, Amendments)',
            'Indian Economy & Five-Year Plans',
            'Indian National Movement & History',
            'Geography of India & Tamil Nadu',
            'TNPSC Unit 8 & Unit 9 (Tamil Nadu History & Administration)',
            'General Science & Quantitative Aptitude',
        ].join('\n'),
        system_prompt: 'Focus on TNPSC Group 1/2/4/AE General Studies, Polity, Unit 8 & 9, and Aptitude. Give exact Constitutional Article numbers and years.',
    },
    {
        label: 'Telugu PSC (AP/TS)',
        slug: 'appsc-telugu',
        name: 'APPSC & TSPSC AI Mentor',
        state: 'Andhra Pradesh / Telangana',
        exam_category: 'APPSC / TSPSC Group 1, 2 & AEE',
        subject_stream: 'State PSC & Engineering',
        language_mode: 'Telugu / Tenglish / English',
        ai_model: 'gemini-2.5-flash',
        store_keywords: 'appsc, tspsc, aee',
        coupon_code: 'TELUGU50',
        quiz_topics: [
            'Andhra Pradesh & Telangana History & Culture',
            'Indian Polity, Economy & Bifurcation Act',
            'Geography & Current Affairs',
            'AEE Civil / Mechanical / EEE Core Concepts',
        ].join('\n'),
        system_prompt: 'Match the student language: reply in respectful Telugu script, Tenglish, or English. Tailor questions to APPSC and TSPSC exams.',
    },
    {
        label: 'Malayalam PSC (Kerala)',
        slug: 'kerala-psc',
        name: 'Kerala PSC AI Mentor',
        state: 'Kerala',
        exam_category: 'Kerala PSC (Degree / 10th / AE / Overseer)',
        subject_stream: 'Kerala PSC',
        language_mode: 'Malayalam / Manglish / English',
        ai_model: 'gemini-2.5-flash',
        store_keywords: 'kerala, psc, civil',
        coupon_code: 'KERALA50',
        quiz_topics: [
            'Kerala Renaissance & History',
            'Indian Constitution & Kerala Governance',
            'General Science & Mental Ability',
            'Kerala PSC Civil / Overseer Technical',
        ].join('\n'),
        system_prompt: 'Match the student language: reply in respectful Malayalam script, Manglish, or English. Tailor MCQs to Kerala PSC patterns.',
    },
];

const EMPTY_FORM = {
    id: null,
    slug: '',
    name: '',
    bot_username: '',
    bot_token: '',
    is_active: true,
    state: 'Tamil Nadu',
    exam_category: '',
    subject_stream: '',
    language_mode: 'Tanglish / English',
    ai_model: 'gemini-2.5-flash',
    coupon_code: '',
    store_keywords: '',
    free_pyq_url: 'https://maheshiesacademy.edustacks.co.in/questions-bank',
    channel_username: '',
    quiz_topics: '',
    system_prompt: '',
    registerWebhook: true,
};

export default function TelegramBotsPage() {
    const [bots, setBots] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [statusMsg, setStatusMsg] = useState(null);

    const loadBots = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/settings/telegram-bots');
            const data = await res.json();
            if (res.ok && data?.success) {
                setBots(data.bots || []);
            }
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadBots();
    }, [loadBots]);

    const applyPreset = (p) => {
        setForm({
            ...EMPTY_FORM,
            slug: p.slug,
            name: p.name,
            state: p.state,
            exam_category: p.exam_category,
            subject_stream: p.subject_stream,
            language_mode: p.language_mode,
            ai_model: p.ai_model,
            store_keywords: p.store_keywords,
            coupon_code: p.coupon_code,
            quiz_topics: p.quiz_topics,
            system_prompt: p.system_prompt,
        });
        setShowForm(true);
        setStatusMsg(null);
    };

    const startEdit = (bot) => {
        setForm({
            id: bot.id,
            slug: bot.slug || '',
            name: bot.name || '',
            bot_username: bot.bot_username || '',
            bot_token: '',
            is_active: Boolean(bot.is_active),
            state: bot.state || 'All India',
            exam_category: bot.exam_category || '',
            subject_stream: bot.subject_stream || '',
            language_mode: bot.language_mode || 'English',
            ai_model: bot.ai_model || 'gemini-2.5-flash',
            coupon_code: bot.coupon_code || '',
            store_keywords: Array.isArray(bot.store_keywords) ? bot.store_keywords.join(', ') : '',
            free_pyq_url: bot.free_pyq_url || 'https://maheshiesacademy.edustacks.co.in/questions-bank',
            channel_username: bot.channel_username || '',
            quiz_topics: Array.isArray(bot.quiz_topics) ? bot.quiz_topics.join('\n') : '',
            system_prompt: bot.system_prompt || '',
            registerWebhook: true,
        });
        setShowForm(true);
        setStatusMsg(null);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        setStatusMsg(null);
        try {
            const res = await fetch('/api/settings/telegram-bots', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...form,
                    baseUrl: typeof window !== 'undefined' ? window.location.origin : undefined,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data?.success) {
                throw new Error(data?.error || 'Failed to save bot');
            }
            const whNote = data.webhookResult
                ? data.webhookResult.ok
                    ? ` Webhook registered at ${data.webhookResult.webhookUrl}`
                    : ` Bot saved, but webhook registration failed: ${data.webhookResult.telegramResponse?.description || 'Check token'}`
                : '';
            setStatusMsg({ type: 'success', text: `Saved "${data.bot.name}".${whNote}` });
            setShowForm(false);
            setForm(EMPTY_FORM);
            await loadBots();
        } catch (err) {
            setStatusMsg({ type: 'error', text: err.message });
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (bot) => {
        if (!confirm(`Delete bot "${bot.name}" (@${bot.bot_username || bot.slug})?`)) return;
        const res = await fetch(`/api/settings/telegram-bots?id=${bot.id}`, { method: 'DELETE' });
        if (res.ok) {
            await loadBots();
        }
    };

    return (
        <div className="p-6 max-w-6xl mx-auto space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                        <Bot className="w-6 h-6 text-blue-600" />
                        Multi-Bot Telegram AI Manager
                    </h1>
                    <p className="text-sm text-slate-500 mt-1">
                        Launch separate AI-powered Telegram bots by exam, subject stream, state, and language — zero code changes required.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={loadBots}
                        className="px-3 py-2 text-sm font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                        Refresh
                    </button>
                    <button
                        onClick={() => { setForm(EMPTY_FORM); setShowForm(true); setStatusMsg(null); }}
                        className="px-4 py-2 text-sm font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-1.5"
                    >
                        <Plus className="w-4 h-4" />
                        Add Telegram Bot
                    </button>
                </div>
            </div>

            {/* Quick Presets */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    Quick-Create Templates (Click to Prefill)
                </div>
                <div className="flex flex-wrap gap-2">
                    {PRESETS.map((p) => (
                        <button
                            key={p.slug}
                            onClick={() => applyPreset(p)}
                            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:border-blue-400 hover:text-blue-700 transition"
                        >
                            + {p.label}
                        </button>
                    ))}
                </div>
            </div>

            {statusMsg && (
                <div className={`p-3.5 rounded-xl border text-sm flex items-start gap-2 ${statusMsg.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
                    {statusMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />}
                    <span>{statusMsg.text}</span>
                </div>
            )}

            {showForm && (
                <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-sm">
                    <div className="flex items-center justify-between">
                        <h2 className="text-lg font-semibold text-slate-900">
                            {form.id ? `Edit Bot: ${form.name}` : 'Create New Stream / State Telegram Bot'}
                        </h2>
                        <button type="button" onClick={() => setShowForm(false)} className="text-sm text-slate-500 hover:text-slate-800">Cancel</button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">Bot Name *</label>
                            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="TRB Physics AI Mentor" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">URL Slug * (lowercase, hyphens)</label>
                            <input required value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} placeholder="trb-physics" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">Bot Username (from @BotFather)</label>
                            <input value={form.bot_username} onChange={(e) => setForm({ ...form, bot_username: e.target.value })} placeholder="MaheshTRBPhysicsBot" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                        </div>
                        <div className="md:col-span-2">
                            <label className="block text-xs font-medium text-slate-600 mb-1">
                                Bot Token {form.id ? '(leave blank to keep existing)' : '*'}
                            </label>
                            <input required={!form.id} value={form.bot_token} onChange={(e) => setForm({ ...form, bot_token: e.target.value })} placeholder="1234567890:AAF..." className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">AI Model</label>
                            <select value={form.ai_model} onChange={(e) => setForm({ ...form, ai_model: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                                <option value="gemini-2.5-flash">Gemini 2.5 Flash (Recommended)</option>
                                <option value="gemini-2.5-flash-lite">Gemini 2.5 Flash-Lite (Fastest)</option>
                                <option value="deepseek-chat">DeepSeek Chat</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">State / Region</label>
                            <input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} placeholder="Tamil Nadu / Kerala / AP & TS" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">Exam Category</label>
                            <input value={form.exam_category} onChange={(e) => setForm({ ...form, exam_category: e.target.value })} placeholder="TN TRB / GATE / Kerala PSC" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">Subject Stream</label>
                            <input value={form.subject_stream} onChange={(e) => setForm({ ...form, subject_stream: e.target.value })} placeholder="Physics / Geology / Mathematics" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">Language Mode</label>
                            <input value={form.language_mode} onChange={(e) => setForm({ ...form, language_mode: e.target.value })} placeholder="Tanglish / Telugu / Malayalam / English" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">Store Filter Keywords (comma-separated)</label>
                            <input value={form.store_keywords} onChange={(e) => setForm({ ...form, store_keywords: e.target.value })} placeholder="physics, trb" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">Auto-Coupon Code (for attribution)</label>
                            <input value={form.coupon_code} onChange={(e) => setForm({ ...form, coupon_code: e.target.value })} placeholder="TRB50" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg uppercase" />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">Quiz Topics (one per line — used for /quiz)</label>
                            <textarea rows={4} value={form.quiz_topics} onChange={(e) => setForm({ ...form, quiz_topics: e.target.value })} placeholder="Classical Mechanics&#10;Quantum Mechanics" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">Stream-Specific AI Instructions (optional)</label>
                            <textarea rows={4} value={form.system_prompt} onChange={(e) => setForm({ ...form, system_prompt: e.target.value })} placeholder="Custom syllabus rules, reference books, exam pattern..." className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
                        <div className="flex items-center gap-6 text-sm">
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
                                <span>Active</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={form.registerWebhook} onChange={(e) => setForm({ ...form, registerWebhook: e.target.checked })} />
                                <span>Register Telegram Webhook & Commands automatically</span>
                            </label>
                        </div>
                        <button
                            type="submit"
                            disabled={saving}
                            className="px-5 py-2 text-sm font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
                        >
                            <Send className="w-4 h-4" />
                            {saving ? 'Saving & Registering...' : 'Save & Activate Bot'}
                        </button>
                    </div>
                </form>
            )}

            {/* Bot List */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {bots.map((b) => (
                    <div key={b.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-sm">
                        <div className="flex items-start justify-between gap-2">
                            <div>
                                <div className="flex items-center gap-2">
                                    <h3 className="font-semibold text-slate-900">{b.name}</h3>
                                    <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${!b.has_token ? 'bg-amber-50 text-amber-700' : b.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                                        {!b.has_token ? 'Needs @BotFather Token' : b.is_active ? 'Active' : 'Paused'}
                                    </span>
                                </div>
                                <div className="text-xs text-slate-500 mt-0.5">
                                    {b.bot_username ? `@${b.bot_username}` : `slug: ${b.slug}`} · {b.ai_model}
                                </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <button onClick={() => startEdit(b)} className="p-1.5 text-slate-500 hover:text-blue-600 rounded-lg hover:bg-slate-100" title="Edit">
                                    <Edit3 className="w-4 h-4" />
                                </button>
                                <button onClick={() => handleDelete(b)} className="p-1.5 text-slate-500 hover:text-red-600 rounded-lg hover:bg-slate-100" title="Delete">
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-xs">
                            <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-md">{b.state}</span>
                            <span className="px-2 py-0.5 bg-purple-50 text-purple-700 rounded-md">{b.exam_category}</span>
                            <span className="px-2 py-0.5 bg-amber-50 text-amber-700 rounded-md">{b.language_mode}</span>
                            {b.coupon_code && <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-md">Coupon: {b.coupon_code}</span>}
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
                            <div className="flex items-center gap-1"><Users className="w-3.5 h-3.5 text-slate-400" /> {b.lead_count || 0} users</div>
                            <div className="flex items-center gap-1"><Phone className="w-3.5 h-3.5 text-slate-400" /> {b.phone_count || 0} phones</div>
                            <div className="flex items-center gap-1"><MessageSquare className="w-3.5 h-3.5 text-slate-400" /> {b.message_count || 0} msgs</div>
                        </div>

                        <div className="text-[11px] font-mono text-slate-400 truncate">
                            Webhook: /api/telegram-bots/{b.slug}/webhook
                        </div>
                    </div>
                ))}
                {!loading && bots.length === 0 && (
                    <div className="md:col-span-2 bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center text-sm text-slate-500">
                        No stream/state bots configured yet. Click one of the Quick-Create Templates above to launch your first bot!
                    </div>
                )}
            </div>
        </div>
    );
}
