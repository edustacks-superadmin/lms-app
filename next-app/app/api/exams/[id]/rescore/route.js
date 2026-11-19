import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function POST(request, { params }) {
    try {
        const { id } = await params;
        const examId = parseInt(id, 10);

        if (!examId || isNaN(examId)) {
            return NextResponse.json({ error: 'Valid Exam ID is required' }, { status: 400 });
        }

        let body = {};
        try {
            body = await request.json();
        } catch (_) {}

        const targetQuestionId = body.questionId ? parseInt(body.questionId, 10) : null;

        // 1. Fetch Exam Configuration
        const exam = await prisma.exams.findUnique({
            where: { id: examId },
            select: {
                id: true,
                title: true,
                marks_per_question: true,
                negative_marking_enabled: true,
                negative_marks_per_question: true,
                total_marks: true
            }
        });

        if (!exam) {
            return NextResponse.json({ error: 'Exam not found' }, { status: 404 });
        }

        const posMarks = Number(exam.marks_per_question) || 1;
        const isNegative = Boolean(exam.negative_marking_enabled);
        const negMarks = isNegative ? (Number(exam.negative_marks_per_question) || 0) : 0;

        // 2. Fetch Exam Questions
        const examQuestionsWhere = { exam_id: examId };
        if (targetQuestionId) {
            examQuestionsWhere.question_id = targetQuestionId;
        }

        const examQuestions = await prisma.exam_questions.findMany({
            where: examQuestionsWhere
        });

        if (examQuestions.length === 0) {
            return NextResponse.json({ error: 'No questions found for this exam' }, { status: 404 });
        }

        const qIds = examQuestions.map(eq => eq.question_id).filter(Boolean);
        const questions = await prisma.questions.findMany({
            where: { id: { in: qIds } },
            include: {
                question_options: {
                    orderBy: { option_order: 'asc' }
                }
            }
        });

        const eqMap = new Map();
        examQuestions.forEach(eq => eqMap.set(eq.question_id, Number(eq.marks) || posMarks));

        // Fetch all attempts for this exam
        const attempts = await prisma.exam_attempts.findMany({
            where: { exam_id: examId },
            select: { id: true, score: true, answers: true }
        });
        const attemptIds = attempts.map(a => a.id);

        const updatedQuestionsStats = [];

        // 3. Re-evaluate each question's answers
        for (const q of questions) {
            const options = q.question_options || [];
            options.sort((a, b) =>
                (a.option_order ?? 0) - (b.option_order ?? 0) ||
                (a.option_label || '').localeCompare(b.option_label || '')
            );

            const correctIdx = options.findIndex(o => o.is_correct);
            const qMarks = eqMap.get(q.id) || posMarks;

            if (correctIdx !== -1 && attemptIds.length > 0) {
                // Update exam_answers for this exam's attempts
                await prisma.$executeRaw`
                    UPDATE exam_answers
                    SET is_correct = (selected_option_index = ${correctIdx}),
                        marks_obtained = CASE
                            WHEN selected_option_index = ${correctIdx} THEN ${qMarks}
                            WHEN selected_option_index IS NOT NULL AND ${isNegative} = true THEN -${negMarks}
                            ELSE 0
                        END
                    WHERE question_id = ${q.id}
                      AND attempt_id IN (SELECT id FROM exam_attempts WHERE exam_id = ${examId})
                `;
            }

            // Recalculate accuracy for this question across all its answers
            const totalAnswers = await prisma.exam_answers.count({
                where: { question_id: q.id }
            });

            if (totalAnswers > 0) {
                const correctCount = await prisma.exam_answers.count({
                    where: { question_id: q.id, is_correct: true }
                });
                const newAccuracy = ((correctCount / totalAnswers) * 100).toFixed(2);

                await prisma.questions.update({
                    where: { id: q.id },
                    data: { percentage_correct: newAccuracy }
                });

                updatedQuestionsStats.push({
                    question_id: q.id,
                    totalAnswers,
                    correctCount,
                    newAccuracy
                });
            }
        }

        // 4. Recalculate Total Scores for all Attempts of this Exam
        let rescoredAttemptsCount = 0;
        let skippedOfflineAttemptsCount = 0;
        for (const attempt of attempts) {
            // Check if attempt is an offline/manual attempt or has no recorded question answers
            const isOffline = Boolean(
                attempt.answers?._meta?.is_offline ||
                attempt.answers?.is_offline ||
                attempt.answers?._meta?.source === 'manual_offline_entry'
            );

            const totalAnswersForAttempt = await prisma.exam_answers.count({
                where: { attempt_id: attempt.id }
            });

            // Offline attempts with manually recorded scores (and no question-level answers) must NEVER be overwritten to 0
            if (isOffline || totalAnswersForAttempt === 0) {
                skippedOfflineAttemptsCount++;
                continue;
            }

            const correctCount = await prisma.exam_answers.count({
                where: { attempt_id: attempt.id, is_correct: true }
            });

            const wrongCount = await prisma.exam_answers.count({
                where: {
                    attempt_id: attempt.id,
                    is_correct: false,
                    selected_option_index: { not: null }
                }
            });

            const calculatedScore = Math.max(
                0,
                Math.round(((correctCount * posMarks) - (wrongCount * negMarks)) * 100) / 100
            );

            await prisma.exam_attempts.update({
                where: { id: attempt.id },
                data: { score: calculatedScore }
            });
            rescoredAttemptsCount++;
        }

        return NextResponse.json({
            success: true,
            examId,
            examTitle: exam.title,
            questionsReevaluated: questions.length,
            attemptsRescored: rescoredAttemptsCount,
            offlineAttemptsSkipped: skippedOfflineAttemptsCount,
            updatedQuestionsStats
        });

    } catch (err) {
        console.error('API Exam Rescore Error:', err);
        return NextResponse.json({ error: err.message || 'Failed to re-score exam' }, { status: 500 });
    }
}
