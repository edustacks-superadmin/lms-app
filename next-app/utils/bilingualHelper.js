// Bilingual text parsing and filtering utilities (English + Tamil / Telugu)
export const TAMIL_REGEX = /[\u0B80-\u0BFF]/;
export const TELUGU_REGEX = /[\u0C00-\u0C7F]/;
export const REGIONAL_REGEX = /[\u0B80-\u0BFF\u0C00-\u0C7F]/;

export const getRegionalLanguageLabel = (questions = []) => {
    for (const q of questions) {
        const sample = `${q?.question || ''} ${(q?.options || []).join(' ')}`;
        if (TAMIL_REGEX.test(sample)) return 'தமிழ்';
        if (TELUGU_REGEX.test(sample)) return 'తెలుగు';
    }
    return null;
};

export const filterBilingualQuestion = (htmlOrText, mode = 'both') => {
    if (!htmlOrText || mode === 'both' || typeof htmlOrText !== 'string') {
        return htmlOrText;
    }
    if (!REGIONAL_REGEX.test(htmlOrText)) {
        return htmlOrText;
    }

    const enDivMatch = htmlOrText.match(/<div class="text-slate-900[^"]*">([\s\S]*?)<\/div>/i);
    const regDivMatch = htmlOrText.match(/<div class="pt-2 border-t[^"]*">([\s\S]*?)<\/div>/i);
    if (enDivMatch && regDivMatch) {
        if (mode === 'en') return `<div class="text-slate-900 font-medium">${enDivMatch[1].trim()}</div>`;
        if (mode === 'regional') return `<div class="text-slate-900 font-medium">${regDivMatch[1].trim()}</div>`;
    }

    if (/<hr|<br/i.test(htmlOrText)) {
        const blocks = htmlOrText.split(/(?:<hr[^>]*>|<br\s*\/?>\s*<br\s*\/?>|<br\s*\/?>)/i);
        const enBlocks = [];
        const regBlocks = [];
        blocks.forEach((b) => {
            if (REGIONAL_REGEX.test(b)) regBlocks.push(b);
            else if (b.trim()) enBlocks.push(b);
        });
        if (mode === 'en' && enBlocks.length > 0) return enBlocks.join('<br/><br/>').trim();
        if (mode === 'regional' && regBlocks.length > 0) return regBlocks.join('<br/><br/>').trim();
    }

    return htmlOrText;
};

export const filterBilingualOption = (optionText, mode = 'both') => {
    if (!optionText || mode === 'both' || typeof optionText !== 'string') {
        return optionText;
    }
    if (!REGIONAL_REGEX.test(optionText)) {
        return optionText;
    }

    const cleaned = optionText.replace(/<\/?p[^>]*>/gi, '').trim();
    if (cleaned.includes('/')) {
        const parts = cleaned.split(/(?<!<)\s*\/\s*(?![a-z0-9]+>)/i);
        const enParts = [];
        const regParts = [];
        parts.forEach((p) => {
            if (REGIONAL_REGEX.test(p)) regParts.push(p);
            else if (p.trim()) enParts.push(p);
        });
        if (mode === 'en' && enParts.length > 0) return enParts.join(' / ').trim();
        if (mode === 'regional' && regParts.length > 0) return regParts.join(' / ').trim();
    }

    return optionText;
};

export const filterBilingualExplanation = (expText, mode = 'both') => {
    return filterBilingualQuestion(expText, mode);
};
