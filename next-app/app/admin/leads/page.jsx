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
} from 'lucide-react';

export default function AdminSeoLeadsPage() {
    const [leads, setLeads] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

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

    useEffect(() => {
        fetchLeads();
    }, [statusFilter]);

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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                        <Users size={22} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-extrabold text-slate-900">Verified SEO Leads</h1>
                        <p className="text-xs text-slate-500 font-medium">
                            WhatsApp-OTP verified aspirants captured from Question-Answer &amp; Question Bank pages
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2.5">
                    <button
                        onClick={fetchLeads}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                        <RefreshCw size={14} /> Refresh
                    </button>
                    <button
                        onClick={handleExportCsv}
                        disabled={leads.length === 0}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50"
                    >
                        <Download size={14} /> Export CSV ({leads.length})
                    </button>
                </div>
            </div>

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
                                <tr>
                                    <td colSpan={6} className="py-12 text-center text-slate-400">Loading leads...</td>
                                </tr>
                            ) : leads.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="py-12 text-center text-slate-500">No verified SEO leads captured yet.</td>
                                </tr>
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
                                                {lead.whatsapp_verified && (
                                                    <CheckCircle2 size={14} className="text-emerald-600" title="WhatsApp OTP Verified" />
                                                )}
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
        </div>
    );
}
