'use client';

import React, { useMemo } from 'react';
import { marked } from 'marked';
import katex from 'katex';

function renderMarkdownWithKatex(rawText) {
    if (!rawText) return '';
    const tokens = [];

    const stashMath = (expr, displayMode) => {
        const idx = tokens.length;
        let rendered;
        try {
            rendered = katex.renderToString(expr.trim(), {
                displayMode,
                throwOnError: false,
                strict: false,
            });
        } catch {
            rendered = expr;
        }
        tokens.push(
            displayMode
                ? `<div class="my-2 overflow-x-auto">${rendered}</div>`
                : rendered
        );
        return `@@MATH_TOKEN_${idx}@@`;
    };

    let text = String(rawText);
    text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => stashMath(expr, true));
    text = text.replace(/\\\[([\s\S]+?)\\\]/g, (_, expr) => stashMath(expr, true));
    text = text.replace(/\\\(([\s\S]+?)\\\)/g, (_, expr) => stashMath(expr, false));
    text = text.replace(/(?<!\$)\$([^$\n]+?)\$(?!\$)/g, (_, expr) => stashMath(expr, false));

    let html = marked.parse(text, { gfm: true, breaks: true });
    html = String(html).replace(/@@MATH_TOKEN_(\d+)@@/g, (_, idx) => tokens[Number(idx)] || '');
    return html;
}

export default function ChatMarkdownMessage({ text }) {
    const html = useMemo(() => renderMarkdownWithKatex(text), [text]);

    return (
        <div
            className="prose prose-sm prose-slate max-w-none leading-relaxed prose-p:my-1.5 prose-ul:my-1.5 prose-ol:my-1.5 prose-li:my-0.5 prose-headings:my-2 prose-table:my-2 prose-th:bg-slate-100 prose-th:px-2.5 prose-th:py-1.5 prose-td:px-2.5 prose-td:py-1.5 prose-table:border prose-th:border prose-td:border prose-table:border-slate-200"
            dangerouslySetInnerHTML={{ __html: html }}
        />
    );
}
