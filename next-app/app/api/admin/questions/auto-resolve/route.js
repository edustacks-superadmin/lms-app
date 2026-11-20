import { NextResponse } from 'next/server';
import { autoResolveQuestionReport, autoResolveAllOpenReports } from '@/lib/server/autoResolveReportService';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(request) {
  try {
    let body = {};
    try {
      body = await request.json();
    } catch (_) {}

    const { reportId, allOpen, limit } = body;

    if (reportId) {
      const result = await autoResolveQuestionReport(parseInt(reportId, 10));
      return NextResponse.json(result);
    }

    if (allOpen) {
      const batchResult = await autoResolveAllOpenReports(limit || 30);
      return NextResponse.json(batchResult);
    }

    return NextResponse.json({ error: 'Please specify reportId or allOpen: true' }, { status: 400 });
  } catch (error) {
    console.error('Error in auto-resolve route:', error);
    return NextResponse.json({ error: error.message || 'Auto-resolve failed' }, { status: 500 });
  }
}
