import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function DELETE(request) {
    try {
        const { searchParams } = new URL(request.url);
        let sessionId = searchParams.get('sessionId') || searchParams.get('id');

        if (!sessionId) {
            try {
                const body = await request.json();
                sessionId = body?.sessionId || body?.id;
            } catch (e) {
                // Ignore if body is not JSON
            }
        }

        if (!sessionId) {
            return NextResponse.json({ error: 'sessionId is required' }, { status: 400 });
        }

        const sid = parseInt(sessionId, 10);
        if (isNaN(sid)) {
            return NextResponse.json({ error: 'Invalid sessionId' }, { status: 400 });
        }

        if (!supabaseAdmin) {
            return NextResponse.json({ error: 'Service role key not configured' }, { status: 500 });
        }

        // 1. Fetch the active session
        const { data: session, error: sessionFetchError } = await supabaseAdmin
            .from('exam_sessions')
            .select('*')
            .eq('id', sid)
            .maybeSingle();

        if (sessionFetchError) {
            console.error('Error fetching session:', sessionFetchError);
            return NextResponse.json({ error: sessionFetchError.message }, { status: 500 });
        }

        if (!session) {
            return NextResponse.json({ success: true, message: 'Session already ended' });
        }

        // 2. Fetch exam details
        const { data: exam, error: examError } = await supabaseAdmin
            .from('exams')
            .select('*')
            .eq('id', session.exam_id)
            .maybeSingle();

        if (examError) {
            console.error('Error fetching exam:', examError);
        }

        // 3. Fetch questions and options to accurately score answers
        const { data: qLinks } = await supabaseAdmin
            .from('exam_questions')
            .select('question_id, marks')
            .eq('exam_id', session.exam_id);

        const questionIds = (qLinks || []).map(q => q.question_id);
        let options = [];
        if (questionIds.length > 0) {
            const { data: opts } = await supabaseAdmin
                .from('question_options')
                .select('question_id, id, option_label, is_correct')
                .in('question_id', questionIds);
            options = opts || [];
        }

        const optionsByQ = {};
        options.forEach(opt => {
            if (!optionsByQ[opt.question_id]) optionsByQ[opt.question_id] = [];
            optionsByQ[opt.question_id].push(opt);
        });

        const defaultMark = parseFloat(exam?.marks_per_question) || 1;
        const negativeMark = exam?.negative_marking_enabled ? (parseFloat(exam?.negative_marks_per_question) || 0) : 0;
        const userAnswers = session.answers || {};

        let score = 0;
        let totalMarks = 0;
        const answerRecords = [];

        (qLinks || []).forEach(link => {
            const qId = link.question_id;
            const qMarks = parseFloat(link.marks) || defaultMark;
            totalMarks += qMarks;

            const qOpts = optionsByQ[qId] || [];
            const selectedIdx = userAnswers[qId] !== undefined ? userAnswers[qId] : userAnswers[String(qId)];

            let isCorrect = false;
            if (selectedIdx !== undefined && selectedIdx !== null && qOpts[selectedIdx]) {
                isCorrect = Boolean(qOpts[selectedIdx].is_correct);
                if (isCorrect) {
                    score += qMarks;
                } else {
                    score -= negativeMark;
                }
            }

            answerRecords.push({
                question_id: qId,
                selected_option_index: (selectedIdx !== undefined && selectedIdx !== null) ? selectedIdx : null,
                is_correct: isCorrect
            });
        });

        score = Math.max(0, Math.round(score * 100) / 100);

        // 4. Determine attempt number
        const { count: previousAttempts } = await supabaseAdmin
            .from('exam_attempts')
            .select('*', { count: 'exact', head: true })
            .eq('exam_id', session.exam_id)
            .eq('member_id', session.member_id)
            .not('submitted_at', 'is', null);

        const currentAttemptNumber = (previousAttempts || 0) + 1;

        // 5. Create finalized attempt record in exam_attempts
        const { data: attempt, error: attemptError } = await supabaseAdmin
            .from('exam_attempts')
            .insert([{
                exam_id: session.exam_id,
                course_id: exam?.course_id || null,
                member_id: session.member_id,
                attempt_number: currentAttemptNumber,
                score: score,
                total_marks: totalMarks || exam?.total_marks || 0,
                status: 'completed',
                started_at: session.started_at,
                submitted_at: new Date().toISOString(),
                answers: userAnswers,
                ...(Array.isArray(session.question_order) && session.question_order.length > 0
                    ? { question_order: session.question_order }
                    : {}),
                is_auto_submitted: true,
                is_quiz_mode: session.is_quiz_mode || false
            }])
            .select()
            .single();

        if (attemptError) {
            console.error('Error inserting attempt on end session:', attemptError);
            return NextResponse.json({ error: attemptError.message }, { status: 500 });
        }

        // 6. Insert detailed answer records
        if (answerRecords.length > 0 && attempt?.id) {
            const answersToInsert = answerRecords.map(a => ({
                attempt_id: attempt.id,
                question_id: a.question_id,
                selected_option_index: a.selected_option_index,
                is_correct: a.is_correct
            }));
            const { error: answersError } = await supabaseAdmin
                .from('exam_answers')
                .insert(answersToInsert);

            if (answersError) {
                console.error('Error inserting exam_answers on end session:', answersError);
            }
        }

        // 7. Delete the active session row from exam_sessions
        const { error: deleteError } = await supabaseAdmin
            .from('exam_sessions')
            .delete()
            .eq('id', sid);

        if (deleteError) {
            console.error('Error deleting exam session:', deleteError);
            return NextResponse.json({ error: deleteError.message }, { status: 500 });
        }

        return NextResponse.json({
            success: true,
            attemptId: attempt?.id,
            message: 'Active session ended, graded, and finalized successfully'
        });
    } catch (err) {
        console.error('End session error:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
