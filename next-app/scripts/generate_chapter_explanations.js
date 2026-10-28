const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { cleanMathHTML } = require('./clean_math');

const deepseekApiKey = process.env.DEEPSEEK_API_KEY || "sk-170c8d86a2844112b5305f95b05c9d53";
const groqApiKey = process.env.GROQ_API_KEY || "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";
const anthropicApiKey = process.env.ANTHROPIC_API_KEY;

async function generateConciseExplanation(question, options, context, provider = 'deepseek', maxRetries = 5) {
    const correctOpt = options.find(o => o.is_correct);
    const optionsText = options.map(o => `(${o.option_label}) ${o.option_text ? o.option_text.replace(/<[^>]*>/g, '').trim() : ''}`).join('\n');
    const cleanQ = question.question_text ? question.question_text.replace(/<[^>]*>/g, '').trim() : '';
    const correctLabel = correctOpt ? correctOpt.option_label : '';
    const correctText = correctOpt && correctOpt.option_text ? correctOpt.option_text.replace(/<[^>]*>/g, '').trim() : '';

    const prompt = `You are a Senior Civil Engineering Professor. Write a short, crisp, high-yield explanation for this multiple-choice question for students reviewing their exam.

SUBJECT / TOPIC: ${context.chapterName} - ${context.examTitle}
QUESTION:
${cleanQ}

OPTIONS:
${optionsText}

CORRECT OPTION:
(${correctLabel}) ${correctText}

STRICT INSTRUCTIONS:
1. Output ONLY a clean HTML snippet (NO <html>, <head>, <body>, or markdown \`\`\` fences).
2. Keep it SHORT & PUNCHY (2 to 4 sentences, 50 to 85 words MAXIMUM). Do NOT write lengthy essays or long lists of every option.
3. State the direct reason, governing formula, or standard code clause (e.g. IRC specifications, IS codes, standard highway/railway formulas).
4. ALWAYS finish every sentence completely. Never leave any sentence, bracket, or thought incomplete.
5. MATHEMATICAL NOTATION:
   - For all formulas, write clean, readable HTML with Unicode symbols (e.g. λ = L / r<sub>min</sub>, σ = E · ε, τ = T·r / J, 10<sup>5</sup>, m<sup>3</sup>, kg/m<sup>2</sup>).
   - Use standard Unicode Greek letters directly: λ, σ, τ, μ, θ, γ, ε, π, Δ.
   - For subscripts and superscripts, ALWAYS use <sub>...</sub> and <sup>...</sup> (e.g. f<sub>ck</sub>, f<sub>y</sub>, r<sub>min</sub>, L<sub>eff</sub>).
   - NEVER output raw backslashes (like \lambda or \frac) and NEVER leave raw underscores (like r_min or L_eff) in plain text.
6. NO COMMERCIAL TEXTBOOK OR AUTHOR NAMES:
   - Do NOT mention or cite individual textbook authors (e.g. 'R.K. Bansal', 'B.C. Punmia', 'Khanna and Justo', 'Modi and Seth', etc.).
   - State only the objective engineering principles, standard governing formulas, and official codes (IS 456, IS 800, IRC, etc.).

REQUIRED FORMAT:
<p><strong>Correct Answer: (${correctLabel}) ${correctText}</strong></p>
<p><strong>Explanation:</strong> [Concise 2-4 sentences explaining why the answer is correct, citing the formula or IRC/IS code, and briefly clarifying why other options do not apply.]</p>`;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            if (provider === 'deepseek') {
                const response = await fetch("https://api.deepseek.com/chat/completions", {
                    method: "POST",
                    headers: {
                        "Authorization": `Bearer ${deepseekApiKey}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        model: "deepseek-chat",
                        messages: [{ role: "user", content: prompt }],
                        temperature: 0.1,
                        max_tokens: 600
                    })
                });

                if (response.status === 429) {
                    const waitSec = Math.min(attempt * 5, 25);
                    console.warn(`[DeepSeek Rate limit 429] Waiting ${waitSec}s (attempt ${attempt}/${maxRetries})...`);
                    await new Promise(r => setTimeout(r, waitSec * 1000));
                    continue;
                }

                const data = await response.json();
                if (data.error) throw new Error(data.error.message);

                let text = data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content.trim() : '';
                if (!text) throw new Error("Empty response from DeepSeek");
                if (text.startsWith("```html")) text = text.slice(7);
                if (text.startsWith("```")) text = text.slice(3);
                if (text.endsWith("```")) text = text.slice(0, -3);
                return cleanMathHTML(text.trim());
            } else if (provider === 'groq') {
                const groqModel = "openai/gpt-oss-20b";
                const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
                    method: "POST",
                    headers: {
                        "Authorization": `Bearer ${groqApiKey}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        model: groqModel,
                        messages: [{ role: "user", content: prompt }],
                        temperature: 0.1,
                        max_tokens: 500
                    })
                });

                if (response.status === 429) {
                    const waitSec = Math.min(attempt * 8, 30);
                    console.warn(`[Groq Rate limit 429 on ${groqModel}] Waiting ${waitSec}s (attempt ${attempt}/${maxRetries})...`);
                    await new Promise(r => setTimeout(r, waitSec * 1000));
                    continue;
                }

                const data = await response.json();
                if (data.error) throw new Error(data.error.message);

                let text = data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content.trim() : '';
                if (!text) throw new Error("Empty response from Groq");
                if (text.startsWith("```html")) text = text.slice(7);
                if (text.startsWith("```")) text = text.slice(3);
                if (text.endsWith("```")) text = text.slice(0, -3);
                return cleanMathHTML(text.trim());
            } else {
                const response = await fetch("https://api.anthropic.com/v1/messages", {
                    method: "POST",
                    headers: {
                        "x-api-key": anthropicApiKey,
                        "anthropic-version": "2023-06-01",
                        "content-type": "application/json"
                    },
                    body: JSON.stringify({
                        model: "claude-haiku-4-5",
                        max_tokens: 800,
                        temperature: 0.1,
                        messages: [{ role: "user", content: prompt }]
                    })
                });

                if (response.status === 429) {
                    console.warn(`[Claude Rate limit 429] Waiting ${(attempt * 2)}s...`);
                    await new Promise(r => setTimeout(r, attempt * 2000));
                    continue;
                }

                const data = await response.json();
                if (data.error) throw new Error(data.error.message);

                let text = data.content && data.content[0] ? data.content[0].text.trim() : '';
                if (!text) throw new Error("Empty response from Claude");
                if (text.startsWith("```html")) text = text.slice(7);
                if (text.startsWith("```")) text = text.slice(3);
                if (text.endsWith("```")) text = text.slice(0, -3);
                return cleanMathHTML(text.trim());
            }
        } catch (err) {
            if (attempt === maxRetries) throw err;
            await new Promise(r => setTimeout(r, 2000));
        }
    }
    throw new Error(`Failed to generate explanation after ${maxRetries} attempts.`);
}

async function runBatch() {
    try {
        const getArg = (flag) => {
            const idx = process.argv.indexOf(flag);
            return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : null;
        };

        const chapterId = parseInt(getArg('--chapter') || '17', 10);
        const limitArg = getArg('--limit') ? parseInt(getArg('--limit'), 10) : null;
        const forceAll = process.argv.includes('--force');
        const provider = getArg('--provider') || (deepseekApiKey ? 'deepseek' : groqApiKey ? 'groq' : 'claude');

        const chapter = await prisma.chapters.findUnique({
            where: { id: chapterId },
            include: {
                chapter_contents: {
                    where: {
                        OR: [
                            { type: 'exam' },
                            { exam_id: { not: null } }
                        ]
                    }
                }
            }
        });

        if (!chapter) {
            console.error(`Chapter ID ${chapterId} not found.`);
            return;
        }

        console.log(`🚀 Starting Explanation Generation for Chapter ${chapterId}: "${chapter.name}" via [${provider.toUpperCase()}]...`);

        const examMap = {};
        for (const c of chapter.chapter_contents) {
            const cleanChapterName = chapter.name.replace(/\s*-\s*(?:Dr\.?|Prof\.?|Er\.?)?\s*[A-Z][a-zA-Z\s.]+$/i, '').trim();
            if (c.exam_id) examMap[c.exam_id] = { examTitle: c.title, chapterName: cleanChapterName };
        }

        const examIds = Object.keys(examMap).map(Number);
        const examQuestions = await prisma.exam_questions.findMany({
            where: { exam_id: { in: examIds } },
            select: { question_id: true, exam_id: true }
        });

        const qToExam = {};
        for (const eq of examQuestions) {
            if (eq.question_id && !qToExam[eq.question_id]) {
                qToExam[eq.question_id] = examMap[eq.exam_id];
            }
        }

        const uniqueQuestionIds = Object.keys(qToExam).map(Number);

        const whereClause = forceAll
            ? { id: { in: uniqueQuestionIds } }
            : {
                id: { in: uniqueQuestionIds },
                OR: [
                    { explanation: null },
                    { explanation: '' }
                ]
            };

        const questionsToProcess = await prisma.questions.findMany({
            where: whereClause,
            include: {
                question_options: {
                    orderBy: { option_order: 'asc' }
                }
            },
            take: limitArg || undefined
        });

        console.log(`📋 Found ${questionsToProcess.length} questions to process in "${chapter.name}" (Total in chapter: ${uniqueQuestionIds.length}).`);

        let successCount = 0;
        let failCount = 0;
        const CONCURRENCY = provider === 'deepseek' ? 4 : provider === 'groq' ? 1 : 4;
        const DELAY_MS = provider === 'deepseek' ? 300 : provider === 'groq' ? 2200 : 400;

        for (let i = 0; i < questionsToProcess.length; i += CONCURRENCY) {
            const chunk = questionsToProcess.slice(i, i + CONCURRENCY);

            await Promise.all(chunk.map(async (q, idx) => {
                const overallIdx = i + idx + 1;
                const context = qToExam[q.id] || { chapterName: chapter.name, examTitle: 'Test' };

                try {
                    const explanationHtml = await generateConciseExplanation(q, q.question_options, context, provider);

                    if (!explanationHtml || explanationHtml.trim().length === 0) {
                        throw new Error("Generated explanation was empty or undefined");
                    }

                    await prisma.questions.update({
                        where: { id: q.id },
                        data: {
                            explanation: explanationHtml,
                            updated_at: new Date()
                        }
                    });

                    successCount++;
                    console.log(`[${overallIdx}/${questionsToProcess.length}] ✅ Q#${q.id} saved (${context.examTitle})`);
                } catch (err) {
                    failCount++;
                    console.error(`[${overallIdx}/${questionsToProcess.length}] ❌ Q#${q.id} failed:`, err.message);
                }
            }));

            await new Promise(r => setTimeout(r, DELAY_MS));
        }

        console.log("\n=======================================================");
        console.log(`🎉 Finished Chapter ${chapterId} ("${chapter.name}") via [${provider.toUpperCase()}]! Successfully updated: ${successCount} | Failed: ${failCount}`);
    } catch (e) {
        console.error("Batch error:", e);
    } finally {
        await prisma.$disconnect();
    }
}

runBatch();
