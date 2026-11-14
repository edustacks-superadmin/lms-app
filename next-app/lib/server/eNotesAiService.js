import prisma from '../prisma.js';
import { callAI } from './aiExamService.js';
import {
    estimateReadTime,
    htmlToHeadings,
    isPartBannerText,
    markdownToHeadings,
    smartGroupHeadings,
    stripHtmlTags,
} from '../eNotesFormat.js';

const STOP_WORDS = new Set([
    'what', 'which', 'when', 'where', 'with', 'from', 'that', 'this', 'these', 'those',
    'into', 'about', 'under', 'over', 'between', 'among', 'during', 'after', 'before',
    'their', 'there', 'here', 'such', 'other', 'following', 'major', 'minor', 'types',
    'classification', 'definition', 'principles', 'practices', 'introduction', 'overview',
    'notes', 'unit', 'part', 'section', 'chapter', 'topic', 'importance', 'factors',
    'management', 'systems', 'system', 'general', 'studies', 'competitive', 'examination',
    'basics', 'concepts', 'india', 'tamil', 'nadu', 'tamilnadu', 'method', 'methods',
]);

function extractSearchKeywords(texts = [], maxKeywords = 12) {
    const freq = new Map();
    for (const raw of texts) {
        const plain = stripHtmlTags(raw).toLowerCase();
        const tokens = plain.match(/[a-z]{4,}/g) || [];
        for (const token of tokens) {
            if (STOP_WORDS.has(token)) continue;
            freq.set(token, (freq.get(token) || 0) + 1);
        }
    }
    return Array.from(freq.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, maxKeywords)
        .map(([word]) => word);
}

/**
 * Helper to batch study chapters into safe LLM chunk sizes (~5,500 chars / max 3 chapters)
 * so 8,000+ word units never overflow provider token limits.
 */
function buildChapterBatches(groupedHeadings, maxChars = 5500, maxChapters = 3) {
    const batches = [];
    let current = [];
    let currentLen = 0;

    groupedHeadings.forEach((h, idx) => {
        // Keep light Part/Unit banners untouched by LLM to preserve exact structure & save tokens
        if (h.level === 'part' || isPartBannerText(h.heading)) {
            return;
        }
        const approxLen = (h.heading || '').length + (h.content || '').length + 300;
        if (current.length > 0 && (current.length >= maxChapters || currentLen + approxLen > maxChars)) {
            batches.push(current);
            current = [];
            currentLen = 0;
        }
        current.push({ index: idx, topic: h });
        currentLen += approxLen;
    });

    if (current.length > 0) batches.push(current);
    return batches;
}

function countWordsInText(text) {
    if (!text) return 0;
    const plain = stripHtmlTags(String(text));
    const words = plain.match(/[\p{L}\p{N}]+/gu) || [];
    return words.length;
}

async function runWithConcurrency(items, concurrency, fn) {
    const results = new Array(items.length);
    let nextIdx = 0;
    const workerCount = Math.min(concurrency, items.length);

    const workers = Array.from({ length: workerCount }, async () => {
        while (nextIdx < items.length) {
            const idx = nextIdx++;
            results[idx] = await fn(items[idx], idx);
        }
    });

    await Promise.all(workers);
    return results;
}

/**
 * Authoring Agent Mode 1: Structure & Enrich full unit (from raw HTML/Markdown or existing flat topics).
 */
export async function structureAndEnrichENotes({
    rawContent = '',
    inputFormat = 'auto',
    existingHeadings = [],
    title = 'eNotes Module',
    examStandard = 'TNPSC / State PSC Competitive Exam',
    syllabusText = '',
    provider = 'nvidia',
    formatMode = 'enotes',
}) {
    let baseHeadings = [];

    if (Array.isArray(existingHeadings) && existingHeadings.length > 0) {
        baseHeadings = smartGroupHeadings(existingHeadings);
    } else if (rawContent && rawContent.trim()) {
        const looksHtml = inputFormat === 'html' || (inputFormat === 'auto' && /<h[1234]|<table|<p\b/i.test(rawContent));
        baseHeadings = looksHtml
            ? htmlToHeadings(rawContent, title, { smartGroup: true })
            : markdownToHeadings(rawContent, title, { smartGroup: true });
    }

    if (baseHeadings.length === 0) {
        throw new Error('No headings or study content provided to structure.');
    }

    const beforeCount = Array.isArray(existingHeadings) && existingHeadings.length > 0
        ? existingHeadings.length
        : baseHeadings.length;

    const isQrc = formatMode === 'qrc' || /quick\s*revision|qrc|chart|cheat\s*sheet/i.test(title);
    const batches = isQrc ? buildChapterBatches(baseHeadings, 3800, 2) : buildChapterBatches(baseHeadings, 5500, 3);
    const enriched = baseHeadings.map(h => ({ ...h }));
    let usedProvider = provider;

    await runWithConcurrency(batches, 2, async (batch) => {
        const inputItems = batch.map(({ index, topic }) => {
            const rawBody = topic.content || '';
            const isVeryLong = rawBody.length > 6800;
            return {
                slot: index,
                heading: topic.heading || '',
                existingTag: topic.tag || '',
                existingTakeaways: Array.isArray(topic.keyTakeaways) ? topic.keyTakeaways : [],
                metadataOnly: isVeryLong && !isQrc,
                content: isVeryLong && !isQrc
                    ? `${rawBody.slice(0, 4500)}\n...\n${rawBody.slice(-2000)}`
                    : rawBody,
            };
        });

        const syllabusSnippet = String(syllabusText || '').trim().slice(0, 2500);
        const prompt = isQrc
            ? `You are an Elite Competitive Exam Cheat-Sheet & Revision Synthesizer creating a high-density QUICK REVISION CHART (QRC) for "${title}" (${examStandard}).
${syllabusSnippet ? `\nOFFICIAL REFERENCE SYLLABUS:\n${syllabusSnippet}\n` : ''}
INPUT CHAPTERS BATCH:
${JSON.stringify(inputItems, null, 2)}

STRICT QUICK REVISION CHART (QRC) CONDENSATION RULES:
1. MANDATORY WORD REDUCTION (65% to 75% DROP):
   - Eliminate ALL narrative prose, background history, introductory fluff, and transitional sentences.
   - Compress each chapter's "content" down to STRICTLY 80 TO 160 WORDS TOTAL.
2. 100% VISUAL COMPARISON MATRIX:
   - Format "content" strictly as a Markdown Comparison Table:
     | Concept / Parameter | Key Value / Provision / Fact | High-Yield Exam Note |
     |---|---|---|
   - If applicable, format formulas & numerical limits in display LaTeX ($$...$$).
3. MANDATORY EXAM CALLOUTS (Must include both inside "content"):
   - Exactly 1 > [!TRAP] callout highlighting common confusing options or negative marking traps in ${examStandard}.
   - Exactly 1 > [!MNEMONIC] callout for memory acronyms.
4. METADATA:
   - tag: Choose strictly from ["Comparison Table", "Formula Chart", "High Yield", "Exam Trap", "Rapid Fact Sheet"].
   - summary: 1-line telegram-style revision note (< 15 words).
   - keyTakeaways: Exactly 3 to 4 punchy formula / fact bullets (< 10 words each).
5. RETURN SAME SLOTS: Keep exact slot numbers from input.

OUTPUT JSON SCHEMA ONLY:
{
  "chapters": [
    {
      "slot": 0,
      "heading": "string",
      "tag": "string",
      "summary": "string",
      "keyTakeaways": ["point 1", "point 2", "point 3"],
      "content": "dense markdown table + KaTeX formulas + > [!TRAP] + > [!MNEMONIC]"
    }
  ]
}`
            : `You are a Senior Academic Editor & Competitive Exam Content Architect preparing eNotes for "${title}" (${examStandard}).
${syllabusSnippet ? `\nOFFICIAL REFERENCE SYLLABUS:\n${syllabusSnippet}\n` : ''}
INPUT CHAPTERS BATCH:
${JSON.stringify(inputItems, null, 2)}

AUTHORING & FORMATTING RULES (STRICT):
1. PRESERVE 100% OF FACTS: Never delete or summarize away factual data, definitions, Tamil/English keywords, numerical figures, crop names, varieties, soil values, formulas, or table rows from the input content.
2. HUGE CHAPTERS (metadataOnly: true): If metadataOnly is true for a slot, DO NOT rewrite "content" (set "content": null) so none of the source textbook text is truncated; instead focus on producing a great "heading", "tag", "summary", "keyTakeaways", and optional "calloutMarkdown" (> [!HIGH-YIELD] or > [!TRAP] block to append).
3. CLEAN HIERARCHY, TABLES & KATEX EQUATIONS (metadataOnly: false): Use Markdown "### Sub-heading" (or keep <h3>...</h3> if HTML) for sub-sections inside the chapter. Preserve existing tables and convert dense comparative lists into crisp Markdown tables where helpful. Convert ALL plain ASCII/Unicode equations, formulas, fractions, roots, and ion expressions (e.g. "SAR = Na / √[(Ca + Mg) / 2]", "RSC = (CO3 + HCO3) - (Ca + Mg)", "WUE = Yield / ET") into clean KaTeX LaTeX display blocks ($$\\text{SAR} = \\frac{\\text{Na}^+}{\\sqrt{(\\text{Ca}^{2+} + \\text{Mg}^{2+})/2}}$$) or inline math (\\(...\\)).
4. EXAM CALLOUTS (HIGH ROI): Add 1-2 concise callout blocks per substantial chapter where genuinely valuable:
   > [!HIGH-YIELD] Key fact frequently tested in exams...
   > [!TRAP] Common confusion or exception to watch out for...
   > [!MNEMONIC] Easy memory trick...
5. RICH METADATA PER CHAPTER:
   - heading: Clean title (keep existing numbers like "1. ...", never duplicate numbers).
   - tag: One short high-value label from ["High Yield", "Core Concept", "Classification", "Definitions", "Numerical", "Exam Focus", "Regional Focus"].
   - summary: 1 crisp one-line study takeaway describing what this chapter covers.
   - keyTakeaways: Array of 3 to 5 razor-sharp one-sentence exam revision points.
6. RETURN SAME SLOTS: Keep exact slot numbers from input. Do not invent new slots or drop any slot.

OUTPUT JSON SCHEMA ONLY:
{
  "chapters": [
    {
      "slot": 0,
      "heading": "string",
      "tag": "string",
      "summary": "string",
      "keyTakeaways": ["point 1", "point 2", "point 3"],
      "calloutMarkdown": "optional single callout string or empty",
      "content": "clean formatted markdown/html string, or null if metadataOnly was true"
    }
  ]
}`;

        try {
            const systemPrompt = isQrc
                ? 'You are an elite competitive exam cheat-sheet synthesizer. Your job is to aggressively condense chapters by 70% into dense comparison tables, formula strips, and exam traps. Never output conversational prose, introductions, or filler. Respond strictly in valid JSON.'
                : 'You are an expert competitive exam textbook editor. Preserve every technical fact faithfully and respond in strict valid JSON only.';

            const { parsed, provider: used } = await callAI({
                prompt,
                systemPrompt,
                provider,
                jsonMode: true,
            });
            usedProvider = used || usedProvider;

            const chapters = Array.isArray(parsed?.chapters) ? parsed.chapters : [];
            const batchMetaBySlot = new Map(inputItems.map(it => [it.slot, it.metadataOnly]));
            for (const ch of chapters) {
                const slot = Number(ch?.slot);
                if (!Number.isInteger(slot) || slot < 0 || slot >= enriched.length) continue;

                const original = enriched[slot];
                const wasMetadataOnly = batchMetaBySlot.get(slot);
                let newContent = original.content || '';
                if (!wasMetadataOnly && typeof ch.content === 'string' && ch.content.trim().length > 20) {
                    newContent = ch.content.trim();
                } else if (typeof ch.calloutMarkdown === 'string' && ch.calloutMarkdown.trim()) {
                    const calloutTrimmed = ch.calloutMarkdown.trim();
                    if (!newContent.includes(calloutTrimmed.slice(0, 30))) {
                        newContent = `${newContent.trim()}\n\n${calloutTrimmed}`;
                    }
                }

                enriched[slot] = {
                    ...original,
                    heading: (typeof ch.heading === 'string' && ch.heading.trim()) ? ch.heading.trim() : original.heading,
                    tag: (typeof ch.tag === 'string' && ch.tag.trim()) ? ch.tag.trim() : (isQrc ? 'Comparison Table' : (original.tag || 'High Yield')),
                    summary: (typeof ch.summary === 'string' && ch.summary.trim()) ? ch.summary.trim() : (original.summary || ''),
                    keyTakeaways: Array.isArray(ch.keyTakeaways) && ch.keyTakeaways.length > 0
                        ? ch.keyTakeaways.map(t => String(t).trim()).filter(Boolean).slice(0, 6)
                        : (original.keyTakeaways || []),
                    content: newContent,
                    readTime: estimateReadTime(newContent),
                };
            }
        } catch (err) {
            console.warn('[eNotesAiService] Batch enrichment fallback to structural grouping:', err.message);
        }
    });

    const finalHeadings = enriched.map((h, idx) => ({
        ...h,
        id: `topic-${idx + 1}`,
        readTime: h.readTime || estimateReadTime(h.content),
    }));

    const takeawayTotal = finalHeadings.reduce((acc, h) => acc + (Array.isArray(h.keyTakeaways) ? h.keyTakeaways.length : 0), 0);
    const wordsBefore = baseHeadings.reduce((acc, h) => acc + countWordsInText(h.content), 0);
    const wordsAfter = finalHeadings.reduce((acc, h) => acc + countWordsInText(h.content), 0);
    const compressionPercent = wordsBefore > 0 ? Math.round(((wordsBefore - wordsAfter) / wordsBefore) * 100) : 0;

    return {
        headings: finalHeadings,
        usedProvider,
        stats: {
            beforeTopics: beforeCount,
            afterTopics: finalHeadings.length,
            batchesProcessed: batches.length,
            takeawaysGenerated: takeawayTotal,
            wordsBefore,
            wordsAfter,
            compressionPercent,
            formatMode: isQrc ? 'qrc' : 'enotes',
        },
    };
}

/**
 * Authoring Agent Mode 2: Single-Topic AI Assistant inside Visual Editor.
 */
export async function enrichSingleTopic({
    topic,
    title = 'eNotes Module',
    examStandard = 'TNPSC / State PSC Competitive Exam',
    subAction = 'polish_and_takeaways', // 'polish_and_takeaways' | 'prose_to_table' | 'add_mnemonic_traps' | 'format_equations' | 'distill_to_qrc'
    provider = 'nvidia',
    formatMode = 'enotes',
}) {
    if (!topic) throw new Error('Topic payload is required.');

    const isQrcMode = formatMode === 'qrc' || subAction === 'distill_to_qrc' || /quick\s*revision|qrc|chart|cheat\s*sheet/i.test(title);

    const actionInstructions = (subAction === 'distill_to_qrc' || (isQrcMode && subAction === 'polish_and_takeaways'))
        ? `FOCUS: Convert this topic into an ultra-condensed QUICK REVISION CHART (QRC) matrix entry.
STRICT WORD BUDGET: Compress content by 65-75% (TARGET: 80 to 160 words max!).
OUTPUT STRUCTURE ONLY:
1) A high-density Markdown comparison / classification table (| Concept / Parameter | Key Value / Provision / Formula | High-Yield Exam Tip |).
2) All governing formulas and numerical limits in display KaTeX ($$...$$).
3) Exactly 1 practical Memory Mnemonic (> [!MNEMONIC] ...) for rapid recall.
4) Exactly 1 Negative-Marking Exam Trap (> [!TRAP] ...) for confusing options in ${examStandard}.
5) Exactly 3-4 razor-sharp keyTakeaways (max 10 words each).
ELIMINATE ALL long conversational and explanatory prose sentences!`
        : subAction === 'prose_to_table'
        ? `FOCUS: Convert classifications, comparisons, lists, or property-value details in the topic body into clean, scannable Markdown tables (| Header 1 | Header 2 | ...). Keep brief explanatory sentences where helpful, and preserve 100% of original data. Also refresh keyTakeaways (3-4 points).`
        : subAction === 'add_mnemonic_traps'
        ? `FOCUS: Keep the factual body intact and append 1 practical Memory Trick (> [!MNEMONIC] ...) plus 1 Common Exam Trap (> [!TRAP] ...) directly relevant to ${examStandard} MCQs, and populate 3-5 exam-trap keyTakeaways.`
        : subAction === 'format_equations'
        ? `FOCUS: Preserve ALL headings, tables, and prose text faithfully, and convert every plain-text / Unicode formula, equation, fraction, square root, exponent, unit ratio, or chemical ion expression (like SAR = Na / √[(Ca + Mg) / 2], RSC = (CO3 + HCO3) - (Ca + Mg), WUE = Y / ET) into pristine KaTeX LaTeX: use $$...$$ on its own line for standalone equations and \\(...\\) for inline math variables/units.`
        : `FOCUS: Polish formatting into clean Markdown/### sub-headings, preserve ALL facts, convert any plain-text/Unicode formulas into $$...$$ / \\(...\\) KaTeX equations, wrap key facts in a > [!HIGH-YIELD] callout if helpful, set a sharp Category Tag + 1-line Summary, and generate 4-5 high-yield keyTakeaways.`;

    const prompt = `You are a Senior Academic Editor & Competitive Exam Content Architect for "${title}" (${examStandard}).

TOPIC INPUT:
Heading: ${topic.heading || 'Untitled Topic'}
Current Tag: ${topic.tag || ''}
Current Summary: ${topic.summary || ''}
Current Content:
${(topic.content || '').slice(0, 8000)}

TASK (${subAction}):
${actionInstructions}

RULES:
- ${isQrcMode ? 'AGGRESSIVELY CONDENSE PROSE. Keep strictly tables, formulas, traps, and mnemonics.' : 'NEVER delete authentic exam facts, figures, tables, or regional/English terms.'}
- Preserve KaTeX math ($...$, $$...$$, \\(...\\)).

OUTPUT VALID JSON ONLY:
{
  "heading": "string",
  "tag": "string",
  "summary": "string",
  "keyTakeaways": ["point 1", "point 2", "point 3", "point 4"],
  "content": "updated markdown or html string"
}`;

    const systemPrompt = isQrcMode
        ? 'You are an elite competitive exam cheat-sheet synthesizer. Aggressively condense chapters by 70% into dense comparison tables, formula strips, and exam traps. Never output conversational prose, introductions, or filler. Respond strictly in valid JSON.'
        : 'You are an expert competitive exam textbook editor. Respond strictly in valid JSON only.';

    const { parsed, provider: usedProvider } = await callAI({
        prompt,
        systemPrompt,
        provider,
        jsonMode: true,
    });

    const newContent = (typeof parsed?.content === 'string' && parsed.content.trim()) ? parsed.content.trim() : topic.content;
    const wordsBefore = countWordsInText(topic.content);
    const wordsAfter = countWordsInText(newContent);
    const compressionPercent = wordsBefore > 0 ? Math.round(((wordsBefore - wordsAfter) / wordsBefore) * 100) : 0;

    const updatedTopic = {
        ...topic,
        heading: (typeof parsed?.heading === 'string' && parsed.heading.trim()) ? parsed.heading.trim() : topic.heading,
        tag: (typeof parsed?.tag === 'string' && parsed.tag.trim()) ? parsed.tag.trim() : (isQrcMode ? 'Comparison Table' : (topic.tag || 'High Yield')),
        summary: (typeof parsed?.summary === 'string' && parsed.summary.trim()) ? parsed.summary.trim() : (topic.summary || ''),
        keyTakeaways: Array.isArray(parsed?.keyTakeaways) && parsed.keyTakeaways.length > 0
            ? parsed.keyTakeaways.map(t => String(t).trim()).filter(Boolean).slice(0, 6)
            : (topic.keyTakeaways || []),
        content: newContent,
        readTime: estimateReadTime(newContent),
    };

    return {
        topic: updatedTopic,
        usedProvider,
        stats: {
            wordsBefore,
            wordsAfter,
            compressionPercent,
            isQrc: isQrcMode,
        },
    };
}

/**
 * Authoring Agent Mode 3: Query PostgreSQL Question Bank and auto-link matching PYQs/MCQs
 * to each eNotes chapter, distilling commonly tested concepts.
 */
export async function linkQuestionBankPyqs({
    headings = [],
    title = '',
    instituteId = 10,
    provider = 'nvidia',
}) {
    if (!Array.isArray(headings) || headings.length === 0) {
        throw new Error('Topics are required to match Question Bank PYQs.');
    }

    const searchKws = extractSearchKeywords([title, ...headings.map(h => h.heading)], 10);
    if (searchKws.length === 0) {
        return {
            headings,
            usedProvider: 'deterministic',
            stats: { scannedQuestions: 0, linkedTopics: 0, totalLinks: 0, keywords: [] },
        };
    }

    const whereOr = searchKws.map(kw => ({
        question_text: { contains: kw, mode: 'insensitive' },
    }));

    const candidates = await prisma.questions.findMany({
        where: {
            OR: whereOr,
            ...(instituteId ? { institute_id: BigInt(instituteId) } : {}),
        },
        select: {
            id: true,
            question_text: true,
            explanation: true,
            question_type: true,
            subjects: { select: { name: true } },
        },
        take: 140,
        orderBy: { id: 'desc' },
    });

    if (candidates.length === 0) {
        return {
            headings,
            usedProvider: 'deterministic',
            stats: { scannedQuestions: 0, linkedTopics: 0, totalLinks: 0, keywords: searchKws },
        };
    }

    const candidatePlain = candidates.map(q => ({
        id: q.id,
        text: stripHtmlTags(q.question_text).slice(0, 220),
        subject: q.subjects?.name || '',
        lower: `${stripHtmlTags(q.question_text)} ${stripHtmlTags(q.explanation)}`.toLowerCase(),
    }));

    const updated = headings.map(h => ({ ...h }));
    const aiDistillQueue = [];
    let linkedTopicsCount = 0;
    let totalLinksCount = 0;

    updated.forEach((h, idx) => {
        if (h.level === 'part' || isPartBannerText(h.heading)) return;
        const topicKws = extractSearchKeywords([h.heading, (h.content || '').slice(0, 1200)], 8);
        if (topicKws.length === 0) return;

        const headingKws = new Set(extractSearchKeywords([h.heading], 5));
        const scored = [];

        for (const cand of candidatePlain) {
            let score = 0;
            for (const kw of topicKws) {
                if (cand.lower.includes(kw)) {
                    score += headingKws.has(kw) ? 3 : 1;
                }
            }
            if (score >= 3) {
                scored.push({ ...cand, score });
            }
        }

        scored.sort((a, b) => b.score - a.score);
        const topMatches = scored.slice(0, 6);

        if (topMatches.length > 0) {
            linkedTopicsCount += 1;
            totalLinksCount += topMatches.length;
            h.pyqIds = topMatches.map(m => m.id);
            h.pyqCount = topMatches.length;
            if (!h.tag && topMatches.length >= 2) {
                h.tag = 'High Yield';
            }
            aiDistillQueue.push({
                index: idx,
                heading: h.heading,
                questions: topMatches.slice(0, 4).map(m => m.text),
            });
        } else {
            h.pyqIds = [];
            h.pyqCount = 0;
        }
    });

    let usedProvider = 'deterministic';
    if (aiDistillQueue.length > 0) {
        // Distill top matched PYQ focuses in batches of up to 8 topics
        for (let i = 0; i < aiDistillQueue.length; i += 8) {
            const slice = aiDistillQueue.slice(i, i + 8);
            try {
                const { parsed, provider: p } = await callAI({
                    prompt: `Given each eNotes topic and real MCQs from our Question Bank that matched it, write 2-3 ultra-short "testedConcepts" labels (max 8 words each) summarizing exact exam angles tested.

TOPICS & MATCHED PYQS:
${JSON.stringify(slice, null, 2)}

OUTPUT VALID JSON ONLY:
{
  "results": [
    { "index": 0, "testedConcepts": ["Concept angle 1", "Concept angle 2"] }
  ]
}`,
                    systemPrompt: 'You analyze exam question trends for textbook chapters. Return strict valid JSON only.',
                    provider,
                    jsonMode: true,
                });
                usedProvider = p;
                for (const item of (parsed?.results || [])) {
                    const idx = Number(item?.index);
                    if (Number.isInteger(idx) && updated[idx] && Array.isArray(item.testedConcepts)) {
                        updated[idx].testedConcepts = item.testedConcepts.map(s => String(s).trim()).filter(Boolean).slice(0, 4);
                    }
                }
            } catch (err) {
                console.warn('[eNotesAiService link_pyqs] AI distillation skipped:', err.message);
            }
        }
    }

    return {
        headings: updated,
        usedProvider,
        stats: {
            scannedQuestions: candidates.length,
            linkedTopics: linkedTopicsCount,
            totalLinks: totalLinksCount,
            keywords: searchKws,
        },
    };
}

function extractSubheadingLabels(content) {
    const raw = String(content || '');
    const labels = [];
    const htmlMatches = raw.matchAll(/<h[34][^>]*>([\s\S]*?)<\/h[34]>/gi);
    for (const m of htmlMatches) {
        const clean = stripHtmlTags(m[1]);
        if (clean) labels.push(clean);
    }
    const mdMatches = raw.matchAll(/^#{3,4}\s+(.+)$/gm);
    for (const m of mdMatches) {
        const clean = String(m[1] || '').trim();
        if (clean) labels.push(clean);
    }
    return labels.slice(0, 12);
}

/**
 * Authoring Agent Mode 4: Syllabus & Content Gap Reviewer Agent.
 * Strictly evaluates against the provided official syllabus when supplied,
 * inspecting both main chapters and nested H3/### sub-headings.
 */
export async function auditENotesGaps({
    headings = [],
    title = 'eNotes Module',
    examStandard = 'TNPSC / State PSC Competitive Exam',
    syllabusText = '',
    provider = 'nvidia',
}) {
    if (!Array.isArray(headings) || headings.length === 0) {
        throw new Error('Add topics before running Gap Audit.');
    }

    const cleanSyllabus = String(syllabusText || '').trim().slice(0, 6000);
    const syllabusGrounded = cleanSyllabus.length >= 20;

    const outlineSummary = headings.map((h, idx) => {
        const plain = stripHtmlTags(h.content || '');
        const subheadings = extractSubheadingLabels(h.content);
        return {
            index: idx,
            heading: h.heading,
            level: h.level || 'chapter',
            words: plain.split(/\s+/).filter(Boolean).length,
            takeaways: Array.isArray(h.keyTakeaways) ? h.keyTakeaways.length : 0,
            hasTable: /<table|\|.+\|/i.test(h.content || ''),
            subheadings,
            preview: plain.slice(0, 220),
        };
    });

    const groundingInstruction = syllabusGrounded
        ? `OFFICIAL UNIT SYLLABUS (PRIMARY GROUND TRUTH):
"""
${cleanSyllabus}
"""

TASK: Check EVERY topic, sub-topic, and clause mentioned in the OFFICIAL UNIT SYLLABUS above against CURRENT OUTLINE (checking both "heading" and nested "subheadings" + "preview").
1. Build "syllabusChecklist" covering each distinct topic/phrase from the official syllabus with exact status:
   - "covered": adequately present in the notes
   - "partial": mentioned briefly or missing important sub-concepts/tables/schemes
   - "missing": completely absent from CURRENT OUTLINE
2. Generate high-ROI "gaps" strictly prioritized by missing or partial official syllabus items (plus major thin/missing-table areas).`
        : `NO OFFICIAL SYLLABUS PROVIDED — audit using standard "${examStandard}" curriculum expectations for "${title}", inspecting both "heading" and nested "subheadings". Focus on missing foundational topics, thin chapters, and missing comparison tables.`;

    const prompt = `You are a Chief Exam Curriculum Auditor for "${title}" (${examStandard}).
${groundingInstruction}

CURRENT OUTLINE (${headings.length} entries):
${JSON.stringify(outlineSummary.slice(0, 60), null, 2)}

RETURN ACTIONABLE AUDIT JSON:
{
  "overallScore": 78,
  "strengths": ["1-line strength 1", "1-line strength 2"],
  "syllabusChecklist": [
    {
      "item": "Exact topic/clause from syllabus",
      "status": "covered" | "partial" | "missing",
      "matchedTopic": "Heading where covered, or 'Not found'"
    }
  ],
  "gaps": [
    {
      "severity": "high" | "medium",
      "type": "missing_topic" | "thin_content" | "missing_table",
      "targetTopicIndex": null,
      "title": "Short actionable gap title",
      "reason": "Reference exact syllabus requirement or why this matters for ${examStandard}",
      "suggestedHeading": "Proposed heading title",
      "draftTakeaways": ["Key exam point 1", "Key exam point 2", "Key exam point 3"],
      "draftContent": "Ready-to-insert Markdown notes (2-4 concise paragraphs or a crisp table + > [!HIGH-YIELD] callout, equations in $$...$$ / \\\\(...\\\\))"
    }
  ]
}

If no syllabus was provided, "syllabusChecklist" may be []. For "gaps", return the top 4-6 highest-ROI improvements (if "type" is "thin_content" or "missing_table" for an existing chapter, set "targetTopicIndex" to its index integer).`;

    const { parsed, provider: usedProvider } = await callAI({
        prompt,
        systemPrompt: 'You audit competitive exam study notes accurately against official syllabus documents and generate ready-to-insert gap fixes. Respond in strict valid JSON only.',
        provider,
        jsonMode: true,
    });

    return {
        audit: {
            syllabusGrounded,
            overallScore: Number(parsed?.overallScore) || 75,
            strengths: Array.isArray(parsed?.strengths) ? parsed.strengths : [],
            syllabusChecklist: Array.isArray(parsed?.syllabusChecklist) ? parsed.syllabusChecklist.slice(0, 30) : [],
            gaps: Array.isArray(parsed?.gaps) ? parsed.gaps.slice(0, 8) : [],
        },
        usedProvider,
    };
}
