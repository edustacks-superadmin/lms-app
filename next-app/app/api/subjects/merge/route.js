import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function POST(request) {
    try {
        const body = await request.json();
        const { sourceSubjectId, targetSubjectId, deleteSource = true } = body;

        const sourceId = parseInt(sourceSubjectId);
        const targetId = parseInt(targetSubjectId);

        if (!sourceId || !targetId) {
            return NextResponse.json(
                { error: 'Source and target subject IDs are required.' },
                { status: 400 }
            );
        }

        if (sourceId === targetId) {
            return NextResponse.json(
                { error: 'Cannot merge a subject into itself.' },
                { status: 400 }
            );
        }

        // Verify target exists
        const target = await prisma.subjects.findUnique({
            where: { id: targetId }
        });
        if (!target) {
            return NextResponse.json({ error: 'Target subject not found.' }, { status: 404 });
        }

        const source = await prisma.subjects.findUnique({
            where: { id: sourceId }
        });
        if (!source) {
            return NextResponse.json({ error: 'Source subject not found.' }, { status: 404 });
        }

        // Perform merge inside a transaction
        const result = await prisma.$transaction(async (tx) => {
            // 1. Move all questions from source to target
            const updatedQuestions = await tx.questions.updateMany({
                where: { subject_id: sourceId },
                data: { subject_id: targetId }
            });

            // 2. Re-parent any child subjects from source to target
            const updatedChildren = await tx.subjects.updateMany({
                where: { parent_id: sourceId },
                data: { parent_id: targetId }
            });

            // 3. Delete source subject if requested
            if (deleteSource) {
                await tx.subjects.delete({
                    where: { id: sourceId }
                });
            }

            return {
                questionsMoved: updatedQuestions.count,
                childrenMoved: updatedChildren.count,
                sourceDeleted: Boolean(deleteSource)
            };
        });

        return NextResponse.json({
            success: true,
            sourceName: source.name,
            targetName: target.name,
            ...result
        });
    } catch (err) {
        console.error('Error merging subjects:', err);
        return NextResponse.json(
            { error: err.message || 'Failed to merge subjects.' },
            { status: 500 }
        );
    }
}
