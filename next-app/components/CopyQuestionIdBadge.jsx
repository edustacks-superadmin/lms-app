'use client';

import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';

export default function CopyQuestionIdBadge({ questionId }) {
    const [copied, setCopied] = useState(false);

    const handleCopy = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const text = String(questionId ?? '');
        if (!text) return;
        try {
            await navigator.clipboard.writeText(text);
        } catch {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    };

    return (
        <button
            type="button"
            onClick={handleCopy}
            title={copied ? 'Copied Question ID!' : `Click to copy ID ${questionId}`}
            className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-md text-[11px] sm:text-xs font-mono font-bold border transition-colors shrink-0 cursor-pointer ${
                copied
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                    : 'bg-slate-100 text-slate-700 hover:text-blue-600 hover:bg-blue-50 border-slate-200 hover:border-blue-200'
            }`}
        >
            <span>ID: #{questionId}</span>
            {copied ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} className="opacity-60" />}
        </button>
    );
}
