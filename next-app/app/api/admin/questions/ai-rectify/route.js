import { NextResponse } from 'next/server.js';
import {
    callAI,
    extractImageUrlsFromHtml,
    looksLikeMissingImageRefusal
} from '@/lib/server/aiExamService';
import { formatQuestionHtml } from '@/lib/formatQuestionHtml';

export const dynamic = 'force-dynamic';

export async function POST(request) {
    try {
        const body = await request.json();
        const { question_text, question_type, subject, options = [], explanation } = body;

        if (!question_text && (!options || options.length === 0)) {
            return NextResponse.json(
                { error: 'Question text or options are required.' },
                { status: 400 }
            );
        }

        const questionImageUrls = extractImageUrlsFromHtml(question_text);
        const optionImageUrls = (options || []).flatMap((opt) => extractImageUrlsFromHtml(opt?.option_text));
        const imageUrls = Array.from(new Set([...questionImageUrls, ...optionImageUrls])).slice(0, 5);

        const inputPayload = {
            question_text: question_text || '',
            question_type: question_type || 'MCQ, Single Correct Question',
            subject: subject || 'General',
            options: options.map((opt, idx) => ({
                label: opt.option_label || String.fromCharCode(97 + idx),
                text: opt.option_text || '',
                is_correct: Boolean(opt.is_correct)
            })),
            explanation: explanation || ''
        };

        const prompt = `You are an expert exam auditor and subject-matter specialist in engineering and sciences (Civil, Mechanical, Electrical, Architecture, Surveying, Mathematics).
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

2. EXPLANATION STRUCTURE FOR NUMERICAL / CALCULATION PROBLEMS:
   - Explanations for problem-solving or numerical questions MUST be clearly broken down into distinct, multi-line structured sections using HTML tags:
     <p><strong>Formula:</strong><br/>
     $$[Display LaTeX Formula]$$</p>
     <p><strong>Given Data:</strong><br/>
     \\(variable_1 = value_1\\), \\(variable_2 = value_2\\)...</p>
     <p><strong>Calculation Steps:</strong><br/>
     Step-by-step substitution and arithmetic leading directly to the result.<br/>
     $$[Step calculation]$$</p>
     <p><strong>Result:</strong><br/>
     Final answer with units.</p>
   - If the existing explanation already has good, accurate LaTeX and clear formatting, PRESERVE IT and only correct genuine errors. Do not degrade beautiful multi-line math into plain-text sentences.
   - For conceptual / theory questions: Provide a structured explanation detailing the governing engineering principle, why the correct answer is true, and clarifying common misconceptions.
   - NEVER mention option letters (do NOT say "Option A is correct", "Hence (b) is right", etc.). Explain the principles, formulas, and calculations directly.

3. QUESTION TEXT & STRUCTURAL FORMATTING:
   - Fix typos, OCR scanning glitches, and grammatical errors.
   - Preserve standard LaTeX notation for variables, equations, and units (e.g. \\(12\\text{ m}^2\\)).
   - PRESERVE ALL bilingual content (English + Tamil/Telugu) in separate clean blocks without deleting or translating away either language.
   - MATCH THE FOLLOWING: Format pairs or List-I / List-II items as a clean 2-column HTML comparison table:
     <p class="q-match-lead"><strong>Match the following:</strong></p>
     <table class="q-match-table"><thead><tr><th>List - I</th><th>List - II</th></tr></thead><tbody><tr><td>(a) Item 1</td><td>1. Value 1</td></tr></tbody></table>
   - ASSERTION & REASON: Put any intro stem in <p class="q-prompt"><strong>...</strong></p>, then separate Assertion and Reason cleanly onto distinct lines:
     <div class="q-ar-group"><p class="q-ar-item q-ar-assertion"><strong>Assertion [A]:</strong> ...</p><p class="q-ar-item q-ar-reason"><strong>Reason [R]:</strong> ...</p></div>
   - STATEMENT-BASED QUESTIONS: Put any intro stem in <p class="q-stmt-lead"><strong>...</strong></p>, each statement ((i), (ii), (iii), Statement I, Statement II, etc.) in its own <p class="q-stmt-item"><strong class="q-stmt-marker">(i)</strong> ...</p> inside <div class="q-stmt-list">...</div>, and any closing prompt ("Which of the above is/are correct?") in <p class="q-trailing-prompt"><strong>...</strong></p>.
   - IMAGES & DIAGRAMS:
     * If question/option images are attached to this request, read and analyze the attached image(s) carefully.
     * If the image is purely scanned text, matching lists, equations, or a table (without a visual diagram/figure/circuit/graph needed to answer), transcribe it faithfully into clean HTML (<p>, <table>, <thead>, <tbody>, <tr>, <th>, <td>) and KaTeX LaTeX.
     * If the image contains a geometric diagram, figure, chart, map, or circuit that the student must view, PRESERVE the original <img ...> HTML tag verbatim inside rectified.question_text alongside any cleaned text.
     * NEVER replace question_text with a placeholder or refusal message such as "The question image could not be transcribed" or "Please provide the text".

4. OPTIONS:
   - Identify if there are DUPLICATE, identical, or nonsensical options.
   - If options are duplicated or missing proper distractors, YOU MUST GENERATE 4 DISTINCT, PLAUSIBLE, AND CONCEPTUALLY SOUND OPTIONS (a, b, c, d).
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
            provider: imageUrls.length > 0 ? 'anthropic' : 'nvidia',
            jsonMode: true,
            imageUrls
        });

        const rectified = parsed?.rectified || null;
        let issues = Array.isArray(parsed?.issues) ? [...parsed.issues] : [];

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

        if (rectified?.question_text) {
            rectified.question_text = formatQuestionHtml(rectified.question_text);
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
