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

    // If it's already pure HTML and has no markdown block indicators, convert any stray **bold** and return
    const hasMarkdown = /(^#{1,6}\s|^\s*[-*+]\s|^\s*\d+\.\s|\|.*?\||```)/m.test(raw);
    if (!hasMarkdown && /<[a-z][\s\S]*>/i.test(raw)) {
        return raw
            .replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>')
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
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

    return formatReadableEquations(html);
}

export function formatReadableEquations(html) {
    if (!html) return '';
    const protectedTokens = [];
    const tokenized = String(html).replace(
        /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$(?:\\.|[^$\\\n])+?\$|<[^>]+>)/g,
        (m) => {
            const token = `%%EQ_PROT_${protectedTokens.length}%%`;
            protectedTokens.push(m);
            return token;
        }
    );

    let out = tokenized
        .replace(/->/g, '→')
        .replace(/&gt;=/g, '≥')
        .replace(/&lt;=/g, '≤')
        .replace(/>=/g, '≥')
        .replace(/<=/g, '≤')
        .replace(/\s\*\s/g, ' × ')
        .replace(/10\^\s*(-?\d+)/g, '10<sup>$1</sup>')
        .replace(/([a-zA-Z0-9\)\]])\^(\d+)/g, '$1<sup>$2</sup>')
        .replace(/\b([a-zA-Z]+)_([a-zA-Z0-9]+)\b/g, '$1<sub>$2</sub>')
        .replace(/(\d+(?:\.\d+)?)\s*deg\s*C\b/gi, '$1°C')
        .replace(/(\d+(?:\.\d+)?)\s*deg\b/gi, '$1°')
        .replace(/\bgamma\b/g, 'γ')
        .replace(/\bphi\b/g, 'φ')
        .replace(/\btheta\b/g, 'θ')
        .replace(/\bsigma\b/g, 'σ')
        .replace(/\btau\b/g, 'τ')
        .replace(/\balpha\b/g, 'α')
        .replace(/\bbeta\b/g, 'β')
        .replace(/\bdelta\b/g, 'δ')
        .replace(/\bDelta\b/g, 'Δ')
        .replace(/\bmu\b/g, 'μ')
        .replace(/\blambda\b/g, 'λ')
        .replace(/\bpi\b/g, 'π')
        .replace(/\brho\b/g, 'ρ')
        .replace(/\bepsilon\b/g, 'ε')
        .replace(/\bomega\b/g, 'ω')
        .replace(/\beta\b/g, 'η')
        .replace(/\b(\d*)A([12m])\b/g, '$1A<sub>$2</sub>')
        .replace(/\bN([cq])\b/g, 'N<sub>$1</sub>')
        .replace(/\bD(f)\b/g, 'D<sub>$1</sub>')
        .replace(/\bK([ap])\b/g, 'K<sub>$1</sub>')
        .replace(/\bAs2O5\b/g, 'As<sub>2</sub>O<sub>5</sub>')
        .replace(/\bCuSO4\b/g, 'CuSO<sub>4</sub>')
        .replace(/\bK2Cr2O7\b/g, 'K<sub>2</sub>Cr<sub>2</sub>O<sub>7</sub>')
        .replace(/\bCS2\b/g, 'CS<sub>2</sub>')
        .replace(/\bCCl4\b/g, 'CCl<sub>4</sub>')
        .replace(/\bCO2\b/g, 'CO<sub>2</sub>')
        .replace(/\bH2O\b/g, 'H<sub>2</sub>O')
        .replace(/\bSiO2\b/g, 'SiO<sub>2</sub>')
        .replace(/\bAl2O3\b/g, 'Al<sub>2</sub>O<sub>3</sub>')
        .replace(/\bFe2O3\b/g, 'Fe<sub>2</sub>O<sub>3</sub>')
        .replace(/\bCaSO4\b/g, 'CaSO<sub>4</sub>')
        .replace(/\bNa2SO4\b/g, 'Na<sub>2</sub>SO<sub>4</sub>')
        .replace(/\bMgSO4\b/g, 'MgSO<sub>4</sub>')
        .replace(/\bCaCO3\b/g, 'CaCO<sub>3</sub>')
        .replace(/\bMgCO3\b/g, 'MgCO<sub>3</sub>')
        .replace(/\bH2SO4\b/g, 'H<sub>2</sub>SO<sub>4</sub>')
        .replace(/\bCa\(OH\)2\b/g, 'Ca(OH)<sub>2</sub>')
        .replace(/\bMg\(OH\)2\b/g, 'Mg(OH)<sub>2</sub>')
        .replace(/\b(SO|NO)([23])\b/g, '$1<sub>$2</sub>')
        .replace(/\b(K|Na)2O\b/g, '$1<sub>2</sub>O');

    protectedTokens.forEach((tok, idx) => {
        out = out.split(`%%EQ_PROT_${idx}%%`).join(tok);
    });
    return out;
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
            summary: h.summary ? formatReadableEquations(h.summary) : h.summary,
            keyTakeaways: Array.isArray(h.keyTakeaways)
                ? h.keyTakeaways.map((t) => formatReadableEquations(t))
                : h.keyTakeaways,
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
