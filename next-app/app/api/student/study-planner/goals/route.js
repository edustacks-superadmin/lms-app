import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

function serialize(obj) {
  return JSON.parse(
    JSON.stringify(obj, (key, value) => (typeof value === 'bigint' ? value.toString() : value))
  );
}

export async function GET() {
  try {
    const auth = await getAuthenticatedUser();
    if (!auth.isAuthenticated || !auth.member) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const memberId = auth.member.id;
    const userEmail = auth.member.email || auth.user?.email || null;

    let goal = await prisma.student_study_goals.findFirst({
      where: {
        OR: [
          { member_id: memberId },
          ...(userEmail ? [{ user_email: userEmail }] : [])
        ],
        is_active: true
      },
      orderBy: { updated_at: 'desc' }
    });

    let daysRemaining = null;
    if (goal && goal.target_exam_date) {
      const targetDate = new Date(goal.target_exam_date);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      targetDate.setHours(0, 0, 0, 0);
      const diffTime = targetDate.getTime() - today.getTime();
      daysRemaining = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
    }

    return NextResponse.json({
      goal: goal ? serialize(goal) : null,
      daysRemaining
    });
  } catch (error) {
    console.error('Error fetching study goal:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const auth = await getAuthenticatedUser();
    if (!auth.isAuthenticated || !auth.member) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const memberId = auth.member.id;
    const userEmail = auth.member.email || auth.user?.email || null;

    const body = await request.json();
    const { target_exam_name, target_exam_date, daily_target_hours } = body;

    if (!target_exam_name || !target_exam_name.trim()) {
      return NextResponse.json({ error: 'Target exam name is required' }, { status: 400 });
    }

    // Deactivate previous active goals for this student
    await prisma.student_study_goals.updateMany({
      where: {
        OR: [
          { member_id: memberId },
          ...(userEmail ? [{ user_email: userEmail }] : [])
        ],
        is_active: true
      },
      data: { is_active: false }
    });

    // Create new active goal
    const newGoal = await prisma.student_study_goals.create({
      data: {
        member_id: memberId,
        user_email: userEmail,
        target_exam_name: target_exam_name.trim(),
        target_exam_date: target_exam_date ? new Date(target_exam_date) : null,
        daily_target_hours: daily_target_hours ? parseFloat(daily_target_hours) : 3.0,
        is_active: true
      }
    });

    // Log telemetry
    try {
      await prisma.study_planner_telemetry.create({
        data: {
          member_id: memberId,
          user_email: userEmail,
          event_type: 'goal_created',
          metadata: {
            target_exam_name,
            target_exam_date,
            daily_target_hours
          }
        }
      });
    } catch (e) {
      console.warn('Telemetry log failed:', e.message);
    }

    let daysRemaining = null;
    if (newGoal.target_exam_date) {
      const targetDate = new Date(newGoal.target_exam_date);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      targetDate.setHours(0, 0, 0, 0);
      const diffTime = targetDate.getTime() - today.getTime();
      daysRemaining = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
    }

    return NextResponse.json({
      success: true,
      goal: serialize(newGoal),
      daysRemaining
    });
  } catch (error) {
    console.error('Error saving study goal:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
