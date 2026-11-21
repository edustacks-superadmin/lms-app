import { NextResponse } from 'next/server.js';
import { callAI } from '@/lib/server/aiExamService';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Helper to transcribe an array of images into LaTeX
 */
async function transcribeImages(images) {
    if (!images || images.length === 0) return [];

    const prompt = `You are a world-class mathematical and academic OCR engine.
Transcribe each of the ${images.length} attached images into clean, accurate KaTeX / LaTeX format.

Transcription Rules:
1. Fractions: Use \\frac{\\text{Numerator}}{\\text{Denominator}} (e.g., \\frac{\\text{Breaking stress}}{\\text{Yield stress}}).
2. Words inside math: Wrap plain English / words with \\text{...}.
3. Formulas / Variables: Use proper LaTeX syntax (e.g. \\sigma, \\tau, \\Delta, \\sqrt{...}, x^2, H_2O).
4. Inline Delimiters: Wrap formulas with \\( and \\) for inline formatting.
5. Do NOT include markdown code blocks (\`\`\`json). Output strictly a valid JSON object matching this schema:
{
  "conversions": [
    {
      "index": 1,
      "latex": "\\frac{\\text{Breaking stress}}{\\text{Yield stress}}",
      "inline_latex": "\\(\\frac{\\text{Breaking stress}}{\\text{Yield stress}}\\)",
      "plain_text": "Breaking stress / Yield stress"
    }
  ]
}`;

    const imageUrls = images.map((img, i) => ({
        url: img.url,
        label: `Image ${i + 1}:`
    }));

    const { parsed } = await callAI({
        prompt,
        systemPrompt: 'You are an expert mathematical, engineering, and scientific OCR transcriber. Convert images into precise KaTeX math.',
        provider: 'gemini',
        jsonMode: true,
        imageUrls,
        requireVision: true,
        timeoutMs: 45000
    });

    return parsed?.conversions || [];
}

/**
 * Cleans Word markup artifacts around LaTeX formulas
 */
function cleanLatexHtml(html) {
    if (!html || typeof html !== 'string') return html;
    return html
        .replace(/class=["']MsoNormal["']/gi, '')
        .replace(/style=["']\s*["']/gi, '')
        .replace(/<span[^>]*style=["'][^"']*top:\s*[\d.]+pt[^"']*["'][^>]*>([\s\S]*?)<\/span>/gi, '$1')
        .replace(/<span\s*>([\s\S]*?)<\/span>/gi, '$1')
        .replace(/[\r\n]+/g, ' ')
        .replace(/[ ]{2,}/g, ' ')
        .trim();
}

export async function POST(req) {
    try {
        const body = await req.json();
        const { html, imageUrl, imageBase64, options } = body;

        // Mode 1: Batch Options Conversion
        if (Array.isArray(options) && options.length > 0) {
            const itemsWithImages = [];

            options.forEach((opt, optIdx) => {
                const optText = opt.option_text || '';
                const imgMatches = [...optText.matchAll(/<img\b[^>]*?\bsrc=["']([^"']+)["'][^>]*>/gi)];
                imgMatches.forEach((m, mIdx) => {
                    itemsWithImages.push({
                        optionIndex: optIdx,
                        tag: m[0],
                        url: m[1],
                        id: `opt_${optIdx}_img_${mIdx}`
                    });
                });
            });

            if (itemsWithImages.length === 0) {
                return NextResponse.json({
                    success: true,
                    options,
                    convertedCount: 0,
                    message: 'No images found in options.'
                });
            }

            // Transcribe all images in batch
            const conversions = await transcribeImages(itemsWithImages);

            let totalReplaced = 0;
            const updatedOptions = options.map((opt, optIdx) => {
                let updatedText = opt.option_text || '';
                const optImages = itemsWithImages.filter(item => item.optionIndex === optIdx);

                optImages.forEach(img => {
                    const globalIdx = itemsWithImages.indexOf(img) + 1;
                    const conv = conversions.find(c => c.index === globalIdx) || conversions[globalIdx - 1];
                    const rawFormula = conv?.inline_latex || (conv?.latex ? `\\(${conv.latex}\\)` : '');
                    const cleanFormula = rawFormula.trim();
                    if (cleanFormula && cleanFormula !== '\\(\\)') {
                        const prev = updatedText;
                        updatedText = updatedText.replace(img.tag, () => cleanFormula);
                        // Fallback matching by src URL in case tag whitespace or attributes varied
                        if (updatedText.includes(img.url)) {
                            const escapedUrl = img.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                            const urlRegex = new RegExp(`<img\\b[^>]*?\\bsrc=["']${escapedUrl}["'][^>]*>`, 'gi');
                            updatedText = updatedText.replace(urlRegex, () => cleanFormula);
                        }
                        if (updatedText !== prev) {
                            totalReplaced++;
                        }
                    }
                });

                return {
                    ...opt,
                    option_text: cleanLatexHtml(updatedText)
                };
            });

            if (totalReplaced === 0) {
                return NextResponse.json({
                    success: false,
                    error: 'Could not extract LaTeX formulas from the option images. Please check the images or try again.',
                    options
                }, { status: 422 });
            }

            return NextResponse.json({
                success: true,
                options: updatedOptions,
                convertedCount: totalReplaced,
                message: `Successfully converted ${totalReplaced} option formula ${totalReplaced === 1 ? 'image' : 'images'} to LaTeX!`
            });
        }

        // Mode 2: Single HTML content (e.g. from individual RichTextEditor)
        if (typeof html === 'string') {
            const imgMatches = [...html.matchAll(/<img\b[^>]*?\bsrc=["']([^"']+)["'][^>]*>/gi)];

            if (imgMatches.length === 0) {
                return NextResponse.json({
                    success: false,
                    error: 'No <img> tags found in editor content.',
                    html
                }, { status: 400 });
            }

            const imagesToTranscribe = imgMatches.map((m, idx) => ({
                tag: m[0],
                url: m[1],
                index: idx + 1
            }));

            const conversions = await transcribeImages(imagesToTranscribe);

            let newHtml = html;
            let actualReplacedCount = 0;
            imagesToTranscribe.forEach(img => {
                const conv = conversions.find(c => c.index === img.index) || conversions[img.index - 1];
                const rawFormula = conv?.inline_latex || (conv?.latex ? `\\(${conv.latex}\\)` : '');
                const cleanFormula = rawFormula.trim();
                if (cleanFormula && cleanFormula !== '\\(\\)') {
                    const prev = newHtml;
                    newHtml = newHtml.replace(img.tag, () => cleanFormula);
                    // Fallback matching by src URL in case tag whitespace or attributes varied
                    if (newHtml.includes(img.url)) {
                        const escapedUrl = img.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                        const urlRegex = new RegExp(`<img\\b[^>]*?\\bsrc=["']${escapedUrl}["'][^>]*>`, 'gi');
                        newHtml = newHtml.replace(urlRegex, () => cleanFormula);
                    }
                    if (newHtml !== prev) {
                        actualReplacedCount++;
                    }
                }
            });

            if (actualReplacedCount === 0) {
                return NextResponse.json({
                    success: false,
                    error: 'Could not extract LaTeX math from the image. Please verify the image or try again.',
                    html
                }, { status: 422 });
            }

            newHtml = cleanLatexHtml(newHtml);

            return NextResponse.json({
                success: true,
                html: newHtml,
                convertedCount: actualReplacedCount,
                conversions,
                message: `Converted ${actualReplacedCount} ${actualReplacedCount === 1 ? 'image' : 'images'} to LaTeX!`
            });
        }

        // Mode 3: Single Image URL or Base64 (direct upload / paste)
        const targetUrl = imageUrl || imageBase64;
        if (targetUrl) {
            const conversions = await transcribeImages([{ url: targetUrl, index: 1 }]);
            const conv = conversions[0];

            if (!conv) {
                return NextResponse.json({
                    success: false,
                    error: 'Failed to transcribe image.'
                }, { status: 500 });
            }

            return NextResponse.json({
                success: true,
                latex: conv.latex,
                inline_latex: conv.inline_latex || `\\(${conv.latex}\\)`,
                plain_text: conv.plain_text,
                html: `<p>${conv.inline_latex || `\\(${conv.latex}\\)`}</p>`
            });
        }

        return NextResponse.json({
            success: false,
            error: 'Invalid request: provide html, imageUrl, imageBase64, or options array.'
        }, { status: 400 });

    } catch (err) {
        console.error('[image-to-latex] Error:', err);
        return NextResponse.json({
            success: false,
            error: err.message || 'Image to LaTeX transcription failed'
        }, { status: 500 });
    }
}
