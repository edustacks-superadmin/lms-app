const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const apiKey = process.env.ANTHROPIC_API_KEY || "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";

async function generateConciseExplanation(question, options, context, maxRetries = 3) {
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
2. Keep it SHORT & PUNCHY (2 to 4 sentences, 50 to 90 words MAXIMUM). Do NOT write lengthy essays or long lists of every option.
3. State the direct reason, governing formula, or Indian Standard code clause (e.g. IS 456, IS 800, IRC).
4. ALWAYS finish every sentence completely. Never leave any sentence, bracket, or thought incomplete.

REQUIRED FORMAT:
<p><strong>Correct Answer: (${correctLabel}) ${correctText}</strong></p>
<p><strong>Explanation:</strong> [Concise 2-4 sentences explaining why the answer is correct, citing the formula or IS code, and briefly clarifying why other options do not apply.]</p>`;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            const response = await fetch("https://api.anthropic.com/v1/messages", {
                method: "POST",
                headers: {
                    "x-api-key": apiKey,
                    "anthropic-version": "2023-06-01",
                    "content-type": "application/json"
                },
                body: JSON.stringify({
                    model: "claude-haiku-4-5",
                    max_tokens: 800, // Generous limit to guarantee no cut-offs
                    temperature: 0.1,
                    messages: [{ role: "user", content: prompt }]
                })
            });

            if (response.status === 429) {
                console.warn(`[Rate limit 429] Waiting ${(attempt * 2)}s...`);
                await new Promise(r => setTimeout(r, attempt * 2000));
                continue;
            }

            const data = await response.json();
            if (data.error) {
                throw new Error(data.error.message);
            }

            let text = data.content[0].text.trim();
            if (text.startsWith("```html")) text = text.slice(7);
            if (text.startsWith("```")) text = text.slice(3);
            if (text.endsWith("```")) text = text.slice(0, -3);
            return text.trim();
        } catch (err) {
            if (attempt === maxRetries) throw err;
            await new Promise(r => setTimeout(r, 1500));
        }
    }
}

async function runBatch(forceAll = false, limit = null) {
    try {
        console.log("🚀 Starting Concise Explanation Generation for Chapters 1 & 2...");

        const targetChapterIds = [49, 50]; // Engineering Mechanics, Mechanics of Structure

        const chapters = await prisma.chapters.findMany({
            where: { id: { in: targetChapterIds } },
            include: {
                chapter_contents: {
                    where: { type: 'exam' }
                }
            }
        });

        const chapterMap = Object.fromEntries(chapters.map(c => [c.id, c.name]));
        const examMap = {};
        for (const ch of chapters) {
            for (const c of ch.chapter_contents) {
                if (c.exam_id) examMap[c.exam_id] = { examTitle: c.title, chapterName: chapterMap[ch.id] };
            }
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

        // Fetch questions in chapters 1 & 2
        // If forceAll is true, regenerate all questions in Chapters 1 & 2 to ensure short, non-truncated format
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
            take: limit || undefined
        });

        console.log(`📋 Found ${questionsToProcess.length} questions to process in Chapters 1 & 2 (forceAll=${forceAll}).`);

        let successCount = 0;
        let failCount = 0;
        const CONCURRENCY = 4;

        for (let i = 0; i < questionsToProcess.length; i += CONCURRENCY) {
            const chunk = questionsToProcess.slice(i, i + CONCURRENCY);

            await Promise.all(chunk.map(async (q, idx) => {
                const overallIdx = i + idx + 1;
                const context = qToExam[q.id] || { chapterName: 'Civil Engineering', examTitle: 'Test' };

                try {
                    const explanationHtml = await generateConciseExplanation(q, q.question_options, context);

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

            await new Promise(r => setTimeout(r, 400));
        }

        console.log("\n=======================================================");
        console.log(`🎉 Finished! Successfully updated: ${successCount} questions | Failed: ${failCount}`);
    } catch (e) {
        console.error("Batch error:", e);
    } finally {
        await prisma.$disconnect();
    }
}

// Arguments: forceAll (default true to fix truncated), limit (optional)
const forceAll = process.argv.includes('--force');
const limitArg = process.argv.find(arg => /^\d+$/.test(arg)) ? parseInt(process.argv.find(arg => /^\d+$/.test(arg)), 10) : null;

runBatch(forceAll, limitArg);
