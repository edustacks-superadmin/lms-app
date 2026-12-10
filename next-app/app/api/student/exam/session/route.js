import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/server/auth';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export async function GET(request) {
  try {
    const { isAuthenticated, member } = await getAuthenticatedUser();
    if (!isAuthenticated || !member) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const examId = parseInt(searchParams.get('examId'), 10);
    if (isNaN(examId)) {
      return NextResponse.json({ error: 'Invalid examId' }, { status: 400 });
    }

    const session = await prisma.exam_sessions.findUnique({
      where: {
        exam_id_member_id: {
          exam_id: examId,
          member_id: member.id,
        },
      },
    });

    if (!session || (session.expires_at && new Date(session.expires_at) <= new Date())) {
      return NextResponse.json({ session: null });
    }

    return NextResponse.json({ session });
  } catch (error) {
    console.error('Error fetching exam session:', error);
    return NextResponse.json({ error: 'Failed to load exam session' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { isAuthenticated, member } = await getAuthenticatedUser();
    if (!isAuthenticated || !member) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const examId = parseInt(body?.examId, 10);
    if (isNaN(examId)) {
      return NextResponse.json({ error: 'Invalid examId' }, { status: 400 });
    }

    const answers = body?.answers && typeof body.answers === 'object' ? body.answers : {};
    const questionOrder = Array.isArray(body?.questionOrder) ? body.questionOrder : [];
    const markedQuestions = Array.isArray(body?.markedQuestions)
      ? body.markedQuestions.map(n => parseInt(n, 10)).filter(n => !isNaN(n))
      : [];
    const currentQuestionIndex = Math.max(0, parseInt(body?.currentQuestionIndex ?? 0, 10) || 0);
    const timeLeft = Math.max(0, parseInt(body?.timeLeft ?? 0, 10) || 0);
    const isPaused = Boolean(body?.isPaused);
    const isQuizMode = Boolean(body?.isQuizMode);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SEVEN_DAYS_MS);

    const session = await prisma.exam_sessions.upsert({
      where: {
        exam_id_member_id: {
          exam_id: examId,
          member_id: member.id,
        },
      },
      create: {
        exam_id: examId,
        member_id: member.id,
        answers,
        question_order: questionOrder,
        marked_questions: markedQuestions,
        current_question_index: currentQuestionIndex,
        time_left: timeLeft,
        is_paused: isPaused,
        is_quiz_mode: isQuizMode,
        started_at: now,
        last_saved_at: now,
        expires_at: expiresAt,
      },
      update: {
        answers,
        question_order: questionOrder,
        marked_questions: markedQuestions,
        current_question_index: currentQuestionIndex,
        time_left: timeLeft,
        is_paused: isPaused,
        is_quiz_mode: isQuizMode,
        last_saved_at: now,
        expires_at: expiresAt,
        updated_at: now,
      },
    });

    return NextResponse.json({ success: true, id: session.id });
  } catch (error) {
    console.error('Error saving exam session:', error);
    return NextResponse.json({ error: 'Failed to save exam session' }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const { isAuthenticated, member } = await getAuthenticatedUser();
    if (!isAuthenticated || !member) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const examId = parseInt(searchParams.get('examId'), 10);
    if (isNaN(examId)) {
      return NextResponse.json({ error: 'Invalid examId' }, { status: 400 });
    }

    await prisma.exam_sessions.deleteMany({
      where: {
        exam_id: examId,
        member_id: member.id,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting exam session:', error);
    return NextResponse.json({ error: 'Failed to delete exam session' }, { status: 500 });
  }
}
