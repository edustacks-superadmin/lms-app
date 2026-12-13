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

        // 2. Fetch Exam Questions + Options in 2 queries total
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

        // 3. Build arrays for a single bulk SQL UPDATE on exam_answers
        const updQIds = [];
        const updCorrectIdxs = [];
        const updQMarks = [];

        for (const q of questions) {
            const options = q.question_options || [];
            options.sort((a, b) =>
                (a.option_order ?? 0) - (b.option_order ?? 0) ||
                (a.option_label || '').localeCompare(b.option_label || '')
            );
            const correctIdx = options.findIndex(o => o.is_correct);
            if (correctIdx !== -1) {
                updQIds.push(q.id);
                updCorrectIdxs.push(correctIdx);
                updQMarks.push(eqMap.get(q.id) || posMarks);
            }
        }

        if (updQIds.length > 0) {
            await prisma.$executeRaw`
                UPDATE exam_answers ea
                SET
                    is_correct = (ea.selected_option_index = v.correct_idx),
                    marks_obtained = CASE
                        WHEN ea.selected_option_index = v.correct_idx THEN v.q_marks
                        WHEN ea.selected_option_index IS NOT NULL AND ${isNegative} = true THEN -${negMarks}
                        ELSE 0
                    END
                FROM UNNEST(${updQIds}::int[], ${updCorrectIdxs}::int[], ${updQMarks}::double precision[])
                    AS v(q_id, correct_idx, q_marks)
                WHERE ea.question_id = v.q_id
                  AND ea.attempt_id IN (SELECT id FROM exam_attempts WHERE exam_id = ${examId})
            `;
        }

        // 4. Bulk recalculate question percentage_correct in a single SQL statement
        if (qIds.length > 0) {
            await prisma.$executeRaw`
                UPDATE questions q
                SET percentage_correct = ROUND((s.correct_cnt::numeric / NULLIF(s.total_cnt, 0)) * 100, 2)::text
                FROM (
                    SELECT
                        question_id,
                        COUNT(*) AS total_cnt,
                        COUNT(*) FILTER (WHERE is_correct = true) AS correct_cnt
                    FROM exam_answers
                    WHERE question_id = ANY(${qIds}::int[])
                    GROUP BY question_id
                ) s
                WHERE q.id = s.question_id AND s.total_cnt > 0
            `;
        }

        // 5. Bulk recalculate exam_attempts scores in a single SQL statement (preserving offline/manual attempts)
        const attempts = await prisma.exam_attempts.findMany({
            where: { exam_id: examId },
            select: { id: true, answers: true }
        });

        const nonOfflineAttemptIds = [];
        let skippedOfflineAttemptsCount = 0;
        for (const attempt of attempts) {
            const isOffline = Boolean(
                attempt.answers?._meta?.is_offline ||
                attempt.answers?.is_offline ||
                attempt.answers?._meta?.source === 'manual_offline_entry'
            );
            if (isOffline) {
                skippedOfflineAttemptsCount++;
            } else {
                nonOfflineAttemptIds.push(attempt.id);
            }
        }

        let rescoredAttemptsCount = 0;
        if (nonOfflineAttemptIds.length > 0) {
            const updatedRows = await prisma.$executeRaw`
                UPDATE exam_attempts att
                SET score = GREATEST(
                    0,
                    ROUND(
                        ((s.correct_cnt * ${posMarks}) - (s.wrong_cnt * ${negMarks}))::numeric,
                        2
                    )::double precision
                )
                FROM (
                    SELECT
                        attempt_id,
                        COUNT(*) AS total_cnt,
                        COUNT(*) FILTER (WHERE is_correct = true) AS correct_cnt,
                        COUNT(*) FILTER (WHERE is_correct = false AND selected_option_index IS NOT NULL) AS wrong_cnt
                    FROM exam_answers
                    WHERE attempt_id = ANY(${nonOfflineAttemptIds}::int[])
                    GROUP BY attempt_id
                ) s
                WHERE att.id = s.attempt_id AND s.total_cnt > 0
            `;
            rescoredAttemptsCount = Number(updatedRows) || 0;
            skippedOfflineAttemptsCount += Math.max(0, nonOfflineAttemptIds.length - rescoredAttemptsCount);
        }

        return NextResponse.json({
            success: true,
            examId,
            examTitle: exam.title,
            questionsReevaluated: questions.length,
            attemptsRescored: rescoredAttemptsCount,
            offlineAttemptsSkipped: skippedOfflineAttemptsCount,
            updatedQuestionsStats: []
        });

    } catch (err) {
        console.error('API Exam Rescore Error:', err);
        return NextResponse.json({ error: err.message || 'Failed to re-score exam' }, { status: 500 });
    }
}
