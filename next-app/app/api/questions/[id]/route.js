import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { prisma } from '@/lib/prisma';
import { isNatQuestion } from '@/utils/natEvaluator';

// Initialize Supabase Admin Client
const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
    try {
        const { id } = await params;

        if (!id) {
            return NextResponse.json({ error: 'Question ID is required' }, { status: 400 });
        }

        // Fetch the question with subject
        const { data: question, error: questionError } = await supabaseAdmin
            .from('questions')
            .select('*, subjects(name, parent_id)')
            .eq('id', id)
            .single();

        if (questionError) {
            console.error('Error fetching question:', questionError);
            return NextResponse.json({ error: questionError.message }, { status: 500 });
        }

        if (!question) {
            return NextResponse.json({ error: 'Question not found' }, { status: 404 });
        }

        // Fetch options, tags in parallel
        const [optionsResult, tagsResult] = await Promise.all([
            supabaseAdmin.from('question_options').select('*').eq('question_id', id),
            supabaseAdmin.from('question_tags').select('*').eq('question_id', id)
        ]);

        // Sort options by order or label
        const options = (optionsResult.data || []).sort((a, b) =>
            (a.option_order ?? 0) - (b.option_order ?? 0) || (a.option_label || '').localeCompare(b.option_label || '')
        );

        // Combine data
        const result = {
            ...question,
            options,
            tags: tagsResult.data || []
        };

        return NextResponse.json({
            success: true,
            data: result
        });

    } catch (err) {
        console.error('API Server Error:', err);
        return NextResponse.json({ error: 'Internal Server Error', details: err.message }, { status: 500 });
    }
}

export async function PUT(request, { params }) {
    try {
        const { id } = await params;
        const body = await request.json();
        const { questionData, options, tags } = body;

        if (!id) return NextResponse.json({ error: 'Question ID required' }, { status: 400 });

        // 1. Prepare Question update payload
        const updatePayload = {
            ...questionData,
            updated_at: new Date()
        };

        if (questionData.marks !== undefined) {
            updatePayload.marks = questionData.marks != null && questionData.marks !== ''
                ? Number(questionData.marks)
                : 1;
        }

        // Determine correct answer label and formatted options json
        const isNat = isNatQuestion(questionData);

        if (isNat) {
            // For NAT questions, answer is an exact numeric value or range ("min to max")
            // Preserve questionData.answer provided by the caller
            updatePayload.answer = questionData.answer !== undefined && questionData.answer !== null && questionData.answer !== ''
                ? String(questionData.answer).trim()
                : null;
            updatePayload.options = [];
        } else if (options && Array.isArray(options) && options.length > 0) {
            const correctOpt = options.find(o => o.is_correct);
            if (correctOpt) {
                updatePayload.answer = (correctOpt.option_label || '').toUpperCase();
            } else {
                updatePayload.answer = null;
            }
            updatePayload.options = options.map((opt, idx) => ({
                label: (opt.option_label || String.fromCharCode(65 + idx)).toUpperCase(),
                text: opt.option_text || ''
            }));
        } else if (options && Array.isArray(options) && options.length === 0) {
            // Options cleared or explicitly empty (e.g. discrepancy/cancelled)
            updatePayload.options = [];
            if (questionData.answer !== undefined && questionData.answer !== null && questionData.answer !== '') {
                updatePayload.answer = String(questionData.answer).trim();
            } else {
                updatePayload.answer = null;
            }
        }

        const { error: matchError } = await supabaseAdmin
            .from('questions')
            .update(updatePayload)
            .eq('id', id);

        if (matchError) throw matchError;

        // 2. Options Update (Delete & Insert cleanly to support adding E, F, etc. or removing options)
        if (options && Array.isArray(options)) {
            const { error: delError } = await supabaseAdmin
                .from('question_options')
                .delete()
                .eq('question_id', id);

            if (delError) throw delError;

            if (options.length > 0) {
                const optionsToInsert = options.map((opt, idx) => ({
                    question_id: parseInt(id, 10),
                    option_label: (opt.option_label || String.fromCharCode(97 + idx)).toLowerCase(),
                    option_text: opt.option_text || '',
                    is_correct: Boolean(opt.is_correct),
                    option_order: idx + 1
                }));

                const { error: optError } = await supabaseAdmin
                    .from('question_options')
                    .insert(optionsToInsert);

                if (optError) throw optError;
            }
        }

        // 3. Update Tags (Delete & Re-insert)
        await supabaseAdmin.from('question_tags').delete().eq('question_id', id);

        if (tags && tags.length > 0) {
            const tagRows = tags.map(t => ({
                question_id: parseInt(id, 10),
                tag_name: t
            }));
            const { error: tagError } = await supabaseAdmin
                .from('question_tags')
                .insert(tagRows);

            if (tagError) throw tagError;
        }

        // 4. Auto-recalculate Accuracy & Re-score Past Attempts
        let updatedAccuracy = null;
        const qIdInt = parseInt(id, 10);
        if (options && Array.isArray(options) && qIdInt) {
            try {
                // Find correct option index in 0-based sorted options
                const sortedOpts = [...options].sort((a, b) =>
                    (a.option_order ?? 0) - (b.option_order ?? 0) ||
                    (a.option_label || '').localeCompare(b.option_label || '')
                );
                const correctIdx = sortedOpts.findIndex(o => o.is_correct);

                if (correctIdx !== -1) {
                    const totalAnswers = await prisma.exam_answers.count({
                        where: { question_id: qIdInt }
                    });

                    if (totalAnswers > 0) {
                        // Find linked exams to check marking scheme
                        const examLinks = await prisma.exam_questions.findMany({
                            where: { question_id: qIdInt },
                            include: { exams: true }
                        });

                        const defaultMarks = Number(examLinks[0]?.marks || examLinks[0]?.exams?.marks_per_question) || 1;
                        const isNegEnabled = Boolean(examLinks[0]?.exams?.negative_marking_enabled);
                        const negMarks = isNegEnabled ? (Number(examLinks[0]?.exams?.negative_marks_per_question) || 0) : 0;

                        // Update exam_answers is_correct & marks_obtained
                        await prisma.$executeRaw`
                            UPDATE exam_answers
                            SET is_correct = (selected_option_index = ${correctIdx}),
                                marks_obtained = CASE
                                    WHEN selected_option_index = ${correctIdx} THEN ${defaultMarks}
                                    WHEN selected_option_index IS NOT NULL AND ${isNegEnabled} = true THEN -${negMarks}
                                    ELSE 0
                                END
                            WHERE question_id = ${qIdInt}
                        `;

                        // Recompute percentage_correct
                        const correctCount = await prisma.exam_answers.count({
                            where: { question_id: qIdInt, is_correct: true }
                        });
                        updatedAccuracy = ((correctCount / totalAnswers) * 100).toFixed(2);

                        await prisma.questions.update({
                            where: { id: qIdInt },
                            data: { percentage_correct: updatedAccuracy }
                        });

                        // Recompute affected attempt scores
                        const affectedAttempts = await prisma.exam_answers.findMany({
                            where: { question_id: qIdInt, attempt_id: { not: null } },
                            select: { attempt_id: true },
                            distinct: ['attempt_id']
                        });

                        for (const { attempt_id } of affectedAttempts) {
                            // Fetch attempt exam details
                            const att = await prisma.exam_attempts.findUnique({
                                where: { id: attempt_id },
                                select: {
                                    id: true,
                                    exams: {
                                        select: {
                                            marks_per_question: true,
                                            negative_marking_enabled: true,
                                            negative_marks_per_question: true
                                        }
                                    }
                                }
                            });
                            const pos = Number(att?.exams?.marks_per_question) || defaultMarks;
                            const neg = Boolean(att?.exams?.negative_marking_enabled) ? (Number(att?.exams?.negative_marks_per_question) || 0) : 0;

                            const aCorrect = await prisma.exam_answers.count({
                                where: { attempt_id, is_correct: true }
                            });
                            const aWrong = await prisma.exam_answers.count({
                                where: { attempt_id, is_correct: false, selected_option_index: { not: null } }
                            });

                            const newScore = Math.max(0, Math.round(((aCorrect * pos) - (aWrong * neg)) * 100) / 100);
                            await prisma.exam_attempts.update({
                                where: { id: attempt_id },
                                data: { score: newScore }
                            });
                        }
                    }
                }
            } catch (syncErr) {
                console.warn('Could not auto-sync accuracy on question update:', syncErr);
            }
        }

        return NextResponse.json({
            success: true,
            percentage_correct: updatedAccuracy
        });

    } catch (err) {
        console.error('API Update Error:', err);
        return NextResponse.json({ error: err.message || 'Update failed' }, { status: 500 });
    }
}
