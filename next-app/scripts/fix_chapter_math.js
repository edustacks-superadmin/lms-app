const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { cleanMathHTML } = require('./clean_math');

async function fixChapterMath() {
    const chapterId = 17;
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

    const examIds = chapter.chapter_contents.map(c => c.exam_id).filter(Boolean);
    const examQuestions = await prisma.exam_questions.findMany({
        where: { exam_id: { in: examIds } },
        select: { question_id: true }
    });

    const uniqueIds = Array.from(new Set(examQuestions.map(eq => eq.question_id).filter(Boolean)));
    const questions = await prisma.questions.findMany({
        where: {
            id: { in: uniqueIds },
            explanation: { not: null }
        },
        select: { id: true, explanation: true }
    });

    console.log(`Processing ${questions.length} questions in Chapter 17...`);
    let updated = 0;

    for (const q of questions) {
        const cleaned = cleanMathHTML(q.explanation);
        if (cleaned !== q.explanation) {
            await prisma.questions.update({
                where: { id: q.id },
                data: {
                    explanation: cleaned,
                    updated_at: new Date()
                }
            });
            updated++;
        }
    }

    console.log(`Successfully cleaned math in ${updated} questions!`);
    await prisma.$disconnect();
}

fixChapterMath().catch(console.error);
