/**
 * Shared formatting, hierarchy grouping, callout & table enhancement utilities
 * for eNotes Editor & Viewer. Works in both client components and Node routes.
 */

export function decodeHtmlEntities(str) {
    if (!str) return '';
    return String(str)
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&apos;|&#0*39;|&#x0*27;/gi, "'")
        .replace(/&nbsp;|&#0*160;|&#x0*a0;/gi, ' ')
        .replace(/&ndash;|&#0*8211;/gi, '–')
        .replace(/&mdash;|&#0*8212;/gi, '—')
        .replace(/&hellip;/gi, '…')
        .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

export function stripHtmlTags(str) {
    return decodeHtmlEntities(
        String(str || '').replace(/<\/?[a-zA-Z!][^>]*>/g, ' ')
    ).replace(/\s+/g, ' ').trim();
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
    const raw = decodeHtmlEntities(String(heading || 'Untitled Topic')).trim();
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
 * Converts standalone plain ASCII / Unicode equations (e.g. "SAR = Na / √[(Ca + Mg) / 2]",
 * "RSC = (CO3 + HCO3) - (Ca + Mg)") into KaTeX LaTeX display equations while leaving
 * prose sentences, tables, and existing LaTeX ($...$, $$...$$, \(...\)) untouched.
 */
const GREEK_TO_LATEX = {
    'α': '\\alpha',
    'β': '\\beta',
    'γ': '\\gamma',
    'δ': '\\delta',
    'Δ': '\\Delta',
    'ε': '\\epsilon',
    'η': '\\eta',
    'θ': '\\theta',
    'λ': '\\lambda',
    'μ': '\\mu',
    'π': '\\pi',
    'ρ': '\\rho',
    'σ': '\\sigma',
    'Σ': '\\Sigma',
    'φ': '\\phi',
    'ω': '\\omega',
    'Ω': '\\Omega',
};

function unwrapMatchingBrackets(str) {
    const s = str.trim();
    if (s.length < 2) return s;
    const pairs = { '(': ')', '[': ']' };
    const open = s[0];
    const close = pairs[open];
    if (!close || s[s.length - 1] !== close) return s;

    let depth = 0;
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (ch === '(' || ch === '[') depth += 1;
        else if (ch === ')' || ch === ']') {
            depth -= 1;
            if (depth === 0 && i < s.length - 1) {
                return s; // First bracket closes before end, e.g. "(a) + (b)"
            }
        }
    }
    return depth === 0 ? s.slice(1, -1).trim() : s;
}

function findMatchingCloseIndex(s, openIdx) {
    const open = s[openIdx];
    const close = open === '[' ? ']' : ')';
    let depth = 0;
    for (let i = openIdx; i < s.length; i++) {
        if (s[i] === open || s[i] === '(' || s[i] === '[') depth += 1;
        else if (s[i] === close || s[i] === ')' || s[i] === ']') {
            depth -= 1;
            if (depth === 0) return i;
        }
    }
    return -1;
}

function atomToLatex(token) {
    const t = token.trim();
    if (!t) return '';
    if (/^\d+(?:\.\d+)?$/.test(t)) return t;

    // Map single Greek symbol
    if (GREEK_TO_LATEX[t]) return GREEK_TO_LATEX[t];

    // Subscript/superscript already encoded via <sub>/<sup> (e.g. CO_{3} or ET_{c})
    if (/^[A-Za-z0-9]+(?:_\{[^}]+\}|\^\{[^}]+\})+$/.test(t)) {
        return t.replace(/^([A-Za-z]{2,})(_|\^)/, '\\text{$1}$2');
    }

    // Handle chemical / numbered tokens like CO3, HCO3, SO4, H2O, m2 -> \text{CO}_3, \text{H}_2\text{O}
    if (/[A-Za-z]+\d+/.test(t)) {
        return t.replace(/([A-Za-z]+)(\d+)/g, (_, letters, digits) => {
            const base = letters.length > 1 ? `\\text{${letters}}` : letters;
            return `${base}_{${digits}}`;
        });
    }

    // Replace inline Greek characters if present
    let out = '';
    for (const ch of t) {
        if (GREEK_TO_LATEX[ch]) out += GREEK_TO_LATEX[ch] + ' ';
        else out += ch;
    }
    out = out.trim();

    if (/^[A-Za-z]$/.test(out)) return out;
    if (/^[A-Za-z]{2,}$/.test(out)) return `\\text{${out}}`;
    return out;
}

function exprToLatex(rawExpr, depth = 0) {
    const s = String(rawExpr || '').trim();
    if (!s || depth > 14) return s;

    // 1. Check outermost balanced parenthesis/bracket wrapper: (expr) or [expr]
    const unwrapped = unwrapMatchingBrackets(s);
    if (unwrapped !== s) {
        const inner = exprToLatex(unwrapped, depth + 1);
        return s.startsWith('[') ? `\\left[${inner}\\right]` : `\\left(${inner}\\right)`;
    }

    // 2. Binary '+' or '-' at depth 0 (scan right-to-left for left-associative clarity)
    let paren = 0;
    let addIdx = -1;
    let addOp = '';
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (ch === '(' || ch === '[') paren += 1;
        else if (ch === ')' || ch === ']') paren = Math.max(0, paren - 1);
        else if (paren === 0 && (ch === '+' || ch === '-' || ch === '±') && i > 0) {
            const prev = s[i - 1];
            const next = s[i + 1] || '';
            // Treat as binary operator if space-separated or adjacent to closing bracket / operand
            if (prev === ' ' || next === ' ' || prev === ')' || prev === ']') {
                addIdx = i;
                addOp = ch;
            }
        }
    }
    if (addIdx > 0) {
        const left = exprToLatex(s.slice(0, addIdx), depth + 1);
        const right = exprToLatex(s.slice(addIdx + 1), depth + 1);
        const opLatex = addOp === '±' ? '\\pm' : addOp;
        return `${left} ${opLatex} ${right}`;
    }

    // 3. Top-level division '/' (only convert to \frac when unambiguous single top-level '/')
    paren = 0;
    const slashPositions = [];
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (ch === '(' || ch === '[') paren += 1;
        else if (ch === ')' || ch === ']') paren = Math.max(0, paren - 1);
        else if (paren === 0 && (ch === '/' || ch === '÷')) {
            slashPositions.push(i);
        }
    }
    if (slashPositions.length === 1) {
        const slashIdx = slashPositions[0];
        const numRaw = unwrapMatchingBrackets(s.slice(0, slashIdx));
        const denRaw = unwrapMatchingBrackets(s.slice(slashIdx + 1));
        if (numRaw && denRaw) {
            return `\\frac{${exprToLatex(numRaw, depth + 1)}}{${exprToLatex(denRaw, depth + 1)}}`;
        }
    }

    // 4. Top-level multiplication: ×, *, ·
    paren = 0;
    let mulIdx = -1;
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (ch === '(' || ch === '[') paren += 1;
        else if (ch === ')' || ch === ']') paren = Math.max(0, paren - 1);
        else if (paren === 0 && (ch === '×' || ch === '*' || ch === '·') && i > 0 && i < s.length - 1) {
            mulIdx = i;
            break;
        }
    }
    if (mulIdx > 0) {
        const left = exprToLatex(s.slice(0, mulIdx), depth + 1);
        const right = exprToLatex(s.slice(mulIdx + 1), depth + 1);
        return `${left} \\times ${right}`;
    }

    // 5. Square root √[...] or √(...) or √term
    if (s.startsWith('√')) {
        const rest = s.slice(1).trim();
        if (rest.startsWith('(') || rest.startsWith('[')) {
            const closeIdx = findMatchingCloseIndex(rest, 0);
            if (closeIdx === rest.length - 1) {
                const inner = rest.slice(1, -1).trim();
                return `\\sqrt{${exprToLatex(inner, depth + 1)}}`;
            }
        }
        return `\\sqrt{${exprToLatex(rest, depth + 1)}}`;
    }

    // 6. Exponent base^exp at depth 0
    paren = 0;
    let powIdx = -1;
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (ch === '(' || ch === '[') paren += 1;
        else if (ch === ')' || ch === ']') paren = Math.max(0, paren - 1);
        else if (paren === 0 && ch === '^' && i > 0 && i < s.length - 1) {
            powIdx = i;
            break;
        }
    }
    if (powIdx > 0) {
        const base = unwrapMatchingBrackets(s.slice(0, powIdx));
        const exp = unwrapMatchingBrackets(s.slice(powIdx + 1));
        return `{${exprToLatex(base, depth + 1)}}^{${exprToLatex(exp, depth + 1)}}`;
    }

    // 7. Mixed tokens separated by spaces
    const words = s.split(/\s+/).filter(Boolean);
    if (words.length > 1) {
        return words.map(w => atomToLatex(w)).join(' ');
    }
    return atomToLatex(s);
}

export function convertPlainEquationToLatex(plainText) {
    const raw = String(plainText || '').replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
    if (!raw || raw.length < 7 || raw.length > 140) return null;
    if (/[$\\]/.test(raw)) return null; // Already contains LaTeX delimiters or commands

    const relMatch = raw.match(/^([^=≈∝→]{1,36}?)\s*(=|≈|∝)\s*(.+)$/);
    if (!relMatch) return null;

    const lhs = relMatch[1].trim();
    const relOp = relMatch[2];
    const rhs = relMatch[3].trim();

    if (!lhs || !rhs) return null;
    if (lhs.split(/\s+/).length > 4) return null;
    if (/[;:]/.test(rhs)) return null;

    // Require clear mathematical notation on RHS so regular English "X = definition" isn't touched
    const hasMathCue = /[/√^*×÷±]/.test(rhs) || /\s[+\-]\s/.test(rhs) || /\([^)]*[+\-*/][^)]*\)/.test(rhs);
    if (!hasMathCue) return null;

    // Reject ordinary long English prose sentences
    const lowerWords = rhs.match(/\b[a-z]{4,}\b/g) || [];
    if (lowerWords.length > 3) return null;

    const lhsLatex = exprToLatex(lhs);
    const rhsLatex = exprToLatex(rhs);
    const relLatex = relOp === '≈' ? '\\approx' : relOp === '∝' ? '\\propto' : '=';

    return `${lhsLatex} ${relLatex} ${rhsLatex}`;
}

/**
 * Automatically detects standalone plain-text formula paragraphs (<p>...</p> outside tables/links)
 * and upgrades them into styled KaTeX display formula boxes.
 */
export function autoFormatPlainEquations(html) {
    if (!html || typeof html !== 'string' || !html.includes('<p')) return html || '';

    // Avoid touching HTML inside tables
    const tableBlocks = [];
    let masked = html.replace(/<table\b[\s\S]*?<\/table>/gi, (tbl) => {
        const token = `%%ENOTES_TBL_${tableBlocks.length}%%`;
        tableBlocks.push(tbl);
        return token;
    });

    masked = masked.replace(/<p\b[^>]*>([\s\S]*?)<\/p>/gi, (fullP, inner) => {
        if (/<(?:img|a|table|ul|ol|div|blockquote|svg|figure|figcaption)\b/i.test(inner)) return fullP;
        if (/[$\\]/.test(inner)) return fullP;

        // Preserve HTML sub/sup before stripping bold/span tags
        const preNormalized = inner
            .replace(/<sub[^>]*>(.*?)<\/sub>/gi, '_{$1}')
            .replace(/<sup[^>]*>(.*?)<\/sup>/gi, '^{$1}')
            .replace(/<[^>]+>/g, ' ')
            .replace(/&times;/gi, '×')
            .replace(/&divide;/gi, '÷')
            .replace(/&plusmn;/gi, '±')
            .replace(/&nbsp;/gi, ' ')
            .replace(/\s+/g, ' ')
            .trim();

        const latex = convertPlainEquationToLatex(preNormalized);
        if (!latex) return fullP;
        return `<div class="enotes-formula-box">$$${latex}$$</div>`;
    });

    tableBlocks.forEach((tbl, idx) => {
        masked = masked.split(`%%ENOTES_TBL_${idx}%%`).join(tbl);
    });

    return masked;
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
    enhanced = autoFormatPlainEquations(enhanced);
    enhanced = wrapResponsiveTables(enhanced);

    const subHeadings = [];
    enhanced = enhanced.replace(/<h([34])([^>]*)>([\s\S]*?)<\/h\1>/gi, (full, level, attrs, inner) => {
        const label = decodeHtmlEntities(stripHtmlTags(inner)).replace(/\s*:\s*$/, '').trim();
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

/**
 * Ultra-resilient JSON parser that sanitizes HTML entities (&#x20;, &quot;),
 * leading/trailing HTML tags (<h1>...</h1>), markdown fences (```json),
 * and trailing backslashes often introduced when copying from LLM chat interfaces.
 */
export function cleanAndParseJson(raw) {
    if (!raw) return null;
    if (typeof raw === 'object') return raw;
    if (typeof raw !== 'string') return null;

    let res = raw.trim();
    // 1. Direct fast parse
    try {
        return JSON.parse(res);
    } catch {
        // Continue to sanitization
    }

    // 2. Decode HTML entities
    res = res
        .replace(/&#x20;/gi, ' ')
        .replace(/&#32;/gi, ' ')
        .replace(/&quot;/gi, '"')
        .replace(/&apos;/gi, "'")
        .replace(/&#39;/gi, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&amp;/gi, '&');

    // 3. Remove escaped newlines / trailing backslashes
    res = res.replace(/\\\r?\n/g, '\n').replace(/\\+$/gm, '');

    // 4. Strip markdown code fences
    res = res.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');

    // 5. Extract JSON object/array boundaries if surrounded by HTML tags like <h1>
    const startIdx = res.search(/[{\[]/);
    const endCurly = res.lastIndexOf('}');
    const endBracket = res.lastIndexOf(']');
    const endIdx = Math.max(endCurly, endBracket);
    if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
        res = res.slice(startIdx, endIdx + 1);
    }

    try {
        return JSON.parse(res);
    } catch {
        return null;
    }
}
