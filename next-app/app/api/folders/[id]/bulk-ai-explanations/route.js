import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import {
    callAI,
    cleanExplanationOptionAgnostic,
    extractImageUrlsFromHtml,
    looksLikeMissingImageRefusal
} from '@/lib/server/aiExamService';

export const dynamic = 'force-dynamic';

// GET /api/folders/[id]/bulk-ai-explanations - Fetch folder explanation statistics
export async function GET(request, { params }) {
    try {
        const { id } = await params;
        const folderId = parseInt(id);

        if (isNaN(folderId)) {
            return NextResponse.json({ error: 'Invalid folder ID' }, { status: 400 });
        }

        const folder = await prisma.question_folders.findUnique({
            where: { id: folderId },
            select: { id: true, name: true }
        });

        if (!folder) {
            return NextResponse.json({ error: 'Folder not found' }, { status: 404 });
        }

        const items = await prisma.question_folder_items.findMany({
            where: { folder_id: folderId },
            select: {
                question_id: true,
                position: true,
                questions: {
                    select: {
                        id: true,
                        explanation: true
                    }
                }
            },
            orderBy: { position: 'asc' }
        });

        const totalQuestions = items.length;
        const withoutExplanation = items.filter(i => {
            const exp = i.questions?.explanation;
            return !exp || exp.trim().length < 10;
        });

        return NextResponse.json({
            success: true,
            folderName: folder.name,
            totalQuestions,
            withoutExplanationCount: withoutExplanation.length,
            withExplanationCount: totalQuestions - withoutExplanation.length,
            targetQuestionIds: withoutExplanation.map(i => i.question_id),
            allQuestionIds: items.map(i => i.question_id)
        });
    } catch (err) {
        console.error('Error fetching bulk explanation stats:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

// POST /api/folders/[id]/bulk-ai-explanations - Get target question IDs or process batch
export async function POST(request, { params }) {
    try {
        const { id } = await params;
        const folderId = parseInt(id);

        if (isNaN(folderId)) {
            return NextResponse.json({ error: 'Invalid folder ID' }, { status: 400 });
        }

        const body = await request.json();
        const {
            action = 'process_batch',
            questionIds = [],
            mode = 'explanations_only', // 'explanations_only' | 'full_rectify'
            provider: requestedProvider = 'nvidia'
        } = body;

        // Action 1: Get Target Questions according to user selection / options
        if (action === 'get_targets') {
            const { onlyMissing = true, selectedIds = [] } = body;
            const items = await prisma.question_folder_items.findMany({
                where: { folder_id: folderId },
                select: {
                    question_id: true,
                    position: true,
                    questions: {
                        select: {
                            id: true,
                            explanation: true
                        }
                    }
                },
                orderBy: { position: 'asc' }
            });

            let targets = items;
            if (Array.isArray(selectedIds) && selectedIds.length > 0) {
                const selSet = new Set(selectedIds.map(Number));
                targets = targets.filter(i => selSet.has(i.question_id));
            }
            if (onlyMissing) {
                targets = targets.filter(i => {
                    const exp = i.questions?.explanation;
                    return !exp || exp.trim().length < 10;
                });
            }

            return NextResponse.json({
                success: true,
                questionIds: targets.map(i => i.question_id),
                totalTargets: targets.length
            });
        }

        // Action 2: Process a batch of question IDs
        if (action === 'process_batch') {
            if (!questionIds || questionIds.length === 0) {
                return NextResponse.json({ success: true, count: 0, results: [] });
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
                return NextResponse.json({ success: true, count: 0, results: [] });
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

            const prompt = `You are an expert exam auditor and subject-matter specialist in engineering, surveying, and technical sciences.
Your task is to generate clear, mathematically sound, step-by-step explanations for the following batch of ${questions.length} multiple-choice questions.

INPUT QUESTIONS BATCH:
${JSON.stringify(batchPayload, null, 2)}

MODE: ${mode === 'full_rectify' ? 'FULL RECTIFY & EXPLANATION' : 'EXPLANATIONS ONLY'}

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
3. FULL RECTIFY RULES:
   - Fix OCR typos and formatting in question_text.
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
                const safeRectifiedText = (aiResult.rectified_question_text && !looksLikeMissingImageRefusal(aiResult.rectified_question_text))
                    ? aiResult.rectified_question_text
                    : q.question_text;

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

            return NextResponse.json({
                success: true,
                provider,
                count: batchResults.filter(r => r.success).length,
                results: batchResults
            });
        }

        return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    } catch (err) {
        console.error('Bulk AI Explanation API Error:', err);
        return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
    }
}
