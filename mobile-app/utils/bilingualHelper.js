// Bilingual text parsing and filtering utilities for LMS App
export const TELUGU_REGEX = /[\u0C00-\u0C7F]/;

export const hasTeluguText = (text) => {
    if (!text || typeof text !== 'string') return false;
    return TELUGU_REGEX.test(text);
};

/**
 * Filter question HTML content based on mode: 'both' | 'en' | 'te'
 */
export const filterBilingualQuestion = (htmlOrText, mode = 'both') => {
    if (!htmlOrText || mode === 'both' || typeof htmlOrText !== 'string') {
        return htmlOrText;
    }

    if (!TELUGU_REGEX.test(htmlOrText)) {
        // Pure English content - return as is for both 'en' and 'te' as fallback
        return htmlOrText;
    }

    // Pattern 1: Div wrapper with text-slate-900 (EN) and pt-2 border-t (TE)
    const enDivMatch = htmlOrText.match(/<div class="text-slate-900[^"]*">([\s\S]*?)<\/div>/i);
    const teDivMatch = htmlOrText.match(/<div class="pt-2 border-t[^"]*">([\s\S]*?)<\/div>/i);

    if (enDivMatch && teDivMatch) {
        if (mode === 'en') {
            return `<div class="text-slate-900 font-medium">${enDivMatch[1].trim()}</div>`;
        }
        if (mode === 'te') {
            return `<div class="text-slate-900 font-medium">${teDivMatch[1].trim()}</div>`;
        }
    }

    // Pattern 2: Paragraph / line split
    if (htmlOrText.includes('<hr') || htmlOrText.includes('<br')) {
        const blocks = htmlOrText.split(/(?:<hr[^>]*>|<br\s*\/?>\s*<br\s*\/?>)/i);
        const enBlocks = [];
        const teBlocks = [];

        blocks.forEach(b => {
            if (TELUGU_REGEX.test(b)) {
                teBlocks.push(b);
            } else {
                enBlocks.push(b);
            }
        });

        if (mode === 'en' && enBlocks.length > 0) return enBlocks.join('<br/><br/>').trim();
        if (mode === 'te' && teBlocks.length > 0) return teBlocks.join('<br/><br/>').trim();
    }

    return htmlOrText;
};

/**
 * Filter option text based on mode: 'both' | 'en' | 'te'
 * Most bilingual options are formatted as: "English Option / తెలుగు ఆప్షన్"
 */
export const filterBilingualOption = (optionText, mode = 'both') => {
    if (!optionText || mode === 'both' || typeof optionText !== 'string') {
        return optionText;
    }

    if (!TELUGU_REGEX.test(optionText)) {
        return optionText;
    }

    if (optionText.includes(' / ') || optionText.includes(' /') || optionText.includes('/ ')) {
        const parts = optionText.split(/\s*\/\s*/);
        const enParts = [];
        const teParts = [];

        parts.forEach(p => {
            if (TELUGU_REGEX.test(p)) {
                teParts.push(p);
            } else {
                enParts.push(p);
            }
        });

        if (mode === 'en' && enParts.length > 0) return enParts.join(' / ').trim();
        if (mode === 'te' && teParts.length > 0) return teParts.join(' / ').trim();
    }

    return optionText;
};

/**
 * Filter explanation text based on mode: 'both' | 'en' | 'te'
 */
export const filterBilingualExplanation = (explanation, mode = 'both') => {
    if (!explanation || mode === 'both' || typeof explanation !== 'string') {
        return explanation;
    }

    if (!TELUGU_REGEX.test(explanation)) {
        return explanation;
    }

    // Check for Telugu notes header
    const marker = 'ముఖ్యమైన అంశాలు:';
    if (explanation.includes(marker)) {
        const splitIdx = explanation.indexOf(marker);
        if (mode === 'en') {
            const enPart = explanation.substring(0, splitIdx).trim();
            return enPart || explanation;
        }
        if (mode === 'te') {
            const tePart = explanation.substring(splitIdx).trim();
            return tePart || explanation;
        }
    }

    return explanation;
};

/**
 * Detect whether an exam contains bilingual content (Telugu text or bilingual split format)
 */
export const isExamBilingual = (questions) => {
    if (!questions || !Array.isArray(questions) || questions.length === 0) return false;
    return questions.some(q => {
        if (!q) return false;
        const qText = q.question || q.question_text || '';
        if (hasTeluguText(qText)) return true;
        const opts = q.options;
        if (opts && Array.isArray(opts)) {
            return opts.some(opt => {
                const optText = typeof opt === 'string' ? opt : (opt.text || opt.option_text || '');
                return hasTeluguText(optText);
            });
        }
        return false;
    });
};

