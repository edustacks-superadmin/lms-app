import React, { useState, useEffect, useMemo } from 'react';
import { Sparkles, X, Check, Search, AlertCircle, CheckCircle2, Loader2, ArrowRight } from 'lucide-react';
import { useSubjects } from '../context/SubjectContext';

export default function ClassifyFolderSubjectsModal({ isOpen, onClose, folderId, totalQuestions, onComplete }) {
    const { subjects, fetchSubjects } = useSubjects();

    const [selectedSubjects, setSelectedSubjects] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [overwriteAll, setOverwriteAll] = useState(true);

    const [stats, setStats] = useState({ totalQuestions: totalQuestions || 0, unassignedCount: 0, assignedCount: 0 });
    const [isLoadingStats, setIsLoadingStats] = useState(false);

    // Processing state
    const [isProcessing, setIsProcessing] = useState(false);
    const [progress, setProgress] = useState(0);
    const [processedCount, setProcessedCount] = useState(0);
    const [totalToProcess, setTotalToProcess] = useState(0);
    const [currentStatus, setCurrentStatus] = useState('');
    const [error, setError] = useState(null);

    // Results state
    const [breakdown, setBreakdown] = useState(null);
    const [isCompleted, setIsCompleted] = useState(false);

    useEffect(() => {
        if (isOpen) {
            fetchSubjects();
            fetchFolderStats();
            setIsCompleted(false);
            setBreakdown(null);
            setProgress(0);
            setProcessedCount(0);
            setError(null);
        }
    }, [isOpen, folderId]);

    const fetchFolderStats = async () => {
        setIsLoadingStats(true);
        try {
            const res = await fetch(`/api/folders/${folderId}/classify-subjects`);
            if (res.ok) {
                const data = await res.json();
                if (data.success) {
                    setStats(data);
                    // Default overwriteAll to true if all are already assigned, false if many unassigned
                    setOverwriteAll(data.unassignedCount === 0 || data.unassignedCount === data.totalQuestions);
                }
            }
        } catch (e) {
            console.warn('Failed to load stats:', e);
        } finally {
            setIsLoadingStats(false);
        }
    };

    const filteredSubjects = useMemo(() => {
        if (!subjects) return [];
        const term = searchTerm.toLowerCase().trim();
        return subjects.filter(s => {
            const isAlreadySelected = selectedSubjects.some(sel => sel.id === s.id);
            if (isAlreadySelected) return false;
            if (!term) return true;
            return s.name.toLowerCase().includes(term);
        }).slice(0, 50); // limit to top 50 in dropdown
    }, [subjects, searchTerm, selectedSubjects]);

    const toggleSubject = (subj) => {
        if (selectedSubjects.some(s => s.id === subj.id)) {
            setSelectedSubjects(prev => prev.filter(s => s.id !== subj.id));
        } else {
            setSelectedSubjects(prev => [...prev, subj]);
            setSearchTerm('');
            setIsDropdownOpen(false);
        }
    };

    const removeSubject = (id) => {
        setSelectedSubjects(prev => prev.filter(s => s.id !== id));
    };

    const handleStartClassification = async () => {
        if (selectedSubjects.length === 0) {
            setError('Please select at least one candidate subject.');
            return;
        }

        setIsProcessing(true);
        setError(null);
        setProgress(0);
        setProcessedCount(0);
        setCurrentStatus('Fetching target questions...');

        try {
            // 1. Get targets
            const targetRes = await fetch(`/api/folders/${folderId}/classify-subjects`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'get_targets',
                    overwriteAll
                })
            });

            if (!targetRes.ok) throw new Error('Failed to retrieve target questions');
            const targetData = await targetRes.json();
            const targetIds = targetData.questionIds || [];

            if (targetIds.length === 0) {
                setError(overwriteAll
                    ? 'No questions found in this folder.'
                    : 'All questions in this folder are already tagged! Toggle "Reclassify all" to re-tag them.'
                );
                setIsProcessing(false);
                return;
            }

            setTotalToProcess(targetIds.length);
            const BATCH_SIZE = 15;
            const subjectIds = selectedSubjects.map(s => s.id);
            const countsBySubject = {};

            // 2. Process in batches
            for (let i = 0; i < targetIds.length; i += BATCH_SIZE) {
                const batchIds = targetIds.slice(i, i + BATCH_SIZE);
                const currentBatchNum = Math.floor(i / BATCH_SIZE) + 1;
                const totalBatches = Math.ceil(targetIds.length / BATCH_SIZE);

                setCurrentStatus(`Classifying questions ${i + 1}–${Math.min(i + BATCH_SIZE, targetIds.length)} of ${targetIds.length} (Batch ${currentBatchNum}/${totalBatches})...`);

                const batchRes = await fetch(`/api/folders/${folderId}/classify-subjects`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'classify_batch',
                        questionIds: batchIds,
                        subjectIds
                    })
                });

                if (!batchRes.ok) {
                    const errJson = await batchRes.json().catch(() => ({}));
                    throw new Error(errJson.error || `Batch ${currentBatchNum} failed`);
                }

                const batchResult = await batchRes.json();
                if (batchResult.results) {
                    batchResult.results.forEach(r => {
                        countsBySubject[r.subject_name] = (countsBySubject[r.subject_name] || 0) + 1;
                    });
                }

                const completed = Math.min(i + BATCH_SIZE, targetIds.length);
                setProcessedCount(completed);
                setProgress(Math.round((completed / targetIds.length) * 100));
            }

            // 3. Complete
            setBreakdown(countsBySubject);
            setIsCompleted(true);
            setCurrentStatus('Classification complete!');
        } catch (err) {
            console.error('Classification error:', err);
            setError(err.message || 'An error occurred during classification');
        } finally {
            setIsProcessing(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-indigo-50/60 to-purple-50/60">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
                            <Sparkles size={18} />
                        </div>
                        <div>
                            <h3 className="text-base sm:text-lg font-bold text-slate-900">AI Subject Classifier</h3>
                            <p className="text-xs text-slate-500">Automatically classify MCQs into your chosen subjects</p>
                        </div>
                    </div>
                    {!isProcessing && (
                        <button
                            onClick={onClose}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                            <X size={18} />
                        </button>
                    )}
                </div>

                {/* Body */}
                <div className="p-5 overflow-y-auto space-y-4 flex-1">
                    {/* Folder Quick Stats */}
                    <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-2.5 flex items-center justify-between">
                            <span className="text-slate-600">Total in Folder</span>
                            <span className="font-bold text-slate-900">{stats.totalQuestions} MCQs</span>
                        </div>
                        <div className="bg-amber-50/60 border border-amber-200/60 rounded-lg p-2.5 flex items-center justify-between">
                            <span className="text-amber-800">Unassigned</span>
                            <span className="font-bold text-amber-900">{stats.unassignedCount} MCQs</span>
                        </div>
                    </div>

                    {!isCompleted ? (
                        <>
                            {/* Candidate Subjects Selector */}
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                                    Candidate Subjects ({selectedSubjects.length} selected)
                                </label>
                                <p className="text-xs text-slate-500 mb-2">
                                    The AI will classify questions <span className="font-semibold text-slate-700">strictly within</span> the subjects you select below:
                                </p>

                                {/* Selected Subject Chips */}
                                {selectedSubjects.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 mb-2.5 p-2 bg-slate-50 rounded-lg border border-slate-200/60 max-h-32 overflow-y-auto">
                                        {selectedSubjects.map(subj => (
                                            <span
                                                key={subj.id}
                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white text-indigo-700 text-xs font-medium rounded-md border border-indigo-200 shadow-xs"
                                            >
                                                <span>{subj.name}</span>
                                                {!isProcessing && (
                                                    <button
                                                        type="button"
                                                        onClick={() => removeSubject(subj.id)}
                                                        className="hover:text-red-600 cursor-pointer"
                                                    >
                                                        <X size={13} />
                                                    </button>
                                                )}
                                            </span>
                                        ))}
                                        {!isProcessing && (
                                            <button
                                                type="button"
                                                onClick={() => setSelectedSubjects([])}
                                                className="text-[11px] text-slate-500 hover:text-red-600 self-center px-1.5 cursor-pointer underline"
                                            >
                                                Clear all
                                            </button>
                                        )}
                                    </div>
                                )}

                                {/* Search & Dropdown */}
                                {!isProcessing && (
                                    <div className="relative">
                                        <div className="relative">
                                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                                            <input
                                                type="text"
                                                value={searchTerm}
                                                onChange={(e) => {
                                                    setSearchTerm(e.target.value);
                                                    setIsDropdownOpen(true);
                                                }}
                                                onFocus={() => setIsDropdownOpen(true)}
                                                placeholder="Search & add subjects (e.g. Surveying, Fluid, SOM)..."
                                                className="w-full pl-9 pr-4 py-2 bg-white border border-slate-300 rounded-lg text-xs sm:text-sm text-slate-800 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none"
                                            />
                                        </div>

                                        {isDropdownOpen && (
                                            <div className="absolute z-20 top-full mt-1 left-0 right-0 max-h-48 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg">
                                                {filteredSubjects.length > 0 ? (
                                                    filteredSubjects.map(s => (
                                                        <button
                                                            key={s.id}
                                                            type="button"
                                                            onClick={() => toggleSubject(s)}
                                                            className="w-full px-3 py-2 text-left text-xs sm:text-sm text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center justify-between border-b border-slate-100 last:border-0 cursor-pointer transition-colors"
                                                        >
                                                            <span>{s.name}</span>
                                                            <span className="text-[10px] text-slate-400">ID #{s.id}</span>
                                                        </button>
                                                    ))
                                                ) : (
                                                    <div className="p-3 text-xs text-slate-400 text-center">
                                                        {searchTerm ? 'No matching subjects found' : 'No more subjects'}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Classification Scope Toggle */}
                            {!isProcessing && (
                                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-2">
                                    <span className="text-xs font-semibold text-slate-700">Classification Scope:</span>
                                    <div className="space-y-1.5">
                                        <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700">
                                            <input
                                                type="radio"
                                                name="scope"
                                                checked={!overwriteAll}
                                                onChange={() => setOverwriteAll(false)}
                                                className="text-indigo-600 focus:ring-indigo-500"
                                            />
                                            <span>
                                                Only classify <strong>unassigned / untagged</strong> questions ({stats.unassignedCount})
                                            </span>
                                        </label>
                                        <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700">
                                            <input
                                                type="radio"
                                                name="scope"
                                                checked={overwriteAll}
                                                onChange={() => setOverwriteAll(true)}
                                                className="text-indigo-600 focus:ring-indigo-500"
                                            />
                                            <span>
                                                Reclassify <strong>all questions</strong> in this folder ({stats.totalQuestions})
                                            </span>
                                        </label>
                                    </div>
                                </div>
                            )}

                            {/* Progress Bar (when processing) */}
                            {isProcessing && (
                                <div className="space-y-2.5 p-4 bg-indigo-50/50 rounded-xl border border-indigo-100">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="font-semibold text-indigo-900 flex items-center gap-1.5">
                                            <Loader2 size={14} className="animate-spin text-indigo-600" />
                                            {currentStatus}
                                        </span>
                                        <span className="font-bold text-indigo-700">{progress}%</span>
                                    </div>

                                    <div className="w-full h-2.5 bg-indigo-100 rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-gradient-to-r from-indigo-500 to-purple-600 rounded-full transition-all duration-300 ease-out"
                                            style={{ width: `${progress}%` }}
                                        />
                                    </div>

                                    <p className="text-[11px] text-slate-500 text-center">
                                        {processedCount} of {totalToProcess} questions classified
                                    </p>
                                </div>
                            )}

                            {/* Error Alert */}
                            {error && (
                                <div className="p-3 bg-red-50 text-red-700 rounded-lg text-xs flex items-center gap-2 border border-red-200">
                                    <AlertCircle size={16} className="shrink-0" />
                                    <span>{error}</span>
                                </div>
                            )}
                        </>
                    ) : (
                        /* Completion View */
                        <div className="py-2 space-y-4">
                            <div className="text-center space-y-1">
                                <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-2">
                                    <CheckCircle2 size={28} />
                                </div>
                                <h4 className="text-base font-bold text-slate-900">Classification Complete!</h4>
                                <p className="text-xs text-slate-500">
                                    Successfully mapped {processedCount} questions into your selected subjects.
                                </p>
                            </div>

                            {/* Breakdown table/chips */}
                            {breakdown && Object.keys(breakdown).length > 0 && (
                                <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/60">
                                    <h5 className="text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                                        Subject Distribution
                                    </h5>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {Object.entries(breakdown).map(([name, count]) => (
                                            <div
                                                key={name}
                                                className="bg-white p-2.5 rounded-lg border border-slate-200 flex items-center justify-between text-xs shadow-xs"
                                            >
                                                <span className="font-medium text-slate-800 truncate mr-2" title={name}>{name}</span>
                                                <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 font-bold rounded-full text-[11px]">
                                                    {count} MCQs
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer Actions */}
                <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/60 flex items-center justify-end gap-2">
                    {!isCompleted ? (
                        <>
                            <button
                                type="button"
                                disabled={isProcessing}
                                onClick={onClose}
                                className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={isProcessing || selectedSubjects.length === 0}
                                onClick={handleStartClassification}
                                className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold rounded-lg shadow-sm shadow-indigo-500/20 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {isProcessing ? (
                                    <>
                                        <Loader2 size={15} className="animate-spin" />
                                        <span>Classifying...</span>
                                    </>
                                ) : (
                                    <>
                                        <Sparkles size={15} />
                                        <span>Start Classification</span>
                                    </>
                                )}
                            </button>
                        </>
                    ) : (
                        <button
                            type="button"
                            onClick={() => {
                                onComplete?.();
                                onClose();
                            }}
                            className="flex items-center gap-1.5 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold rounded-lg shadow-sm transition-all cursor-pointer"
                        >
                            <span>Done & Refresh Questions</span>
                            <ArrowRight size={14} />
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
