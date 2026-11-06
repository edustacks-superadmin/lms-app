import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { prisma } from '@/lib/prisma';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

export async function PUT(request, { params }) {
    try {
        const { id } = await params;
        const examId = parseInt(id, 10);
        const body = await request.json();
        const { tags, ...examData } = body;

        // Sanitize slug: never allow empty string "" to avoid unique constraint violations
        if ('slug' in examData) {
            if (!examData.slug || !examData.slug.toString().trim()) {
                examData.slug = null;
            } else {
                examData.slug = examData.slug.toString().trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
            }
        }

        // Update Exam
        const { data: updatedExam, error: examError } = await supabaseAdmin
            .from('exams')
            .update(examData)
            .eq('id', id)
            .select()
            .single();

        if (examError) {
            console.error('Database error (update exam):', examError);
            return NextResponse.json({ error: examError.message }, { status: 500 });
        }

        // If title changed, keep chapter_contents title in sync
        if (examData.title && !isNaN(examId)) {
            try {
                await prisma.chapter_contents.updateMany({
                    where: { exam_id: examId },
                    data: { title: examData.title }
                });
            } catch (syncErr) {
                console.warn('Could not sync chapter_contents title:', syncErr);
            }
        }

        // Update Tags
        if (tags !== undefined) {
            // Delete existing tags
            const { error: deleteError } = await supabaseAdmin
                .from('exam_tags')
                .delete()
                .eq('exam_id', id);

            if (deleteError) {
                console.error('Error deleting tags:', deleteError);
            }

            if (tags.length > 0) {
                const instituteId = examData.institute_id || updatedExam.institute_id;
                const tagRows = tags.map(tagId => ({
                    exam_id: id,
                    tag_id: tagId,
                    institute_id: instituteId
                }));

                const { error: insertError } = await supabaseAdmin
                    .from('exam_tags')
                    .insert(tagRows);

                if (insertError) {
                    console.error('Error inserting tags:', insertError);
                }
            }
        }

        return NextResponse.json(updatedExam);
    } catch (error) {
        console.error('API error (update exam):', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function DELETE(request, { params }) {
    try {
        const { id } = await params;
        const examId = parseInt(id, 10);
        if (isNaN(examId)) {
            return NextResponse.json({ error: 'Invalid exam ID' }, { status: 400 });
        }

        // 1. Delete associated chapter_contents (removes the exam from any chapter/course)
        await prisma.chapter_contents.deleteMany({
            where: {
                OR: [
                    { exam_id: examId },
                    { type: 'exam', exam_id: examId }
                ]
            }
        });

        // 2. Delete associated course_exams
        await prisma.course_exams.deleteMany({
            where: { exam_id: examId }
        });

        // 3. Delete exam_tags
        await prisma.exam_tags.deleteMany({
            where: { exam_id: examId }
        });

        // 4. Delete exam_sections
        await prisma.exam_sections.deleteMany({
            where: { exam_id: examId }
        });

        // 5. Delete exam_questions
        await prisma.exam_questions.deleteMany({
            where: { exam_id: examId }
        });

        // 6. Delete attempts and answers if any
        const attempts = await prisma.exam_attempts.findMany({
            where: { exam_id: examId },
            select: { id: true }
        });
        if (attempts.length > 0) {
            const attemptIds = attempts.map(a => a.id);
            await prisma.exam_answers.deleteMany({
                where: { attempt_id: { in: attemptIds } }
            });
            await prisma.exam_attempts.deleteMany({
                where: { exam_id: examId }
            });
        }

        // 7. Delete the exam record
        await prisma.exams.delete({
            where: { id: examId }
        });

        return NextResponse.json({
            success: true,
            message: 'Exam deleted and removed from all courses and chapters.'
        });
    } catch (error) {
        console.error('Error deleting exam:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
