import { decodeHtmlEntities } from './eNotesFormat';

export function cleanToSearchText(raw) {
    if (!raw || typeof raw !== 'string') return '';
    let text = raw
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<\/?(p|div|li|tr|td|th|h[1-6]|blockquote)[^>]*>/gi, ' ')
        .replace(/<[^>]+>/g, ' ');
    text = decodeHtmlEntities(text);
    return text
        .replace(/\$\$/g, ' ')
        .replace(/\$/g, '')
        .replace(/\\(?:text|mathrm|mathbf|textbf|textit)\{([^}]*)\}/g, '$1')
        .replace(/\\times/g, '×')
        .replace(/\\div/g, '/')
        .replace(/\\pm/g, '±')
        .replace(/\\circ/g, '°')
        .replace(/\\le/g, '<=')
        .replace(/\\ge/g, '>=')
        .replace(/\\neq/g, '!=')
        .replace(/\\[a-zA-Z]+/g, ' ')
        .replace(/[{}^_]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function buildGoogleQuestionQuery(rawQuestion, options = []) {
    const stem = cleanToSearchText(rawQuestion);
    const optParts = (Array.isArray(options) ? options : [])
        .map((o) => {
            const optText = cleanToSearchText(o?.text || '');
            if (!optText) return '';
            const lbl = o?.label ? `(${String(o.label).toUpperCase()}) ` : '';
            return `${lbl}${optText}`;
        })
        .filter(Boolean);

    return [stem, ...optParts].filter(Boolean).join(' ').trim();
}

export function buildQuestionWebSlug(rawQuestion, id) {
    const clean = cleanToSearchText(rawQuestion)
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, ' ')
        .trim()
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');

    let base = clean;
    if (base.length > 65) {
        const sliced = base.slice(0, 65);
        const lastDash = sliced.lastIndexOf('-');
        base = (lastDash > 20 ? sliced.slice(0, lastDash) : sliced).replace(/^-+|-+$/g, '');
    } else {
        base = base.replace(/^-+|-+$/g, '');
    }

    return `${base || 'question'}--${id}`;
}

export function formatExamBadge(rawName) {
    if (!rawName) return null;
    let str = String(rawName).trim();
    str = str.replace(/\b(Hanif|Mahi)\b/gi, '');
    str = str.replace(/\((Hanif|Mahi)\)/gi, '');
    str = str.replace(/\(\s*\)/g, '');
    str = str.replace(/AE Exam - Civil \(06-01-2024\)/i, 'TNPSC AE 2024 (Jan)');
    str = str.replace(/AE CE 2024 \(Oct\)/i, 'TNPSC AE 2024 (Oct)');
    str = str.replace(/TNPSC-(\d{4})\s*2/i, 'TNPSC AE $1 (Paper 2)');
    str = str.replace(/TNPSC-(\d{4})/i, 'TNPSC AE $1');
    str = str.replace(/TNPSC AE-(\d{4})/i, 'TNPSC AE $1');
    str = str.replace(/(\d{4})\s*\(/g, '$1 (');
    str = str.replace(/\s+/g, ' ').trim();
    return str;
}

export function cleanSubjectTitle(subject) {
    if (!subject) return '';
    let str = String(subject).trim();
    str = str.replace(/^\d{3,4}\s*[-:]?\s*(Unit\b|Section\b)/i, '$1');
    str = str.replace(/^\d{3,4}\s+[-:]?\s*/i, '');

    const letters = str.replace(/[^a-zA-Z]/g, '');
    const uppercaseLetters = str.replace(/[^A-Z]/g, '');
    if (letters.length > 5 && uppercaseLetters.length / letters.length > 0.7) {
        const romanNumerals = new Set(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']);
        const acronyms = new Set(['RCC', 'SOM', 'IRC', 'CPM', 'PERT', 'ODE', 'PDE', 'ITI', 'SI', 'GNSS', 'GPS', 'CAD', 'WSD', 'LSM', 'AQI', 'WQI', 'BMD', 'SFD', 'GATE', 'CE', 'WCS']);
        const minorWords = new Set(['and', 'or', 'of', 'in', 'for', 'on', 'with', 'to', 'at', 'by', 'the', 'a', 'an']);

        str = str
            .split(' ')
            .map((word, index) => {
                const cleanWord = word.replace(/[^a-zA-Z0-9]/g, '');
                const upper = cleanWord.toUpperCase();
                if (romanNumerals.has(upper)) return word.replace(cleanWord, upper);
                if (acronyms.has(upper)) return word.replace(cleanWord, upper);
                if (index > 0 && minorWords.has(upper.toLowerCase())) return word.replace(cleanWord, upper.toLowerCase());
                return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
            })
            .join(' ');
    }
    return str;
}

export function getCorrectLabelSummary(question) {
    const opts = Array.isArray(question?.options) ? question.options : [];
    const correctOpts = opts.filter((o) => o.is_correct);
    if (correctOpts.length === 0) return null;
    if (correctOpts.length === 1 && correctOpts[0].label) {
        return `(${String(correctOpts[0].label).toUpperCase()})`;
    }
    return correctOpts
        .map((o) => (o.label ? `(${String(o.label).toUpperCase()})` : cleanToSearchText(o.text)))
        .join(', ');
}
