/**
 * Normalizes question explanation HTML into clean, multi-line structured sections.
 * Guarantees that headings ("Formula:", "Given Data:", "Calculation Steps:", "Result:"),
 * display math equations ($$...$$), and intermediate steps (Numerator:, Denominator:)
 * are rendered in their own individual <p> tags so they NEVER collapse into a single
 * continuous paragraph in Quill editor, MathText, or web/mobile clients.
 */
export function normalizeStructuredExplanationHtml(raw) {
    if (!raw || typeof raw !== 'string') return raw || '';
    let text = raw.trim().replace(/^```(?:html)?\s*/i, '').replace(/\s*```$/i, '').trim();

    // Clean broken LaTeX unit concatenations like \cdotpm -> \cdot\text{m}
    text = text.replace(/\\cdotp([a-zA-Z]+)/g, (match, unit) => `\\cdot\\text{${unit}}`);
    text = text.replace(/\\cdotp\b/g, '\\cdot');

    // If it is plain text with newlines or has minimal HTML without block elements
    if (!text.includes('<p>') && !text.includes('<div>') && !text.includes('<ul')) {
        const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        return lines.map(line => {
            const headingMatch = line.match(/^(Formula|Given Data|Calculation Steps|Result|Governing Formula|Governing Principle|Key Principles|Key Concepts|Conclusion|Explanation):/i);
            if (headingMatch) {
                const label = headingMatch[1];
                const rest = line.substring(headingMatch[0].length).trim();
                if (rest) {
                    return `<p><strong>${label}:</strong></p><p>${rest}</p>`;
                }
                return `<p><strong>${label}:</strong></p>`;
            }
            return `<p>${line}</p>`;
        }).join('');
    }

    const headers = 'Formula|Given Data|Calculation Steps|Result|Governing Formula|Governing Principle|Key Principles|Key Concepts|Conclusion|Explanation';

    // 1. Break on display math $$...$$ first so display equations stand in their own <p> blocks
    text = text.replace(/\s*(\$\$[\s\S]*?\$\$)\s*/g, '</p><p>$1</p><p>');

    // 2. Break on major section headers:
    text = text.replace(new RegExp('(?:<p>)?\\s*(?:<strong>)?\\b(' + headers + '):(?:<\\/strong>)?\\s*', 'gi'), (m, header) => {
        return `</p><p><strong>${header}:</strong></p><p>`;
    });

    // 3. Break on sub-step lines like 'Numerator:' or 'Denominator:' or numbered steps:
    text = text.replace(/\s*(Numerator:|Denominator:|\b\d+\.\s+<strong>|\b\d+\.\s+[A-Z])/gi, (m, step) => {
        return `</p><p>${step}`;
    });

    // 4. Wrap with <p> at start and end if needed, and clean up duplicate/empty tags
    if (!text.startsWith('<p>')) text = '<p>' + text;
    if (!text.endsWith('</p>')) text = text + '</p>';

    // Normalize multiple adjacent closing/opening tags
    text = text.replace(/(?:<\/p>\s*)+/gi, '</p>');
    text = text.replace(/(?:\s*<p>)+/gi, '<p>');
    text = text.replace(/<p>\s*<\/p>/gi, '');

    return text.trim();
}
