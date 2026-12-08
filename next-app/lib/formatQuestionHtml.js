/**
 * Deterministic Exam Question HTML Formatter
 * Cleanly structures Match the Following, Assertion & Reason, and Statement-based
 * questions (English, Tamil, Telugu) while preserving LaTeX math, images, existing
 * tables, and bilingual structure.
 */

const ROMAN_LOWER = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];
const ROMAN_UPPER = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const ALPHA_LOWER = ['a', 'b', 'c', 'd', 'e', 'f'];
const ALPHA_UPPER = ['A', 'B', 'C', 'D', 'E', 'F'];

const REGIONAL_SCRIPT_RE = /[\u0B80-\u0BFF\u0C00-\u0C7F\u0900-\u097F\u0D00-\u0D7F\u0C80-\u0CFF]/;

function hasRegionalScript(text) {
    return REGIONAL_SCRIPT_RE.test(text || '');
}

function splitGluedBilingual(text) {
    if (!text || typeof text !== 'string') return null;
    if (/<hr\b[^>]*>/i.test(text)) return null;

    // If it already has multiple top-level <p> or <div> blocks separating the content, don't split here
    if (/(?:<\/p>\s*<p\b|<\/div>\s*<div\b)/i.test(text)) {
        return null;
    }

    const textOnly = text.replace(/<[^>]*>/g, ' ').trim();
    if (!/[a-zA-Z]{3,}/.test(textOnly) || !REGIONAL_SCRIPT_RE.test(textOnly)) {
        return null;
    }

    // Must start with English, not regional script
    const textStart = textOnly.slice(0, 30);
    if (REGIONAL_SCRIPT_RE.test(textStart)) {
        return null;
    }

    // First try clean boundary: line break followed by regional script
    const lineBreakMatch = text.match(/^([\s\S]+?)(<br\s*\/?>\s*|\n\s*|<\/p>\s*<p\b[^>]*>)(?=(?:<[^>]+>|\s)*(?:[0-9]+[.\)\s]+|\([0-9a-zA-Z]\)\s*)?['"‘“«]?(?:[\u0B80-\u0BFF\u0C00-\u0C7F\u0900-\u097F]))([\s\S]+)$/i);
    if (lineBreakMatch) {
        let eng = lineBreakMatch[1].trim();
        let reg = lineBreakMatch[3].trim();
        if (/^<p\b/i.test(text)) {
            if (!/<\/p>$/i.test(eng)) eng += '</p>';
            if (!/^<p\b/i.test(reg)) reg = '<p>' + reg;
        }
        const engText = eng.replace(/<[^>]*>/g, ' ').trim();
        const regText = reg.replace(/<[^>]*>/g, ' ').trim();
        if (/[a-zA-Z]{3,}/.test(engText) && !REGIONAL_SCRIPT_RE.test(engText) && REGIONAL_SCRIPT_RE.test(regText) && engText.length > 15 && regText.length > 15) {
            return { english: eng, regional: reg };
        }
    }

    // Look for transition from English sentence/paragraph/list ending to Regional text
    const m = text.match(/^([\s\S]*?[a-zA-Z0-9\.\?!;:\)\]](?:<\/strong>|<\/p>|<\/div>|<br\s*\/?>|\s)*)\s+((?:சரியான|பின்வரும்|கீழ்க்கண்ட|பொருத்துக|கூற்று|காரணம்|கீழே|மேற்கண்ட|கீழ்க்காணும்|விடை|இணை|பட்டியல்|கண்டறி|தேர்வு|வகை|விளக்கம்|விதிகள்|வரைபடம்|மதிப்பு|ஆண்டு|கணக்கிடு|நிகழ்வு|பயன்|பிரிவு|அளவு|எவை|எது|குறிப்பு|முக்கிய|விபரம்|முடிவு|தொடர்பு|அமைப்பு|பொருண்மை|நிலை|திட்டம்|முறை|பணி|மண்டலம்|செயல்|பொருள்|குறியீடு|இயக்கம்|வடிவம்|பாதை|பொது|பாகம்|கருவி|பண்பு|காரணி|விளைவு|அம்சம்|பகுதி|வரலாறு|நாட்கள்|ஆசிரியர்|புத்தகம்|கட்டுரை|விதிமுறை|விதி|சட்டம்|உறுப்பு|தகவல்|அறிக்கை|விவரம்|உரையாடல்|வரிசை|அட்டவணை|குழு|எண்ணிக்கை|விதிவிலக்கு|அடிப்படையில்|ஒப்பீடு|பொறுத்தவரை|சார்ந்த|காரணமாக|சார்ந்து|நேரம்|காலம்|பயிற்சி|களம்|மாதம்|இடம்|மாநிலம்|ஆறு|தலைவர்|நூல்|முதன்|முதல்|கடைசி|உயர்ந்த|குறைந்த|அதிக|அனைத்தும்|இரண்டும்|ஒன்று|இரண்டு|மூன்று|நான்கு|ஐந்து|ஆறு|ஏழு|எட்டு|ஒன்பது|பத்து|க్రింది|సరైన|జతపరచ|ప్రకటన|కారణం|జాబితా|వరుస|[\u0B80-\u0BFF\u0C00-\u0C7F\u0900-\u097F]{4,})[\s\S]*)$/);

    if (m) {
        const eng = m[1].trim();
        const reg = m[2].trim();
        const engText = eng.replace(/<[^>]*>/g, ' ');
        const regText = reg.replace(/<[^>]*>/g, ' ');
        if (/[a-zA-Z]{3,}/.test(engText) && !REGIONAL_SCRIPT_RE.test(engText) && REGIONAL_SCRIPT_RE.test(regText) && engText.length > 15 && regText.length > 15) {
            return { english: eng, regional: reg };
        }
    }
    return null;
}

const MATCH_KEYWORD_RE = /\bmatch(?:es|ed|ing)?\b|\bpairs?\b|\blist\s*[-–]?\s*i\b|\bcolumn\s*[-–]?\s*[a1i]\b|பொருத்துக|பொருத்த|பொருந்து|இணைகள்|இணை|பட்டியல்|ஜோடி|ஜோடிகள்|జతపరచ|జతపరుచు|జాబితా|వరుస/i;
const STMT_INTRO_RE = /\b(statement|statements|consider|following|which of|select|choose|true|false|correct)\b|கூற்று|பின்வரும்|கருதுக|எவை|எது|சரியான|ప్రకటన|క్రింది|సరైన/i;
const TRAILING_PROMPT_RE = /(?:(?<=[.?!])\s+|[\n\r]\s*|^\s*|\s+(?=(?:Codes?\s*:|Code\s*:|குறியீடுகள்\s*:?|குறியீடு\s*:?|\(a\)\s+\(b\)\s+\(c\)\s+\(d\))))((?:In the light of the above|Which of the (?:statements? )?(?:given )?above|Which of these|How many of the above|Select the correct|Choose the correct|Codes?\s*:|Code\s*:|குறியீடுகள்\s*:?|குறியீடு\s*:?|சரியான\s+(?:குறியீடு|விடை|இணை|விடையைத்)|மேற்கண்ட(?:\s+கூற்றுகளில்)?|மேற்கூறிய|கீழே\s+கொடுக்கப்பட்டுள்ள[\s\S]*?தேர்ந்தெடு\s*:?|கீழே கொடுக்கப்பட்டுள்ளவைகளில்|கீழ்க்காணும்\s+(?:சரியான|விடை)|கூற்றுகளில்\s+எது|క్రింది వాటిలో|పై ప్రకటనలలో|(?<!\w)\(a\)\s+\(b\)\s+\(c\)\s+\(d\))[\s\S]*)$/i;

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function stripOuterInlineTags(html) {
    let s = (html || '').trim();
    // Unwrap outer <strong>...</strong> or <b>...</b> if it wraps the entire string cleanly
    let changed = true;
    while (changed) {
        changed = false;
        const mStrong = s.match(/^<strong\b[^>]*>([\s\S]*?)<\/strong>$/i);
        if (mStrong && !/<\/strong>[\s\S]*<strong\b/i.test(mStrong[1])) {
            s = mStrong[1].trim();
            changed = true;
            continue;
        }
        const mB = s.match(/^<b\b[^>]*>([\s\S]*?)<\/b>$/i);
        if (mB && !/<\/b>[\s\S]*<b\b/i.test(mB[1])) {
            s = mB[1].trim();
            changed = true;
        }
    }
    return s;
}

function stripInlineStrong(html) {
    return (html || '').replace(/<\/?(?:strong|b)\b[^>]*>/gi, '').trim();
}

function cleanItemText(text) {
    return (text || '')
        .replace(/[\s\u00A0]+/g, ' ')
        .replace(/[,;—–]+\s*$/, '')
        .trim();
}

function splitTrailingPrompt(text) {
    if (!text) return { body: '', trailing: '' };
    const m = text.match(TRAILING_PROMPT_RE);
    if (!m) return { body: text.trim(), trailing: '' };
    const idx = text.lastIndexOf(m[1]);
    if (idx <= 0) return { body: text.trim(), trailing: '' };
    return {
        body: text.slice(0, idx).trim(),
        trailing: m[1].trim()
    };
}

/**
 * Shield math expressions and media/table tags so structural regexes never corrupt equations or existing markup.
 */
function shieldProtectedSegments(html) {
    const tokens = [];
    const save = (match) => {
        const key = `@@QS_${tokens.length}@@`;
        tokens.push(match);
        return key;
    };

    let out = String(html || '');
    // Preserve already formatted blocks, tables, pre, code, svg, img
    out = out.replace(/<table\b[\s\S]*?<\/table>/gi, save);
    out = out.replace(/<pre\b[\s\S]*?<\/pre>/gi, save);
    out = out.replace(/<code\b[\s\S]*?<\/code>/gi, save);
    out = out.replace(/<svg\b[\s\S]*?<\/svg>/gi, save);
    out = out.replace(/<img\b[^>]*>/gi, save);
    // Preserve KaTeX / LaTeX math
    out = out.replace(/\$\$[\s\S]+?\$\$/g, save);
    out = out.replace(/\\\[[\s\S]+?\\\]/g, save);
    out = out.replace(/\\\([\s\S]+?\\\)/g, save);
    out = out.replace(/(?<!\\)\$(?:\\.|[^$\\\n<>])+?\$/g, save);

    return { text: out, tokens };
}

function restoreProtectedSegments(html, tokens) {
    if (!tokens || tokens.length === 0) return html;
    let out = html;
    // Restore repeatedly in case a token ended up inside another restored chunk
    for (let pass = 0; pass < 3; pass++) {
        let replaced = false;
        out = out.replace(/@@QS_(\d+)@@/g, (m, idx) => {
            replaced = true;
            return tokens[Number(idx)] ?? m;
        });
        if (!replaced) break;
    }
    return out;
}

/**
 * Extract sequential items from text using a specific marker family.
 * E.g. style='paren_roman' matches (i), (ii), (iii)...
 */
function extractSequentialItems(text, style, allowAnyStart = false) {
    const seqMap = {
        paren_roman: ROMAN_LOWER,
        paren_alpha: ALPHA_LOWER,
        paren_num: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
        dot_num: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
        dot_alpha_upper: ALPHA_UPPER,
        dot_alpha_lower: ALPHA_LOWER,
        dot_roman_upper: ROMAN_UPPER
    };
    const seq = seqMap[style];
    if (!seq) return null;

    const makeRegex = (label) => {
        if (style === 'paren_roman' || style === 'paren_alpha' || style === 'paren_num') {
            return new RegExp(`(?:^|[\\s:;?\\n])(\\(${label}\\))\\s+`, style === 'paren_alpha' ? '' : 'i');
        }
        if (style === 'dot_num') {
            return new RegExp(`(?:^|[\\s:;?\\n])(${label}[.)])\\s+`);
        }
        if (style === 'dot_alpha_upper') {
            return new RegExp(`(?:^|[\\s:;?\\n])(${label}[.)])\\s+`);
        }
        if (style === 'dot_alpha_lower') {
            return new RegExp(`(?:^|[\\s:;?\\n])(${label}[.)])\\s+`);
        }
        if (style === 'dot_roman_upper') {
            return new RegExp(`(?:^|[\\s:;?\\n])(${label}[.)])\\s+`);
        }
        return null;
    };

    const hits = [];
    let cursor = 0;
    let seqIdx = 0;

    if (allowAnyStart) {
        // Find whichever earliest marker exists (mainly 1 vs a vs i)
        const m0 = text.slice(cursor).match(makeRegex(seq[0]));
        if (!m0) return null;
    }

    while (seqIdx < seq.length) {
        const sub = text.slice(cursor);
        const rx = makeRegex(seq[seqIdx]);
        const m = sub.match(rx);
        if (!m) break;

        // m.index points to boundary char or start; locate actual marker start
        const markerStr = m[1];
        const relMarkerPos = m[0].indexOf(markerStr);
        const absStart = cursor + m.index + relMarkerPos;
        const absContentStart = absStart + markerStr.length;

        hits.push({
            label: markerStr,
            start: absStart,
            contentStart: absContentStart
        });
        cursor = absContentStart;
        seqIdx++;
    }

    if (hits.length < 2) return null;

    const firstStart = hits[0].start;
    const lead = text.slice(0, firstStart).trim();
    // Guard: if earlier sibling markers from the same family appear in `lead` (e.g. out-of-order "(3)...(4)...(1)...(2)"), do not treat as a sequential statement list
    if (style === 'paren_num' && /\([2-9]\)\s+/.test(lead)) return null;
    if (style === 'paren_roman' && /\((?:ii|iii|iv|v)\)\s+/i.test(lead)) return null;
    const items = hits.map((hit, i) => {
        const nextStart = i + 1 < hits.length ? hits[i + 1].start : text.length;
        const rawBody = text.slice(hit.contentStart, nextStart).trim();
        return {
            label: hit.label,
            text: cleanItemText(rawBody),
            rawText: rawBody
        };
    });

    return { lead, items, firstStart };
}

function tryExtractBestSequential(text, styles, { pickEarliest = false } = {}) {
    if (!pickEarliest) {
        for (const style of styles) {
            const res = extractSequentialItems(text, style);
            if (res && res.items.length >= 2) {
                return { style, ...res };
            }
        }
        return null;
    }

    let best = null;
    for (const style of styles) {
        const res = extractSequentialItems(text, style);
        if (res && res.items.length >= 2) {
            if (!best || res.firstStart < best.firstStart) {
                best = { style, ...res };
            }
        }
    }
    return best;
}

function inferDefaultListHeaders(text) {
    if (/[\u0B80-\u0BFF]/.test(text)) {
        return ['பட்டியல் - I', 'பட்டியல் - II'];
    }
    if (/[\u0C00-\u0C7F]/.test(text)) {
        return ['జాబితా - I', 'జాబితా - II'];
    }
    return ['List - I', 'List - II'];
}

function buildMatchTableHtml(leadHtml, col1Header, col2Header, rows, trailingHtml = '') {
    let out = '';
    if (leadHtml) {
        out += `<p class="q-match-lead">${leadHtml}</p>`;
    }
    out += `<table class="q-match-table">`;
    if (col1Header || col2Header) {
        out += `<thead><tr><th>${col1Header || 'List - I'}</th><th>${col2Header || 'List - II'}</th></tr></thead>`;
    }
    out += `<tbody>`;
    for (const row of rows) {
        const leftLabelHtml = row.leftLabel ? `<span class="q-match-key">${escapeHtml(row.leftLabel)}</span> ` : '';
        const rightLabelHtml = row.rightLabel ? `<span class="q-match-key">${escapeHtml(row.rightLabel)}</span> ` : '';
        out += `<tr><td>${leftLabelHtml}${row.leftText}</td><td>${rightLabelHtml}${row.rightText}</td></tr>`;
    }
    out += `</tbody></table>`;
    if (trailingHtml) {
        out += `<p class="q-trailing-prompt"><strong>${trailingHtml}</strong></p>`;
    }
    return out;
}

/**
 * Parse adjacent List-I and List-II paragraphs into a single 2-column table.
 */
function parseListParagraph(rawInner) {
    const clean = stripInlineStrong(rawInner.replace(/<br\s*\/?>/gi, ' ').replace(/\r?\n/g, ' ')).trim();
    const listMatch = clean.match(
        /^((?:List|Column|பட்டியல்|జాబితా|వరుస)\s*[-–]?\s*(II|I|[12AB])(?:\s*\([^)]+\))?)\s*[:–—-]?\s*([\s\S]+)$/i
    );
    if (!listMatch) return null;

    const header = listMatch[1].replace(/\s+/g, ' ').trim();
    const numeral = listMatch[2].toUpperCase();
    const body = listMatch[3].trim();
    const isFirst = numeral === 'I' || numeral === '1' || numeral === 'A';
    const parsed = tryExtractBestSequential(body, ['dot_num', 'paren_num', 'paren_alpha', 'paren_roman', 'dot_alpha_upper', 'dot_alpha_lower']);
    if (!parsed || parsed.items.length < 2) return null;

    return { header, isFirst, items: parsed.items };
}

/**
 * Try formatting a single block (<p> or text chunk) as Match / Assertion-Reason / Statements.
 */
function formatSingleBlock(rawHtml, { prevIsMatchIntro = false } = {}) {
    if (!rawHtml || typeof rawHtml !== 'string') return rawHtml;
    if (/^\s*@@QS_\d+@@\s*$/i.test(rawHtml)) return rawHtml;
    if (/class\s*=\s*["'][^"']*(?:q-ar-|q-stmt-|q-match-|q-prompt|q-trailing-prompt)/i.test(rawHtml)) return rawHtml;

    // Extract inner HTML if wrapped in a single <p>...</p>
    let inner = rawHtml.trim();
    const pWrap = inner.match(/^<p\b([^>]*)>([\s\S]*)<\/p>$/i);
    if (pWrap) {
        inner = pWrap[2].trim();
    }
    if (!inner) return rawHtml;

    // Preserve literal line breaks and <br/> as newlines for analysis
    const unwrapped = stripOuterInlineTags(inner);
    const normalizedText = stripInlineStrong(
        unwrapped
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/\r\n|\r/g, '\n')
    )
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n[ \t]+/g, '\n')
        .trim();

    if (!normalizedText) return rawHtml;

    // ---------------------------------------------------------
    // 1. ASSERTION & REASON FORMATTER
    // ---------------------------------------------------------
    const arRegex = /(Assertion\s*(?:\[[A-Za-z]\]|\([A-Za-z]\))?|வாதக்\s*கூற்று\s*(?:\[[A-Za-z]\]|\([A-Za-z]\))?|கூற்று\s*(?:\[[A-Za-z]\]|\([A-Za-z]\))?|ప్రకటన\s*(?:\[[A-Za-z]\]|\([A-Za-z]\))?|అభిప్రాయం\s*(?:\[[A-Za-z]\]|\([A-Za-z]\))?|Reason\s*(?:\[[A-Za-z]\]|\([A-Za-z]\))?|కారణం\s*(?:\[[A-Za-z]\]|\([A-Za-z]\))?|காரணம்\s*(?:\[[A-Za-z]\]|\([A-Za-z]\))?)\s*:\s*/gi;
    const arMatches = [...normalizedText.matchAll(arRegex)];
    if (arMatches.length >= 2) {
        const hasAssertion = arMatches.some(m => /^(?:Assertion|வாதக்\s*கூற்று|கூற்று|ప్రకటన|అభిప్రాయం)/i.test(m[1]));
        const hasReason = arMatches.some(m => /^(?:Reason|காரணம்|కారణం)/i.test(m[1]));

        if (hasAssertion && hasReason) {
            const lead = normalizedText.slice(0, arMatches[0].index).replace(/\n+/g, ' ').trim();
            const items = arMatches.map((m, idx) => {
                const start = m.index + m[0].length;
                const end = idx + 1 < arMatches.length ? arMatches[idx + 1].index : normalizedText.length;
                const rawItemBody = normalizedText.slice(start, end).trim();
                const isAssertion = /^(?:Assertion|வாதக்\s*கூற்று|கூற்று|ప్రకటన|అభిప్రాయం)/i.test(m[1]);
                return {
                    label: m[1].replace(/\s+/g, ' ').trim(),
                    rawBody: rawItemBody,
                    isAssertion
                };
            });

            const lastIdx = items.length - 1;
            const { body: cleanLast, trailing } = splitTrailingPrompt(items[lastIdx].rawBody);
            items[lastIdx].rawBody = cleanLast;

            let html = '';
            if (lead) {
                html += `<p class="q-prompt"><strong>${lead}</strong></p>`;
            }
            html += `<div class="q-ar-group">`;
            for (const it of items) {
                const cls = it.isAssertion ? 'q-ar-item q-ar-assertion' : 'q-ar-item q-ar-reason';
                html += `<p class="${cls}"><strong>${it.label}:</strong> ${it.rawBody.replace(/\n+/g, ' ').trim()}</p>`;
            }
            html += `</div>`;
            if (trailing) {
                html += `<p class="q-trailing-prompt"><strong>${trailing.replace(/\n+/g, ' ').trim()}</strong></p>`;
            }
            return html;
        }
    }

    // ---------------------------------------------------------
    // 2. STATEMENT I / II / 1 / 2 FORMATTER
    // ---------------------------------------------------------
    const stmtLabelRegex = /((?:Statement|கூற்று|ప్రకటన)\s*(?:\(?\s*(?:I{1,3}|IV|V|VI|[1-6])\s*\)?|\[(?:I{1,3}|IV|[1-6])\]))\s*:\s*/gi;
    const stmtMatches = [...normalizedText.matchAll(stmtLabelRegex)];
    if (stmtMatches.length >= 2) {
        const lead = normalizedText.slice(0, stmtMatches[0].index).trim();
        const items = stmtMatches.map((m, idx) => {
            const start = m.index + m[0].length;
            const end = idx + 1 < stmtMatches.length ? stmtMatches[idx + 1].index : normalizedText.length;
            return {
                label: m[1].replace(/\s+/g, ' ').trim(),
                body: normalizedText.slice(start, end).replace(/\n+/g, ' ').trim()
            };
        });
        const lastIdx = items.length - 1;
        const { body: cleanLast, trailing } = splitTrailingPrompt(items[lastIdx].body);
        items[lastIdx].body = cleanLast;

        let html = '';
        if (lead) {
            html += `<p class="q-stmt-lead"><strong>${lead}</strong></p>`;
        }
        html += `<div class="q-stmt-list">`;
        for (const it of items) {
            html += `<p class="q-stmt-item"><strong class="q-stmt-marker">${it.label}:</strong> ${it.body}</p>`;
        }
        html += `</div>`;
        if (trailing) {
            html += `<p class="q-trailing-prompt"><strong>${trailing}</strong></p>`;
        }
        return html;
    }

    // ---------------------------------------------------------
    // 3. MATCH THE FOLLOWING (within a single block)
    // ---------------------------------------------------------
    const hasMatchCue = prevIsMatchIntro || MATCH_KEYWORD_RE.test(normalizedText);
    const isMatchContext = hasMatchCue || /\n/.test(normalizedText);

    if (isMatchContext) {
        // 3A: Separate List-I + List-II inside same block (e.g., #128111 or `List - I ... List - II ...`)
        // Case i: Explicit List I / Column A ... List II / Column B headers inside one block
        const inlineListSplit = normalizedText.match(
            /([\s\S]*?(?:^|\n))\s*((?:List|Column|Type|பட்டியல்|கலம்|வகை|வரிசை|జాబితా|వరుస)\s*[-–]?\s*['"]?(?:I\b|1\b|A\b|அ)['"]?(?:\s*\([^)]+\))?)\s*[:–—-]?\s*\n([\s\S]+?)\n\s*((?:List|Column|Type|பட்டியல்|கலம்|வகை|வரிசை|జాబితా|వరుస)\s*[-–]?\s*['"]?(?:II\b|2\b|B\b|ஆ)['"]?(?:\s*\([^)]+\))?)\s*[:–—-]?\s*\n([\s\S]+)$/i
        );
        if (inlineListSplit) {
            const [, rawLead, h1, body1, h2, body2] = inlineListSplit;
            const seq1 = tryExtractBestSequential(body1, ['dot_num', 'paren_num', 'paren_alpha', 'paren_roman', 'dot_alpha_upper', 'dot_alpha_lower']);
            const seq2 = tryExtractBestSequential(body2, ['paren_alpha', 'paren_roman', 'dot_num', 'paren_num', 'dot_alpha_upper', 'dot_alpha_lower']);
            if (seq1 && seq2 && seq1.items.length >= 2 && seq2.items.length >= 2) {
                const count = Math.max(seq1.items.length, seq2.items.length);
                const rows = [];
                for (let i = 0; i < count; i++) {
                    rows.push({
                        leftLabel: seq1.items[i]?.label || '',
                        leftText: seq1.items[i]?.text || '',
                        rightLabel: seq2.items[i]?.label || '',
                        rightText: seq2.items[i]?.text || ''
                    });
                }
                return buildMatchTableHtml(
                    rawLead.trim() ? `<strong>${rawLead.replace(/\n+/g, ' ').trim()}</strong>` : '',
                    h1.replace(/\s+/g, ' ').trim(),
                    h2.replace(/\s+/g, ' ').trim(),
                    rows
                );
            }
        }

        // Case ii: Separate left list (a)..(d) then `— [optional connector word] 1. ..., 2. ...` (#128111, #128244)
        // OR stacked vertical (a)..(d) directly followed on new line by 1..4 (#128126)
        if (hasMatchCue) {
            const sepMatch = normalizedText.match(
                /^([\s\S]+?)\s*(?:—|–|\bwith\b)\s*(?:(years?|months?|dates?|places?|states?|rivers?|leaders?|authors?|books?|days?|articles?|amendments?|ஆண்டுகள்|நிகழ்வுகள்|இடங்கள்|மாநிலங்கள்|ஆறுகள்|நூல்கள்)\s*:?\s+)?((?:1\.|\(1\)|\(i\)|1\))\s*[\s\S]+)$/i
            ) || normalizedText.match(
                /^([\s\S]+?)\s+(years?|months?|dates?|places?|states?|rivers?|leaders?|authors?|books?|days?|articles?|amendments?|ஆண்டுகள்|நிகழ்வுகள்|இடங்கள்|மாநிலங்கள்|ஆறுகள்|நூல்கள்)\s*:\s*((?:1\.|\(1\)|\(i\)|1\))\s*[\s\S]+)$/i
            ) || normalizedText.match(
                /^([\s\S]+?)\n\s*()((?:1\.|\(1\)|\(i\)|1\))\s+[\s\S]+)$/i
            );
            if (sepMatch) {
                const [, leftRaw, rightHint, rightRaw] = sepMatch;
                const cleanLeftRaw = leftRaw.replace(/[\s—–:-]+$/, '').trim();
                const leftSeq = tryExtractBestSequential(cleanLeftRaw, ['paren_alpha', 'dot_alpha_upper', 'dot_alpha_lower', 'paren_roman', 'dot_num', 'paren_num']);
                const { body: rightBodyClean, trailing } = splitTrailingPrompt(rightRaw);
                const rightSeq = tryExtractBestSequential(rightBodyClean, ['dot_num', 'paren_num', 'paren_roman', 'paren_alpha', 'dot_alpha_upper']);

                if (leftSeq && rightSeq && leftSeq.items.length >= 2 && rightSeq.items.length >= 2) {
                    const [defH1, defH2] = inferDefaultListHeaders(normalizedText);
                    const col2Header = rightHint
                        ? rightHint.charAt(0).toUpperCase() + rightHint.slice(1)
                        : defH2;
                    const count = Math.max(leftSeq.items.length, rightSeq.items.length);
                    const rows = [];
                    for (let i = 0; i < count; i++) {
                        rows.push({
                            leftLabel: leftSeq.items[i]?.label || '',
                            leftText: leftSeq.items[i]?.text || '',
                            rightLabel: rightSeq.items[i]?.label || '',
                            rightText: rightSeq.items[i]?.text || ''
                        });
                    }
                    const leadClean = leftSeq.lead.replace(/[\s:–—-]+$/, '').replace(/\n+/g, ' ').trim();
                    const leadHtml = leadClean ? `<strong>${leadClean}:</strong>` : '';
                    return buildMatchTableHtml(leadHtml, defH1, col2Header, rows, trailing);
                }
            }
        }

        // 3B: Interleaved pairs: `(a) Foo – 1. Bar (b) ...` or `1. Foo – (a) Bar 2. ...` or `(1) Commensalism – desc`
        let workText = normalizedText.replace(/\b(?:List\s*[-–]?\s*I\s+List\s*[-–]?\s*II|Column\s*A\s+Column\s*B)\b/gi, '').trim();
        const seqPairs = tryExtractBestSequential(workText, [
            'paren_alpha',
            'dot_alpha_upper',
            'dot_alpha_lower',
            'paren_num',
            'paren_roman',
            'dot_num'
        ], { pickEarliest: true });
        let matchTrailing = '';
        if (seqPairs && seqPairs.items.length >= 2) {
            const lastItem = seqPairs.items[seqPairs.items.length - 1];
            const { body: cleanLastBody, trailing: extractedTrailing } = splitTrailingPrompt(lastItem.rawText);
            if (extractedTrailing) {
                lastItem.rawText = cleanLastBody;
                matchTrailing = extractedTrailing;
            }
        }

        if (seqPairs && seqPairs.items.length >= 2) {
            const parsedRows = [];
            let allHaveExplicitRightMarker = true;

            for (const item of seqPairs.items) {
                const content = item.rawText.replace(/\n+/g, ' ').trim();
                // 1) Explicit separator + right numbered/roman/alpha marker: `Minamata disease – 1. Nitrate` or `1. Veerashaivam — (a) Ramanujar`
                const rightMarked = content.match(
                    /^([\s\S]+?)\s*(?:–|—|\s-\s|->|=>|:|\s)\s*(\(\s*(?:[1-9]|i{1,3}|iv|v|[a-f])\s*\)|(?:[1-9]|i{1,3}|iv|v|[a-f])[\.\)])\s+([\s\S]+)$/i
                );
                if (rightMarked) {
                    const leftTxt = cleanItemText(rightMarked[1].replace(/[–—\-:]+$/, ''));
                    const rLabel = rightMarked[2].replace(/\s+/g, '');
                    const rText = cleanItemText(rightMarked[3]);
                    if (leftTxt && rText) {
                        parsedRows.push({
                            leftLabel: item.label,
                            leftText: leftTxt,
                            rightLabel: rLabel,
                            rightText: rText
                        });
                        continue;
                    }
                }

                // 2) Implicit separator (`–`, `—`, `-`, `->`, `=>`) for matched pairs (e.g. #128092, #128106, #128140, #128170)
                allHaveExplicitRightMarker = false;
                if (hasMatchCue) {
                    const pairSplit = content.match(/^([\s\S]+?)\s+(?:–|—|-|->|=>)\s+([\s\S]+)$/);
                    if (pairSplit) {
                        const leftTxt = cleanItemText(pairSplit[1]);
                        const rightTxt = cleanItemText(pairSplit[2]);
                        if (leftTxt && rightTxt && leftTxt.length <= 140) {
                            parsedRows.push({
                                leftLabel: item.label,
                                leftText: leftTxt,
                                rightLabel: '',
                                rightText: rightTxt
                            });
                            continue;
                        }
                    }
                }
                break;
            }

            if (parsedRows.length === seqPairs.items.length && parsedRows.length >= 2) {
                if (hasMatchCue || allHaveExplicitRightMarker) {
                    const rowSampleText = parsedRows.map(r => r.leftText).join(' ');
                    let leadRaw = seqPairs.lead.trim();
                    let [h1, h2] = allHaveExplicitRightMarker
                        ? inferDefaultListHeaders(leadRaw + ' ' + normalizedText)
                        : (
                            /[\u0B80-\u0BFF]/.test(rowSampleText)
                                ? ['இணை / தலைப்பு', 'விவரம்']
                                : /[\u0C00-\u0C7F]/.test(rowSampleText)
                                    ? ['జత / అంశం', 'వివరణ']
                                    : ['Item / Term', 'Description / Match']
                        );
                    // Extract explicit column header line like "South Language — North Language" or "List I | List II" before the items
                    const colHeaderLineMatch = leadRaw.match(/(?:^|\n|:\s*)([^\n:—–|/]{2,50})\s*[—–|/]\s*([^\n:—–|/]{2,50})$/);
                    if (colHeaderLineMatch) {
                        h1 = colHeaderLineMatch[1].trim();
                        h2 = colHeaderLineMatch[2].trim();
                        leadRaw = leadRaw.slice(0, colHeaderLineMatch.index).replace(/[:–—\s]+$/, '').trim();
                    }
                    const leadClean = leadRaw.replace(/\n+/g, ' ').trim();
                    const leadHtml = leadClean ? `<strong>${leadClean}</strong>` : '';
                    return buildMatchTableHtml(leadHtml, h1, h2, parsedRows, matchTrailing);
                }
            }
        }
    }

    // ---------------------------------------------------------
    // 4. SEQUENTIAL STATEMENTS ((i)(ii)(iii), (1)(2)(3), 1. 2. 3.)
    // ---------------------------------------------------------
    const { body: stmtScanBody, trailing: stmtTrailing } = splitTrailingPrompt(normalizedText);
    const hasLineBreaks = /\n/.test(stmtScanBody);
    const hasIntroCue = STMT_INTRO_RE.test(stmtScanBody);

    let stmtSeq = tryExtractBestSequential(stmtScanBody, ['paren_roman', 'paren_num']);
    if (!stmtSeq && (hasIntroCue || hasLineBreaks)) {
        stmtSeq = tryExtractBestSequential(stmtScanBody, ['dot_num', 'dot_roman_upper']);
    }

    if (stmtSeq && stmtSeq.items.length >= 2) {
        // Guard against option/prose fragments like "(i) and (ii) are correct" or "Statements (1) and (2) both..."
        const CONJ_OR_TINY_RE = /^(?:and|or|are|is|only|both|neither|nor|with|of|the\s+above|மற்றும்|அல்லது|மட்டும்|మరియు|లేదా|మాత్రమే)\b/i;
        const hasConjunctionFragment = stmtSeq.items.some(it => CONJ_OR_TINY_RE.test(it.text.trim()) || (!hasLineBreaks && it.text.trim().length < 6));
        const allSubstantive = stmtSeq.items.every(it => it.text.trim().length >= 12);

        const looksGenuineStatements =
            !hasConjunctionFragment &&
            (stmtSeq.items.length >= 3 || allSubstantive || hasLineBreaks);

        if (looksGenuineStatements) {
            let html = '';
            const leadClean = stmtSeq.lead.replace(/\n+/g, ' ').trim();
            if (leadClean) {
                html += `<p class="q-stmt-lead"><strong>${leadClean}</strong></p>`;
            }
            html += `<div class="q-stmt-list">`;
            for (const it of stmtSeq.items) {
                html += `<p class="q-stmt-item"><strong class="q-stmt-marker">${it.label}</strong> ${it.rawText.replace(/\n+/g, ' ').trim()}</p>`;
            }
            html += `</div>`;
            if (stmtTrailing) {
                html += `<p class="q-trailing-prompt"><strong>${stmtTrailing}</strong></p>`;
            }
            return html;
        }
    }

    // In HTML, newlines inside paragraph blocks should be treated as whitespace, not converted to <br/>
    if (/\r?\n/.test(inner)) {
        return `<p>${inner.replace(/\r?\n/g, ' ')}</p>`;
    }

    return rawHtml;
}

function fixLigatures(text) {
    if (!text || typeof text !== 'string') return text;
    return text
        .replace(/\bef\s+fective\b/gi, 'effective')
        .replace(/\bef\s+fects\b/gi, 'effects')
        .replace(/\bef\s+fect\b/gi, 'effect')
        .replace(/\bef\s+ficiency\b/gi, 'efficiency')
        .replace(/\bef\s+ficient\b/gi, 'efficient')
        .replace(/\bef\s+fluents?\b/gi, (m) => m.toLowerCase().endsWith('s') ? 'effluents' : 'effluent')
        .replace(/\bco-ef\s+ficient\b/gi, 'coefficient')
        .replace(/\bco-ef\s+ficients\b/gi, 'coefficients')
        .replace(/\brunof\s+f\b/gi, 'runoff')
        .replace(/\bdif\s+ferent\b/gi, 'different')
        .replace(/\bdif\s+ference\b/gi, 'difference')
        .replace(/\bstif\s+fness\b/gi, 'stiffness')
        .replace(/\bsuf\s+ficient\b/gi, 'sufficient')
        .replace(/\baf\s+fected\b/gi, 'affected')
        .replace(/\baf\s+fecting\b/gi, 'affecting')
        .replace(/\baf\s+fect\b/gi, 'affect');
}

function shouldMergeParagraphs(p1Raw, p2Raw) {
    if (!p1Raw || !p2Raw) return false;
    const p1Inner = p1Raw.replace(/^<p\b[^>]*>|<\/p>$/gi, '').trim();
    const p2Inner = p2Raw.replace(/^<p\b[^>]*>|<\/p>$/gi, '').trim();

    if (!p1Inner || !p2Inner) return false;
    if (/^@@QS_\d+@@$/.test(p1Inner) || /^@@QS_\d+@@$/.test(p2Inner)) return false;
    if (/^<img\b/i.test(p1Inner) || /^<img\b/i.test(p2Inner)) return false;

    // NEVER merge paragraphs across script/language boundaries (e.g. English vs Tamil/Telugu/Hindi)
    if (hasRegionalScript(p1Inner) !== hasRegionalScript(p2Inner)) return false;

    // Check regional intro prompts in p2
    if (/^(?:சரியான|பின்வரும்|கீழ்க்கண்ட|பொருத்துக|கூற்று|காரணம்|கீழே|மேற்கண்ட|கீழ்க்காணும்|விடை|இணை|பட்டியல்|క్రింది|సరైన|జతపరచ|ప్రకటన|కారణం|జాబితా)/i.test(p2Inner)) {
        return false;
    }

    // Is p2 definitely the start of a new section / list / assertion / statement?
    const isNewBlockStart = /^(?:Assertion|Reason|Statement[s]?|S[1-9])\s*[\(\[]?[A-Za-z0-9]?[\)\]]?\s*[:\.]|^(?:\(?\d+[\.\)]|\(?[ivxIVX]+[\.\)]|\([a-z]\))\s+|^[PQRSTL]\s*[-–—:]\s+|^(?:List|Group|Table|Column|Set)\s*[-–—]?(?:I|II|III|IV|1|2|A|B)\s*[:\.]?|^(?:Select the correct|Which of the|Choose the correct|Identify the|Validate the|Use codes for|Match the following)/i.test(p2Inner);
    if (isNewBlockStart) return false;

    // If p1 ended with question mark '?' or colon ':', it's an intro / question ending
    if (/[:\?]$/.test(p1Inner)) return false;

    // Otherwise, it was an accidental line break from PDF wrapping
    return true;
}

/**
 * Format a sequence of top-level blocks/tokens inside a single language section or HTML string.
 */
function formatBlockSequence(html) {
    if (!html || typeof html !== 'string') return html;
    const trimmed = html.trim();
    if (!trimmed) return html;

    // Check if text is bilingual glued together (e.g. English followed by Tamil/Telugu plain text)
    const gluedBilingual = splitGluedBilingual(trimmed);
    if (gluedBilingual) {
        const engFormatted = formatBlockSequence(gluedBilingual.english);
        const regFormatted = formatBlockSequence(gluedBilingual.regional);
        return `${engFormatted}<div class="q-bilingual-trans" style="margin-top: 10px; color: #374151;">${regFormatted}</div>`;
    }

    // Split on bilingual <hr> separators first and format each side cleanly
    if (/<hr\b[^>]*>/i.test(trimmed)) {
        const parts = trimmed.split(/(<hr\b[^>]*>)/i);
        return parts
            .map((part, idx) => (idx % 2 === 1 ? part : formatBlockSequence(part)))
            .join('');
    }

    // Handle bilingual <div class="text-slate-900...">...</div> and <div class="pt-2 border-t...">...</div>
    const bilingualWrapperRe = /^([\s\S]*?)(<div\b[^>]*class=["'][^"']*text-slate-900[^"']*["'][^>]*>)([\s\S]*?)(<\/div>\s*<div\b[^>]*class=["'][^"']*border-t[^"']*["'][^>]*>)([\s\S]*?)(<\/div>[\s\S]*)$/i;
    const biMatch = trimmed.match(bilingualWrapperRe);
    if (biMatch) {
        return (
            biMatch[1] +
            biMatch[2] +
            formatBlockSequence(biMatch[3]) +
            biMatch[4] +
            formatBlockSequence(biMatch[5]) +
            biMatch[6]
        );
    }

    // Tokenize top-level <p>...</p>, <div>...</div>, <ul>...</ul>, <ol>...</ol>, @@QS_n@@ or bare text
    const tokenRe = /(<p\b[^>]*>[\s\S]*?<\/p>|<div\b[^>]*>[\s\S]*?<\/div>|<ol\b[^>]*>[\s\S]*?<\/ol>|<ul\b[^>]*>[\s\S]*?<\/ul>|@@QS_\d+@@)/gi;
    const blocks = [];
    let lastIdx = 0;
    let m;
    while ((m = tokenRe.exec(trimmed)) !== null) {
        if (m.index > lastIdx) {
            const bare = trimmed.slice(lastIdx, m.index).trim();
            if (bare) blocks.push({ type: 'bare', raw: bare });
        }
        const tag = m[1];
        const type = /^<p\b/i.test(tag) ? 'p' : /^<div\b/i.test(tag) ? 'div' : 'other';
        blocks.push({ type, raw: tag });
        lastIdx = m.index + tag.length;
    }
    if (lastIdx < trimmed.length) {
        const bare = trimmed.slice(lastIdx).trim();
        if (bare) blocks.push({ type: 'bare', raw: bare });
    }

    if (blocks.length === 0) return html;

    // Pass 1: Merge adjacent List-I + List-II paragraphs into one 2-column table
    const mergedBlocks = [];
    for (let i = 0; i < blocks.length; i++) {
        const cur = blocks[i];
        const next = blocks[i + 1];

        if (cur.type === 'p' && next && next.type === 'p') {
            const p1Inner = cur.raw.replace(/^<p\b[^>]*>|<\/p>$/gi, '');
            const p2Inner = next.raw.replace(/^<p\b[^>]*>|<\/p>$/gi, '');

            // Do NOT merge if one is English and the other is regional language (bilingual question)!
            if (hasRegionalScript(p1Inner) !== hasRegionalScript(p2Inner)) {
                mergedBlocks.push(cur);
                continue;
            }

            const l1 = parseListParagraph(p1Inner);
            const l2 = parseListParagraph(p2Inner);
            if (l1 && l2 && l1.isFirst && !l2.isFirst) {
                const count = Math.max(l1.items.length, l2.items.length);
                const rows = [];
                for (let r = 0; r < count; r++) {
                    rows.push({
                        leftLabel: l1.items[r]?.label || '',
                        leftText: l1.items[r]?.text || '',
                        rightLabel: l2.items[r]?.label || '',
                        rightText: l2.items[r]?.text || ''
                    });
                }
                mergedBlocks.push({
                    type: 'formatted',
                    raw: buildMatchTableHtml('', l1.header, l2.header, rows)
                });
                i++; // Skip next
                continue;
            }
        }
        mergedBlocks.push(cur);
    }

    // Pass 1b: Merge accidental mid-sentence line-wrapped <p> tags
    const unwrapBlocks = [];
    for (let i = 0; i < mergedBlocks.length; i++) {
        const cur = mergedBlocks[i];
        if (cur.type === 'p' && unwrapBlocks.length > 0) {
            const last = unwrapBlocks[unwrapBlocks.length - 1];
            if (last.type === 'p' && shouldMergeParagraphs(last.raw, cur.raw)) {
                const p1Text = last.raw.replace(/^<p\b[^>]*>|<\/p>$/gi, '').trim();
                const p2Text = cur.raw.replace(/^<p\b[^>]*>|<\/p>$/gi, '').trim();
                last.raw = `<p>${p1Text} ${p2Text}</p>`;
                continue;
            }
        }
        unwrapBlocks.push(cur);
    }

    // Pass 2: Format individual blocks & tag pre-split Assertion/Reason paragraphs
    const outParts = unwrapBlocks.map((blk, idx) => {
        if (blk.type === 'formatted') return blk.raw;
        if (blk.type === 'other') return blk.raw;

        // If <div class="q-stmt-list"> or <div class="q-ar-group">, already formatted
        if (blk.type === 'div' && /class\s*=\s*["'][^"']*(?:q-stmt-list|q-ar-group)/i.test(blk.raw)) {
            return blk.raw;
        }

        const prevRaw = idx > 0 ? mergedBlocks[idx - 1].raw : '';
        const prevIsMatchIntro = Boolean(prevRaw && MATCH_KEYWORD_RE.test(stripInlineStrong(prevRaw.replace(/<[^>]+>/g, ' '))));

        // If simple <p> already has Assertion [A]: OR Reason [R]: on its own <p>, add clean styling class
        if (blk.type === 'p') {
            if (!/class\s*=\s*["'][^"']*q-/.test(blk.raw)) {
                const pInner = blk.raw.replace(/^<p\b[^>]*>|<\/p>$/gi, '').trim();
                const plainStart = stripInlineStrong(pInner);
                const isSingleAssertion = /^(?:Assertion|வாதக்\s*கூற்று|கூற்று|ప్రకటన|అభిప్రాయం)\s*(?:\[[A-Za-z]\]|\([A-Za-z]\))?\s*:/i.test(plainStart)
                    && !/(?:Reason|காரணம்|కారణం)\s*(?:\[[A-Za-z]\]|\([A-Za-z]\))?\s*:/i.test(plainStart);
                const isSingleReason = /^(?:Reason|காரணம்|కారణం)\s*(?:\[[A-Za-z]\]|\([A-Za-z]\))?\s*:/i.test(plainStart)
                    && !/(?:Assertion|வாதக்\s*கூற்று|கூற்று|ప్రకటన|అభిప్రాయం)\s*(?:\[[A-Za-z]\]|\([A-Za-z]\))?\s*:/i.test(plainStart);
                if (isSingleAssertion) {
                    return `<p class="q-ar-item q-ar-assertion">${pInner}</p>`;
                }
                if (isSingleReason) {
                    return `<p class="q-ar-item q-ar-reason">${pInner}</p>`;
                }
            }
            return formatSingleBlock(blk.raw, { prevIsMatchIntro });
        }

        if (blk.type === 'bare') {
            // Bare text outside tags (e.g., plain text questions or <br/><br/> split blocks)
            if (blk.raw.includes('<br/><br/>') || /<br\s*\/?>\s*<br\s*\/?>/i.test(blk.raw)) {
                return blk.raw
                    .split(/(<br\s*\/?>\s*<br\s*\/?>)/i)
                    .map((seg, segIdx) => (segIdx % 2 === 1 ? seg : formatSingleBlock(seg, { prevIsMatchIntro })))
                    .join('');
            }
            return formatSingleBlock(blk.raw, { prevIsMatchIntro });
        }

        return blk.raw;
    });

    return outParts.join('');
}

/**
 * Format question HTML (Match the Following, Assertion & Reason, Statement lists).
 * Safe to call repeatedly (idempotent) and at both render-time and DB-save-time.
 */
export function formatQuestionHtml(html) {
    if (!html || typeof html !== 'string') return html || '';
    const cleaned = fixLigatures(html)
        .replace(/<span class="ql-cursor"[^>]*>[\s\S]*?<\/span>/gi, '')
        .replace(/&nbsp;|\u00A0/g, ' ')
        .replace(/\uFEFF/g, '')
        .replace(/(<[a-zA-Z0-9]+[^>]*>)\s+/g, '$1');
    const trimmed = cleaned.trim();
    if (!trimmed) return html;

    const { text: shielded, tokens } = shieldProtectedSegments(trimmed);
    const formatted = formatBlockSequence(shielded);
    return restoreProtectedSegments(formatted, tokens);
}
