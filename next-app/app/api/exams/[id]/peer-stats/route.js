import prisma from '@/lib/prisma';

export async function GET(req, { params }) {
    try {
        const { id } = await params;
        const examId = parseInt(id, 10);

        if (!examId || isNaN(examId)) {
            return Response.json({ success: false, error: 'Invalid exam ID' }, { status: 400 });
        }

        // Count total submitted attempts for this exam
        const attemptsCountResult = await prisma.$queryRaw`
            SELECT COUNT(*)::int as "total"
            FROM exam_attempts
            WHERE exam_id = ${examId} AND submitted_at IS NOT NULL;
        `;
        const totalAttempts = attemptsCountResult[0]?.total || 0;

        if (totalAttempts === 0) {
            return Response.json({
                success: true,
                examId,
                totalAttempts: 0,
                stats: {}
            }, {
                headers: {
                    'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60'
                }
            });
        }

        // Fetch aggregated peer statistics per question
        const rawStats = await prisma.$queryRaw`
            SELECT 
                ea.question_id as "questionId",
                COUNT(*)::int as "totalAttempts",
                COUNT(*) FILTER (WHERE ea.is_correct = true)::int as "correctCount",
                ROUND((COUNT(*) FILTER (WHERE ea.is_correct = true)::numeric / NULLIF(COUNT(*), 0)) * 100, 1)::float as "accuracyPct",
                COUNT(*) FILTER (WHERE ea.selected_option_index = 0)::int as "opt0",
                COUNT(*) FILTER (WHERE ea.selected_option_index = 1)::int as "opt1",
                COUNT(*) FILTER (WHERE ea.selected_option_index = 2)::int as "opt2",
                COUNT(*) FILTER (WHERE ea.selected_option_index = 3)::int as "opt3",
                COUNT(*) FILTER (WHERE ea.selected_option_index IS NULL)::int as "skipped"
            FROM exam_answers ea
            JOIN exam_attempts a ON ea.attempt_id = a.id
            WHERE a.exam_id = ${examId} AND a.submitted_at IS NOT NULL
            GROUP BY ea.question_id;
        `;

        const statsMap = {};

        rawStats.forEach(row => {
            const qAttempts = row.totalAttempts || 1;
            const acc = row.accuracyPct ?? 0;

            let difficulty = 'medium';
            if (acc >= 75) difficulty = 'easy';
            else if (acc < 45) difficulty = 'hard';

            const opt0Pct = Math.round(((row.opt0 || 0) / qAttempts) * 1000) / 10;
            const opt1Pct = Math.round(((row.opt1 || 0) / qAttempts) * 1000) / 10;
            const opt2Pct = Math.round(((row.opt2 || 0) / qAttempts) * 1000) / 10;
            const opt3Pct = Math.round(((row.opt3 || 0) / qAttempts) * 1000) / 10;
            const skippedPct = Math.round(((row.skipped || 0) / qAttempts) * 1000) / 10;

            statsMap[row.questionId] = {
                questionId: row.questionId,
                totalAttempts: qAttempts,
                correctCount: row.correctCount || 0,
                accuracyPct: acc,
                difficulty, // 'easy' | 'medium' | 'hard'
                breakdown: {
                    0: opt0Pct,
                    1: opt1Pct,
                    2: opt2Pct,
                    3: opt3Pct
                },
                skippedPct
            };
        });

        return Response.json({
            success: true,
            examId,
            totalAttempts,
            stats: statsMap
        }, {
            headers: {
                'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120'
            }
        });
    } catch (err) {
        console.error('[Exam Peer Stats API] Error:', err);
        return Response.json({ success: false, error: err.message }, { status: 500 });
    }
}
