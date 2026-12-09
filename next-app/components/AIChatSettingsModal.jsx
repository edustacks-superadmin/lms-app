'use client';

import React, { useState } from 'react';
import { X, SlidersHorizontal, RotateCcw } from 'lucide-react';

const EXAM_OPTIONS = [
    'TNPSC AE (Code 398)',
    'TNPSC JDO (443/509)',
    'GATE Civil',
    'APPSC AEE',
    'SSC JE',
    'RRB JE',
    'IES / ESE',
    'TNPSC GS',
];

const QUALIFICATION_OPTIONS = [
    'B.E / B.Tech Civil',
    'Diploma Civil',
    'Other Branch',
];

const STYLE_OPTIONS = [
    { key: 'concise', label: 'Concise & Exam-Focused' },
    { key: 'detailed', label: 'Detailed Step-by-Step' },
    { key: 'formulas', label: 'Formulas & IS Codes' },
];

export const DEFAULT_AI_PREFS = {
    targetExams: [],
    qualification: '',
    responseStyle: 'concise',
    customInstructions: '',
};

export default function AIChatSettingsModal({ visible, onClose, initialPrefs, onSave }) {
    const p = initialPrefs || DEFAULT_AI_PREFS;
    const [targetExams, setTargetExams] = useState(() =>
        Array.isArray(p.targetExams) ? p.targetExams : []
    );
    const [qualification, setQualification] = useState(() => p.qualification || '');
    const [responseStyle, setResponseStyle] = useState(() => p.responseStyle || 'concise');
    const [customInstructions, setCustomInstructions] = useState(() => p.customInstructions || '');

    if (!visible) return null;

    const toggleExam = (exam) => {
        setTargetExams((prev) =>
            prev.includes(exam) ? prev.filter((e) => e !== exam) : [...prev, exam]
        );
    };

    const handleReset = () => {
        setTargetExams([]);
        setQualification('');
        setResponseStyle('concise');
        setCustomInstructions('');
    };

    const handleSave = () => {
        onSave?.({
            targetExams,
            qualification,
            responseStyle,
            customInstructions: customInstructions.trim(),
        });
        onClose?.();
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
            onClick={onClose}
        >
            <div
                className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/70">
                    <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                            <SlidersHorizontal className="w-4 h-4" />
                        </div>
                        <div>
                            <h2 className="text-base font-bold text-slate-900">AI Assistant Preferences</h2>
                            <p className="text-xs text-slate-500">Personalize answers to your exam &amp; study style</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close preferences"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-5 overflow-y-auto space-y-5">
                    <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                            Target Exam(s)
                        </label>
                        <div className="flex flex-wrap gap-2">
                            {EXAM_OPTIONS.map((exam) => {
                                const active = targetExams.includes(exam);
                                return (
                                    <button
                                        key={exam}
                                        type="button"
                                        onClick={() => toggleExam(exam)}
                                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                                            active
                                                ? 'bg-indigo-600 text-white border-indigo-600'
                                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                        }`}
                                    >
                                        {exam}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                            Qualification
                        </label>
                        <div className="flex flex-wrap gap-2">
                            {QUALIFICATION_OPTIONS.map((qual) => {
                                const active = qualification === qual;
                                return (
                                    <button
                                        key={qual}
                                        type="button"
                                        onClick={() => setQualification(active ? '' : qual)}
                                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                                            active
                                                ? 'bg-indigo-600 text-white border-indigo-600'
                                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                        }`}
                                    >
                                        {qual}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                            Response Style
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {STYLE_OPTIONS.map((opt) => {
                                const active = responseStyle === opt.key;
                                return (
                                    <button
                                        key={opt.key}
                                        type="button"
                                        onClick={() => setResponseStyle(opt.key)}
                                        className={`px-3 py-2 rounded-xl text-xs font-semibold border text-left transition-colors cursor-pointer ${
                                            active
                                                ? 'bg-indigo-50 text-indigo-700 border-indigo-500'
                                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                            Custom Instructions (Optional)
                        </label>
                        <textarea
                            rows={3}
                            maxLength={600}
                            value={customInstructions}
                            onChange={(e) => setCustomInstructions(e.target.value)}
                            placeholder="e.g., Focus on Soil Mechanics and RCC IS 456 clauses; give 1 numerical example..."
                            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                    </div>
                </div>

                <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-100 bg-slate-50/70">
                    <button
                        type="button"
                        onClick={handleReset}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 transition-colors cursor-pointer"
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset
                    </button>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleSave}
                            className="px-4 py-2 rounded-lg text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer"
                        >
                            Save Preferences
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
