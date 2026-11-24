import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { processBatchOfQuestions } from '@/lib/server/bulkAiBatchHandler';

export const dynamic = 'force-dynamic';

// GET /api/exams/[id]/bulk-ai-explanations - Fetch exam explanation statistics
export async function GET(request, { params }) {
    try {
        const { id } = await params;
        const examId = parseInt(id);

        if (isNaN(examId)) {
            return NextResponse.json({ error: 'Invalid exam ID' }, { status: 400 });
        }

        const exam = await prisma.exams.findUnique({
            where: { id: examId },
            select: { id: true, title: true }
        });

        if (!exam) {
            return NextResponse.json({ error: 'Exam not found' }, { status: 404 });
        }

        const eqList = await prisma.exam_questions.findMany({
            where: { exam_id: examId },
            orderBy: { order: 'asc' },
            select: { question_id: true, order: true }
        });

        const qIds = eqList.map(eq => eq.question_id).filter(Boolean);
        const questions = qIds.length > 0 ? await prisma.questions.findMany({
            where: { id: { in: qIds } },
            select: {
                id: true,
                explanation: true,
                question_text: true,
                question_options: {
                    select: { option_text: true }
                }
            }
        }) : [];

        const qMap = new Map(questions.map(q => [q.id, q]));
        const orderedQuestions = eqList.map(eq => qMap.get(eq.question_id)).filter(Boolean);

        const totalQuestions = orderedQuestions.length;
        const withoutExplanation = orderedQuestions.filter(q => {
            const exp = q.explanation;
            return !exp || exp.trim().length < 10;
        });
        const withImages = orderedQuestions.filter(q => {
            const qHasImg = /<img\b/i.test(q.question_text || '');
            const optHasImg = (q.question_options || []).some(o => /<img\b/i.test(o.option_text || ''));
            return qHasImg || optHasImg;
        });

        return NextResponse.json({
            success: true,
            examName: exam.title,
            folderName: exam.title, // for compatibility
            totalQuestions,
            withoutExplanationCount: withoutExplanation.length,
            withExplanationCount: totalQuestions - withoutExplanation.length,
            withImagesCount: withImages.length,
            targetQuestionIds: withoutExplanation.map(q => q.id),
            allQuestionIds: orderedQuestions.map(q => q.id)
        });
    } catch (err) {
        console.error('Error fetching exam bulk explanation stats:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

// POST /api/exams/[id]/bulk-ai-explanations - Get target question IDs or process batch
export async function POST(request, { params }) {
    try {
        const { id } = await params;
        const examId = parseInt(id);

        if (isNaN(examId)) {
            return NextResponse.json({ error: 'Invalid exam ID' }, { status: 400 });
        }

        const body = await request.json();
        const {
            action = 'process_batch',
            questionIds = [],
            mode = 'explanations_only', // 'explanations_only' | 'full_rectify' | 'format_questions' | 'image_to_text'
            provider: requestedProvider = 'nvidia'
        } = body;

        // Action 1: Get Target Questions according to user selection / options
        if (action === 'get_targets') {
            const { onlyMissing = true, selectedIds = [] } = body;
            const eqList = await prisma.exam_questions.findMany({
                where: { exam_id: examId },
                orderBy: { order: 'asc' },
                select: { question_id: true }
            });

            const qIds = eqList.map(eq => eq.question_id).filter(Boolean);
            const questions = qIds.length > 0 ? await prisma.questions.findMany({
                where: { id: { in: qIds } },
                select: {
                    id: true,
                    explanation: true,
                    question_text: true,
                    question_options: {
                        select: { option_text: true }
                    }
                }
            }) : [];

            const qMap = new Map(questions.map(q => [q.id, q]));
            let targets = eqList.map(eq => qMap.get(eq.question_id)).filter(Boolean);

            if (Array.isArray(selectedIds) && selectedIds.length > 0) {
                const selSet = new Set(selectedIds.map(Number));
                targets = targets.filter(q => selSet.has(q.id));
            }

            if (mode === 'image_to_text') {
                if (onlyMissing) {
                    targets = targets.filter(q => {
                        const qHasImg = /<img\b/i.test(q.question_text || '');
                        const optHasImg = (q.question_options || []).some(o => /<img\b/i.test(o.option_text || ''));
                        return qHasImg || optHasImg;
                    });
                }
            } else if (onlyMissing && mode !== 'format_questions' && mode !== 'balance_options') {
                targets = targets.filter(q => {
                    const exp = q.explanation;
                    return !exp || exp.trim().length < 10;
                });
            }

            return NextResponse.json({
                success: true,
                questionIds: targets.map(q => q.id),
                totalTargets: targets.length
            });
        }

        // Action 2: Process a batch of question IDs
        if (action === 'process_batch') {
            const result = await processBatchOfQuestions({
                questionIds,
                mode,
                requestedProvider
            });
            return NextResponse.json(result);
        }

        return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    } catch (err) {
        console.error('Exam Bulk AI Explanation API Error:', err);
        return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
    }
}
