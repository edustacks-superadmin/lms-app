'use client';

import React, { useEffect, useState } from 'react';
import {
    Users,
    Search,
    CheckCircle2,
    Download,
    MessageCircle,
    RefreshCw,
    ExternalLink,
    Send,
    Smartphone,
    Plus,
    PauseCircle,
    PlayCircle,
    MessageSquare,
    X,
} from 'lucide-react';

export default function AdminSeoLeadsPage() {
    const [activeTab, setActiveTab] = useState('seo'); // 'seo' | 'telegram'

    // SEO Leads state
    const [leads, setLeads] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    // Telegram Outreach state
    const [tgLoading, setTgLoading] = useState(false);
    const [tgStats, setTgStats] = useState({ totalLeads: 0, sentCount: 0, repliedCount: 0, pendingCount: 0, replyRatePct: 0 });
    const [tgAccounts, setTgAccounts] = useState([]);
    const [tgGroups, setTgGroups] = useState([]);
    const [tgLeads, setTgLeads] = useState([]);
    const [tgStatusFilter, setTgStatusFilter] = useState('all');
    const [tgSearch, setTgSearch] = useState('');
    const [newGroupLink, setNewGroupLink] = useState('');
    const [newGroupCategory, setNewGroupCategory] = useState('TNPSC AE Civil');
    const [addingGroup, setAddingGroup] = useState(false);

    // Transcript Modal state
    const [selectedLead, setSelectedLead] = useState(null);
    const [chatMessages, setChatMessages] = useState([]);
    const [chatLoading, setChatLoading] = useState(false);

    const fetchLeads = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (search.trim()) params.set('search', search.trim());
            if (statusFilter !== 'all') params.set('status', statusFilter);
            const res = await fetch(`/api/admin/leads?${params.toString()}`);
            const data = await res.json();
            if (data.success) setLeads(data.leads || []);
        } catch (err) {
            console.error('Failed to load SEO leads:', err);
        } finally {
            setLoading(false);
        }
    };

    const fetchTelegramOutreach = async () => {
        setTgLoading(true);
        try {
            const params = new URLSearchParams();
            if (tgStatusFilter !== 'all') params.set('status', tgStatusFilter);
            if (tgSearch.trim()) params.set('search', tgSearch.trim());
            const res = await fetch(`/api/admin/telegram-outreach?${params.toString()}`);
            const data = await res.json();
            if (data.success) {
                setTgStats(data.stats || {});
                setTgAccounts(data.accounts || []);
                setTgGroups(data.groups || []);
                setTgLeads(data.leads || []);
            }
        } catch (err) {
            console.error('Failed to load Telegram outreach:', err);
        } finally {
            setTgLoading(false);
        }
    };

    useEffect(() => {
        fetchLeads();
    }, [statusFilter]);

    useEffect(() => {
        if (activeTab === 'telegram') {
            fetchTelegramOutreach();
        }
    }, [activeTab, tgStatusFilter]);

    const handleStatusChange = async (id, newStatus) => {
        try {
            const res = await fetch('/api/admin/leads', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, status: newStatus }),
            });
            const data = await res.json();
            if (data.success) {
                setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status: newStatus } : l)));
            }
        } catch {}
    };

    const handleToggleAccount = async (acc) => {
        const nextStatus = acc.status === 'active' ? 'paused' : 'active';
        try {
            const res = await fetch('/api/admin/telegram-outreach', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'account', id: acc.id, status: nextStatus }),
            });
            const data = await res.json();
            if (data.success && data.account) {
                setTgAccounts((prev) => prev.map((a) => (a.id === acc.id ? data.account : a)));
            }
        } catch {}
    };

    const handleAddGroup = async (e) => {
        e.preventDefault();
        if (!newGroupLink.trim()) return;
        setAddingGroup(true);
        try {
            const res = await fetch('/api/admin/telegram-outreach', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ group_link: newGroupLink.trim(), category: newGroupCategory.trim() }),
            });
            const data = await res.json();
            if (data.success && data.group) {
                setTgGroups((prev) => [data.group, ...prev.filter((g) => g.id !== data.group.id)]);
                setNewGroupLink('');
            }
        } finally {
            setAddingGroup(false);
        }
    };

    const openChatTranscript = async (lead) => {
        setSelectedLead(lead);
        setChatMessages([]);
        setChatLoading(true);
        try {
            const res = await fetch(`/api/admin/telegram-outreach?leadId=${lead.id}`);
            const data = await res.json();
            if (data.success) setChatMessages(data.messages || []);
        } finally {
            setChatLoading(false);
        }
    };

    const handleExportCsv = () => {
        const headers = ['ID', 'Name', 'Phone', 'Verified', 'Target Exam', 'Subject/Topic', 'Source Page', 'Status', 'Updated At'];
        const rows = leads.map((l) => [
            l.id,
            `"${String(l.name || '').replace(/"/g, '""')}"`,
            l.phone,
            l.whatsapp_verified ? 'Yes' : 'No',
            `"${String(l.target_exam || '').replace(/"/g, '""')}"`,
            `"${String(l.subject_name || '').replace(/"/g, '""')}"`,
            `"${String(l.source_url || '').replace(/"/g, '""')}"`,
            l.status,
            l.updated_at,
        ]);
        const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `seo-verified-leads-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6">
            {/* Header + Tabs */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                        <Users size={22} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-extrabold text-slate-900">Leads &amp; Outreach CRM</h1>
                        <p className="text-xs text-slate-500 font-medium">
                            WhatsApp-OTP Verified SEO Leads &amp; Multi-Account Telegram Outreach
                        </p>
                    </div>
                </div>

                <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200">
                    <button
                        onClick={() => setActiveTab('seo')}
                        className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                            activeTab === 'seo' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        Verified SEO Leads
                    </button>
                    <button
                        onClick={() => setActiveTab('telegram')}
                        className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                            activeTab === 'telegram' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        <Send size={13} /> Telegram Outreach
                    </button>
                </div>
            </div>

            {activeTab === 'seo' ? (
                <>
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
                        <div className="relative flex-1">
                            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && fetchLeads()}
                                placeholder="Search by name, phone, exam, or subject..."
                                className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-sm"
                            />
                        </div>
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 bg-slate-50"
                        >
                            <option value="all">All Statuses</option>
                            <option value="new">New</option>
                            <option value="contacted">Contacted</option>
                            <option value="converted">Converted</option>
                        </select>
                        <button
                            onClick={fetchLeads}
                            className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700"
                        >
                            Search
                        </button>
                        <button
                            onClick={handleExportCsv}
                            disabled={leads.length === 0}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50"
                        >
                            <Download size={14} /> Export CSV ({leads.length})
                        </button>
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                                        <th className="py-3 px-4">Aspirant</th>
                                        <th className="py-3 px-4">WhatsApp</th>
                                        <th className="py-3 px-4">Target Exam &amp; Topic</th>
                                        <th className="py-3 px-4">Source Page</th>
                                        <th className="py-3 px-4">Status</th>
                                        <th className="py-3 px-4 text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-sm">
                                    {loading ? (
                                        <tr><td colSpan={6} className="py-12 text-center text-slate-400">Loading leads...</td></tr>
                                    ) : leads.length === 0 ? (
                                        <tr><td colSpan={6} className="py-12 text-center text-slate-500">No verified SEO leads captured yet.</td></tr>
                                    ) : (
                                        leads.map((lead) => (
                                            <tr key={lead.id} className="hover:bg-slate-50/60">
                                                <td className="py-3 px-4">
                                                    <div className="font-bold text-slate-900">{lead.name || 'Aspirant'}</div>
                                                    <div className="text-[11px] text-slate-400">
                                                        {lead.updated_at ? new Date(lead.updated_at).toLocaleString('en-IN') : ''}
                                                    </div>
                                                </td>
                                                <td className="py-3 px-4">
                                                    <div className="inline-flex items-center gap-1.5 font-mono font-bold text-slate-800">
                                                        <span>+{lead.phone}</span>
                                                        {lead.whatsapp_verified && <CheckCircle2 size={14} className="text-emerald-600" />}
                                                    </div>
                                                </td>
                                                <td className="py-3 px-4">
                                                    <div className="font-semibold text-slate-800">{lead.target_exam || '—'}</div>
                                                    <div className="text-xs text-slate-500">{lead.subject_name || 'General'}</div>
                                                </td>
                                                <td className="py-3 px-4 max-w-[220px]">
                                                    {lead.source_url ? (
                                                        <a
                                                            href={lead.source_url}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline truncate max-w-full"
                                                        >
                                                            <span className="truncate">{lead.source_url}</span>
                                                            <ExternalLink size={12} className="shrink-0" />
                                                        </a>
                                                    ) : '—'}
                                                </td>
                                                <td className="py-3 px-4">
                                                    <select
                                                        value={lead.status || 'new'}
                                                        onChange={(e) => handleStatusChange(lead.id, e.target.value)}
                                                        className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold bg-white"
                                                    >
                                                        <option value="new">New</option>
                                                        <option value="contacted">Contacted</option>
                                                        <option value="converted">Converted</option>
                                                    </select>
                                                </td>
                                                <td className="py-3 px-4 text-right">
                                                    <a
                                                        href={`https://wa.me/${lead.phone}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                                                    >
                                                        <MessageCircle size={13} /> Chat
                                                    </a>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </>
            ) : (
                <div className="space-y-6">
                    {/* KPI Cards */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-white rounded-2xl border border-slate-200 p-4">
                            <div className="text-[11px] font-bold uppercase text-slate-400">Extracted Queue</div>
                            <div className="text-2xl font-black text-slate-900 mt-1">{tgStats.totalLeads || 0}</div>
                            <div className="text-xs text-slate-500 mt-0.5">{tgStats.pendingCount || 0} pending</div>
                        </div>
                        <div className="bg-white rounded-2xl border border-slate-200 p-4">
                            <div className="text-[11px] font-bold uppercase text-slate-400">DMs Sent</div>
                            <div className="text-2xl font-black text-blue-600 mt-1">{tgStats.sentCount || 0}</div>
                            <div className="text-xs text-slate-500 mt-0.5">Across {tgAccounts.length} SIM(s)</div>
                        </div>
                        <div className="bg-white rounded-2xl border border-slate-200 p-4">
                            <div className="text-[11px] font-bold uppercase text-slate-400">AI Replies</div>
                            <div className="text-2xl font-black text-emerald-600 mt-1">{tgStats.repliedCount || 0}</div>
                            <div className="text-xs text-slate-500 mt-0.5">{tgStats.replyRatePct || 0}% reply rate</div>
                        </div>
                        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between">
                            <div className="text-[11px] font-bold uppercase text-slate-400">Target Groups</div>
                            <div className="flex items-center justify-between mt-1">
                                <span className="text-2xl font-black text-slate-900">{tgGroups.length}</span>
                                <button
                                    onClick={fetchTelegramOutreach}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
                                >
                                    <RefreshCw size={12} /> Refresh
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* SIM Health + Groups */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                            <div className="flex items-center gap-2 font-extrabold text-slate-900 text-sm">
                                <Smartphone size={16} className="text-blue-600" />
                                <span>Connected SIM Health &amp; Warm-Up</span>
                            </div>
                            {tgAccounts.length === 0 ? (
                                <p className="text-xs text-slate-500">No SIMs connected yet.</p>
                            ) : (
                                <div className="space-y-2.5">
                                    {tgAccounts.map((acc) => {
                                        const ageDays = acc.created_at
                                            ? Math.max(1, Math.floor((Date.now() - new Date(acc.created_at).getTime()) / 86400000) + 1)
                                            : 1;
                                        const warmupCap = ageDays <= 3 ? 5 : ageDays <= 7 ? 10 : acc.daily_limit;
                                        return (
                                            <div key={acc.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                                                <div>
                                                    <div className="font-mono font-bold text-sm text-slate-900">{acc.phone}</div>
                                                    <div className="text-[11px] text-slate-500">
                                                        Sent today: <span className="font-bold text-slate-800">{acc.sent_today}/{Math.min(acc.daily_limit, warmupCap)}</span> • Day {ageDays} warm-up
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                                                        acc.status === 'active'
                                                            ? 'bg-emerald-100 text-emerald-800'
                                                            : acc.status === 'flood_wait'
                                                                ? 'bg-red-100 text-red-800'
                                                                : 'bg-amber-100 text-amber-800'
                                                    }`}>
                                                        {acc.status}
                                                    </span>
                                                    <button
                                                        onClick={() => handleToggleAccount(acc)}
                                                        className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700"
                                                        title={acc.status === 'active' ? 'Pause SIM' : 'Resume SIM'}
                                                    >
                                                        {acc.status === 'active' ? <PauseCircle size={15} /> : <PlayCircle size={15} />}
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                            <div className="font-extrabold text-slate-900 text-sm">Target Telegram Groups</div>
                            <form onSubmit={handleAddGroup} className="flex flex-col sm:flex-row gap-2">
                                <input
                                    type="text"
                                    value={newGroupLink}
                                    onChange={(e) => setNewGroupLink(e.target.value)}
                                    placeholder="@group or https://t.me/..."
                                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                                />
                                <input
                                    type="text"
                                    value={newGroupCategory}
                                    onChange={(e) => setNewGroupCategory(e.target.value)}
                                    placeholder="Exam (e.g. Civil)"
                                    className="sm:w-36 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                                />
                                <button
                                    type="submit"
                                    disabled={addingGroup}
                                    className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-50"
                                >
                                    <Plus size={14} /> Add
                                </button>
                            </form>
                            <div className="space-y-2 max-h-48 overflow-y-auto">
                                {tgGroups.map((g) => (
                                    <div key={g.id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                                        <div className="min-w-0 pr-2">
                                            <div className="font-bold text-slate-800 truncate">{g.group_link}</div>
                                            <div className="text-[11px] text-slate-500">{g.category} • {g.total_extracted || 0} extracted</div>
                                        </div>
                                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${g.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                                            {g.is_active ? 'Active' : 'Off'}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Telegram Leads Filter + Table */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
                        <div className="relative flex-1">
                            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={tgSearch}
                                onChange={(e) => setTgSearch(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && fetchTelegramOutreach()}
                                placeholder="Search student, @username, exam, or pain point..."
                                className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-sm"
                            />
                        </div>
                        <select
                            value={tgStatusFilter}
                            onChange={(e) => setTgStatusFilter(e.target.value)}
                            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 bg-slate-50"
                        >
                            <option value="all">All Statuses</option>
                            <option value="replied">Replied (Hot)</option>
                            <option value="sent">Sent</option>
                            <option value="pending">Pending</option>
                            <option value="skipped">Skipped</option>
                        </select>
                        <button
                            onClick={fetchTelegramOutreach}
                            className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700"
                        >
                            Filter
                        </button>
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                                        <th className="py-3 px-4">Student</th>
                                        <th className="py-3 px-4">Exam &amp; Pain Point</th>
                                        <th className="py-3 px-4">Activity</th>
                                        <th className="py-3 px-4">Status</th>
                                        <th className="py-3 px-4 text-right">Transcript</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-sm">
                                    {tgLoading ? (
                                        <tr><td colSpan={5} className="py-12 text-center text-slate-400">Loading Telegram outreach...</td></tr>
                                    ) : tgLeads.length === 0 ? (
                                        <tr><td colSpan={5} className="py-12 text-center text-slate-500">No leads match your filter.</td></tr>
                                    ) : (
                                        tgLeads.map((l) => (
                                            <tr key={l.id} className="hover:bg-slate-50/60">
                                                <td className="py-3 px-4">
                                                    <div className="font-bold text-slate-900">{l.first_name || 'Student'}</div>
                                                    <div className="text-xs text-slate-500">
                                                        {l.username ? `@${l.username}` : `ID ${l.telegram_user_id}`}
                                                    </div>
                                                </td>
                                                <td className="py-3 px-4">
                                                    <div className="font-semibold text-slate-800">{l.inferred_exam || '—'}</div>
                                                    <div className="text-xs text-amber-700 font-medium">{l.pain_point || 'General'}</div>
                                                </td>
                                                <td className="py-3 px-4 text-xs">
                                                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                                                        {l.last_active_hint || 'normal'} (P{l.priority_score})
                                                    </span>
                                                </td>
                                                <td className="py-3 px-4">
                                                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                                                        l.status === 'replied'
                                                            ? 'bg-emerald-100 text-emerald-800'
                                                            : l.status === 'sent'
                                                                ? 'bg-blue-100 text-blue-800'
                                                                : 'bg-slate-100 text-slate-600'
                                                    }`}>
                                                        {l.status}
                                                    </span>
                                                    {l.followup_sent_at && (
                                                        <div className="text-[10px] text-slate-400 mt-0.5">48h follow-up sent</div>
                                                    )}
                                                </td>
                                                <td className="py-3 px-4 text-right">
                                                    <button
                                                        onClick={() => openChatTranscript(l)}
                                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
                                                    >
                                                        <MessageSquare size={13} /> Chat
                                                    </button>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* Chat Transcript Modal */}
            {selectedLead && (
                <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg max-h-[80vh] flex flex-col overflow-hidden shadow-2xl">
                        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                            <div>
                                <div className="font-extrabold text-slate-900">
                                    {selectedLead.first_name || 'Student'} {selectedLead.username ? `(@${selectedLead.username})` : ''}
                                </div>
                                <div className="text-xs text-slate-500">
                                    {selectedLead.inferred_exam} • {selectedLead.pain_point || 'General'}
                                </div>
                            </div>
                            <button onClick={() => setSelectedLead(null)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500">
                                <X size={18} />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50">
                            {chatLoading ? (
                                <p className="text-xs text-slate-400 text-center py-8">Loading transcript...</p>
                            ) : chatMessages.length === 0 ? (
                                <p className="text-xs text-slate-500 text-center py-8">No reply messages yet for this lead.</p>
                            ) : (
                                chatMessages.map((m) => (
                                    <div
                                        key={m.id}
                                        className={`p-3 rounded-xl text-xs max-w-[85%] ${
                                            m.role === 'user'
                                                ? 'bg-white border border-slate-200 text-slate-800 mr-auto'
                                                : 'bg-blue-600 text-white ml-auto'
                                        }`}
                                    >
                                        <div className="whitespace-pre-wrap">{m.message}</div>
                                        <div className={`text-[10px] mt-1 ${m.role === 'user' ? 'text-slate-400' : 'text-blue-100'}`}>
                                            {new Date(m.created_at).toLocaleString('en-IN')}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
