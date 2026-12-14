import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
    Sparkles, X, Check, Search, AlertCircle, CheckCircle2,
    Loader2, ArrowRight, Folder, FolderOpen, ChevronRight,
    ChevronDown, CheckSquare, Square, MinusSquare, Layers, Plus, Trash2
} from 'lucide-react';
import { useSubjects } from '../context/SubjectContext';

export default function ClassifyFolderSubjectsModal({ isOpen, onClose, folderId, examId, totalQuestions, onComplete }) {
    const isExam = Boolean(examId);
    const entityLabel = isExam ? 'exam' : 'folder';
    const apiBase = isExam ? `/api/exams/${examId}/classify-subjects` : `/api/folders/${folderId}/classify-subjects`;

    const { subjects, fetchSubjects } = useSubjects();

    const [rules, setRules] = useState([{ rangeStart: 1, rangeEnd: totalQuestions || '', subjects: [] }]);
    const [activeRuleIdx, setActiveRuleIdx] = useState(0);
    const activeRule = rules[activeRuleIdx] || rules[0];
    const selectedSubjects = activeRule.subjects;
    const rangeStart = activeRule.rangeStart;
    const rangeEnd = activeRule.rangeEnd;

    const setSelectedSubjects = (updater) => {
        setRules(prev => prev.map((r, idx) => {
            if (idx !== activeRuleIdx) return r;
            const nextSubjects = typeof updater === 'function' ? updater(r.subjects) : updater;
            return { ...r, subjects: nextSubjects };
        }));
    };
    const setRangeStart = (val) => {
        setRules(prev => prev.map((r, idx) => idx === activeRuleIdx ? { ...r, rangeStart: val } : r));
    };
    const setRangeEnd = (val) => {
        setRules(prev => prev.map((r, idx) => idx === activeRuleIdx ? { ...r, rangeEnd: val } : r));
    };
    const addRangeRule = () => {
        const lastRule = rules[rules.length - 1];
        const lastEnd = Number(lastRule?.rangeEnd) || 100;
        const maxQ = stats.totalQuestions || 200;
        const nextStart = lastEnd < maxQ ? lastEnd + 1 : 1;
        const nextEnd = maxQ >= nextStart ? maxQ : nextStart;
        setRules(prev => [...prev, { rangeStart: nextStart, rangeEnd: nextEnd, subjects: [] }]);
        setActiveRuleIdx(rules.length);
    };
    const removeRangeRule = (idxToRemove) => {
        if (rules.length <= 1) return;
        setRules(prev => prev.filter((_, i) => i !== idxToRemove));
        setActiveRuleIdx(prev => (prev >= idxToRemove ? Math.max(0, prev - 1) : prev));
    };

    const [searchTerm, setSearchTerm] = useState('');
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [expandedParents, setExpandedParents] = useState(new Set());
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

    const dropdownRef = useRef(null);

    useEffect(() => {
        if (isOpen) {
            fetchSubjects();
            fetchFolderStats();
            setRules([{ rangeStart: 1, rangeEnd: totalQuestions || '', subjects: [] }]);
            setActiveRuleIdx(0);
            setIsCompleted(false);
            setBreakdown(null);
            setProgress(0);
            setProcessedCount(0);
            setError(null);
            setSearchTerm('');
            setIsDropdownOpen(false);
        }
    }, [isOpen, folderId, examId]);

    // Close dropdown on outside click
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setIsDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const fetchFolderStats = async () => {
        setIsLoadingStats(true);
        try {
            const res = await fetch(apiBase);
            if (res.ok) {
                const data = await res.json();
                if (data.success) {
                    setStats(data);
                    setOverwriteAll(data.unassignedCount === 0 || data.unassignedCount === data.totalQuestions);
                    setRules(prev => prev.map((r, idx) => idx === 0 && !r.rangeEnd ? { ...r, rangeStart: 1, rangeEnd: data.totalQuestions || '' } : r));
                }
            }
        } catch (e) {
            console.warn('Failed to load stats:', e);
        } finally {
            setIsLoadingStats(false);
        }
    };

    // Subject Map: ID -> subject object
    const subjectMap = useMemo(() => {
        const map = new Map();
        (subjects || []).forEach(s => map.set(s.id, s));
        return map;
    }, [subjects]);

    // Parent-child groupings
    const { parentSubjects, childrenByParentId, standaloneSubjects } = useMemo(() => {
        const childrenMap = new Map();
        const parents = [];
        const standalone = [];

        (subjects || []).forEach(s => {
            if (s.parent_id) {
                if (!childrenMap.has(s.parent_id)) {
                    childrenMap.set(s.parent_id, []);
                }
                childrenMap.get(s.parent_id).push(s);
            }
        });

        // Sort children inside each parent
        childrenMap.forEach(list => {
            list.sort((a, b) => a.name.localeCompare(b.name));
        });

        (subjects || []).forEach(s => {
            if (!s.parent_id) {
                const hasChildren = (childrenMap.get(s.id)?.length || 0) > 0;
                if (hasChildren) {
                    parents.push(s);
                } else {
                    standalone.push(s);
                }
            }
        });

        parents.sort((a, b) => a.name.localeCompare(b.name));
        standalone.sort((a, b) => a.name.localeCompare(b.name));

        return {
            parentSubjects: parents,
            childrenByParentId: childrenMap,
            standaloneSubjects: standalone
        };
    }, [subjects]);

    // Get all leaf descendant units (excluding intermediate container subjects)
    const getAllDescendants = (parentId) => {
        const result = [];
        const queue = [parentId];
        while (queue.length > 0) {
            const currId = queue.shift();
            const children = childrenByParentId.get(currId) || [];
            for (const child of children) {
                if (childrenByParentId.has(child.id)) {
                    queue.push(child.id);
                } else {
                    result.push(child);
                }
            }
        }
        return result;
    };

    // Toggle expand/collapse of parent in dropdown
    const toggleExpandParent = (parentId, e) => {
        if (e) e.stopPropagation();
        setExpandedParents(prev => {
            const next = new Set(prev);
            if (next.has(parentId)) {
                next.delete(parentId);
            } else {
                next.add(parentId);
            }
            return next;
        });
    };

    // Toggle single subject selection
    const toggleSingleSubject = (subj) => {
        setSelectedSubjects(prev => {
            const exists = prev.some(s => s.id === subj.id);
            if (exists) {
                return prev.filter(s => s.id !== subj.id);
            } else {
                return [...prev, subj];
            }
        });
    };

    // Select/Deselect parent subject: adds and shows ALL child subjects in it
    const toggleParentSubject = (parent) => {
        const children = getAllDescendants(parent.id);
        if (children.length === 0) {
            toggleSingleSubject(parent);
            return;
        }

        const allSelected = children.every(c => selectedSubjects.some(sel => sel.id === c.id));

        if (allSelected) {
            // Deselect all children of this parent
            const childIds = new Set(children.map(c => c.id));
            setSelectedSubjects(prev => prev.filter(s => !childIds.has(s.id)));
        } else {
            // Select ALL children of this parent & auto-expand parent to show them
            setSelectedSubjects(prev => {
                const existingIds = new Set(prev.map(p => p.id));
                const toAdd = children.filter(c => !existingIds.has(c.id));
                return [...prev, ...toAdd];
            });
            setExpandedParents(prev => new Set([...prev, parent.id]));
        }
    };

    // Remove single subject from selected
    const removeSubject = (id) => {
        setSelectedSubjects(prev => prev.filter(s => s.id !== id));
    };

    // Remove entire parent group from selected
    const removeParentGroup = (parentId) => {
        const children = getAllDescendants(parentId);
        const childIds = new Set([parentId, ...children.map(c => c.id)]);
        setSelectedSubjects(prev => prev.filter(s => !childIds.has(s.id)));
    };

    // Group selected subjects by their parent for clear hierarchical display
    const groupedSelectedSubjects = useMemo(() => {
        const groupsMap = new Map();
        const unparented = [];

        selectedSubjects.forEach(subj => {
            if (subj.parent_id && subjectMap.has(subj.parent_id)) {
                const parent = subjectMap.get(subj.parent_id);
                if (!groupsMap.has(parent.id)) {
                    groupsMap.set(parent.id, { parent, children: [] });
                }
                groupsMap.get(parent.id).children.push(subj);
            } else {
                unparented.push(subj);
            }
        });

        const groups = Array.from(groupsMap.values());
        groups.forEach(g => g.children.sort((a, b) => a.name.localeCompare(b.name)));
        groups.sort((a, b) => a.parent.name.localeCompare(b.parent.name));
        unparented.sort((a, b) => a.name.localeCompare(b.name));

        return { groups, unparented };
    }, [selectedSubjects, subjectMap]);

    // Filter tree based on search term
    const searchFilteredTree = useMemo(() => {
        const term = searchTerm.toLowerCase().trim();
        if (!term) {
            return {
                parents: parentSubjects,
                standalone: standaloneSubjects,
                childrenMap: childrenByParentId,
                autoExpanded: false
            };
        }

        const matchingParents = [];
        const matchingStandalone = [];
        const filteredChildrenMap = new Map();

        parentSubjects.forEach(parent => {
            const parentMatches = parent.name.toLowerCase().includes(term);
            const children = childrenByParentId.get(parent.id) || [];

            if (parentMatches) {
                matchingParents.push(parent);
                filteredChildrenMap.set(parent.id, children);
                children.forEach(c => {
                    const gcs = childrenByParentId.get(c.id) || [];
                    if (gcs.length > 0) filteredChildrenMap.set(c.id, gcs);
                });
            } else {
                const matchedChildren = [];
                children.forEach(c => {
                    const childMatches = c.name.toLowerCase().includes(term);
                    const gcs = childrenByParentId.get(c.id) || [];
                    const matchingGcs = gcs.filter(gc => gc.name.toLowerCase().includes(term));

                    if (childMatches) {
                        matchedChildren.push(c);
                        if (gcs.length > 0) filteredChildrenMap.set(c.id, gcs);
                    } else if (matchingGcs.length > 0) {
                        matchedChildren.push(c);
                        filteredChildrenMap.set(c.id, matchingGcs);
                    }
                });

                if (matchedChildren.length > 0) {
                    matchingParents.push(parent);
                    filteredChildrenMap.set(parent.id, matchedChildren);
                }
            }
        });

        standaloneSubjects.forEach(s => {
            if (s.name.toLowerCase().includes(term)) {
                matchingStandalone.push(s);
            }
        });

        return {
            parents: matchingParents,
            standalone: matchingStandalone,
            childrenMap: filteredChildrenMap,
            autoExpanded: true
        };
    }, [searchTerm, parentSubjects, standaloneSubjects, childrenByParentId]);

    const handleStartClassification = async () => {
        for (let rIdx = 0; rIdx < rules.length; rIdx++) {
            const rule = rules[rIdx];
            if (!rule.subjects || rule.subjects.length === 0) {
                setActiveRuleIdx(rIdx);
                setError(`Rule ${rIdx + 1}: Please select at least one candidate subject.`);
                return;
            }
            const s = Number(rule.rangeStart) || 1;
            const e = Number(rule.rangeEnd) || stats.totalQuestions;
            if (s < 1 || (e > 0 && s > e)) {
                setActiveRuleIdx(rIdx);
                setError(`Rule ${rIdx + 1}: Invalid question range ("From Q#" must be >= 1 and <= "To Q#").`);
                return;
            }
        }

        setIsProcessing(true);
        setError(null);
        setProgress(0);
        setProcessedCount(0);
        setCurrentStatus('Fetching target questions for all range rules...');

        try {
            // 1. Get targets for each rule
            const ruleJobs = [];
            let grandTotal = 0;

            for (let rIdx = 0; rIdx < rules.length; rIdx++) {
                const rule = rules[rIdx];
                const parsedStart = Number(rule.rangeStart) || 1;
                const parsedEnd = Number(rule.rangeEnd) || stats.totalQuestions;

                const targetRes = await fetch(apiBase, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'get_targets',
                        overwriteAll,
                        rangeStart: parsedStart,
                        rangeEnd: parsedEnd || undefined
                    })
                });

                if (!targetRes.ok) throw new Error(`Rule ${rIdx + 1}: Failed to retrieve target questions`);
                const targetData = await targetRes.json();
                const targetIds = targetData.questionIds || [];
                ruleJobs.push({
                    ruleNum: rIdx + 1,
                    rangeLabel: `Q${parsedStart}–${parsedEnd || stats.totalQuestions}`,
                    targetIds,
                    subjectIds: rule.subjects.map(s => s.id)
                });
                grandTotal += targetIds.length;
            }

            if (grandTotal === 0) {
                setError(overwriteAll
                    ? `No questions found in the selected range(s).`
                    : `All questions in the selected range(s) are already tagged! Toggle "Reclassify all" to re-tag them.`
                );
                setIsProcessing(false);
                return;
            }

            setTotalToProcess(grandTotal);
            const BATCH_SIZE = 15;
            const countsBySubject = {};
            let globalCompleted = 0;

            // 2. Process each rule sequentially
            for (const job of ruleJobs) {
                for (let i = 0; i < job.targetIds.length; i += BATCH_SIZE) {
                    const batchIds = job.targetIds.slice(i, i + BATCH_SIZE);
                    const currentBatchNum = Math.floor(i / BATCH_SIZE) + 1;
                    const totalBatches = Math.ceil(job.targetIds.length / BATCH_SIZE);
                    const prefix = ruleJobs.length > 1 ? `Rule ${job.ruleNum}/${ruleJobs.length} (${job.rangeLabel}): ` : '';

                    setCurrentStatus(`${prefix}Classifying ${i + 1}–${Math.min(i + BATCH_SIZE, job.targetIds.length)} of ${job.targetIds.length} (Batch ${currentBatchNum}/${totalBatches})...`);

                    const batchRes = await fetch(apiBase, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            action: 'classify_batch',
                            questionIds: batchIds,
                            subjectIds: job.subjectIds
                        })
                    });

                    if (!batchRes.ok) {
                        const errJson = await batchRes.json().catch(() => ({}));
                        throw new Error(errJson.error || `${prefix}Batch ${currentBatchNum} failed`);
                    }

                    const batchResult = await batchRes.json();
                    if (batchResult.results) {
                        batchResult.results.forEach(r => {
                            countsBySubject[r.subject_name] = (countsBySubject[r.subject_name] || 0) + 1;
                        });
                    }

                    globalCompleted += batchIds.length;
                    setProcessedCount(globalCompleted);
                    setProgress(Math.round((globalCompleted / grandTotal) * 100));
                }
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
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-indigo-50/70 to-purple-50/70">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
                            <Sparkles size={18} />
                        </div>
                        <div>
                            <h3 className="text-base sm:text-lg font-bold text-slate-900">AI Subject Classifier</h3>
                            <p className="text-xs text-slate-500">Automatically classify MCQs into your chosen syllabus subjects</p>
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
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                                        Candidate Subjects ({selectedSubjects.length} selected)
                                    </label>
                                    {selectedSubjects.length > 0 && !isProcessing && (
                                        <button
                                            type="button"
                                            onClick={() => setSelectedSubjects([])}
                                            className="text-[11px] text-red-600 hover:text-red-700 font-medium cursor-pointer"
                                        >
                                            Clear all ({selectedSubjects.length})
                                        </button>
                                    )}
                                </div>
                                <p className="text-xs text-slate-500 mb-2.5">
                                    The AI will classify questions <span className="font-semibold text-slate-700">strictly within</span> the subjects you select below:
                                </p>

                                {/* Grouped Selected Subjects View */}
                                {selectedSubjects.length > 0 && (
                                    <div className="space-y-2 mb-3 max-h-48 overflow-y-auto pr-1">
                                        {/* Parent Groups */}
                                        {groupedSelectedSubjects.groups.map(({ parent, children }) => {
                                            const totalParentChildren = (childrenByParentId.get(parent.id) || []).length;
                                            return (
                                                <div
                                                    key={parent.id}
                                                    className="bg-indigo-50/40 border border-indigo-200/80 rounded-xl p-2.5 shadow-xs"
                                                >
                                                    <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-indigo-100">
                                                        <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-950 truncate">
                                                            <Folder size={14} className="text-indigo-600 shrink-0" />
                                                            <span className="truncate">{parent.name}</span>
                                                            <span className="text-[10px] font-semibold px-1.5 py-0.2 bg-indigo-100 text-indigo-700 rounded-full shrink-0">
                                                                {children.length} of {totalParentChildren} units
                                                            </span>
                                                        </div>
                                                        {!isProcessing && (
                                                            <button
                                                                type="button"
                                                                onClick={() => removeParentGroup(parent.id)}
                                                                className="text-[10px] text-slate-400 hover:text-red-600 font-medium flex items-center gap-0.5 cursor-pointer"
                                                                title="Remove all units from this subject"
                                                            >
                                                                <X size={12} />
                                                                <span>Remove all</span>
                                                            </button>
                                                        )}
                                                    </div>

                                                    {/* Child Chips */}
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {children.map(c => (
                                                            <span
                                                                key={c.id}
                                                                className="inline-flex items-center gap-1 px-2 py-0.5 bg-white text-indigo-800 text-[11px] font-medium rounded-md border border-indigo-200/80 shadow-xs"
                                                            >
                                                                <span className="truncate max-w-[260px]" title={c.name}>{c.name}</span>
                                                                {!isProcessing && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => removeSubject(c.id)}
                                                                        className="hover:text-red-600 cursor-pointer p-0.5"
                                                                        title="Remove"
                                                                    >
                                                                        <X size={11} />
                                                                    </button>
                                                                )}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </div>
                                            );
                                        })}

                                        {/* Unparented / Standalone Subjects */}
                                        {groupedSelectedSubjects.unparented.length > 0 && (
                                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                                                <div className="text-[11px] font-semibold text-slate-600 mb-1.5 flex items-center gap-1">
                                                    <Layers size={13} className="text-slate-500" />
                                                    <span>Standalone Subjects</span>
                                                </div>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {groupedSelectedSubjects.unparented.map(subj => (
                                                        <span
                                                            key={subj.id}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-white text-slate-700 text-xs font-medium rounded-md border border-slate-200 shadow-xs"
                                                        >
                                                            <span>{subj.name}</span>
                                                            {!isProcessing && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => removeSubject(subj.id)}
                                                                    className="hover:text-red-600 cursor-pointer p-0.5"
                                                                    title="Remove"
                                                                >
                                                                    <X size={11} />
                                                                </button>
                                                            )}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Search & Tree Dropdown */}
                                {!isProcessing && (
                                    <div className="relative" ref={dropdownRef}>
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
                                                placeholder="Search parent subject (e.g. Assistant Environmental, Civil) or unit..."
                                                className="w-full pl-9 pr-4 py-2 bg-white border border-slate-300 rounded-lg text-xs sm:text-sm text-slate-800 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none"
                                            />
                                        </div>

                                        {isDropdownOpen && (
                                            <div className="absolute z-30 top-full mt-1.5 left-0 right-0 max-h-72 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl divide-y divide-slate-100">
                                                {/* Parent Subjects Section */}
                                                {searchFilteredTree.parents.length > 0 && (
                                                    <div>
                                                        <div className="px-3 py-1.5 bg-slate-50 text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                                                            <span>Parent Subjects (Click to add all child units)</span>
                                                            <span>{searchFilteredTree.parents.length} found</span>
                                                        </div>
                                                        {searchFilteredTree.parents.map(parent => {
                                                            const children = searchFilteredTree.childrenMap.get(parent.id) || [];
                                                            const isExpanded = searchFilteredTree.autoExpanded || expandedParents.has(parent.id);

                                                            // Check how many of its children are selected
                                                            const allDescendants = getAllDescendants(parent.id);
                                                            const selectedChildrenCount = allDescendants.filter(c =>
                                                                selectedSubjects.some(sel => sel.id === c.id)
                                                            ).length;
                                                            const isAllSelected = allDescendants.length > 0 && selectedChildrenCount === allDescendants.length;
                                                            const isPartiallySelected = selectedChildrenCount > 0 && !isAllSelected;

                                                            return (
                                                                <div key={parent.id} className="border-b border-slate-100 last:border-0">
                                                                    {/* Parent Row */}
                                                                    <div
                                                                        onClick={() => toggleParentSubject(parent)}
                                                                        className={`w-full px-3 py-2 text-left text-xs sm:text-sm flex items-center justify-between cursor-pointer transition-colors ${
                                                                            isAllSelected
                                                                                ? 'bg-indigo-50/70 text-indigo-900 font-semibold'
                                                                                : 'hover:bg-slate-50 text-slate-800'
                                                                        }`}
                                                                    >
                                                                        <div className="flex items-center gap-2 min-w-0 pr-2">
                                                                            {/* Expand Toggle */}
                                                                            {children.length > 0 && (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={(e) => toggleExpandParent(parent.id, e)}
                                                                                    className="p-1 text-slate-400 hover:text-indigo-600 rounded hover:bg-white/80 cursor-pointer"
                                                                                    title={isExpanded ? 'Collapse' : 'Expand to see all units'}
                                                                                >
                                                                                    {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                                                                </button>
                                                                            )}

                                                                            {/* Checkbox Icon */}
                                                                            <span className="shrink-0 text-indigo-600">
                                                                                {isAllSelected ? (
                                                                                    <CheckSquare size={16} />
                                                                                ) : isPartiallySelected ? (
                                                                                    <MinusSquare size={16} className="text-indigo-500" />
                                                                                ) : (
                                                                                    <Square size={16} className="text-slate-300" />
                                                                                )}
                                                                            </span>

                                                                            <Folder size={15} className="text-indigo-500 shrink-0" />
                                                                            <span className="truncate font-semibold">{parent.name}</span>
                                                                        </div>

                                                                        {/* Right Action Badge */}
                                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                                            <span className="text-[11px] px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full font-medium">
                                                                                {allDescendants.length} units
                                                                            </span>
                                                                            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                                                                isAllSelected
                                                                                    ? 'bg-emerald-100 text-emerald-800'
                                                                                    : isPartiallySelected
                                                                                    ? 'bg-indigo-100 text-indigo-800'
                                                                                    : 'bg-indigo-600 text-white hover:bg-indigo-700'
                                                                            }`}>
                                                                                {isAllSelected
                                                                                    ? '✓ All Selected'
                                                                                    : isPartiallySelected
                                                                                    ? `${selectedChildrenCount}/${allDescendants.length}`
                                                                                    : `+ Add All (${allDescendants.length})`}
                                                                            </span>
                                                                        </div>
                                                                    </div>

                                                                    {/* Child Subjects (Indented) */}
                                                                    {isExpanded && children.length > 0 && (
                                                                        <div className="bg-slate-50/70 pl-8 pr-3 py-1 space-y-0.5 border-t border-slate-100">
                                                                            {children.map(child => {
                                                                                const isChildSelected = selectedSubjects.some(s => s.id === child.id);
                                                                                const grandchildren = searchFilteredTree.childrenMap.get(child.id) || [];
                                                                                const isChildExpanded = searchFilteredTree.autoExpanded || expandedParents.has(child.id);
                                                                                const selectedGcCount = grandchildren.filter(gc => selectedSubjects.some(s => s.id === gc.id)).length;
                                                                                const allGcSelected = grandchildren.length > 0 && selectedGcCount === grandchildren.length;

                                                                                return (
                                                                                    <div key={child.id}>
                                                                                        <div
                                                                                            onClick={(e) => {
                                                                                                e.stopPropagation();
                                                                                                toggleSingleSubject(child);
                                                                                            }}
                                                                                            className={`py-1.5 px-2.5 rounded-lg text-xs flex items-center justify-between cursor-pointer transition-colors ${
                                                                                                isChildSelected
                                                                                                    ? 'bg-white text-indigo-900 font-medium shadow-xs border border-indigo-200/60'
                                                                                                    : 'hover:bg-white/80 text-slate-600'
                                                                                            }`}
                                                                                        >
                                                                                            <div className="flex items-center gap-1.5 min-w-0 pr-2">
                                                                                                {grandchildren.length > 0 ? (
                                                                                                    <button
                                                                                                        type="button"
                                                                                                        onClick={(e) => toggleExpandParent(child.id, e)}
                                                                                                        className="p-0.5 text-slate-400 hover:text-indigo-600 rounded hover:bg-white cursor-pointer"
                                                                                                        title={isChildExpanded ? 'Collapse topics' : 'Expand child topics'}
                                                                                                    >
                                                                                                        {isChildExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                                                                                    </button>
                                                                                                ) : (
                                                                                                    <span className="text-slate-400 pl-1">↳</span>
                                                                                                )}
                                                                                                <span className="text-indigo-600 shrink-0">
                                                                                                    {isChildSelected ? <CheckSquare size={14} /> : <Square size={14} className="text-slate-300" />}
                                                                                                </span>
                                                                                                <span className="truncate">{child.name}</span>
                                                                                            </div>
                                                                                            <div className="flex items-center gap-1.5 shrink-0">
                                                                                                {grandchildren.length > 0 && (
                                                                                                    <button
                                                                                                        type="button"
                                                                                                        onClick={(e) => {
                                                                                                            e.stopPropagation();
                                                                                                            toggleParentSubject(child);
                                                                                                        }}
                                                                                                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                                                                                            allGcSelected
                                                                                                                ? 'bg-emerald-100 text-emerald-800'
                                                                                                                : selectedGcCount > 0
                                                                                                                ? 'bg-indigo-100 text-indigo-800'
                                                                                                                : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200'
                                                                                                        }`}
                                                                                                    >
                                                                                                        {allGcSelected
                                                                                                            ? `✓ ${grandchildren.length} topics`
                                                                                                            : selectedGcCount > 0
                                                                                                            ? `${selectedGcCount}/${grandchildren.length} topics`
                                                                                                            : `+ Add ${grandchildren.length} topics`}
                                                                                                    </button>
                                                                                                )}
                                                                                                <span className="text-[10px] text-slate-400">ID #{child.id}</span>
                                                                                            </div>
                                                                                        </div>

                                                                                        {/* 3rd-level Child Topics */}
                                                                                        {isChildExpanded && grandchildren.length > 0 && (
                                                                                            <div className="pl-7 pr-1 py-0.5 space-y-0.5">
                                                                                                {grandchildren.map(gc => {
                                                                                                    const isGcSelected = selectedSubjects.some(s => s.id === gc.id);
                                                                                                    return (
                                                                                                        <div
                                                                                                            key={gc.id}
                                                                                                            onClick={(e) => {
                                                                                                                e.stopPropagation();
                                                                                                                toggleSingleSubject(gc);
                                                                                                            }}
                                                                                                            className={`py-1 px-2 rounded-md text-[11px] flex items-center justify-between cursor-pointer transition-colors ${
                                                                                                                isGcSelected
                                                                                                                    ? 'bg-white text-indigo-900 font-medium border border-indigo-200/60'
                                                                                                                    : 'hover:bg-white/80 text-slate-600'
                                                                                                            }`}
                                                                                                        >
                                                                                                            <div className="flex items-center gap-1.5 min-w-0 pr-2">
                                                                                                                <span className="text-slate-300">↳</span>
                                                                                                                <span className="text-indigo-600 shrink-0">
                                                                                                                    {isGcSelected ? <CheckSquare size={13} /> : <Square size={13} className="text-slate-300" />}
                                                                                                                </span>
                                                                                                                <span className="truncate">{gc.name}</span>
                                                                                                            </div>
                                                                                                            <span className="text-[10px] text-slate-400 shrink-0">ID #{gc.id}</span>
                                                                                                        </div>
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
                                                        })}
                                                    </div>
                                                )}

                                                {/* Standalone Subjects Section */}
                                                {searchFilteredTree.standalone.length > 0 && (
                                                    <div>
                                                        <div className="px-3 py-1.5 bg-slate-50 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                                            Standalone Subjects
                                                        </div>
                                                        {searchFilteredTree.standalone.slice(0, 30).map(s => {
                                                            const isSelected = selectedSubjects.some(sel => sel.id === s.id);
                                                            return (
                                                                <button
                                                                    key={s.id}
                                                                    type="button"
                                                                    onClick={() => toggleSingleSubject(s)}
                                                                    className={`w-full px-3 py-2 text-left text-xs sm:text-sm flex items-center justify-between border-b border-slate-100 last:border-0 cursor-pointer transition-colors ${
                                                                        isSelected ? 'bg-indigo-50/70 text-indigo-900 font-semibold' : 'hover:bg-slate-50 text-slate-700'
                                                                    }`}
                                                                >
                                                                    <div className="flex items-center gap-2">
                                                                        <span className="text-indigo-600 shrink-0">
                                                                            {isSelected ? <CheckSquare size={15} /> : <Square size={15} className="text-slate-300" />}
                                                                        </span>
                                                                        <span>{s.name}</span>
                                                                    </div>
                                                                    <span className="text-[10px] text-slate-400">ID #{s.id}</span>
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                )}

                                                {searchFilteredTree.parents.length === 0 && searchFilteredTree.standalone.length === 0 && (
                                                    <div className="p-4 text-xs text-slate-400 text-center">
                                                        No subjects found matching "{searchTerm}"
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
                                                Reclassify <strong>all questions</strong> in this {entityLabel} ({stats.totalQuestions})
                                            </span>
                                        </label>
                                    </div>

                                    {/* Multi-Range Rules */}
                                    <div className="pt-2 border-t border-slate-200/80 space-y-2">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-semibold text-slate-700">
                                                Range Rules ({rules.length}):
                                            </span>
                                            <button
                                                type="button"
                                                onClick={addRangeRule}
                                                className="px-2.5 py-1 text-[11px] font-semibold rounded-md bg-indigo-600 text-white hover:bg-indigo-700 flex items-center gap-1 cursor-pointer"
                                            >
                                                <Plus size={12} /> Add Range Rule
                                            </button>
                                        </div>

                                        {rules.length > 1 && (
                                            <div className="flex flex-wrap gap-1.5">
                                                {rules.map((r, idx) => (
                                                    <div
                                                        key={idx}
                                                        onClick={() => setActiveRuleIdx(idx)}
                                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1.5 cursor-pointer border transition-colors ${idx === activeRuleIdx
                                                            ? 'bg-indigo-600 text-white border-indigo-600'
                                                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                                        }`}
                                                    >
                                                        <span>
                                                            Rule {idx + 1}: Q{r.rangeStart || 1}–{r.rangeEnd || stats.totalQuestions} ({r.subjects.length} subj)
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={(e) => { e.stopPropagation(); removeRangeRule(idx); }}
                                                            className="opacity-75 hover:opacity-100"
                                                            title="Remove rule"
                                                        >
                                                            <Trash2 size={11} />
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs text-slate-600">
                                                    {rules.length > 1 ? `Rule ${activeRuleIdx + 1} Range:` : 'Question Range:'}
                                                </span>
                                                <input
                                                    type="number"
                                                    min={1}
                                                    max={stats.totalQuestions || undefined}
                                                    value={rangeStart}
                                                    onChange={(e) => setRangeStart(e.target.value)}
                                                    className="w-16 px-2 py-1 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                                    aria-label="From question number"
                                                />
                                                <span className="text-xs text-slate-500">to</span>
                                                <input
                                                    type="number"
                                                    min={1}
                                                    max={stats.totalQuestions || undefined}
                                                    value={rangeEnd}
                                                    onChange={(e) => setRangeEnd(e.target.value)}
                                                    className="w-16 px-2 py-1 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                                    aria-label="To question number"
                                                />
                                            </div>
                                            {stats.totalQuestions >= 200 && (
                                                <div className="flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => { setRangeStart(1); setRangeEnd(100); }}
                                                        className="px-2 py-0.5 text-[11px] font-medium rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200"
                                                    >
                                                        1–100
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => { setRangeStart(101); setRangeEnd(200); }}
                                                        className="px-2 py-0.5 text-[11px] font-medium rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200"
                                                    >
                                                        101–200
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => { setRangeStart(1); setRangeEnd(stats.totalQuestions); }}
                                                        className="px-2 py-0.5 text-[11px] font-medium rounded bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200"
                                                    >
                                                        All
                                                    </button>
                                                </div>
                                            )}
                                        </div>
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
                                disabled={isProcessing || rules.some(r => r.subjects.length === 0)}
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
                                        <span>
                                            {rules.length > 1
                                                ? `Start Classification (${rules.length} rules)`
                                                : `Start Classification (${selectedSubjects.length} subjects)`}
                                        </span>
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
