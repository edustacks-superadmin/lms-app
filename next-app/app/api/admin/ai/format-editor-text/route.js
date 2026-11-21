import { NextResponse } from 'next/server.js';
import { callAI, extractImageUrlsFromHtml } from '@/lib/server/aiExamService';
import { normalizeStructuredExplanationHtml } from '@/lib/explanationFormatter';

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
Your job is to transform raw, unformatted text or explanations into beautifully structured, professional multi-line HTML with KaTeX-compatible LaTeX formulas.
CRITICAL MANDATE: NEVER collapse the explanation into a single paragraph or run-on sentences! Every section header, display formula, and intermediate calculation step MUST be in its own separate <p> tag.`;

        const FEW_SHOT_NUMERICAL = `EXAMPLE TARGET OUTPUT FOR NUMERICAL / CALCULATION PROBLEMS:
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
<p>The specific energy loss across the hydraulic jump is \\(0.80\\text{ m}\\).</p>`;

        const FEW_SHOT_CONCEPTUAL = `EXAMPLE TARGET OUTPUT FOR CONCEPTUAL / THEORY PROBLEMS:
<p><strong>Governing Formula:</strong></p>
<p>$$E = y + \\frac{V^2}{2g} = y + \\frac{Q^2}{2gA^2}$$</p>
<p><strong>Key Principles:</strong></p>
<p>1. <strong>Critical Depth (\\(y_c\\)):</strong> For a constant discharge \\(Q\\), specific energy \\(E\\) reaches its minimum value at the critical depth \\(y = y_c\\).</p>
<p>2. <strong>Subcritical Flow (\\(y > y_c\\)):</strong> The specific energy curve rises as depth \\(y\\) increases. Therefore, specific energy increases with an increase in water depth.</p>
<p>3. <strong>Supercritical Flow (\\(y < y_c\\)):</strong> The specific energy curve rises as depth \\(y\\) decreases. Therefore, specific energy increases with a decrease in water depth.</p>
<p><strong>Conclusion:</strong></p>
<p>Specific energy increases with an increase in depth during sub-critical flow and with a decrease in depth during super-critical flow.</p>`;

        let modeInstruction = '';
        if (mode === 'step_by_step') {
            modeInstruction = `MODE: NUMERICAL / STEP-BY-STEP SOLUTION
Follow this EXACT multi-line structure:
${FEW_SHOT_NUMERICAL}`;
        } else if (mode === 'structured_concept') {
            modeInstruction = `MODE: STRUCTURED CONCEPTUAL EXPLANATION
Follow this EXACT multi-line structure:
${FEW_SHOT_CONCEPTUAL}`;
        } else {
            modeInstruction = `MODE: SMART AUTO-DETECT
Analyze whether the input is primarily a calculation/numerical problem or a conceptual/theoretical explanation:
- If it involves numbers, calculations, formulas, or computing values:
${FEW_SHOT_NUMERICAL}

- If it is theoretical/conceptual:
${FEW_SHOT_CONCEPTUAL}`;
        }

        const prompt = `FORMAT THIS RAW INPUT TEXT INTO PROFESSIONAL MULTI-LINE KATEX & HTML:

RAW INPUT:
"""
${strippedText}
"""

STRICT FORMATTING REQUIREMENTS:
1. MULTI-LINE STRUCTURAL ENFORCEMENT:
   - CRITICAL: NEVER output the explanation as a single continuous paragraph!
   - Every section header ("Formula:", "Given Data:", "Calculation Steps:", "Result:", "Governing Formula:", "Key Principles:", "Conclusion:") MUST be in its own standalone <p><strong>...:</strong></p> tag.
   - Every display equation ($$...$$) MUST be in its own standalone <p>$$...$$</p> tag.
   - Intermediate calculations (e.g. \\(\\Delta y = ...\\), "Numerator: ...", "Denominator: ...") MUST each be in their own <p> tag on separate lines.
   - The concluding summary ("Result:") MUST be in its own <p> block.

2. MATHEMATICAL FORMULAS & NOTATION (KATEX):
   - Inline math variables, expressions, and units MUST use \\(...\\) delimiters:
     * Examples: \\(y_c\\), \\(E\\), \\(y > y_c\\), \\(Q\\), \\(V^2/(2g)\\) becomes \\(\\frac{V^2}{2g}\\), \\(10^{-5}\\), \\(\\Delta E\\), \\(\\alpha\\), \\(\\sigma\\), \\(\\tau\\), \\(\\rho\\).
   - Display / standalone equations MUST use $$...$$ delimiters:
     * Example: $$E = y + \\frac{V^2}{2g} = y + \\frac{Q^2}{2gA^2}$$
   - Use clean LaTeX commands: \\frac{a}{b}, \\times, \\Delta, \\sqrt{x}, \\text{ m}, \\text{ m/s}, etc.
   - NEVER leave raw ASCII math like "V^2/(2g)", "y^2", or "y_c" unformatted.

3. CONTENT FIDELITY:
   - NEVER alter original numbers, formulas, or scientific facts.
   - NEVER change the meaning or the identified correct answer.
   - If options are discussed (e.g., "(a) is correct"), make the explanation option-independent and universal (e.g., explain the correct physical condition clearly).
   - If image tokens like [[IMG_0]] exist, preserve them exactly in place (<img ... /> or token).

${modeInstruction}

RESPOND IN STRICT VALID JSON:
{
  "formattedHtml": "<the formatted multi-line HTML with KaTeX LaTeX formulas>",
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

        const restoredHtml = imgRegistry.restore(parsed.formattedHtml.trim());
        const finalHtml = normalizeStructuredExplanationHtml(restoredHtml);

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
