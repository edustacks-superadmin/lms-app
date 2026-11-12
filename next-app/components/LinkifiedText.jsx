'use client';

import React from 'react';

const URL_REGEX = /(https?:\/\/[^\s|<>"]+)/g;

/**
 * Extracts http(s) URLs from a description string and returns the remaining plain summary text.
 */
export function splitDescriptionAndLinks(text) {
    if (!text) return { urls: [], summary: '' };
    const raw = String(text);
    const urls = Array.from(new Set(raw.match(URL_REGEX) || []));
    const summary = raw
        .replace(URL_REGEX, '')
        .replace(/^\s*[|\-—•:]+\s*|\s*[|\-—•:]+\s*$/g, '')
        .replace(/\s*\|\s*\|\s*/g, ' | ')
        .trim();

    return { urls, summary };
}

/**
 * Renders plain text with inline clickable external links for http(s) URLs.
 */
export default function LinkifiedText({ text, stopPropagation = false }) {
    if (!text) return null;

    const parts = String(text).split(URL_REGEX);

    return (
        <>
            {parts.map((part, idx) => {
                if (/^https?:\/\//i.test(part)) {
                    return (
                        <a
                            key={idx}
                            href={part}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={stopPropagation ? (e) => e.stopPropagation() : undefined}
                            className="text-blue-600 hover:text-blue-800 hover:underline font-medium"
                        >
                            {part}
                        </a>
                    );
                }
                return <React.Fragment key={idx}>{part}</React.Fragment>;
            })}
        </>
    );
}
