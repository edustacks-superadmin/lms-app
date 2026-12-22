import React from 'react';
import { View, Text } from 'react-native';
import MathWebView from './MathWebView';

const SUPERSCRIPT_MAP = {
    '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
    '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
    '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
    'n': 'ⁿ', 'i': 'ⁱ',
};

const SUBSCRIPT_MAP = {
    '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
    '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
    '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
    'a': 'ₐ', 'e': 'ₑ', 'h': 'ₕ', 'i': 'ᵢ', 'j': 'ⱼ',
    'k': 'ₖ', 'l': 'ₗ', 'm': 'ₘ', 'n': 'ₙ', 'o': 'ₒ',
    'p': 'ₚ', 'r': 'ᵣ', 's': 'ₛ', 't': 'ₜ', 'u': 'ᵤ',
    'v': 'ᵥ', 'x': 'ₓ',
};

const toScript = (str, map) =>
    str
        .split('')
        .map((ch) => map[ch] || ch)
        .join('');

/**
 * Converts inline LaTeX expressions ($...$ or \(...\)) into clean readable text.
 */
export const formatInlineLatex = (expr) => {
    let s = String(expr).trim();

    // Unwrap \text{...}, \mathbf{...}, \mathrm{...}, \textbf{...}
    for (let i = 0; i < 3; i++) {
        s = s.replace(/\\(?:text|mathbf|mathrm|textbf|mathit|operatorname)\{([^{}]*)\}/g, '$1');
    }

    // \frac{a}{b} -> a/b (or (a)/(b) if compound)
    for (let i = 0; i < 3; i++) {
        s = s.replace(/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, num, den) => {
            const n = num.trim();
            const d = den.trim();
            const nWrap = /[+\-\s]/.test(n) ? `(${n})` : n;
            const dWrap = /[+\-\s]/.test(d) ? `(${d})` : d;
            return `${nWrap}/${dWrap}`;
        });
    }

    // \sqrt{x} -> √(x)
    s = s.replace(/\\sqrt\{([^{}]*)\}/g, '√($1)');

    // Common symbols & Greek letters
    const replacements = [
        [/\\%/g, '%'],
        [/\\cdot/g, '·'],
        [/\\times/g, '×'],
        [/\\div/g, '÷'],
        [/\\pm/g, '±'],
        [/\\mp/g, '∓'],
        [/\\leq?/g, '≤'],
        [/\\geq?/g, '≥'],
        [/\\neq?/g, '≠'],
        [/\\approx/g, '≈'],
        [/\\infty/g, '∞'],
        [/\\degree/g, '°'],
        [/\\circ/g, '°'],
        [/\\Delta/g, 'Δ'],
        [/\\Sigma/g, 'Σ'],
        [/\\Omega/g, 'Ω'],
        [/\\alpha/g, 'α'],
        [/\\beta/g, 'β'],
        [/\\gamma/g, 'γ'],
        [/\\delta/g, 'δ'],
        [/\\epsilon/g, 'ε'],
        [/\\theta/g, 'θ'],
        [/\\lambda/g, 'λ'],
        [/\\mu/g, 'μ'],
        [/\\nu/g, 'ν'],
        [/\\pi/g, 'π'],
        [/\\rho/g, 'ρ'],
        [/\\sigma/g, 'σ'],
        [/\\tau/g, 'τ'],
        [/\\phi/g, 'φ'],
        [/\\omega/g, 'ω'],
        [/\\rightarrow|\\to/g, '→'],
        [/\\leftarrow/g, '←'],
        [/\\left|\\right/g, ''],
        [/\\,|\\;|\\:|\\!/g, ' '],
    ];
    for (const [pattern, rep] of replacements) {
        s = s.replace(pattern, rep);
    }

    // Superscripts ^{...} or ^x
    s = s.replace(/\^\{([^{}]+)\}/g, (_, g) => toScript(g, SUPERSCRIPT_MAP));
    s = s.replace(/\^([0-9a-zA-Z+\-])/g, (_, g) => SUPERSCRIPT_MAP[g] || `^${g}`);

    // Subscripts _{...} or _x
    s = s.replace(/_\{([^{}]+)\}/g, (_, g) => toScript(g, SUBSCRIPT_MAP));
    s = s.replace(/_([0-9a-zA-Z+\-])/g, (_, g) => SUBSCRIPT_MAP[g] || `_${g}`);

    // Clean leftover braces around single tokens
    s = s.replace(/\{([^{}]*)\}/g, '$1');
    return s.replace(/\s{2,}/g, ' ').trim();
};

/**
 * Parses inline markdown (**bold**, *italic*, `code`, $math$, \(math\)) into styled Text spans.
 */
const renderInline = (text, baseStyle, codeStyle) => {
    const tokens = [];
    const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\$(?!\d+(?:\.\d+)?(?:\s|$))[^$\n]+\$|\\\([^)]+\\\))/g;
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(text)) !== null) {
        if (match.index > lastIndex) {
            tokens.push({ type: 'text', value: text.slice(lastIndex, match.index) });
        }
        const raw = match[0];
        if (raw.startsWith('**') && raw.endsWith('**')) {
            tokens.push({ type: 'bold', value: raw.slice(2, -2) });
        } else if (raw.startsWith('*') && raw.endsWith('*')) {
            tokens.push({ type: 'italic', value: raw.slice(1, -1) });
        } else if (raw.startsWith('`') && raw.endsWith('`')) {
            tokens.push({ type: 'code', value: raw.slice(1, -1) });
        } else if (raw.startsWith('$') && raw.endsWith('$')) {
            tokens.push({ type: 'math', value: formatInlineLatex(raw.slice(1, -1)) });
        } else if (raw.startsWith('\\(') && raw.endsWith('\\)')) {
            tokens.push({ type: 'math', value: formatInlineLatex(raw.slice(2, -2)) });
        }
        lastIndex = regex.lastIndex;
    }

    if (lastIndex < text.length) {
        tokens.push({ type: 'text', value: text.slice(lastIndex) });
    }

    if (tokens.length === 0) {
        return text;
    }

    return tokens.map((token, idx) => {
        if (token.type === 'bold') {
            return (
                <Text key={idx} style={[baseStyle, { fontWeight: '700' }]}>
                    {renderInline(token.value, { ...baseStyle, fontWeight: '700' }, codeStyle)}
                </Text>
            );
        }
        if (token.type === 'italic') {
            return (
                <Text key={idx} style={[baseStyle, { fontStyle: 'italic' }]}>
                    {renderInline(token.value, { ...baseStyle, fontStyle: 'italic' }, codeStyle)}
                </Text>
            );
        }
        if (token.type === 'code') {
            return (
                <Text key={idx} style={[baseStyle, codeStyle]}>
                    {token.value}
                </Text>
            );
        }
        if (token.type === 'math') {
            return (
                <Text key={idx} style={[baseStyle, { fontWeight: '600' }]}>
                    {token.value}
                </Text>
            );
        }
        return <Text key={idx}>{token.value}</Text>;
    });
};

const isTableRow = (line) => {
    const t = line.trim();
    return t.startsWith('|') && t.endsWith('|') && t.length > 2;
};

const isTableSeparator = (line) => {
    const t = line.trim();
    return /^\|[\s:-]+(\|[\s:-]+)*\|$/.test(t);
};

const splitTableCells = (line) =>
    line
        .trim()
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());

const renderTable = (tableLines, keyPrefix, baseStyle, codeStyle, isDark = false) => {
    const rows = [];
    for (const line of tableLines) {
        if (isTableSeparator(line)) continue;
        rows.push(splitTableCells(line));
    }
    if (rows.length === 0) return null;

    const colCount = Math.max(...rows.map((r) => r.length));

    return (
        <View
            key={keyPrefix}
            style={{
                borderWidth: 1,
                borderColor: '#cbd5e1',
                borderRadius: 8,
                overflow: 'hidden',
                marginVertical: 6,
                backgroundColor: isDark ? '#0f172a' : '#ffffff',
                borderWidth: 1,
                borderColor: isDark ? '#475569' : '#e2e8f0',
            }}
        >
            {rows.map((row, rowIdx) => {
                const isHeader = rowIdx === 0;
                return (
                    <View
                        key={`${keyPrefix}-r-${rowIdx}`}
                        style={{
                            flexDirection: 'row',
                            backgroundColor: isDark
                                ? (isHeader ? '#0f172a' : rowIdx % 2 === 1 ? '#1e293b' : '#172033')
                                : (isHeader ? '#f1f5f9' : rowIdx % 2 === 1 ? '#ffffff' : '#f8fafc'),
                            borderTopWidth: rowIdx === 0 ? 0 : 1,
                            borderTopColor: isDark ? '#475569' : '#e2e8f0',
                        }}
                    >
                        {Array.from({ length: colCount }).map((_, colIdx) => (
                            <View
                                key={`${keyPrefix}-c-${rowIdx}-${colIdx}`}
                                style={{
                                    flex: 1,
                                    paddingHorizontal: 8,
                                    paddingVertical: 6,
                                    borderLeftWidth: colIdx === 0 ? 0 : 1,
                                    borderLeftColor: isDark ? '#475569' : '#e2e8f0',
                                }}
                            >
                                <Text
                                    style={[
                                        baseStyle,
                                        {
                                            fontSize: 13,
                                            lineHeight: 18,
                                            fontWeight: isHeader ? '700' : '400',
                                        },
                                    ]}
                                >
                                    {renderInline(
                                        row[colIdx] || '',
                                        { ...baseStyle, fontSize: 13, lineHeight: 18, fontWeight: isHeader ? '700' : '400' },
                                        codeStyle
                                    )}
                                </Text>
                            </View>
                        ))}
                    </View>
                );
            })}
        </View>
    );
};

/**
 * Lightweight Markdown + KaTeX renderer for AI Chat messages.
 * Supports headings (H1-H6), tables, bullet/numbered lists, bold, italic, code,
 * inline LaTeX ($...$), and display LaTeX ($$...$$) via MathWebView.
 */
export default function FormattedChatText({ text, isUser = false, isError = false, isDark = false }) {
    if (!text) return null;

    const textColor = isUser ? '#ffffff' : isError ? (isDark ? '#fca5a5' : '#b91c1c') : (isDark ? '#f1f5f9' : '#1e293b');
    const baseStyle = {
        fontSize: 14,
        lineHeight: 20,
        color: textColor,
    };
    const codeStyle = {
        fontFamily: 'monospace',
        fontSize: 13,
        backgroundColor: isUser ? 'rgba(255,255,255,0.2)' : (isDark ? '#0f172a' : '#e2e8f0'),
        color: isUser ? '#ffffff' : (isDark ? '#f8fafc' : '#0f172a'),
    };

    // Split out fenced code blocks and display math blocks ($$...$$ or \[...\])
    const segments = String(text).split(/(```[\s\S]*?```|\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\])/g);

    return (
        <View>
            {segments.map((segment, segIdx) => {
                if (!segment) return null;

                if (segment.startsWith('```') && segment.endsWith('```')) {
                    const codeBody = segment.replace(/^```[^\n]*\n?/, '').replace(/\n?```$/, '');
                    return (
                        <View
                            key={segIdx}
                            style={{
                                backgroundColor: isUser ? 'rgba(0,0,0,0.2)' : '#0f172a',
                                borderRadius: 8,
                                padding: 10,
                                marginVertical: 4,
                            }}
                        >
                            <Text style={{ fontFamily: 'monospace', fontSize: 12, lineHeight: 18, color: '#f8fafc' }}>
                                {codeBody}
                            </Text>
                        </View>
                    );
                }

                if (
                    (segment.startsWith('$$') && segment.endsWith('$$')) ||
                    (segment.startsWith('\\[') && segment.endsWith('\\]'))
                ) {
                    const formula = segment.slice(2, -2).trim();
                    return (
                        <View
                            key={segIdx}
                            style={{
                                marginVertical: 6,
                                paddingVertical: 4,
                                paddingHorizontal: 6,
                                borderRadius: 8,
                                backgroundColor: isUser ? 'rgba(255,255,255,0.1)' : (isDark ? '#0f172a' : '#f8fafc'),
                            }}
                        >
                            <MathWebView
                                content={`$$${formula}$$`}
                                fontSize={14}
                                color={textColor}
                                align="center"
                                style={{ backgroundColor: 'transparent', minHeight: 28 }}
                            />
                        </View>
                    );
                }

                const lines = segment.split('\n');
                const elements = [];
                let i = 0;

                while (i < lines.length) {
                    const line = lines[i];
                    const key = `${segIdx}-${i}`;
                    const trimmed = line.trim();

                    if (!trimmed) {
                        elements.push(<View key={key} style={{ height: 6 }} />);
                        i += 1;
                        continue;
                    }

                    // Markdown table block
                    if (isTableRow(line)) {
                        const tableLines = [];
                        while (i < lines.length && isTableRow(lines[i])) {
                            tableLines.push(lines[i]);
                            i += 1;
                        }
                        elements.push(renderTable(tableLines, key, baseStyle, codeStyle, isDark));
                        continue;
                    }

                    // Headings (# through ######)
                    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
                    if (headingMatch) {
                        const level = headingMatch[1].length;
                        const fontSize = level === 1 ? 17 : level === 2 ? 16 : level === 3 ? 15 : 14.5;
                        const hStyle = { ...baseStyle, fontSize, fontWeight: '700' };
                        elements.push(
                            <Text
                                key={key}
                                style={[
                                    hStyle,
                                    { marginTop: i === 0 ? 0 : 6, marginBottom: 2 },
                                ]}
                            >
                                {renderInline(headingMatch[2], hStyle, codeStyle)}
                            </Text>
                        );
                        i += 1;
                        continue;
                    }

                    // Bullet list (* or -)
                    const bulletMatch = line.match(/^\s*[-*]\s+(.+)$/);
                    if (bulletMatch) {
                        elements.push(
                            <View key={key} style={{ flexDirection: 'row', alignItems: 'flex-start', marginVertical: 2, paddingLeft: 4 }}>
                                <Text style={[baseStyle, { marginRight: 8, fontWeight: '700' }]}>•</Text>
                                <Text style={[baseStyle, { flex: 1 }]}>
                                    {renderInline(bulletMatch[1], baseStyle, codeStyle)}
                                </Text>
                            </View>
                        );
                        i += 1;
                        continue;
                    }

                    // Numbered list (1. 2. etc.)
                    const numMatch = line.match(/^\s*(\d+\.)\s+(.+)$/);
                    if (numMatch) {
                        elements.push(
                            <View key={key} style={{ flexDirection: 'row', alignItems: 'flex-start', marginVertical: 2, paddingLeft: 4 }}>
                                <Text style={[baseStyle, { marginRight: 6, fontWeight: '600' }]}>{numMatch[1]}</Text>
                                <Text style={[baseStyle, { flex: 1 }]}>
                                    {renderInline(numMatch[2], baseStyle, codeStyle)}
                                </Text>
                            </View>
                        );
                        i += 1;
                        continue;
                    }

                    // Regular paragraph line
                    elements.push(
                        <Text key={key} style={[baseStyle, { marginVertical: 1 }]}>
                            {renderInline(line, baseStyle, codeStyle)}
                        </Text>
                    );
                    i += 1;
                }

                return elements;
            })}
        </View>
    );
}
