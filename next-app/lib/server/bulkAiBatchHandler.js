import prisma from '@/lib/prisma';
import {
    callAI,
    cleanExplanationOptionAgnostic,
    extractImageUrlsFromHtml,
    looksLikeMissingImageRefusal
} from '@/lib/server/aiExamService';
import { formatQuestionHtml } from '@/lib/formatQuestionHtml';
import { balanceQuestionOptions } from '@/lib/server/aiOptionBalancerService';

export async function processBatchOfQuestions({ questionIds = [], mode = 'explanations_only', requestedProvider = 'nvidia' }) {
    if (!questionIds || questionIds.length === 0) {
        return { success: true, count: 0, results: [] };
    }

    // Fetch questions with options and subject
    const questions = await prisma.questions.findMany({
        where: { id: { in: questionIds.map(Number) } },
        include: {
            question_options: {
                orderBy: { option_label: 'asc' }
            },
            subjects: {
                select: { name: true }
            }
        }
    });

    if (questions.length === 0) {
        return { success: true, count: 0, results: [] };
    }

    // Option Balancer Mode: rewrites & balances incorrect options so all options have matching length & academic depth
    if (mode === 'balance_options') {
        const batchResults = [];
        for (const q of questions) {
            try {
                const balResult = await balanceQuestionOptions({
                    questionId: q.id,
                    apply: true,
                    provider: requestedProvider === 'groq' ? 'groq' : 'nvidia'
                });

                if (balResult.success) {
                    batchResults.push({
                        id: q.id,
                        question_id: q.id,
                        success: true,
                        rectified: true,
                        question_text: (q.question_text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140),
                        explanation_preview: `Anti-Guess Balanced: ${balResult.flawsDetected?.join(', ') || 'Length and phrasing equalized'}`,
                        summary: balResult.balancingStrategy
                    });
                } else {
                    batchResults.push({
                        id: q.id,
                        question_id: q.id,
                        success: false,
                        error: balResult.error
                    });
                }
            } catch (err) {
                batchResults.push({
                    id: q.id,
                    question_id: q.id,
                    success: false,
                    error: err.message
                });
            }
        }
        return {
            success: true,
            count: batchResults.filter(r => r.success).length,
            rectifiedCount: batchResults.filter(r => r.rectified).length,
            provider: requestedProvider,
            results: batchResults
        };
    }

    // Image-to-Text OCR Mode: transcribes image-based MCQ stems & options into clean editable text (preserving diagrams)
    if (mode === 'image_to_text') {
        const batchResults = [];
        let usedProvider = requestedProvider === 'anthropic' ? 'anthropic' : 'gemini';

        for (const q of questions) {
            const qImgUrls = extractImageUrlsFromHtml(q.question_text, 3);
            const optImgsList = (q.question_options || []).map((opt) => ({
                id: opt.id,
                label: (opt.option_label || '').toLowerCase(),
                origText: opt.option_text || '',
                urls: extractImageUrlsFromHtml(opt.option_text, 2),
            }));

            const imageUrls = [];
            qImgUrls.forEach((url, idx) => {
                imageUrls.push({ label: `[Question Image ${idx + 1}]`, url });
            });
            optImgsList.forEach((o) => {
                o.urls.forEach((url) => {
                    imageUrls.push({ label: `[Option ${o.label.toUpperCase()} Image]`, url });
                });
            });

            if (imageUrls.length === 0) {
                batchResults.push({
                    id: q.id,
                    question_id: q.id,
                    success: true,
                    rectified: false,
                    question_text: (q.question_text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140),
                    explanation_preview: 'No images found — skipped',
                    summary: 'No images found'
                });
                continue;
            }

            const ocrPrompt = `Transcribe the MCQ Question Image(s) and Option Image(s) accurately into clean editable text.

EXISTING TEXT CONTEXT:
Question HTML: ${q.question_text || ''}
Options: ${JSON.stringify(optImgsList.map(o => ({ label: o.label, text: o.origText })))}

STRICT RULES:
1. Transcribe every word, number, symbol, and formula accurately.
2. If the image is bilingual (e.g., English + Telugu / Tamil / Hindi), preserve BOTH languages cleanly:
   - In "question_text": put English first, then "<br/>", then the regional language text (e.g., Telugu).
   - In each option's "text": put "English / RegionalLanguage" (or single language if monolingual).
3. Use KaTeX LaTeX delimiters \\(...\\) for math formulas/superscripts/subscripts where helpful.
4. Set "question_has_diagram": true ONLY if the question image contains a non-text figure (bar chart, graph, geometry diagram, map, Venn diagram, circuit, visual puzzle). If it is only text/tables/equations, set "question_has_diagram": false.
5. Set "has_diagram": true on an option ONLY if that option is a visual figure/symbol rather than readable text.
6. Return valid JSON ONLY matching this schema:
{
  "question_text": "string",
  "question_has_diagram": boolean,
  "options": [
    { "label": "a", "text": "string", "has_diagram": boolean },
    { "label": "b", "text": "string", "has_diagram": boolean },
    { "label": "c", "text": "string", "has_diagram": boolean },
    { "label": "d", "text": "string", "has_diagram": boolean }
  ]
}`;

            try {
                const { parsed, provider } = await callAI({
                    prompt: ocrPrompt,
                    systemPrompt: 'You are an expert multilingual academic OCR transcriber (English, Telugu, Tamil, Hindi, Mathematics). Output strictly valid JSON.',
                    provider: usedProvider,
                    jsonMode: true,
                    imageUrls,
                    requireVision: true,
                    timeoutMs: 30000,
                });
                usedProvider = provider || usedProvider;

                const usedVision = /^(gemini|anthropic)/i.test(usedProvider);
                if (!usedVision || !parsed || looksLikeMissingImageRefusal(parsed.question_text || '')) {
                    batchResults.push({
                        id: q.id,
                        question_id: q.id,
                        success: false,
                        rectified: false,
                        summary: !usedVision
                            ? `Skipped: Provider ${usedProvider} does not support vision`
                            : 'AI could not read images cleanly'
                    });
                    continue;
                }

                // Preserve original diagrams if question_has_diagram is true
                let newQuestionHtml = (parsed.question_text || '').trim();
                if (parsed.question_has_diagram && qImgUrls.length > 0) {
                    const originalImgsHtml = qImgUrls.map(u => `<p><img src="${u}" alt="Question Diagram" class="max-h-72 my-2 rounded border" /></p>`).join('');
                    if (!newQuestionHtml.includes(qImgUrls[0])) {
                        newQuestionHtml = `${newQuestionHtml}<br/>${originalImgsHtml}`;
                    }
                }
                const safeQuestionHtml = formatQuestionHtml(newQuestionHtml || q.question_text);

                // Update question text in DB
                await prisma.questions.update({
                    where: { id: q.id },
                    data: { question_text: safeQuestionHtml }
                });

                // Update options
                const parsedOptions = Array.isArray(parsed.options) ? parsed.options : [];
                const parsedOptMap = new Map();
                parsedOptions.forEach(po => {
                    if (po?.label) parsedOptMap.set(String(po.label).toLowerCase().trim(), po);
                });

                for (const opt of q.question_options) {
                    const po = parsedOptMap.get((opt.option_label || '').toLowerCase().trim());
                    if (po && po.text) {
                        let newOptText = String(po.text).trim();
                        const origOptImgs = optImgsList.find(o => o.id === opt.id)?.urls || [];
                        if (po.has_diagram && origOptImgs.length > 0 && !newOptText.includes(origOptImgs[0])) {
                            const origOptImgsHtml = origOptImgs.map(u => `<img src="${u}" alt="Option Diagram" class="inline-block max-h-32 my-1 rounded border" />`).join(' ');
                            newOptText = `${newOptText} ${origOptImgsHtml}`.trim();
                        }
                        await prisma.question_options.update({
                            where: { id: opt.id },
                            data: { option_text: newOptText }
                        });
                    }
                }

                batchResults.push({
                    id: q.id,
                    question_id: q.id,
                    success: true,
                    rectified: true,
                    question_text: safeQuestionHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140),
                    explanation_preview: 'Transcribed text from images (diagrams preserved)',
                    summary: 'Converted image to editable text'
                });
            } catch (err) {
                console.error(`OCR failed for Q ${q.id}:`, err);
                batchResults.push({
                    id: q.id,
                    question_id: q.id,
                    success: false,
                    rectified: false,
                    summary: `OCR failed: ${err.message}`
                });
            }
        }

        return {
            success: true,
            provider: usedProvider,
            count: batchResults.filter(r => r.success).length,
            results: batchResults
        };
    }

    // Format Questions Mode (Pure HTML layout cleanup: match-the-following tables, assertion/reason, statement lists)
    if (mode === 'format_questions') {
        const batchResults = [];
        const aiFallbackQuestions = [];

        for (const q of questions) {
            const raw = q.question_text || '';
            const formatted = formatQuestionHtml(raw);
            const changed = formatted !== raw;

            if (changed) {
                await prisma.questions.update({
                    where: { id: q.id },
                    data: { question_text: formatted }
                });
                batchResults.push({
                    id: q.id,
                    question_id: q.id,
                    success: true,
                    rectified: true,
                    question_text: formatted.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140),
                    explanation_preview: 'Formatted layout (Match Table / A-R / Statements)',
                    summary: 'Formatted question layout'
                });
            } else {
                const looksSpecial = /(?:match|பொருத்துக|జతపరచుము|assertion|கூற்று|ప్రకటన|list\s*[-–—]?\s*[i1]|statement\s*[-–—]?\s*[i1]|\([i|a|1]\))/i.test(raw);
                if (looksSpecial) {
                    aiFallbackQuestions.push(q);
                } else {
                    batchResults.push({
                        id: q.id,
                        question_id: q.id,
                        success: true,
                        rectified: false,
                        summary: 'Already cleanly formatted'
                    });
                }
            }
        }

        let usedProvider = 'deterministic';
        if (aiFallbackQuestions.length > 0) {
            const formatPayload = aiFallbackQuestions.map(q => ({
                id: q.id,
                question_text: q.question_text || ''
            }));
            const formatPrompt = `You are a competitive-exam HTML question formatter.
Reformat ONLY the HTML structure of these questions cleanly for readability without changing factual meaning, mathematical expressions, or bilingual text (preserve English, Tamil, Telugu text verbatim!).

INPUT BATCH:
${JSON.stringify(formatPayload, null, 2)}

RULES:
1. MATCH THE FOLLOWING / LIST-I & LIST-II / PAIRS:
   Convert into a clean 2-column HTML table:
   <p class="q-match-lead"><strong>[Lead prompt]</strong></p>
   <table class="q-match-table"><thead><tr><th>List - I</th><th>List - II</th></tr></thead><tbody><tr><td>(a) ...</td><td>1. ...</td></tr></tbody></table>
   (Preserve Tamil/Telugu column titles if bilingual, and output separate <p> + <table> for each language.)
2. ASSERTION & REASON:
   Put optional intro line in <p class="q-prompt"><strong>...</strong></p>, then separate Assertion and Reason:
   <div class="q-ar-group"><p class="q-ar-item q-ar-assertion"><strong>Assertion [A]:</strong> ...</p><p class="q-ar-item q-ar-reason"><strong>Reason [R]:</strong> ...</p></div>
   (Same for கூற்று / காரணம் or ప్రకటన / కారణం.)
3. STATEMENTS ((i)/(ii)/(iii), (1)/(2)/(3), Statement I/II):
   Put intro stem in <p class="q-stmt-lead"><strong>...</strong></p>, each statement in its own <p class="q-stmt-item"><strong class="q-stmt-marker">(i)</strong> ...</p> inside <div class="q-stmt-list">...</div>, and any closing prompt ("Which of the above...") in <p class="q-trailing-prompt"><strong>...</strong></p>.
4. Standard normal single-paragraph MCQs that do not fit these types: return the exact original question_text unchanged.

OUTPUT JSON ONLY:
{ "results": [{ "id": number, "question_text": "formatted HTML string" }] }`;

            try {
                const { parsed, provider: aiProvider } = await callAI({
                    prompt: formatPrompt,
                    systemPrompt: 'You reformat exam question HTML cleanly while preserving all text, languages, and LaTeX math verbatim. Output strict JSON.',
                    provider: requestedProvider || 'nvidia',
                    jsonMode: true
                });
                usedProvider = aiProvider || requestedProvider || 'nvidia';
                const aiArr = Array.isArray(parsed) ? parsed : (parsed?.results || []);
                const aiMap = new Map(aiArr.filter(x => x?.id).map(x => [Number(x.id), x]));

                for (const q of aiFallbackQuestions) {
                    const item = aiMap.get(q.id);
                    const candidate = item?.question_text ? formatQuestionHtml(item.question_text) : q.question_text;
                    const changed = Boolean(candidate && candidate !== q.question_text);
                    if (changed) {
                        await prisma.questions.update({
                            where: { id: q.id },
                            data: { question_text: candidate }
                        });
                    }
                    batchResults.push({
                        id: q.id,
                        question_id: q.id,
                        success: true,
                        rectified: changed,
                        question_text: candidate.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140),
                        explanation_preview: changed ? 'Formatted with structured HTML layout' : 'No change needed',
                        summary: changed ? 'Formatted question layout' : 'Unchanged'
                    });
                }
            } catch (aiErr) {
                for (const q of aiFallbackQuestions) {
                    batchResults.push({
                        id: q.id,
                        question_id: q.id,
                        success: true,
                        rectified: false,
                        summary: `Skipped AI polish: ${aiErr.message}`
                    });
                }
            }
        }

        return {
            success: true,
            provider: usedProvider,
            count: batchResults.filter(r => r.success).length,
            results: batchResults
        };
    }

    const batchImageUrls = [];
    // Prepare prompt payload for batch
    const batchPayload = questions.map(q => {
        const imgs = extractImageUrlsFromHtml(q.question_text, 2);
        imgs.forEach((url, idx) => {
            batchImageUrls.push({
                label: `[Image ${idx + 1} for Question ID ${q.id}]`,
                url
            });
        });
        const correctOpt = q.question_options.find(o => o.is_correct);
        return {
            id: q.id,
            question_text: q.question_text || '',
            subject: q.subjects?.name || 'General',
            options: q.question_options.map(o => ({
                label: o.option_label,
                text: o.option_text,
                is_correct: o.is_correct
            })),
            known_correct_label: correctOpt?.option_label || null,
            existing_explanation: q.explanation || ''
        };
    });

    const prompt = `You are an expert exam auditor, educator, and subject-matter specialist.
Your task is to generate clear, academically sound, step-by-step explanations for the following batch of ${questions.length} multiple-choice questions.

INPUT QUESTIONS BATCH:
${JSON.stringify(batchPayload, null, 2)}

MODE: ${mode === 'full_rectify' ? 'FULL RECTIFY & EXPLANATION' : 'EXPLANATIONS ONLY'}

LANGUAGE INSTRUCTION (MANDATORY & STRICT):
- IF A QUESTION IS IN TAMIL ONLY (e.g. Tamil Eligibility Test, Tamil grammar, literature, or question text is purely in Tamil):
  * The explanation MUST BE WRITTEN ENTIRELY IN TAMIL (தமிழ் மொழியில் மட்டுமே விளக்கம் அமைய வேண்டும்).
  * NEVER write the explanation in English for Tamil language/grammar questions!
  * Use Tamil headings: <p><strong>விளக்கம்:</strong><br/>...</p>
  * Explain why the correct option is right in clear, grammatically sound Tamil.
- IF A QUESTION IS IN TELUGU ONLY:
  * The explanation MUST BE WRITTEN ENTIRELY IN TELUGU (తెలుగులోనే వివరణ ఉండాలి).
  * Use Telugu headings: <p><strong>వివరణ:</strong><br/>...</p>
- IF A QUESTION IS BILINGUAL (English + Tamil or English + Telugu):
  * Provide the explanation with LaTeX formulas and step-by-step reasoning in English and Tamil/Telugu as appropriate.
- IF A QUESTION IS IN ENGLISH ONLY:
  * Write the explanation in English.

FORMATTING & ACADEMIC RULES:
1. MATHEMATICAL FORMULAS & FORMATTING:
   - Use standard LaTeX math notation rendered by KaTeX:
     * $$...$$ for block / display equations on their own lines.
     * \\(...\\) for inline math variables, symbols, and units (e.g. \\(A_1 = 12\\text{ m}^2\\), \\(L = 300\\text{ m}\\)).
   - Use standard HTML tags for layout: <p>, <strong>, <br/>, <ul>, <li>.
   - NEVER collapse multi-step calculations into a single run-on sentence.

2. EXPLANATION STRUCTURE:
   - For numerical / calculation problems:
     <p><strong>Formula:</strong><br/>$$[Display LaTeX Formula]$$</p>
     <p><strong>Given Data:</strong><br/>\\(variable_1 = value_1\\), \\(variable_2 = value_2\\)...</p>
     <p><strong>Calculation Steps:</strong><br/>Step-by-step substitution and arithmetic leading directly to the answer.<br/>$$[Step Calculation]$$</p>
     <p><strong>Result:</strong><br/>Final answer with units.</p>
   - For conceptual / theoretical problems:
     Provide a clear, authoritative explanation detailing the governing engineering principle, standard codes/definitions, and why the correct answer is true.
   - NEVER refer to option letters in explanations (do NOT say "Option A is correct", "Hence (c) is right"). Explain the principles and values directly.

${mode === 'full_rectify' ? `
3. FULL RECTIFY & QUESTION FORMATTING RULES:
   - Fix OCR typos and formatting in question_text while preserving ALL bilingual content (English + Tamil/Telugu) verbatim.
   - MATCH THE FOLLOWING: Format pairs or List-I / List-II items into a clean 2-column HTML table (<table class="q-match-table"><thead><tr><th>List - I</th><th>List - II</th></tr></thead><tbody>...</tbody></table>), with separate lead <p> + <table> for each language.
   - ASSERTION & REASON: Separate Assertion [A] and Reason [R] cleanly into <div class="q-ar-group"><p class="q-ar-item q-ar-assertion"><strong>Assertion [A]:</strong> ...</p><p class="q-ar-item q-ar-reason"><strong>Reason [R]:</strong> ...</p></div>.
   - STATEMENTS: Separate lead-in prompt, individual statements ((i), (ii), Statement I/II) inside <div class="q-stmt-list"><p class="q-stmt-item">...</p></div>, and closing prompt onto clean lines.
   - If a question has attached images, inspect them directly. Transcribe purely text/table/list screenshots into clean HTML, or keep the original <img ...> tag intact for diagrams/charts/circuits. NEVER output placeholder messages like "question text is missing" or "image could not be transcribed".
   - Ensure the correct option is verified and accurate.
   - Return rectified question_text and verified correct_label ('a', 'b', 'c', or 'd').
` : ''}

OUTPUT FORMAT:
Return valid JSON ONLY as a single object with a "results" array matching this exact structure:
{
  "results": [
    {
      "id": number,
      "explanation": "string containing rich HTML and KaTeX LaTeX math",
      "correct_label": "a" | "b" | "c" | "d",
      ${mode === 'full_rectify' ? '"rectified_question_text": "string",' : ''}
      "summary": "Brief 1-sentence note of what was explained or rectified"
    }
  ]
}
IMPORTANT:
- Escape all backslashes in LaTeX formulas (e.g. \\\\frac, \\\\sqrt, \\\\theta, \\\\text) so the JSON is strictly valid.
- Do NOT insert unescaped raw newlines inside string values.`;

    const { parsed, provider: usedProvider } = await callAI({
        prompt,
        systemPrompt: 'You are an expert engineering exam auditor and educator. Output strictly a valid JSON object with a results array matching the schema.',
        provider: batchImageUrls.length > 0 ? 'anthropic' : (requestedProvider || 'nvidia'),
        jsonMode: true,
        imageUrls: batchImageUrls.slice(0, 10)
    });

    const resultsArray = Array.isArray(parsed) ? parsed : (parsed?.results || parsed?.questions || []);
    const resultMap = new Map();
    resultsArray.forEach(item => {
        if (item?.id) {
            resultMap.set(Number(item.id), item);
        }
    });

    // Update database for each question
    const updatePromises = questions.map(async (q) => {
        const aiResult = resultMap.get(q.id);
        if (!aiResult || !aiResult.explanation || looksLikeMissingImageRefusal(aiResult.explanation)) {
            return { id: q.id, success: false, error: 'AI could not read question content or returned no valid explanation' };
        }

        const cleanedExp = cleanExplanationOptionAgnostic(aiResult.explanation);
        const rawRectifiedText = (aiResult.rectified_question_text && !looksLikeMissingImageRefusal(aiResult.rectified_question_text))
            ? aiResult.rectified_question_text
            : q.question_text;
        const safeRectifiedText = formatQuestionHtml(rawRectifiedText);

        if (mode === 'full_rectify') {
            // Update question text and explanation
            await prisma.questions.update({
                where: { id: q.id },
                data: {
                    question_text: safeRectifiedText,
                    explanation: cleanedExp
                }
            });

            // Update option correct flags if correct_label was provided
            if (aiResult.correct_label) {
                const targetLabel = aiResult.correct_label.toLowerCase().trim();
                for (const opt of q.question_options) {
                    const shouldBeCorrect = opt.option_label.toLowerCase().trim() === targetLabel;
                    if (opt.is_correct !== shouldBeCorrect) {
                        await prisma.question_options.update({
                            where: { id: opt.id },
                            data: { is_correct: shouldBeCorrect }
                        });
                    }
                }
            }
        } else {
            // Explanations only mode
            await prisma.questions.update({
                where: { id: q.id },
                data: {
                    explanation: cleanedExp
                }
            });
        }

        return {
            id: q.id,
            success: true,
            summary: aiResult.summary || 'Explanation generated'
        };
    });

    const batchResults = await Promise.all(updatePromises);

    return {
        success: true,
        provider: usedProvider,
        count: batchResults.filter(r => r.success).length,
        results: batchResults
    };
}
