'use client';

import React, { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import {
    Plus, Trash2, ChevronUp, ChevronDown, GripVertical,
    FileText, Upload, Code, Eye, X, Copy, Check,
    BookOpen, Sparkles, FileUp, FileCode,
    Wand2, AlertCircle, RotateCcw, Layers, Link2, ClipboardCheck,
    Table2, Lightbulb, AlertTriangle, Sigma, Heading3, Bold, Loader2, Zap
} from 'lucide-react';
import dynamic from 'next/dynamic';
import {
    estimateReadTime,
    headingsToHtml,
    headingsToMarkdown,
    htmlToHeadings,
    markdownToHeadings,
    smartGroupHeadings,
    stripHtmlTags,
    cleanAndParseJson,
} from '@/lib/eNotesFormat';

const ENotesViewer = dynamic(() => import('./ENotesViewer'), { ssr: false });

/**
 * ENotesEditor — Rich admin editor + Authoring AI Studio for eNotes content.
 * Supports Visual (per-topic + snippet toolbar), Markdown, HTML, and raw JSON editing modes.
 */
export default function ENotesEditor({ value, onChange, title, onTitleChange }) {
    const [activeTab, setActiveTab] = useState('visual'); // 'visual' | 'markdown' | 'html' | 'json'
    const [rawInput, setRawInput] = useState('');
    const [smartGroup, setSmartGroup] = useState(true);
    const [parseError, setParseError] = useState(null);
    const [previewOpen, setPreviewOpen] = useState(false);
    const [expandedTopic, setExpandedTopic] = useState(0);
    const [copied, setCopied] = useState(false);
    const fileInputRef = useRef(null);
    const bodyTextareaRefs = useRef({});
    const rawDirtyRef = useRef(false);
    const rawSyncTimerRef = useRef(null);

    useEffect(() => {
        return () => {
            if (rawSyncTimerRef.current) clearTimeout(rawSyncTimerRef.current);
        };
    }, []);

    // AI Authoring Agent state
    const [aiProvider, setAiProvider] = useState('nvidia');
    const [examStandard, setExamStandard] = useState('TNPSC / State PSC Competitive Exam');
    const [formatMode, setFormatMode] = useState(() => /quick\s*revision|qrc|chart|cheat\s*sheet/i.test(title || '') ? 'qrc' : 'enotes');
    const [aiBusy, setAiBusy] = useState(null); // null | 'structure' | 'pyq' | 'audit' | `topic-${idx}`

    useEffect(() => {
        if (/quick\s*revision|qrc|chart|cheat\s*sheet/i.test(title || '')) {
            setFormatMode('qrc');
        }
    }, [title]);
    const [aiStatusBanner, setAiStatusBanner] = useState(null); // { type: 'success'|'info'|'error', message }
    const [undoSnapshot, setUndoSnapshot] = useState(null);
    const [auditResult, setAuditResult] = useState(null);
    const [showSyllabusBox, setShowSyllabusBox] = useState(false);
    const [syllabusParsing, setSyllabusParsing] = useState(false);
    const syllabusFileRef = useRef(null);
    const [showPromptModal, setShowPromptModal] = useState(false);
    const [promptModalTab, setPromptModalTab] = useState('qrc_html'); // 'qrc_html' | 'qrc_json' | 'enotes'
    const [promptCopied, setPromptCopied] = useState(false);

    // Parse the current JSON value into structured data
    const eNotesData = useMemo(() => {
        if (!value) return { title: title || '', subject: '', syllabus: '', headings: [] };
        try {
            const parsed = typeof value === 'string' ? cleanAndParseJson(value) : value;
            return parsed || { title: title || '', subject: '', syllabus: '', headings: [] };
        } catch {
            return { title: title || '', subject: '', syllabus: '', headings: [] };
        }
    }, [value, title]);

    const headings = eNotesData.headings || [];
    const syllabusText = eNotesData.syllabus || '';

    // Battle-tested prompts for ChatGPT, Gemini, or Claude
    const generatedPrompts = useMemo(() => {
        const effectiveTitle = (title || eNotesData.title || 'Course Unit / Chapter').trim();
        const effectiveSyllabus = (syllabusText || '').trim() || '[Paste your unit syllabus topics / subtopics here]';
        const effectiveExam = (examStandard || 'TNPSC / State PSC Competitive Exam').trim();

        const qrcHtml = `You are an Elite Competitive Exam Content Architect and Chief Question Setter.
Your task is to take an official syllabus outline and synthesize an ultra-dense, exam-ready QUICK REVISION CHART (QRC) in clean HTML format.

Strict Rules:
- NEVER write conversational introductions, historical prose essays, or textbook filler.
- Every topic MUST be delivered as a high-yield tabular revision matrix with exact codal values, articles, formulas, and exam traps.
- Render all mathematical equations, limits, and ratios in clean display KaTeX ($$...$$).
- Output CLEAN HTML with <h2>, <h3>, <table>, <ul>, and callout <blockquote> tags only. Do NOT wrap in markdown codeblocks (no \`\`\`html).

TITLE: "${effectiveTitle}"
TARGET EXAM: "${effectiveExam}"

OFFICIAL SYLLABUS:
"""
${effectiveSyllabus}
"""

FORMAT TEMPLATE FOR EACH TOPIC:
<h2>1. [Topic Heading]</h2>
<p><strong>Summary:</strong> [1-line rapid scan note < 15 words]</p>

<h3>High-Yield Key Takeaways</h3>
<ul>
  <li><strong>Key Fact:</strong> [Razor-sharp takeaway < 12 words]</li>
  <li><strong>Key Fact:</strong> [Razor-sharp takeaway < 12 words]</li>
  <li><strong>Key Fact:</strong> [Razor-sharp takeaway < 12 words]</li>
</ul>

<h3>Quick Revision Matrix</h3>
<table border="1" cellpadding="6" cellspacing="0" style="border-collapse: collapse; width: 100%;">
  <thead>
    <tr style="background-color: #f1f5f9;">
      <th style="text-align: left;">Concept / Sub-Topic</th>
      <th style="text-align: left;">Key Value / Article / Formula / Provision</th>
      <th style="text-align: left;">Exam Tip &amp; Trap Angle</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>[Concept 1]</strong></td>
      <td>[Exact value, article, or KaTeX formula $$...$$]</td>
      <td>[High-yield tip or common confusion]</td>
    </tr>
    <!-- Include 4 to 8 dense rows covering all tested codal values, formulas, or articles -->
  </tbody>
</table>

<blockquote style="background: #fff1f2; border-left: 4px solid #f43f5e; padding: 8px 12px; margin: 12px 0;">
  <strong>[!TRAP] Exam Pitfall:</strong> [Common trick options, exceptions, negative-marking pitfalls]
</blockquote>

<blockquote style="background: #eff6ff; border-left: 4px solid #3b82f6; padding: 8px 12px; margin: 12px 0;">
  <strong>[!MNEMONIC] Memory Code:</strong> [Practical acronym / formula trick for rapid recall]
</blockquote>
<hr/>`;

        const qrcJson = `You are an Elite Competitive Exam Content Architect and Chief Question Setter.
Your task is to take an official syllabus outline and synthesize an ultra-dense, exam-ready QUICK REVISION CHART (QRC) matrix from scratch.

Strict Rules:
- NEVER write conversational introductions, historical prose essays, or textbook filler.
- Every topic MUST be delivered as a high-yield tabular revision matrix with exact codal values, articles, formulas, and exam traps.
- Respond strictly in valid JSON format matching the schema below. No conversational preamble.

TITLE: "${effectiveTitle}"
TARGET EXAM: "${effectiveExam}"

OFFICIAL SYLLABUS:
"""
${effectiveSyllabus}
"""

GENERATION INSTRUCTIONS (STRICT):
1. SYLLABUS BREAKDOWN:
   - Identify every distinct topic and sub-topic mentioned in the syllabus.
   - Generate exactly one structured revision card per topic (keep them sequentially ordered).

2. ZERO PROSE / 100% TABULAR REVISION MATRIX:
   - Do NOT write introductory paragraphs or narrative explanations.
   - Format each topic's "content" as a crisp Markdown Comparison / Classification Table:
     | Concept / Sub-Topic | Key Value / Article / Formula / Provision | Exam Tip & Trap Angle |
     |---|---|---|
   - Include 4 to 8 dense table rows covering authentic facts, years, constitutional articles, amendments, codal limits, or formulas.

3. DISPLAY FORMULAS (KATEX):
   - Render all numerical limits, mathematical equations, and ratios in clean display KaTeX ($$...$$).

4. MANDATORY EXAM CALLOUTS (Must append to "content"):
   - Exactly 1 > [!TRAP] callout: Highlighting common trick options, exceptions, or negative-marking pitfalls.
   - Exactly 1 > [!MNEMONIC] callout: A practical memory trick / acronym for rapid recall.

5. HIGH-DENSITY METADATA:
   - heading: Numbered topic title (e.g. "1. Constitutional Issues").
   - tag: Choose strictly from ["Comparison Table", "Formula Chart", "High Yield", "Exam Trap", "Rapid Fact Sheet"].
   - summary: 1-line rapid scan note (< 15 words).
   - keyTakeaways: Exactly 3 to 5 razor-sharp bullet points (< 12 words each).

OUTPUT JSON SCHEMA:
{
  "title": "${effectiveTitle}",
  "headings": [
    {
      "id": "topic-1",
      "heading": "1. [Topic Title]",
      "tag": "Comparison Table",
      "summary": "1-line rapid scan note",
      "readTime": "2 mins",
      "keyTakeaways": [
        "Takeaway bullet 1",
        "Takeaway bullet 2",
        "Takeaway bullet 3"
      ],
      "content": "| Concept / Sub-Topic | Key Value / Article / Provision | Exam Tip & Trap Angle |\\n|---|---|---|\\n| ... | ... | ... |\\n\\n> [!TRAP] ...\\n\\n> [!MNEMONIC] ..."
    }
  ]
}`;

        const enotes = `You are an Expert Subject Matter Specialist and Senior Professor.
Your task is to take an official syllabus outline and author a comprehensive, in-depth digital eNotes module.

TITLE: "${effectiveTitle}"
TARGET EXAM / AUDIENCE: "${effectiveExam}"

OFFICIAL SYLLABUS:
"""
${effectiveSyllabus}
"""

AUTHORING GUIDELINES:
1. Cover every syllabus topic and sub-topic thoroughly with deep theoretical explanations, standard derivations, and real-world engineering/governance applications.
2. For each topic:
   - Provide 3 to 5 high-yield bullet takeaways.
   - Structure into clear sub-sections with bold headings.
   - Include comparison tables where multiple mechanisms, classifications, or components are discussed.
   - Render all formulas in clean KaTeX ($$...$$).
3. Output format: Clean HTML with <h2>, <h3>, <p>, <ul>, <table>, and <blockquote> tags for notes/traps.`;

        return {
            qrc_html: qrcHtml,
            qrc_json: qrcJson,
            enotes,
        };
    }, [title, eNotesData.title, syllabusText, examStandard]);

    const handleCopyPromptText = () => {
        const textToCopy = generatedPrompts[promptModalTab] || '';
        if (!textToCopy) return;
        navigator.clipboard.writeText(textToCopy);
        setPromptCopied(true);
        setTimeout(() => setPromptCopied(false), 2000);
    };

    // Persist changes back to parent
    const persistChanges = useCallback((newHeadings, extraFields = {}) => {
        const updated = {
            ...eNotesData,
            title: title || eNotesData.title,
            formatMode: formatMode || eNotesData.formatMode || 'enotes',
            ...extraFields,
            headings: newHeadings,
        };
        onChange(JSON.stringify(updated, null, 2));
    }, [eNotesData, onChange, title, formatMode]);

    const saveUndoPoint = useCallback((label) => {
        setUndoSnapshot({ label, value: value || '' });
    }, [value]);

    const handleUndo = () => {
        if (!undoSnapshot) return;
        onChange(undoSnapshot.value);
        setAiStatusBanner({ type: 'info', message: `Reverted "${undoSnapshot.label}".` });
        setUndoSnapshot(null);
    };

    // ─── Visual Editor Handlers ───────────────────────────────────────

    const updateHeading = (index, field, val) => {
        rawDirtyRef.current = false;
        const updated = [...headings];
        updated[index] = { ...updated[index], [field]: val };
        persistChanges(updated);
    };

    const insertSnippetAtCursor = (topicIdx, snippetText, selectOffsetFromEnd = 0) => {
        const current = headings[topicIdx]?.content || '';
        const el = bodyTextareaRefs.current[topicIdx];
        if (!el) {
            const next = current ? `${current.trimEnd()}\n\n${snippetText}` : snippetText;
            updateHeading(topicIdx, 'content', next);
            return;
        }

        const start = typeof el.selectionStart === 'number' ? el.selectionStart : current.length;
        const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : current.length;
        const needsLeadBreak = start > 0 && current[start - 1] !== '\n' && snippetText.startsWith('\n') === false && snippetText.includes('\n');
        const inserted = (needsLeadBreak ? '\n\n' : '') + snippetText;
        const nextVal = current.slice(0, start) + inserted + current.slice(end);
        updateHeading(topicIdx, 'content', nextVal);

        requestAnimationFrame(() => {
            el.focus();
            const pos = start + inserted.length - selectOffsetFromEnd;
            el.setSelectionRange(pos, pos);
        });
    };

    const addNewTopic = () => {
        rawDirtyRef.current = false;
        const idx = headings.length + 1;
        const newHeading = {
            id: `topic-${idx}`,
            level: 'chapter',
            heading: `${idx}. New Topic`,
            tag: '',
            summary: '',
            readTime: '5 mins',
            keyTakeaways: [],
            content: '### Section Title\n\nWrite your notes content here using **Markdown** formatting.\n\n- Bullet point 1\n- Bullet point 2\n\n| Column A | Column B |\n|---|---|\n| Data 1 | Data 2 |\n\n> [!HIGH-YIELD] Add an important exam point here.',
        };
        persistChanges([...headings, newHeading]);
        setExpandedTopic(headings.length);
    };

    const deleteTopic = (index) => {
        if (!confirm(`Delete topic "${headings[index]?.heading}"? This cannot be undone.`)) return;
        rawDirtyRef.current = false;
        const updated = headings.filter((_, i) => i !== index);
        persistChanges(updated);
        if (expandedTopic >= updated.length) setExpandedTopic(Math.max(0, updated.length - 1));
    };

    const moveTopic = (index, direction) => {
        const newIndex = index + direction;
        if (newIndex < 0 || newIndex >= headings.length) return;
        rawDirtyRef.current = false;
        const updated = [...headings];
        [updated[index], updated[newIndex]] = [updated[newIndex], updated[index]];
        persistChanges(updated);
        setExpandedTopic(newIndex);
    };

    const addTakeaway = (topicIndex) => {
        rawDirtyRef.current = false;
        const updated = [...headings];
        const takeaways = [...(updated[topicIndex].keyTakeaways || []), ''];
        updated[topicIndex] = { ...updated[topicIndex], keyTakeaways: takeaways };
        persistChanges(updated);
    };

    const updateTakeaway = (topicIndex, takeawayIndex, val) => {
        rawDirtyRef.current = false;
        const updated = [...headings];
        const takeaways = [...(updated[topicIndex].keyTakeaways || [])];
        takeaways[takeawayIndex] = val;
        updated[topicIndex] = { ...updated[topicIndex], keyTakeaways: takeaways };
        persistChanges(updated);
    };

    const removeTakeaway = (topicIndex, takeawayIndex) => {
        rawDirtyRef.current = false;
        const updated = [...headings];
        const takeaways = (updated[topicIndex].keyTakeaways || []).filter((_, i) => i !== takeawayIndex);
        updated[topicIndex] = { ...updated[topicIndex], keyTakeaways: takeaways };
        persistChanges(updated);
    };

    // ─── Smart Deterministic Restructuring (Instant, Zero AI Cost) ─────

    const handleSmartGroupExisting = () => {
        if (headings.length < 2) return;
        saveUndoPoint('Smart Group Subtopics');
        const grouped = smartGroupHeadings(headings);
        rawDirtyRef.current = false;
        persistChanges(grouped);
        setExpandedTopic(0);
        setAiStatusBanner({
            type: 'success',
            message: `Reorganized ${headings.length} flat entries into ${grouped.length} structured chapter/section cards (subtopics nested inside as H3).`,
        });
    };

    // ─── AI Authoring Agent Actions ───────────────────────────────────

    const callAiAuthoringApi = async (payload) => {
        const res = await fetch('/api/admin/enotes/ai-agent', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
            throw new Error(data.error || `Request failed (${res.status})`);
        }
        return data;
    };

    const handleAiStructureUnit = async () => {
        const hasRawInTab = (activeTab === 'html' || activeTab === 'markdown') && rawInput.trim().length > 0;
        if (!hasRawInTab && headings.length === 0) {
            setParseError('Add some notes in Visual, Markdown, or HTML tab first.');
            return;
        }

        setParseError(null);
        setAiBusy('structure');
        setAiStatusBanner({
            type: 'info',
            message: formatMode === 'qrc'
                ? 'QRC Engine is condensing concepts into tables, formulas ($$...$$), mnemonics, and trap callouts...'
                : 'Authoring Agent is grouping chapters, formatting tables & callouts, and generating High-Yield Takeaways...',
        });

        try {
            saveUndoPoint(formatMode === 'qrc' ? 'AI Generate QRC' : 'AI Structure & Enrich');
            const data = await callAiAuthoringApi({
                action: 'structure_unit',
                rawContent: hasRawInTab && rawDirtyRef.current ? rawInput : '',
                inputFormat: activeTab === 'html' ? 'html' : activeTab === 'markdown' ? 'markdown' : 'auto',
                existingHeadings: (!hasRawInTab || !rawDirtyRef.current) ? headings : [],
                title: title || eNotesData.title || 'eNotes Module',
                examStandard,
                syllabusText,
                provider: aiProvider,
                formatMode,
            });

            rawDirtyRef.current = false;
            persistChanges(data.headings);
            setActiveTab('visual');
            setExpandedTopic(0);

            const st = data.stats || {};
            const compTxt = typeof st.compressionPercent === 'number' && st.compressionPercent > 0
                ? ` • Compressed by ${st.compressionPercent}% (${st.wordsBefore?.toLocaleString()} -> ${st.wordsAfter?.toLocaleString()} words)`
                : (st.wordsAfter ? ` • Total ${st.wordsAfter?.toLocaleString()} words` : '');
            setAiStatusBanner({
                type: 'success',
                message: formatMode === 'qrc'
                    ? `⚡ QRC Revision Matrix Generated (${data.usedProvider || aiProvider}): ${st.afterTopics || data.headings.length} chapters, ${st.takeawaysGenerated || 0} Key Takeaways${compTxt}.`
                    : `AI Authoring complete (${data.usedProvider || aiProvider}): ${st.beforeTopics || headings.length} -> ${st.afterTopics || data.headings.length} structured chapters, ${st.takeawaysGenerated || 0} Key Takeaways generated.`,
            });
        } catch (err) {
            setAiStatusBanner({ type: 'error', message: `AI Structure failed: ${err.message}` });
        } finally {
            setAiBusy(null);
        }
    };

    const handleAiSingleTopic = async (topicIdx, subAction) => {
        const topic = headings[topicIdx];
        if (!topic) return;

        setAiBusy(`topic-${topicIdx}`);
        try {
            saveUndoPoint(`AI Topic Action (${topic.heading || 'Topic'})`);
            const data = await callAiAuthoringApi({
                action: 'enrich_topic',
                topic,
                subAction,
                title: title || eNotesData.title || 'eNotes Module',
                examStandard,
                provider: aiProvider,
                formatMode,
            });

            rawDirtyRef.current = false;
            const updated = [...headings];
            updated[topicIdx] = data.topic;
            persistChanges(updated);
            const st = data.stats || {};
            const compTxt = typeof st.compressionPercent === 'number' && st.compressionPercent > 0
                ? ` (${st.wordsBefore} -> ${st.wordsAfter} words, -${st.compressionPercent}%)`
                : '';
            setAiStatusBanner({
                type: 'success',
                message: `Updated "${data.topic.heading}" via ${data.usedProvider || aiProvider}${compTxt}.`,
            });
        } catch (err) {
            setAiStatusBanner({ type: 'error', message: `AI Topic Spark failed: ${err.message}` });
        } finally {
            setAiBusy(null);
        }
    };

    const handleAiLinkPyqs = async () => {
        if (headings.length === 0) {
            setParseError('Structure or add topics before linking Question Bank PYQs.');
            return;
        }
        setParseError(null);
        setAiBusy('pyq');
        setAiStatusBanner({
            type: 'info',
            message: 'Scanning Question Bank MCQs and matching recurring PYQ concepts to each topic...',
        });

        try {
            saveUndoPoint('Link Question Bank PYQs');
            const data = await callAiAuthoringApi({
                action: 'link_pyqs',
                existingHeadings: headings,
                title: title || eNotesData.title || 'eNotes Module',
                provider: aiProvider,
            });

            rawDirtyRef.current = false;
            persistChanges(data.headings);
            const st = data.stats || {};
            setAiStatusBanner({
                type: st.totalLinks > 0 ? 'success' : 'info',
                message: st.totalLinks > 0
                    ? `Scanned ${st.scannedQuestions} bank MCQs: linked ${st.totalLinks} PYQs across ${st.linkedTopics} topics (${data.usedProvider}).`
                    : `Scanned Question Bank (keywords: ${(st.keywords || []).slice(0, 5).join(', ')}). No matching MCQs found yet in Question Bank.`,
            });
        } catch (err) {
            setAiStatusBanner({ type: 'error', message: `PYQ Linker failed: ${err.message}` });
        } finally {
            setAiBusy(null);
        }
    };

    const updateSyllabusText = (nextSyllabus) => {
        persistChanges(headings, { syllabus: nextSyllabus });
    };

    const handleSyllabusFileUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        e.target.value = '';
        setSyllabusParsing(true);
        try {
            const ext = file.name.split('.').pop()?.toLowerCase();
            if (ext === 'pdf') {
                const pdfjs = await import('pdfjs-dist');
                pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
                const arrayBuf = await file.arrayBuffer();
                const doc = await pdfjs.getDocument({ data: arrayBuf }).promise;
                const pagesText = [];
                const limit = Math.min(doc.numPages, 25);
                for (let p = 1; p <= limit; p++) {
                    const page = await doc.getPage(p);
                    const tc = await page.getTextContent();
                    const line = tc.items.map(it => it.str).join(' ');
                    if (line.trim()) pagesText.push(line.trim());
                }
                const extracted = pagesText.join('\n\n').slice(0, 12000);
                if (!extracted.trim()) throw new Error('Could not extract selectable text from PDF.');
                updateSyllabusText(extracted);
                setShowSyllabusBox(true);
                setAiStatusBanner({
                    type: 'success',
                    message: `Extracted syllabus from "${file.name}" (${doc.numPages} page${doc.numPages > 1 ? 's' : ''}). Edit down to the current unit if needed before auditing.`,
                });
            } else {
                const text = await file.text();
                updateSyllabusText(text.slice(0, 12000));
                setShowSyllabusBox(true);
                setAiStatusBanner({ type: 'success', message: `Loaded syllabus from "${file.name}".` });
            }
        } catch (err) {
            setAiStatusBanner({ type: 'error', message: `Syllabus upload failed: ${err.message}` });
        } finally {
            setSyllabusParsing(false);
        }
    };

    const handleAiAuditGaps = async () => {
        if (headings.length === 0) {
            setParseError('Add topics before running Syllabus Gap Audit.');
            return;
        }
        setParseError(null);
        setAiBusy('audit');
        try {
            const data = await callAiAuthoringApi({
                action: 'audit_gaps',
                existingHeadings: headings,
                title: title || eNotesData.title || 'eNotes Module',
                examStandard,
                syllabusText,
                provider: aiProvider,
            });
            setAuditResult({ ...data.audit, usedProvider: data.usedProvider });
        } catch (err) {
            setAiStatusBanner({ type: 'error', message: `Gap Audit failed: ${err.message}` });
        } finally {
            setAiBusy(null);
        }
    };

    const insertGapTopic = (gap) => {
        saveUndoPoint(`Insert Gap "${gap.suggestedHeading || gap.title}"`);
        rawDirtyRef.current = false;
        const newTopic = {
            id: `topic-${headings.length + 1}`,
            level: 'chapter',
            heading: gap.suggestedHeading || gap.title || 'New Exam Focus Topic',
            tag: 'High Yield',
            summary: gap.reason || '',
            readTime: estimateReadTime(gap.draftContent || ''),
            keyTakeaways: Array.isArray(gap.draftTakeaways) ? gap.draftTakeaways : [],
            content: gap.draftContent || '',
        };
        const updated = [...headings, newTopic];
        persistChanges(updated);
        setExpandedTopic(updated.length - 1);
        setActiveTab('visual');
        setAuditResult(prev => prev ? { ...prev, gaps: prev.gaps.filter(g => g !== gap) } : prev);
        setAiStatusBanner({
            type: 'success',
            message: `Inserted "${newTopic.heading}" at topic #${updated.length}.`,
        });
    };

    const appendGapToTopic = (gap) => {
        const targetIdx = Number(gap?.targetTopicIndex);
        if (!Number.isInteger(targetIdx) || !headings[targetIdx]) {
            insertGapTopic(gap);
            return;
        }
        saveUndoPoint(`Expand "${headings[targetIdx].heading}"`);
        rawDirtyRef.current = false;
        const updated = [...headings];
        const target = updated[targetIdx];
        const addBlock = `### ${gap.suggestedHeading || gap.title}\n\n${gap.draftContent || ''}`;
        const nextContent = target.content ? `${target.content.trim()}\n\n${addBlock}` : addBlock;
        const mergedTakeaways = Array.from(new Set([
            ...(Array.isArray(target.keyTakeaways) ? target.keyTakeaways : []),
            ...(Array.isArray(gap.draftTakeaways) ? gap.draftTakeaways : []),
        ]));
        updated[targetIdx] = {
            ...target,
            keyTakeaways: mergedTakeaways,
            content: nextContent,
            readTime: estimateReadTime(nextContent),
        };
        persistChanges(updated);
        setExpandedTopic(targetIdx);
        setActiveTab('visual');
        setAuditResult(prev => prev ? { ...prev, gaps: prev.gaps.filter(g => g !== gap) } : prev);
        setAiStatusBanner({
            type: 'success',
            message: `Expanded "${target.heading}" with "${gap.title}".`,
        });
    };

    // ─── Import Handlers ──────────────────────────────────────────────

    const syncRawToHeadings = useCallback((text, mode, useSmartGroup) => {
        if (mode !== 'markdown' && mode !== 'html') return null;
        if (!text || !text.trim()) {
            rawDirtyRef.current = false;
            setParseError(null);
            persistChanges([]);
            return [];
        }
        const newHeadings = mode === 'html'
            ? htmlToHeadings(text, title, { smartGroup: useSmartGroup })
            : markdownToHeadings(text, title, { smartGroup: useSmartGroup });
        if (newHeadings.length > 0) {
            rawDirtyRef.current = false;
            setParseError(null);
            persistChanges(newHeadings);
            return newHeadings;
        }
        return null;
    }, [persistChanges, title]);

    const scheduleRawSync = useCallback((text, mode, useSmartGroup) => {
        if (rawSyncTimerRef.current) clearTimeout(rawSyncTimerRef.current);
        rawSyncTimerRef.current = setTimeout(() => {
            syncRawToHeadings(text, mode, useSmartGroup);
        }, 200);
    }, [syncRawToHeadings]);

    const flushRawSync = useCallback((text = rawInput, mode = activeTab, useSmartGroup = smartGroup) => {
        if (rawSyncTimerRef.current) {
            clearTimeout(rawSyncTimerRef.current);
            rawSyncTimerRef.current = null;
        }
        return syncRawToHeadings(text, mode, useSmartGroup);
    }, [rawInput, activeTab, smartGroup, syncRawToHeadings]);

    const handleImportFromMarkdown = () => {
        if (!rawInput.trim()) {
            setParseError('Please paste or type your Markdown content first.');
            return;
        }
        setParseError(null);
        const newHeadings = markdownToHeadings(rawInput, title, { smartGroup });
        if (newHeadings.length === 0) {
            setParseError('No headings (# or ##) detected. Please structure your Markdown with heading separators.');
            return;
        }
        rawDirtyRef.current = false;
        persistChanges(newHeadings);
        setExpandedTopic(0);
        setActiveTab('visual');
    };

    const handleImportFromHTML = () => {
        if (!rawInput.trim()) {
            setParseError('Please paste or type your HTML content first.');
            return;
        }
        setParseError(null);
        const newHeadings = htmlToHeadings(rawInput, title, { smartGroup });
        if (newHeadings.length === 0) {
            setParseError('No heading tags (<h1>, <h2>, <h3>) found. Please structure your HTML with headings.');
            return;
        }
        rawDirtyRef.current = false;
        persistChanges(newHeadings);
        setExpandedTopic(0);
        setActiveTab('visual');
    };

    const handleJsonChange = (jsonStr) => {
        rawDirtyRef.current = false;
        const cleaned = cleanAndParseJson(jsonStr);
        if (cleaned && (cleaned.headings || Array.isArray(cleaned))) {
            setParseError(null);
            // If dirty artifacts (HTML tags, entities, backslashes) were present, format into clean JSON immediately
            if (jsonStr.includes('&#') || /<h[1-6]>/i.test(jsonStr) || /\\\r?\n/.test(jsonStr)) {
                const formatted = JSON.stringify(cleaned, null, 2);
                onChange(formatted);
                if (cleaned.title && onTitleChange) onTitleChange(cleaned.title);
                return;
            }
        }
        onChange(jsonStr);
    };

    const handleJsonBlur = () => {
        try {
            if (value) {
                const cleaned = cleanAndParseJson(value);
                if (!cleaned) throw new Error('Could not parse JSON structure');
            }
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
                    if (parsed.headings && Array.isArray(parsed.headings)) {
                        onChange(JSON.stringify(parsed, null, 2));
                        if (parsed.title && onTitleChange) onTitleChange(parsed.title);
                        rawDirtyRef.current = false;
                        setActiveTab('visual');
                    } else if (Array.isArray(parsed)) {
                        rawDirtyRef.current = false;
                        persistChanges(parsed);
                        setActiveTab('visual');
                    } else {
                        setParseError('JSON file must contain a "headings" array or be an array of heading objects.');
                    }
                } catch (err) {
                    setParseError('Invalid JSON file: ' + err.message);
                }
            } else if (ext === 'md' || ext === 'markdown') {
                const newHeadings = markdownToHeadings(text, title || file.name.replace(/\.\w+$/, ''), { smartGroup });
                if (newHeadings.length > 0) {
                    rawDirtyRef.current = false;
                    persistChanges(newHeadings);
                    setActiveTab('visual');
                } else {
                    rawDirtyRef.current = true;
                    setRawInput(text);
                    setActiveTab('markdown');
                    setParseError('No headings detected. Please review and add # or ## headers, then click "Convert to Topics".');
                }
            } else if (ext === 'html' || ext === 'htm') {
                const newHeadings = htmlToHeadings(text, title || file.name.replace(/\.\w+$/, ''), { smartGroup });
                if (newHeadings.length > 0) {
                    rawDirtyRef.current = false;
                    persistChanges(newHeadings);
                    setActiveTab('visual');
                } else {
                    rawDirtyRef.current = true;
                    setRawInput(text);
                    setActiveTab('html');
                    setParseError('No heading tags found. Please review and add <h1>/<h2> tags, then click "Convert to Topics".');
                }
            } else {
                rawDirtyRef.current = true;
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
    const totalWords = headings.reduce((sum, h) => {
        const plain = stripHtmlTags(h.content || '');
        return sum + (plain ? plain.split(/\s+/).length : 0);
    }, 0);
    const totalTakeaways = headings.reduce((sum, h) => sum + (Array.isArray(h.keyTakeaways) ? h.keyTakeaways.length : 0), 0);

    return (
        <div className="space-y-3">
            {/* Top Stats Bar */}
            <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                    {formatMode === 'qrc' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 shadow-2xs">
                            <Zap size={12} className="text-amber-600 fill-amber-500" /> QRC Mode
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-100/70 text-blue-800 border border-blue-200">
                            <BookOpen size={11} className="text-blue-600" /> eNotes
                        </span>
                    )}
                    <span className="text-xs text-slate-500 font-medium">
                        <strong className="text-slate-800">{topicCount}</strong> topic{topicCount !== 1 ? 's' : ''}
                    </span>
                    <span className="text-xs text-slate-500 font-medium">
                        ≈ <strong className="text-slate-800">{totalWords.toLocaleString()}</strong> words
                    </span>
                    <span className="text-xs text-slate-500 font-medium">
                        <strong className={totalTakeaways > 0 ? 'text-emerald-700' : 'text-amber-600'}>{totalTakeaways}</strong> takeaways
                    </span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                    {headings.length >= 4 && (
                        <button
                            type="button"
                            onClick={handleSmartGroupExisting}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                            title="Fold H3/lettered/unnumbered subtopics inside parent chapters cleanly (no AI needed)"
                        >
                            <Layers size={13} className="text-indigo-600" />
                            Group Subtopics
                        </button>
                    )}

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
                    {headings.length > 0 && (
                        <button
                            type="button"
                            onClick={() => setPreviewOpen(true)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer"
                        >
                            <Eye size={13} />
                            Preview
                        </button>
                    )}
                </div>
            </div>

            {/* ═══════════ AI Authoring Agent Studio Bar ═══════════ */}
            <div className={`rounded-xl border p-3 space-y-2.5 transition-all ${
                formatMode === 'qrc'
                    ? 'border-amber-300 bg-gradient-to-r from-amber-50/95 via-orange-50/75 to-yellow-50/90 shadow-2xs'
                    : 'border-indigo-200/80 bg-gradient-to-r from-indigo-50/80 via-violet-50/70 to-blue-50/80'
            }`}>
                <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                        <div className={`w-6 h-6 rounded-lg text-white flex items-center justify-center shrink-0 ${
                            formatMode === 'qrc' ? 'bg-amber-600 shadow-2xs' : 'bg-indigo-600'
                        }`}>
                            {formatMode === 'qrc' ? <Zap size={13} className="fill-white" /> : <Sparkles size={13} />}
                        </div>
                        <div>
                            <div className="flex items-center gap-1.5">
                                <h4 className={`text-xs font-extrabold leading-tight ${
                                    formatMode === 'qrc' ? 'text-amber-950' : 'text-indigo-950'
                                }`}>
                                    {formatMode === 'qrc' ? '⚡ Quick Revision Chart (QRC) Studio' : 'AI Authoring Studio'}
                                </h4>
                                {formatMode === 'qrc' && (
                                    <span className="text-[9.5px] font-extrabold px-1.5 py-0.2 rounded bg-amber-200/90 text-amber-900 border border-amber-300">
                                        Target: 65-75% Compression
                                    </span>
                                )}
                            </div>
                            <p className={`text-[10.5px] leading-tight ${
                                formatMode === 'qrc' ? 'text-amber-800/85' : 'text-indigo-700/80'
                            }`}>
                                {formatMode === 'qrc'
                                    ? 'Distills chapters into 2-col comparison tables, display formulas ($$...$$), memory mnemonics, and exam traps.'
                                    : 'Auto-group chapters, extract tables & exam takeaways, link Question Bank PYQs, or audit syllabus gaps.'}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                        <select
                            value={formatMode}
                            onChange={(e) => setFormatMode(e.target.value)}
                            disabled={Boolean(aiBusy)}
                            className={`text-[11px] font-bold rounded-lg px-2.5 py-1 outline-none cursor-pointer border transition-colors ${
                                formatMode === 'qrc'
                                    ? 'bg-amber-500 text-white border-amber-600 shadow-2xs'
                                    : 'bg-white text-indigo-950 border-indigo-200'
                            }`}
                            title="Content Mode: Comprehensive eNotes vs Quick Revision Chart"
                        >
                            <option value="enotes" className="bg-white text-slate-800">📖 Comprehensive eNotes</option>
                            <option value="qrc" className="bg-white text-slate-800">⚡ Quick Revision Chart (QRC)</option>
                        </select>
                        <select
                            value={aiProvider}
                            onChange={(e) => setAiProvider(e.target.value)}
                            disabled={Boolean(aiBusy)}
                            className="text-[11px] font-semibold bg-white border border-indigo-200 rounded-lg px-2 py-1 text-slate-700 outline-none cursor-pointer"
                            title="AI Model Engine"
                        >
                            <option value="nvidia">NVIDIA Nemotron 70B</option>
                            <option value="groq">Groq GPT-OSS 120B</option>
                            <option value="gemini">Gemini 3 Flash</option>
                            <option value="anthropic">Claude Haiku</option>
                            <option value="deepseek">DeepSeek Chat</option>
                        </select>
                        <select
                            value={examStandard}
                            onChange={(e) => setExamStandard(e.target.value)}
                            disabled={Boolean(aiBusy)}
                            className="text-[11px] font-semibold bg-white border border-indigo-200 rounded-lg px-2 py-1 text-slate-700 outline-none cursor-pointer"
                            title="Target Exam Pattern"
                        >
                            <option value="TNPSC / State PSC Competitive Exam">TNPSC / State PSC</option>
                            <option value="TNPSC Diploma / ITI Technical Standard">TNPSC Diploma / Tech</option>
                            <option value="GATE / IES / SSC-JE Engineering">GATE / IES / SSC-JE</option>
                        </select>
                    </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        type="button"
                        onClick={handleAiStructureUnit}
                        disabled={Boolean(aiBusy)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-wait ${
                            formatMode === 'qrc'
                                ? 'bg-amber-600 hover:bg-amber-700'
                                : 'bg-indigo-600 hover:bg-indigo-700'
                        }`}
                    >
                        {aiBusy === 'structure' ? <Loader2 size={13} className="animate-spin" /> : (formatMode === 'qrc' ? <Zap size={13} /> : <Wand2 size={13} />)}
                        {aiBusy === 'structure'
                            ? (formatMode === 'qrc' ? 'Generating Revision Chart...' : 'Structuring Unit...')
                            : (formatMode === 'qrc' ? 'AI Generate Revision Chart' : 'AI Structure & Takeaways')}
                    </button>

                    <button
                        type="button"
                        onClick={handleAiLinkPyqs}
                        disabled={Boolean(aiBusy) || headings.length === 0}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-800 hover:bg-amber-50 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    >
                        {aiBusy === 'pyq' ? <Loader2 size={13} className="animate-spin" /> : <Link2 size={13} />}
                        {aiBusy === 'pyq' ? 'Matching PYQs...' : 'Link Question Bank PYQs'}
                    </button>

                    <button
                        type="button"
                        onClick={handleAiAuditGaps}
                        disabled={Boolean(aiBusy) || headings.length === 0}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-indigo-200 text-indigo-800 hover:bg-indigo-50 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    >
                        {aiBusy === 'audit' ? <Loader2 size={13} className="animate-spin" /> : <ClipboardCheck size={13} />}
                        {aiBusy === 'audit' ? 'Auditing...' : 'Audit Syllabus Gaps'}
                    </button>

                    <button
                        type="button"
                        onClick={() => setShowSyllabusBox(v => !v)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                            syllabusText.trim()
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                        }`}
                        title="Paste or upload the official Unit syllabus so AI Gap Audit checks exact clauses"
                    >
                        <BookOpen size={12} />
                        {syllabusText.trim()
                            ? `Syllabus Attached (${syllabusText.trim().split(/\s+/).length}w)`
                            : '+ Add Official Syllabus'}
                    </button>

                    <button
                        type="button"
                        onClick={() => setShowPromptModal(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200 text-purple-900 hover:from-purple-100 hover:to-indigo-100 text-xs font-bold transition-all cursor-pointer shadow-2xs"
                        title="View and copy battle-tested prompts for ChatGPT, Gemini, or Claude"
                    >
                        <Copy size={12} className="text-purple-600" />
                        <span>Copy AI Prompt</span>
                    </button>

                    <input
                        ref={syllabusFileRef}
                        type="file"
                        accept=".txt,.md,.markdown,.pdf"
                        onChange={handleSyllabusFileUpload}
                        className="hidden"
                    />

                    {undoSnapshot && (
                        <button
                            type="button"
                            onClick={handleUndo}
                            disabled={Boolean(aiBusy)}
                            className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-[11px] font-bold cursor-pointer"
                            title={`Revert ${undoSnapshot.label}`}
                        >
                            <RotateCcw size={12} /> Undo
                        </button>
                    )}
                </div>

                {/* Collapsible Official Syllabus Input Drawer */}
                {showSyllabusBox && (
                    <div className="bg-white rounded-xl border border-indigo-200 p-3 space-y-2">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                            <div>
                                <p className="text-xs font-extrabold text-slate-800">
                                    Official Unit Syllabus (Saved with this eNote)
                                </p>
                                <p className="text-[10.5px] text-slate-500">
                                    Paste your TNPSC / Diploma / GATE unit syllabus bullets or upload PDF/TXT. Used by Gap Audit &amp; AI Structure.
                                </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => syllabusFileRef.current?.click()}
                                    disabled={syllabusParsing}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                    {syllabusParsing ? <Loader2 size={11} className="animate-spin" /> : <Upload size={11} />}
                                    {syllabusParsing ? 'Reading...' : 'Upload PDF / TXT'}
                                </button>
                                {syllabusText.trim() && (
                                    <button
                                        type="button"
                                        onClick={() => updateSyllabusText('')}
                                        className="px-2 py-1 rounded-md text-[11px] font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                                    >
                                        Clear
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setShowSyllabusBox(false)}
                                    className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                                >
                                    <X size={13} />
                                </button>
                            </div>
                        </div>

                        <textarea
                            value={syllabusText}
                            onChange={(e) => updateSyllabusText(e.target.value)}
                            placeholder="Paste official Unit III syllabus lines here, e.g.:&#10;UNIT III: SOILS AND FERTILITY MANAGEMENT - Soil formation, soil profile, physical and chemical properties, problem soils and reclamation, essential nutrients, Soil Health Card..."
                            rows={4}
                            className="w-full p-2.5 border border-slate-200 rounded-lg text-xs outline-none focus:border-indigo-400 bg-slate-50/70 resize-y"
                        />
                    </div>
                )}

                {aiStatusBanner && (
                    <div className={`text-xs rounded-lg px-3 py-2 flex items-center justify-between gap-2 border ${
                        aiStatusBanner.type === 'error'
                            ? 'bg-red-50 border-red-200 text-red-700'
                            : aiStatusBanner.type === 'success'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-white/90 border-indigo-200 text-indigo-900'
                    }`}>
                        <span className="font-medium">{aiStatusBanner.message}</span>
                        <button type="button" onClick={() => setAiStatusBanner(null)} className="opacity-60 hover:opacity-100 cursor-pointer shrink-0">
                            <X size={13} />
                        </button>
                    </div>
                )}

                {/* Gap Audit Results Drawer */}
                {auditResult && (
                    <div className="bg-white rounded-xl border border-indigo-200 p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-extrabold text-slate-800">
                                    Syllabus Audit Score:
                                </span>
                                <span className={`px-2 py-0.5 rounded-full text-xs font-extrabold ${
                                    auditResult.overallScore >= 80
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-amber-100 text-amber-800'
                                }`}>
                                    {auditResult.overallScore}/100
                                </span>
                                {auditResult.syllabusGrounded ? (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
                                        Official Syllabus Grounded ✓
                                    </span>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => setShowSyllabusBox(true)}
                                        className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 cursor-pointer"
                                    >
                                        Heuristic Estimate • + Attach Syllabus for Exact Check
                                    </button>
                                )}
                                <span className="text-[10px] text-slate-400">via {auditResult.usedProvider}</span>
                            </div>
                            <button type="button" onClick={() => setAuditResult(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                                <X size={14} />
                            </button>
                        </div>

                        {/* Syllabus Checklist Breakdown when syllabus was provided */}
                        {Array.isArray(auditResult.syllabusChecklist) && auditResult.syllabusChecklist.length > 0 && (
                            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5">
                                <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-600">
                                    Official Syllabus Coverage Checklist ({auditResult.syllabusChecklist.filter(c => c.status === 'covered').length}/{auditResult.syllabusChecklist.length} covered)
                                </p>
                                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                                    {auditResult.syllabusChecklist.map((chk, cIdx) => (
                                        <span
                                            key={cIdx}
                                            title={chk.matchedTopic ? `Matched: ${chk.matchedTopic}` : ''}
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${
                                                chk.status === 'covered'
                                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                                    : chk.status === 'partial'
                                                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                                                        : 'bg-red-50 border-red-200 text-red-700'
                                            }`}
                                        >
                                            <span>{chk.status === 'covered' ? '✓' : chk.status === 'partial' ? '~' : '✗'}</span>
                                            <span>{chk.item}</span>
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}

                        {auditResult.gaps?.length === 0 ? (
                            <p className="text-xs text-emerald-700 font-medium">All suggested gaps addressed or coverage looks complete!</p>
                        ) : (
                            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                                {(auditResult.gaps || []).map((gap, gIdx) => {
                                    const hasTarget = Number.isInteger(Number(gap?.targetTopicIndex)) && gap?.targetTopicIndex !== null && headings[Number(gap.targetTopicIndex)];
                                    return (
                                        <div key={gIdx} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3">
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                                                    <span className={`text-[10px] font-bold uppercase px-1.5 py-0.2 rounded ${
                                                        gap.severity === 'high' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                                                    }`}>
                                                        {gap.severity || 'medium'}
                                                    </span>
                                                    <span className="text-xs font-bold text-slate-800">{gap.title}</span>
                                                </div>
                                                <p className="text-[11px] text-slate-600">{gap.reason}</p>
                                            </div>
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                {hasTarget && (
                                                    <button
                                                        type="button"
                                                        onClick={() => appendGapToTopic(gap)}
                                                        className="px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                                                        title={`Append to topic #${Number(gap.targetTopicIndex) + 1}`}
                                                    >
                                                        + Expand #{Number(gap.targetTopicIndex) + 1}
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => insertGapTopic(gap)}
                                                    className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                                                >
                                                    + Insert Topic
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}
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
                            let effectiveHeadings = headings;
                            if (rawDirtyRef.current && (activeTab === 'html' || activeTab === 'markdown')) {
                                const flushed = flushRawSync(rawInput, activeTab, smartGroup);
                                if (Array.isArray(flushed)) effectiveHeadings = flushed;
                            }
                            if (tab.key === 'html' && effectiveHeadings.length > 0 && (!rawDirtyRef.current || activeTab !== 'html')) {
                                setRawInput(headingsToHtml(effectiveHeadings));
                            } else if (tab.key === 'markdown' && effectiveHeadings.length > 0 && (!rawDirtyRef.current || activeTab !== 'markdown')) {
                                setRawInput(headingsToMarkdown(effectiveHeadings));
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
                                        <span className={`text-xs font-bold w-6 h-6 rounded flex items-center justify-center shrink-0 ${
                                            h.level === 'part' ? 'bg-red-50 text-red-700' : 'bg-indigo-50 text-indigo-600'
                                        }`}>
                                            {h.level === 'part' ? 'P' : idx + 1}
                                        </span>
                                        <span className="text-sm font-semibold text-slate-800 truncate flex-1">
                                            {h.heading || 'Untitled Topic'}
                                        </span>
                                        {h.pyqCount > 0 && (
                                            <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded hidden sm:inline">
                                                {h.pyqCount} PYQs
                                            </span>
                                        )}
                                        {Array.isArray(h.keyTakeaways) && h.keyTakeaways.length > 0 && (
                                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded hidden sm:inline">
                                                {h.keyTakeaways.length} pts
                                            </span>
                                        )}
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
                                            {/* Row 1: Heading, Level/Tag, Read Time */}
                                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                                <div className="sm:col-span-5">
                                                    <label className="block text-[11px] font-semibold text-slate-500 mb-1 uppercase tracking-wider">Topic Title</label>
                                                    <input
                                                        type="text"
                                                        value={h.heading}
                                                        onChange={(e) => updateHeading(idx, 'heading', e.target.value)}
                                                        className="w-full p-2 border border-slate-200 rounded-lg text-sm font-medium outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100"
                                                    />
                                                </div>
                                                <div className="sm:col-span-2">
                                                    <label className="block text-[11px] font-semibold text-slate-500 mb-1 uppercase tracking-wider">Type</label>
                                                    <select
                                                        value={h.level || 'chapter'}
                                                        onChange={(e) => updateHeading(idx, 'level', e.target.value)}
                                                        className="w-full p-2 border border-slate-200 rounded-lg text-sm outline-none focus:border-indigo-400 bg-white"
                                                    >
                                                        <option value="chapter">Chapter</option>
                                                        <option value="part">Part / Unit</option>
                                                    </select>
                                                </div>
                                                <div className="sm:col-span-3">
                                                    <label className="block text-[11px] font-semibold text-slate-500 mb-1 uppercase tracking-wider">Category Tag</label>
                                                    <input
                                                        type="text"
                                                        value={h.tag || ''}
                                                        onChange={(e) => updateHeading(idx, 'tag', e.target.value)}
                                                        placeholder="e.g. High Yield"
                                                        className="w-full p-2 border border-slate-200 rounded-lg text-sm outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100"
                                                    />
                                                </div>
                                                <div className="sm:col-span-2">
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
                                                    <p className="text-[11px] text-slate-400 italic">No takeaways yet. Click &quot;+ Add&quot; or use AI Takeaways below.</p>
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

                                            {/* Per-Topic Formatting & AI Spark Bar */}
                                            <div>
                                                <div className="flex items-center justify-between flex-wrap gap-1.5 mb-1.5">
                                                    <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                                                        Notes Content (Markdown / HTML)
                                                    </label>
                                                    <div className="flex items-center gap-1 flex-wrap">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleAiSingleTopic(idx, 'polish_and_takeaways')}
                                                            disabled={Boolean(aiBusy)}
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[10.5px] font-bold cursor-pointer disabled:opacity-50"
                                                        >
                                                            {aiBusy === `topic-${idx}` ? <Loader2 size={10} className="animate-spin" /> : <Sparkles size={10} />}
                                                            AI Takeaways &amp; Polish
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleAiSingleTopic(idx, 'prose_to_table')}
                                                            disabled={Boolean(aiBusy)}
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 text-[10.5px] font-bold cursor-pointer disabled:opacity-50"
                                                        >
                                                            <Table2 size={10} /> Prose → Table
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleAiSingleTopic(idx, 'distill_to_qrc')}
                                                            disabled={Boolean(aiBusy)}
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-900 hover:bg-amber-100 text-[10.5px] font-bold cursor-pointer disabled:opacity-50"
                                                            title="Condense into high-density revision table, formulas, and exam traps"
                                                        >
                                                            <Zap size={10} className="text-amber-600" /> Distill to QRC
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleAiSingleTopic(idx, 'add_mnemonic_traps')}
                                                            disabled={Boolean(aiBusy)}
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-violet-50 text-violet-700 hover:bg-violet-100 text-[10.5px] font-bold cursor-pointer disabled:opacity-50"
                                                        >
                                                            <Lightbulb size={10} /> + Mnemonic &amp; Trap
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleAiSingleTopic(idx, 'format_equations')}
                                                            disabled={Boolean(aiBusy)}
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[10.5px] font-bold cursor-pointer disabled:opacity-50"
                                                            title="Convert plain ASCII/Unicode formulas into KaTeX LaTeX"
                                                        >
                                                            <Sigma size={10} /> AI Equations
                                                        </button>
                                                    </div>
                                                </div>

                                                {/* Quick Snippet Insertion Toolbar */}
                                                <div className="flex items-center gap-1 flex-wrap p-1.5 bg-slate-100/90 border border-b-0 border-slate-200 rounded-t-lg">
                                                    {[
                                                        { label: 'H3 Subtopic', icon: Heading3, snippet: '### Subtopic Title\n\n', offset: 0 },
                                                        { label: 'Bold', icon: Bold, snippet: '**bold text**', offset: 2 },
                                                        { label: '2-Col Table', icon: Table2, snippet: '| Parameter | Details |\n|---|---|\n| Item 1 | Description |\n| Item 2 | Description |', offset: 0 },
                                                        { label: 'High-Yield', icon: Sparkles, snippet: '> [!HIGH-YIELD] Key exam point here.', offset: 0 },
                                                        { label: 'Exam Trap', icon: AlertTriangle, snippet: '> [!TRAP] Common confusion to watch out for.', offset: 0 },
                                                        { label: 'Mnemonic', icon: Lightbulb, snippet: '> [!MNEMONIC] Memory trick here.', offset: 0 },
                                                        { label: 'Formula', icon: Sigma, snippet: '$$\nformula = a + b\n$$', offset: 3 },
                                                    ].map(btn => (
                                                        <button
                                                            key={btn.label}
                                                            type="button"
                                                            onClick={() => insertSnippetAtCursor(idx, btn.snippet, btn.offset)}
                                                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 text-[11px] font-semibold text-slate-600 cursor-pointer transition-colors"
                                                        >
                                                            <btn.icon size={11} />
                                                            {btn.label}
                                                        </button>
                                                    ))}
                                                </div>

                                                <textarea
                                                    ref={(el) => { bodyTextareaRefs.current[idx] = el; }}
                                                    value={h.content || ''}
                                                    onChange={(e) => updateHeading(idx, 'content', e.target.value)}
                                                    placeholder="Write notes in Markdown or HTML. Use ### for sub-headings inside this chapter, > [!HIGH-YIELD] for callouts, | for tables, $ for math..."
                                                    rows={14}
                                                    className="w-full p-3 border border-slate-200 rounded-b-lg font-mono text-xs outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-100 bg-slate-50/80 leading-relaxed resize-y"
                                                />
                                                <p className="text-[10px] text-slate-400 mt-1">
                                                    Supports Markdown &amp; HTML: ### sub-sections, tables ( | ), callouts (&gt; [!HIGH-YIELD], [!TRAP], [!MNEMONIC], [!FORMULA]), math ($x^2$).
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
                    <div className="flex items-center justify-between flex-wrap gap-2">
                        <p className="text-xs text-slate-500">
                            Paste Markdown below. <code className="bg-slate-100 px-1 py-0.5 rounded text-[10px] font-mono">#</code> / <code className="bg-slate-100 px-1 py-0.5 rounded text-[10px] font-mono">##</code> split chapters; <code className="bg-slate-100 px-1 py-0.5 rounded text-[10px] font-mono">###</code> stays grouped inside each card.
                        </p>
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={smartGroup}
                                onChange={(e) => {
                                    const checked = e.target.checked;
                                    setSmartGroup(checked);
                                    if (rawInput.trim()) flushRawSync(rawInput, 'markdown', checked);
                                }}
                                className="rounded border-slate-300 text-indigo-600"
                            />
                            Smart Group Subtopics
                        </label>
                    </div>
                    <textarea
                        value={rawInput}
                        onChange={(e) => {
                            const val = e.target.value;
                            rawDirtyRef.current = true;
                            setRawInput(val);
                            scheduleRawSync(val, 'markdown', smartGroup);
                        }}
                        onBlur={() => {
                            if (rawDirtyRef.current) flushRawSync(rawInput, 'markdown', smartGroup);
                        }}
                        placeholder={`# PART A - SECTION TITLE\n\n## 1. Main Chapter Title\n\n### Sub-section\n\n- Bullet point\n\n> [!HIGH-YIELD] Exam takeaway...`}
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
                    <div className="flex items-center justify-between flex-wrap gap-2">
                        <p className="text-xs text-slate-500">
                            Paste HTML below. Uses <code className="bg-slate-100 px-1 py-0.5 rounded text-[10px] font-mono">&lt;h1&gt;</code> / <code className="bg-slate-100 px-1 py-0.5 rounded text-[10px] font-mono">&lt;h2&gt;</code> / <code className="bg-slate-100 px-1 py-0.5 rounded text-[10px] font-mono">&lt;h3&gt;</code>; Smart Group keeps sub-headings nested inside parent chapters.
                        </p>
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={smartGroup}
                                onChange={(e) => {
                                    const checked = e.target.checked;
                                    setSmartGroup(checked);
                                    if (rawInput.trim()) flushRawSync(rawInput, 'html', checked);
                                }}
                                className="rounded border-slate-300 text-indigo-600"
                            />
                            Smart Group Subtopics
                        </label>
                    </div>
                    <textarea
                        value={rawInput}
                        onChange={(e) => {
                            const val = e.target.value;
                            rawDirtyRef.current = true;
                            setRawInput(val);
                            scheduleRawSync(val, 'html', smartGroup);
                        }}
                        onBlur={() => {
                            if (rawDirtyRef.current) flushRawSync(rawInput, 'html', smartGroup);
                        }}
                        placeholder={`<h2>UNIT I: TITLE</h2>\n<p>Subtitle</p>\n\n<h2>1. Main Chapter</h2>\n<p>Content here...</p>\n\n<h3>Subtopic</h3>\n<table><tr><th>Col 1</th><th>Col 2</th></tr></table>`}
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
                            content={{ title: title || eNotesData.title, url: JSON.stringify(eNotesData, null, 2), formatMode }}
                            chapterTitle={title || eNotesData.title}
                            onClose={() => setPreviewOpen(false)}
                        />
                    </div>
                </div>
            )}

            {/* ═══════════ AI Prompt Modal (for ChatGPT, Gemini, Claude) ═══════════ */}
            {showPromptModal && (
                <div
                    className="fixed inset-0 z-[99999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
                    onClick={() => setShowPromptModal(false)}
                >
                    <div
                        className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in duration-150"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-gradient-to-r from-purple-50/70 via-indigo-50/50 to-white">
                            <div className="flex items-center gap-2.5">
                                <div className="p-2 rounded-xl bg-purple-600 text-white shadow-xs">
                                    <Sparkles size={16} />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-slate-800">
                                        External AI Generation Prompts
                                    </h3>
                                    <p className="text-[11px] text-slate-500">
                                        Copy pre-populated prompt into ChatGPT, Gemini, or Claude, then paste output here.
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowPromptModal(false)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer transition-colors"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Tabs */}
                        <div className="flex items-center gap-1 px-5 pt-3 border-b border-slate-100 bg-slate-50/50">
                            <button
                                type="button"
                                onClick={() => setPromptModalTab('qrc_html')}
                                className={`px-3 py-2 text-xs font-bold rounded-t-lg transition-all border-b-2 cursor-pointer ${
                                    promptModalTab === 'qrc_html'
                                        ? 'border-purple-600 text-purple-700 bg-white shadow-2xs'
                                        : 'border-transparent text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                ⚡ QRC (HTML) <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">Recommended</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setPromptModalTab('qrc_json')}
                                className={`px-3 py-2 text-xs font-bold rounded-t-lg transition-all border-b-2 cursor-pointer ${
                                    promptModalTab === 'qrc_json'
                                        ? 'border-purple-600 text-purple-700 bg-white shadow-2xs'
                                        : 'border-transparent text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                ⚡ QRC (JSON)
                            </button>
                            <button
                                type="button"
                                onClick={() => setPromptModalTab('enotes')}
                                className={`px-3 py-2 text-xs font-bold rounded-t-lg transition-all border-b-2 cursor-pointer ${
                                    promptModalTab === 'enotes'
                                        ? 'border-purple-600 text-purple-700 bg-white shadow-2xs'
                                        : 'border-transparent text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                📖 Comprehensive eNotes
                            </button>
                        </div>

                        {/* Prompt Text Box */}
                        <div className="p-5 overflow-y-auto flex-1 space-y-3">
                            <div className="relative">
                                <textarea
                                    readOnly
                                    value={generatedPrompts[promptModalTab]}
                                    rows={14}
                                    className="w-full p-3.5 bg-slate-900 text-slate-100 rounded-xl font-mono text-[11.5px] leading-relaxed border border-slate-800 shadow-inner select-all focus:outline-none"
                                />
                            </div>

                            {/* Workflow steps reminder */}
                            <div className="p-3 rounded-xl bg-purple-50/70 border border-purple-200/80 text-[11.5px] text-purple-950 space-y-1">
                                <p className="font-bold flex items-center gap-1.5 text-purple-900">
                                    <Lightbulb size={13} className="text-amber-500" />
                                    How to use outside the LMS:
                                </p>
                                <ol className="list-decimal list-inside space-y-0.5 text-slate-700 pl-1">
                                    <li>Click <strong>Copy Prompt</strong> below.</li>
                                    <li>Paste directly into <strong>ChatGPT</strong>, <strong>Claude</strong>, or <strong>Gemini</strong>.</li>
                                    <li>
                                        {promptModalTab === 'qrc_html' || promptModalTab === 'enotes' ? (
                                            <>Paste the output into the <strong>HTML</strong> tab in this editor and click <strong>&quot;Convert to Topics&quot;</strong>.</>
                                        ) : (
                                            <>Paste the JSON response directly into the <strong>JSON</strong> tab in this editor.</>
                                        )}
                                    </li>
                                </ol>
                            </div>
                        </div>

                        {/* Footer */}
                        <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-100 bg-slate-50">
                            <span className="text-xs text-slate-500">
                                Pre-filled with: <span className="font-semibold text-slate-700">{title || 'Unit Title'}</span>
                            </span>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowPromptModal(false)}
                                    className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer transition-colors"
                                >
                                    Close
                                </button>
                                <button
                                    type="button"
                                    onClick={handleCopyPromptText}
                                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition-colors cursor-pointer shadow-xs"
                                >
                                    {promptCopied ? <Check size={13} /> : <Copy size={13} />}
                                    <span>{promptCopied ? 'Copied to Clipboard!' : 'Copy Prompt'}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
