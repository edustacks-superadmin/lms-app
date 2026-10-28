function cleanMathHTML(html) {
    if (!html) return html;

    let text = html;

    // 1. Replace raw LaTeX Greek symbols outside of math-tex with Unicode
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

    // 2. Fix raw variable underscores like r_min, L_eff, f_ck, f_y, I_min, A_st, P_cr, σ_max, etc.
    text = text.replace(/([a-zA-Z\u0370-\u03FF]+)_([a-zA-Z0-9]+)/g, '$1<sub>$2</sub>');

    // 3. Fix raw superscripts like m^2, m^3, mm^2, cm^3, H^(5/2), x^2
    text = text.replace(/([a-zA-Z0-9]+)\^([0-9/()]+)/g, '$1<sup>$2</sup>');

    // 4. Wrap standalone \( ... \) into <span class="math-tex">\( ... \)</span> for Katex rendering
    text = text.replace(/(?<!<span class="math-tex">)\\\((.*?)\\\)/g, '<span class="math-tex">\\($1\\)</span>');

    return text;
}

module.exports = { cleanMathHTML };
