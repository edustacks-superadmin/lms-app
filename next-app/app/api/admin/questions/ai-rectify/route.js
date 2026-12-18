import { NextResponse } from 'next/server.js';
import {
    callAI,
    extractImageUrlsFromHtml,
    looksLikeMissingImageRefusal
} from '@/lib/server/aiExamService';
import { formatQuestionHtml } from '@/lib/formatQuestionHtml';
import { normalizeStructuredExplanationHtml } from '@/lib/explanationFormatter';
import { isNatQuestion } from '@/utils/natEvaluator';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const DATA_IMAGE_URI_REGEX = /data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=\s]+/gi;

const BILINGUAL_SCRIPTS = [
    { name: 'Telugu', regex: /[\u0C00-\u0C7F]/ },
    { name: 'Tamil', regex: /[\u0B80-\u0BFF]/ },
    { name: 'Hindi', regex: /[\u0900-\u097F]/ },
];

function detectBilingualOptionLanguage(options = []) {
    const combined = (options || []).map((o) => o?.option_text || '').join('\n');
    return BILINGUAL_SCRIPTS.find((lang) => lang.regex.test(combined)) || null;
}

async function ensureBilingualOptionsPreserved({ originalOptions, rectifiedOptions, lang }) {
    if (!lang || !Array.isArray(rectifiedOptions) || rectifiedOptions.length === 0) {
        return rectifiedOptions;
    }

    const needsRepair = rectifiedOptions.some((opt) => {
        const text = opt?.option_text || '';
        return /[a-zA-Z]/.test(text) && !lang.regex.test(text);
    });
    if (!needsRepair) return rectifiedOptions;

    try {
        const repairPrompt = `The original MCQ options are bilingual (English + ${lang.name}), separated like "<English> / <${lang.name}>".
One or more rectified options lost their ${lang.name} translation. Restore the bilingual format for EVERY option while preserving the exact English meaning and correctness of the rectified options.
Where a rectified option matches or slightly corrects an original option, reuse/fix the original ${lang.name} translation accurately. Keep option_label and is_correct unchanged.

ORIGINAL OPTIONS:
${JSON.stringify((originalOptions || []).map((o, idx) => ({
            option_label: o?.option_label || String.fromCharCode(97 + idx),
            option_text: o?.option_text || '',
        })), null, 2)}

RECTIFIED OPTIONS TO MAKE BILINGUAL:
${JSON.stringify(rectifiedOptions, null, 2)}

Return ONLY valid JSON:
{
  "options": [
    { "option_label": "a", "option_text": "<English> / <${lang.name}>", "is_correct": boolean }
  ]
}`;

        const { parsed } = await callAI({
            prompt: repairPrompt,
            systemPrompt: `You are a precise bilingual (${lang.name} + English) academic exam translator. Output valid JSON only.`,
            provider: 'groq',
            jsonMode: true,
            timeoutMs: 8000,
        });

        if (Array.isArray(parsed?.options) && parsed.options.length === rectifiedOptions.length) {
            return rectifiedOptions.map((origRect, idx) => {
                const candidate = parsed.options[idx];
                const repairedText = candidate?.option_text;
                return {
                    ...origRect,
                    option_text: repairedText && lang.regex.test(repairedText) ? repairedText : origRect.option_text,
                };
            });
        }
    } catch (repairErr) {
        console.warn('Bilingual option repair skipped:', repairErr?.message || repairErr);
    }

    return rectifiedOptions;
}

function createImagePlaceholderRegistry() {
    const uriToToken = new Map();
    const tokenToUri = new Map();
    let counter = 0;

    const strip = (text) => {
        if (!text || typeof text !== 'string') return text || '';
        return text.replace(DATA_IMAGE_URI_REGEX, (match) => {
            const compact = match.replace(/\s+/g, '');
            let token = uriToToken.get(compact);
            if (!token) {
                token = `[[IMG_${counter++}]]`;
                uriToToken.set(compact, token);
                tokenToUri.set(token, compact);
            }
            return token;
        });
    };

    const restore = (text) => {
        if (!text || typeof text !== 'string' || tokenToUri.size === 0) return text;
        let out = text;
        for (const [token, uri] of tokenToUri.entries()) {
            if (out.includes(token)) {
                out = out.split(token).join(uri);
            }
        }
        return out;
    };

    return { strip, restore, tokenToUri };
}

function normalizeMathSpacing(html) {
    if (!html || typeof html !== 'string') return html;

    const mathBlockRe = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\))/g;
    let out = '';
    let lastIndex = 0;
    let match;

    while ((match = mathBlockRe.exec(html)) !== null) {
        let before = html.slice(lastIndex, match.index);
        const math = match[0];

        // Replace literal "\n" outside math (e.g. "$$\nis") with a space
        before = before.replace(/\\n(?![a-zA-Z]*\{)/g, ' ');

        // Ensure space after previous math block if followed by a word character
        if (lastIndex > 0 && /^[a-zA-Z0-9\u0B80-\u0BFF\u0C00-\u0C7F\u0900-\u097F]/.test(before)) {
            before = ' ' + before;
        }

        // Ensure space before current math block if preceded by a word character or %
        if (/[a-zA-Z0-9\u0B80-\u0BFF\u0C00-\u0C7F\u0900-\u097F%]$/.test(before)) {
            before += ' ';
        }

        out += before + math;
        lastIndex = mathBlockRe.lastIndex;
    }

    let tail = html.slice(lastIndex);
    tail = tail.replace(/\\n(?![a-zA-Z]*\{)/g, ' ');
    if (lastIndex > 0 && /^[a-zA-Z0-9\u0B80-\u0BFF\u0C00-\u0C7F\u0900-\u097F]/.test(tail)) {
        tail = ' ' + tail;
    }
    out += tail;

    return out;
}

export async function POST(request) {
    try {
        const body = await request.json();
        const { question_text, question_type, subject, options = [], explanation, answer, natExact, natMin, natMax, natMode } = body;
        const isNat = isNatQuestion({ question_type });

        if (!question_text && (!options || options.length === 0) && !isNat) {
            return NextResponse.json(
                { error: 'Question text is required.' },
                { status: 400 }
            );
        }

        const questionImageUrls = extractImageUrlsFromHtml(question_text);
        const optionImageUrls = (options || []).flatMap((opt) => extractImageUrlsFromHtml(opt?.option_text));
        const imageUrls = Array.from(new Set([...questionImageUrls, ...optionImageUrls])).slice(0, 5);

        const imgRegistry = createImagePlaceholderRegistry();
        const bilingualOptionLang = detectBilingualOptionLanguage(options);
        const currentNatAnswer = (answer || '').toString().trim() || (natMode === 'range' ? `${natMin} to ${natMax}` : (natExact || '')).toString().trim();

        const inputPayload = {
            question_text: imgRegistry.strip(question_text || ''),
            question_type: question_type || (isNat ? 'NAT' : 'MCQ, Single Correct Question'),
            is_nat: isNat,
            subject: subject || 'General',
            options: isNat ? [] : (options || []).map((opt, idx) => ({
                label: opt.option_label || String.fromCharCode(97 + idx),
                text: imgRegistry.strip(opt.option_text || ''),
                is_correct: Boolean(opt.is_correct)
            })),
            ...(isNat ? { current_nat_answer: currentNatAnswer } : {}),
            explanation: imgRegistry.strip(explanation || '')
        };

        const prompt = isNat ? `You are an expert exam auditor and subject-matter specialist in engineering and sciences (Civil, Mechanical, Electrical, Architecture, Surveying, Mathematics).
Your task is to analyze, audit, and rectify the following Numerical Answer Type (NAT) question (e.g. from GATE examinations).

CONTEXT & INPUT:
${JSON.stringify(inputPayload, null, 2)}

CRITICAL NAT QUESTION AUDIT & RECTIFICATION RULES:
1. STRICTLY NO MULTIPLE-CHOICE OPTIONS:
   - This is a Numerical Answer Type (NAT) question where candidates type a numerical value directly into a blank box.
   - NAT questions DO NOT HAVE options (A, B, C, D).
   - NEVER generate options (a, b, c, d)! The "options" array in your JSON output MUST BE EMPTY: []!
   - NEVER report "Options were empty: generated four options" as an issue. Empty options are intended and correct for NAT questions.

2. CORRECT NUMERICAL ANSWER (NAT):
   - Solve the numerical problem rigorously from first principles.
   - Calculate the exact correct numerical value (e.g. 3.03) or acceptable inclusive range (e.g. "3.00 to 3.06" or "78 to 82").
   - Output the answer in "nat_answer" (e.g. "3.03" or "78 to 82").
   - Keep "correct_answer" as null.

3. MATHEMATICAL FORMULAS & FORMATTING:
   - The platform renders math using KaTeX and standard HTML (<p>, <br/>, <strong>, <ul>, <li>).
   - Use standard LaTeX math delimiters:
     * $$...$$ for block / display equations on their own lines.
     * \\(...\\) for inline math variables, expressions, and units (e.g. \\(y_1 = 2.0\\text{ m}\\), \\(Q = 10\\text{ m}^3/\\text{s}\\)).
   - NEVER strip LaTeX formulas into flat, unreadable plain text!
   - Every section header, display formula, and calculation step MUST be in its own separate <p> block.
   - UNITS & SYMBOLS: Write compound units using standard KaTeX: \text{t}\cdot\text{m}, \text{kN}\cdot\text{m}, \text{N}\cdot\text{m}. NEVER concatenate \cdotp directly with unit letters (do NOT write \cdotpm or \cdotp m). Always use \cdot\text{m} or \cdot \text{m}.

4. EXPLANATION STRUCTURE FOR NUMERICAL PROBLEMS:
   - Explanations MUST strictly follow this multi-line structured format:
     <p><strong>Formula:</strong></p>
     <p>$$...$$</p>
     <p><strong>Given Data:</strong></p>
     <p>\\(Q_1 = 10\\text{ m}^3/\\text{s}\\), \\(y_1 = 2.0\\text{ m}\\)...</p>
     <p><strong>Calculation Steps:</strong></p>
     <p>Step-by-step rigorous derivation...</p>
     <p><strong>Result:</strong></p>
     <p>The flow depth is \\(3.03\\text{ m}\\).</p>
   - NEVER mention option letters ("Option A", "(b)", etc.).

5. QUESTION TEXT:
   - Fix typos, OCR scanning glitches, and grammatical errors.
   - Preserve standard LaTeX notation for variables, equations, and units (e.g. \\(10\\text{ m}^3/\\text{s}\\)).
   - Preserve any diagram <img ...> tags.

6. ISSUES IDENTIFIED:
   - Report only GENUINE issues found (e.g. "Formatted question text and discharge equation into KaTeX", "Added multi-line step-by-step Manning derivation", "Corrected rounding of numerical answer").
   - NEVER report "Options were empty" or "Generated options".

OUTPUT FORMAT (STRICT JSON ONLY):
{
  "has_issues": boolean,
  "issues": ["string"],
  "rectified": {
    "question_text": "string",
    "options": [],
    "nat_answer": "string",
    "correct_answer": null,
    "explanation": "string"
  }
}` : `You are an expert exam auditor and subject-matter specialist in engineering and sciences (Civil, Mechanical, Electrical, Architecture, Surveying, Mathematics).
Your task is to analyze, audit, and rectify the following multiple-choice question.

CONTEXT & INPUT:
${JSON.stringify(inputPayload, null, 2)}

AUDIT & RECTIFICATION RULES:
1. MATHEMATICAL FORMULAS & FORMATTING:
   - The platform renders math using KaTeX and standard HTML (<p>, <br/>, <strong>, <ul>, <li>).
   - Use standard LaTeX math delimiters:
     * $$...$$ for block / display equations on their own lines.
     * \\(...\\) for inline math variables, expressions, and units (e.g. \\(A_1 = 12\\text{ m}^2\\), \\(L = 300\\text{ m}\\)).
   - NEVER strip LaTeX formulas into flat, unreadable plain text!
   - NEVER collapse multi-step calculations into a single continuous sentence or run-on paragraph!
   - Every section header, display formula, and calculation step MUST be in its own separate <p> block.
   - UNITS & SYMBOLS: Write compound units using standard KaTeX: \text{t}\cdot\text{m}, \text{kN}\cdot\text{m}, \text{N}\cdot\text{m}. NEVER concatenate \cdotp directly with unit letters (do NOT write \cdotpm or \cdotp m). Always use \cdot\text{m} or \cdot \text{m}.

2. EXPLANATION STRUCTURE FOR NUMERICAL / CALCULATION PROBLEMS:
   - Explanations for problem-solving or numerical questions MUST strictly follow this multi-line structured format:
     <p><strong>Formula:</strong></p>
     <p>$$\\Delta E = \\frac{(y_{2}-y_{1})^{3}}{4\\,y_{1}\\,y_{2}}$$</p>
     <p><strong>Given Data:</strong></p>
     <p>\\(y_{1}=0.25\\text{ m}\\), \\(y_{2}=1.25\\text{ m}\\)</p>
     <p><strong>Calculation Steps:</strong></p>
     <p>\\(\\Delta y = y_{2}-y_{1}=1.25-0.25=1.00\\text{ m}\\)</p>
     <p>Numerator: \\((\\Delta y)^{3}= (1.00)^{3}=1.00\\)</p>
     <p>Denominator: \\(4\\,y_{1}\\,y_{2}=4\\times0.25\\times1.25=1.25\\)</p>
     <p>$$\\Delta E = \\frac{1.00}{1.25}=0.80\\text{ m}$$</p>
     <p><strong>Result:</strong></p>
     <p>The specific energy loss across the hydraulic jump is \\(0.80\\text{ m}\\).</p>
   - If the existing explanation already has good, accurate LaTeX and clear formatting, PRESERVE IT and only correct genuine errors. Do not degrade beautiful multi-line math into plain-text sentences.
   - For conceptual / theory questions: Provide a multi-line structured explanation with <p><strong>Governing Formula:</strong></p>, <p><strong>Key Principles:</strong></p> (1., 2., 3. on separate <p> lines), and <p><strong>Conclusion:</strong></p>. NEVER lump theory into one huge run-on paragraph.
   - NEVER mention option letters (do NOT say "Option A is correct", "Hence (b) is right", etc.). Explain the principles, formulas, and calculations directly.

3. QUESTION TEXT & STRUCTURAL FORMATTING:
   - Fix typos, OCR scanning glitches, and grammatical errors.
   - Preserve standard LaTeX notation for variables, equations, and units (e.g. \\(12\\text{ m}^2\\)).
   - CRITICAL BILINGUAL QUESTION RULE:
     * If the question has two languages (English + Tamil or English + Telugu or English + Hindi), KEEP BOTH LANGUAGES COMPLETELY INTACT.
     * The English question MUST be enclosed in its own <p><strong>...</strong></p> block.
     * The Regional Language (Tamil / Telugu / Hindi) question MUST be in its own separate, distinct <p style="margin-top: 8px; color: #374151;">...</p> block.
     * NEVER glue or append the regional language text to the last line or item of the English question!
     * If the question lists items ((1), (2), (3), (4) or Statement I, II, etc.), keep each item on its OWN line separated by <br/> or distinct paragraphs in BOTH languages!
   - MATCH THE FOLLOWING: Format pairs or List-I / List-II items as a clean 2-column HTML comparison table:
     <p class="q-match-lead"><strong>Match the following:</strong></p>
     <table class="q-match-table"><thead><tr><th>List - I</th><th>List - II</th></tr></thead><tbody><tr><td>(a) Item 1</td><td>1. Value 1</td></tr></tbody></table>
   - ASSERTION & REASON: Put any intro stem in <p class="q-prompt"><strong>...</strong></p>, then separate Assertion and Reason cleanly onto distinct lines:
     <div class="q-ar-group"><p class="q-ar-item q-ar-assertion"><strong>Assertion [A]:</strong> ...</p><p class="q-ar-item q-ar-reason"><strong>Reason [R]:</strong> ...</p></div>
   - STATEMENT-BASED & COMBINATORIAL QUESTIONS (CRITICAL MANDATORY PRESERVATION):
     * NEVER DELETE, STRIP, OR TRUNCATE listed statements, conditions, items, or premises (labeled a., b., c., d. or (a), (b), (c), (d) or 1., 2., 3., 4. or (i), (ii), (iii), (iv) or Statement 1, Statement 2) from question_text!
     * When options refer to statements (e.g. "both a and d", "only 1 and 3", "a, b and c", "both b and c"), these statements are the entire foundation of the question. Stripping them destroys the question!
     * Instead of removing them, format them cleanly: Put the introductory question stem in <p class="q-stmt-lead"><strong>...</strong></p>, each statement in its own <p class="q-stmt-item"><strong class="q-stmt-marker">a.</strong> Statement text...</p> inside <div class="q-stmt-list">...</div>, and any closing prompt ("The correct answer is:" / "Which of the above is/are correct?") in <p class="q-trailing-prompt"><strong>...</strong></p>.
   - IMAGES & DIAGRAMS:
     * If question/option images are attached to this request, read and analyze the attached image(s) carefully.
     * Note: Large base64 image sources are represented as placeholder tokens like [[IMG_0]] inside <img src="[[IMG_0]]"> tags in the JSON input above.
     * If the image is purely scanned text, matching lists, equations, or a table (without a visual diagram/figure/circuit/graph needed to answer), transcribe it faithfully into clean HTML (<p>, <table>, <thead>, <tbody>, <tr>, <th>, <td>) and KaTeX LaTeX.
     * If the image contains a geometric diagram, figure, chart, map, or circuit that the student must view (or if you cannot inspect the image pixels), PRESERVE the exact <img src="[[IMG_0]]" ...> HTML tag verbatim inside rectified.question_text alongside any cleaned text.
     * NEVER replace question_text with a placeholder or refusal message such as "The question image could not be transcribed" or "Please provide the text".

4. OPTIONS:
   - COMPETITIVE EXAM CONCISENESS RULE (MANDATORY): Multiple-choice options in competitive examinations (GATE, ESE, SSC JE, State PSCs, TNPSC) MUST be CRISP, DIRECT, and CONCISE: typically 1 to 5 words (or single numbers/formulas/short phrases).
   - NEVER embed definitions, explanatory clauses (e.g. ", the process of...", ", which is used for...", ", as this depth is sufficient..."), or answer rationales into the options!
   - If options currently have definitions or descriptive padding attached, STRIP THEM immediately to the pure technical term/value (e.g. "Eave", "Ridge", "Valley", "Hip", "300 mm", "Masonry", "Pointing", "Plastering", "Curing"). All definitions and explanations belong exclusively in the explanation field.
   - Identify if there are DUPLICATE, identical, or nonsensical options.
   - If options are duplicated or missing proper distractors, YOU MUST GENERATE 4 DISTINCT, PLAUSIBLE, AND CONCEPTUALLY SOUND OPTIONS (a, b, c, d).
   - CRITICAL BILINGUAL OPTIONS RULE:${bilingualOptionLang ? ` Original options are bilingual (English + ${bilingualOptionLang.name}).` : ''} Whenever original options contain two languages (e.g. English / ${bilingualOptionLang?.name || 'Telugu'} or English / Tamil), EVERY SINGLE rectified option (a, b, c, d) MUST include BOTH languages in "<English text> / <${bilingualOptionLang?.name || 'Regional language'} translation>" format. NEVER strip, omit, or drop the second language from any option—even when fixing errors or generating replacement distractors!
   - Ensure all 4 option texts are unique.
   - Standardize option labels to lowercase (a, b, c, d) to match form conventions.

5. CORRECT ANSWER:
   - Solve the question rigorously from first principles.
   - Mark exactly ONE option as is_correct: true, and all others as is_correct: false.

6. ISSUES IDENTIFIED:
   - Provide a list of concise, human-readable strings describing each GENUINE issue found (e.g., "Corrected incorrect answer key", "Fixed arithmetic calculation in prismoidal volume", "Generated distinct distractors for duplicate options").
   - If the question and explanation are already mathematically sound and properly formatted, return an empty array [] or only report genuine corrections. Do NOT claim "converted LaTeX to Unicode" or make trivial cosmetic rewrites.

OUTPUT FORMAT:
Return valid JSON ONLY matching this exact structure:
{
  "has_issues": boolean,
  "issues": ["string", "string"],
  "rectified": {
    "question_text": "string",
    "options": [
      { "option_label": "a", "option_text": "string", "is_correct": boolean },
      { "option_label": "b", "option_text": "string", "is_correct": boolean },
      { "option_label": "c", "option_text": "string", "is_correct": boolean },
      { "option_label": "d", "option_text": "string", "is_correct": boolean }
    ],
    "correct_answer": "a" | "b" | "c" | "d",
    "explanation": "string"
  }
}`;

        const { parsed, provider } = await callAI({
            prompt,
            systemPrompt: 'You are a precise academic question auditor and subject-matter specialist. Output strictly valid JSON matching the schema.',
            provider: imageUrls.length > 0 ? 'gemini' : 'groq',
            jsonMode: true,
            imageUrls,
            timeoutMs: imageUrls.length > 0 ? 25000 : 12000
        });

        const rectified = parsed?.rectified || null;
        let issues = Array.isArray(parsed?.issues) ? [...parsed.issues] : [];

        if (isNat && rectified) {
            rectified.options = [];
            rectified.correct_answer = null;
            if (!rectified.nat_answer && typeof parsed?.rectified?.answer === 'string') {
                rectified.nat_answer = parsed.rectified.answer;
            }
            // Strip any hallucinated option-related issues
            issues = issues.filter(issue => !/options were empty|generated.*options|distractor/i.test(issue));
        }

        // Never overwrite an image-bearing question with an "image could not be transcribed" placeholder
        if (rectified && questionImageUrls.length > 0) {
            if (!rectified.question_text || looksLikeMissingImageRefusal(rectified.question_text)) {
                rectified.question_text = question_text;
                issues = issues.filter((item) => !looksLikeMissingImageRefusal(item));
                issues.unshift('Vision transcription unavailable; preserved original question image');
            }
            if (rectified.explanation && looksLikeMissingImageRefusal(rectified.explanation)) {
                rectified.explanation = explanation || '';
            }
        }

        if (rectified) {
            if (rectified.question_text) {
                rectified.question_text = normalizeMathSpacing(formatQuestionHtml(rectified.question_text));
                // If a text-only fallback dropped an original image placeholder, preserve the original <img> tag
                const usedVision = /^(gemini|anthropic)/i.test(provider || '');
                if (!usedVision && imgRegistry.tokenToUri.size > 0) {
                    const origImgTags = (imgRegistry.strip(question_text || '').match(/<img\b[^>]*>/gi) || []);
                    for (const tag of origImgTags) {
                        const tokenMatch = tag.match(/\[\[IMG_\d+\]\]/);
                        if (tokenMatch && !rectified.question_text.includes(tokenMatch[0])) {
                            rectified.question_text += tag;
                        }
                    }
                }
                rectified.question_text = imgRegistry.restore(rectified.question_text);
            }
            if (rectified.explanation) {
                rectified.explanation = normalizeMathSpacing(
                    normalizeStructuredExplanationHtml(imgRegistry.restore(rectified.explanation))
                );
            }
            if (Array.isArray(rectified.options)) {
                rectified.options = await ensureBilingualOptionsPreserved({
                    originalOptions: inputPayload.options.map((o) => ({
                        option_label: o.label,
                        option_text: o.text,
                    })),
                    rectifiedOptions: rectified.options,
                    lang: bilingualOptionLang,
                });
                rectified.options = rectified.options.map((opt) => ({
                    ...opt,
                    option_text: normalizeMathSpacing(imgRegistry.restore(opt?.option_text || ''))
                }));
            }
        }

        return NextResponse.json({
            success: true,
            provider,
            has_issues: issues.length > 0 ? true : (parsed?.has_issues ?? false),
            issues,
            rectified
        });
    } catch (error) {
        console.error('AI Rectify API Error:', error);
        return NextResponse.json(
            { error: error.message || 'Internal server error during AI rectification.' },
            { status: 500 }
        );
    }
}
