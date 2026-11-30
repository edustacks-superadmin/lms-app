/**
 * Shared utility for Numerical Answer Type (NAT) questions.
 * Supports:
 *  - Exact numeric value in `q.answer` (e.g., "15.5")
 *  - Inclusive numeric range in `q.answer` (e.g., "29 to 30" or "-5.2 to -4.8")
 *  - Legacy imported GATE NAT questions stored as 1 or 2 `question_options` rows
 */

export function isNatQuestion(q) {
    if (!q) return false;
    const qt = (q?.question_type || '').toLowerCase();
    
    // Explicit NAT type
    if (qt.includes('nat') || qt.includes('numerical')) return true;

    // Explicit MCQ / MSQ type should never be guessed as NAT
    if (qt.includes('mcq') || qt.includes('single') || qt.includes('multiple') || qt === 'msq') {
        return false;
    }

    // Detect NAT if answer is a numeric range like "0.8 to 1.2"
    const ans = String(q?.answer || '').trim();
    if (/^-?\d+(?:\.\d+)?\s+(?:to|-|:)\s+-?\d+(?:\.\d+)?$/i.test(ans)) {
        return true;
    }

    // If options are present, it is not a NAT question
    const opts = q?.question_options || q?.options || [];
    if (opts.length > 0) {
        return false;
    }

    // Detect NAT from question stem pattern only if options are empty and question_type is unset
    if (q?.question_text) {
        const text = String(q.question_text).toLowerCase();
        if (text.includes('rounded off to') || text.includes('nearest integer') || text.includes('decimal place')) {
            return true;
        }
    }

    return false;
}

export function normalizeQuestionType(val, questionObj) {
    const s = String(val || '').trim().toLowerCase();
    if (s.includes('nat') || s.includes('numerical')) {
        return 'NAT, Numerical Answer Type';
    }
    if (s.includes('multiple') || s === 'msq') {
        return 'MCQ, Multiple Correct Questions';
    }
    if (s.includes('mcq') || s.includes('single')) {
        return 'MCQ, Single Correct Question';
    }
    if (questionObj && isNatQuestion(questionObj)) {
        return 'NAT, Numerical Answer Type';
    }
    return 'MCQ, Single Correct Question';
}

function parseNumericToken(raw) {
    if (raw === null || raw === undefined) return NaN;
    const cleaned = String(raw).replace(/<[^>]*>/g, '').trim();
    if (!cleaned) return NaN;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : NaN;
}

export function parseNatTarget(q) {
    if (!q) return null;

    let ansStr = (q.answer || '').toString().trim();
    if (!ansStr && q.explanation) {
        const expMatch = q.explanation.match(/Correct Answer:\s*(?:<strong>)?([0-9.\- ]+(?:to\s*[0-9.\- ]+)?)(?:<\/strong>)?/i);
        if (expMatch) ansStr = expMatch[1].replace(/<[^>]+>/g, '').trim();
    }
    if (ansStr) {
        // Strip trailing punctuation like periods or colons
        ansStr = ansStr.replace(/[.,;:]+$/, '').trim();

        // Range format: "<min> to <max>" or "<min> - <max>"
        const rangeMatch = ansStr.match(/^(-?\d+(?:\.\d+)?)\s+(?:to|-|:)\s+(-?\d+(?:\.\d+)?)$/i);
        if (rangeMatch) {
            const a = Number(rangeMatch[1]);
            const b = Number(rangeMatch[2]);
            if (Number.isFinite(a) && Number.isFinite(b)) {
                return { type: 'range', min: Math.min(a, b), max: Math.max(a, b) };
            }
        }
        const exact = parseNumericToken(ansStr);
        if (Number.isFinite(exact)) {
            return { type: 'exact', value: exact };
        }
    }

    // Fallback to legacy 1-option or 2-option NAT storage in question_options / options
    const opts = q.question_options || q.options || [];
    if (opts.length === 1) {
        const val = parseNumericToken(opts[0]?.option_text ?? opts[0]);
        if (Number.isFinite(val)) return { type: 'exact', value: val };
    } else if (opts.length === 2) {
        const a = parseNumericToken(opts[0]?.option_text ?? opts[0]);
        const b = parseNumericToken(opts[1]?.option_text ?? opts[1]);
        if (Number.isFinite(a) && Number.isFinite(b)) {
            return { type: 'range', min: Math.min(a, b), max: Math.max(a, b) };
        }
    }

    return null;
}

export function evaluateNatAnswer(userInput, q) {
    if (userInput === undefined || userInput === null) return false;
    const trimmed = String(userInput).trim();
    if (!trimmed) return false;
    const userVal = Number(trimmed);
    if (!Number.isFinite(userVal)) return false;

    const target = parseNatTarget(q);
    if (!target) return false;

    if (target.type === 'exact') {
        return Math.abs(userVal - target.value) <= 1e-6;
    }
    if (target.type === 'range') {
        return userVal >= target.min - 1e-9 && userVal <= target.max + 1e-9;
    }
    return false;
}

export function formatNatAnswerDisplay(q) {
    const target = parseNatTarget(q);
    if (!target) return q?.answer ? String(q.answer) : 'N/A';
    if (target.type === 'exact') return String(target.value);
    return `${target.min} to ${target.max}`;
}

export function resolveMarks(q) {
    if (q?.marks && Number(q.marks) > 0) return Number(q.marks).toFixed(2);
    const text = q?.question_text || '';
    const match = text.match(/\((\d+(?:\.\d+)?)\s*Marks?\)/i);
    if (match) return Number(match[1]).toFixed(2);
    return '1.00';
}
