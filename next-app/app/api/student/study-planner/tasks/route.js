import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

function serialize(obj) {
  return JSON.parse(
    JSON.stringify(obj, (key, value) => (typeof value === 'bigint' ? value.toString() : value))
  );
}

// Calculate streak
async function calculateStreak(memberId, userEmail) {
  try {
    const completedTasks = await prisma.student_study_tasks.findMany({
      where: {
        OR: [
          { member_id: memberId },
          ...(userEmail ? [{ user_email: userEmail }] : [])
        ],
        status: 'completed'
      },
      select: { scheduled_date: true },
      distinct: ['scheduled_date'],
      orderBy: { scheduled_date: 'desc' }
    });

    if (!completedTasks.length) return 0;

    const dates = completedTasks.map(t => {
      const d = new Date(t.scheduled_date);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });

    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;

    let streak = 0;
    let checkDate = new Date();

    // If today is completed, start checking from today; otherwise if yesterday was completed, start from yesterday
    if (dates.includes(todayStr)) {
      checkDate = today;
    } else if (dates.includes(yesterdayStr)) {
      checkDate = yesterday;
    } else {
      return 0;
    }

    while (true) {
      const curStr = `${checkDate.getFullYear()}-${String(checkDate.getMonth() + 1).padStart(2, '0')}-${String(checkDate.getDate()).padStart(2, '0')}`;
      if (dates.includes(curStr)) {
        streak++;
        checkDate.setDate(checkDate.getDate() - 1);
      } else {
        break;
      }
    }

    return streak;
  } catch (err) {
    console.warn('Streak calculation failed:', err);
    return 0;
  }
}

export async function GET(request) {
  try {
    const auth = await getAuthenticatedUser();
    if (!auth.isAuthenticated || !auth.member) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const memberId = auth.member.id;
    const userEmail = auth.member.email || auth.user?.email || null;

    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get('date');
    const startDateParam = searchParams.get('startDate');
    const endDateParam = searchParams.get('endDate');

    const userCondition = {
      OR: [
        { member_id: memberId },
        ...(userEmail ? [{ user_email: userEmail }] : [])
      ]
    };

    let whereClause = { ...userCondition };

    if (dateParam) {
      const d = new Date(dateParam);
      whereClause.scheduled_date = d;
    } else if (startDateParam && endDateParam) {
      whereClause.scheduled_date = {
        gte: new Date(startDateParam),
        lte: new Date(endDateParam)
      };
    }

    const tasks = await prisma.student_study_tasks.findMany({
      where: whereClause,
      orderBy: [
        { scheduled_date: 'asc' },
        { id: 'asc' }
      ]
    });

    // Also get summary counts for today
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const todayDate = new Date(todayStr);

    const todayTasks = await prisma.student_study_tasks.findMany({
      where: {
        ...userCondition,
        scheduled_date: todayDate
      }
    });

    const streak = await calculateStreak(memberId, userEmail);

    const todayTotal = todayTasks.length;
    const todayCompleted = todayTasks.filter(t => t.status === 'completed').length;
    const todayMinutesPlanned = todayTasks.reduce((acc, t) => acc + (t.duration_minutes || 0), 0);
    const todayMinutesCompleted = todayTasks
      .filter(t => t.status === 'completed')
      .reduce((acc, t) => acc + (t.duration_minutes || 0), 0);

    return NextResponse.json({
      tasks: serialize(tasks),
      todaySummary: {
        date: todayStr,
        total: todayTotal,
        completed: todayCompleted,
        minutesPlanned: todayMinutesPlanned,
        minutesCompleted: todayMinutesCompleted,
        percentage: todayTotal > 0 ? Math.round((todayCompleted / todayTotal) * 100) : 0,
        streak
      }
    });
  } catch (error) {
    console.error('Error fetching study tasks:', error);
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
    const {
      scheduled_date,
      title,
      task_type = 'custom',
      duration_minutes = 30,
      exam_id = null,
      exam_title = null,
      content_id = null,
      content_title = null,
      course_id = null,
      course_title = null,
      notes = null,
      goal_id = null
    } = body;

    if (!scheduled_date) {
      return NextResponse.json({ error: 'scheduled_date is required' }, { status: 400 });
    }
    if (!title || !title.trim()) {
      return NextResponse.json({ error: 'Title is required' }, { status: 400 });
    }

    const task = await prisma.student_study_tasks.create({
      data: {
        member_id: memberId,
        user_email: userEmail,
        goal_id: goal_id ? parseInt(goal_id, 10) : null,
        scheduled_date: new Date(scheduled_date),
        title: title.trim(),
        task_type: task_type || 'custom',
        duration_minutes: duration_minutes ? parseInt(duration_minutes, 10) : 30,
        exam_id: exam_id ? parseInt(exam_id, 10) : null,
        exam_title: exam_title || null,
        content_id: content_id ? parseInt(content_id, 10) : null,
        content_title: content_title || null,
        course_id: course_id ? parseInt(course_id, 10) : null,
        course_title: course_title || null,
        notes: notes || null,
        status: 'pending'
      }
    });

    // Log telemetry
    try {
      await prisma.study_planner_telemetry.create({
        data: {
          member_id: memberId,
          user_email: userEmail,
          event_type: 'task_created',
          metadata: {
            taskId: task.id,
            taskType: task_type,
            scheduledDate: scheduled_date,
            duration: duration_minutes,
            hasLinkedExam: !!exam_id,
            hasLinkedContent: !!content_id
          }
        }
      });
    } catch (e) {
      console.warn('Telemetry log failed:', e.message);
    }

    return NextResponse.json({
      success: true,
      task: serialize(task)
    });
  } catch (error) {
    console.error('Error creating study task:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const auth = await getAuthenticatedUser();
    if (!auth.isAuthenticated || !auth.member) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const memberId = auth.member.id;
    const userEmail = auth.member.email || auth.user?.email || null;

    const body = await request.json();
    const { id, status, scheduled_date, notes, title, duration_minutes, isRollover } = body;

    if (!id) {
      return NextResponse.json({ error: 'Task ID is required' }, { status: 400 });
    }

    // Verify ownership
    const existing = await prisma.student_study_tasks.findFirst({
      where: {
        id: parseInt(id, 10),
        OR: [
          { member_id: memberId },
          ...(userEmail ? [{ user_email: userEmail }] : [])
        ]
      }
    });

    if (!existing) {
      return NextResponse.json({ error: 'Task not found or access denied' }, { status: 404 });
    }

    const updateData = {};

    if (status !== undefined) {
      updateData.status = status;
      if (status === 'completed') {
        updateData.completed_at = new Date();
      } else if (status === 'pending') {
        updateData.completed_at = null;
      }
    }

    if (scheduled_date) {
      updateData.scheduled_date = new Date(scheduled_date);
    }
    if (notes !== undefined) updateData.notes = notes;
    if (title !== undefined) updateData.title = title.trim();
    if (duration_minutes !== undefined) updateData.duration_minutes = parseInt(duration_minutes, 10);

    const updatedTask = await prisma.student_study_tasks.update({
      where: { id: existing.id },
      data: updateData
    });

    // Log telemetry
    try {
      const eventType = isRollover
        ? 'task_rolled_over'
        : status === 'completed'
        ? 'task_completed'
        : 'task_updated';

      await prisma.study_planner_telemetry.create({
        data: {
          member_id: memberId,
          user_email: userEmail,
          event_type: eventType,
          metadata: {
            taskId: updatedTask.id,
            status: updatedTask.status,
            previousDate: existing.scheduled_date,
            newDate: updatedTask.scheduled_date,
            isRollover: !!isRollover
          }
        }
      });
    } catch (e) {
      console.warn('Telemetry log failed:', e.message);
    }

    return NextResponse.json({
      success: true,
      task: serialize(updatedTask)
    });
  } catch (error) {
    console.error('Error updating study task:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const auth = await getAuthenticatedUser();
    if (!auth.isAuthenticated || !auth.member) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const memberId = auth.member.id;
    const userEmail = auth.member.email || auth.user?.email || null;

    const { searchParams } = new URL(request.url);
    let id = searchParams.get('id');

    if (!id) {
      try {
        const body = await request.json();
        id = body?.id;
      } catch {}
    }

    if (!id) {
      return NextResponse.json({ error: 'Task ID is required' }, { status: 400 });
    }

    const existing = await prisma.student_study_tasks.findFirst({
      where: {
        id: parseInt(id, 10),
        OR: [
          { member_id: memberId },
          ...(userEmail ? [{ user_email: userEmail }] : [])
        ]
      }
    });

    if (!existing) {
      return NextResponse.json({ error: 'Task not found or access denied' }, { status: 404 });
    }

    await prisma.student_study_tasks.delete({
      where: { id: existing.id }
    });

    // Log telemetry
    try {
      await prisma.study_planner_telemetry.create({
        data: {
          member_id: memberId,
          user_email: userEmail,
          event_type: 'task_deleted',
          metadata: { taskId: existing.id, title: existing.title }
        }
      });
    } catch (e) {
      console.warn('Telemetry log failed:', e.message);
    }

    return NextResponse.json({ success: true, deletedId: existing.id });
  } catch (error) {
    console.error('Error deleting study task:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
