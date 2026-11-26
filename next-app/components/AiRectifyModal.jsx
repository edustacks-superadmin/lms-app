'use client';

import React, { useState } from 'react';
import { X, Sparkles, Check, AlertTriangle, ArrowRight, CheckCircle2 } from 'lucide-react';
import MathText from './MathText';
import { isNatQuestion } from '../utils/natEvaluator';

export default function AiRectifyModal({
    isOpen,
    onClose,
    onApply,
    currentData,
    aiResult
}) {
    if (!isOpen || !aiResult) return null;

    const { issues = [], rectified = {} } = aiResult;
    const [activeTab, setActiveTab] = useState('all'); // 'all' | 'question' | 'options' | 'explanation'

    const currentOptions = currentData?.options || [];
    const rectifiedOptions = rectified?.options || [];

    const isNat = isNatQuestion({ question_type: currentData?.question_type });
    const currentAnswer = (currentData?.answer || '').toString().trim();
    const rectifiedAnswer = (rectified?.nat_answer || rectified?.answer || '').toString().trim();
    const isAnswerChanged = currentAnswer !== rectifiedAnswer;

    const isQuestionChanged = currentData?.question_text?.trim() !== rectified?.question_text?.trim();
    const isExplanationChanged = currentData?.explanation?.trim() !== rectified?.explanation?.trim();
    const isOptionsChanged = !isNat && JSON.stringify(currentOptions.map(o => ({ t: o.option_text, c: o.is_correct }))) !==
        JSON.stringify(rectifiedOptions.map(o => ({ t: o.option_text, c: o.is_correct })));

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-purple-50 via-indigo-50 to-blue-50">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
                            <Sparkles size={20} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                                AI Question Rectification
                                <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-purple-100 text-purple-700 border border-purple-200">
                                    {aiResult?.provider?.includes('anthropic') ? 'Claude Vision Powered' : 'GPT-OSS Powered'}
                                </span>
                            </h2>
                            <p className="text-xs text-slate-500">
                                Review detected issues and verified mathematical rectifications
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-slate-400 hover:text-slate-600 p-2 rounded-lg hover:bg-white/80 transition-colors"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Detected Issues Banner */}
                <div className="px-6 py-3 bg-slate-50 border-b border-slate-200/80">
                    {issues.length > 0 ? (
                        <div>
                            <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 mb-1.5">
                                <AlertTriangle size={15} className="text-amber-600" />
                                <span>{issues.length} {issues.length === 1 ? 'Issue' : 'Issues'} Detected & Resolved:</span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {issues.map((issue, idx) => (
                                    <span
                                        key={idx}
                                        className="text-xs px-2.5 py-1 rounded-md bg-amber-100/80 text-amber-900 border border-amber-200 flex items-center gap-1.5"
                                    >
                                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                        {issue}
                                    </span>
                                ))}
                            </div>
                        </div>
                    ) : (
                        <div className="flex items-center gap-2 text-xs font-medium text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
                            <CheckCircle2 size={16} className="text-emerald-600" />
                            <span>Question verified. No mathematical or structural issues detected.</span>
                        </div>
                    )}
                </div>

                {/* Body Content / Comparison */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    {/* 1. Question Text */}
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Question Text</span>
                            {isQuestionChanged && (
                                <span className="text-[11px] font-semibold text-purple-700 bg-purple-100 px-2 py-0.5 rounded">
                                    Updated
                                </span>
                            )}
                        </div>
                        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                            <div className="space-y-1">
                                <span className="text-xs font-semibold text-slate-400 block">Current:</span>
                                <div className="p-3 bg-slate-50 rounded-lg text-slate-700 border border-slate-100 min-h-[48px] text-[13px]">
                                    <MathText formatQuestion>{currentData?.question_text || '(Empty)'}</MathText>
                                </div>
                            </div>
                            <div className="space-y-1">
                                <span className="text-xs font-semibold text-indigo-600 block">Rectified:</span>
                                <div className="p-3 bg-indigo-50/60 rounded-lg text-indigo-950 border border-indigo-100 min-h-[48px] text-[13px] font-medium">
                                    <MathText formatQuestion>{rectified?.question_text || '(Empty)'}</MathText>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* 2. Options Comparison OR NAT Answer Comparison */}
                    {isNat ? (
                        <div className="border border-purple-200/90 rounded-xl overflow-hidden bg-purple-50/20">
                            <div className="px-4 py-2.5 bg-purple-50 border-b border-purple-200 flex items-center justify-between">
                                <span className="text-xs font-bold uppercase tracking-wider text-purple-950 flex items-center gap-1.5">
                                    <span className="w-5 h-5 rounded-md bg-purple-600 text-white flex items-center justify-center text-xs font-mono font-bold">#</span>
                                    Numerical Answer Key (NAT)
                                </span>
                                {isAnswerChanged && (
                                    <span className="text-[11px] font-semibold text-purple-700 bg-purple-100 px-2 py-0.5 rounded border border-purple-200">
                                        Answer Updated
                                    </span>
                                )}
                            </div>
                            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                                <div className="space-y-1">
                                    <span className="text-xs font-semibold text-slate-400 block">Current Answer:</span>
                                    <div className="p-3 bg-white rounded-lg text-slate-700 border border-slate-200 min-h-[44px] flex items-center font-mono font-bold text-sm">
                                        {currentAnswer || <span className="text-slate-400 font-normal italic">None set</span>}
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-xs font-semibold text-purple-700 block">Rectified Answer:</span>
                                    <div className="p-3 bg-emerald-50 rounded-lg text-emerald-950 border border-emerald-300 min-h-[44px] flex items-center justify-between font-mono font-bold text-sm shadow-xs">
                                        <span>{rectifiedAnswer || <span className="text-slate-400 font-normal italic">Calculated answer</span>}</span>
                                        <span className="text-[10px] uppercase font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
                                            ✓ Verified Answer
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="border border-slate-200 rounded-xl overflow-hidden">
                            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Answer Options</span>
                                {isOptionsChanged && (
                                    <span className="text-[11px] font-semibold text-purple-700 bg-purple-100 px-2 py-0.5 rounded">
                                        Options Modified
                                    </span>
                                )}
                            </div>
                            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                                {/* Current Options */}
                                <div className="space-y-2">
                                    <span className="text-xs font-semibold text-slate-400 block">Current Options:</span>
                                    {currentOptions.map((opt, idx) => (
                                        <div
                                            key={idx}
                                            className={`p-2.5 rounded-lg border text-xs flex items-center justify-between ${
                                                opt.is_correct
                                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                                                    : 'bg-slate-50 border-slate-200 text-slate-700'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2">
                                                <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 text-[11px] flex items-center justify-center font-bold uppercase">
                                                    {opt.option_label}
                                                </span>
                                                <span>{opt.option_text || '(Empty)'}</span>
                                            </div>
                                            {opt.is_correct && (
                                                <span className="text-[10px] uppercase font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                                                    Marked Correct
                                                </span>
                                            )}
                                        </div>
                                    ))}
                                </div>

                                {/* Rectified Options */}
                                <div className="space-y-2">
                                    <span className="text-xs font-semibold text-indigo-600 block">Rectified Options:</span>
                                    {rectifiedOptions.map((opt, idx) => (
                                        <div
                                            key={idx}
                                            className={`p-2.5 rounded-lg border text-xs flex items-center justify-between ${
                                                opt.is_correct
                                                    ? 'bg-emerald-50/90 border-emerald-400 text-emerald-950 font-bold shadow-sm ring-1 ring-emerald-400/50'
                                                    : 'bg-white border-slate-200 text-slate-800'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2">
                                                <span className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center font-bold uppercase ${
                                                    opt.is_correct ? 'bg-emerald-600 text-white' : 'bg-indigo-100 text-indigo-700'
                                                }`}>
                                                    {opt.option_label}
                                                </span>
                                                <span>{opt.option_text || '(Empty)'}</span>
                                            </div>
                                            {opt.is_correct && (
                                                <span className="text-[10px] uppercase font-bold text-white bg-emerald-600 px-2 py-0.5 rounded-full flex items-center gap-1">
                                                    <Check size={11} /> Correct Answer
                                                </span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* 3. Explanation */}
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Explanation</span>
                            {isExplanationChanged && (
                                <span className="text-[11px] font-semibold text-purple-700 bg-purple-100 px-2 py-0.5 rounded">
                                    Refined
                                </span>
                            )}
                        </div>
                        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                            <div className="space-y-1">
                                <span className="text-xs font-semibold text-slate-400 block">Current Explanation:</span>
                                <div className="p-3 bg-slate-50 rounded-lg text-slate-700 border border-slate-100 min-h-[64px] text-[13px] leading-relaxed">
                                    <MathText>{currentData?.explanation || '(No explanation provided)'}</MathText>
                                </div>
                            </div>
                            <div className="space-y-1">
                                <span className="text-xs font-semibold text-indigo-600 block">Rectified Explanation:</span>
                                <div className="p-3 bg-indigo-50/60 rounded-lg text-indigo-950 border border-indigo-100 min-h-[64px] text-[13px] font-medium leading-relaxed">
                                    <MathText>{rectified?.explanation || '(No explanation generated)'}</MathText>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer Actions */}
                <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
                    <button
                        onClick={onClose}
                        className="px-5 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
                    >
                        Dismiss
                    </button>
                    <button
                        onClick={() => {
                            onApply(rectified);
                            onClose();
                        }}
                        className="px-6 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 rounded-xl shadow-lg shadow-indigo-600/25 active:scale-[0.98] transition-all flex items-center gap-2 cursor-pointer"
                    >
                        <Check size={16} />
                        Apply Changes to Editor
                    </button>
                </div>
            </div>
        </div>
    );
}
