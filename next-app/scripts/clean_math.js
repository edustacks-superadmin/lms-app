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

function cleanMathHTML(html) {
    if (!html) return html;

    // 1. Clean any <sub> or <sup> or other HTML tags or HTML entities inside math delimiters
    let text = html.replace(/\\\(([\s\S]*?)\\\)/g, (match, inner) => {
        let clean = decodeMathEntities(inner)
            .replace(/<sub>(.*?)<\/sub>/gi, '_{$1}')
            .replace(/<sup>(.*?)<\/sup>/gi, '^{$1}')
            .replace(/<[^>]+>/g, ''); // strip any other html tags inside math
        return `\\(${clean}\\)`;
    });

    text = text.replace(/\\\[([\s\S]*?)\\\]/g, (match, inner) => {
        let clean = decodeMathEntities(inner)
            .replace(/<sub>(.*?)<\/sub>/gi, '_{$1}')
            .replace(/<sup>(.*?)<\/sup>/gi, '^{$1}')
            .replace(/<[^>]+>/g, '');
        return `\\[${clean}\\]`;
    });

    text = text.replace(/\$\$([\s\S]*?)\$\$/g, (match, inner) => {
        let clean = decodeMathEntities(inner)
            .replace(/<sub>(.*?)<\/sub>/gi, '_{$1}')
            .replace(/<sup>(.*?)<\/sup>/gi, '^{$1}')
            .replace(/<[^>]+>/g, '');
        return `$$${clean}$$`;
    });

    // Strip redundant <span class="math-tex"> wrappers around explicit delimiters to avoid DOM splitting
    text = text.replace(/<span class="math-tex">\s*(\\\([\s\S]*?\\\))\s*<\/span>/gi, '$1');
    text = text.replace(/<span class="math-tex">\s*(\\\[[\s\S]*?\\\])\s*<\/span>/gi, '$1');
    text = text.replace(/<span class="math-tex">\s*(\$\$[\s\S]*?\$\$)\s*<\/span>/gi, '$1');

    // Extract and protect all LaTeX math blocks: \(...\), $...$, \[...\], $$...$$
    // Use token with NO underscores and characters outside [a-zA-Z] so subsequent regexes never touch it
    const mathBlocks = [];
    text = text.replace(/(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$[^$]+?\$)/g, (match) => {
        const placeholder = `§§MATHBLOCK${mathBlocks.length}§§`;
        mathBlocks.push(match);
        return placeholder;
    });

    // For plain text OUTSIDE of math blocks:
    // 1. Replace raw LaTeX Greek symbols with clean Unicode
    const greekMap = {
        '\\\\lambda': 'λ',
        '\\\\sigma': 'σ',
        '\\\\tau': 'τ',
        '\\\\mu': 'μ',
        '\\\\theta': 'θ',
        '\\\\gamma': 'γ',
        '\\\\epsilon': 'ε',
        '\\\\alpha': 'α',
        '\\\\beta': 'β',
        '\\\\pi': 'π',
        '\\\\Delta': 'Δ',
        '\\\\rho': 'ρ',
        '\\\\phi': 'φ',
        '\\\\omega': 'ω'
    };

    for (const [raw, unicode] of Object.entries(greekMap)) {
        text = text.replace(new RegExp(raw + '(?![a-zA-Z])', 'g'), unicode);
    }

    // 2. Fix raw variable underscores outside math (e.g. r_min -> r<sub>min</sub>, f_ck -> f<sub>ck</sub>)
    text = text.replace(/([a-zA-Z\u0370-\u03FF]+)_([a-zA-Z0-9]+)/g, '$1<sub>$2</sub>');

    // 3. Fix raw superscripts outside math (e.g. m^2 -> m<sup>2</sup>, mm^3 -> mm<sup>3</sup>)
    text = text.replace(/\b([a-zA-Z0-9]+)\^([0-9/()]+)\b/g, '$1<sup>$2</sup>');

    // Restore protected math blocks
    text = text.replace(/§§MATHBLOCK(\d+)§§/g, (_, index) => mathBlocks[Number(index)]);

    return text;
}

module.exports = { cleanMathHTML, decodeMathEntities };
