import React, { useMemo } from 'react';
import { InlineMath, BlockMath } from 'react-katex';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { formatQuestionHtml } from '@/lib/formatQuestionHtml';

/**
 * MathText Component
 * Renders text with LaTeX equations and HTML content.
 * Now supports identifying LaTeX in text nodes within HTML.
 */
function stripTrailingEmptyHTML(html) {
    if (!html) return html;
    let s = html.trim();
    let prev;
    const trailingEmptyRegex = /(?:<p[^>]*>((?:(?!<p[\s>])[\s\S])*?)<\/p>|<div[^>]*>((?:(?!<div[\s>])[\s\S])*?)<\/div>|<br\s*\/?>)\s*$/i;
    do {
        prev = s;
        const match = s.match(trailingEmptyRegex);
        if (match) {
            const inner = match[1] || match[2] || '';
            const textOnly = inner.replace(/<[^>]+>/g, '').replace(/&nbsp;|&#160;|\u00A0|\s/g, '');
            const hasImg = /<img\b/i.test(inner);
            if (textOnly.length === 0 && !hasImg) {
                s = s.slice(0, match.index).trim();
            }
        }
    } while (s !== prev);
    return s;
}

function makeTablesResponsive(html) {
    if (!html || typeof html !== 'string' || !/<table\b/i.test(html)) return html;

    // Prevent double wrapping
    let s = html.replace(/<div class="table-responsive-wrapper\s*">\s*(<table[\s\S]*?<\/table>)\s*<\/div>/gi, '$1');

    return s.replace(/<table\b([^>]*)>([\s\S]*?)<\/table>/gi, (match, attrs, content) => {
        // Strip hardcoded pixel/point width styles from table tag
        let cleanAttrs = attrs.replace(/\bstyle\s*=\s*(["'])(.*?)\1/gi, (m, q, styles) => {
            let filtered = styles.split(';')
                .filter(st => !/^\s*(?:max-)?width\s*:\s*\d+/i.test(st))
                .join(';');
            return filtered.trim() ? `style=${q}${filtered}${q}` : '';
        });

        // Strip hardcoded pixel/point width styles from td and th tags
        let cleanContent = content.replace(/<(td|th)\b([^>]*)>/gi, (m, tag, cellAttrs) => {
            let filteredAttrs = cellAttrs.replace(/\bstyle\s*=\s*(["'])(.*?)\1/gi, (sm, sq, sstyles) => {
                let f = sstyles.split(';')
                    .filter(st => !/^\s*(?:max-)?width\s*:\s*\d+/i.test(st))
                    .join(';');
                return f.trim() ? `style=${sq}${f}${sq}` : '';
            });
            return `<${tag}${filteredAttrs}>`;
        });

        // Ensure q-match-table class is attached for standard styling
        if (!/class\s*=\s*["'][^"']*q-match-table/i.test(cleanAttrs)) {
            if (/class\s*=\s*["']([^"']*)["']/i.test(cleanAttrs)) {
                cleanAttrs = cleanAttrs.replace(/class\s*=\s*["']([^"']*)["']/i, 'class="$1 q-match-table"');
            } else {
                cleanAttrs += ' class="q-match-table"';
            }
        }

        return `<div class="table-responsive-wrapper overflow-x-auto w-full max-w-full my-2"><table${cleanAttrs}>${cleanContent}</table></div>`;
    });
}

function normalizeQuestionText(str) {
    if (!str || typeof str !== 'string') return str || '';
    return str
        .replace(/<span class="ql-cursor"[^>]*>[\s\S]*?<\/span>/gi, '')
        .replace(/&nbsp;|\u00A0/g, ' ')
        .replace(/\uFEFF/g, '')
        .replace(/(<[a-zA-Z0-9]+[^>]*>)\s+/g, '$1')
        .replace(/\r?\n/g, ' ');
}

const MathText = ({ children, formatQuestion = false, highlightQuery = "" }) => {
    const rawText = normalizeQuestionText(String(children || ""));
    const formattedText = formatQuestion ? formatQuestionHtml(rawText) : rawText;
    const text = makeTablesResponsive(stripTrailingEmptyHTML(formattedText));
    const hasHTML = /<[^>]+>/.test(text);
    const hasBlock = /<(?:p|div|table|ul|ol|blockquote|hr)\b/i.test(text);

    const [content, setContent] = React.useState(hasHTML ? text : null);
    const [isClient, setIsClient] = React.useState(false);

    React.useEffect(() => {
        setIsClient(true);
        if (hasHTML) {
            setContent(processHTMLWithLatex(text, highlightQuery));
        }
    }, [text, hasHTML, highlightQuery]);

    if (!children) return null;

    if (hasHTML) {
        const cls = `${hasBlock ? 'block w-full' : 'inline'} math-text-content`;
        if (!isClient) {
            return <div dangerouslySetInnerHTML={{ __html: text }} className={cls} />;
        }
        return (
            <div
                dangerouslySetInnerHTML={{ __html: content }}
                className={cls}
                onErrorCapture={(e) => {
                    if (e?.target?.tagName === 'IMG') {
                        e.target.style.display = 'none';
                    }
                }}
            />
        );
    }

    return <PlainMathContent text={text} highlightQuery={highlightQuery} />;
};

function decodeMathEntities(str) {
    if (!str) return str;
    return str
        .replace(/&gt;/g, '>')
        .replace(/&lt;/g, '<')
        .replace(/&amp;/g, '&')
        .replace(/&nbsp;/g, ' ')
        .replace(/&times;/g, '\\times ')
        .replace(/&plusmn;/g, '\\pm ')
        .replace(/&le;/g, '\\le ')
        .replace(/&ge;/g, '\\ge ')
        .replace(/&ne;/g, '\\ne ');
}

const KATEX_MACROS = {
    "\\rupee": "₹",
    "\\degree": "^{\\circ}",
    "\\cdotpm": "\\cdot\\text{m}",
    "\\cdotp": "\\cdot"
};

function cleanLatexString(latex) {
    if (!latex) return '';
    let s = decodeMathEntities(latex.trim());
    s = s.replace(/\\rupee\b/g, '₹');
    s = s.replace(/\\cdotp([a-zA-Z]+)/g, (match, unit) => `\\cdot\\text{${unit}}`);
    s = s.replace(/\\cdotp\b/g, '\\cdot');
    return s;
}

// Preprocess LaTeX to preserve spaces in text
function preprocessLatex(latex) {
    if (!latex) return '';
    latex = latex.replace(/\\rupee\b/g, '₹');
    return latex.replace(/(?<!\\[a-zA-Z]*)\b([a-zA-Z]{2,}\s+[a-zA-Z]{2,}(?:\s+[a-zA-Z]{2,})*)\b/g, (match, words, offset, fullStr) => {
        const preceding = fullStr.slice(0, offset);
        if (/\\text\s*\{[^}]*$/.test(preceding)) {
            return match;
        }
        return `\\text{${match}}`;
    });
}

// Regex to capture:
// 1. $$...$$ (Display)
// 2. \[...\] (Display)
// 3. \(...\) (Inline)
// 4. $...$ (Inline)
// 5. \text{...} (Explicit command - typically inline)
// 6. Bare matrix environments (\begin{pmatrix}...\end{pmatrix})
// 7. Bare fraction and sqrt commands
const MATH_REGEX = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$(?:\\.|[^$\\\n])+?\$|\\text\{[\s\S]+?\}|\\begin\{(?:p|b|v|V|small)?matrix\}[\s\S]+?\\end\{(?:p|b|v|V|small)?matrix\}|\\frac\{[^{}]*\}\{[^{}]*\}|\\sqrt\{[^{}]*\})/;

function sanitizeLatexInHTML(html) {
    if (!html) return html;

    // 1. Clean HTML tags and entities accidentally embedded inside math delimiters \( ... \), \[ ... \], $ ... $
    let text = html.replace(/\\\(([\s\S]*?)\\\)/g, (match, inner) => {
        let clean = decodeMathEntities(inner);
        if (/<[^>]+>/.test(clean)) {
            clean = clean
                .replace(/<sub>(.*?)<\/sub>/gi, '_{$1}')
                .replace(/<sup>(.*?)<\/sup>/gi, '^{$1}')
                .replace(/<[^>]+>/g, '');
        }
        return `\\(${clean}\\)`;
    });

    text = text.replace(/\\\[([\s\S]*?)\\\]/g, (match, inner) => {
        let clean = decodeMathEntities(inner);
        if (/<[^>]+>/.test(clean)) {
            clean = clean
                .replace(/<sub>(.*?)<\/sub>/gi, '_{$1}')
                .replace(/<sup>(.*?)<\/sup>/gi, '^{$1}')
                .replace(/<[^>]+>/g, '');
        }
        return `\\[${clean}\\]`;
    });

    text = text.replace(/\$\$([\s\S]*?)\$\$/g, (match, inner) => {
        let clean = decodeMathEntities(inner);
        if (/<[^>]+>/.test(clean)) {
            clean = clean
                .replace(/<sub>(.*?)<\/sub>/gi, '_{$1}')
                .replace(/<sup>(.*?)<\/sup>/gi, '^{$1}')
                .replace(/<[^>]+>/g, '');
        }
        return `$$${clean}$$`;
    });

    // Strip redundant .math-tex wrapper around explicit delimiters
    text = text.replace(/<span class="math-tex">\s*(\\\([\s\S]*?\\\))\s*<\/span>/gi, '$1');
    text = text.replace(/<span class="math-tex">\s*(\\\[[\s\S]*?\\\])\s*<\/span>/gi, '$1');
    text = text.replace(/<span class="math-tex">\s*(\$\$[\s\S]*?\$\$)\s*<\/span>/gi, '$1');

    // Strip redundant <br> tags immediately before or after block math ($$ or \[) to prevent excessive vertical gaps
    text = text.replace(/<br\s*\/?>\s*(\$\$[\s\S]+?\$\$)/gi, '$1');
    text = text.replace(/(\$\$[\s\S]+?\$\$)\s*<br\s*\/?>/gi, '$1');
    text = text.replace(/<br\s*\/?>\s*(\\\[[\s\S]+?\\\])/gi, '$1');
    text = text.replace(/(\\\[[\s\S]+?\\\])\s*<br\s*\/?>/gi, '$1');

    return text;
}

function processHTMLWithLatex(html, highlightQuery = '') {
        const sanitized = sanitizeLatexInHTML(html);
    const temp = document.createElement('div');
    temp.innerHTML = sanitized;

    // Remove any empty paragraphs or divs (containing only whitespace/nbsp)
    const blocks = temp.querySelectorAll('p, div');
    blocks.forEach(el => {
        if (!el.querySelector('img, input, svg')) {
            const clean = el.textContent.replace(/[\s\u00A0]/g, '');
            if (clean.length === 0) {
                el.remove();
            }
        }
    });

    // 1. Handle explicit .math-tex elements (Legacy support)
    const mathElements = temp.querySelectorAll('.math-tex');
    mathElements.forEach((el) => {
        const rawContent = el.textContent.trim();
        if (!rawContent) return;

        // If .math-tex contains LaTeX delimiters or mixed text, unwrap it so that
        // step 2 parses each formula and intervening text accurately.
        const hasDelims = /\\\(|\\\[|\$\$|\$/.test(rawContent);
        if (hasDelims) {
            const parent = el.parentNode;
            if (parent) {
                while (el.firstChild) {
                    parent.insertBefore(el.firstChild, el);
                }
                parent.removeChild(el);
                return;
            }
        }

        renderLatexInElement(el, rawContent);
    });

    // 2. Walk text nodes to find embedded LaTeX
    const walker = document.createTreeWalker(temp, NodeFilter.SHOW_TEXT, null, false);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
        if (node.parentElement && !node.parentElement.closest('.katex, .katex-container, script, style')) {
            if (/(\\\[|\\\(|\$\$|(?<!\\)\$(?:\\.|[^$\\\n])+?\$|\\text\{|\\begin\{(?:p|b|v|V|small)?matrix\}|\\frac\{|\\sqrt\{)/.test(node.nodeValue)) {
                textNodes.push(node);
            }
        }
    }

    textNodes.forEach((textNode) => {
        const text = textNode.nodeValue;
        if (!text || !MATH_REGEX.test(text)) return;

        const fragment = document.createDocumentFragment();
        const parts = text.split(MATH_REGEX);

        parts.forEach((part) => {
            if (!part) return;

            if (MATH_REGEX.test(part)) {
                // Determine display mode and clean
                let math = part;
                let displayMode = false;

                if (part.startsWith('$$')) {
                    math = part.slice(2, -2);
                    displayMode = true;
                } else if (part.startsWith('\\[')) {
                    math = part.slice(2, -2);
                    displayMode = true;
                } else if (part.startsWith('\\(')) {
                    math = part.slice(2, -2);
                } else if (part.startsWith('$')) {
                    math = part.slice(1, -1);
                } else if (part.startsWith('\\text{') || part.startsWith('\\begin{') || part.startsWith('\\frac{') || part.startsWith('\\sqrt{')) {
                    // It's a raw command/environment, pass as is
                    math = part;
                }

                const span = document.createElement('span');
                span.className = displayMode ? 'katex-display-container' : 'katex-container';
                try {
                    katex.render(preprocessLatex(cleanLatexString(math)), span, {
                        throwOnError: false,
                        displayMode: displayMode,
                        output: 'html',
                        macros: KATEX_MACROS
                    });
                    fragment.appendChild(span);
                } catch (e) {
                    console.error('KaTeX Error:', e);
                    fragment.appendChild(document.createTextNode(part));
                }
            } else {
                fragment.appendChild(document.createTextNode(part));
            }
        });

        if (textNode.parentNode) {
            textNode.parentNode.replaceChild(fragment, textNode);
        }
    });

    // 3. Highlight Search Matches in Non-Math Text Nodes
    if (highlightQuery && typeof highlightQuery === 'string' && highlightQuery.trim().length >= 2) {
        try {
            const queryTerm = highlightQuery.trim();
            const escaped = queryTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const highlightRegex = new RegExp(`(${escaped})`, 'gi');

            const highlightWalker = document.createTreeWalker(temp, NodeFilter.SHOW_TEXT, null, false);
            const nonMathTextNodes = [];
            let tNode;
            while ((tNode = highlightWalker.nextNode())) {
                if (tNode.parentElement && !tNode.parentElement.closest('.katex, .katex-container, .katex-display-container, script, style, mark')) {
                    if (highlightRegex.test(tNode.nodeValue)) {
                        nonMathTextNodes.push(tNode);
                    }
                }
            }

            nonMathTextNodes.forEach((tNode) => {
                const val = tNode.nodeValue;
                if (!val) return;
                const pieces = val.split(highlightRegex);
                const frag = document.createDocumentFragment();
                pieces.forEach((piece) => {
                    if (piece.toLowerCase() === queryTerm.toLowerCase()) {
                        const mark = document.createElement('mark');
                        mark.className = 'search-match-highlight bg-amber-200 text-amber-950 font-bold px-0.5 rounded shadow-2xs';
                        mark.style.backgroundColor = '#fef08a';
                        mark.style.color = '#713f12';
                        mark.style.borderRadius = '3px';
                        mark.style.padding = '1px 3px';
                        mark.style.fontWeight = '700';
                        mark.textContent = piece;
                        frag.appendChild(mark);
                    } else if (piece) {
                        frag.appendChild(document.createTextNode(piece));
                    }
                });
                if (tNode.parentNode) {
                    tNode.parentNode.replaceChild(frag, tNode);
                }
            });
        } catch (e) {
            console.warn('Highlight match error in MathText:', e);
        }
    }

    return temp.innerHTML;
}

function renderLatexInElement(el, latex) {
    if (!latex) return;
    try {
        let cleanLatex = latex
            .replace(/^\\\(/, '')
            .replace(/\\\)$/, '')
            .replace(/^\\\[/, '')
            .replace(/\\\]$/, '')
            .trim();

        cleanLatex = preprocessLatex(cleanLatexString(cleanLatex));
        const container = document.createElement('span');
        container.className = 'katex-container';

        katex.render(cleanLatex, container, {
            throwOnError: false,
            displayMode: false,
            output: 'html',
            macros: KATEX_MACROS
        });

        el.parentNode.replaceChild(container, el);
    } catch (error) {
        console.warn('Legacy LaTeX render error:', error);
    }
}


const PlainMathContent = ({ text, highlightQuery = '' }) => {
    // Split by the regex
    const parts = text.split(MATH_REGEX);
    const queryTerm = highlightQuery && typeof highlightQuery === 'string' && highlightQuery.trim().length >= 2 ? highlightQuery.trim() : null;
    const escaped = queryTerm ? queryTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : null;
    const highlightRegex = escaped ? new RegExp(`(${escaped})`, 'gi') : null;

    return (
        <>
            {parts.map((part, index) => {
                if (part.startsWith('$$') && part.endsWith('$$')) {
                    return <BlockMath key={index} math={preprocessLatex(cleanLatexString(part.slice(2, -2)))} errorColor={'#cc0000'} />;
                }
                if (part.startsWith('\\[') && part.endsWith('\\]')) {
                    return <BlockMath key={index} math={preprocessLatex(cleanLatexString(part.slice(2, -2)))} errorColor={'#cc0000'} />;
                }
                if (part.startsWith('\\(') && part.endsWith('\\)')) {
                    return <InlineMath key={index} math={preprocessLatex(cleanLatexString(part.slice(2, -2)))} errorColor={'#cc0000'} />;
                }
                if (part.startsWith('$') && part.endsWith('$') && part.length > 1) {
                    return <InlineMath key={index} math={preprocessLatex(cleanLatexString(part.slice(1, -1)))} errorColor={'#cc0000'} />;
                }
                if (part.startsWith('\\text{') || part.startsWith('\\begin{') || part.startsWith('\\frac{') || part.startsWith('\\sqrt{')) {
                    return <InlineMath key={index} math={preprocessLatex(cleanLatexString(part))} errorColor={'#cc0000'} />;
                }

                if (highlightRegex && highlightRegex.test(part)) {
                    const subParts = part.split(highlightRegex);
                    return (
                        <span key={index}>
                            {subParts.map((sub, sIdx) => 
                                sub.toLowerCase() === queryTerm.toLowerCase() ? (
                                    <mark
                                        key={sIdx}
                                        className="search-match-highlight bg-amber-200 text-amber-950 font-bold px-0.5 rounded shadow-2xs"
                                        style={{ backgroundColor: '#fef08a', color: '#713f12', borderRadius: '3px', padding: '1px 3px', fontWeight: '700' }}
                                    >
                                        {sub}
                                    </mark>
                                ) : (
                                    <React.Fragment key={sIdx}>{sub}</React.Fragment>
                                )
                            )}
                        </span>
                    );
                }

                return <span key={index}>{part}</span>;
            })}
        </>
    );
};

export default MathText;
