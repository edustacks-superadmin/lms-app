import { NextResponse } from 'next/server';
import { submitExamAttemptAction } from '@/app/actions/exam';

export async function POST(request) {
  try {
    const body = await request.json();
    const result = await submitExamAttemptAction({
      examId: body?.examId,
      answers: body?.answers || {},
      tabSwitches: body?.tabSwitches || 0,
      isAutoSubmitted: Boolean(body?.isAutoSubmitted),
      courseId: body?.courseId || null,
      questionOrder: body?.questionOrder || null,
    });

    if (!result || !result.success) {
      return NextResponse.json(
        { success: false, error: result?.error || 'Failed to submit exam' },
        { status: 400 }
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error in /api/student/exam/submit:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
