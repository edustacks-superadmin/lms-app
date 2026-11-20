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
    if (isNaN(mId) || !mId) {
      mId = 0;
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
