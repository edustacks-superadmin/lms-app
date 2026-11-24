import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { processBatchOfQuestions } from '@/lib/server/bulkAiBatchHandler';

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
                        explanation: true,
                        question_text: true,
                        question_options: {
                            select: { option_text: true }
                        }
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
        const withImages = items.filter(i => {
            const qHasImg = /<img\b/i.test(i.questions?.question_text || '');
            const optHasImg = (i.questions?.question_options || []).some(o => /<img\b/i.test(o.option_text || ''));
            return qHasImg || optHasImg;
        });

        return NextResponse.json({
            success: true,
            folderName: folder.name,
            totalQuestions,
            withoutExplanationCount: withoutExplanation.length,
            withExplanationCount: totalQuestions - withoutExplanation.length,
            withImagesCount: withImages.length,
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
            mode = 'explanations_only', // 'explanations_only' | 'full_rectify' | 'format_questions' | 'image_to_text'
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
                            explanation: true,
                            question_text: true,
                            question_options: {
                                select: { option_text: true }
                            }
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
            if (mode === 'image_to_text') {
                if (onlyMissing) {
                    targets = targets.filter(i => {
                        const qHasImg = /<img\b/i.test(i.questions?.question_text || '');
                        const optHasImg = (i.questions?.question_options || []).some(o => /<img\b/i.test(o.option_text || ''));
                        return qHasImg || optHasImg;
                    });
                }
            } else if (onlyMissing && mode !== 'format_questions' && mode !== 'balance_options') {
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
            const result = await processBatchOfQuestions({
                questionIds,
                mode,
                requestedProvider
            });
            return NextResponse.json(result);
        }

        return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    } catch (err) {
        console.error('Bulk AI Explanation API Error:', err);
        return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
    }
}
