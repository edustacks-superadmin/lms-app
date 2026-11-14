/**
 * Bidirectional HTML adapter between canonical question HTML (used for storage
 * and MathText display) and Quill 2 visual editor HTML.
 *
 * Why this exists:
 * Quill 2's built-in table blot only registers TABLE/TBODY/TR/TD (`<th>` is not
 * in clipboard's `isLine` set, causing `<th>List - I</th><th>List - II</th>`
 * to collapse into `"List - IList - II"` in column 1), and Quill strips custom
 * `.q-*` classes and wrapper `<div>`s (`q-ar-group`, `q-stmt-list`).
 *
 * We map `<thead>`/`<th>` -> `<td data-qclass="q-th ...">` inside `<tbody>`,
 * unwrap `q-ar-group`/`q-stmt-list` onto `<p data-qclass="...">`, and preserve
 * inline markers via `<span data-qinline="...">`, then restore canonical HTML
 * in `fromVisualEditorHtml` whenever the user edits in Visual mode.
 */

const Q_WRAPPER_CLASSES = ['q-ar-group', 'q-stmt-list'];
const INTERNAL_TABLE_TOKENS = new Set(['q-th', 'q-match-table']);
const INTERNAL_LIST_TOKENS = new Set(['q-stmt-ul', 'q-stmt-ol']);

function parseHtmlDocument(html, docFactory) {
    if (typeof docFactory === 'function') {
        return docFactory(html);
    }
    if (typeof DOMParser !== 'undefined') {
        const parser = new DOMParser();
        return parser.parseFromString(`<body>${html}</body>`, 'text/html');
    }
    return null;
}

function getQClassTokens(el) {
    if (!el || !el.classList) return [];
    return Array.from(el.classList).filter((c) => c.startsWith('q-'));
}

function addTokensToAttr(el, attrName, tokens) {
    if (!tokens || tokens.length === 0) return;
    const existing = (el.getAttribute(attrName) || '')
        .split(/\s+/)
        .filter(Boolean);
    const merged = Array.from(new Set([...existing, ...tokens]));
    if (merged.length > 0) {
        el.setAttribute(attrName, merged.join(' '));
    }
}

function ensureTbody(table, doc) {
    let tbody = Array.from(table.children).find((el) => el.tagName === 'TBODY');
    if (!tbody) {
        tbody = doc.createElement('tbody');
        table.appendChild(tbody);
    }
    return tbody;
}

function replaceTagPreserveChildren(el, newTag, doc) {
    const replacement = doc.createElement(newTag);
    for (const attr of Array.from(el.attributes)) {
        replacement.setAttribute(attr.name, attr.value);
    }
    while (el.firstChild) {
        replacement.appendChild(el.firstChild);
    }
    el.parentNode.replaceChild(replacement, el);
    return replacement;
}

/**
 * Prepares canonical question/CMS HTML for Quill's Visual mode without
 * losing table headers (`<thead>`/`<th>`) or `.q-*` semantic formatting.
 */
export function toVisualEditorHtml(html, docFactory) {
    if (!html || typeof html !== 'string') return html || '';
    if (!/<(?:thead|th)\b/i.test(html) && !/\bq-[a-z0-9-]+/i.test(html)) {
        return html;
    }

    const doc = parseHtmlDocument(html, docFactory);
    if (!doc || !doc.body) return html;

    // 1. Unwrap div.q-ar-group / div.q-stmt-list onto child blocks so Quill
    // doesn't flatten/strip nested blocks inside its custom div Block blot.
    for (const wrapperClass of Q_WRAPPER_CLASSES) {
        const itemClass = wrapperClass === 'q-ar-group' ? 'q-ar-item' : 'q-stmt-item';
        const wrappers = Array.from(doc.body.querySelectorAll(`div.${wrapperClass}`));
        for (const wrapper of wrappers) {
            const parent = wrapper.parentNode;
            if (!parent) continue;
            while (wrapper.firstChild) {
                const child = wrapper.firstChild;
                if (child.nodeType === 1) {
                    if (child.tagName === 'P' && !child.classList.contains(itemClass)) {
                        child.classList.add(itemClass);
                    }
                }
                parent.insertBefore(child, wrapper);
            }
            parent.removeChild(wrapper);
        }
    }

    // 2. Convert UL/OL .q-stmt-list into `<p data-qclass="q-stmt-item">` blocks
    // (Quill's getSemanticHTML() strips custom attributes from <li> when normalizing lists.)
    const stmtLists = Array.from(doc.body.querySelectorAll('ul.q-stmt-list, ol.q-stmt-list'));
    for (const listEl of stmtLists) {
        const parent = listEl.parentNode;
        if (!parent) continue;
        for (const li of Array.from(listEl.children)) {
            if (li.tagName !== 'LI') continue;
            const p = doc.createElement('p');
            const qTokens = Array.from(new Set(['q-stmt-item', ...getQClassTokens(li)]));
            p.setAttribute('data-qclass', qTokens.join(' '));
            while (li.firstChild) {
                p.appendChild(li.firstChild);
            }
            parent.insertBefore(p, listEl);
        }
        parent.removeChild(listEl);
    }

    // 3. Convert tables: hoist <thead> rows into <tbody>, convert <th> -> <td>
    // and attach `q-th` / `q-match-table` to `data-qclass`.
    const tables = Array.from(doc.body.querySelectorAll('table'));
    for (const table of tables) {
        const isMatchTable = table.classList.contains('q-match-table');
        const tbody = ensureTbody(table, doc);

        // Move direct <tr> children (if any outside thead/tbody) into tbody in order
        const directRows = Array.from(table.children).filter((el) => el.tagName === 'TR');
        for (const tr of directRows) {
            tbody.appendChild(tr);
        }

        const thead = Array.from(table.children).find((el) => el.tagName === 'THEAD');
        if (thead) {
            const headRows = Array.from(thead.querySelectorAll(':scope > tr, tr'));
            const firstBodyChild = tbody.firstChild;
            for (const tr of headRows) {
                const cells = Array.from(tr.children).filter(
                    (c) => c.tagName === 'TH' || c.tagName === 'TD'
                );
                for (const cell of cells) {
                    const tokens = ['q-th', ...getQClassTokens(cell)];
                    if (isMatchTable) tokens.push('q-match-table');
                    const td = cell.tagName === 'TH'
                        ? replaceTagPreserveChildren(cell, 'td', doc)
                        : cell;
                    addTokensToAttr(td, 'data-qclass', tokens);
                }
                tbody.insertBefore(tr, firstBodyChild);
            }
            thead.remove();
        }

        // Handle any remaining <th> inside tbody or direct rows, plus mark q-match-table cells
        const bodyRows = Array.from(tbody.children).filter((el) => el.tagName === 'TR');
        for (const tr of bodyRows) {
            const cells = Array.from(tr.children).filter(
                (c) => c.tagName === 'TH' || c.tagName === 'TD'
            );
            for (const cell of cells) {
                const wasTh = cell.tagName === 'TH';
                const tokens = [...getQClassTokens(cell)];
                if (wasTh) tokens.push('q-th');
                if (isMatchTable) tokens.push('q-match-table');
                const td = wasTh
                    ? replaceTagPreserveChildren(cell, 'td', doc)
                    : cell;
                addTokensToAttr(td, 'data-qclass', tokens);
            }
        }
    }

    // 4. Preserve inline .q-* markers (`strong.q-stmt-marker`, `span.q-match-key`, etc.)
    const inlineCandidates = Array.from(doc.body.querySelectorAll('strong[class], b[class], span[class], em[class]'));
    for (const el of inlineCandidates) {
        const qTokens = getQClassTokens(el);
        if (qTokens.length === 0) continue;
        if (el.tagName === 'SPAN') {
            addTokensToAttr(el, 'data-qinline', qTokens);
        } else {
            const span = doc.createElement('span');
            span.setAttribute('data-qinline', qTokens.join(' '));
            qTokens.forEach((t) => el.classList.remove(t));
            if (el.classList.length === 0) el.removeAttribute('class');
            el.parentNode.insertBefore(span, el);
            span.appendChild(el);
        }
    }

    // 5. Copy block-level `q-*` classes into `data-qclass` so Quill's block Attributor keeps them.
    const blockCandidates = Array.from(doc.body.querySelectorAll('p[class], li[class], div[class], h1[class], h2[class], h3[class], h4[class], blockquote[class]'));
    for (const el of blockCandidates) {
        const qTokens = getQClassTokens(el);
        if (qTokens.length > 0) {
            addTokensToAttr(el, 'data-qclass', qTokens);
        }
    }

    return cleanEditorHtmlArtifacts(doc.body.innerHTML);
}

function wrapConsecutiveRuns(parent, targetClass, wrapperClass, doc) {
    let i = 0;
    while (i < parent.children.length) {
        const child = parent.children[i];
        if (child.tagName === 'P' && child.classList.contains(targetClass)) {
            const run = [child];
            let j = i + 1;
            while (
                j < parent.children.length &&
                parent.children[j].tagName === 'P' &&
                parent.children[j].classList.contains(targetClass)
            ) {
                run.push(parent.children[j]);
                j += 1;
            }
            const wrapper = doc.createElement('div');
            wrapper.className = wrapperClass;
            parent.insertBefore(wrapper, run[0]);
            for (const node of run) {
                wrapper.appendChild(node);
            }
            i = Array.prototype.indexOf.call(parent.children, wrapper) + 1;
        } else {
            i += 1;
        }
    }
}

/**
 * Restores canonical question/CMS HTML (`<table class="q-match-table"><thead><tr><th>...`,
 * `<div class="q-ar-group">`, `<div class="q-stmt-list">`, `.q-*` classes) from Quill HTML.
 */
function cleanEditorHtmlArtifacts(str) {
    if (!str || typeof str !== 'string') return str || '';
    return str
        .replace(/<span class="ql-cursor"[^>]*>[\s\S]*?<\/span>/gi, '')
        .replace(/\uFEFF/g, '')
        .replace(/&nbsp;|\u00A0/g, ' ')
        .replace(/(<[a-zA-Z0-9]+[^>]*>)\s+/g, '$1')
        .replace(/\r?\n/g, ' ');
}

export function fromVisualEditorHtml(html, docFactory) {
    if (!html || typeof html !== 'string') return html || '';
    const sanitizedHtml = cleanEditorHtmlArtifacts(html);
    if (!/data-qclass=|data-qinline=|<table\b|<td\b|<tr\b/i.test(sanitizedHtml)) {
        return sanitizedHtml;
    }

    const doc = parseHtmlDocument(html, docFactory);
    if (!doc || !doc.body) return html;

    // 1. Restore inline data-qinline back to semantic classes
    const inlineMarked = Array.from(doc.body.querySelectorAll('[data-qinline]'));
    for (const el of inlineMarked) {
        const tokens = (el.getAttribute('data-qinline') || '').split(/\s+/).filter(Boolean);
        el.removeAttribute('data-qinline');
        if (tokens.length === 0) continue;

        // Collapse `<span data-qinline="..."><strong ...>text</strong></span>` back to `<strong class="...">`
        if (
            el.tagName === 'SPAN' &&
            el.attributes.length === 0 &&
            el.childNodes.length === 1 &&
            el.firstElementChild &&
            (el.firstElementChild.tagName === 'STRONG' || el.firstElementChild.tagName === 'B')
        ) {
            const strongEl = el.firstElementChild;
            tokens.forEach((t) => strongEl.classList.add(t));
            el.parentNode.replaceChild(strongEl, el);
        } else {
            tokens.forEach((t) => el.classList.add(t));
        }
    }

    // 2. Restore tables (`q-th` rows -> <thead><tr><th>...</th></tr></thead>, `q-match-table` -> <table class="q-match-table">)
    const tables = Array.from(doc.body.querySelectorAll('table'));
    for (const table of tables) {
        table.removeAttribute('data-row');
        const inlineStyle = (table.getAttribute('style') || '').trim();
        if (/^border:\s*1px solid (?:#000|rgb\(0,\s*0,\s*0\));?$/i.test(inlineStyle)) {
            table.removeAttribute('style');
        }
        const allRows = Array.from(table.querySelectorAll('tr'));
        let hasMatchTableToken = false;
        const headerRows = [];
        const bodyRows = [];

        allRows.forEach((tr, rowIdx) => {
            tr.removeAttribute('data-row');
            const cells = Array.from(tr.children).filter(
                (c) => c.tagName === 'TD' || c.tagName === 'TH'
            );
            let rowIsHeader = tr.parentElement?.tagName === 'THEAD';

            for (const cell of cells) {
                cell.removeAttribute('data-row');
                const tokens = (cell.getAttribute('data-qclass') || '').split(/\s+/).filter(Boolean);
                if (tokens.includes('q-match-table')) {
                    hasMatchTableToken = true;
                }
                if (tokens.includes('q-th')) {
                    rowIsHeader = true;
                }
                const remainingTokens = tokens.filter((t) => !INTERNAL_TABLE_TOKENS.has(t));
                cell.removeAttribute('data-qclass');
                remainingTokens.forEach((t) => cell.classList.add(t));
            }

            if (rowIsHeader && rowIdx === headerRows.length) {
                // Convert cells in header rows from TD -> TH
                const currentCells = Array.from(tr.children).filter(
                    (c) => c.tagName === 'TD' || c.tagName === 'TH'
                );
                for (const cell of currentCells) {
                    if (cell.tagName === 'TD') {
                        replaceTagPreserveChildren(cell, 'th', doc);
                    }
                }
                headerRows.push(tr);
            } else {
                bodyRows.push(tr);
            }
        });

        if (hasMatchTableToken) {
            table.classList.add('q-match-table');
        }

        // Rebuild clean table structure (colgroup preserved if present, then thead + tbody)
        const colgroup = Array.from(table.children).find((el) => el.tagName === 'COLGROUP');
        while (table.firstChild) {
            table.removeChild(table.firstChild);
        }
        if (colgroup) table.appendChild(colgroup);

        if (headerRows.length > 0) {
            const thead = doc.createElement('thead');
            headerRows.forEach((r) => thead.appendChild(r));
            table.appendChild(thead);
        }
        if (bodyRows.length > 0) {
            const tbody = doc.createElement('tbody');
            bodyRows.forEach((r) => tbody.appendChild(r));
            table.appendChild(tbody);
        }
    }

    // 3. Restore UL/OL q-stmt-list markers on <li>
    const lists = Array.from(doc.body.querySelectorAll('ol, ul'));
    for (const listEl of lists) {
        const items = Array.from(listEl.children).filter((el) => el.tagName === 'LI');
        if (items.length === 0) continue;

        let isStmtUl = false;
        let isStmtOl = false;
        let allBullet = true;

        for (const li of items) {
            const tokens = (li.getAttribute('data-qclass') || '').split(/\s+/).filter(Boolean);
            if (tokens.includes('q-stmt-ul')) isStmtUl = true;
            if (tokens.includes('q-stmt-ol')) isStmtOl = true;
            if (li.getAttribute('data-list') && li.getAttribute('data-list') !== 'bullet') {
                allBullet = false;
            }
            if (!li.getAttribute('data-list') && listEl.tagName !== 'UL') {
                allBullet = false;
            }
        }

        if (isStmtUl || isStmtOl) {
            items.forEach((li) => {
                const tokens = (li.getAttribute('data-qclass') || '').split(/\s+/).filter(Boolean);
                const cleanTokens = tokens.filter(
                    (t) => !INTERNAL_LIST_TOKENS.has(t) && t !== 'q-stmt-item'
                );
                if (cleanTokens.length > 0) {
                    li.setAttribute('data-qclass', cleanTokens.join(' '));
                } else {
                    li.removeAttribute('data-qclass');
                }
                li.removeAttribute('data-list');
            });

            if (isStmtUl && listEl.tagName === 'OL' && allBullet) {
                const ul = replaceTagPreserveChildren(listEl, 'ul', doc);
                ul.classList.add('q-stmt-list');
            } else {
                listEl.classList.add('q-stmt-list');
            }
        }
    }

    // 4. Restore remaining data-qclass attributes onto `class`
    const markedBlocks = Array.from(doc.body.querySelectorAll('[data-qclass]'));
    for (const el of markedBlocks) {
        const tokens = (el.getAttribute('data-qclass') || '')
            .split(/\s+/)
            .filter((t) => t && !INTERNAL_TABLE_TOKENS.has(t) && !INTERNAL_LIST_TOKENS.has(t));
        el.removeAttribute('data-qclass');
        tokens.forEach((t) => el.classList.add(t));
    }

    // 5. Re-wrap contiguous runs of p.q-ar-item / p.q-stmt-item
    wrapConsecutiveRuns(doc.body, 'q-ar-item', 'q-ar-group', doc);
    wrapConsecutiveRuns(doc.body, 'q-stmt-item', 'q-stmt-list', doc);

    return doc.body.innerHTML;
}
