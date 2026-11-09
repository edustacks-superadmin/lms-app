'use client';

import React, { useState, useRef, useCallback, useMemo } from 'react';
import {
    Plus, Trash2, ChevronUp, ChevronDown, GripVertical,
    FileText, Upload, Code, Eye, X, Copy, Check,
    BookOpen, Tag, Clock, Sparkles, FileUp, FileCode,
    Wand2, AlertCircle
} from 'lucide-react';
import dynamic from 'next/dynamic';

const ENotesViewer = dynamic(() => import('./ENotesViewer'), { ssr: false });

/**
 * Parse markdown content into structured eNotes JSON headings.
 * Splits on H1 (# ) or H2 (## ) headers, treating each as a separate topic.
 */
function markdownToHeadings(mdText, mainTitle) {
    if (!mdText || !mdText.trim()) return [];

    const lines = mdText.split('\n');
    const headings = [];
    let currentHeading = null;
    let contentLines = [];

    const flushCurrent = () => {
        if (currentHeading) {
            currentHeading.content = contentLines.join('\n').trim();
            headings.push(currentHeading);
        }
        contentLines = [];
    };

    for (const line of lines) {
        // Match H1 or H2 as topic separators
        const h1Match = line.match(/^#\s+(.+)/);
        const h2Match = line.match(/^##\s+(.+)/);

        if (h1Match || h2Match) {
            flushCurrent();
            const title = (h1Match || h2Match)[1].trim();
            currentHeading = {
                id: `topic-${headings.length + 1}`,
                heading: title,
                tag: '',
                readTime: '',
                keyTakeaways: [],
                content: ''
            };
        } else if (currentHeading) {
            contentLines.push(line);
        } else {
            // Content before the first heading — create a default heading
            if (line.trim()) {
                currentHeading = {
                    id: 'topic-1',
                    heading: mainTitle || 'Introduction',
                    tag: '',
                    readTime: '',
                    keyTakeaways: [],
                    content: ''
                };
                contentLines.push(line);
            }
        }
    }
    flushCurrent();

    // Auto-estimate reading time
    headings.forEach(h => {
        if (!h.readTime) {
            const words = h.content.split(/\s+/).length;
            h.readTime = `${Math.max(1, Math.round(words / 200))} min${Math.round(words / 200) > 1 ? 's' : ''}`;
        }
    });

    return headings;
}

/**
 * Parse HTML content into structured eNotes headings.
 * Splits on <h1>, <h2>, or <h3> tags.
 */
function htmlToHeadings(htmlText, mainTitle) {
    if (!htmlText || !htmlText.trim()) return [];

    // Split on H1/H2/H3 tags
    const parts = htmlText.split(/(?=<h[123][^>]*>)/i);
    const headings = [];

    for (const part of parts) {
        if (!part.trim()) continue;

        const headerMatch = part.match(/<h[123][^>]*>(.*?)<\/h[123]>/i);
        if (headerMatch) {
            const title = headerMatch[1].replace(/<[^>]+>/g, '').trim();
            const content = part.replace(/<h[123][^>]*>.*?<\/h[123]>/i, '').trim();
            headings.push({
                id: `topic-${headings.length + 1}`,
                heading: title,
                tag: '',
                readTime: '',
                keyTakeaways: [],
                content: content
            });
        } else {
            // No header found, make it a default section
            headings.push({
                id: `topic-${headings.length + 1}`,
                heading: mainTitle || 'Section ' + (headings.length + 1),
                tag: '',
                readTime: '',
                keyTakeaways: [],
                content: part.trim()
            });
        }
    }

    headings.forEach(h => {
        if (!h.readTime) {
            const words = h.content.replace(/<[^>]+>/g, '').split(/\s+/).length;
            h.readTime = `${Math.max(1, Math.round(words / 200))} min${Math.round(words / 200) > 1 ? 's' : ''}`;
        }
    });

    return headings;
}

/**
 * ENotesEditor — Rich admin editor for creating/editing eNotes content.
 * Supports Visual (per-topic), Markdown, HTML, and raw JSON editing modes.
 */
export default function ENotesEditor({ value, onChange, title, onTitleChange }) {
    const [activeTab, setActiveTab] = useState('visual'); // 'visual' | 'markdown' | 'html' | 'json'
    const [rawInput, setRawInput] = useState('');
    const [parseError, setParseError] = useState(null);
    const [previewOpen, setPreviewOpen] = useState(false);
    const [expandedTopic, setExpandedTopic] = useState(0);
    const [copied, setCopied] = useState(false);
    const fileInputRef = useRef(null);

    // Parse the current JSON value into structured data
    const eNotesData = useMemo(() => {
        if (!value) return { title: title || '', subject: '', headings: [] };
        try {
            const parsed = typeof value === 'string' ? JSON.parse(value) : value;
            return parsed;
        } catch {
            return { title: title || '', subject: '', headings: [] };
        }
    }, [value, title]);

    const headings = eNotesData.headings || [];

    // Persist changes back to parent
    const persistChanges = useCallback((newHeadings, extraFields = {}) => {
        const updated = {
            ...eNotesData,
            title: title || eNotesData.title,
            ...extraFields,
            headings: newHeadings
        };
        onChange(JSON.stringify(updated, null, 2));
    }, [eNotesData, onChange, title]);

    // ─── Visual Editor Handlers ───────────────────────────────────────

    const updateHeading = (index, field, val) => {
        const updated = [...headings];
        updated[index] = { ...updated[index], [field]: val };
        persistChanges(updated);
    };

    const addNewTopic = () => {
        const idx = headings.length + 1;
        const newHeading = {
            id: `topic-${idx}`,
            heading: `${idx}. New Topic`,
            tag: '',
            readTime: '5 mins',
            keyTakeaways: [],
            content: '### Section Title\n\nWrite your notes content here using **Markdown** formatting.\n\n- Bullet point 1\n- Bullet point 2\n\n| Column A | Column B |\n|---|---|\n| Data 1 | Data 2 |'
        };
        persistChanges([...headings, newHeading]);
        setExpandedTopic(headings.length);
    };

    const deleteTopic = (index) => {
        if (!confirm(`Delete topic "${headings[index]?.heading}"? This cannot be undone.`)) return;
        const updated = headings.filter((_, i) => i !== index);
        persistChanges(updated);
        if (expandedTopic >= updated.length) setExpandedTopic(Math.max(0, updated.length - 1));
    };

    const moveTopic = (index, direction) => {
        const newIndex = index + direction;
        if (newIndex < 0 || newIndex >= headings.length) return;
        const updated = [...headings];
        [updated[index], updated[newIndex]] = [updated[newIndex], updated[index]];
        persistChanges(updated);
        setExpandedTopic(newIndex);
    };

    const addTakeaway = (topicIndex) => {
        const updated = [...headings];
        const takeaways = [...(updated[topicIndex].keyTakeaways || []), ''];
        updated[topicIndex] = { ...updated[topicIndex], keyTakeaways: takeaways };
        persistChanges(updated);
    };

    const updateTakeaway = (topicIndex, takeawayIndex, val) => {
        const updated = [...headings];
        const takeaways = [...(updated[topicIndex].keyTakeaways || [])];
        takeaways[takeawayIndex] = val;
        updated[topicIndex] = { ...updated[topicIndex], keyTakeaways: takeaways };
        persistChanges(updated);
    };

    const removeTakeaway = (topicIndex, takeawayIndex) => {
        const updated = [...headings];
        const takeaways = (updated[topicIndex].keyTakeaways || []).filter((_, i) => i !== takeawayIndex);
        updated[topicIndex] = { ...updated[topicIndex], keyTakeaways: takeaways };
        persistChanges(updated);
    };

    // ─── Import Handlers ──────────────────────────────────────────────

    const handleImportFromMarkdown = () => {
        if (!rawInput.trim()) {
            setParseError('Please paste or type your Markdown content first.');
            return;
        }
        setParseError(null);
        const newHeadings = markdownToHeadings(rawInput, title);
        if (newHeadings.length === 0) {
            setParseError('No headings (# or ##) detected. Please structure your Markdown with heading separators.');
            return;
        }
        persistChanges(newHeadings);
        setActiveTab('visual');
    };

    const handleImportFromHTML = () => {
        if (!rawInput.trim()) {
            setParseError('Please paste or type your HTML content first.');
            return;
        }
        setParseError(null);
        const newHeadings = htmlToHeadings(rawInput, title);
        if (newHeadings.length === 0) {
            setParseError('No heading tags (<h1>, <h2>, <h3>) found. Please structure your HTML with headings.');
            return;
        }
        persistChanges(newHeadings);
        setActiveTab('visual');
    };

    const handleJsonChange = (jsonStr) => {
        setParseError(null);
        onChange(jsonStr);
    };

    const handleJsonBlur = () => {
        try {
            if (value) JSON.parse(value);
            setParseError(null);
        } catch (e) {
            setParseError('Invalid JSON: ' + e.message);
        }
    };

    // ─── File Upload ──────────────────────────────────────────────────

    const handleFileUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (ev) => {
            const text = ev.target?.result || '';
            const ext = file.name.split('.').pop()?.toLowerCase();

            if (ext === 'json') {
                try {
                    const parsed = JSON.parse(text);
                    // If it's already structured with headings, use directly
                    if (parsed.headings && Array.isArray(parsed.headings)) {
                        onChange(JSON.stringify(parsed, null, 2));
                        if (parsed.title && onTitleChange) onTitleChange(parsed.title);
                        setActiveTab('visual');
                    } else if (Array.isArray(parsed)) {
                        // Array of headings
                        persistChanges(parsed);
                        setActiveTab('visual');
                    } else {
                        setParseError('JSON file must contain a "headings" array or be an array of heading objects.');
                    }
                } catch (err) {
                    setParseError('Invalid JSON file: ' + err.message);
                }
            } else if (ext === 'md' || ext === 'markdown') {
                const newHeadings = markdownToHeadings(text, title || file.name.replace(/\.\w+$/, ''));
                if (newHeadings.length > 0) {
                    persistChanges(newHeadings);
                    setActiveTab('visual');
                } else {
                    setRawInput(text);
                    setActiveTab('markdown');
                    setParseError('No headings detected. Please review and add # or ## headers, then click "Convert to Topics".');
                }
            } else if (ext === 'html' || ext === 'htm') {
                const newHeadings = htmlToHeadings(text, title || file.name.replace(/\.\w+$/, ''));
                if (newHeadings.length > 0) {
                    persistChanges(newHeadings);
                    setActiveTab('visual');
                } else {
                    setRawInput(text);
                    setActiveTab('html');
                    setParseError('No heading tags found. Please review and add <h1>/<h2> tags, then click "Convert to Topics".');
                }
            } else {
                // Treat as plain text / markdown
                setRawInput(text);
                setActiveTab('markdown');
            }
        };
        reader.readAsText(file);
        e.target.value = '';
    };

    const handleCopyJson = () => {
        navigator.clipboard.writeText(value || '');
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const topicCount = headings.length;
    const totalWords = headings.reduce((sum, h) => sum + (h.content || '').split(/\s+/).length, 0);

    return (
        <div className="space-y-3">
            {/* Top Stats Bar */}
            <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-3">
                    <span className="text-xs text-slate-500 font-medium">
                        <strong className="text-slate-800">{topicCount}</strong> topic{topicCount !== 1 ? 's' : ''}
                    </span>
                    <span className="text-xs text-slate-500 font-medium">
                        ≈ <strong className="text-slate-800">{totalWords.toLocaleString()}</strong> words
                    </span>
                </div>
                <div className="flex items-center gap-1.5">
                    {/* File Upload Button */}
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                        title="Upload .md, .html, or .json file"
                    >
                        <FileUp size={13} />
                        Upload File
                    </button>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".md,.markdown,.html,.htm,.json,.txt"
                        onChange={handleFileUpload}
                        className="hidden"
                    />
                    {/* Live Preview */}
                    {value && (
                        <button
                            type="button"
                            onClick={() => {
                                try {
                                    if (value) JSON.parse(value);
                                    setPreviewOpen(true);
                                } catch (e) {
                                    alert('Fix JSON errors before previewing: ' + e.message);
                                }
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer"
                        >
                            <Eye size={13} />
                            Preview
                        </button>
                    )}
                </div>
            </div>

            {/* Tab Bar */}
            <div className="flex border-b border-slate-200">
                {[
                    { key: 'visual', label: 'Visual Editor', icon: BookOpen },
                    { key: 'markdown', label: 'Markdown', icon: FileText },
                    { key: 'html', label: 'HTML', icon: FileCode },
                    { key: 'json', label: 'JSON', icon: Code },
                ].map(tab => (
                    <button
                        key={tab.key}
                        type="button"
                        onClick={() => {
                            if (tab.key === 'html' && !rawInput.trim() && headings.length > 0) {
                                setRawInput(headings.map(h => '<h2>' + (h.heading || 'Topic') + '</h2>\n' + (h.content || '')).join('\n\n'));
                            } else if (tab.key === 'markdown' && !rawInput.trim() && headings.length > 0) {
                                setRawInput(headings.map(h => '## ' + (h.heading || 'Topic') + '\n\n' + (h.content || '')).join('\n\n'));
                            }
                            setActiveTab(tab.key);
                            setParseError(null);
                        }}
                        className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                            activeTab === tab.key
                                ? 'border-indigo-600 text-indigo-700 bg-indigo-50/50'
                                : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                        <tab.icon size={13} />
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* Parse Error Banner */}
            {parseError && (
                <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                    <AlertCircle size={14} className="mt-0.5 shrink-0" />
                    <span>{parseError}</span>
                </div>
            )}

            {/* ═══════════ Visual Editor Tab ═══════════ */}
            {activeTab === 'visual' && (
                <div className="space-y-2">
                    {headings.length === 0 ? (
                        <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-300">
                            <BookOpen size={32} className="mx-auto text-slate-300 mb-2" />
                            <p className="text-sm text-slate-500 font-medium mb-3">No topics yet</p>
                            <div className="flex items-center justify-center gap-2">
                                <button type="button" onClick={addNewTopic} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 cursor-pointer">
                                    <Plus size={13} /> Add Topic
                                </button>
                                <button type="button" onClick={() => fileInputRef.current?.click()} className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 text-slate-600 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer">
                                    <Upload size={13} /> Upload File
                                </button>
                            </div>
                        </div>
                    ) : (
                        <>
                            {headings.map((h, idx) => (
                                <div key={h.id || idx} className="border border-slate-200 rounded-xl bg-white overflow-hidden">
                                    {/* Collapsed Header */}
                                    <div
                                        className="flex items-center gap-2 px-3 py-2.5 bg-slate-50 cursor-pointer hover:bg-slate-100 transition-colors"
                                        onClick={() => setExpandedTopic(expandedTopic === idx ? -1 : idx)}
                                    >
                                        <GripVertical size={14} className="text-slate-300 shrink-0" />
                                        <span className="text-xs font-bold text-indigo-600 bg-indigo-50 w-6 h-6 rounded flex items-center justify-center shrink-0">
                                            {idx + 1}
                                        </span>
                                        <span className="text-sm font-semibold text-slate-800 truncate flex-1">
                                            {h.heading || 'Untitled Topic'}
                                        </span>
                                        {h.tag && <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded hidden sm:inline">{h.tag}</span>}
                                        <div className="flex items-center gap-0.5 shrink-0">
                                            <button type="button" onClick={(e) => { e.stopPropagation(); moveTopic(idx, -1); }} disabled={idx === 0} className="p-1 text-slate-400 hover:text-slate-600 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed" title="Move up">
                                                <ChevronUp size={14} />
                                            </button>
                                            <button type="button" onClick={(e) => { e.stopPropagation(); moveTopic(idx, 1); }} disabled={idx === headings.length - 1} className="p-1 text-slate-400 hover:text-slate-600 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed" title="Move down">
                                                <ChevronDown size={14} />
                                            </button>
                                            <button type="button" onClick={(e) => { e.stopPropagation(); deleteTopic(idx); }} className="p-1 text-red-300 hover:text-red-600 cursor-pointer" title="Delete topic">
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    </div>

                                    {/* Expanded Editor */}
                                    {expandedTopic === idx && (
                                        <div className="p-4 space-y-3 border-t border-slate-100">
                                            {/* Row 1: Heading, Tag, Read Time */}
                                            <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                                                <div className="sm:col-span-3">
                                                    <label className="block text-[11px] font-semibold text-slate-500 mb-1 uppercase tracking-wider">Topic Title</label>
                                                    <input
                                                        type="text"
                                                        value={h.heading}
                                                        onChange={(e) => updateHeading(idx, 'heading', e.target.value)}
                                                        className="w-full p-2 border border-slate-200 rounded-lg text-sm font-medium outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100"
                                                    />
                                                </div>
                                                <div className="sm:col-span-2">
                                                    <label className="block text-[11px] font-semibold text-slate-500 mb-1 uppercase tracking-wider">Category Tag</label>
                                                    <input
                                                        type="text"
                                                        value={h.tag || ''}
                                                        onChange={(e) => updateHeading(idx, 'tag', e.target.value)}
                                                        placeholder="e.g. High Yield"
                                                        className="w-full p-2 border border-slate-200 rounded-lg text-sm outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100"
                                                    />
                                                </div>
                                                <div className="sm:col-span-1">
                                                    <label className="block text-[11px] font-semibold text-slate-500 mb-1 uppercase tracking-wider">Read Time</label>
                                                    <input
                                                        type="text"
                                                        value={h.readTime || ''}
                                                        onChange={(e) => updateHeading(idx, 'readTime', e.target.value)}
                                                        placeholder="5 mins"
                                                        className="w-full p-2 border border-slate-200 rounded-lg text-sm outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100"
                                                    />
                                                </div>
                                            </div>

                                            {/* Summary */}
                                            <div>
                                                <label className="block text-[11px] font-semibold text-slate-500 mb-1 uppercase tracking-wider">Summary (optional)</label>
                                                <input
                                                    type="text"
                                                    value={h.summary || ''}
                                                    onChange={(e) => updateHeading(idx, 'summary', e.target.value)}
                                                    placeholder="Brief summary shown below the topic heading"
                                                    className="w-full p-2 border border-slate-200 rounded-lg text-sm outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100"
                                                />
                                            </div>

                                            {/* Key Takeaways */}
                                            <div>
                                                <div className="flex items-center justify-between mb-1.5">
                                                    <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                                                        <Sparkles size={11} className="text-amber-500" /> Key Takeaways
                                                    </label>
                                                    <button type="button" onClick={() => addTakeaway(idx)} className="text-[11px] text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer">
                                                        + Add
                                                    </button>
                                                </div>
                                                {(h.keyTakeaways || []).length === 0 ? (
                                                    <p className="text-[11px] text-slate-400 italic">No takeaways yet. Click "+ Add" to create exam-focused bullet points.</p>
                                                ) : (
                                                    <div className="space-y-1.5">
                                                        {(h.keyTakeaways || []).map((t, tIdx) => (
                                                            <div key={tIdx} className="flex items-start gap-1.5">
                                                                <span className="text-amber-500 mt-2 shrink-0">•</span>
                                                                <input
                                                                    type="text"
                                                                    value={t}
                                                                    onChange={(e) => updateTakeaway(idx, tIdx, e.target.value)}
                                                                    placeholder="Key point for quick revision..."
                                                                    className="flex-1 p-1.5 border border-slate-200 rounded text-xs outline-none focus:border-indigo-400"
                                                                />
                                                                <button type="button" onClick={() => removeTakeaway(idx, tIdx)} className="p-1 text-red-300 hover:text-red-500 cursor-pointer shrink-0" title="Remove">
                                                                    <X size={12} />
                                                                </button>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>

                                            {/* Main Content (Markdown) */}
                                            <div>
                                                <label className="block text-[11px] font-semibold text-slate-500 mb-1 uppercase tracking-wider">
                                                    Notes Content (Markdown)
                                                </label>
                                                <textarea
                                                    value={h.content || ''}
                                                    onChange={(e) => updateHeading(idx, 'content', e.target.value)}
                                                    placeholder="Write notes in Markdown format. Use ### for sub-headings, **bold**, *italic*, | for tables, - for bullet lists, $ for math..."
                                                    rows={14}
                                                    className="w-full p-3 border border-slate-200 rounded-lg font-mono text-xs outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 bg-slate-50/80 leading-relaxed resize-y"
                                                />
                                                <p className="text-[10px] text-slate-400 mt-1">
                                                    Supports: **bold**, *italic*, ### headings, tables ( | ), bullet lists ( - ), numbered lists, math ($x^2$), KaTeX formulas
                                                </p>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ))}

                            {/* Add Topic Button */}
                            <button
                                type="button"
                                onClick={addNewTopic}
                                className="w-full flex items-center justify-center gap-1.5 py-2.5 border-2 border-dashed border-slate-200 rounded-xl text-xs font-semibold text-slate-500 hover:text-indigo-600 hover:border-indigo-300 hover:bg-indigo-50/30 transition-colors cursor-pointer"
                            >
                                <Plus size={14} /> Add New Topic
                            </button>
                        </>
                    )}
                </div>
            )}

            {/* ═══════════ Markdown Import Tab ═══════════ */}
            {activeTab === 'markdown' && (
                <div className="space-y-3">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-slate-500">
                            Paste your Markdown notes below. Use <code className="bg-slate-100 px-1 py-0.5 rounded text-[10px] font-mono"># Heading</code> or <code className="bg-slate-100 px-1 py-0.5 rounded text-[10px] font-mono">## Heading</code> to separate topics.
                        </p>
                    </div>
                    <textarea
                        value={rawInput}
                        onChange={(e) => {
                            const val = e.target.value;
                            setRawInput(val);
                            if (val.trim()) {
                                const parsed = markdownToHeadings(val, title);
                                if (parsed.length > 0) {
                                    setParseError(null);
                                    persistChanges(parsed);
                                }
                            }
                        }}
                        onBlur={() => {
                            if (rawInput.trim()) {
                                const parsed = markdownToHeadings(rawInput, title);
                                if (parsed.length > 0) {
                                    persistChanges(parsed);
                                }
                            }
                        }}
                        placeholder={`# Topic 1: Introduction\n\nYour notes content here...\n\n## Sub-section\n\n- Bullet point\n- Another point\n\n# Topic 2: Advanced Concepts\n\nMore content with **bold** and *italic*...`}
                        rows={16}
                        className="w-full p-3 border border-slate-200 rounded-lg font-mono text-xs outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 bg-slate-50/80 leading-relaxed resize-y"
                    />
                    <div className="flex items-center justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                            <Upload size={13} /> Upload .md File
                        </button>
                        <button
                            type="button"
                            onClick={handleImportFromMarkdown}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-lg hover:bg-indigo-700 cursor-pointer"
                        >
                            <Wand2 size={13} /> Convert to Topics
                        </button>
                    </div>
                </div>
            )}

            {/* ═══════════ HTML Import Tab ═══════════ */}
            {activeTab === 'html' && (
                <div className="space-y-3">
                    <p className="text-xs text-slate-500">
                        Paste your HTML content below. Use <code className="bg-slate-100 px-1 py-0.5 rounded text-[10px] font-mono">&lt;h1&gt;</code>, <code className="bg-slate-100 px-1 py-0.5 rounded text-[10px] font-mono">&lt;h2&gt;</code>, or <code className="bg-slate-100 px-1 py-0.5 rounded text-[10px] font-mono">&lt;h3&gt;</code> tags to separate topics.
                    </p>
                    <textarea
                        value={rawInput}
                        onChange={(e) => {
                            const val = e.target.value;
                            setRawInput(val);
                            if (val.trim()) {
                                const parsed = htmlToHeadings(val, title);
                                if (parsed.length > 0) {
                                    setParseError(null);
                                    persistChanges(parsed);
                                }
                            }
                        }}
                        onBlur={() => {
                            if (rawInput.trim()) {
                                const parsed = htmlToHeadings(rawInput, title);
                                if (parsed.length > 0) {
                                    persistChanges(parsed);
                                }
                            }
                        }}
                        placeholder={`<h1>Topic 1: Introduction</h1>\n<p>Your notes content here...</p>\n<ul>\n  <li>Bullet point</li>\n</ul>\n\n<h2>Topic 2: Advanced Concepts</h2>\n<p>More content with <strong>bold</strong> text...</p>`}
                        rows={16}
                        className="w-full p-3 border border-slate-200 rounded-lg font-mono text-xs outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 bg-slate-50/80 leading-relaxed resize-y"
                    />
                    <div className="flex items-center justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                            <Upload size={13} /> Upload .html File
                        </button>
                        <button
                            type="button"
                            onClick={handleImportFromHTML}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-lg hover:bg-indigo-700 cursor-pointer"
                        >
                            <Wand2 size={13} /> Convert to Topics
                        </button>
                    </div>
                </div>
            )}

            {/* ═══════════ JSON Tab ═══════════ */}
            {activeTab === 'json' && (
                <div className="space-y-3">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-slate-500">Raw JSON structure for advanced editing.</p>
                        <button
                            type="button"
                            onClick={handleCopyJson}
                            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700 cursor-pointer"
                        >
                            {copied ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                            {copied ? 'Copied!' : 'Copy'}
                        </button>
                    </div>
                    <textarea
                        value={value || ''}
                        onChange={(e) => handleJsonChange(e.target.value)}
                        onBlur={handleJsonBlur}
                        rows={18}
                        className={`w-full p-3 border rounded-lg font-mono text-xs outline-none bg-slate-50/80 leading-relaxed resize-y ${
                            parseError ? 'border-red-300 focus:border-red-400 focus:ring-1 focus:ring-red-100' : 'border-slate-200 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100'
                        }`}
                        spellCheck={false}
                    />
                </div>
            )}

            {/* ═══════════ Preview Modal ═══════════ */}
            {previewOpen && (
                <div className="fixed inset-0 z-[99999] bg-black/50" onClick={() => setPreviewOpen(false)}>
                    <div className="w-full h-full" onClick={(e) => e.stopPropagation()}>
                        <ENotesViewer
                            content={{ title: title, url: value }}
                            chapterTitle={title}
                            onClose={() => setPreviewOpen(false)}
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
