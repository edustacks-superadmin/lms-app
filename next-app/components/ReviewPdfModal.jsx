'use client';

import React, { useState } from 'react';
import { X, Printer, FileDown, Eye, Check } from 'lucide-react';

export default function ReviewPdfModal({
    isOpen,
    onClose,
    attemptId,
    examTitle,
    studentName,
    counts = { correct: 0, incorrect: 0, unanswered: 0, total: 0 }
}) {
    const [includeCorrect, setIncludeCorrect] = useState(true);
    const [includeIncorrect, setIncludeIncorrect] = useState(true);
    const [includeUnanswered, setIncludeUnanswered] = useState(false);
    const [includeSolutions, setIncludeSolutions] = useState(true);

    if (!isOpen) return null;

    const buildUrl = (autoPrint = false) => {
        const params = new URLSearchParams();
        if (includeCorrect) params.set('correct', 'true');
        if (includeIncorrect) params.set('incorrect', 'true');
        if (includeUnanswered) params.set('unanswered', 'true');
        params.set('solutions', includeSolutions ? 'true' : 'false');
        if (studentName) params.set('studentName', studentName);
        if (autoPrint) params.set('autoPrint', 'true');
        return `/exams/result/${attemptId}/print?${params.toString()}`;
    };

    const handleView = () => {
        const url = buildUrl(false);
        window.open(url, '_blank');
        onClose();
    };

    const handleGeneratePdf = () => {
        const url = buildUrl(true);
        window.open(url, '_blank');
        onClose();
    };

    const selectedCount =
        (includeCorrect ? counts.correct : 0) +
        (includeIncorrect ? counts.incorrect : 0) +
        (includeUnanswered ? counts.unanswered : 0);

    return (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[99999] p-4 no-print animate-in fade-in duration-150">
            <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden font-sans border border-slate-200">
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                    <div>
                        <h2 className="text-xl font-bold text-slate-900 m-0">Get Review PDF</h2>
                        <p className="text-xs text-slate-500 mt-0.5 m-0">
                            Download from available PDFs or generate a new one.
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
                        title="Close"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Body (Two Column Layout matching Testpress) */}
                <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
                    {/* Left Column: Available PDFs */}
                    <div className="md:col-span-5 md:pr-4 md:border-r md:border-slate-200 flex flex-col justify-start">
                        <h3 className="text-sm font-semibold text-slate-800 mb-2">Available PDFs</h3>
                        <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80">
                            <p className="text-xs text-slate-500 leading-relaxed m-0">
                                Looks like there are no review PDFs available for this attempt. Generated review PDFs will be available here once they&apos;re ready.
                            </p>
                        </div>
                        {studentName && (
                            <div className="mt-4 pt-3 border-t border-slate-100">
                                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Student</span>
                                <span className="text-xs font-semibold text-slate-700 block truncate">{studentName}</span>
                            </div>
                        )}
                    </div>

                    {/* Right Column: Customization Checkboxes */}
                    <div className="md:col-span-7 flex flex-col justify-start">
                        <h3 className="text-sm font-semibold text-slate-800 mb-3">
                            Customize which questions to include in the PDF.
                        </h3>

                        <div className="space-y-2.5">
                            {/* Correct Questions */}
                            <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer select-none">
                                <div className="flex items-center gap-2.5">
                                    <input
                                        type="checkbox"
                                        checked={includeCorrect}
                                        onChange={(e) => setIncludeCorrect(e.target.checked)}
                                        className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                                    />
                                    <span className="text-xs font-semibold text-slate-700">Correct Questions</span>
                                </div>
                                <span className="text-xs text-slate-400 font-medium">
                                    {counts.correct} questions
                                </span>
                            </label>

                            {/* Incorrect Questions */}
                            <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer select-none">
                                <div className="flex items-center gap-2.5">
                                    <input
                                        type="checkbox"
                                        checked={includeIncorrect}
                                        onChange={(e) => setIncludeIncorrect(e.target.checked)}
                                        className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                                    />
                                    <span className="text-xs font-semibold text-slate-700">Incorrect Questions</span>
                                </div>
                                <span className="text-xs text-slate-400 font-medium">
                                    {counts.incorrect} questions
                                </span>
                            </label>

                            {/* Unanswered Questions */}
                            <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer select-none">
                                <div className="flex items-center gap-2.5">
                                    <input
                                        type="checkbox"
                                        checked={includeUnanswered}
                                        onChange={(e) => setIncludeUnanswered(e.target.checked)}
                                        className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                                    />
                                    <span className="text-xs font-semibold text-slate-700">Unanswered Questions</span>
                                </div>
                                <span className="text-xs text-slate-400 font-medium">
                                    {counts.unanswered} questions
                                </span>
                            </label>

                            {/* Include Solutions / Explanations */}
                            <label className="flex items-center justify-between p-2.5 rounded-lg border border-blue-100 bg-blue-50/50 hover:bg-blue-50 transition-colors cursor-pointer select-none mt-1">
                                <div className="flex items-center gap-2.5">
                                    <input
                                        type="checkbox"
                                        checked={includeSolutions}
                                        onChange={(e) => setIncludeSolutions(e.target.checked)}
                                        className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                                    />
                                    <span className="text-xs font-semibold text-blue-900">Include Solutions & Explanations</span>
                                </div>
                                <span className="text-[10px] uppercase font-bold text-blue-600 bg-blue-100 px-1.5 py-0.5 rounded">
                                    Recommended
                                </span>
                            </label>
                        </div>
                    </div>
                </div>

                {/* Footer Buttons */}
                <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-end gap-2.5">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 font-medium text-xs hover:bg-white transition-colors cursor-pointer"
                    >
                        Cancel
                    </button>

                    <button
                        onClick={handleView}
                        disabled={selectedCount === 0}
                        className="px-4 py-2 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white rounded-lg font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                    >
                        <Eye size={14} />
                        <span>View</span>
                    </button>

                    <button
                        onClick={handleGeneratePdf}
                        disabled={selectedCount === 0}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                    >
                        <Printer size={14} />
                        <span>Generate Review PDF</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
