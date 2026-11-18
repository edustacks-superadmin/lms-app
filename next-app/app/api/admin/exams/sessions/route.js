import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

async function evaluateAndFinalizeSession(session, exam, qLinks, optionsByQ) {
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
            selected_option_index: (selectedIdx !== undefined && selectedIdx !== null) ? Number(selectedIdx) : null,
            is_correct: isCorrect
        });
    });

    score = Math.max(0, Math.round(score * 100) / 100);

    // Determine attempt number
    const { count: previousAttempts } = await supabaseAdmin
        .from('exam_attempts')
        .select('*', { count: 'exact', head: true })
        .eq('exam_id', session.exam_id)
        .eq('member_id', session.member_id)
        .not('submitted_at', 'is', null);

    const currentAttemptNumber = (previousAttempts || 0) + 1;

    // Create finalized attempt record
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
            started_at: session.started_at || session.created_at,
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
        throw new Error(`Attempt insert error: ${attemptError.message}`);
    }

    // Insert detailed answer records
    if (answerRecords.length > 0 && attempt?.id) {
        const answersToInsert = answerRecords.map(a => ({
            attempt_id: attempt.id,
            question_id: a.question_id,
            selected_option_index: a.selected_option_index,
            is_correct: a.is_correct
        }));
        await supabaseAdmin.from('exam_answers').insert(answersToInsert);
    }

    // Delete session from exam_sessions
    await supabaseAdmin.from('exam_sessions').delete().eq('id', session.id);

    return {
        sessionId: session.id,
        memberId: session.member_id,
        attemptId: attempt?.id,
        score: score,
        totalMarks: totalMarks
    };
}

export async function DELETE(request) {
    try {
        const { searchParams } = new URL(request.url);
        let sessionId = searchParams.get('sessionId') || searchParams.get('id');

        if (!sessionId) {
            try {
                const body = await request.json();
                sessionId = body?.sessionId || body?.id;
            } catch (e) {}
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

        const { data: session } = await supabaseAdmin
            .from('exam_sessions')
            .select('*')
            .eq('id', sid)
            .maybeSingle();

        if (!session) {
            return NextResponse.json({ success: true, message: 'Session already ended' });
        }

        const { data: exam } = await supabaseAdmin
            .from('exams')
            .select('*')
            .eq('id', session.exam_id)
            .maybeSingle();

        const { data: qLinks } = await supabaseAdmin
            .from('exam_questions')
            .select('question_id, marks')
            .eq('exam_id', session.exam_id);

        const questionIds = (qLinks || []).map(q => q.question_id);
        const { data: opts } = await supabaseAdmin
            .from('question_options')
            .select('question_id, id, option_label, is_correct')
            .in('question_id', questionIds);

        const optionsByQ = {};
        (opts || []).forEach(opt => {
            if (!optionsByQ[opt.question_id]) optionsByQ[opt.question_id] = [];
            optionsByQ[opt.question_id].push(opt);
        });

        const result = await evaluateAndFinalizeSession(session, exam, qLinks, optionsByQ);
        return NextResponse.json({
            success: true,
            attemptId: result.attemptId,
            message: 'Active session ended, graded, and finalized successfully'
        });
    } catch (err) {
        console.error('End session error:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

// POST: Batch finalize expired or all sessions for an exam
export async function POST(request) {
    try {
        const body = await request.json().catch(() => ({}));
        const examId = parseInt(body.examId, 10);
        const action = body.action || 'finalize_expired'; // 'finalize_expired' | 'finalize_all'

        if (!examId || isNaN(examId)) {
            return NextResponse.json({ error: 'Valid examId is required' }, { status: 400 });
        }

        if (!supabaseAdmin) {
            return NextResponse.json({ error: 'Service role key not configured' }, { status: 500 });
        }

        const { data: exam } = await supabaseAdmin
            .from('exams')
            .select('*')
            .eq('id', examId)
            .single();

        if (!exam) {
            return NextResponse.json({ error: 'Exam not found' }, { status: 404 });
        }

        const isExamWindowClosed = exam.end_date && new Date(exam.end_date) <= new Date();

        // If action is finalize_expired but the exam hasn't ended, only finalize sessions whose individual time expired
        const { data: sessions } = await supabaseAdmin
            .from('exam_sessions')
            .select('*')
            .eq('exam_id', examId);

        if (!sessions || sessions.length === 0) {
            return NextResponse.json({ success: true, count: 0, message: 'No active sessions to finalize' });
        }

        let targetSessions = sessions;
        if (action === 'finalize_expired' && !isExamWindowClosed) {
            targetSessions = sessions.filter(s => (s.time_left !== null && s.time_left <= 0));
        }

        if (targetSessions.length === 0) {
            return NextResponse.json({ success: true, count: 0, message: 'No expired sessions found' });
        }

        const { data: qLinks } = await supabaseAdmin
            .from('exam_questions')
            .select('question_id, marks')
            .eq('exam_id', examId);

        const questionIds = (qLinks || []).map(q => q.question_id);
        const { data: opts } = await supabaseAdmin
            .from('question_options')
            .select('question_id, id, option_label, is_correct')
            .in('question_id', questionIds);

        const optionsByQ = {};
        (opts || []).forEach(opt => {
            if (!optionsByQ[opt.question_id]) optionsByQ[opt.question_id] = [];
            optionsByQ[opt.question_id].push(opt);
        });

        const results = [];
        for (const session of targetSessions) {
            try {
                const res = await evaluateAndFinalizeSession(session, exam, qLinks, optionsByQ);
                results.push(res);
            } catch (sessionErr) {
                console.error(`Failed to finalize session ${session.id}:`, sessionErr);
            }
        }

        return NextResponse.json({
            success: true,
            count: results.length,
            results,
            message: `Finalized and graded ${results.length} sessions successfully`
        });
    } catch (err) {
        console.error('Batch finalize error:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
