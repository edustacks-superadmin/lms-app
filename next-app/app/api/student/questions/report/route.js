import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autoResolveQuestionReport } from '@/lib/server/autoResolveReportService';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const { questionId, reportType, comment, memberId } = await request.json();

    const qId = parseInt(questionId, 10);
    if (isNaN(qId)) {
      return NextResponse.json({ error: 'Valid questionId is required' }, { status: 400 });
    }

    let mId = parseInt(memberId, 10);
    if (isNaN(mId) || !mId || mId === 0) {
      mId = 0;
      // 1. Try to resolve member from Supabase session header/cookies
      try {
        const { createClient } = await import('@/lib/supabase-server');
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (user?.email) {
          const mem = await prisma.members.findFirst({
            where: { email: user.email },
            select: { id: true }
          });
          if (mem?.id) mId = mem.id;
        }
      } catch (_) {}

      // 2. Fallback: match most recent active student in member_live_activity (within 20 minutes)
      if (!mId || mId === 0) {
        try {
          const twentyMinsAgo = new Date(Date.now() - 20 * 60 * 1000);
          const recentActive = await prisma.member_live_activity.findFirst({
            where: { last_seen_at: { gte: twentyMinsAgo } },
            orderBy: { last_seen_at: 'desc' },
            select: { member_id: true }
          });
          if (recentActive?.member_id) {
            mId = recentActive.member_id;
          }
        } catch (_) {}
      }
    }

    const report = await prisma.question_reports.create({
      data: {
        question_id: qId,
        user_id: mId,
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

    return NextResponse.json({ success: true, reportId: report.id, autoResolving: true });
  } catch (error) {
    console.error('Error submitting question report:', error);
    return NextResponse.json({ error: error.message || 'Failed to submit report' }, { status: 500 });
  }
}
