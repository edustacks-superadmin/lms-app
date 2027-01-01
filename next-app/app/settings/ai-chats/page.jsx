'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    Bot,
    ThumbsUp,
    ThumbsDown,
    Search,
    RefreshCw,
    ShoppingBag,
    MousePointerClick,
    ChevronDown,
    ChevronUp,
    TrendingUp,
    AlertTriangle,
    CheckCircle2,
    Circle,
    Subtitles,
    Loader2,
} from 'lucide-react';
import { supabase } from '../../../supabaseClient';
import { useInstitute } from '../../../context/InstituteContext';
import { audioFileTo16kFloat32, transcribeWithTinyAsr } from '@/lib/tinyasrClient';

export default function AIChatLogsPage() {
    const { institute } = useInstitute();
    const [logs, setLogs] = useState([]);
    const [productsMap, setProductsMap] = useState({});
    const [purchasedSet, setPurchasedSet] = useState(new Set());
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [feedbackFilter, setFeedbackFilter] = useState('all');
    const [voiceTranscripts, setVoiceTranscripts] = useState({});
    const [transcribingUrl, setTranscribingUrl] = useState(null);
    const [transcribeLang, setTranscribeLang] = useState('ta');
    const [modelFilter, setModelFilter] = useState('all');
    const [expandedIds, setExpandedIds] = useState({});
    const [activeTab, setActiveTab] = useState('web'); // 'web' | 'bots'
    const [botChannel, setBotChannel] = useState('all'); // 'all' | 'telegram' | 'whatsapp'
    const [botSlugFilter, setBotSlugFilter] = useState('all');
    const [botThreads, setBotThreads] = useState([]);
    const [botStats, setBotStats] = useState({ totalUsers: 0, telegramUsers: 0, whatsappUsers: 0, improvedUsers: 0, totalMessages: 0 });
    const [botLoading, setBotLoading] = useState(false);
    const [botSearch, setBotSearch] = useState('');
    const [botImprovedFilter, setBotImprovedFilter] = useState('all'); // 'all' | 'pending' | 'improved'
    const [expandedBotIds, setExpandedBotIds] = useState({});
    const [webImprovedMap, setWebImprovedMap] = useState({});
    const [webImprovedFilter, setWebImprovedFilter] = useState('all'); // 'all' | 'pending' | 'improved'

    const fetchLogs = useCallback(async () => {
        if (!institute?.id) return;
        setLoading(true);
        setError(null);
        try {
            const [{ data: logsData, error: logsErr }, { data: prodsData }, { data: ordersData }, impRes] = await Promise.all([
                supabase
                    .from('ai_chat_logs')
                    .select('*')
                    .eq('institute_id', institute.id)
                    .order('created_at', { ascending: false })
                    .limit(200),
                supabase
                    .from('products')
                    .select('id, title')
                    .eq('institute_id', institute.id),
                supabase
                    .from('orders')
                    .select('user_id, user_email, product_id')
                    .eq('status', 'completed')
                    .order('created_at', { ascending: false })
                    .limit(500),
                fetch('/api/admin/ai-chats/improve').then((r) => (r.ok ? r.json() : null)).catch(() => null),
            ]);

            if (logsErr) throw logsErr;
            if (impRes?.success && impRes.webMap) {
                setWebImprovedMap(impRes.webMap);
            }

            const pMap = {};
            for (const p of prodsData || []) {
                pMap[String(p.id)] = p.title;
            }
            const pSet = new Set();
            for (const o of ordersData || []) {
                if (!o.product_id) continue;
                if (o.user_id) pSet.add(`${o.user_id}:${o.product_id}`);
                if (o.user_email) pSet.add(`${String(o.user_email).toLowerCase()}:${o.product_id}`);
            }
            setProductsMap(pMap);
            setPurchasedSet(pSet);
            setLogs(logsData || []);
        } catch (err) {
            console.error('Error loading AI chat logs:', err);
            setError(err.message || 'Failed to load AI chat logs.');
        } finally {
            setLoading(false);
        }
    }, [institute?.id]);

    const fetchBotChats = useCallback(async (ch = botChannel) => {
        setBotLoading(true);
        try {
            const res = await fetch(`/api/admin/bot-chats?channel=${encodeURIComponent(ch)}`);
            const data = await res.json();
            if (res.ok && data?.success) {
                setBotThreads(data.threads || []);
                setBotStats(data.stats || { totalUsers: 0, telegramUsers: 0, whatsappUsers: 0, totalMessages: 0 });
            }
        } catch (err) {
            console.error('Error loading bot chats:', err);
        } finally {
            setBotLoading(false);
        }
    }, [botChannel]);

    useEffect(() => {
        fetchLogs();
    }, [fetchLogs]);

    useEffect(() => {
        if (activeTab === 'bots') {
            fetchBotChats(botChannel);
        }
    }, [activeTab, botChannel, fetchBotChats]);

    const availableBotSlugs = useMemo(() => {
        const set = new Set();
        for (const t of botThreads) {
            if (t.botSlug) set.add(t.botSlug);
        }
        return Array.from(set).sort();
    }, [botThreads]);

    const toggleImproved = useCallback(async (source, key, nextImproved) => {
        const strKey = String(key);
        if (source === 'bot_thread') {
            setBotThreads((prev) => {
                const updated = prev.map((t) =>
                    t.chatId === strKey
                        ? { ...t, isImproved: nextImproved, needsReview: !nextImproved && Boolean(t.hasReviewSignal) }
                        : t
                );
                setBotStats((s) => ({
                    ...s,
                    improvedUsers: updated.filter((t) => t.isImproved).length,
                    needsReviewUsers: updated.filter((t) => t.needsReview).length,
                }));
                return updated;
            });
        } else {
            setWebImprovedMap((prev) => {
                const copy = { ...prev };
                if (nextImproved) copy[strKey] = new Date().toISOString();
                else delete copy[strKey];
                return copy;
            });
        }
        try {
            const res = await fetch('/api/admin/ai-chats/improve', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ source, key: strKey, improved: nextImproved }),
            });
            if (!res.ok) throw new Error('Failed to save');
        } catch (err) {
            console.error('Failed to toggle improved status:', err);
        }
    }, []);

    const filteredBotThreads = useMemo(() => {
        const q = botSearch.trim().toLowerCase();
        return botThreads.filter((t) => {
            if (botSlugFilter !== 'all' && t.botSlug !== botSlugFilter) return false;
            if (botImprovedFilter === 'needs_review' && !t.needsReview) return false;
            if (botImprovedFilter === 'improved' && !t.isImproved) return false;
            if (botImprovedFilter === 'pending' && t.isImproved) return false;
            if (!q) return true;
            return (
                String(t.label || '').toLowerCase().includes(q) ||
                String(t.chatId || '').toLowerCase().includes(q) ||
                String(t.botSlug || '').toLowerCase().includes(q) ||
                (t.messages || []).some((m) => String(m.message || '').toLowerCase().includes(q))
            );
        });
    }, [botThreads, botSearch, botSlugFilter, botImprovedFilter]);

    const isRowPurchased = useCallback(
        (row, pid) => {
            if (!pid) return false;
            if (row.user_id && purchasedSet.has(`${row.user_id}:${pid}`)) return true;
            if (row.user_email && purchasedSet.has(`${String(row.user_email).toLowerCase()}:${pid}`)) return true;
            return false;
        },
        [purchasedSet]
    );

    const stats = useMemo(() => {
        let up = 0;
        let down = 0;
        let withRecs = 0;
        let clicked = 0;
        let converted = 0;
        for (const row of logs) {
            if (row.feedback === 'up') up += 1;
            if (row.feedback === 'down') down += 1;
            if (Array.isArray(row.recommended_product_ids) && row.recommended_product_ids.length > 0) {
                withRecs += 1;
            }
            if (row.clicked_product_id) {
                clicked += 1;
                if (isRowPurchased(row, row.clicked_product_id)) {
                    converted += 1;
                }
            }
        }
        const ctr = withRecs > 0 ? Math.round((clicked / withRecs) * 100) : 0;
        return { total: logs.length, up, down, withRecs, clicked, converted, ctr };
    }, [logs, isRowPurchased]);

    const topDislikedTopics = useMemo(() => {
        const stopWords = new Set([
            'what', 'when', 'where', 'which', 'who', 'why', 'how', 'the', 'and', 'for', 'are', 'is',
            'this', 'that', 'with', 'from', 'your', 'you', 'can', 'all', 'not', 'have', 'has',
            'please', 'share', 'link', 'exam', 'mahesh', 'ies', 'academy', 'course', 'courses',
        ]);
        const counts = {};
        for (const row of logs) {
            if (row.feedback !== 'down' || !row.question) continue;
            const words = String(row.question)
                .toLowerCase()
                .replace(/[^a-z0-9\s]/g, ' ')
                .split(/\s+/)
                .filter((w) => w.length >= 3 && !stopWords.has(w));
            for (const w of new Set(words)) {
                counts[w] = (counts[w] || 0) + 1;
            }
        }
        return Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6);
    }, [logs]);

    const models = useMemo(() => {
        const set = new Set();
        for (const row of logs) {
            if (row.model_name) set.add(row.model_name);
        }
        return Array.from(set);
    }, [logs]);

    const filteredLogs = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return logs.filter((row) => {
            if (feedbackFilter === 'up' && row.feedback !== 'up') return false;
            if (feedbackFilter === 'down' && row.feedback !== 'down') return false;
            if (feedbackFilter === 'none' && row.feedback != null) return false;
            if (modelFilter !== 'all' && row.model_name !== modelFilter) return false;
            const isWebImp = Boolean(webImprovedMap[String(row.id)]);
            if (webImprovedFilter === 'improved' && !isWebImp) return false;
            if (webImprovedFilter === 'pending' && isWebImp) return false;
            if (q) {
                const hay = `${row.question || ''} ${row.answer || ''} ${row.user_email || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [logs, feedbackFilter, modelFilter, searchQuery, webImprovedMap, webImprovedFilter]);

    const toggleExpand = (id) => {
        setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    };

    const formatDateTime = (iso) => {
        if (!iso) return '';
        try {
            return new Date(iso).toLocaleString([], {
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
            });
        } catch {
            return iso;
        }
    };

    const handleTranscribeVoiceNote = async (url) => {
        if (!url || transcribingUrl) return;
        setTranscribingUrl(url);
        try {
            const resp = await fetch(url);
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const blob = await resp.blob();
            const pcm16k = await audioFileTo16kFloat32(blob);
            const res = await transcribeWithTinyAsr({ pcm16k, langCode: transcribeLang });
            setVoiceTranscripts((prev) => ({
                ...prev,
                [url]: (res.text || '').trim() || '(No speech detected)',
            }));
        } catch (err) {
            setVoiceTranscripts((prev) => ({
                ...prev,
                [url]: `Error: ${err?.message || 'Could not transcribe'}`,
            }));
        } finally {
            setTranscribingUrl(null);
        }
    };

    const renderBotMessageContent = (rawMsg) => {
        const text = String(rawMsg || '');
        const voiceMatch = text.match(/^\[Voice Note\](?:\s+(https?:\/\/\S+))?([\s\S]*)$/i);
        if (voiceMatch) {
            const url = voiceMatch[1];
            const rest = (voiceMatch[2] || '').trim();
            const localTranscript = url ? voiceTranscripts[url] : null;
            const isBusy = Boolean(url && transcribingUrl === url);
            return (
                <div className="space-y-1.5">
                    {url ? (
                        <div className="space-y-1.5">
                            <audio controls preload="none" src={url} className="w-full max-w-sm h-9" />
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setTranscribeLang((l) => (l === 'ta' ? 'en' : 'ta'))}
                                    disabled={Boolean(transcribingUrl)}
                                    className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200"
                                >
                                    {transcribeLang}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleTranscribeVoiceNote(url)}
                                    disabled={Boolean(transcribingUrl)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-semibold border border-indigo-200 disabled:opacity-50"
                                >
                                    {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Subtitles className="w-3 h-3" />}
                                    {isBusy ? 'Transcribing...' : 'Transcribe (TinyASR)'}
                                </button>
                            </div>
                            {localTranscript && (
                                <div className="p-2 rounded-lg bg-indigo-50/70 border border-indigo-100 text-xs text-slate-800 whitespace-pre-wrap">
                                    {localTranscript}
                                </div>
                            )}
                        </div>
                    ) : (
                        <span className="inline-block text-[11px] font-medium text-slate-500">[Voice Note]</span>
                    )}
                    {rest && <div className="text-xs text-slate-700 whitespace-pre-wrap">{rest}</div>}
                </div>
            );
        }
        const imgMatch = text.match(/^\[Image\](?:\s+(https?:\/\/\S+))?([\s\S]*)$/i);
        if (imgMatch) {
            const url = imgMatch[1];
            const rest = (imgMatch[2] || '').trim();
            return (
                <div className="space-y-1.5">
                    {url ? (
                        <a href={url} target="_blank" rel="noopener noreferrer" className="inline-block">
                            <img src={url} alt="Student upload" className="max-h-56 rounded-lg border border-slate-200" />
                        </a>
                    ) : (
                        <span className="inline-block text-[11px] font-medium text-slate-500">[Image]</span>
                    )}
                    {rest && <div className="text-xs text-slate-700 whitespace-pre-wrap">{rest}</div>}
                </div>
            );
        }
        return text;
    };

    return (
        <div className="p-6 max-w-6xl mx-auto">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
                        <Bot className="w-6 h-6 text-blue-600" />
                        AI Chat Logs &amp; Feedback
                    </h1>
                    <p className="text-sm text-slate-500 mt-1">
                        Review student questions, AI answers, 👍/👎 feedback, and store product recommendation clicks.
                    </p>
                </div>
                <button
                    onClick={() => (activeTab === 'web' ? fetchLogs() : fetchBotChats(botChannel))}
                    disabled={activeTab === 'web' ? loading : botLoading}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
                >
                    <RefreshCw className={`w-4 h-4 ${(activeTab === 'web' ? loading : botLoading) ? 'animate-spin' : ''}`} />
                    Refresh
                </button>
            </div>

            {/* Source Tabs: Web Student AI vs Telegram & WhatsApp Bots */}
            <div className="flex items-center gap-2 mb-6 border-b border-slate-200 pb-3">
                <button
                    onClick={() => setActiveTab('web')}
                    className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                        activeTab === 'web' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                >
                    Web Student AI
                </button>
                <button
                    onClick={() => setActiveTab('bots')}
                    className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                        activeTab === 'bots' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                >
                    Telegram &amp; WhatsApp Bots
                </button>
            </div>

            {activeTab === 'bots' ? (
                <div>
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
                        <div className="bg-white border border-slate-200 rounded-xl p-4">
                            <div className="text-xs font-medium text-slate-500">Total Bot Users</div>
                            <div className="text-2xl font-bold text-slate-900 mt-1">{botStats.totalUsers}</div>
                        </div>
                        <div className="bg-sky-50 border border-sky-200 rounded-xl p-4">
                            <div className="text-xs font-medium text-sky-700">Telegram Users</div>
                            <div className="text-2xl font-bold text-sky-700 mt-1">{botStats.telegramUsers}</div>
                        </div>
                        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                            <div className="text-xs font-medium text-emerald-700">WhatsApp Users</div>
                            <div className="text-2xl font-bold text-emerald-700 mt-1">{botStats.whatsappUsers}</div>
                        </div>
                        <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                            <div className="text-xs font-medium text-green-700 flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Improved
                            </div>
                            <div className="text-2xl font-bold text-green-700 mt-1">
                                {botStats.improvedUsers || 0} / {botStats.totalUsers}
                            </div>
                        </div>
                        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                            <div className="text-xs font-medium text-amber-800 flex items-center gap-1.5">
                                <AlertTriangle className="w-3.5 h-3.5" /> Needs Review
                            </div>
                            <div className="text-2xl font-bold text-amber-800 mt-1">{botStats.needsReviewUsers || 0}</div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 mb-5">
                        <div className="relative flex-1 min-w-[240px]">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={botSearch}
                                onChange={(e) => setBotSearch(e.target.value)}
                                placeholder="Search Telegram username, phone, or message..."
                                className="w-full pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>
                        <select
                            value={botChannel}
                            onChange={(e) => setBotChannel(e.target.value)}
                            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                        >
                            <option value="all">All Channels</option>
                            <option value="telegram">Telegram Only</option>
                            <option value="whatsapp">WhatsApp Only</option>
                        </select>
                        <select
                            value={botSlugFilter}
                            onChange={(e) => setBotSlugFilter(e.target.value)}
                            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                        >
                            <option value="all">All Bots / Streams</option>
                            {availableBotSlugs.map((slug) => (
                                <option key={slug} value={slug}>{slug}</option>
                            ))}
                        </select>
                        <select
                            value={botImprovedFilter}
                            onChange={(e) => setBotImprovedFilter(e.target.value)}
                            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                        >
                            <option value="all">All Improvement Status</option>
                            <option value="needs_review">⚠ Needs Review</option>
                            <option value="pending">Yet to Improve</option>
                            <option value="improved">✓ Improved</option>
                        </select>
                    </div>

                    {botLoading ? (
                        <div className="text-center py-12 text-slate-500 text-sm">Loading Telegram &amp; WhatsApp chats...</div>
                    ) : filteredBotThreads.length === 0 ? (
                        <div className="text-center py-12 text-slate-500 text-sm bg-white border border-slate-200 rounded-xl">
                            No bot conversations found.
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {filteredBotThreads.map((t) => {
                                const isExpanded = Boolean(expandedBotIds[t.chatId]);
                                return (
                                    <div key={t.chatId} className={`bg-white border ${t.isImproved ? 'border-emerald-300 bg-emerald-50/20' : t.needsReview ? 'border-amber-300 bg-amber-50/25' : 'border-slate-200'} rounded-xl p-4`}>
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <span
                                                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                                                        t.platform === 'telegram'
                                                            ? 'bg-sky-100 text-sky-800'
                                                            : 'bg-emerald-100 text-emerald-800'
                                                    }`}
                                                >
                                                    {t.platform === 'telegram' ? 'Telegram' : 'WhatsApp'}
                                                </span>
                                                {t.needsReview && (
                                                    <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                                                        <AlertTriangle className="w-3 h-3" /> Needs Review
                                                    </span>
                                                )}
                                                {t.botSlug && t.platform === 'telegram' && (
                                                    <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                                                        {t.botSlug}
                                                    </span>
                                                )}
                                                <span className="text-sm font-bold text-slate-900">{t.label}</span>
                                                <span className="text-xs text-slate-400">({t.chatId})</span>
                                            </div>
                                            <div className="flex items-center gap-3 text-xs text-slate-500">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleImproved('bot_thread', t.chatId, !t.isImproved)}
                                                    title={t.isImproved ? 'Click to unmark as improved' : 'Mark this conversation as improved'}
                                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold transition-colors cursor-pointer ${
                                                        t.isImproved
                                                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                                            : 'bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 border border-slate-200'
                                                    }`}
                                                >
                                                    {t.isImproved ? (
                                                        <>
                                                            <CheckCircle2 className="w-3.5 h-3.5" /> Improved
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Circle className="w-3.5 h-3.5" /> Mark Improved
                                                        </>
                                                    )}
                                                </button>
                                                <span>{t.userCount} user / {t.modelCount} bot</span>
                                                <span>{formatDateTime(t.lastAt)}</span>
                                                <button
                                                    onClick={() => setExpandedBotIds((prev) => ({ ...prev, [t.chatId]: !prev[t.chatId] }))}
                                                    className="inline-flex items-center gap-1 text-blue-600 font-semibold cursor-pointer"
                                                >
                                                    {isExpanded ? <>Hide <ChevronUp className="w-3.5 h-3.5" /></> : <>View ({t.messages.length}) <ChevronDown className="w-3.5 h-3.5" /></>}
                                                </button>
                                            </div>
                                        </div>
                                        {!isExpanded && (
                                            <p className="text-xs text-slate-600 mt-2 line-clamp-2">{t.lastMessage}</p>
                                        )}
                                        {isExpanded && (
                                            <div className="mt-3 space-y-2 max-h-96 overflow-y-auto border-t border-slate-100 pt-3">
                                                {t.messages.map((m) => (
                                                    <div
                                                        key={m.id}
                                                        className={`p-2.5 rounded-lg text-xs whitespace-pre-wrap ${
                                                            m.role === 'user'
                                                                ? 'bg-slate-100 text-slate-800 mr-8'
                                                                : 'bg-blue-50 text-slate-900 ml-8 border border-blue-100'
                                                        }`}
                                                    >
                                                        <div className="font-bold text-[10px] uppercase tracking-wider text-slate-500 mb-1">
                                                            {m.role === 'user' ? 'Student' : 'AI Mentor'} • {formatDateTime(m.created_at)}
                                                        </div>
                                                        {renderBotMessageContent(m.message)}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            ) : (
            <>

            {/* Summary Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                    <div className="text-xs font-medium text-slate-500">Total Chats (latest 200)</div>
                    <div className="text-2xl font-bold text-slate-900 mt-1">{stats.total}</div>
                </div>
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                    <div className="text-xs font-medium text-emerald-700 flex items-center gap-1.5">
                        <ThumbsUp className="w-3.5 h-3.5" /> Helpful
                    </div>
                    <div className="text-2xl font-bold text-emerald-700 mt-1">{stats.up}</div>
                </div>
                <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                    <div className="text-xs font-medium text-red-700 flex items-center gap-1.5">
                        <ThumbsDown className="w-3.5 h-3.5" /> Needs Improvement
                    </div>
                    <div className="text-2xl font-bold text-red-700 mt-1">{stats.down}</div>
                </div>
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                    <div className="text-xs font-medium text-blue-700 flex items-center gap-1.5">
                        <MousePointerClick className="w-3.5 h-3.5" /> Clicks / Recs ({stats.ctr}%)
                    </div>
                    <div className="text-2xl font-bold text-blue-700 mt-1">
                        {stats.clicked} / {stats.withRecs}
                    </div>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                    <div className="text-xs font-medium text-amber-800 flex items-center gap-1.5">
                        <TrendingUp className="w-3.5 h-3.5" /> AI-Assisted Orders
                    </div>
                    <div className="text-2xl font-bold text-amber-800 mt-1">{stats.converted}</div>
                </div>
            </div>

            {topDislikedTopics.length > 0 && (
                <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 mb-5 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-amber-900 inline-flex items-center gap-1.5 mr-1">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        Top Disliked Topics:
                    </span>
                    {topDislikedTopics.map(([word, count]) => (
                        <button
                            key={word}
                            onClick={() => {
                                setFeedbackFilter('down');
                                setSearchQuery(word);
                            }}
                            className="text-xs bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 px-2.5 py-1 rounded-full font-medium cursor-pointer"
                        >
                            {word} ({count})
                        </button>
                    ))}
                </div>
            )}

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3 mb-5">
                <div className="relative flex-1 min-w-[240px]">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search question, answer, or student email..."
                        className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                </div>
                <select
                    value={feedbackFilter}
                    onChange={(e) => setFeedbackFilter(e.target.value)}
                    className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700"
                >
                    <option value="all">All Feedback</option>
                    <option value="down">👎 Needs Improvement</option>
                    <option value="up">👍 Helpful</option>
                    <option value="none">No Feedback</option>
                </select>
                <select
                    value={modelFilter}
                    onChange={(e) => setModelFilter(e.target.value)}
                    className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700"
                >
                    <option value="all">All Models</option>
                    {models.map((m) => (
                        <option key={m} value={m}>{m}</option>
                    ))}
                </select>
                <select
                    value={webImprovedFilter}
                    onChange={(e) => setWebImprovedFilter(e.target.value)}
                    className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700"
                >
                    <option value="all">All Improvement Status</option>
                    <option value="pending">Yet to Improve</option>
                    <option value="improved">✓ Improved</option>
                </select>
            </div>

            {error && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm mb-4">
                    {error}
                </div>
            )}

            {loading ? (
                <div className="py-12 text-center text-slate-500 text-sm">Loading AI chat logs...</div>
            ) : filteredLogs.length === 0 ? (
                <div className="py-12 text-center bg-white border border-slate-200 rounded-xl text-slate-500 text-sm">
                    No matching AI chat logs found.
                </div>
            ) : (
                <div className="space-y-3">
                    {filteredLogs.map((row) => {
                        const isExpanded = !!expandedIds[row.id];
                        const recIds = Array.isArray(row.recommended_product_ids) ? row.recommended_product_ids : [];
                        const borderClass =
                            row.feedback === 'down'
                                ? 'border-red-200'
                                : row.feedback === 'up'
                                  ? 'border-emerald-200'
                                  : 'border-slate-200';

                        return (
                            <div key={row.id} className={`bg-white border ${borderClass} rounded-xl p-4`}>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                        <span>{formatDateTime(row.created_at)}</span>
                                        {row.user_email && (
                                            <span className="bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full">
                                                {row.user_email}
                                            </span>
                                        )}
                                        {row.model_name && (
                                            <span className="bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rounded-full">
                                                {row.model_name}
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => toggleImproved('web_chat', row.id, !webImprovedMap[String(row.id)])}
                                            title={webImprovedMap[String(row.id)] ? 'Click to unmark as improved' : 'Mark this conversation as improved'}
                                            className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full transition-colors cursor-pointer ${
                                                webImprovedMap[String(row.id)]
                                                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                                    : 'bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 border border-slate-200'
                                            }`}
                                        >
                                            {webImprovedMap[String(row.id)] ? (
                                                <>
                                                    <CheckCircle2 className="w-3 h-3" /> Improved
                                                </>
                                            ) : (
                                                <>
                                                    <Circle className="w-3 h-3" /> Mark Improved
                                                </>
                                            )}
                                        </button>
                                        {row.feedback === 'up' && (
                                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                                                <ThumbsUp className="w-3 h-3" /> Helpful
                                            </span>
                                        )}
                                        {row.feedback === 'down' && (
                                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 bg-red-100 px-2.5 py-0.5 rounded-full">
                                                <ThumbsDown className="w-3 h-3" /> Disliked
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="mt-2.5 text-sm font-semibold text-slate-900">
                                    Q: {row.question}
                                </div>

                                <div className="mt-2 text-xs sm:text-sm text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 p-3 rounded-lg">
                                    {isExpanded || (row.answer || '').length <= 280
                                        ? row.answer
                                        : `${row.answer.slice(0, 280)}...`}
                                </div>

                                {(row.answer || '').length > 280 && (
                                    <button
                                        onClick={() => toggleExpand(row.id)}
                                        className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                                    >
                                        {isExpanded ? (
                                            <>
                                                <ChevronUp className="w-3.5 h-3.5" /> Show less
                                            </>
                                        ) : (
                                            <>
                                                <ChevronDown className="w-3.5 h-3.5" /> Show full answer
                                            </>
                                        )}
                                    </button>
                                )}

                                {recIds.length > 0 && (
                                    <div className="mt-3 flex flex-wrap items-center gap-2">
                                        <span className="text-xs text-slate-500 inline-flex items-center gap-1">
                                            <ShoppingBag className="w-3.5 h-3.5" /> Recommended:
                                        </span>
                                        {recIds.map((pid) => {
                                            const isClicked = String(row.clicked_product_id) === String(pid);
                                            const isBought = isClicked && isRowPurchased(row, pid);
                                            const title = productsMap[String(pid)] || `Product #${pid}`;
                                            return (
                                                <span
                                                    key={pid}
                                                    className={`text-xs px-2.5 py-0.5 rounded-md border ${
                                                        isBought
                                                            ? 'bg-amber-100 text-amber-900 border-amber-300 font-semibold'
                                                            : isClicked
                                                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300 font-semibold'
                                                              : 'bg-blue-50 text-blue-700 border-blue-200 font-medium'
                                                    }`}
                                                >
                                                    {title}
                                                    {isBought ? ' (Clicked • Purchased)' : isClicked ? ' (Clicked)' : ''}
                                                </span>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
            </>
            )}
        </div>
    );
}
