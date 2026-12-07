'use client';

import React, { useState } from 'react';
import { Share2, Check } from 'lucide-react';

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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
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
