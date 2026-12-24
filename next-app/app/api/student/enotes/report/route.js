import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/server/auth';

const VALID_REPORT_TYPES = new Set([
  'missing_topic',
  'needs_diagram',
  'formatting_issue',
  'factual_error',
  'audio_broken',
  'audio_mismatch',
  'slide_visual_error',
  'other',
]);

export async function POST(request) {
  try {
    const { isAuthenticated, member } = await getAuthenticatedUser();
    if (!isAuthenticated || !member) {
      return NextResponse.json({ error: 'Please sign in to submit feedback.' }, { status: 401 });
    }

    const body = await request.json();
    const contentId = parseInt(body?.contentId, 10);
    const headingIndex = parseInt(body?.headingIndex, 10);
    const headingTitle = String(body?.headingTitle || '').trim();
    const subheading = body?.subheading ? String(body.subheading).trim().slice(0, 300) : null;
    const reportType = String(body?.reportType || '').trim();
    const comment = body?.comment ? String(body.comment).trim().slice(0, 2000) : null;

    if (isNaN(contentId) || isNaN(headingIndex) || headingIndex < 0 || !headingTitle) {
      return NextResponse.json({ error: 'Invalid e-notes topic reference.' }, { status: 400 });
    }
    if (!VALID_REPORT_TYPES.has(reportType)) {
      return NextResponse.json({ error: 'Invalid report type.' }, { status: 400 });
    }

    const content = await prisma.chapter_contents.findUnique({
      where: { id: contentId },
      select: {
        id: true,
        chapter_id: true,
        institute_id: true,
        chapters: { select: { course_id: true } },
      },
    });

    if (!content) {
      return NextResponse.json({ error: 'eNotes content not found.' }, { status: 404 });
    }

    const created = await prisma.enotes_reports.create({
      data: {
        user_id: member.id,
        content_id: content.id,
        course_id: content.chapters?.course_id ?? null,
        chapter_id: content.chapter_id ?? null,
        heading_index: headingIndex,
        heading_title: headingTitle.slice(0, 500),
        subheading,
        report_type: reportType,
        comment,
        status: 'open',
        institute_id: member.institute_id ?? content.institute_id ?? BigInt(10),
      },
    });

    return NextResponse.json({ success: true, id: created.id }, { status: 201 });
  } catch (error) {
    console.error('Error submitting eNotes report:', error);
    return NextResponse.json({ error: 'Failed to submit feedback.' }, { status: 500 });
  }
}
