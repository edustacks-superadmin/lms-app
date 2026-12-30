const LATEX_SYMBOLS = [
    [/\\varepsilon|\\epsilon/g, 'ε'],
    [/\\mu/g, 'µ'],
    [/\\sigma/g, 'σ'],
    [/\\pi/g, 'π'],
    [/\\theta/g, 'θ'],
    [/\\alpha/g, 'α'],
    [/\\beta/g, 'β'],
    [/\\gamma/g, 'γ'],
    [/\\lambda/g, 'λ'],
    [/\\omega/g, 'ω'],
    [/\\Omega/g, 'Ω'],
    [/\\Delta/g, 'Δ'],
    [/\\nabla/g, '∇'],
    [/\\cdot/g, '·'],
    [/\\times/g, '×'],
    [/\\circ/g, '°'],
    [/\\pm/g, '±'],
    [/\\leq/g, '≤'],
    [/\\geq/g, '≥'],
    [/\\neq/g, '≠'],
    [/\\approx/g, '≈'],
    [/\\infty/g, '∞'],
    [/\\degree/g, '°'],
    [/\\;|\\,|\\:/g, ' '],
];

export function latexToUnicode(input = '') {
    let s = String(input)
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>');

    // Unwrap LaTeX math delimiters
    s = s.replace(/\\\(|\\\)|\\\[|\\\]/g, '');
    s = s.replace(/\$([^$]+)\$/g, '$1');

    // Unwrap \text{...}, \mathrm{...}, \mathbf{...}
    s = s.replace(/\\(?:text|mathrm|mathbf|boldsymbol)\{([^}]*)\}/g, '$1');

    // Simple fractions \frac{a}{b} -> a/b (allow spaces between \frac, {a}, {b})
    s = s.replace(/\\frac\s*\{([^}]*)\}\s*\{([^}]*)\}/g, '$1/$2');

    // Remove stray backslash-space sequences like "\ "
    s = s.replace(/\\\s+/g, ' ');

    // Square roots \sqrt{x} -> √(x)
    s = s.replace(/\\sqrt\{([^}]*)\}/g, '√($1)');

    // Superscripts
    s = s.replace(/\^\{\\circ\}|\^\\circ/g, '°');
    s = s.replace(/\^\{2\}|\^2\b/g, '²');
    s = s.replace(/\^\{3\}|\^3\b/g, '³');

    for (const [rx, rep] of LATEX_SYMBOLS) {
        s = s.replace(rx, rep);
    }

    // Remove remaining stray braces from simple subscripts/superscripts like a_x -> a_x
    s = s.replace(/\{([^{}]{1,12})\}/g, '$1');

    return s.replace(/[ \t]+/g, ' ').trim();
}

export function escapeTelegramHtml(str = '') {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

export function markdownToTelegramHtml(input = '') {
    const clean = latexToUnicode(input);
    const escaped = escapeTelegramHtml(clean);

    return escaped
        .replace(/^#{1,6}\s+(.+)$/gm, '<b>$1</b>')
        .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
        .replace(/\*([^*\n]+)\*/g, '<i>$1</i>')
        .replace(/^---$/gm, '──────────')
        .trim();
}
