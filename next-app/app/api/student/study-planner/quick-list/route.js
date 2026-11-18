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

    // 1. Get batches member is in
    const memberBatches = await prisma.batch_members.findMany({
      where: { member_id: memberId },
      select: { batch_id: true }
    });
    const batchIds = memberBatches.map(b => b.batch_id);

    // 2. Get enrolled courses from batches
    let courseIds = [];
    if (batchIds.length > 0) {
      const batchCourses = await prisma.batch_courses.findMany({
        where: { batch_id: { in: batchIds } },
        select: { course_id: true }
      });
      courseIds = [...new Set(batchCourses.map(bc => bc.course_id))];
    }

    // Also get directly enrolled courses if any in enrollments
    const directEnrollments = await prisma.enrollments.findMany({
      where: { member_id: memberId, course_id: { not: null } },
      select: { course_id: true }
    });
    courseIds = [...new Set([...courseIds, ...directEnrollments.map(e => e.course_id)])];

    // Fetch course details
    const courses = courseIds.length > 0
      ? await prisma.courses.findMany({
          where: { id: { in: courseIds } },
          select: { id: true, title: true, slug: true },
          orderBy: { title: 'asc' }
        })
      : [];

    // Fetch active exams that are currently live (opened and not ended)
    const now = new Date();
    const exams = await prisma.exams.findMany({
      where: {
        is_active: true,
        AND: [
          // Enrolled courses or open mock test
          {
            OR: [
              ...(courseIds.length > 0 ? [{ course_id: { in: courseIds } }] : []),
              { course_id: null }
            ]
          },
          // Must already have started (cannot take upcoming future exams)
          {
            OR: [
              { start_date: null },
              { start_date: { lte: now } }
            ]
          },
          // Must not have expired
          {
            OR: [
              { end_date: null },
              { end_date: { gte: now } }
            ]
          }
        ]
      },
      select: {
        id: true,
        title: true,
        duration_minutes: true,
        total_marks: true,
        course_id: true,
        start_date: true,
        end_date: true
      },
      orderBy: { created_at: 'desc' },
      take: 50
    });

    return NextResponse.json({
      courses: serialize(courses),
      exams: serialize(exams)
    });
  } catch (error) {
    console.error('Error fetching study planner quick list:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
