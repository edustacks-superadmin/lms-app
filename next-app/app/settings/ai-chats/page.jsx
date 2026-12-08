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
} from 'lucide-react';
import { supabase } from '../../../supabaseClient';
import { useInstitute } from '../../../context/InstituteContext';

export default function AIChatLogsPage() {
    const { institute } = useInstitute();
    const [logs, setLogs] = useState([]);
    const [productsMap, setProductsMap] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [feedbackFilter, setFeedbackFilter] = useState('all');
    const [modelFilter, setModelFilter] = useState('all');
    const [expandedIds, setExpandedIds] = useState({});

    const fetchLogs = useCallback(async () => {
        if (!institute?.id) return;
        setLoading(true);
        setError(null);
        try {
            const [{ data: logsData, error: logsErr }, { data: prodsData }] = await Promise.all([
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
            ]);

            if (logsErr) throw logsErr;

            const pMap = {};
            for (const p of prodsData || []) {
                pMap[String(p.id)] = p.title;
            }
            setProductsMap(pMap);
            setLogs(logsData || []);
        } catch (err) {
            console.error('Error loading AI chat logs:', err);
            setError(err.message || 'Failed to load AI chat logs.');
        } finally {
            setLoading(false);
        }
    }, [institute?.id]);

    useEffect(() => {
        fetchLogs();
    }, [fetchLogs]);

    const stats = useMemo(() => {
        let up = 0;
        let down = 0;
        let withRecs = 0;
        let clicked = 0;
        for (const row of logs) {
            if (row.feedback === 'up') up += 1;
            if (row.feedback === 'down') down += 1;
            if (Array.isArray(row.recommended_product_ids) && row.recommended_product_ids.length > 0) {
                withRecs += 1;
            }
            if (row.clicked_product_id) clicked += 1;
        }
        return { total: logs.length, up, down, withRecs, clicked };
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
            if (q) {
                const hay = `${row.question || ''} ${row.answer || ''} ${row.user_email || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [logs, feedbackFilter, modelFilter, searchQuery]);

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
                    onClick={fetchLogs}
                    disabled={loading}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
                >
                    <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                    Refresh
                </button>
            </div>

            {/* Summary Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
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
                        <MousePointerClick className="w-3.5 h-3.5" /> Product Clicks / Recs
                    </div>
                    <div className="text-2xl font-bold text-blue-700 mt-1">
                        {stats.clicked} / {stats.withRecs}
                    </div>
                </div>
            </div>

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
                                            const title = productsMap[String(pid)] || `Product #${pid}`;
                                            return (
                                                <span
                                                    key={pid}
                                                    className={`text-xs px-2.5 py-0.5 rounded-md border ${
                                                        isClicked
                                                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300 font-semibold'
                                                            : 'bg-blue-50 text-blue-700 border-blue-200 font-medium'
                                                    }`}
                                                >
                                                    {title}
                                                    {isClicked ? ' (Clicked)' : ''}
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
        </div>
    );
}
