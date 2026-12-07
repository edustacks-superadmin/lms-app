'use client';

import React, { useState } from 'react';
import { Share2, Check, CheckCircle2, XCircle, ArrowDown } from 'lucide-react';

export function QuestionShareButton({ title, url }) {
    const [copied, setCopied] = useState(false);

    const handleShare = async () => {
        const shareUrl = url || (typeof window !== 'undefined' ? window.location.href : '');
        if (typeof navigator !== 'undefined' && navigator.share) {
            try {
                await navigator.share({ title, url: shareUrl });
                return;
            } catch {
                // Fallback to clipboard copy
            }
        }
        try {
            await navigator.clipboard.writeText(shareUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // Ignore clipboard errors
        }
    };

    return (
        <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
        >
            {copied ? (
                <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Copied</span>
                </>
            ) : (
                <>
                    <Share2 className="w-3.5 h-3.5 text-slate-500" />
                    <span>Share</span>
                </>
            )}
        </button>
    );
}

export function InteractiveMcqOptions({ options }) {
    const [selectedId, setSelectedId] = useState(null);
    const hasAnswered = selectedId !== null;
    const selectedOpt = options.find((o) => o.id === selectedId);

    const scrollToSolution = () => {
        if (typeof document !== 'undefined') {
            document.getElementById('solution')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    return (
        <div className="mt-4 space-y-2">
            {options.map((opt) => {
                const isSelected = selectedId === opt.id;
                const showCorrect = hasAnswered && opt.is_correct;
                const showWrong = isSelected && !opt.is_correct;

                let containerClass = 'bg-slate-50/70 border-slate-200 hover:border-blue-300 hover:bg-blue-50/30';
                let badgeClass = 'bg-white text-slate-700 border border-slate-300';

                if (showCorrect) {
                    containerClass = 'bg-emerald-50 border-emerald-300';
                    badgeClass = 'bg-emerald-600 text-white';
                } else if (showWrong) {
                    containerClass = 'bg-rose-50 border-rose-300';
                    badgeClass = 'bg-rose-600 text-white';
                }

                return (
                    <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSelectedId(opt.id)}
                        className={`w-full text-left flex items-start gap-2.5 p-3 sm:p-3.5 rounded-lg border transition-colors cursor-pointer ${containerClass}`}
                    >
                        <span
                            className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold shrink-0 mt-0.5 ${badgeClass}`}
                        >
                            {opt.displayNumber}
                        </span>
                        <div
                            className="prose prose-sm prose-slate max-w-none flex-1 text-slate-800 leading-snug sm:leading-relaxed"
                            dangerouslySetInnerHTML={{ __html: opt.renderedHtml }}
                        />
                        {showCorrect && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />}
                        {showWrong && <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />}
                    </button>
                );
            })}

            {hasAnswered && (
                <div className="flex items-center justify-between gap-2 pt-1.5">
                    <span className={`text-xs font-bold ${selectedOpt?.is_correct ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {selectedOpt?.is_correct ? 'Correct! Well done.' : 'Incorrect answer'}
                    </span>
                    <button
                        type="button"
                        onClick={scrollToSolution}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-semibold hover:bg-blue-100 transition-colors cursor-pointer"
                    >
                        <span>Why? Read Solution</span>
                        <ArrowDown className="w-3 h-3" />
                    </button>
                </div>
            )}
        </div>
    );
}
