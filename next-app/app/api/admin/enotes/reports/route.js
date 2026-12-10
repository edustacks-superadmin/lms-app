import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/server/auth';

export async function GET(request) {
  try {
    const { isAdmin } = await getAuthenticatedUser();
    if (!isAdmin) {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '15', 10)));
    const status = searchParams.get('status') || 'all';
    const reportType = searchParams.get('reportType') || 'all';
    const search = (searchParams.get('search') || '').trim();

    const where = {};
    if (status !== 'all') where.status = status;
    if (reportType !== 'all') where.report_type = reportType;
    if (search) {
      where.OR = [
        { heading_title: { contains: search, mode: 'insensitive' } },
        { subheading: { contains: search, mode: 'insensitive' } },
        { comment: { contains: search, mode: 'insensitive' } },
        { chapter_contents: { title: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [total, reports, groupedStats] = await Promise.all([
      prisma.enotes_reports.count({ where }),
      prisma.enotes_reports.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          chapter_contents: {
            select: {
              id: true,
              title: true,
              chapter_id: true,
              url: true,
              chapters: {
                select: {
                  id: true,
                  name: true,
                  courses: { select: { id: true, title: true } },
                },
              },
            },
          },
        },
      }),
      prisma.enotes_reports.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    const userIds = [...new Set(reports.map(r => r.user_id))];
    const users = userIds.length > 0
      ? await prisma.members.findMany({
          where: { id: { in: userIds } },
          select: { id: true, display_name: true, username: true, email: true },
        })
      : [];
    const userMap = new Map(users.map(u => [u.id, u]));

    const serialized = reports.map(r => {
      let headingContent = '';
      try {
        const parsed = r.chapter_contents?.url ? JSON.parse(r.chapter_contents.url) : null;
        headingContent = parsed?.headings?.[r.heading_index]?.content || '';
      } catch {
        headingContent = '';
      }
      const reporter = userMap.get(r.user_id);

      return {
        id: r.id,
        user_id: r.user_id,
        reporter_name: reporter?.display_name || reporter?.username || reporter?.email || `Student #${r.user_id}`,
        reporter_email: reporter?.email || null,
        content_id: r.content_id,
        content_title: r.chapter_contents?.title || `Content #${r.content_id}`,
        chapter_id: r.chapter_id ?? r.chapter_contents?.chapter_id ?? null,
        chapter_name: r.chapter_contents?.chapters?.name || null,
        course_id: r.course_id ?? r.chapter_contents?.chapters?.courses?.id ?? null,
        course_title: r.chapter_contents?.chapters?.courses?.title || null,
        heading_index: r.heading_index,
        heading_title: r.heading_title,
        subheading: r.subheading,
        report_type: r.report_type,
        comment: r.comment,
        status: r.status,
        resolution_note: r.resolution_note,
        created_at: r.created_at,
        resolved_at: r.resolved_at,
        heading_content: headingContent,
      };
    });

    const stats = { open: 0, in_progress: 0, resolved: 0, rejected: 0, total: 0 };
    for (const g of groupedStats) {
      stats[g.status] = g._count._all;
      stats.total += g._count._all;
    }

    return NextResponse.json({
      reports: serialized,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      stats,
    });
  } catch (error) {
    console.error('Error fetching eNotes reports:', error);
    return NextResponse.json({ error: 'Failed to load eNotes reports' }, { status: 500 });
  }
}
