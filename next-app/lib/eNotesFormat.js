/**
 * Shared formatting, hierarchy grouping, callout & table enhancement utilities
 * for eNotes Editor & Viewer. Works in both client components and Node routes.
 */

export function stripHtmlTags(str) {
    return String(str || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function estimateReadTime(content) {
    const words = stripHtmlTags(content).split(/\s+/).filter(Boolean).length;
    if (words === 0) return '1 min';
    const mins = Math.max(1, Math.round(words / 200));
    return `${mins} min${mins > 1 ? 's' : ''}`;
}

export function isPartBannerText(heading) {
    const text = String(heading || '').trim();
    if (!text) return false;
    return /^(?:UNIT|PART|MODULE|BLOCK)\s*(?:[IVXLCDM]+|\d+|[A-Z])\b/i.test(text) ||
        /^SECTION\s+(?:[IVXLCDM]+|\d+|[A-Z])\b/i.test(text);
}

export function isNumberedChapterText(heading) {
    const text = String(heading || '').trim();
    return /^\s*\d+\s*[.)](?!\d)\s+\S/.test(text);
}

export function isLetterSubHeadingText(heading) {
    const text = String(heading || '').trim();
    return /^\s*[A-Z]\.\s+\S/.test(text) || /^\s*\d+\.\d+\s+\S/.test(text) || /^\s*\([a-z0-9]+\)\s+\S/i.test(text);
}

export function hasExplicitNumberPrefix(heading) {
    const text = String(heading || '').trim();
    return (
        /^\s*\d+(?:\.\d+)*\s*[.\-):]\s+/.test(text) ||
        /^\s*[A-Z]\.\s+/.test(text) ||
        /^\s*[IVXLCDM]+\.\s+/i.test(text) ||
        isPartBannerText(text)
    );
}

/**
 * Formats a topic title for TOC / <select> without producing double-numbering
 * like "11. 3. Factors Affecting Crop Production" or "12. A. Climatic factors".
 */
export function formatTocTitle(heading, displayNumber = null, { isBanner = false } = {}) {
    const raw = String(heading || 'Untitled Topic').trim();
    if (isBanner || hasExplicitNumberPrefix(raw) || displayNumber == null) {
        return { prefix: '', label: raw, full: raw };
    }
    return {
        prefix: `${displayNumber}.`,
        label: raw,
        full: `${displayNumber}. ${raw}`,
    };
}

/**
 * Re-groups flat headings (for example 160+ flat <h2> entries where UNIT/PART,
 * "1. Chapter", "A. Subtopic", and unnumbered subheadings were split into separate cards)
 * into clean Study Chapters with <h3> sub-sections inside the chapter body.
 *
 * Only folds unnumbered headings into a parent chapter when explicit chapters
 * (numbered "1. ..." or explicit H3/H4 levels) exist so flat unnumbered notes remain intact.
 */
export function smartGroupHeadings(rawHeadings = []) {
    if (!Array.isArray(rawHeadings) || rawHeadings.length === 0) return [];

    const hasExplicitChapters = rawHeadings.some(h => isNumberedChapterText(h.heading));
    const hasMixedTagLevels = rawHeadings.some(h => h._tagLevel === 3 || h._tagLevel === 4);

    const grouped = [];
    let currentChapter = null;

    const cleanOut = (item) => {
        const { _tagLevel, ...rest } = item;
        return rest;
    };

    const appendSubSection = (parent, subTitle, subContent, subKeyTakeaways) => {
        const cleanTitle = String(subTitle || '').trim();
        const body = String(subContent || '').trim();
        const isParentHtml = /<[a-z][\s\S]*>/i.test(parent.content || '') || /<[a-z][\s\S]*>/i.test(body);

        const subBlock = isParentHtml
            ? `<h3>${cleanTitle}</h3>${body ? `\n${body}` : ''}`
            : `### ${cleanTitle}${body ? `\n\n${body}` : ''}`;

        parent.content = parent.content
            ? `${parent.content.trim()}\n\n${subBlock}`
            : subBlock;

        if (Array.isArray(subKeyTakeaways) && subKeyTakeaways.length > 0) {
            const merged = new Set([...(parent.keyTakeaways || []), ...subKeyTakeaways]);
            parent.keyTakeaways = Array.from(merged);
        }
    };

    for (let i = 0; i < rawHeadings.length; i++) {
        const item = rawHeadings[i];
        const headingText = String(item.heading || '').trim();
        const bodyText = String(item.content || '').trim();
        const plainBody = stripHtmlTags(bodyText);
        const tagLevel = item._tagLevel || 2;

        const isBanner = item.level === 'part' || isPartBannerText(headingText) || (tagLevel === 1 && plainBody.length < 180 && hasMixedTagLevels);
        const isExplicitH3 = tagLevel >= 3;
        const isNumberedChapter = isNumberedChapterText(headingText);
        const isLetterSub = isLetterSubHeadingText(headingText);

        if (isBanner) {
            // Keep UNIT/PART banners compact: move tiny 1-line subtitle into summary if body is short & table-free
            let summary = item.summary || '';
            let content = bodyText;
            if (!summary && plainBody.length > 0 && plainBody.length <= 160 && !/<table|<ul|<ol/i.test(bodyText)) {
                summary = plainBody;
                content = '';
            }
            const bannerObj = cleanOut({
                ...item,
                id: `topic-${grouped.length + 1}`,
                level: 'part',
                summary,
                content,
                readTime: content ? estimateReadTime(content) : '1 min',
            });
            grouped.push(bannerObj);
            currentChapter = null;
            continue;
        }

        const shouldNestUnderCurrent = Boolean(currentChapter) && (
            isExplicitH3 ||
            isLetterSub ||
            (hasExplicitChapters && !isNumberedChapter && tagLevel >= 2)
        );

        if (shouldNestUnderCurrent) {
            appendSubSection(currentChapter, headingText, bodyText, item.keyTakeaways);
            continue;
        }

        const newChapter = cleanOut({
            ...item,
            id: `topic-${grouped.length + 1}`,
            level: 'chapter',
            keyTakeaways: Array.isArray(item.keyTakeaways) ? [...item.keyTakeaways] : [],
            content: bodyText,
        });
        grouped.push(newChapter);
        currentChapter = newChapter;
    }

    // Recompute accurate read times after grouping
    grouped.forEach((h, idx) => {
        h.id = h.id || `topic-${idx + 1}`;
        h.readTime = estimateReadTime(h.content);
    });

    return grouped;
}

/**
 * Parse Markdown content into structured eNotes JSON headings.
 * H1 (# ) and H2 (## ) separate main sections/chapters; H3 (### ) stays inside topic body.
 */
export function markdownToHeadings(mdText, mainTitle, { smartGroup = true } = {}) {
    if (!mdText || !mdText.trim()) return [];

    const lines = mdText.split('\n');
    const rawHeadings = [];
    let currentHeading = null;
    let contentLines = [];

    const flushCurrent = () => {
        if (currentHeading) {
            currentHeading.content = contentLines.join('\n').trim();
            rawHeadings.push(currentHeading);
        }
        contentLines = [];
    };

    for (const line of lines) {
        const h1Match = line.match(/^#\s+(.+)/);
        const h2Match = line.match(/^##\s+(.+)/);

        if (h1Match || h2Match) {
            flushCurrent();
            const title = (h1Match || h2Match)[1].trim();
            currentHeading = {
                id: `topic-${rawHeadings.length + 1}`,
                heading: title,
                tag: '',
                summary: '',
                readTime: '',
                keyTakeaways: [],
                content: '',
                _tagLevel: h1Match ? 1 : 2,
            };
        } else if (currentHeading) {
            contentLines.push(line);
        } else if (line.trim()) {
            currentHeading = {
                id: 'topic-1',
                heading: mainTitle || 'Introduction',
                tag: '',
                summary: '',
                readTime: '',
                keyTakeaways: [],
                content: '',
                _tagLevel: 2,
            };
            contentLines.push(line);
        }
    }
    flushCurrent();

    if (smartGroup) {
        return smartGroupHeadings(rawHeadings);
    }

    return rawHeadings.map(({ _tagLevel, ...rest }, idx) => ({
        ...rest,
        id: `topic-${idx + 1}`,
        readTime: rest.readTime || estimateReadTime(rest.content),
    }));
}

/**
 * Parse HTML content into structured eNotes headings.
 * When smartGroup=true, preserves hierarchy (Part banners, numbered chapters,
 * and nests <h3> / lettered / unnumbered sub-sections inside their parent chapter card).
 */
export function htmlToHeadings(htmlText, mainTitle, { smartGroup = true } = {}) {
    if (!htmlText || !htmlText.trim()) return [];

    const parts = htmlText.split(/(?=<h[1234][^>]*>)/i);
    const rawHeadings = [];

    for (const part of parts) {
        if (!part.trim()) continue;

        const headerMatch = part.match(/<h([1234])[^>]*>([\s\S]*?)<\/h\1>/i);
        if (headerMatch) {
            const tagLevel = Number(headerMatch[1]) || 2;
            const title = stripHtmlTags(headerMatch[2]);
            const content = part.replace(/<h([1234])[^>]*>[\s\S]*?<\/h\1>/i, '').trim();
            if (!title && !content) continue;
            rawHeadings.push({
                id: `topic-${rawHeadings.length + 1}`,
                heading: title || `Section ${rawHeadings.length + 1}`,
                tag: '',
                summary: '',
                readTime: '',
                keyTakeaways: [],
                content,
                _tagLevel: tagLevel,
            });
        } else {
            rawHeadings.push({
                id: `topic-${rawHeadings.length + 1}`,
                heading: mainTitle || `Section ${rawHeadings.length + 1}`,
                tag: '',
                summary: '',
                readTime: '',
                keyTakeaways: [],
                content: part.trim(),
                _tagLevel: 2,
            });
        }
    }

    if (smartGroup) {
        return smartGroupHeadings(rawHeadings);
    }

    return rawHeadings.map(({ _tagLevel, ...rest }, idx) => ({
        ...rest,
        id: `topic-${idx + 1}`,
        readTime: rest.readTime || estimateReadTime(rest.content),
    }));
}

const CALLOUT_DEFS = {
    'HIGH-YIELD': { label: 'High-Yield Exam Point', variant: 'high-yield', badge: 'HIGH YIELD' },
    'HIGH_YIELD': { label: 'High-Yield Exam Point', variant: 'high-yield', badge: 'HIGH YIELD' },
    'EXAM-TIP': { label: 'Exam Tip', variant: 'high-yield', badge: 'EXAM TIP' },
    'PYQ': { label: 'PYQ Alert', variant: 'high-yield', badge: 'PYQ ALERT' },
    'TRAP': { label: 'Common Exam Trap', variant: 'trap', badge: 'EXAM TRAP' },
    'EXAM-TRAP': { label: 'Common Exam Trap', variant: 'trap', badge: 'EXAM TRAP' },
    'WARNING': { label: 'Watch Out / Exception', variant: 'trap', badge: 'EXCEPTION' },
    'MNEMONIC': { label: 'Memory Trick / Mnemonic', variant: 'mnemonic', badge: 'MNEMONIC' },
    'TRICK': { label: 'Memory Trick', variant: 'mnemonic', badge: 'MEMORY TRICK' },
    'FORMULA': { label: 'Key Formula / Equation', variant: 'formula', badge: 'FORMULA' },
    'NOTE': { label: 'Important Note', variant: 'note', badge: 'NOTE' },
};

/**
 * Converts Markdown/HTML blockquotes tagged with [!HIGH-YIELD], [!TRAP],
 * [!MNEMONIC], [!FORMULA], [!PYQ], or [!NOTE] into styled callout boxes.
 */
export function transformCalloutBlockquotes(html) {
    if (!html || typeof html !== 'string' || !html.includes('<blockquote')) return html || '';

    return html.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (fullMatch, inner) => {
        const markerMatch = inner.match(/^\s*(?:<p[^>]*>)?\s*\[!([A-Z_-]+)(?::\s*([^\]]+))?\]\s*(?:<br\s*\/?>)?\s*/i);
        if (!markerMatch) return fullMatch;

        const key = markerMatch[1].toUpperCase();
        const def = CALLOUT_DEFS[key];
        if (!def) return fullMatch;

        const customTitle = (markerMatch[2] || '').trim();
        let cleanedInner = inner.replace(markerMatch[0], '');
        // Clean dangling empty <p></p> if marker occupied entire first paragraph
        cleanedInner = cleanedInner.replace(/^\s*<\/p>/i, '');
        if (inner.trim().startsWith('<p') && !cleanedInner.trim().startsWith('<p') && !cleanedInner.trim().startsWith('<ul') && !cleanedInner.trim().startsWith('<ol')) {
            cleanedInner = `<p>${cleanedInner}`;
        }

        const titleText = customTitle || def.label;
        return `<div class="enotes-callout enotes-callout-${def.variant}"><div class="enotes-callout-header"><span class="enotes-callout-badge">${def.badge}</span><span class="enotes-callout-title">${titleText}</span></div><div class="enotes-callout-body">${cleanedInner}</div></div>`;
    });
}

/**
 * Wraps tables inside an overflow-x scroll wrapper so wide multi-column tables
 * render cleanly on mobile devices without clipping.
 */
export function wrapResponsiveTables(html) {
    if (!html || typeof html !== 'string' || !html.includes('<table')) return html || '';

    return html.replace(/<table\b[\s\S]*?<\/table>/gi, (tableHtml, offset, fullStr) => {
        const before = fullStr.slice(Math.max(0, offset - 45), offset);
        if (/enotes-table-wrap/i.test(before)) {
            return tableHtml;
        }
        return `<div class="enotes-table-wrap">${tableHtml}</div>`;
    });
}

/**
 * Adds deterministic anchor IDs to <h3>/<h4> elements inside a topic card
 * and returns { html, subHeadings } for nested Outline navigation.
 */
export function enhanceTopicHtmlAndExtractSubheadings(html, topicIndex) {
    if (!html || typeof html !== 'string') {
        return { html: '', subHeadings: [] };
    }

    let enhanced = transformCalloutBlockquotes(html);
    enhanced = wrapResponsiveTables(enhanced);

    const subHeadings = [];
    enhanced = enhanced.replace(/<h([34])([^>]*)>([\s\S]*?)<\/h\1>/gi, (full, level, attrs, inner) => {
        const label = stripHtmlTags(inner);
        if (!label) return full;
        const subIdx = subHeadings.length;
        const anchorId = `enotes-sub-${topicIndex}-${subIdx}`;
        subHeadings.push({
            id: anchorId,
            title: label,
            level: Number(level),
        });
        const cleanAttrs = String(attrs || '').replace(/\sid\s*=\s*["'][^"']*["']/i, '');
        return `<h${level}${cleanAttrs} id="${anchorId}" class="enotes-sub-anchor">${inner}</h${level}>`;
    });

    return { html: enhanced, subHeadings };
}

export function headingsToMarkdown(headings = []) {
    return (headings || [])
        .map(h => {
            const prefix = h.level === 'part' ? '#' : '##';
            const title = h.heading || 'Topic';
            const body = (h.content || '').trim();
            return body ? `${prefix} ${title}\n\n${body}` : `${prefix} ${title}`;
        })
        .join('\n\n');
}

export function headingsToHtml(headings = []) {
    return (headings || [])
        .map(h => {
            const tag = h.level === 'part' ? 'h1' : 'h2';
            const title = h.heading || 'Topic';
            const body = (h.content || '').trim();
            return body ? `<${tag}>${title}</${tag}>\n${body}` : `<${tag}>${title}</${tag}>`;
        })
        .join('\n\n');
}
