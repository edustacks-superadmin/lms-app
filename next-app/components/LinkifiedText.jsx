'use client';

import React from 'react';

const URL_REGEX = /(https?:\/\/[^\s|<>"]+)/g;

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
