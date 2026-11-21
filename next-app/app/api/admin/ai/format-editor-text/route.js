import { NextResponse } from 'next/server.js';
import { callAI, extractImageUrlsFromHtml } from '@/lib/server/aiExamService';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const DATA_IMAGE_URI_REGEX = /data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=\s]+/gi;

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
        if (!text || typeof text !== 'string') return text || '';
        let restored = text;
        for (const [token, uri] of tokenToUri.entries()) {
            restored = restored.replaceAll(token, uri);
        }
        return restored;
    };

    return { strip, restore, tokenToUri };
}

export async function POST(request) {
    try {
        const body = await request.json();
        const { text, mode = 'auto', context = 'explanation' } = body;

        if (!text || typeof text !== 'string' || !text.trim()) {
            return NextResponse.json(
                { error: 'Please enter or paste some text to format.' },
                { status: 400 }
            );
        }

        const imgRegistry = createImagePlaceholderRegistry();
        const strippedText = imgRegistry.strip(text.trim());
        const imageUrls = extractImageUrlsFromHtml(text).slice(0, 3);

        const systemPrompt = `You are an elite academic textbook editor and LaTeX formatting specialist for engineering and competitive examinations (GATE, ESE, APPSC, TSPSC, SSC JE).
Your job is to transform raw, unformatted text or explanations into beautifully structured, professional HTML with KaTeX-compatible LaTeX formulas.`;

        let modeInstruction = '';
        if (mode === 'step_by_step') {
            modeInstruction = `MODE: NUMERICAL / STEP-BY-STEP SOLUTION
Break down the problem into these explicit structured sections (use <p><strong>Heading:</strong></p>):
1. <p><strong>Formula:</strong></p>
   $$[Core governing formula in display LaTeX]$$
2. <p><strong>Given Data:</strong></p>
   Listing parameters with symbols and units (e.g. \\(y_1 = 0.25\\text{ m}\\), \\(y_2 = 1.25\\text{ m}\\))
3. <p><strong>Calculation Steps:</strong></p>
   Clear intermediate steps with arithmetic and substitutions:
   $$[Step by step equations]$$
4. <p><strong>Result:</strong></p>
   Concluding summary statement with final calculated value and units.`;
        } else if (mode === 'structured_concept') {
            modeInstruction = `MODE: STRUCTURED CONCEPTUAL EXPLANATION
1. Avoid dense walls of text. Break into 2-4 focused, digestible paragraphs or bullet points (<ul class="list-disc pl-5 space-y-1"><li>...</li></ul>).
2. Bold key engineering terms, laws, and governing concepts (e.g. <strong>Specific Energy</strong>, <strong>Critical Depth</strong>).
3. Convert all variables and equations into KaTeX LaTeX (e.g. \\(E = y + \\frac{V^2}{2g}\\), \\(y_c\\), \\(y > y_c\\)).
4. Highlight the key takeaway/conclusion in a concluding paragraph or bullet.`;
        } else {
            modeInstruction = `MODE: SMART AUTO-DETECT
Analyze whether the input is primarily a calculation/numerical problem or a conceptual/theoretical explanation:
- If it involves numbers, substitutions, or computing values: Structure it with Formula, Given Data, Calculation Steps, and Result.
- If it is theoretical/conceptual: Use clean paragraphs with bold key terms, KaTeX math notation for all variables/equations, and clean bullet points where appropriate.`;
        }

        const prompt = `FORMAT THIS RAW INPUT TEXT INTO PROFESSIONAL KATEX & HTML:

RAW INPUT:
"""
${strippedText}
"""

FORMATTING REQUIREMENTS:
1. MATHEMATICAL FORMULAS & NOTATION (KATEX):
   - All inline math variables, expressions, and parameters MUST use \\(...\\) delimiters:
     * Examples: \\(y_c\\), \\(E\\), \\(y > y_c\\), \\(Q\\), \\(V^2/(2g)\\) becomes \\(\\frac{V^2}{2g}\\), \\(10^{-5}\\), \\(\\Delta E\\), \\(\\alpha\\), \\(\\sigma\\), \\(\\tau\\), \\(\\rho\\).
   - Display / standalone equations MUST use $$...$$ delimiters:
     * Example: $$E = y + \\frac{V^2}{2g} = y + \\frac{Q^2}{2gA^2}$$
   - Use clean LaTeX commands: \\frac{a}{b}, \\times, \\Delta, \\sqrt{x}, \\text{ m/s}, etc.
   - NEVER leave raw ASCII math like "V^2/(2g)" or "y_c" unformatted.

2. HTML STRUCTURE:
   - Output clean, valid HTML tags: <p>, <strong>, <br/>, <ul>, <li>, <em>, <span>.
   - Do NOT wrap in <html>, <body>, or markdown codeblocks (no \`\`\`html). Output the raw HTML fragment directly inside the JSON field.

3. CONTENT FIDELITY:
   - NEVER alter original numbers, formulas, or scientific facts.
   - NEVER change the meaning or the identified correct answer.
   - If options are discussed (e.g., "(a) is correct"), make the explanation option-independent and universal (e.g., explain the correct physical condition clearly).
   - If image tokens like [[IMG_0]] exist, preserve them exactly in place (<img ... /> or token).

${modeInstruction}

RESPOND IN STRICT VALID JSON:
{
  "formattedHtml": "<the formatted HTML with KaTeX LaTeX formulas>",
  "summary": "Brief 1-line description of formatting applied"
}`;

        const { parsed } = await callAI({
            prompt,
            systemPrompt,
            provider: 'groq',
            jsonMode: true,
            imageUrls,
            timeoutMs: 25000,
        });

        if (!parsed || !parsed.formattedHtml) {
            return NextResponse.json(
                { error: 'AI did not return formatted text. Please try again.' },
                { status: 502 }
            );
        }

        const finalHtml = imgRegistry.restore(parsed.formattedHtml.trim());

        return NextResponse.json({
            success: true,
            formattedHtml: finalHtml,
            summary: parsed.summary || 'Formatted with LaTeX math and clean structure'
        });

    } catch (error) {
        console.error('Error in format-editor-text API:', error);
        return NextResponse.json(
            { error: error?.message || 'Failed to format text with AI' },
            { status: 500 }
        );
    }
}
