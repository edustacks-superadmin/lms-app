import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autoResolveQuestionReport } from '@/lib/server/autoResolveReportService';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await request.json();
    const { questionId, reportType, comment, memberId, contentId } = body;

    const qId = parseInt(questionId, 10);
    if (isNaN(qId)) {
      return NextResponse.json({ error: 'Valid questionId is required' }, { status: 400 });
    }

    let mId = parseInt(memberId, 10);
    let cId = parseInt(contentId, 10);

    // 1. Fallback from referer URL if memberId or contentId was omitted
    try {
      const referer = request.headers.get('referer');
      if (referer) {
        const refUrl = new URL(referer);
        if (isNaN(mId) || !mId || mId === 0) {
          const refMid = refUrl.searchParams.get('memberId') || refUrl.searchParams.get('member_id');
          if (refMid) mId = parseInt(refMid, 10);
        }
        if (isNaN(cId) || !cId || cId === 0) {
          const pathMatch = refUrl.pathname.match(/\/ebooklet\/(\d+)/);
          if (pathMatch) cId = parseInt(pathMatch[1], 10);
        }
      }
    } catch (_) {}

    if (isNaN(mId) || !mId || mId === 0) {
      mId = 0;

      // 2. Try to resolve member from Supabase session header/cookies
      try {
        const { createClient } = await import('@/lib/supabase-server');
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (user?.email) {
          const mem = await prisma.members.findFirst({
            where: { email: { equals: user.email.trim(), mode: 'insensitive' } },
            select: { id: true }
          });
          if (mem?.id) mId = mem.id;
        }
      } catch (_) {}

      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

      // 3. If contentId is known, check live activity on that specific content
      if ((!mId || mId === 0) && cId && !isNaN(cId)) {
        try {
          const activeOnContent = await prisma.member_live_activity.findFirst({
            where: {
              content_id: cId,
              last_seen_at: { gte: oneHourAgo }
            },
            orderBy: { last_seen_at: 'desc' },
            select: { member_id: true }
          });
          if (activeOnContent?.member_id) {
            mId = activeOnContent.member_id;
          }
        } catch (_) {}
      }

      // 4. Trace the question's exam, subject, and chapter contents
      if (!mId || mId === 0) {
        try {
          // Check if question is in an exam
          const linkedExam = await prisma.exam_questions.findFirst({
            where: { question_id: qId },
            select: { exam_id: true }
          });

          if (linkedExam?.exam_id) {
            const activeOnExam = await prisma.member_live_activity.findFirst({
              where: {
                exam_id: linkedExam.exam_id,
                last_seen_at: { gte: oneHourAgo }
              },
              orderBy: { last_seen_at: 'desc' },
              select: { member_id: true }
            });
            if (activeOnExam?.member_id) {
              mId = activeOnExam.member_id;
            }
          }

          // Check if question has a subject_id (E-Booklets / E-Notes)
          if (!mId || mId === 0) {
            const qData = await prisma.questions.findUnique({
              where: { id: qId },
              select: { subject_id: true, folder_id: true }
            });

            if (qData?.subject_id) {
              const matchingContents = await prisma.chapter_contents.findMany({
                where: {
                  type: 'ebooklet',
                  url: { contains: String(qData.subject_id) }
                },
                select: { id: true, chapters: { select: { course_id: true } } },
                take: 10
              });

              const contentIds = matchingContents.map(c => c.id);
              if (contentIds.length > 0) {
                const activeOnEbooklet = await prisma.member_live_activity.findFirst({
                  where: {
                    content_id: { in: contentIds },
                    last_seen_at: { gte: oneHourAgo }
                  },
                  orderBy: { last_seen_at: 'desc' },
                  select: { member_id: true }
                });
                if (activeOnEbooklet?.member_id) {
                  mId = activeOnEbooklet.member_id;
                }
              }

              // Check students active in the corresponding course (e.g. course 260)
              if (!mId || mId === 0) {
                const courseIds = matchingContents.map(c => c.chapters?.course_id).filter(Boolean);
                if (courseIds.length > 0) {
                  const activeOnCourse = await prisma.member_live_activity.findFirst({
                    where: {
                      course_id: { in: courseIds },
                      last_seen_at: { gte: oneHourAgo }
                    },
                    orderBy: { last_seen_at: 'desc' },
                    select: { member_id: true }
                  });
                  if (activeOnCourse?.member_id) {
                    mId = activeOnCourse.member_id;
                  }
                }
              }
            }
          }

          // 5. If still not resolved, check who recently submitted a valid report in the last 15 minutes
          if (!mId || mId === 0) {
            const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000);
            const recentReporter = await prisma.question_reports.findFirst({
              where: {
                user_id: { gt: 0 },
                created_at: { gte: fifteenMinsAgo }
              },
              orderBy: { id: 'desc' },
              select: { user_id: true }
            });
            if (recentReporter?.user_id) {
              mId = recentReporter.user_id;
            }
          }
        } catch (resolveErr) {
          console.warn('[Report Route Member Resolution Error]:', resolveErr.message);
        }
      }
    }

    const report = await prisma.question_reports.create({
      data: {
        question_id: qId,
        user_id: mId || 0,
        report_type: reportType || 'Question Mistake / Typo',
        comment: (comment || '').trim(),
        status: 'open',
        institute_id: 10n
      }
    });

    // Launch instant automated AI resolution in background without blocking response
    autoResolveQuestionReport(report.id).catch(err => {
      console.warn(`[AutoResolve Background Warning] Report #${report.id}:`, err.message);
    });

    return NextResponse.json({ success: true, reportId: report.id, resolvedMemberId: mId, autoResolving: true });
  } catch (error) {
    console.error('Error submitting question report:', error);
    return NextResponse.json({ error: error.message || 'Failed to submit report' }, { status: 500 });
  }
}
