'use client';

import React, { useState, useEffect } from 'react';
import { Flag, CheckCircle, XCircle, Eye, Trash2, AlertTriangle, Search, Filter, X, MessageSquare, User, Calendar, ExternalLink, ChevronLeft, ChevronRight, Edit, Sparkles } from 'lucide-react';
import MathText from './MathText';
import { fetchQuestionReports, updateQuestionReportStatus, deleteQuestionReport, bulkResolveReports, bulkDeleteReports } from '../app/actions/questions';
import Link from 'next/link';

const ReportedQuestions = () => {
    const [reports, setReports] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Filter State
    const [filter, setFilter] = useState('all'); // all, open, resolved, rejected
    const [issueTypeFilter, setIssueTypeFilter] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');

    // Pagination State
    const [page, setPage] = useState(1);
    const [limit] = useState(10);
    const [totalPages, setTotalPages] = useState(0);
    const [totalRecords, setTotalRecords] = useState(0);

    const [selectedReport, setSelectedReport] = useState(null); // For modal
    const [actionLoading, setActionLoading] = useState(false);
    const [isAutoResolvingAll, setIsAutoResolvingAll] = useState(false);

    // Bulk Selection State
    const [selectedIds, setSelectedIds] = useState([]);

    useEffect(() => {
        loadReports();
    }, [page, filter, issueTypeFilter]); // Auto reload on filter/page change

    // Debounce search
    useEffect(() => {
        const timer = setTimeout(() => {
            setPage(1); // Reset to page 1 on search
            loadReports();
        }, 500);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    const loadReports = async () => {
        setLoading(true);
        setError(null);
        try {
            // Updated to pass arguments
            const data = await fetchQuestionReports({
                page,
                limit,
                status: filter,
                issueType: issueTypeFilter,
                search: searchQuery
            });

            // Backend now returns { reports, total, page, totalPages }
            // Handle both old (array) and new (object) formats gracefully during migration if needed,
            // but we expect object now.
            if (Array.isArray(data)) {
                // Fallback if backend wasn't updated yet (unlikely given previous steps)
                setReports(data);
                setTotalPages(1);
                setTotalRecords(data.length);
            } else {
                setReports(data.reports || []);
                setTotalPages(data.totalPages || 0);
                setTotalRecords(data.total || 0);
            }

            setSelectedIds([]); // Clear selection on reload
        } catch (error) {
            console.error('Error fetching reports:', error);
            setError('Failed to load reported questions. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleStatusUpdate = async (reportId, newStatus) => {
        if (!confirm(`Are you sure you want to mark this report as ${newStatus}?`)) return;

        setActionLoading(true);
        try {
            const result = await updateQuestionReportStatus(reportId, newStatus);
            if (!result.success) throw new Error(result.error);

            setReports(prev => prev.map(r =>
                r.id === reportId ? { ...r, status: newStatus } : r
            ));

            if (selectedReport?.id === reportId) {
                setSelectedReport(prev => ({ ...prev, status: newStatus }));
            }

        } catch (error) {
            console.error('Error updating status:', error);
            alert('Failed to update status: ' + error.message);
        } finally {
            setActionLoading(false);
        }
    };

    const handleDelete = async (reportId) => {
        if (!confirm('Are you sure you want to delete this report? This action cannot be undone.')) return;

        setActionLoading(true);
        try {
            const result = await deleteQuestionReport(reportId);
            if (!result.success) throw new Error(result.error);

            setReports(prev => prev.filter(r => r.id !== reportId));
            if (selectedReport?.id === reportId) setSelectedReport(null);

        } catch (error) {
            console.error('Error deleting report:', error);
            alert('Failed to delete report: ' + error.message);
        } finally {
            setActionLoading(false);
        }
    };

    const handleAutoResolveAll = async () => {
        if (!confirm('Run AI automated audit and resolution across all open reported questions?')) return;
        setIsAutoResolvingAll(true);
        try {
            const res = await fetch('/api/admin/questions/auto-resolve', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ allOpen: true, limit: 30 })
            });
            const data = await res.json();
            alert(`AI Auto-Resolution complete!\nProcessed: ${data.processed || 0}\nResolved: ${data.resolved || 0}`);
            await loadReports();
        } catch (e) {
            alert('Auto-resolve failed: ' + e.message);
        } finally {
            setIsAutoResolvingAll(false);
        }
    };

    const handleAutoResolveSingle = async (reportId) => {
        setActionLoading(true);
        try {
            const res = await fetch('/api/admin/questions/auto-resolve', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ reportId })
            });
            const data = await res.json();
            if (data.success) {
                alert(`AI Resolution: ${data.message}`);
                await loadReports();
            } else {
                alert(`AI Notice: ${data.message || 'Could not resolve automatically.'}`);
            }
        } catch (e) {
            alert('Auto-resolve error: ' + e.message);
        } finally {
            setActionLoading(false);
        }
    };

    // Bulk Actions
    const handleSelectAll = (e) => {
        if (e.target.checked) {
            setSelectedIds(reports.map(r => r.id));
        } else {
            setSelectedIds([]);
        }
    };

    const handleSelectRow = (id) => {
        setSelectedIds(prev =>
            prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
        );
    };

    const handleBulkResolve = async () => {
        if (!confirm(`Are you sure you want to resolve ${selectedIds.length} reports?`)) return;
        setActionLoading(true);
        try {
            await bulkResolveReports(selectedIds);
            loadReports(); // Reload to reflect changes
            setSelectedIds([]);
        } catch (error) {
            alert('Bulk resolve failed: ' + error.message);
        } finally {
            setActionLoading(false);
        }
    };

    const handleBulkDelete = async () => {
        if (!confirm(`Are you sure you want to DELETE ${selectedIds.length} reports? This cannot be undone.`)) return;
        setActionLoading(true);
        try {
            await bulkDeleteReports(selectedIds);
            loadReports(); // Reload to reflect changes
            setSelectedIds([]);
        } catch (error) {
            alert('Bulk delete failed: ' + error.message);
        } finally {
            setActionLoading(false);
        }
    };

    const getStatusStyle = (status) => {
        switch (status) {
            case 'open': return 'bg-amber-50 text-amber-700 border-amber-200';
            case 'resolved': return 'bg-emerald-50 text-emerald-700 border-emerald-200';
            case 'rejected': return 'bg-red-50 text-red-700 border-red-200';
            default: return 'bg-slate-100 text-slate-600 border-slate-200';
        }
    };

    return (
        <div className="space-y-4 sm:space-y-6 animate-in fade-in slide-in-from-bottom-5 duration-300 w-full">
            {/* Header Section */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 sm:p-5 lg:p-6 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
                        <Flag className="text-red-600 shrink-0" size={24} />
                        <span>Reported Questions</span>
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1">
                        Review and manage issues reported by students. Total: <span className="font-semibold text-slate-700">{totalRecords}</span>
                    </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
                    <div className="relative flex-1 sm:w-64 lg:w-72">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                        <input
                            type="text"
                            placeholder="Search in comments..."
                            className="pl-9 pr-4 py-2 w-full border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>

                    <div className="grid grid-cols-2 sm:flex gap-2">
                        <select
                            className="px-3 py-2 w-full sm:w-36 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors cursor-pointer"
                            value={filter}
                            onChange={(e) => setFilter(e.target.value)}
                        >
                            <option value="all">All Status</option>
                            <option value="open">Open</option>
                            <option value="resolved">Resolved</option>
                            <option value="rejected">Rejected</option>
                        </select>

                        <select
                            className="px-3 py-2 w-full sm:w-44 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors cursor-pointer"
                            value={issueTypeFilter}
                            onChange={(e) => setIssueTypeFilter(e.target.value)}
                        >
                            <option value="all">All Issues</option>
                            <option value="Question Error">Question Error</option>
                            <option value="Translation Error">Translation Error</option>
                            <option value="Technical Issue">Technical Issue</option>
                            <option value="Other">Other</option>
                        </select>

                        <button
                            onClick={handleAutoResolveAll}
                            disabled={isAutoResolvingAll || actionLoading}
                            className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white rounded-lg text-xs sm:text-sm font-semibold shadow-sm transition-all disabled:opacity-60 cursor-pointer whitespace-nowrap"
                            title="Run AI audit and auto-resolve all open issues"
                        >
                            <Sparkles size={15} className={isAutoResolvingAll ? 'animate-spin' : ''} />
                            <span>{isAutoResolvingAll ? 'AI Resolving...' : 'AI Auto-Resolve All'}</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Bulk Actions Bar */}
            {selectedIds.length > 0 && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2">
                    <div className="flex items-center gap-2 text-blue-900 font-semibold text-sm">
                        <CheckCircle size={18} className="text-blue-600 shrink-0" />
                        <span>{selectedIds.length} {selectedIds.length === 1 ? 'item' : 'items'} selected</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                        <button
                            onClick={handleBulkResolve}
                            disabled={actionLoading}
                            className="flex-1 sm:flex-initial bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors shadow-sm disabled:opacity-60"
                        >
                            Mark Resolved
                        </button>
                        <button
                            onClick={handleBulkDelete}
                            disabled={actionLoading}
                            className="flex-1 sm:flex-initial bg-red-600 hover:bg-red-700 text-white px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors shadow-sm disabled:opacity-60"
                        >
                            Delete Selected
                        </button>
                        <button
                            onClick={() => setSelectedIds([])}
                            className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            )}

            {/* Content Area */}
            {error ? (
                <div className="bg-red-50 border border-red-200 rounded-xl p-8 text-center max-w-lg mx-auto">
                    <AlertTriangle className="mx-auto text-red-500 mb-4" size={48} />
                    <h3 className="text-lg font-bold text-red-800 mb-2">Error Loading Reports</h3>
                    <p className="text-red-600 mb-6">{error}</p>
                    <button
                        onClick={loadReports}
                        className="px-6 py-2 bg-red-600 text-white font-medium rounded-lg hover:bg-red-700 transition-colors"
                    >
                        Retry
                    </button>
                </div>
            ) : loading ? (
                <div className="flex flex-col items-center justify-center min-h-[400px]">
                    <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4"></div>
                    <p className="text-slate-500 font-medium">Loading reports...</p>
                </div>
            ) : reports.length === 0 ? (
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-12 text-center text-slate-500">
                    <div className="flex flex-col items-center gap-3">
                        <div className="w-12 h-12 bg-slate-50 text-slate-300 rounded-full flex items-center justify-center">
                            <CheckCircle size={24} />
                        </div>
                        <p className="font-medium text-slate-700">No reports found matching your criteria</p>
                        <p className="text-xs text-slate-400">Try adjusting your filters or search keywords.</p>
                    </div>
                </div>
            ) : (
                <div className="space-y-4">
                    {/* MOBILE CARD VIEW (< md) */}
                    <div className="md:hidden space-y-3">
                        {/* Select All Bar on Mobile */}
                        <div className="bg-white px-3.5 py-2.5 rounded-lg border border-slate-200 flex items-center justify-between text-xs text-slate-600 shadow-sm">
                            <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-800">
                                <input
                                    type="checkbox"
                                    checked={reports.length > 0 && selectedIds.length === reports.length}
                                    onChange={handleSelectAll}
                                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                                />
                                Select All on Page ({reports.length})
                            </label>
                            <span className="text-slate-400">Page {page} of {totalPages || 1}</span>
                        </div>

                        {/* Cards List */}
                        {reports.map((report) => (
                            <div
                                key={report.id}
                                className={`bg-white rounded-xl border p-4 shadow-sm transition-all space-y-3 ${
                                    selectedIds.includes(report.id)
                                        ? 'border-blue-300 ring-2 ring-blue-100 bg-blue-50/20'
                                        : 'border-slate-200'
                                }`}
                            >
                                {/* Card Header: Checkbox + Reporter + Status */}
                                <div className="flex items-start justify-between gap-2.5">
                                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                        <input
                                            type="checkbox"
                                            checked={selectedIds.includes(report.id)}
                                            onChange={() => handleSelectRow(report.id)}
                                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 mt-0.5 cursor-pointer shrink-0"
                                        />
                                        <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 text-xs font-bold shrink-0">
                                            {report.reporter.full_name?.charAt(0) || 'U'}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <Link
                                                href={`/members/${report.reporter.member_id}`}
                                                className="text-sm font-semibold text-slate-900 hover:text-blue-600 block truncate"
                                            >
                                                {report.reporter.full_name}
                                            </Link>
                                            <div className="text-xs text-slate-500 truncate">{report.reporter.email}</div>
                                        </div>
                                    </div>
                                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusStyle(report.status)} uppercase tracking-wider shrink-0`}>
                                        {report.status}
                                    </span>
                                </div>

                                {/* Issue Type & Timestamp */}
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                    <span className="px-2.5 py-0.5 rounded-md font-medium bg-slate-100 text-slate-700 border border-slate-200">
                                        {report.report_type}
                                    </span>
                                    <span className="text-slate-400">•</span>
                                    <span className="text-slate-500">
                                        {new Date(report.created_at).toLocaleDateString()} {new Date(report.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                </div>

                                {/* Student Comment */}
                                {report.comment && (
                                    <div className="bg-amber-50/70 border border-amber-200/70 rounded-lg p-2.5 text-xs text-slate-800">
                                        <span className="font-semibold text-amber-800 block text-[11px] mb-0.5 uppercase tracking-wide flex items-center gap-1">
                                            <MessageSquare size={12} className="text-amber-700" />
                                            Student Comment:
                                        </span>
                                        "{report.comment}"
                                    </div>
                                )}

                                {/* Question Preview */}
                                <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2.5 text-xs text-slate-700">
                                    <span className="font-semibold text-slate-500 block text-[11px] mb-1 uppercase tracking-wide">
                                        Question Preview (ID #{report.question_id}):
                                    </span>
                                    {report.exam_questions?.questions?.question_text ? (
                                        <div className="line-clamp-2 leading-relaxed">
                                            <MathText>{report.exam_questions.questions.question_text}</MathText>
                                        </div>
                                    ) : (
                                        <span className="text-red-500 italic flex items-center gap-1">
                                            <AlertTriangle size={12} /> Question deleted or hidden
                                        </span>
                                    )}
                                </div>

                                {/* Action Buttons */}
                                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1.5">
                                    <button
                                        onClick={() => setSelectedReport(report)}
                                        className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors"
                                    >
                                        <Eye size={14} />
                                        <span>Details</span>
                                    </button>

                                    <Link
                                        href={`/questions/edit/${report.question_id}?returnUrl=${encodeURIComponent('/questions/reported')}`}
                                        className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold rounded-lg transition-colors border border-blue-200/60"
                                    >
                                        <Edit size={14} />
                                        <span>Edit</span>
                                    </Link>

                                    {report.status === 'open' && (
                                        <>
                                            <button
                                                onClick={() => handleAutoResolveSingle(report.id)}
                                                disabled={actionLoading}
                                                className="p-1.5 text-purple-600 hover:bg-purple-50 rounded-lg transition-colors border border-purple-200"
                                                title="AI Auto-Resolve"
                                            >
                                                <Sparkles size={16} />
                                            </button>
                                            <button
                                                onClick={() => handleStatusUpdate(report.id, 'resolved')}
                                                className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors border border-emerald-200"
                                                title="Mark as Resolved"
                                            >
                                                <CheckCircle size={16} />
                                            </button>
                                            <button
                                                onClick={() => handleStatusUpdate(report.id, 'rejected')}
                                                className="p-1.5 text-orange-600 hover:bg-orange-50 rounded-lg transition-colors border border-orange-200"
                                                title="Reject Report"
                                            >
                                                <XCircle size={16} />
                                            </button>
                                        </>
                                    )}

                                    <button
                                        onClick={() => handleDelete(report.id)}
                                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors border border-red-200"
                                        title="Delete Report"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* DESKTOP TABLE VIEW (>= md) */}
                    <div className="hidden md:block bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-50/75 border-b border-slate-200">
                                        <th className="px-4 lg:px-6 py-4 w-10">
                                            <input
                                                type="checkbox"
                                                checked={reports.length > 0 && selectedIds.length === reports.length}
                                                onChange={handleSelectAll}
                                                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                                            />
                                        </th>
                                        <th className="px-4 lg:px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap">Date</th>
                                        <th className="px-4 lg:px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap">Reporter</th>
                                        <th className="px-4 lg:px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap">Issue Type</th>
                                        <th className="px-4 lg:px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Question Preview</th>
                                        <th className="px-4 lg:px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Comment</th>
                                        <th className="px-4 lg:px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider text-center whitespace-nowrap">Status</th>
                                        <th className="px-4 lg:px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right whitespace-nowrap">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {reports.map((report) => (
                                        <tr key={report.id} className={`hover:bg-slate-50/60 transition-colors ${selectedIds.includes(report.id) ? 'bg-blue-50/40' : ''}`}>
                                            <td className="px-4 lg:px-6 py-4">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedIds.includes(report.id)}
                                                    onChange={() => handleSelectRow(report.id)}
                                                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                                                />
                                            </td>
                                            <td className="px-4 lg:px-6 py-4 whitespace-nowrap">
                                                <div className="text-sm font-semibold text-slate-900">
                                                    {new Date(report.created_at).toLocaleDateString()}
                                                </div>
                                                <div className="text-xs text-slate-500">
                                                    {new Date(report.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                </div>
                                            </td>
                                            <td className="px-4 lg:px-6 py-4 whitespace-nowrap">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 text-xs font-bold shrink-0">
                                                        {report.reporter.full_name?.charAt(0) || 'U'}
                                                    </div>
                                                    <div>
                                                        <Link href={`/members/${report.reporter.member_id}`} className="text-sm font-semibold text-blue-600 hover:text-blue-800 hover:underline">
                                                            {report.reporter.full_name}
                                                        </Link>
                                                        <div className="text-xs text-slate-500">{report.reporter.email}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-4 lg:px-6 py-4 whitespace-nowrap">
                                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-800 border border-slate-200 capitalize" title={report.report_type}>
                                                    {report.report_type}
                                                </span>
                                            </td>
                                            <td className="px-4 lg:px-6 py-4">
                                                <div className="text-sm text-slate-700 line-clamp-2 max-w-sm lg:max-w-md">
                                                    {report.exam_questions?.questions?.question_text ? (
                                                        <MathText>{report.exam_questions.questions.question_text}</MathText>
                                                    ) : (
                                                        <span className="text-red-500 italic flex items-center gap-1">
                                                            <AlertTriangle size={12} /> Question deleted or hidden
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-4 lg:px-6 py-4">
                                                <div className="text-sm text-slate-700 line-clamp-2 max-w-xs" title={report.comment}>
                                                    {report.comment || <span className="text-slate-400 italic">No comment</span>}
                                                </div>
                                            </td>
                                            <td className="px-4 lg:px-6 py-4 whitespace-nowrap text-center">
                                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusStyle(report.status)} uppercase tracking-wide`}>
                                                    {report.status}
                                                </span>
                                            </td>
                                            <td className="px-4 lg:px-6 py-4 whitespace-nowrap text-right">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <button
                                                        onClick={() => setSelectedReport(report)}
                                                        className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors border border-transparent hover:border-blue-100"
                                                        title="View Details"
                                                    >
                                                        <Eye size={16} />
                                                    </button>

                                                    <Link
                                                        href={`/questions/edit/${report.question_id}?returnUrl=${encodeURIComponent('/questions/reported')}`}
                                                        className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors border border-transparent hover:border-slate-200"
                                                        title="Edit Question"
                                                    >
                                                        <Edit size={16} />
                                                    </Link>

                                                    {report.status === 'open' && (
                                                        <>
                                                            <button
                                                                onClick={() => handleAutoResolveSingle(report.id)}
                                                                disabled={actionLoading}
                                                                className="p-1.5 text-purple-600 hover:bg-purple-50 rounded-lg transition-colors border border-transparent hover:border-purple-100 disabled:opacity-50"
                                                                title="AI Auto-Resolve (Audit & Fix)"
                                                            >
                                                                <Sparkles size={16} />
                                                            </button>
                                                            <button
                                                                onClick={() => handleStatusUpdate(report.id, 'resolved')}
                                                                className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors border border-transparent hover:border-emerald-100"
                                                                title="Mark as Resolved"
                                                            >
                                                                <CheckCircle size={16} />
                                                            </button>
                                                            <button
                                                                onClick={() => handleStatusUpdate(report.id, 'rejected')}
                                                                className="p-1.5 text-orange-600 hover:bg-orange-50 rounded-lg transition-colors border border-transparent hover:border-orange-100"
                                                                title="Reject Report"
                                                            >
                                                                <XCircle size={16} />
                                                            </button>
                                                        </>
                                                    )}

                                                    <button
                                                        onClick={() => handleDelete(report.id)}
                                                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-100"
                                                        title="Delete Report"
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                        <div className="bg-white rounded-xl border border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between shadow-sm">
                            <span className="text-xs sm:text-sm text-slate-600">
                                Page <span className="font-semibold text-slate-900">{page}</span> of <span className="font-semibold text-slate-900">{totalPages}</span>
                                <span className="hidden sm:inline text-slate-400 ml-1.5">({totalRecords} total records)</span>
                            </span>
                            <div className="flex items-center gap-1.5 sm:gap-2">
                                <button
                                    onClick={() => setPage(p => Math.max(1, p - 1))}
                                    disabled={page === 1}
                                    className="p-1.5 sm:p-2 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-slate-700 shadow-sm"
                                    title="Previous Page"
                                >
                                    <ChevronLeft size={16} />
                                </button>
                                <button
                                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                    disabled={page === totalPages}
                                    className="p-1.5 sm:p-2 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-slate-700 shadow-sm"
                                    title="Next Page"
                                >
                                    <ChevronRight size={16} />
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Detail Modal */}
            {selectedReport && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col animate-in zoom-in-95 duration-200">
                        {/* Modal Header */}
                        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/75 rounded-t-xl">
                            <h2 className="text-base sm:text-lg font-bold text-slate-800">Report Details</h2>
                            <button
                                onClick={() => setSelectedReport(null)}
                                className="p-1.5 sm:p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar">
                            {/* Actions Bar */}
                            <div className="flex flex-wrap gap-2 mb-5 sm:mb-6 justify-between items-center">
                                {/* Edit Question Button */}
                                <Link
                                    href={`/questions/edit/${selectedReport.question_id}?returnUrl=${encodeURIComponent('/questions/reported')}`}
                                    target="_blank"
                                    className="flex items-center gap-2 px-3.5 py-2 bg-blue-50 text-blue-600 border border-blue-200/60 text-xs sm:text-sm font-semibold rounded-lg hover:bg-blue-100 transition-colors shadow-sm"
                                >
                                    <Edit size={16} />
                                    <span>Edit Question</span>
                                    <ExternalLink size={13} className="opacity-50" />
                                </Link>

                                <div className="flex items-center gap-2">
                                    {selectedReport.status !== 'resolved' && (
                                        <>
                                            <button
                                                onClick={() => handleAutoResolveSingle(selectedReport.id)}
                                                disabled={actionLoading}
                                                className="flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs sm:text-sm font-semibold rounded-lg hover:from-purple-700 hover:to-indigo-700 transition-colors shadow-sm disabled:opacity-70 cursor-pointer"
                                                title="AI Audit & Auto-Resolve"
                                            >
                                                <Sparkles size={15} />
                                                <span>AI Auto-Resolve</span>
                                            </button>
                                            <button
                                                onClick={() => handleStatusUpdate(selectedReport.id, 'resolved')}
                                                disabled={actionLoading}
                                                className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-emerald-700 transition-colors shadow-sm disabled:opacity-70"
                                            >
                                                <CheckCircle size={16} />
                                                <span>Resolve</span>
                                            </button>
                                        </>
                                    )}
                                    {selectedReport.status !== 'rejected' && (
                                        <button
                                            onClick={() => handleStatusUpdate(selectedReport.id, 'rejected')}
                                            disabled={actionLoading}
                                            className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 text-slate-700 text-xs sm:text-sm font-semibold rounded-lg hover:bg-slate-50 transition-colors shadow-sm disabled:opacity-70"
                                        >
                                            <XCircle size={16} />
                                            <span>Reject</span>
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* Reporter Info Card */}
                            <div className="bg-blue-50/75 border border-blue-100 rounded-xl p-3.5 sm:p-5 mb-5 sm:mb-6">
                                <div className="flex items-start gap-3 sm:gap-4">
                                    <div className="p-2 bg-blue-100 text-blue-600 rounded-full shrink-0">
                                        <User size={20} />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-1">
                                            <Link href={`/members/${selectedReport.reporter.member_id}`} className="font-bold text-blue-900 hover:underline flex items-center gap-1.5 group truncate">
                                                <span className="truncate">{selectedReport.reporter.full_name}</span>
                                                <ExternalLink size={12} className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                                            </Link>
                                            <span className="text-[11px] font-medium text-blue-600 flex items-center gap-1 bg-blue-100/80 px-2 py-0.5 rounded self-start shrink-0">
                                                <Calendar size={12} />
                                                {new Date(selectedReport.created_at).toLocaleString()}
                                            </span>
                                        </div>
                                        <p className="text-xs sm:text-sm text-blue-700 mb-3 truncate">{selectedReport.reporter.email}</p>

                                        <div className="bg-white rounded-lg border border-blue-100 p-3 shadow-xs">
                                            <div className="text-[11px] font-bold text-blue-600 uppercase mb-1 flex items-center gap-1">
                                                <MessageSquare size={12} /> Student Comment
                                            </div>
                                            <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                                                "{selectedReport.comment || 'No comment provided'}"
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Question Content */}
                            <div>
                                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                                    Reported Question Content
                                </h3>
                                <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-sm">
                                    {selectedReport.exam_questions?.questions ? (
                                        <>
                                            <div className="text-sm sm:text-base text-slate-800 leading-relaxed mb-4">
                                                <MathText formatQuestion>{selectedReport.exam_questions.questions.question_text}</MathText>
                                            </div>
                                            <div className="pt-3.5 border-t border-slate-100 flex flex-wrap gap-4 sm:gap-6 text-xs sm:text-sm text-slate-500">
                                                <span><span className="font-semibold text-slate-700">Question ID:</span> #{selectedReport.question_id}</span>
                                                <span><span className="font-semibold text-slate-700">Type:</span> {selectedReport.exam_questions.questions.question_type}</span>
                                            </div>
                                        </>
                                    ) : (
                                        <div className="flex items-center gap-2 text-red-600 bg-red-50 p-3.5 rounded-lg text-sm">
                                            <AlertTriangle size={18} className="shrink-0" />
                                            Original question data is missing or has been deleted.
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="px-4 sm:px-6 py-3 sm:py-4 bg-slate-50 border-t border-slate-200 rounded-b-xl flex justify-end">
                            <button
                                onClick={() => setSelectedReport(null)}
                                className="w-full sm:w-auto px-5 py-2 bg-white border border-slate-300 text-slate-700 font-semibold text-xs sm:text-sm rounded-lg hover:bg-slate-50 transition-colors shadow-sm"
                            >
                                Close Details
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ReportedQuestions;
