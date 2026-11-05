import { NextResponse } from 'next/server.js';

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

        const groqApiKey = process.env.GROQ_API_KEY;
        if (!groqApiKey) {
            return NextResponse.json(
                { error: 'AI service is not configured (GROQ_API_KEY missing).' },
                { status: 500 }
            );
        }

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

        const prompt = `You are an expert exam auditor and subject-matter specialist in engineering and sciences.
Your task is to analyze, audit, and rectify the following multiple-choice question.

CONTEXT & INPUT:
${JSON.stringify(inputPayload, null, 2)}

AUDIT & RECTIFICATION RULES:
1. QUESTION TEXT:
   - Fix typos, OCR scanning glitches, and grammatical errors.
   - Convert all LaTeX equations into clean, readable UNICODE symbols (e.g. ², ³, °, √, π, θ, ×, ÷, ±, ₁, ₂). Do NOT output raw LaTeX backslashes like \\times, \\frac, \\sqrt, \\text{}.
2. OPTIONS:
   - Identify if there are DUPLICATE, identical, or nonsensical options.
   - If options are duplicated or missing proper distractors, YOU MUST GENERATE 4 DISTINCT, PLAUSIBLE, AND CONCEPTUALLY SOUND OPTIONS (A, B, C, D).
   - Ensure all 4 option texts are unique.
   - Standardize option labels to lowercase (a, b, c, d) to match form conventions.
3. CORRECT ANSWER:
   - Solve the question rigorously from first principles.
   - Mark exactly ONE option as is_correct: true, and all others as is_correct: false.
4. EXPLANATION:
   - Provide a clear, concise, step-by-step mathematical or conceptual explanation.
   - CRITICAL RULE: NEVER mention option letters (do NOT say "Option A is correct", "Hence (b) is right", etc.). Explain the principles, formulas, and calculations directly.
   - Use clean Unicode symbols for all math.
5. ISSUES IDENTIFIED:
   - Provide a list of concise, human-readable strings describing each issue found (e.g., "Duplicate options found across choices", "Correct answer was incorrectly marked", "Converted raw LaTeX formatting to clean Unicode", "Corrected mathematical formula in explanation"). If no issues were found, return an empty array.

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

        const aiResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${groqApiKey}`
            },
            body: JSON.stringify({
                model: 'openai/gpt-oss-120b',
                messages: [
                    { role: 'system', content: 'You are a precise academic question auditor. Output valid JSON only.' },
                    { role: 'user', content: prompt }
                ],
                temperature: 0.1,
                response_format: { type: 'json_object' }
            })
        });

        if (!aiResponse.ok) {
            const errText = await aiResponse.text();
            console.error('Groq AI Error:', errText);
            return NextResponse.json(
                { error: `AI analysis failed: ${aiResponse.statusText}` },
                { status: 502 }
            );
        }

        const data = await aiResponse.json();
        const contentStr = data.choices[0]?.message?.content;
        const parsed = JSON.parse(contentStr);

        return NextResponse.json({
            success: true,
            has_issues: parsed.has_issues ?? (parsed.issues && parsed.issues.length > 0),
            issues: parsed.issues || [],
            rectified: parsed.rectified || null
        });
    } catch (error) {
        console.error('AI Rectify API Error:', error);
        return NextResponse.json(
            { error: error.message || 'Internal server error during AI rectification.' },
            { status: 500 }
        );
    }
}
