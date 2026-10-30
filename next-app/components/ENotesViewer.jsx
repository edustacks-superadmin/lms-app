'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
    BookOpen,
    ChevronLeft,
    ChevronRight,
    X,
    Maximize,
    Minimize,
    Check,
    Copy,
    Bookmark,
    Sparkles,
    Clock,
    Tag,
    List,
    ArrowLeft,
    FileText
} from 'lucide-react';
import { marked } from 'marked';
import MathText from './MathText';

/**
 * Converts Markdown text containing LaTeX math equations into clean HTML
 * while strictly protecting all math blocks ($...$, $$...$$, \(...\), \[...\]).
 */
export function renderMarkdownNotes(text) {
    if (!text) return '';
    const raw = String(text);

    // If it's already pure HTML and has no markdown block indicators, return as is
    const hasMarkdown = /(^#{1,6}\s|^\s*[-*+]\s|^\s*\d+\.\s|\|.*?\||```)/m.test(raw);
    if (!hasMarkdown && /<[a-z][\s\S]*>/i.test(raw)) {
        return raw;
    }

    try {
        const mathTokens = [];
        // Protect display and inline math from markdown parser mangling
        const protectedText = raw.replace(/(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$[^$\n]+?\$)/g, (match) => {
            const token = `%%ENOTES_MATH_${mathTokens.length}%%`;
            mathTokens.push(match);
            return token;
        });

        // Parse markdown with GitHub Flavored Markdown (tables, task lists, line breaks)
        let html = marked.parse(protectedText, {
            gfm: true,
            breaks: true
        });

        // Restore math tokens safely without string replace regex issues
        mathTokens.forEach((math, idx) => {
            html = html.split(`%%ENOTES_MATH_${idx}%%`).join(math);
        });

        return html;
    } catch (e) {
        console.error('Error rendering markdown notes:', e);
        return raw;
    }
}

/**
 * Standardizes raw eNotes data from string, JSON, or URL into a structured format
 */
export function normalizeENotesData(rawContent) {
    if (!rawContent) return null;

    let parsed = null;
    if (typeof rawContent === 'object' && rawContent.headings) {
        return rawContent;
    }

    if (typeof rawContent === 'string') {
        const trimmed = rawContent.trim();
        if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
            try {
                parsed = JSON.parse(trimmed);
                if (Array.isArray(parsed)) {
                    return {
                        title: 'eNotes Study Material',
                        headings: parsed
                    };
                }
                return parsed;
            } catch (e) {
                console.error('Failed to parse eNotes JSON:', e);
            }
        }
    }

    // Fallback template if data is empty or unstructured
    return {
        title: rawContent.title || 'Comprehensive eNotes',
        subject: rawContent.subject || 'General Studies',
        headings: [
            {
                id: 'sec-1',
                heading: '1. Introduction & Core Concepts',
                tag: 'High Yield',
                readTime: '3 mins',
                keyTakeaways: [
                    'Review key definitions and core concepts.',
                    'Pay attention to recurring exam patterns and formulas.'
                ],
                content: rawContent.description || 'Welcome to this digital eNotes module. Select a topic from the dropdown above to begin studying.'
            }
        ]
    };
}

export default function ENotesViewer({
    content,
    data: initialData,
    onClose,
    isEmbedded = false,
    courseTitle,
    chapterTitle,
    isMobileView = false
}) {
    const [eNotesData, setENotesData] = useState(() => initialData || normalizeENotesData(content?.url || content?.description));
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const [activeHeadingIndex, setActiveHeadingIndex] = useState(0);
    const [fontSize, setFontSize] = useState('base'); // 'sm' | 'base' | 'lg'
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [copied, setCopied] = useState(false);
    const [bookmarkedHeadings, setBookmarkedHeadings] = useState(new Set());

    const contentScrollRef = useRef(null);
    const containerRef = useRef(null);

    // Fetch from URL if it's an HTTP URL pointing to a JSON file
    useEffect(() => {
        if (initialData) {
            setENotesData(initialData);
            return;
        }

        const source = content?.url || content?.description;
        if (!source) return;

        const trimmed = source.trim();
        if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
            setLoading(true);
            setError(null);
            fetch(trimmed)
                .then(res => {
                    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
                    return res.json();
                })
                .then(json => {
                    setENotesData(normalizeENotesData(json));
                    setLoading(false);
                })
                .catch(err => {
                    console.error('Failed to load remote eNotes:', err);
                    setError('Failed to load notes data from cloud storage.');
                    setLoading(false);
                });
        } else {
            setENotesData(normalizeENotesData(source));
        }
    }, [content, initialData]);

    const headings = useMemo(() => {
        return eNotesData?.headings || [];
    }, [eNotesData]);

    const activeHeading = headings[activeHeadingIndex] || headings[0] || null;

    // Convert active content to rendered HTML
    const renderedContent = useMemo(() => {
        if (!activeHeading?.content) return '';
        return renderMarkdownNotes(activeHeading.content);
    }, [activeHeading?.content]);

    // Keyboard navigation
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') {
                return;
            }
            if (e.key === 'ArrowLeft' && activeHeadingIndex > 0) {
                setActiveHeadingIndex(prev => prev - 1);
            } else if (e.key === 'ArrowRight' && activeHeadingIndex < headings.length - 1) {
                setActiveHeadingIndex(prev => prev + 1);
            } else if (e.key === 'Escape' && onClose && !isEmbedded) {
                onClose();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [activeHeadingIndex, headings.length, onClose, isEmbedded]);

    // Scroll reading area to top on heading change
    useEffect(() => {
        if (contentScrollRef.current) {
            contentScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }, [activeHeadingIndex]);

    const handleCopyTakeaways = () => {
        if (!activeHeading?.keyTakeaways?.length) return;
        const text = `Key Takeaways - ${activeHeading.heading}\n` +
            activeHeading.keyTakeaways.map(t => `• ${t}`).join('\n');
        navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const toggleBookmark = (id) => {
        setBookmarkedHeadings(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const toggleFullscreen = () => {
        if (!containerRef.current) return;
        if (!document.fullscreenElement) {
            containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
        } else {
            document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
        }
    };

    const getFontSizeClass = () => {
        switch (fontSize) {
            case 'sm': return 'text-sm leading-snug';
            case 'lg': return 'text-lg leading-snug';
            default: return 'text-base leading-snug';
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[420px] bg-slate-50 p-8 rounded-2xl">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-600 mb-3"></div>
                <p className="text-sm font-medium text-slate-600">Loading interactive eNotes...</p>
            </div>
        );
    }

    if (error || !activeHeading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[380px] bg-white p-8 rounded-2xl border border-slate-200 text-center">
                <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mb-3">
                    <FileText size={24} />
                </div>
                <h3 className="text-base font-bold text-slate-800 mb-1">No Notes Content Found</h3>
                <p className="text-xs text-slate-500 max-w-sm mb-4">
                    {error || 'This eNotes module does not contain any structured topics yet.'}
                </p>
                {onClose && !isEmbedded && (
                    <button
                        onClick={onClose}
                        className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800"
                    >
                        Close Viewer
                    </button>
                )}
            </div>
        );
    }

    const totalHeadings = headings.length;
    const isFirst = activeHeadingIndex === 0;
    const isLast = activeHeadingIndex === totalHeadings - 1;
    const progressPercent = Math.round(((activeHeadingIndex + 1) / totalHeadings) * 100);

    return (
        <div
            ref={containerRef}
            className={`flex flex-col bg-slate-50 text-slate-900 font-sans ${
                isEmbedded
                    ? 'w-full rounded-2xl border border-slate-200 shadow-sm min-h-[680px]'
                    : 'fixed inset-0 z-[99999] bg-white h-screen w-screen overflow-hidden'
            }`}
        >
            {/* Top Toolbar (Pinned at Top) */}
            <header className="bg-white border-b border-slate-200 shadow-xs shrink-0 px-3 py-2 sm:px-6 sm:py-3 z-20">
                <div className="flex items-center justify-between gap-2 sm:gap-3">
                    {/* Left: Close/Back & Title */}
                    <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                        {onClose && !isEmbedded && (
                            <button
                                onClick={onClose}
                                className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                title="Close eNotes (Esc)"
                            >
                                <ArrowLeft size={16} />
                            </button>
                        )}
                        <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                            <BookOpen size={16} />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                                <span className="text-[9px] sm:text-[10px] font-bold tracking-wider text-indigo-600 uppercase bg-indigo-50 px-1.5 py-0.5 rounded">
                                    eNotes
                                </span>
                                {chapterTitle && (
                                    <span className="text-xs text-slate-400 truncate hidden md:inline">
                                        • {chapterTitle}
                                    </span>
                                )}
                            </div>
                            <h2 className="text-xs sm:text-base font-bold text-slate-900 truncate">
                                {eNotesData?.title || content?.title || 'Interactive eNotes'}
                            </h2>
                        </div>
                    </div>

                    {/* Right: Controls (Font size, Fullscreen, Close) */}
                    <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                        {/* Font size control */}
                        <div className="hidden sm:flex items-center border border-slate-200 rounded-lg bg-slate-50 p-0.5 text-xs font-semibold">
                            <button
                                onClick={() => setFontSize('sm')}
                                className={`px-2 py-1 rounded transition-colors cursor-pointer ${fontSize === 'sm' ? 'bg-white shadow-xs text-indigo-600 font-bold' : 'text-slate-600 hover:text-slate-900'}`}
                                title="Small font"
                            >
                                A-
                            </button>
                            <button
                                onClick={() => setFontSize('base')}
                                className={`px-2 py-1 rounded transition-colors cursor-pointer ${fontSize === 'base' ? 'bg-white shadow-xs text-indigo-600 font-bold' : 'text-slate-600 hover:text-slate-900'}`}
                                title="Default font"
                            >
                                A
                            </button>
                            <button
                                onClick={() => setFontSize('lg')}
                                className={`px-2 py-1 rounded transition-colors cursor-pointer ${fontSize === 'lg' ? 'bg-white shadow-xs text-indigo-600 font-bold' : 'text-slate-600 hover:text-slate-900'}`}
                                title="Large font"
                            >
                                A+
                            </button>
                        </div>

                        {!isEmbedded && !isMobileView && (
                            <button
                                onClick={toggleFullscreen}
                                className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors hidden sm:inline-flex cursor-pointer"
                                title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                            >
                                {isFullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
                            </button>
                        )}

                        {onClose && !isEmbedded && (
                            <button
                                onClick={onClose}
                                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                title="Close"
                            >
                                <X size={18} />
                            </button>
                        )}
                    </div>
                </div>

                {/* Dropdown Selector Bar */}
                <div className="mt-1.5 pt-1.5 sm:mt-2.5 sm:pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2.5">
                    {/* The Primary Heading Dropdown */}
                    <div className="flex-1 min-w-0 flex items-center gap-1.5 sm:gap-2">
                        <label htmlFor="heading-dropdown" className="text-[11px] sm:text-xs font-semibold text-slate-600 whitespace-nowrap flex items-center gap-1 shrink-0">
                            <List size={13} className="text-indigo-600" />
                            <span className="hidden sm:inline">Select Topic:</span>
                        </label>
                        <div className="relative flex-1 min-w-0">
                            <select
                                id="heading-dropdown"
                                value={activeHeadingIndex}
                                onChange={(e) => setActiveHeadingIndex(Number(e.target.value))}
                                className="w-full bg-slate-50 hover:bg-slate-100/80 border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 rounded-lg py-1 px-2.5 sm:py-1.5 sm:pl-3 sm:pr-8 text-xs sm:text-sm font-semibold text-slate-800 cursor-pointer transition-all truncate"
                            >
                                {headings.map((h, idx) => {
                                    const cleanHeading = /^\d+[\.\-)]\s*/.test(h.heading)
                                        ? h.heading
                                        : `${idx + 1}. ${h.heading}`;
                                    return (
                                        <option key={h.id || idx} value={idx}>
                                            {cleanHeading} {h.tag ? `[${h.tag}]` : ''}
                                        </option>
                                    );
                                })}
                            </select>
                        </div>
                    </div>

                    {/* Navigation Buttons & Progress Indicator */}
                    <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0">
                        <span className="text-[11px] sm:text-xs font-semibold text-slate-500 whitespace-nowrap">
                            <strong className="text-slate-800">{activeHeadingIndex + 1}</strong> of {totalHeadings}
                        </span>

                        <div className="flex items-center gap-1">
                            <button
                                onClick={() => setActiveHeadingIndex(prev => Math.max(0, prev - 1))}
                                disabled={isFirst}
                                className="inline-flex items-center gap-0.5 px-2.5 py-1 sm:px-3 sm:py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-xs cursor-pointer"
                                title="Previous Topic (← Left Arrow)"
                            >
                                <ChevronLeft size={13} />
                                <span>Prev</span>
                            </button>

                            <button
                                onClick={() => setActiveHeadingIndex(prev => Math.min(totalHeadings - 1, prev + 1))}
                                disabled={isLast}
                                className="inline-flex items-center gap-0.5 px-2.5 py-1 sm:px-3 sm:py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-xs cursor-pointer"
                                title="Next Topic (→ Right Arrow)"
                            >
                                <span>Next</span>
                                <ChevronRight size={13} />
                            </button>
                        </div>
                    </div>
                </div>

                {/* Progress bar */}
                <div className="w-full h-1 bg-slate-100 rounded-full mt-1.5 sm:mt-2.5 overflow-hidden">
                    <div
                        className="h-full bg-indigo-600 transition-all duration-300 rounded-full"
                        style={{ width: `${progressPercent}%` }}
                    />
                </div>
            </header>

            {/* Reading Content Pane (Dedicated Scroll Area) */}
            <main
                ref={contentScrollRef}
                className="flex-1 overflow-y-auto px-3 py-3 sm:px-8 sm:py-8 md:px-12 lg:px-20 bg-white sm:bg-slate-50/50"
            >
                <div className="max-w-4xl mx-auto pb-12 sm:pb-16">
                    {/* Active Topic Header Card */}
                    <div className="bg-transparent sm:bg-white rounded-xl sm:rounded-2xl border-0 sm:border sm:border-slate-200 p-0 sm:p-8 shadow-none sm:shadow-xs mb-3 sm:mb-6 border-b border-slate-100 sm:border-b-slate-200 pb-3 sm:pb-8">
                        <div className="flex items-center justify-between flex-wrap gap-1.5 mb-2 sm:mb-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                                {activeHeading.tag && (
                                    <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-full">
                                        <Tag size={10} />
                                        {activeHeading.tag}
                                    </span>
                                )}
                                {activeHeading.readTime && (
                                    <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs text-slate-500 font-medium">
                                        <Clock size={11} />
                                        {activeHeading.readTime}
                                    </span>
                                )}
                            </div>

                            <div className="flex items-center gap-1">
                                <button
                                    onClick={() => toggleBookmark(activeHeading.id || activeHeadingIndex)}
                                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                        bookmarkedHeadings.has(activeHeading.id || activeHeadingIndex)
                                            ? 'bg-amber-50 border-amber-200 text-amber-600'
                                            : 'border-slate-200 text-slate-400 hover:text-slate-600'
                                    }`}
                                    title="Bookmark topic"
                                >
                                    <Bookmark size={14} />
                                </button>
                                {activeHeading.keyTakeaways?.length > 0 && (
                                    <button
                                        onClick={handleCopyTakeaways}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] sm:text-xs font-semibold rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                                        title="Copy Takeaways"
                                    >
                                        {copied ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                                        <span>{copied ? 'Copied' : 'Copy'}</span>
                                    </button>
                                )}
                            </div>
                        </div>

                        <h1 className="text-base sm:text-2xl md:text-3xl font-extrabold text-slate-900 leading-snug sm:leading-tight">
                            {activeHeading.heading}
                        </h1>

                        {activeHeading.summary && (
                            <p className="mt-1 sm:mt-2 text-xs sm:text-base text-slate-600 font-medium leading-normal">
                                {activeHeading.summary}
                            </p>
                        )}
                    </div>

                    {/* High-Yield Key Takeaways Banner (if provided) */}
                    {activeHeading.keyTakeaways && activeHeading.keyTakeaways.length > 0 && (
                        <div className="bg-gradient-to-br from-amber-50/90 to-yellow-50/70 border-l-4 border-amber-500 rounded-xl sm:rounded-2xl p-3 sm:p-6 mb-3 sm:mb-8 shadow-xs">
                            <div className="flex items-center gap-1.5 mb-1.5 sm:mb-3">
                                <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-md bg-amber-500 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                                    <Sparkles size={12} />
                                </div>
                                <h3 className="text-xs sm:text-sm font-bold text-amber-950 uppercase tracking-wider">
                                    High-Yield Exam Takeaways
                                </h3>
                            </div>
                            <ul className="space-y-1.5 sm:space-y-2">
                                {activeHeading.keyTakeaways.map((takeaway, tIdx) => (
                                    <li key={tIdx} className="flex items-start gap-2 text-xs sm:text-sm text-amber-950 leading-snug font-medium">
                                        <span className="w-1.5 h-1.5 rounded-full bg-amber-600 mt-1.5 shrink-0" />
                                        <div className="flex-1"><MathText>{renderMarkdownNotes(takeaway)}</MathText></div>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* Main Content Area (Rendered Markdown + LaTeX) */}
                    <div className="bg-white rounded-xl sm:rounded-2xl border-0 sm:border sm:border-slate-200 p-0 sm:p-10 shadow-none sm:shadow-xs mb-5 sm:mb-10">
                        <div className={`enotes-prose prose prose-slate max-w-none ${getFontSizeClass()}`}>
                            <MathText>{renderedContent}</MathText>
                        </div>
                    </div>

                    {/* Bottom Topic Navigation Card */}
                    <div className="bg-slate-50 sm:bg-white rounded-xl sm:rounded-2xl border border-slate-200 p-2.5 sm:p-6 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-4">
                        {/* Prev Card */}
                        <div className="w-full sm:w-1/2">
                            {!isFirst && headings[activeHeadingIndex - 1] ? (
                                <button
                                    onClick={() => setActiveHeadingIndex(prev => prev - 1)}
                                    className="w-full text-left p-2.5 sm:p-3.5 rounded-lg sm:rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 transition-all group cursor-pointer"
                                >
                                    <div className="text-[11px] font-semibold text-slate-500 group-hover:text-indigo-600 flex items-center gap-1">
                                        <ChevronLeft size={12} /> Previous Topic
                                    </div>
                                    <div className="text-xs sm:text-sm font-bold text-slate-800 truncate mt-0.5">
                                        {headings[activeHeadingIndex - 1].heading}
                                    </div>
                                </button>
                            ) : (
                                <div className="text-xs text-slate-400 italic p-2 sm:p-3 text-center sm:text-left">
                                    Beginning of this module
                                </div>
                            )}
                        </div>

                        {/* Next Card */}
                        <div className="w-full sm:w-1/2">
                            {!isLast && headings[activeHeadingIndex + 1] ? (
                                <button
                                    onClick={() => setActiveHeadingIndex(prev => prev + 1)}
                                    className="w-full text-right p-2.5 sm:p-3.5 rounded-lg sm:rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 transition-all group cursor-pointer"
                                >
                                    <div className="text-[11px] font-semibold text-slate-500 group-hover:text-indigo-600 flex items-center justify-end gap-1">
                                        Next Topic <ChevronRight size={12} />
                                    </div>
                                    <div className="text-xs sm:text-sm font-bold text-slate-800 truncate mt-0.5">
                                        {headings[activeHeadingIndex + 1].heading}
                                    </div>
                                </button>
                            ) : (
                                <div className="text-xs text-emerald-600 font-semibold p-2 sm:p-3 text-center sm:text-right flex items-center justify-center sm:justify-end gap-1">
                                    <Check size={14} /> You completed all topics!
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
