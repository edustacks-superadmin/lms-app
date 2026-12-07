import {
    enhanceTopicHtmlAndExtractSubheadings,
    formatTocTitle,
    isNumberedChapterText,
    isPartBannerText,
    stripHtmlTags,
    cleanAndParseJson,
    estimateReadTime,
} from './eNotesFormat';

/**
 * Lightweight, zero-dependency Markdown -> HTML converter that protects
 * LaTeX math blocks ($...$, $$...$$, \(...\), \[...\]) from mangling.
 */
export function renderMarkdownNotes(text) {
    if (!text) return '';
    const raw = String(text);

    // If it's already pure HTML and has no markdown block indicators, return as is
    const hasMarkdown = /(^#{1,6}\s|^\s*[-*+]\s|^\s*\d+\.\s|\|.*?\||```)/m.test(raw);
    if (!hasMarkdown && /<[a-z][\s\S]*>/i.test(raw)) {
        return raw;
    }

    // Protect inline <svg>...</svg> first so LaTeX math tokenization never touches SVG text/comments
    const svgTokens = [];
    let protectedText = raw.replace(/<svg\b[\s\S]*?<\/svg>/gi, (match) => {
        const token = `%%ENOTES_SVG_${svgTokens.length}%%`;
        svgTokens.push(match);
        return `\n${token}\n`;
    });

    const mathTokens = [];
    protectedText = protectedText.replace(
        /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$[^$\n]+?\$)/g,
        (match) => {
            const token = `%%ENOTES_MATH_${mathTokens.length}%%`;
            mathTokens.push(match);
            return token;
        }
    );

    // Protect raw HTML <figure>...</figure> and <table>...</table> blocks so markdown line-wrapping doesn't corrupt them
    const rawHtmlTokens = [];
    protectedText = protectedText.replace(/<(figure|table)\b[\s\S]*?<\/\1>/gi, (match) => {
        const token = `%%ENOTES_RAWHTML_${rawHtmlTokens.length}%%`;
        rawHtmlTokens.push(match);
        return `\n${token}\n`;
    });

    // Protect fenced code blocks
    const codeTokens = [];
    protectedText = protectedText.replace(/```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g, (_, lang, code) => {
        const token = `%%ENOTES_CODE_${codeTokens.length}%%`;
        const escaped = code
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        codeTokens.push(`<pre><code class="language-${lang || 'text'}">${escaped}</code></pre>`);
        return token;
    });

    const formatInline = (str) => {
        let s = str;
        // Inline code
        s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
        // Images ![alt](url)
        s = s.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" />');
        // Links [label](url)
        s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
        // Bold + Italic
        s = s.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
        // Bold
        s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
        // Italic
        s = s.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
        return s;
    };

    const lines = protectedText.split(/\r?\n/);
    const out = [];
    let i = 0;

    while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();

        if (!trimmed) {
            i++;
            continue;
        }

        // Restored fenced code block, raw HTML, or SVG block placeholder
        if (/^%%ENOTES_(?:CODE|RAWHTML|SVG)_\d+%%$/.test(trimmed)) {
            out.push(trimmed);
            i++;
            continue;
        }

        // Horizontal rule
        if (/^(?:---|\*\*\*|___)\s*$/.test(trimmed)) {
            out.push('<hr />');
            i++;
            continue;
        }

        // Headings # .. ######
        const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
        if (headingMatch) {
            const lvl = headingMatch[1].length;
            out.push(`<h${lvl}>${formatInline(headingMatch[2])}</h${lvl}>`);
            i++;
            continue;
        }

        // Blockquote
        if (/^>\s?/.test(trimmed)) {
            const bqLines = [];
            while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
                bqLines.push(lines[i].trim().replace(/^>\s?/, ''));
                i++;
            }
            out.push(`<blockquote><p>${formatInline(bqLines.join('<br />'))}</p></blockquote>`);
            continue;
        }

        // GFM Table
        const isTableStart = (idx) =>
            idx + 1 < lines.length &&
            lines[idx].trim().includes('|') &&
            /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[idx + 1].trim());

        if (isTableStart(i)) {
            const parseRow = (rowLine) =>
                rowLine
                    .trim()
                    .replace(/^\|/, '')
                    .replace(/\|$/, '')
                    .split(/(?<!\\)\|/)
                    .map((c) => formatInline(c.replace(/\\\|/g, '|').trim()));

            const headers = parseRow(lines[i]);
            i += 2; // skip header & separator
            const rows = [];
            while (i < lines.length && lines[i].trim().includes('|')) {
                rows.push(parseRow(lines[i]));
                i++;
            }
            const thead = `<thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead>`;
            const tbody = rows.length
                ? `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>`
                : '';
            out.push(`<table>${thead}${tbody}</table>`);
            continue;
        }

        // Unordered or Ordered List (with basic nesting via indentation)
        if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(line)) {
            const listStack = [];
            const closeTo = (targetIndent) => {
                while (listStack.length > 0 && listStack[listStack.length - 1].indent > targetIndent) {
                    const top = listStack.pop();
                    out.push(`</${top.tag}>`);
                }
            };

            while (i < lines.length) {
                const cur = lines[i];
                const m = cur.match(/^(\s*)([-*+]|\d+[.)])\s+(.+)$/);
                if (!m) break;
                const indent = m[1].length;
                const isOrdered = /^\d/.test(m[2]);
                const tag = isOrdered ? 'ol' : 'ul';
                const startNum = isOrdered ? parseInt(m[2], 10) : 1;
                const openTag = isOrdered && startNum > 1 ? `<ol start="${startNum}">` : `<${tag}>`;
                const itemHtml = formatInline(m[3]);

                if (listStack.length === 0 || indent > listStack[listStack.length - 1].indent) {
                    listStack.push({ tag, indent });
                    out.push(openTag);
                } else if (indent < listStack[listStack.length - 1].indent) {
                    closeTo(indent);
                    if (listStack.length === 0 || listStack[listStack.length - 1].tag !== tag) {
                        if (listStack.length > 0) {
                            const top = listStack.pop();
                            out.push(`</${top.tag}>`);
                        }
                        listStack.push({ tag, indent });
                        out.push(openTag);
                    }
                } else if (listStack[listStack.length - 1].tag !== tag) {
                    const top = listStack.pop();
                    out.push(`</${top.tag}>`);
                    listStack.push({ tag, indent });
                    out.push(openTag);
                }

                out.push(`<li>${itemHtml}</li>`);
                i++;
            }
            closeTo(-1);
            continue;
        }

        // Regular paragraph (accumulate until blank line or block start)
        const paraLines = [];
        while (i < lines.length) {
            const cur = lines[i];
            const t = cur.trim();
            if (
                !t ||
                /^(#{1,6}\s|>\s?|[-*+]\s|\d+[.)]\s|---|\*\*\*|___|%%ENOTES_(?:CODE|RAWHTML|SVG)_)/.test(t) ||
                isTableStart(i)
            ) {
                break;
            }
            paraLines.push(formatInline(t));
            i++;
        }
        if (paraLines.length > 0) {
            out.push(`<p>${paraLines.join('<br />')}</p>`);
        } else {
            i++;
        }
    }

    let html = out.join('\n');

    codeTokens.forEach((codeHtml, idx) => {
        html = html.split(`%%ENOTES_CODE_${idx}%%`).join(codeHtml);
    });
    rawHtmlTokens.forEach((rawHtml, idx) => {
        html = html.split(`%%ENOTES_RAWHTML_${idx}%%`).join(rawHtml);
    });
    mathTokens.forEach((math, idx) => {
        html = html.split(`%%ENOTES_MATH_${idx}%%`).join(math);
    });
    svgTokens.forEach((svgHtml, idx) => {
        html = html.split(`%%ENOTES_SVG_${idx}%%`).join(svgHtml);
    });

    return html;
}

/**
 * Standardizes raw eNotes data from string, JSON, or object into a structured format.
 */
export function normalizeENotesData(rawContent, fallbackMeta = {}) {
    if (!rawContent && !fallbackMeta?.description) return null;

    if (typeof rawContent === 'object' && rawContent !== null && Array.isArray(rawContent.headings)) {
        return rawContent;
    }

    if (typeof rawContent === 'string') {
        const cleaned = cleanAndParseJson(rawContent);
        if (cleaned) {
            if (Array.isArray(cleaned)) {
                return {
                    title: fallbackMeta.title || 'eNotes Study Material',
                    headings: cleaned,
                };
            }
            if (Array.isArray(cleaned.headings)) {
                return cleaned;
            }
        }
    }

    return {
        title: fallbackMeta.title || 'Comprehensive eNotes',
        subject: fallbackMeta.subject || 'General Studies',
        headings: [
            {
                id: 'sec-1',
                heading: '1. Introduction & Core Concepts',
                tag: 'High Yield',
                readTime: '3 mins',
                keyTakeaways: [
                    'Review key definitions and core concepts.',
                    'Pay attention to recurring exam patterns and formulas.',
                ],
                content:
                    fallbackMeta.description ||
                    (typeof rawContent === 'string' && !rawContent.startsWith('http') ? rawContent : '') ||
                    'Welcome to this digital eNotes module.',
            },
        ],
    };
}

/**
 * Prepares normalized eNotes headings with TOC metadata, subheadings,
 * enhanced HTML (callouts, responsive tables, plain-equation conversion),
 * and QRC detection.
 */
export function prepareENotesModule(eNotesData, meta = {}) {
    const rawHeadings = Array.isArray(eNotesData?.headings) ? eNotesData.headings : [];
    const titleHaystack = `${meta.title || ''} ${eNotesData?.title || ''} ${meta.chapterTitle || ''} ${meta.courseTitle || ''}`;

    const isQrc =
        meta.formatMode === 'qrc' ||
        eNotesData?.formatMode === 'qrc' ||
        /quick\s*revision|qrc|chart|cheat\s*sheet/i.test(titleHaystack) ||
        rawHeadings.some((h) => /comparison|formula|trap|qrc|matrix/i.test(h.tag || '')) ||
        rawHeadings.some((h) => /concept\s*\/\s*parameter|key\s*value|high-yield exam note/i.test(h.content || ''));

    let chapterCounter = 0;

    const renderedHeadings = rawHeadings.map((h, index) => {
        const headingText = h.heading || `Topic ${index + 1}`;
        const rawHtml = renderMarkdownNotes(h.content || '');
        const { html, subHeadings } = enhanceTopicHtmlAndExtractSubheadings(rawHtml, index);
        const strippedBody = stripHtmlTags(html);

        const isPartBanner = h.level === 'part' || isPartBannerText(headingText);
        const hasTakeaways = Array.isArray(h.keyTakeaways) && h.keyTakeaways.length > 0;
        const hasBodyContent = strippedBody.length > 0 || /<(img|table|svg|pre|blockquote)/i.test(html);
        const isDividerOnly = !hasTakeaways && (isPartBanner || (!hasBodyContent && !h.summary));

        if (!isPartBanner && !isDividerOnly) {
            chapterCounter += 1;
        }

        const tocTitle = formatTocTitle(headingText, isPartBanner || isDividerOnly ? null : chapterCounter, {
            isBanner: isPartBanner || isDividerOnly,
        });

        const isMajorNumbered = isPartBanner || isNumberedChapterText(headingText) || hasTakeaways;
        const topicKey = h.id || `topic-${index}`;

        return {
            ...h,
            index,
            topicKey,
            heading: headingText,
            tocTitle,
            html,
            subHeadings,
            strippedBody,
            isPartBanner,
            isDividerOnly,
            isMajorNumbered,
            hasTakeaways,
            hasBodyContent,
            readTime: h.readTime || (hasBodyContent ? estimateReadTime(html) : null),
            pyqCount: Number(h.pyqCount || 0),
            testedConcepts: Array.isArray(h.testedConcepts) ? h.testedConcepts : [],
        };
    });

    return {
        title: String(eNotesData?.title || meta.title || (isQrc ? 'Quick Revision Chart' : 'Interactive eNotes'))
            .replace(/\s*[—–-]\s*Comprehensive\s+eNotes$/i, '')
            .trim(),
        isQrc,
        headings: renderedHeadings,
    };
}
