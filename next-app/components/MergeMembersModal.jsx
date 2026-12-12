'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
    X, Search, Users, GitMerge, Plus, Trash2, CheckCircle2,
    AlertCircle, Loader2, ShieldCheck, Mail, Phone
} from 'lucide-react';

export default function MergeMembersModal({ isOpen, onClose, instituteId, onMerged }) {
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState([]);
    const [isSearching, setIsSearching] = useState(false);

    const [selectedMembers, setSelectedMembers] = useState([]);
    const [primaryId, setPrimaryId] = useState(null);
    const [selectedEmail, setSelectedEmail] = useState('');
    const [selectedPhone, setSelectedPhone] = useState('');
    const [selectedPhotoUrl, setSelectedPhotoUrl] = useState('');
    const [duplicateAction, setDuplicateAction] = useState('delete');
    const [deleteAuthUsers, setDeleteAuthUsers] = useState(true);

    const [isMerging, setIsMerging] = useState(false);
    const [error, setError] = useState(null);
    const [mergeResult, setMergeResult] = useState(null);

    useEffect(() => {
        if (isOpen) {
            setSearchQuery('');
            setSearchResults([]);
            setSelectedMembers([]);
            setPrimaryId(null);
            setSelectedEmail('');
            setSelectedPhone('');
            setSelectedPhotoUrl('');
            setDuplicateAction('delete');
            setDeleteAuthUsers(true);
            setError(null);
            setMergeResult(null);
        }
    }, [isOpen]);

    const handleSearch = async (e) => {
        if (e) e.preventDefault();
        const q = searchQuery.trim();
        if (!q) return;

        setIsSearching(true);
        setError(null);
        try {
            const params = new URLSearchParams({ search: q });
            if (instituteId) params.set('instituteId', String(instituteId));
            const res = await fetch(`/api/admin/members/merge?${params}`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Search failed');
            setSearchResults(data.members || []);
        } catch (err) {
            setError(err.message);
        } finally {
            setIsSearching(false);
        }
    };

    const pickBestPrimary = (list) => {
        if (!list.length) return null;
        return [...list].sort((a, b) => {
            const scoreA = (a.counts?.batches || 0) * 10 + (a.counts?.orders || 0) * 5 + (a.counts?.exam_attempts || 0) * 3 + (a.counts?.subscriptions || 0) * 5;
            const scoreB = (b.counts?.batches || 0) * 10 + (b.counts?.orders || 0) * 5 + (b.counts?.exam_attempts || 0) * 3 + (b.counts?.subscriptions || 0) * 5;
            return scoreB - scoreA;
        })[0];
    };

    const addMember = (member) => {
        if (selectedMembers.some(m => m.id === member.id)) return;
        const next = [...selectedMembers, member];
        setSelectedMembers(next);

        if (!primaryId) {
            const best = pickBestPrimary(next);
            if (best) applyPrimarySelection(best);
        }
    };

    const removeMember = (id) => {
        const next = selectedMembers.filter(m => m.id !== id);
        setSelectedMembers(next);
        if (primaryId === id) {
            const best = pickBestPrimary(next);
            if (best) applyPrimarySelection(best);
            else {
                setPrimaryId(null);
                setSelectedEmail('');
                setSelectedPhone('');
                setSelectedPhotoUrl('');
            }
        }
    };

    const applyPrimarySelection = (member) => {
        setPrimaryId(member.id);
        setSelectedEmail(member.email || '');
        setSelectedPhone(member.phone_number || '');
        setSelectedPhotoUrl(member.photo_url || '');
    };

    const uniqueEmails = useMemo(() => {
        return [...new Set(selectedMembers.map(m => m.email).filter(Boolean))];
    }, [selectedMembers]);

    const uniquePhones = useMemo(() => {
        return [...new Set(selectedMembers.map(m => m.phone_number).filter(Boolean))];
    }, [selectedMembers]);

    const uniquePhotos = useMemo(() => {
        return [...new Set(selectedMembers.map(m => m.photo_url).filter(Boolean))];
    }, [selectedMembers]);

    const handleMerge = async () => {
        if (!primaryId || selectedMembers.length < 2) {
            setError('Add at least 2 members and choose which one is the Primary account.');
            return;
        }
        const duplicateIds = selectedMembers.filter(m => m.id !== primaryId).map(m => m.id);

        setIsMerging(true);
        setError(null);
        try {
            const res = await fetch('/api/admin/members/merge', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    primaryId,
                    duplicateIds,
                    selectedEmail,
                    selectedPhone,
                    selectedPhotoUrl,
                    duplicateAction,
                    deleteAuthUsers
                })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to merge members');
            setMergeResult(data);
            if (onMerged) onMerged();
        } catch (err) {
            setError(err.message);
        } finally {
            setIsMerging(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
                {/* Header */}
                <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
                            <GitMerge size={18} />
                        </div>
                        <div>
                            <h3 className="text-base font-bold text-slate-900">Merge Duplicate Members</h3>
                            <p className="text-xs text-slate-500">Combine batches, orders, attempts & choose which contact details to keep</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        disabled={isMerging}
                        className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/60 transition-colors"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 overflow-y-auto space-y-5 flex-1">
                    {!mergeResult ? (
                        <>
                            {/* Step 1: Search */}
                            <div className="space-y-2">
                                <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                                    1. Search & Add Duplicate Accounts (by Name, Email, Phone, or ID)
                                </label>
                                <form onSubmit={handleSearch} className="flex gap-2">
                                    <div className="relative flex-1">
                                        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input
                                            type="text"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            placeholder="e.g. 8754202828, 8931, sankar..."
                                            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                        />
                                    </div>
                                    <button
                                        type="submit"
                                        disabled={isSearching}
                                        className="px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-50 flex items-center gap-1.5"
                                    >
                                        {isSearching ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
                                        Search
                                    </button>
                                </form>

                                {searchResults.length > 0 && (
                                    <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-44 overflow-y-auto bg-white">
                                        {searchResults.map(m => {
                                            const alreadyAdded = selectedMembers.some(s => s.id === m.id);
                                            const name = m.display_name || `${m.first_name || ''} ${m.last_name || ''}`.trim() || m.username || 'Student';
                                            return (
                                                <div key={m.id} className="px-3 py-2 flex items-center justify-between gap-3 hover:bg-slate-50 text-xs">
                                                    <div className="min-w-0">
                                                        <div className="font-semibold text-slate-800 truncate">
                                                            #{m.id} · {name}
                                                        </div>
                                                        <div className="text-slate-500 truncate">
                                                            {m.email || 'No email'} · {m.phone_number || 'No phone'} · Batches: {m.counts?.batches || 0} · Orders: {m.counts?.orders || 0} · Attempts: {m.counts?.exam_attempts || 0}
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        disabled={alreadyAdded}
                                                        onClick={() => addMember(m)}
                                                        className={`px-2.5 py-1 rounded-md font-medium shrink-0 flex items-center gap-1 ${alreadyAdded
                                                            ? 'bg-slate-100 text-slate-400 cursor-default'
                                                            : 'bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200'
                                                        }`}
                                                    >
                                                        {alreadyAdded ? 'Added' : <><Plus size={13} /> Add</>}
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* Step 2: Compare & Choose Primary */}
                            {selectedMembers.length > 0 && (
                                <div className="space-y-2">
                                    <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                                        2. Select Primary Account to Keep ({selectedMembers.length} selected)
                                    </label>
                                    <div className="space-y-2">
                                        {selectedMembers.map(m => {
                                            const isPrimary = m.id === primaryId;
                                            const name = m.display_name || `${m.first_name || ''} ${m.last_name || ''}`.trim() || m.username || 'Student';
                                            return (
                                                <div
                                                    key={m.id}
                                                    onClick={() => applyPrimarySelection(m)}
                                                    className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start justify-between gap-3 ${isPrimary
                                                        ? 'border-blue-500 bg-blue-50/50 ring-1 ring-blue-500/30'
                                                        : 'border-slate-200 hover:border-slate-300 bg-white'
                                                    }`}
                                                >
                                                    <div className="flex items-start gap-3 min-w-0">
                                                        <input
                                                            type="radio"
                                                            name="primaryMember"
                                                            checked={isPrimary}
                                                            onChange={() => applyPrimarySelection(m)}
                                                            className="mt-1 text-blue-600 focus:ring-blue-500"
                                                        />
                                                        <div className="min-w-0 text-xs space-y-1">
                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                <span className="font-bold text-slate-900">#{m.id} · {name}</span>
                                                                {isPrimary ? (
                                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-600 text-white">PRIMARY (KEEP)</span>
                                                                ) : (
                                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">DUPLICATE (MERGE)</span>
                                                                )}
                                                            </div>
                                                            <div className="text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                                                                <span>Email: <strong>{m.email || '—'}</strong></span>
                                                                <span>Phone: <strong>{m.phone_number || '—'}</strong></span>
                                                            </div>
                                                            <div className="text-slate-500 flex flex-wrap gap-x-3">
                                                                <span>Batches: <strong>{m.counts?.batches || 0}</strong></span>
                                                                <span>Subs: <strong>{m.counts?.subscriptions || 0}</strong></span>
                                                                <span>Orders: <strong>{m.counts?.orders || 0}</strong></span>
                                                                <span>Attempts: <strong>{m.counts?.exam_attempts || 0}</strong></span>
                                                                <span>Auth: <strong>{m.auth_user_id ? 'Yes' : 'No'}</strong></span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => { e.stopPropagation(); removeMember(m.id); }}
                                                        className="p-1 text-slate-400 hover:text-red-600 rounded"
                                                        title="Remove from merge list"
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* Step 3: Contact details & Duplicate handling */}
                            {selectedMembers.length >= 2 && primaryId && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                                    <div className="space-y-3">
                                        <div className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                                            3. Contact Info on Primary (#{primaryId})
                                        </div>
                                        <div>
                                            <label className="text-xs text-slate-600 flex items-center gap-1 mb-1">
                                                <Mail size={12} /> Primary Email
                                            </label>
                                            <select
                                                value={selectedEmail}
                                                onChange={(e) => setSelectedEmail(e.target.value)}
                                                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                                            >
                                                {uniqueEmails.map(em => (
                                                    <option key={em} value={em}>{em}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-xs text-slate-600 flex items-center gap-1 mb-1">
                                                <Phone size={12} /> Primary Phone Number
                                            </label>
                                            <select
                                                value={selectedPhone}
                                                onChange={(e) => setSelectedPhone(e.target.value)}
                                                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                                            >
                                                {uniquePhones.map(ph => (
                                                    <option key={ph} value={ph}>{ph}</option>
                                                ))}
                                            </select>
                                        </div>
                                        {uniquePhotos.length > 1 && (
                                            <div>
                                                <label className="text-xs text-slate-600 mb-1 block">Profile Photo</label>
                                                <div className="flex gap-2">
                                                    {uniquePhotos.map((url, idx) => (
                                                        <button
                                                            key={url}
                                                            type="button"
                                                            onClick={() => setSelectedPhotoUrl(url)}
                                                            className={`p-0.5 rounded-full border-2 ${selectedPhotoUrl === url ? 'border-blue-600' : 'border-transparent'}`}
                                                        >
                                                            <img src={url} alt={`Avatar ${idx + 1}`} className="w-8 h-8 rounded-full object-cover" />
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    <div className="space-y-2.5">
                                        <div className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                                            4. After Merging Duplicates
                                        </div>
                                        <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                                            <input
                                                type="radio"
                                                name="dupAction"
                                                checked={duplicateAction === 'delete'}
                                                onChange={() => setDuplicateAction('delete')}
                                                className="mt-0.5 text-blue-600"
                                            />
                                            <span>
                                                <strong>Permanently delete</strong> duplicate member rows
                                            </span>
                                        </label>
                                        {duplicateAction === 'delete' && (
                                            <label className="flex items-center gap-2 text-xs text-slate-600 pl-5 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={deleteAuthUsers}
                                                    onChange={(e) => setDeleteAuthUsers(e.target.checked)}
                                                    className="rounded text-blue-600"
                                                />
                                                <span>Also remove duplicate Supabase Auth login</span>
                                            </label>
                                        )}
                                        <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                                            <input
                                                type="radio"
                                                name="dupAction"
                                                checked={duplicateAction === 'deactivate'}
                                                onChange={() => setDuplicateAction('deactivate')}
                                                className="mt-0.5 text-blue-600"
                                            />
                                            <span>
                                                <strong>Deactivate & block</strong> duplicate rows (keep inactive audit record)
                                            </span>
                                        </label>
                                    </div>
                                </div>
                            )}

                            {error && (
                                <div className="p-3 bg-red-50 text-red-700 rounded-lg text-xs flex items-center gap-2 border border-red-200">
                                    <AlertCircle size={15} className="shrink-0" />
                                    <span>{error}</span>
                                </div>
                            )}
                        </>
                    ) : (
                        <div className="py-4 text-center space-y-3">
                            <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                                <CheckCircle2 size={26} />
                            </div>
                            <h4 className="text-base font-bold text-slate-900">Members Merged Successfully</h4>
                            <p className="text-xs text-slate-600">
                                Merged <strong>{mergeResult.mergedIds?.map(id => `#${id}`).join(', ')}</strong> into Primary Member <strong>#{mergeResult.primaryId}</strong>.
                            </p>
                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-600 max-w-md mx-auto grid grid-cols-2 gap-1.5 text-left">
                                <span>Batches moved: <strong>{mergeResult.transferred?.batch_members || 0}</strong></span>
                                <span>Subscriptions moved: <strong>{mergeResult.transferred?.subscriptions || 0}</strong></span>
                                <span>Orders moved: <strong>{mergeResult.transferred?.orders || 0}</strong></span>
                                <span>Exam attempts moved: <strong>{mergeResult.transferred?.exam_attempts || 0}</strong></span>
                                <span>Enrollments moved: <strong>{mergeResult.transferred?.enrollments || 0}</strong></span>
                                <span>Auth logins removed: <strong>{mergeResult.authDeleted || 0}</strong></span>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
                    {!mergeResult ? (
                        <>
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={isMerging}
                                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200/60 rounded-lg"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleMerge}
                                disabled={isMerging || selectedMembers.length < 2 || !primaryId}
                                className="px-5 py-2 bg-blue-600 text-white text-xs font-semibold rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2 shadow-sm"
                            >
                                {isMerging ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
                                {isMerging
                                    ? 'Merging...'
                                    : `Merge ${Math.max(0, selectedMembers.length - 1)} Duplicate(s) into #${primaryId || '—'}`}
                            </button>
                        </>
                    ) : (
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-5 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800"
                        >
                            Done
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
