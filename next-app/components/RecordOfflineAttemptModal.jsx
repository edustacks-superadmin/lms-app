'use client';

import React, { useState, useEffect } from 'react';
import { X, Search, Check, AlertCircle, Calendar, Award, User, BookOpen, Layers, Plus, Trash2 } from 'lucide-react';

export default function RecordOfflineAttemptModal({
    isOpen,
    onClose,
    initialExam = null,
    initialMember = null,
    onSuccess
}) {
    const [mode, setMode] = useState('single'); // 'single' | 'batch'
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    // Student selection
    const [selectedMember, setSelectedMember] = useState(initialMember);
    const [memberSearch, setMemberSearch] = useState('');
    const [memberResults, setMemberResults] = useState([]);
    const [searchingMembers, setSearchingMembers] = useState(false);

    // Exam selection (Single mode)
    const [selectedExam, setSelectedExam] = useState(initialExam);
    const [examSearch, setExamSearch] = useState('');
    const [examResults, setExamResults] = useState([]);
    const [searchingExams, setSearchingExams] = useState(false);

    // Common fields
    const [testDate, setTestDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [notes, setNotes] = useState('');

    // Single mode fields
    const [singleScore, setSingleScore] = useState('');
    const [singleTotalMarks, setSingleTotalMarks] = useState('');

    // Batch mode: list of tests to record
    const [batchItems, setBatchItems] = useState([
        { examId: '', examTitle: '', totalMarks: 300, score: '' }
    ]);

    // Reset when modal opens/changes
    useEffect(() => {
        if (isOpen) {
            setError('');
            setSuccessMsg('');
            if (initialMember) setSelectedMember(initialMember);
            if (initialExam) {
                setSelectedExam(initialExam);
                setSingleTotalMarks(initialExam.total_marks || '');
            }
        }
    }, [isOpen, initialMember, initialExam]);

    // Update singleTotalMarks when exam changes
    useEffect(() => {
        if (selectedExam && selectedExam.total_marks) {
            setSingleTotalMarks(selectedExam.total_marks);
        }
    }, [selectedExam]);

    // Search members with debounce
    useEffect(() => {
        if (!memberSearch.trim() || selectedMember) {
            setMemberResults([]);
            return;
        }

        const timer = setTimeout(async () => {
            setSearchingMembers(true);
            try {
                const res = await fetch(`/api/admin/exams/manual-attempt?type=members&q=${encodeURIComponent(memberSearch.trim())}`);
                const data = await res.json();
                setMemberResults(data.members || []);
            } catch (err) {
                console.error('Member search error:', err);
            } finally {
                setSearchingMembers(false);
            }
        }, 300);

        return () => clearTimeout(timer);
    }, [memberSearch, selectedMember]);

    // Search exams with debounce
    useEffect(() => {
        if (!examSearch.trim() || selectedExam) {
            setExamResults([]);
            return;
        }

        const timer = setTimeout(async () => {
            setSearchingExams(true);
            try {
                const res = await fetch(`/api/admin/exams/manual-attempt?type=exams&q=${encodeURIComponent(examSearch.trim())}`);
                const data = await res.json();
                setExamResults(data.exams || []);
            } catch (err) {
                console.error('Exam search error:', err);
            } finally {
                setSearchingExams(false);
            }
        }, 300);

        return () => clearTimeout(timer);
    }, [examSearch, selectedExam]);

    // Batch item helpers
    const addBatchRow = () => {
        setBatchItems(prev => [...prev, { examId: '', examTitle: '', totalMarks: 300, score: '' }]);
    };

    const removeBatchRow = (idx) => {
        setBatchItems(prev => prev.filter((_, i) => i !== idx));
    };

    const updateBatchRow = (idx, field, value) => {
        setBatchItems(prev => {
            const next = [...prev];
            next[idx] = { ...next[idx], [field]: value };
            return next;
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSuccessMsg('');

        if (!selectedMember) {
            setError('Please select a student.');
            return;
        }

        if (mode === 'single') {
            if (!selectedExam) {
                setError('Please select an exam.');
                return;
            }
            if (singleScore === '' || isNaN(parseFloat(singleScore))) {
                setError('Please enter a valid marks obtained/score.');
                return;
            }

            setSubmitting(true);
            try {
                const payload = {
                    member_id: selectedMember.id,
                    exam_id: selectedExam.id,
                    course_id: selectedExam.course_id || null,
                    score: parseFloat(singleScore),
                    total_marks: singleTotalMarks ? parseFloat(singleTotalMarks) : (parseFloat(selectedExam.total_marks) || 100),
                    submitted_at: testDate ? new Date(testDate).toISOString() : new Date().toISOString(),
                    notes: notes || 'Manual offline score entered by admin'
                };

                const res = await fetch('/api/admin/exams/manual-attempt', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                const data = await res.json();
                if (!res.ok) {
                    throw new Error(data.error || 'Failed to record offline attempt');
                }

                setSuccessMsg(`Score successfully recorded!`);
                setTimeout(() => {
                    if (onSuccess) onSuccess(data);
                    onClose();
                }, 1200);

            } catch (err) {
                setError(err.message || 'Something went wrong');
            } finally {
                setSubmitting(false);
            }
        } else {
            // Batch Mode
            const validRows = batchItems.filter(item => item.examId && item.score !== '');
            if (validRows.length === 0) {
                setError('Please provide at least one exam ID and score.');
                return;
            }

            setSubmitting(true);
            try {
                const attempts = validRows.map(row => ({
                    member_id: selectedMember.id,
                    exam_id: parseInt(row.examId),
                    score: parseFloat(row.score),
                    total_marks: row.totalMarks ? parseFloat(row.totalMarks) : 300,
                    submitted_at: testDate ? new Date(testDate).toISOString() : new Date().toISOString(),
                    notes: notes || `Batch offline test: ${row.examTitle || 'Mock test'}`
                }));

                const res = await fetch('/api/admin/exams/manual-attempt', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ attempts })
                });

                const data = await res.json();
                if (!res.ok) {
                    throw new Error(data.error || 'Failed to record batch attempts');
                }

                setSuccessMsg(`Successfully recorded ${data.count} test attempts!`);
                setTimeout(() => {
                    if (onSuccess) onSuccess(data);
                    onClose();
                }, 1200);

            } catch (err) {
                setError(err.message || 'Something went wrong');
            } finally {
                setSubmitting(false);
            }
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]">
                {/* Modal Header */}
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center font-bold">
                            <Award size={20} />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-slate-900">Record Offline / Manual Test Attempt</h3>
                            <p className="text-xs text-slate-500">Record OMR sheets, center exams, or offline scores</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Mode Selector Tabs */}
                <div className="flex border-b border-slate-100 px-6 pt-3 bg-slate-50/30 gap-6">
                    <button
                        type="button"
                        onClick={() => setMode('single')}
                        className={`pb-3 text-sm font-semibold transition-all border-b-2 flex items-center gap-2 ${
                            mode === 'single'
                                ? 'border-blue-600 text-blue-600'
                                : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                    >
                        Single Exam Entry
                    </button>
                    <button
                        type="button"
                        onClick={() => setMode('batch')}
                        className={`pb-3 text-sm font-semibold transition-all border-b-2 flex items-center gap-2 ${
                            mode === 'batch'
                                ? 'border-blue-600 text-blue-600'
                                : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                    >
                        Batch Entry (Multiple Tests)
                    </button>
                </div>

                {/* Form Body */}
                <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5 flex-1">
                    {/* Error / Success Notifications */}
                    {error && (
                        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3 text-sm text-red-700">
                            <AlertCircle size={18} className="shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}
                    {successMsg && (
                        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3 text-sm text-emerald-700">
                            <Check size={18} className="shrink-0" />
                            <span>{successMsg}</span>
                        </div>
                    )}

                    {/* 1. Student Selector */}
                    <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                            Select Student <span className="text-red-500">*</span>
                        </label>
                        {selectedMember ? (
                            <div className="flex items-center justify-between p-3 bg-blue-50/80 border border-blue-200 rounded-xl">
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-sm">
                                        {selectedMember.first_name ? selectedMember.first_name[0].toUpperCase() : selectedMember.display_name?.[0]?.toUpperCase() || 'S'}
                                    </div>
                                    <div>
                                        <p className="text-sm font-bold text-slate-900">
                                            {selectedMember.display_name || `${selectedMember.first_name || ''} ${selectedMember.last_name || ''}`}
                                            <span className="ml-2 text-xs font-medium text-slate-500">(ID: #{selectedMember.id})</span>
                                        </p>
                                        <p className="text-xs text-slate-500">{selectedMember.email} {selectedMember.phone_number ? `• ${selectedMember.phone_number}` : ''}</p>
                                    </div>
                                </div>
                                {!initialMember && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedMember(null);
                                            setMemberSearch('');
                                        }}
                                        className="text-xs font-semibold text-blue-700 hover:text-blue-900 px-2.5 py-1 bg-white rounded-lg border border-blue-200 shadow-sm"
                                    >
                                        Change
                                    </button>
                                )}
                            </div>
                        ) : (
                            <div className="relative">
                                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="Search by student name, email, or Member ID (e.g. 13962)..."
                                    value={memberSearch}
                                    onChange={(e) => setMemberSearch(e.target.value)}
                                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                />
                                {searchingMembers && (
                                    <div className="absolute right-3.5 top-1/2 -translate-y-1/2">
                                        <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                                    </div>
                                )}
                                {memberResults.length > 0 && (
                                    <div className="absolute top-full left-0 right-0 mt-1.5 bg-white rounded-xl shadow-xl border border-slate-200 py-1 z-30 max-h-56 overflow-y-auto">
                                        {memberResults.map(m => (
                                            <div
                                                key={m.id}
                                                onClick={() => {
                                                    setSelectedMember(m);
                                                    setMemberResults([]);
                                                    setMemberSearch('');
                                                }}
                                                className="px-3.5 py-2.5 hover:bg-blue-50/70 cursor-pointer flex items-center justify-between transition-colors border-b border-slate-50 last:border-0"
                                            >
                                                <div>
                                                    <p className="text-sm font-semibold text-slate-800">
                                                        {m.display_name || `${m.first_name || ''} ${m.last_name || ''}`}
                                                        <span className="ml-1.5 text-xs text-slate-400">#{m.id}</span>
                                                    </p>
                                                    <p className="text-xs text-slate-500">{m.email} {m.phone_number ? `• ${m.phone_number}` : ''}</p>
                                                </div>
                                                <span className="text-xs font-medium text-blue-600">Select</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Mode Specific: Single Exam Mode */}
                    {mode === 'single' ? (
                        <>
                            {/* Exam Selector */}
                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                                    Select Exam <span className="text-red-500">*</span>
                                </label>
                                {selectedExam ? (
                                    <div className="flex items-center justify-between p-3 bg-purple-50/80 border border-purple-200 rounded-xl">
                                        <div className="flex items-center gap-3">
                                            <div className="w-9 h-9 rounded-xl bg-purple-600 text-white font-bold flex items-center justify-center text-sm">
                                                <BookOpen size={18} />
                                            </div>
                                            <div>
                                                <p className="text-sm font-bold text-slate-900">
                                                    {selectedExam.title}
                                                    <span className="ml-2 text-xs font-medium text-slate-500">(ID: #{selectedExam.id})</span>
                                                </p>
                                                <p className="text-xs text-slate-500">
                                                    Total Marks: {selectedExam.total_marks || 'N/A'} {selectedExam.number_of_questions ? `• ${selectedExam.number_of_questions} Questions` : ''}
                                                </p>
                                            </div>
                                        </div>
                                        {!initialExam && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedExam(null);
                                                    setExamSearch('');
                                                }}
                                                className="text-xs font-semibold text-purple-700 hover:text-purple-900 px-2.5 py-1 bg-white rounded-lg border border-purple-200 shadow-sm"
                                            >
                                                Change
                                            </button>
                                        )}
                                    </div>
                                ) : (
                                    <div className="relative">
                                        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input
                                            type="text"
                                            placeholder="Search exam by title or Exam ID (e.g. 181, Mock Test 01)..."
                                            value={examSearch}
                                            onChange={(e) => setExamSearch(e.target.value)}
                                            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                        />
                                        {searchingExams && (
                                            <div className="absolute right-3.5 top-1/2 -translate-y-1/2">
                                                <div className="w-4 h-4 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
                                            </div>
                                        )}
                                        {examResults.length > 0 && (
                                            <div className="absolute top-full left-0 right-0 mt-1.5 bg-white rounded-xl shadow-xl border border-slate-200 py-1 z-30 max-h-56 overflow-y-auto">
                                                {examResults.map(x => (
                                                    <div
                                                        key={x.id}
                                                        onClick={() => {
                                                            setSelectedExam(x);
                                                            setSingleTotalMarks(x.total_marks || '');
                                                            setExamResults([]);
                                                            setExamSearch('');
                                                        }}
                                                        className="px-3.5 py-2.5 hover:bg-purple-50/70 cursor-pointer flex items-center justify-between transition-colors border-b border-slate-50 last:border-0"
                                                    >
                                                        <div>
                                                            <p className="text-sm font-semibold text-slate-800">
                                                                {x.title}
                                                                <span className="ml-1.5 text-xs text-slate-400">#{x.id}</span>
                                                            </p>
                                                            <p className="text-xs text-slate-500">
                                                                Marks: {x.total_marks || 100} {x.number_of_questions ? `• ${x.number_of_questions} Qs` : ''}
                                                            </p>
                                                        </div>
                                                        <span className="text-xs font-medium text-purple-600">Select</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Score & Total Marks Grid */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                                        Marks Obtained / Score <span className="text-red-500">*</span>
                                    </label>
                                    <div className="relative">
                                        <input
                                            type="number"
                                            step="any"
                                            min="0"
                                            placeholder="e.g. 195.5"
                                            value={singleScore}
                                            onChange={(e) => setSingleScore(e.target.value)}
                                            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-base font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                            required
                                        />
                                        {singleScore !== '' && singleTotalMarks && parseFloat(singleTotalMarks) > 0 && (
                                            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                                                {((parseFloat(singleScore) / parseFloat(singleTotalMarks)) * 100).toFixed(1)}%
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                                        Total Marks
                                    </label>
                                    <input
                                        type="number"
                                        step="any"
                                        min="1"
                                        placeholder="e.g. 300"
                                        value={singleTotalMarks}
                                        onChange={(e) => setSingleTotalMarks(e.target.value)}
                                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                                    />
                                </div>
                            </div>
                        </>
                    ) : (
                        /* Mode Specific: Batch Entry Mode */
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                                    Mock Tests & Scores
                                </label>
                                <button
                                    type="button"
                                    onClick={addBatchRow}
                                    className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1"
                                >
                                    <Plus size={14} /> Add Another Test
                                </button>
                            </div>

                            <div className="space-y-3">
                                {batchItems.map((item, idx) => (
                                    <div key={idx} className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row items-center gap-3">
                                        <div className="w-full sm:w-1/3">
                                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                                Exam ID <span className="text-red-500">*</span>
                                            </label>
                                            <input
                                                type="number"
                                                placeholder="e.g. 181"
                                                value={item.examId}
                                                onChange={(e) => updateBatchRow(idx, 'examId', e.target.value)}
                                                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-sm font-medium"
                                                required
                                            />
                                        </div>

                                        <div className="w-full sm:w-1/3">
                                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                                Test Name / Note
                                            </label>
                                            <input
                                                type="text"
                                                placeholder="e.g. Mock Test 01"
                                                value={item.examTitle}
                                                onChange={(e) => updateBatchRow(idx, 'examTitle', e.target.value)}
                                                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-sm"
                                            />
                                        </div>

                                        <div className="w-full sm:w-1/4">
                                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                                Marks Obtained <span className="text-red-500">*</span>
                                            </label>
                                            <input
                                                type="number"
                                                step="any"
                                                placeholder="Score"
                                                value={item.score}
                                                onChange={(e) => updateBatchRow(idx, 'score', e.target.value)}
                                                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-sm font-bold text-slate-900"
                                                required
                                            />
                                        </div>

                                        {batchItems.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => removeBatchRow(idx)}
                                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors self-end sm:self-center"
                                                title="Remove"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Common Date & Notes */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                                Test Date / Date of Attempt
                            </label>
                            <input
                                type="date"
                                value={testDate}
                                onChange={(e) => setTestDate(e.target.value)}
                                className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                                Reference Note / Center Details
                            </label>
                            <input
                                type="text"
                                placeholder="e.g. Offline OMR Hall Test"
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                            />
                        </div>
                    </div>
                </form>

                {/* Modal Footer */}
                <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={submitting}
                        className="px-4 py-2 text-sm font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-xl transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={submitting}
                        className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 active:scale-95 rounded-xl transition-all shadow-md shadow-blue-500/20 flex items-center gap-2 disabled:opacity-50"
                    >
                        {submitting ? (
                            <>
                                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                <span>Saving...</span>
                            </>
                        ) : (
                            <>
                                <Check size={16} />
                                <span>Save Offline Attempt</span>
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
