'use client';

import React, { useState, useEffect } from 'react';
import {
    Flag,
    CheckCircle,
    XCircle,
    Eye,
    Trash2,
    Search,
    X,
    ExternalLink,
    ChevronLeft,
    ChevronRight,
    Upload,
    Save,
    FileText,
} from 'lucide-react';
import Link from 'next/link';
import MathText from './MathText';
import { renderMarkdownNotes } from './ENotesViewer';

const REPORT_TYPE_LABELS = {
    missing_topic: { label: 'Missing Topic / Formula', cls: 'bg-purple-100 text-purple-800 border-purple-200' },
    needs_diagram: { label: 'Needs Diagram (PNG)', cls: 'bg-blue-100 text-blue-800 border-blue-200' },
    formatting_issue: { label: 'Formatting / Math', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
    factual_error: { label: 'Incorrect Value / Typo', cls: 'bg-red-100 text-red-800 border-red-200' },
    other: { label: 'Suggestion', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
};

const STATUS_BADGES = {
    open: 'bg-amber-100 text-amber-800 border-amber-200',
    in_progress: 'bg-blue-100 text-blue-800 border-blue-200',
    resolved: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    rejected: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function ReportedENotes() {
    const [reports, setReports] = useState([]);
    const [stats, setStats] = useState({ open: 0, in_progress: 0, resolved: 0, rejected: 0, total: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const [statusFilter, setStatusFilter] = useState('open');
    const [typeFilter, setTypeFilter] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(0);
    const [totalRecords, setTotalRecords] = useState(0);

    const [selectedReport, setSelectedReport] = useState(null);
    const [editedContent, setEditedContent] = useState('');
    const [resolutionNote, setResolutionNote] = useState('');
    const [previewMode, setPreviewMode] = useState(false);
    const [uploadingPng, setUploadingPng] = useState(false);
    const [figureCaption, setFigureCaption] = useState('');
    const [saving, setSaving] = useState(false);

    const loadReports = async () => {
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams({
                page: String(page),
                limit: '15',
                status: statusFilter,
                reportType: typeFilter,
                search: searchQuery,
            });
            const res = await fetch(`/api/admin/enotes/reports?${params.toString()}`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to load e-notes reports');
            setReports(data.reports || []);
            setTotalPages(data.totalPages || 0);
            setTotalRecords(data.total || 0);
            if (data.stats) setStats(data.stats);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadReports();
    }, [page, statusFilter, typeFilter]);

    useEffect(() => {
        const t = setTimeout(() => {
            setPage(1);
            loadReports();
        }, 400);
        return () => clearTimeout(t);
    }, [searchQuery]);

    const openReviewModal = (report) => {
        setSelectedReport(report);
        setEditedContent(report.heading_content || '');
        setResolutionNote(report.resolution_note || '');
        setFigureCaption(`Figure: ${report.subheading || report.heading_title}`);
        setPreviewMode(false);
    };

    const handlePngUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadingPng(true);
        try {
            const fd = new FormData();
            fd.append('file', file);
            fd.append('folder', 'enotes-diagrams');
            const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
            const data = await res.json();
            if (!res.ok || !data.url) throw new Error(data.error || 'Upload failed');

            const safeCap = (figureCaption || 'Figure').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            const figBlock = `\n\n<figure style="margin:16px 0;padding:12px;background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;text-align:center;"><img src="${data.url}" alt="${safeCap}" style="max-width:100%;height:auto;display:block;margin:12px auto;border-radius:10px;" />\n<figcaption style="margin-top:8px;font-size:12px;font-weight:600;color:#475569;">${safeCap}</figcaption></figure>\n\n`;
            setEditedContent((prev) => `${prev.trimEnd()}${figBlock}`);
        } catch (err) {
            alert(err.message || 'PNG upload failed');
        } finally {
            setUploadingPng(false);
            e.target.value = '';
        }
    };

    const handleSaveAndResolve = async (targetStatus = 'resolved', includeContent = true) => {
        if (!selectedReport) return;
        setSaving(true);
        try {
            const body = {
                status: targetStatus,
                resolutionNote: resolutionNote.trim() || null,
            };
            if (includeContent) {
                body.updatedHeadingContent = editedContent;
            }
            const res = await fetch(`/api/admin/enotes/reports/${selectedReport.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Update failed');
            setSelectedReport(null);
            await loadReports();
        } catch (err) {
            alert(err.message || 'Failed to save changes');
        } finally {
            setSaving(false);
        }
    };

    const handleQuickStatus = async (reportId, status) => {
        try {
            const res = await fetch(`/api/admin/enotes/reports/${reportId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status }),
            });
            if (!res.ok) throw new Error('Failed to update status');
            await loadReports();
        } catch (err) {
            alert(err.message);
        }
    };

    const handleDelete = async (reportId) => {
        if (!confirm('Delete this e-notes feedback report?')) return;
        try {
            const res = await fetch(`/api/admin/enotes/reports/${reportId}`, { method: 'DELETE' });
            if (!res.ok) throw new Error('Failed to delete report');
            await loadReports();
        } catch (err) {
            alert(err.message);
        }
    };

    return (
        <div className="space-y-5">
            {/* Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                    { key: 'open', label: 'Open Issues', val: stats.open, cls: 'text-amber-700 bg-amber-50 border-amber-200' },
                    { key: 'in_progress', label: 'In Progress', val: stats.in_progress, cls: 'text-blue-700 bg-blue-50 border-blue-200' },
                    { key: 'resolved', label: 'Resolved', val: stats.resolved, cls: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
                    { key: 'all', label: 'Total Reports', val: stats.total, cls: 'text-slate-700 bg-slate-50 border-slate-200' },
                ].map((c) => (
                    <button
                        key={c.key}
                        onClick={() => { setStatusFilter(c.key); setPage(1); }}
                        className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${c.cls} ${statusFilter === c.key ? 'ring-2 ring-indigo-500' : ''}`}
                    >
                        <div className="text-xs font-semibold opacity-80">{c.label}</div>
                        <div className="text-2xl font-extrabold mt-0.5">{c.val}</div>
                    </button>
                ))}
            </div>

            {/* Filters */}
            <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search by topic, subheading, module, or comment..."
                        className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                </div>
                <select
                    value={statusFilter}
                    onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                    className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
                >
                    <option value="all">All Statuses</option>
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="rejected">Rejected</option>
                </select>
                <select
                    value={typeFilter}
                    onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
                    className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
                >
                    <option value="all">All Issue Types</option>
                    <option value="missing_topic">Missing Topic / Formula</option>
                    <option value="needs_diagram">Needs Diagram (PNG)</option>
                    <option value="formatting_issue">Formatting / Math</option>
                    <option value="factual_error">Incorrect Value / Typo</option>
                    <option value="other">Other Suggestion</option>
                </select>
            </div>

            {/* Reports List */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                {loading ? (
                    <div className="p-10 text-center text-sm text-slate-500">Loading e-notes feedback...</div>
                ) : error ? (
                    <div className="p-8 text-center text-sm text-red-600">{error}</div>
                ) : reports.length === 0 ? (
                    <div className="p-10 text-center text-sm text-slate-500">
                        No e-notes reports found for the selected filters.
                    </div>
                ) : (
                    <div className="divide-y divide-slate-200">
                        {reports.map((r) => {
                            const typeInfo = REPORT_TYPE_LABELS[r.report_type] || REPORT_TYPE_LABELS.other;
                            const statusCls = STATUS_BADGES[r.status] || STATUS_BADGES.open;
                            return (
                                <div key={r.id} className="p-4 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <div className="space-y-1.5 min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${typeInfo.cls}`}>
                                                {typeInfo.label}
                                            </span>
                                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border uppercase ${statusCls}`}>
                                                {r.status.replace('_', ' ')}
                                            </span>
                                            <span className="text-xs font-semibold text-slate-500 truncate">
                                                {r.course_title ? `${r.course_title} • ` : ''}{r.content_title}
                                            </span>
                                        </div>
                                        <div className="text-sm font-bold text-slate-900">
                                            Topic #{r.heading_index + 1}: {r.heading_title}
                                        </div>
                                        {r.subheading && (
                                            <div className="text-xs font-medium text-indigo-700">
                                                Sub-section: {r.subheading}
                                            </div>
                                        )}
                                        {r.comment && (
                                            <p className="text-xs text-slate-700 bg-slate-100 rounded-lg px-3 py-2 border border-slate-200">
                                                “{r.comment}”
                                            </p>
                                        )}
                                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-3">
                                            <span>Reported by <strong>{r.reporter_name}</strong></span>
                                            <span>{new Date(r.created_at).toLocaleString()}</span>
                                            <Link
                                                href={`/enotes/${r.content_id}`}
                                                target="_blank"
                                                className="inline-flex items-center gap-1 text-indigo-600 hover:underline font-semibold"
                                            >
                                                Open E-Notes <ExternalLink size={11} />
                                            </Link>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                            onClick={() => openReviewModal(r)}
                                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center gap-1.5 cursor-pointer"
                                        >
                                            <Eye size={13} /> Review &amp; Fix
                                        </button>
                                        {r.status !== 'resolved' && (
                                            <button
                                                onClick={() => handleQuickStatus(r.id, 'resolved')}
                                                title="Mark Resolved"
                                                className="p-1.5 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                                            >
                                                <CheckCircle size={15} />
                                            </button>
                                        )}
                                        {r.status !== 'rejected' && (
                                            <button
                                                onClick={() => handleQuickStatus(r.id, 'rejected')}
                                                title="Reject"
                                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                                            >
                                                <XCircle size={15} />
                                            </button>
                                        )}
                                        <button
                                            onClick={() => handleDelete(r.id)}
                                            title="Delete"
                                            className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                                        >
                                            <Trash2 size={15} />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {totalPages > 1 && (
                    <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                        <span>Showing page {page} of {totalPages} ({totalRecords} total)</span>
                        <div className="flex items-center gap-1">
                            <button
                                disabled={page <= 1}
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                className="p-1.5 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
                            >
                                <ChevronLeft size={14} />
                            </button>
                            <button
                                disabled={page >= totalPages}
                                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                className="p-1.5 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
                            >
                                <ChevronRight size={14} />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Inline Review & Edit Modal */}
            {selectedReport && (
                <div
                    className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
                    onClick={() => !saving && setSelectedReport(null)}
                >
                    <div
                        className="bg-white rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                            <div>
                                <div className="flex items-center gap-2">
                                    <Flag size={16} className="text-amber-600" />
                                    <h3 className="text-sm font-bold text-slate-900">
                                        {selectedReport.content_title} — Topic #{selectedReport.heading_index + 1}
                                    </h3>
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    {selectedReport.heading_title}
                                    {selectedReport.subheading ? ` → ${selectedReport.subheading}` : ''}
                                </p>
                            </div>
                            <button
                                onClick={() => !saving && setSelectedReport(null)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="p-5 overflow-y-auto space-y-4 flex-1">
                            {selectedReport.comment && (
                                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
                                    <strong>Student Feedback ({selectedReport.reporter_name}):</strong> {selectedReport.comment}
                                </div>
                            )}

                            {/* Upload PNG to R2 & insert figure */}
                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-wrap items-center gap-2">
                                <input
                                    type="text"
                                    value={figureCaption}
                                    onChange={(e) => setFigureCaption(e.target.value)}
                                    placeholder="Figure caption..."
                                    className="flex-1 min-w-[200px] px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                                />
                                <label className="px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-1.5 cursor-pointer">
                                    <Upload size={13} />
                                    {uploadingPng ? 'Uploading...' : 'Upload & Insert PNG'}
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                        onChange={handlePngUpload}
                                        disabled={uploadingPng}
                                        className="hidden"
                                    />
                                </label>
                            </div>

                            {/* Markdown Editor / Live Preview */}
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                                        <FileText size={13} /> Topic Markdown &amp; HTML Content
                                    </label>
                                    <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
                                        <button
                                            type="button"
                                            onClick={() => setPreviewMode(false)}
                                            className={`px-2.5 py-1 text-[11px] font-bold rounded-md cursor-pointer ${!previewMode ? 'bg-white shadow-2xs text-slate-900' : 'text-slate-500'}`}
                                        >
                                            Edit Markdown
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setPreviewMode(true)}
                                            className={`px-2.5 py-1 text-[11px] font-bold rounded-md cursor-pointer ${previewMode ? 'bg-white shadow-2xs text-slate-900' : 'text-slate-500'}`}
                                        >
                                            Live Preview
                                        </button>
                                    </div>
                                </div>

                                {!previewMode ? (
                                    <textarea
                                        rows={12}
                                        value={editedContent}
                                        onChange={(e) => setEditedContent(e.target.value)}
                                        className="w-full p-3 text-xs font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                ) : (
                                    <div className="p-4 border border-slate-200 rounded-xl bg-white max-h-[340px] overflow-y-auto prose prose-sm max-w-none">
                                        <MathText>{renderMarkdownNotes(editedContent)}</MathText>
                                    </div>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    Resolution Note (internal, optional)
                                </label>
                                <input
                                    type="text"
                                    value={resolutionNote}
                                    onChange={(e) => setResolutionNote(e.target.value)}
                                    placeholder="e.g., Added Circular section formula and PNG figure."
                                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                                />
                            </div>
                        </div>

                        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2">
                            <button
                                type="button"
                                disabled={saving}
                                onClick={() => setSelectedReport(null)}
                                className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-300 bg-white text-slate-700 cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleSaveAndResolve('rejected', false)}
                                className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                                Reject Report
                            </button>
                            <button
                                type="button"
                                disabled={saving}
                                onClick={() => handleSaveAndResolve('resolved', true)}
                                className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                            >
                                <Save size={13} />
                                {saving ? 'Saving...' : 'Save Notes & Mark Resolved'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
