import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { prisma } from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

// GET: Helper search for members and exams for the manual attempt modal
export async function GET(request) {
    try {
        const auth = await getAuthenticatedUser();
        if (!auth.isAdmin && process.env.NODE_ENV !== 'development') {
            return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
        }

        const { searchParams } = new URL(request.url);
        const type = searchParams.get('type') || 'search';
        const q = (searchParams.get('q') || searchParams.get('search') || '').trim();

        if (type === 'members') {
            if (!q) {
                // Return latest 10 members
                const { data: members, error } = await supabaseAdmin
                    .from('members')
                    .select('id, display_name, first_name, last_name, email, phone_number')
                    .order('created_at', { ascending: false })
                    .limit(10);
                if (error) throw error;
                return NextResponse.json({ members: members || [] });
            }

            const isNumeric = !isNaN(parseInt(q)) && /^\d+$/.test(q);
            let query = supabaseAdmin
                .from('members')
                .select('id, display_name, first_name, last_name, email, phone_number');

            if (isNumeric) {
                query = query.or(`id.eq.${parseInt(q)},phone_number.ilike.%${q}%`);
            } else {
                query = query.or(`display_name.ilike.%${q}%,email.ilike.%${q}%,first_name.ilike.%${q}%,last_name.ilike.%${q}%`);
            }

            const { data: members, error } = await query.limit(15);
            if (error) throw error;

            return NextResponse.json({ members: members || [] });
        }

        if (type === 'exams') {
            if (!q) {
                const { data: exams, error } = await supabaseAdmin
                    .from('exams')
                    .select('id, title, total_marks, duration_minutes, number_of_questions, course_id')
                    .order('created_at', { ascending: false })
                    .limit(15);
                if (error) throw error;
                return NextResponse.json({ exams: exams || [] });
            }

            const isNumeric = !isNaN(parseInt(q)) && /^\d+$/.test(q);
            let query = supabaseAdmin
                .from('exams')
                .select('id, title, total_marks, duration_minutes, number_of_questions, course_id');

            if (isNumeric) {
                query = query.or(`id.eq.${parseInt(q)},title.ilike.%${q}%`);
            } else {
                query = query.ilike('title', `%${q}%`);
            }

            const { data: exams, error } = await query.limit(15);
            if (error) throw error;

            return NextResponse.json({ exams: exams || [] });
        }

        if (type === 'courses') {
            const { data: courses, error } = await supabaseAdmin
                .from('courses')
                .select('id, title')
                .or('is_archived.is.null,is_archived.eq.false')
                .order('title', { ascending: true })
                .limit(50);
            if (error) throw error;
            return NextResponse.json({ courses: courses || [] });
        }

        return NextResponse.json({ error: 'Invalid search type' }, { status: 400 });

    } catch (error) {
        console.error('Manual attempt search error:', error);
        return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
    }
}

// POST: Record single or multiple offline/manual test attempts
export async function POST(request) {
    try {
        const auth = await getAuthenticatedUser();
        if (!auth.isAdmin && process.env.NODE_ENV !== 'development') {
            return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
        }

        const body = await request.json();
        const incomingAttempts = Array.isArray(body.attempts) ? body.attempts : [body];

        if (incomingAttempts.length === 0) {
            return NextResponse.json({ error: 'No attempt data provided' }, { status: 400 });
        }

        const createdRecords = [];

        for (const item of incomingAttempts) {
            const memberId = parseInt(item.member_id);
            const examId = parseInt(item.exam_id);
            const score = parseFloat(item.score);

            if (isNaN(memberId) || isNaN(examId)) {
                return NextResponse.json({
                    error: `Invalid member_id (${item.member_id}) or exam_id (${item.exam_id})`
                }, { status: 400 });
            }

            if (isNaN(score) || score < 0) {
                return NextResponse.json({
                    error: `Valid non-negative score is required for member ${memberId} and exam ${examId}`
                }, { status: 400 });
            }

            // Verify member exists
            const { data: member, error: memberErr } = await supabaseAdmin
                .from('members')
                .select('id, institute_id, display_name, email')
                .eq('id', memberId)
                .single();

            if (memberErr || !member) {
                return NextResponse.json({ error: `Member ID ${memberId} not found` }, { status: 404 });
            }

            // Verify exam exists
            const { data: exam, error: examErr } = await supabaseAdmin
                .from('exams')
                .select('id, title, total_marks, institute_id, course_id')
                .eq('id', examId)
                .single();

            if (examErr || !exam) {
                return NextResponse.json({ error: `Exam ID ${examId} not found` }, { status: 404 });
            }

            // Determine attempt count for this student on this exam
            const { count: existingAttemptsCount } = await supabaseAdmin
                .from('exam_attempts')
                .select('id', { count: 'exact', head: true })
                .eq('member_id', memberId)
                .eq('exam_id', examId);

            const nextAttemptNumber = (existingAttemptsCount || 0) + 1;
            const totalMarks = item.total_marks ? parseFloat(item.total_marks) : (parseFloat(exam.total_marks) || 100);
            const submittedAt = item.submitted_at || item.exam_date
                ? new Date(item.submitted_at || item.exam_date).toISOString()
                : new Date().toISOString();
            const startedAt = item.started_at
                ? new Date(item.started_at).toISOString()
                : submittedAt;

            const courseId = item.course_id ? parseInt(item.course_id) : (exam.course_id ? parseInt(exam.course_id) : null);

            // Record payload
            const attemptPayload = {
                exam_id: examId,
                member_id: memberId,
                score: score,
                total_marks: totalMarks,
                started_at: startedAt,
                submitted_at: submittedAt,
                status: 'completed',
                institute_id: exam.institute_id || member.institute_id || 10,
                attempt_number: nextAttemptNumber,
                course_id: courseId,
                is_quiz_mode: false,
                tab_switches: 0,
                is_auto_submitted: false,
                answers: {
                    ...(item.answers || {}),
                    _meta: {
                        is_offline: true,
                        source: 'manual_offline_entry',
                        entered_by: auth?.member?.display_name || auth?.user?.email || 'admin',
                        notes: item.notes || 'Recorded via Admin Offline Entry'
                    }
                }
            };

            const { data: insertedAttempt, error: insertError } = await supabaseAdmin
                .from('exam_attempts')
                .insert(attemptPayload)
                .select('*')
                .single();

            if (insertError) {
                console.error('Error inserting manual exam attempt:', insertError);
                return NextResponse.json({
                    error: `Failed to insert attempt for exam ${examId}: ${insertError.message}`
                }, { status: 500 });
            }

            // If answers mapping with question marks/correctness is provided, insert into exam_answers
            if (item.question_answers && Array.isArray(item.question_answers) && item.question_answers.length > 0) {
                const answerRows = item.question_answers.map(qa => ({
                    attempt_id: insertedAttempt.id,
                    question_id: qa.question_id,
                    selected_option_index: qa.selected_option_index ?? null,
                    is_correct: Boolean(qa.is_correct),
                    marks_obtained: qa.marks_obtained !== undefined ? parseFloat(qa.marks_obtained) : (qa.is_correct ? 1 : 0),
                    institute_id: insertedAttempt.institute_id
                }));

                await supabaseAdmin.from('exam_answers').insert(answerRows);
            }

            createdRecords.push(insertedAttempt);
        }

        return NextResponse.json({
            success: true,
            message: `Successfully recorded ${createdRecords.length} offline attempt(s)`,
            count: createdRecords.length,
            data: createdRecords
        });

    } catch (error) {
        console.error('Manual attempt POST error:', error);
        return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
    }
}
