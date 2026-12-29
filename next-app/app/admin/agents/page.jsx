'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
    Bot,
    Activity,
    AlertTriangle,
    PauseCircle,
    PlayCircle,
    RefreshCw,
    Send,
    Plus,
    ShieldCheck,
    Cpu,
    IndianRupee,
    Search,
    X,
} from 'lucide-react';

const DIVISIONS = [
    'all',
    'Command Center',
    'Learning & Retention',
    'Outreach & Sales',
    'Content & QA',
    'Acquisition & SEO',
    'Social & Video',
];

export default function AdminAgentsCommandCenter() {
    const [loading, setLoading] = useState(true);
    const [agents, setAgents] = useState([]);
    const [runs, setRuns] = useState([]);
    const [summary, setSummary] = useState({
        total: 0,
        active: 0,
        paused: 0,
        error: 0,
        runsToday: 0,
        errorsToday: 0,
        tokensToday: 0,
        costTodayInr: 0,
    });

    const [activeTab, setActiveTab] = useState('agents'); // 'agents' | 'logs'
    const [divisionFilter, setDivisionFilter] = useState('all');
    const [search, setSearch] = useState('');
    const [busyId, setBusyId] = useState('');
    const [sendingDigest, setSendingDigest] = useState(false);
    const [toastMsg, setToastMsg] = useState('');

    // New Agent Modal
    const [showNewModal, setShowNewModal] = useState(false);
    const [newAgent, setNewAgent] = useState({
        id: '',
        name: '',
        division: 'Acquisition & SEO',
        description: '',
        model_tier: 'flash',
        provider: 'gemini',
        schedule_type: 'cron',
        endpoint_path: '',
        daily_budget_inr: '30',
    });

    const showToast = (msg) => {
        setToastMsg(msg);
        setTimeout(() => setToastMsg(''), 3500);
    };

    const loadData = async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/admin/agents', { cache: 'no-store' });
            const data = await res.json();
            if (data?.success) {
                setAgents(data.agents || []);
                setRuns(data.runs || []);
                if (data.summary) setSummary(data.summary);
            }
        } catch (err) {
            showToast('Failed to load agents: ' + (err?.message || 'Unknown error'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const filteredAgents = useMemo(() => {
        return agents.filter((a) => {
            if (divisionFilter !== 'all' && a.division !== divisionFilter) return false;
            if (search.trim()) {
                const q = search.trim().toLowerCase();
                return (
                    a.name?.toLowerCase().includes(q) ||
                    a.id?.toLowerCase().includes(q) ||
                    a.description?.toLowerCase().includes(q) ||
                    a.endpoint_path?.toLowerCase().includes(q)
                );
            }
            return true;
        });
    }, [agents, divisionFilter, search]);

    const toggleAgentStatus = async (agent) => {
        const nextStatus = agent.status === 'active' ? 'paused' : 'active';
        setBusyId(agent.id);
        try {
            const res = await fetch('/api/admin/agents', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ agentId: agent.id, status: nextStatus }),
            });
            const data = await res.json();
            if (data?.success) {
                showToast(`${agent.name} → ${nextStatus.toUpperCase()}`);
                await loadData();
            }
        } finally {
            setBusyId('');
        }
    };

    const runAgentNow = async (agent) => {
        if (!agent?.endpoint_path?.startsWith('/api/cron/')) return;
        setBusyId(`run:${agent.id}`);
        try {
            const res = await fetch(agent.endpoint_path);
            const data = await res.json();
            if (data?.skipped) {
                showToast(`${agent.name}: skipped (${data.reason})`);
            } else if (data?.success) {
                showToast(`${agent.name} finished! Check Live Execution Logs.`);
                await loadData();
            } else {
                showToast(`${agent.name} error: ${data?.error || 'Failed'}`);
            }
        } catch (err) {
            showToast(`${agent.name} error: ${err?.message || 'Network error'}`);
        } finally {
            setBusyId('');
        }
    };

    const toggleDivisionStatus = async (status) => {
        if (divisionFilter === 'all') return;
        setBusyId(`div:${divisionFilter}`);
        try {
            const res = await fetch('/api/admin/agents', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ division: divisionFilter, status }),
            });
            const data = await res.json();
            if (data?.success) {
                showToast(`${divisionFilter} → ${status.toUpperCase()}`);
                await loadData();
            }
        } finally {
            setBusyId('');
        }
    };

    const sendWatchdogDigest = async () => {
        setSendingDigest(true);
        try {
            const res = await fetch('/api/admin/agents', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'send_watchdog_digest' }),
            });
            const data = await res.json();
            if (data?.success) {
                showToast(`Watchdog digest sent to ${data.sentTo || 1} Admin Telegram chat(s).`);
                await loadData();
            }
        } finally {
            setSendingDigest(false);
        }
    };

    const createAgent = async (e) => {
        e.preventDefault();
        if (!newAgent.id || !newAgent.name) return;
        setBusyId('create');
        try {
            const res = await fetch('/api/admin/agents', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newAgent),
            });
            const data = await res.json();
            if (data?.success) {
                setShowNewModal(false);
                setNewAgent({
                    id: '',
                    name: '',
                    division: 'Acquisition & SEO',
                    description: '',
                    model_tier: 'flash',
                    provider: 'gemini',
                    schedule_type: 'cron',
                    endpoint_path: '',
                    daily_budget_inr: '30',
                });
                showToast('New agent registered in Command Center!');
                await loadData();
            } else {
                showToast(data?.error || 'Could not create agent');
            }
        } finally {
            setBusyId('');
        }
    };

    const swarmProgressPct = Math.min(100, Math.round((summary.total / 100) * 100));

    return (
        <div className="min-h-screen bg-slate-50 p-6">
            <div className="max-w-7xl mx-auto space-y-6">
                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
                    <div>
                        <div className="flex items-center gap-2.5">
                            <div className="p-2.5 rounded-xl bg-indigo-600 text-white">
                                <Bot className="w-6 h-6" />
                            </div>
                            <div>
                                <h1 className="text-2xl font-bold text-slate-900">AI Agent Command Center</h1>
                                <p className="text-sm text-slate-500">
                                    Central Watchdog, Kill-Switch &amp; Telemetry for your Pan-India 100-Agent Swarm
                                </p>
                            </div>
                        </div>
                        <div className="mt-4 max-w-md">
                            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 mb-1">
                                <span>100-Agent Swarm Rollout</span>
                                <span>{summary.total} / 100 Registered ({swarmProgressPct}%)</span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${swarmProgressPct}%` }} />
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        <button
                            onClick={sendWatchdogDigest}
                            disabled={sendingDigest}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50"
                        >
                            <Send className="w-4 h-4" />
                            {sendingDigest ? 'Sending...' : 'Send Telegram Digest'}
                        </button>
                        <button
                            onClick={() => setShowNewModal(true)}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
                        >
                            <Plus className="w-4 h-4" />
                            Register Agent
                        </button>
                        <button
                            onClick={loadData}
                            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50"
                        >
                            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                            Refresh
                        </button>
                    </div>
                </div>

                {toastMsg && (
                    <div className="bg-indigo-50 border border-indigo-200 text-indigo-800 px-4 py-3 rounded-xl text-sm font-medium">
                        {toastMsg}
                    </div>
                )}

                {/* KPI Strip */}
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                    <div className="bg-white border border-slate-200 rounded-2xl p-4">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                            <span>ACTIVE AGENTS</span>
                            <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        </div>
                        <div className="mt-2 text-2xl font-bold text-slate-900">
                            {summary.active} <span className="text-sm font-medium text-slate-400">/ {summary.total}</span>
                        </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-2xl p-4">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                            <span>PAUSED</span>
                            <PauseCircle className="w-4 h-4 text-slate-400" />
                        </div>
                        <div className="mt-2 text-2xl font-bold text-slate-900">{summary.paused}</div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-2xl p-4">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                            <span>ERRORS / ALERTS</span>
                            <AlertTriangle className="w-4 h-4 text-amber-500" />
                        </div>
                        <div className="mt-2 text-2xl font-bold text-slate-900">
                            {summary.error} <span className="text-xs font-medium text-slate-400">({summary.errorsToday} runs)</span>
                        </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-2xl p-4">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                            <span>RUNS TODAY</span>
                            <Activity className="w-4 h-4 text-indigo-600" />
                        </div>
                        <div className="mt-2 text-2xl font-bold text-slate-900">{summary.runsToday}</div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-2xl p-4">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                            <span>EST. SPEND TODAY</span>
                            <IndianRupee className="w-4 h-4 text-emerald-600" />
                        </div>
                        <div className="mt-2 text-2xl font-bold text-slate-900">₹{Number(summary.costTodayInr || 0).toFixed(2)}</div>
                    </div>
                </div>

                {/* Tabs */}
                <div className="flex items-center gap-2 border-b border-slate-200">
                    <button
                        onClick={() => setActiveTab('agents')}
                        className={`px-4 py-2.5 text-sm font-semibold border-b-2 ${
                            activeTab === 'agents' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500'
                        }`}
                    >
                        Agents &amp; Kill-Switch ({agents.length})
                    </button>
                    <button
                        onClick={() => setActiveTab('logs')}
                        className={`px-4 py-2.5 text-sm font-semibold border-b-2 ${
                            activeTab === 'logs' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500'
                        }`}
                    >
                        Live Execution Logs ({runs.length})
                    </button>
                </div>

                {activeTab === 'agents' ? (
                    <div className="space-y-4">
                        {/* Filters & Division Bulk Controls */}
                        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4">
                            <div className="flex flex-wrap items-center gap-2">
                                {DIVISIONS.map((div) => (
                                    <button
                                        key={div}
                                        onClick={() => setDivisionFilter(div)}
                                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                                            divisionFilter === div
                                                ? 'bg-indigo-600 text-white'
                                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                        }`}
                                    >
                                        {div === 'all' ? 'All Divisions' : div}
                                    </button>
                                ))}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                {divisionFilter !== 'all' && (
                                    <>
                                        <button
                                            onClick={() => toggleDivisionStatus('active')}
                                            className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100"
                                        >
                                            Activate Division
                                        </button>
                                        <button
                                            onClick={() => toggleDivisionStatus('paused')}
                                            className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold hover:bg-rose-100"
                                        >
                                            Pause Division
                                        </button>
                                    </>
                                )}
                                <div className="relative">
                                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                                    <input
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                        placeholder="Search agents..."
                                        className="pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl w-56 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Agent Grid */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {filteredAgents.map((agent) => {
                                const isActive = agent.status === 'active';
                                const isError = agent.status === 'error';
                                return (
                                    <div
                                        key={agent.id}
                                        className={`bg-white border rounded-2xl p-5 flex flex-col justify-between shadow-sm ${
                                            isError ? 'border-rose-300 bg-rose-50/30' : 'border-slate-200'
                                        }`}
                                    >
                                        <div>
                                            <div className="flex items-start justify-between gap-2">
                                                <div>
                                                    <span className="inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 mb-1.5">
                                                        {agent.division}
                                                    </span>
                                                    <h3 className="font-bold text-slate-900 text-base leading-snug">{agent.name}</h3>
                                                </div>
                                                <span
                                                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase ${
                                                        isActive
                                                            ? 'bg-emerald-100 text-emerald-700'
                                                            : isError
                                                            ? 'bg-rose-100 text-rose-700'
                                                            : 'bg-slate-100 text-slate-500'
                                                    }`}
                                                >
                                                    {agent.status}
                                                </span>
                                            </div>

                                            <p className="mt-2 text-xs text-slate-600 leading-relaxed">{agent.description}</p>

                                            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold">
                                                    <Cpu className="w-3 h-3" /> {agent.provider} ({agent.model_tier})
                                                </span>
                                                <span className="px-2 py-0.5 rounded bg-slate-100 font-medium">{agent.schedule_type}</span>
                                                <span className="px-2 py-0.5 rounded bg-slate-100 font-medium">Cap ₹{agent.daily_budget_inr}/d</span>
                                            </div>

                                            {agent.last_error && (
                                                <div className="mt-2.5 p-2 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-700">
                                                    {agent.last_error}
                                                </div>
                                            )}
                                        </div>

                                        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                                            <div className="text-[11px] text-slate-500">
                                                <div>Runs: <strong className="text-slate-800">{agent.runs_today || 0}</strong> • Err: <strong className="text-slate-800">{agent.errors_today || 0}</strong></div>
                                                <div className="truncate max-w-[170px]">{agent.endpoint_path || agent.id}</div>
                                            </div>

                                            <div className="flex items-center gap-1.5">
                                                {agent.endpoint_path?.startsWith('/api/cron/') && (
                                                    <button
                                                        onClick={() => runAgentNow(agent)}
                                                        disabled={busyId === `run:${agent.id}`}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-50"
                                                    >
                                                        {busyId === `run:${agent.id}` ? 'Running...' : 'Run Now'}
                                                    </button>
                                                )}
                                                <button
                                                    onClick={() => toggleAgentStatus(agent)}
                                                    disabled={busyId === agent.id}
                                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                                                        isActive
                                                            ? 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100'
                                                            : 'bg-emerald-600 text-white hover:bg-emerald-700'
                                                    }`}
                                                >
                                                    {isActive ? <PauseCircle className="w-3.5 h-3.5" /> : <PlayCircle className="w-3.5 h-3.5" />}
                                                    {isActive ? 'Pause' : 'Activate'}
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ) : (
                    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                                    <tr>
                                        <th className="px-4 py-3">Time</th>
                                        <th className="px-4 py-3">Agent</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3">Provider / Model</th>
                                        <th className="px-4 py-3">Latency</th>
                                        <th className="px-4 py-3">Details</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {runs.length === 0 ? (
                                        <tr>
                                            <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                                                No agent runs logged yet. Trigger a Watchdog Digest or AI chat to see live telemetry.
                                            </td>
                                        </tr>
                                    ) : (
                                        runs.map((r) => (
                                            <tr key={r.id} className="hover:bg-slate-50">
                                                <td className="px-4 py-2.5 text-xs text-slate-500 whitespace-nowrap">
                                                    {new Date(r.created_at).toLocaleString()}
                                                </td>
                                                <td className="px-4 py-2.5 font-semibold text-slate-800">{r.agent_id}</td>
                                                <td className="px-4 py-2.5">
                                                    <span
                                                        className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                                                            r.status === 'ok'
                                                                ? 'bg-emerald-100 text-emerald-700'
                                                                : 'bg-rose-100 text-rose-700'
                                                        }`}
                                                    >
                                                        {r.status}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-2.5 text-xs text-slate-600">
                                                    {r.provider} {r.model ? `(${r.model})` : ''}
                                                </td>
                                                <td className="px-4 py-2.5 text-xs text-slate-600">
                                                    {r.latency_ms != null ? `${r.latency_ms} ms` : '-'}
                                                </td>
                                                <td className="px-4 py-2.5 text-xs text-slate-600 max-w-xs truncate">
                                                    {r.error_message || (r.meta ? JSON.stringify(r.meta) : 'OK')}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* Register New Agent Modal */}
            {showNewModal && (
                <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl">
                        <div className="flex items-center justify-between">
                            <h2 className="text-lg font-bold text-slate-900">Register New AI Agent</h2>
                            <button onClick={() => setShowNewModal(false)} className="p-1 text-slate-400 hover:text-slate-600">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <form onSubmit={createAgent} className="space-y-3">
                            <div className="grid grid-cols-2 gap-3">
                                <input
                                    required
                                    placeholder="Agent ID (e.g. ssc-je-seo)"
                                    value={newAgent.id}
                                    onChange={(e) => setNewAgent({ ...newAgent, id: e.target.value })}
                                    className="border border-slate-200 rounded-xl px-3 py-2 text-sm"
                                />
                                <input
                                    required
                                    placeholder="Display Name"
                                    value={newAgent.name}
                                    onChange={(e) => setNewAgent({ ...newAgent, name: e.target.value })}
                                    className="border border-slate-200 rounded-xl px-3 py-2 text-sm"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <select
                                    value={newAgent.division}
                                    onChange={(e) => setNewAgent({ ...newAgent, division: e.target.value })}
                                    className="border border-slate-200 rounded-xl px-3 py-2 text-sm"
                                >
                                    {DIVISIONS.filter(d => d !== 'all').map(d => (
                                        <option key={d} value={d}>{d}</option>
                                    ))}
                                </select>
                                <select
                                    value={newAgent.provider}
                                    onChange={(e) => setNewAgent({ ...newAgent, provider: e.target.value })}
                                    className="border border-slate-200 rounded-xl px-3 py-2 text-sm"
                                >
                                    <option value="gemini">gemini</option>
                                    <option value="deepseek">deepseek</option>
                                    <option value="internal">internal (rules)</option>
                                </select>
                            </div>
                            <input
                                placeholder="Endpoint / Script path (e.g. /api/cron/ssc-je-seo)"
                                value={newAgent.endpoint_path}
                                onChange={(e) => setNewAgent({ ...newAgent, endpoint_path: e.target.value })}
                                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                            />
                            <textarea
                                rows={2}
                                placeholder="What does this agent own?"
                                value={newAgent.description}
                                onChange={(e) => setNewAgent({ ...newAgent, description: e.target.value })}
                                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                            />
                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setShowNewModal(false)}
                                    className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={busyId === 'create'}
                                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
                                >
                                    Register Agent
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
