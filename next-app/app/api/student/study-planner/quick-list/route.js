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

    // =========================================================================
    // 1. Fetch Enrolled Courses (Mirrors MyCourses.jsx / My Learning 100%)
    // =========================================================================
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Stream A: Manual Enrollments (active / completed)
    const manualEnrollments = await prisma.enrollments.findMany({
      where: {
        member_id: memberId,
        course_id: { not: null },
        status: { in: ['active', 'completed'] },
        OR: [
          { expires_at: null },
          { expires_at: { gte: today } }
        ]
      },
      select: { course_id: true }
    });
    const manualCourseIds = manualEnrollments.map(e => e.course_id);

    // Stream B: Batch Memberships & Subscriptions
    const memberBatches = await prisma.batch_members.findMany({
      where: { member_id: memberId },
      select: { batch_id: true }
    });
    const studentBatches = memberBatches.map(b => b.batch_id);

    let validBatches = [];
    if (studentBatches.length > 0) {
      const subscriptions = await prisma.subscriptions.findMany({
        where: {
          member_id: memberId,
          batch_id: { in: studentBatches }
        },
        select: { batch_id: true, status: true, expires_on: true }
      });

      if (subscriptions.length > 0) {
        validBatches = subscriptions
          .filter(sub => {
            if (sub.status !== 'Active') return false;
            if (sub.expires_on && new Date(sub.expires_on) < today) return false;
            return true;
          })
          .map(sub => sub.batch_id);
      } else {
        // If no explicit subscriptions table entries, grant assigned batches
        validBatches = studentBatches;
      }
    }

    let batchCourseIds = [];
    if (validBatches.length > 0) {
      // B.1 Batch Courses link table
      const batchCourses = await prisma.batch_courses.findMany({
        where: { batch_id: { in: validBatches } },
        select: { course_id: true }
      });
      batchCourseIds = batchCourses.map(bc => bc.course_id);

      // B.2 Courses matching allowed_batches
      const allowedBatchCourses = await prisma.courses.findMany({
        where: {
          allowed_batches: {
            hasSome: validBatches
          }
        },
        select: { id: true }
      });
      batchCourseIds = [...batchCourseIds, ...allowedBatchCourses.map(c => c.id)];
    }

    // Stream C: Product / Order Based Courses (orders status = 'completed')
    let productCourseIds = [];
    const orders = await prisma.orders.findMany({
      where: {
        OR: [
          { member_id: memberId },
          ...(userEmail ? [{ user_email: { equals: userEmail, mode: 'insensitive' } }] : [])
        ],
        status: 'completed'
      },
      select: { product_id: true }
    });
    const purchasedProductIds = orders.map(o => o.product_id).filter(Boolean);

    if (purchasedProductIds.length > 0) {
      const allowedProdCourses = await prisma.courses.findMany({
        where: {
          allowed_products: {
            hasSome: purchasedProductIds
          }
        },
        select: { id: true }
      });
      productCourseIds = allowedProdCourses.map(c => c.id);
    }

    // Stream D: Public / Free Courses
    const publicCourses = await prisma.courses.findMany({
      where: { is_public: true },
      select: { id: true }
    });
    const publicCourseIds = publicCourses.map(c => c.id);

    // Merge and Deduplicate all Course IDs
    const finalCourseIds = Array.from(new Set([
      ...manualCourseIds,
      ...batchCourseIds,
      ...productCourseIds,
      ...publicCourseIds
    ])).filter(Boolean);

    // Fetch full course objects matching MyCourses count
    const courses = finalCourseIds.length > 0
      ? await prisma.courses.findMany({
          where: { id: { in: finalCourseIds } },
          select: { id: true, title: true, slug: true },
          orderBy: { title: 'asc' }
        })
      : [];

    // =========================================================================
    // 2. Fetch Active, Live Exams for Enrolled Courses
    // =========================================================================
    const now = new Date();
    const exams = await prisma.exams.findMany({
      where: {
        is_active: true,
        AND: [
          // Enrolled courses or open mock test
          {
            OR: [
              ...(finalCourseIds.length > 0 ? [{ course_id: { in: finalCourseIds } }] : []),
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
