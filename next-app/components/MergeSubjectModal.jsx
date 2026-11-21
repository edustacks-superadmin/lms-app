'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { GitMerge, X, Search, ChevronDown, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useInstitute } from '../context/InstituteContext';

export default function MergeSubjectModal({ sourceSubject, onClose, onSuccess }) {
    const { institute } = useInstitute();
    const [allSubjects, setAllSubjects] = useState([]);
    const [loadingSubjects, setLoadingSubjects] = useState(true);
    const [targetSubjectId, setTargetSubjectId] = useState('');
    const [targetFilter, setTargetFilter] = useState('');
    const [deleteSource, setDeleteSource] = useState(true);
    const [merging, setMerging] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (!institute?.id) return;
        setLoadingSubjects(true);
        fetch(`/api/subjects?all=true&instituteId=${institute.id}`)
            .then(res => res.json())
            .then(data => {
                if (Array.isArray(data.subjects)) {
                    setAllSubjects(data.subjects);
                }
            })
            .catch(err => {
                console.error('Error fetching subjects for merge:', err);
                setError('Failed to load candidate subjects.');
            })
            .finally(() => setLoadingSubjects(false));
    }, [institute?.id]);

    const availableTargets = useMemo(() => {
        let list = allSubjects.filter(s => s.id !== sourceSubject?.id);
        if (targetFilter.trim()) {
            const q = targetFilter.trim().toLowerCase();
            list = list.filter(s => s.name?.toLowerCase().includes(q));
        }
        return list;
    }, [allSubjects, sourceSubject?.id, targetFilter]);

    const selectedTarget = useMemo(() => {
        return allSubjects.find(s => s.id === Number(targetSubjectId)) || null;
    }, [allSubjects, targetSubjectId]);

    const handleMerge = async (e) => {
        e.preventDefault();
        if (!targetSubjectId) {
            setError('Please choose a target destination subject.');
            return;
        }

        const confirmMsg = `Are you sure you want to merge "${sourceSubject.name}" (${sourceSubject.questionCount || 0} questions) into "${selectedTarget?.name}"?${
            deleteSource ? ' The source subject will be permanently deleted.' : ''
        }`;

        if (!window.confirm(confirmMsg)) return;

        setMerging(true);
        setError(null);

        try {
            const res = await fetch('/api/subjects/merge', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    sourceSubjectId: sourceSubject.id,
                    targetSubjectId: Number(targetSubjectId),
                    deleteSource
                })
            });

            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Failed to merge subjects');
            }

            onSuccess(data);
        } catch (err) {
            console.error('Merge error:', err);
            setError(err.message || 'Failed to merge subjects');
        } finally {
            setMerging(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div
                className="bg-white rounded-2xl shadow-2xl w-full max-w-lg animate-in zoom-in-95 duration-200 overflow-hidden transform transition-all"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-6 py-5 border-b border-slate-100 flex justify-between items-center bg-slate-50/80">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                            <GitMerge size={20} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-slate-800">Merge Subject</h2>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Reassign questions from one subject into another
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 text-slate-400 hover:text-slate-600 hover:bg-white bg-slate-100/50 rounded-full transition-all cursor-pointer"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="p-6">
                    {error && (
                        <div className="mb-5 p-4 bg-red-50 border border-red-100 text-red-700 text-sm rounded-xl flex items-center gap-3">
                            <AlertTriangle size={20} className="shrink-0 text-red-500" />
                            <p>{error}</p>
                        </div>
                    )}

                    <form onSubmit={handleMerge} className="space-y-5">
                        {/* Source Subject Card */}
                        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                                Source Subject (Merging from)
                            </span>
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-bold text-slate-800">
                                    {sourceSubject?.name}
                                </span>
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                    {sourceSubject?.questionCount || 0} questions
                                </span>
                            </div>
                        </div>

                        {/* Destination Subject Selector */}
                        <div className="space-y-1.5">
                            <div className="flex justify-between items-center">
                                <label className="block text-sm font-semibold text-slate-700">
                                    Target Destination Subject <span className="text-red-500">*</span>
                                </label>
                                <span className="text-[11px] text-slate-400 font-medium">
                                    {availableTargets.length} available
                                </span>
                            </div>

                            {/* Search filter for finding destination easily */}
                            <div className="relative mb-1.5">
                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="Filter target (e.g. Unit I, Engineering Mechanics, Civil)..."
                                    value={targetFilter}
                                    onChange={(e) => setTargetFilter(e.target.value)}
                                    className="w-full pl-8 pr-7 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all placeholder:text-slate-400"
                                />
                                {targetFilter && (
                                    <button
                                        type="button"
                                        onClick={() => setTargetFilter('')}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                                    >
                                        ✕
                                    </button>
                                )}
                            </div>

                            <div className="relative">
                                <select
                                    className="w-full px-4 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all appearance-none bg-white font-medium text-slate-800"
                                    value={targetSubjectId}
                                    onChange={(e) => setTargetSubjectId(e.target.value)}
                                    disabled={loadingSubjects || merging}
                                    required
                                >
                                    <option value="">-- Choose destination subject --</option>
                                    {availableTargets.map(sub => (
                                        <option key={sub.id} value={sub.id}>
                                            {sub.parent_id ? `↳ ${sub.name}` : `📁 ${sub.name}`}
                                        </option>
                                    ))}
                                </select>
                                <ChevronDown size={16} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                            </div>
                            <p className="text-[11px] text-slate-500 leading-normal pt-0.5">
                                All questions in <strong>{sourceSubject?.name}</strong> will be reassigned to the selected target subject.
                            </p>
                        </div>

                        {/* Options */}
                        <div className="pt-2">
                            <label className="flex items-start gap-2.5 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={deleteSource}
                                    onChange={(e) => setDeleteSource(e.target.checked)}
                                    className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                                />
                                <span className="text-xs text-slate-700 leading-normal">
                                    <strong>Delete source subject</strong> (<code>{sourceSubject?.name}</code>) after successfully moving questions to avoid duplicates.
                                </span>
                            </label>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex gap-3 justify-end pt-4 border-t border-slate-100 mt-2">
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={merging}
                                className="px-5 py-2.5 border border-slate-200 bg-white text-slate-700 rounded-xl text-sm font-medium hover:bg-slate-50 transition-colors shadow-xs cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={merging || !targetSubjectId}
                                className="px-5 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 transition-all shadow-md shadow-indigo-200 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            >
                                {merging ? (
                                    <>
                                        <Loader2 size={18} className="animate-spin" />
                                        <span>Merging Questions...</span>
                                    </>
                                ) : (
                                    <>
                                        <GitMerge size={17} />
                                        <span>Merge Subject</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
