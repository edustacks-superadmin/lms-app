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
import { supabase } from '../supabaseClient';
import { useInstitute } from '../context/InstituteContext';

const AdminAIChatLogs = () => {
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
        <div style={{ padding: '24px', maxWidth: '1100px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                    <h2 style={{ margin: 0, fontSize: '22px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Bot size={22} color="var(--primary-color, #2563eb)" />
                        AI Chat Logs &amp; Feedback
                    </h2>
                    <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-light, #64748b)' }}>
                        Review student questions, AI answers, 👍/👎 feedback, and store product recommendation clicks.
                    </p>
                </div>
                <button
                    onClick={fetchLogs}
                    disabled={loading}
                    className="btn btn-primary"
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
                >
                    <RefreshCw size={15} />
                    Refresh
                </button>
            </div>

            {/* Summary Stats */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '20px' }}>
                <div style={{ background: '#fff', border: '1px solid var(--border-color, #e2e8f0)', borderRadius: '10px', padding: '14px' }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>Total Chats (latest 200)</div>
                    <div style={{ fontSize: '22px', fontWeight: '700', marginTop: '4px' }}>{stats.total}</div>
                </div>
                <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', padding: '14px' }}>
                    <div style={{ fontSize: '12px', color: '#166534', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <ThumbsUp size={13} /> Helpful
                    </div>
                    <div style={{ fontSize: '22px', fontWeight: '700', color: '#15803d', marginTop: '4px' }}>{stats.up}</div>
                </div>
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '14px' }}>
                    <div style={{ fontSize: '12px', color: '#991b1b', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <ThumbsDown size={13} /> Needs Improvement
                    </div>
                    <div style={{ fontSize: '22px', fontWeight: '700', color: '#b91c1c', marginTop: '4px' }}>{stats.down}</div>
                </div>
                <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '10px', padding: '14px' }}>
                    <div style={{ fontSize: '12px', color: '#1e40af', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <MousePointerClick size={13} /> Product Clicks / Recs
                    </div>
                    <div style={{ fontSize: '22px', fontWeight: '700', color: '#1d4ed8', marginTop: '4px' }}>
                        {stats.clicked} / {stats.withRecs}
                    </div>
                </div>
            </div>

            {/* Filters */}
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '16px', alignItems: 'center' }}>
                <div style={{ position: 'relative', flex: '1 1 260px' }}>
                    <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search question, answer, or student email..."
                        style={{
                            width: '100%',
                            padding: '8px 12px 8px 32px',
                            borderRadius: '8px',
                            border: '1px solid var(--border-color, #cbd5e1)',
                            fontSize: '13px',
                        }}
                    />
                </div>
                <select
                    value={feedbackFilter}
                    onChange={(e) => setFeedbackFilter(e.target.value)}
                    style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-color, #cbd5e1)', fontSize: '13px', background: '#fff' }}
                >
                    <option value="all">All Feedback</option>
                    <option value="down">👎 Needs Improvement</option>
                    <option value="up">👍 Helpful</option>
                    <option value="none">No Feedback</option>
                </select>
                <select
                    value={modelFilter}
                    onChange={(e) => setModelFilter(e.target.value)}
                    style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-color, #cbd5e1)', fontSize: '13px', background: '#fff' }}
                >
                    <option value="all">All Models</option>
                    {models.map((m) => (
                        <option key={m} value={m}>{m}</option>
                    ))}
                </select>
            </div>

            {/* Content */}
            {error && (
                <div style={{ padding: '12px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', color: '#b91c1c', fontSize: '13px', marginBottom: '16px' }}>
                    {error}
                </div>
            )}

            {loading ? (
                <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Loading AI chat logs...</div>
            ) : filteredLogs.length === 0 ? (
                <div style={{ padding: '40px', textAlign: 'center', background: '#fff', border: '1px solid var(--border-color, #e2e8f0)', borderRadius: '10px', color: '#64748b' }}>
                    No matching AI chat logs found.
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {filteredLogs.map((row) => {
                        const isExpanded = !!expandedIds[row.id];
                        const recIds = Array.isArray(row.recommended_product_ids) ? row.recommended_product_ids : [];
                        return (
                            <div
                                key={row.id}
                                style={{
                                    background: '#fff',
                                    border: `1px solid ${row.feedback === 'down' ? '#fecaca' : row.feedback === 'up' ? '#bbf7d0' : 'var(--border-color, #e2e8f0)'}`,
                                    borderRadius: '10px',
                                    padding: '14px 16px',
                                }}
                            >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                                    <div style={{ fontSize: '12px', color: '#64748b', display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                                        <span>{formatDateTime(row.created_at)}</span>
                                        {row.user_email && (
                                            <span style={{ background: '#f1f5f9', padding: '2px 8px', borderRadius: '999px', color: '#334155' }}>
                                                {row.user_email}
                                            </span>
                                        )}
                                        {row.model_name && (
                                            <span style={{ background: '#eef2ff', padding: '2px 8px', borderRadius: '999px', color: '#4338ca' }}>
                                                {row.model_name}
                                            </span>
                                        )}
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        {row.feedback === 'up' && (
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: '600', color: '#15803d', background: '#dcfce7', padding: '2px 8px', borderRadius: '999px' }}>
                                                <ThumbsUp size={12} /> Helpful
                                            </span>
                                        )}
                                        {row.feedback === 'down' && (
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: '600', color: '#b91c1c', background: '#fee2e2', padding: '2px 8px', borderRadius: '999px' }}>
                                                <ThumbsDown size={12} /> Disliked
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div style={{ marginTop: '8px', fontSize: '14px', fontWeight: '600', color: '#0f172a' }}>
                                    Q: {row.question}
                                </div>

                                <div style={{ marginTop: '8px', fontSize: '13px', color: '#334155', whiteSpace: 'pre-wrap', lineHeight: '1.5', background: '#f8fafc', padding: '10px 12px', borderRadius: '8px' }}>
                                    {isExpanded || (row.answer || '').length <= 280
                                        ? row.answer
                                        : `${row.answer.slice(0, 280)}...`}
                                </div>

                                {(row.answer || '').length > 280 && (
                                    <button
                                        onClick={() => toggleExpand(row.id)}
                                        style={{ marginTop: '6px', background: 'none', border: 'none', color: 'var(--primary-color, #2563eb)', fontSize: '12px', fontWeight: '600', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', padding: 0 }}
                                    >
                                        {isExpanded ? <><ChevronUp size={14} /> Show less</> : <><ChevronDown size={14} /> Show full answer</>}
                                    </button>
                                )}

                                {recIds.length > 0 && (
                                    <div style={{ marginTop: '10px', display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                                        <span style={{ fontSize: '12px', color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                            <ShoppingBag size={12} /> Recommended:
                                        </span>
                                        {recIds.map((pid) => {
                                            const isClicked = String(row.clicked_product_id) === String(pid);
                                            const title = productsMap[String(pid)] || `Product #${pid}`;
                                            return (
                                                <span
                                                    key={pid}
                                                    style={{
                                                        fontSize: '12px',
                                                        padding: '2px 8px',
                                                        borderRadius: '6px',
                                                        background: isClicked ? '#dcfce7' : '#eff6ff',
                                                        color: isClicked ? '#166534' : '#1d4ed8',
                                                        border: `1px solid ${isClicked ? '#86efac' : '#bfdbfe'}`,
                                                        fontWeight: isClicked ? '600' : '500',
                                                    }}
                                                >
                                                    {title}{isClicked ? ' (Clicked)' : ''}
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
};

export default AdminAIChatLogs;
