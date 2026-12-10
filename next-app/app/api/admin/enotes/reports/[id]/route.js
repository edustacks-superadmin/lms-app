import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/server/auth';

const VALID_STATUSES = new Set(['open', 'in_progress', 'resolved', 'rejected']);

export async function PATCH(request, { params }) {
  try {
    const { isAdmin } = await getAuthenticatedUser();
    if (!isAdmin) {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const { id } = await params;
    const reportId = parseInt(id, 10);
    if (isNaN(reportId)) {
      return NextResponse.json({ error: 'Invalid report ID' }, { status: 400 });
    }

    const body = await request.json();
    const { status, resolutionNote, updatedHeadingContent } = body || {};

    const existing = await prisma.enotes_reports.findUnique({
      where: { id: reportId },
      include: { chapter_contents: { select: { id: true, url: true } } },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Report not found' }, { status: 404 });
    }

    // If admin edited the section markdown/figures inline, update chapter_contents.url atomically
    if (typeof updatedHeadingContent === 'string') {
      const rawUrl = existing.chapter_contents?.url;
      if (!rawUrl) {
        return NextResponse.json({ error: 'Target eNotes payload is empty' }, { status: 400 });
      }
      const payload = JSON.parse(rawUrl);
      if (!Array.isArray(payload.headings) || !payload.headings[existing.heading_index]) {
        return NextResponse.json({ error: 'Target heading index not found in eNotes' }, { status: 400 });
      }
      // Ensure </figure> is followed by a blank line so following markdown headings parse cleanly
      const normalizedContent = updatedHeadingContent.replace(/<\/figure>\s*(?!\n\n)/g, '</figure>\n\n');
      payload.headings[existing.heading_index].content = normalizedContent;

      await prisma.chapter_contents.update({
        where: { id: existing.content_id },
        data: { url: JSON.stringify(payload) },
      });
    }

    const nextStatus = status && VALID_STATUSES.has(status)
      ? status
      : (typeof updatedHeadingContent === 'string' ? 'resolved' : existing.status);

    const updatedReport = await prisma.enotes_reports.update({
      where: { id: reportId },
      data: {
        status: nextStatus,
        resolution_note: resolutionNote !== undefined ? resolutionNote : existing.resolution_note,
        resolved_at: nextStatus === 'resolved' ? new Date() : null,
      },
    });

    return NextResponse.json({
      success: true,
      report: {
        ...updatedReport,
        institute_id: updatedReport.institute_id ? updatedReport.institute_id.toString() : null,
      },
    });
  } catch (error) {
    console.error('Error updating eNotes report:', error);
    return NextResponse.json({ error: error.message || 'Failed to update report' }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const { isAdmin } = await getAuthenticatedUser();
    if (!isAdmin) {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const { id } = await params;
    const reportId = parseInt(id, 10);
    if (isNaN(reportId)) {
      return NextResponse.json({ error: 'Invalid report ID' }, { status: 400 });
    }

    await prisma.enotes_reports.delete({ where: { id: reportId } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting eNotes report:', error);
    return NextResponse.json({ error: 'Failed to delete report' }, { status: 500 });
  }
}
