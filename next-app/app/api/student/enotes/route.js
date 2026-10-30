import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const contentIdParam = searchParams.get('contentId') || searchParams.get('id');

    if (!contentIdParam) {
      return NextResponse.json({ error: 'contentId parameter is required' }, { status: 400 });
    }

    const contentId = parseInt(contentIdParam, 10);
    if (isNaN(contentId)) {
      return NextResponse.json({ error: 'Invalid contentId' }, { status: 400 });
    }

    const content = await prisma.chapter_contents.findUnique({
      where: { id: contentId },
      include: {
        chapters: {
          select: {
            name: true,
            courses: { select: { title: true } }
          }
        }
      }
    });

    if (!content) {
      return NextResponse.json({ error: 'eNotes content not found' }, { status: 404 });
    }

    return NextResponse.json({
      id: content.id,
      title: content.title,
      type: content.type,
      url: content.url,
      description: content.description,
      chapterTitle: content.chapters?.name || null,
      courseTitle: content.chapters?.courses?.title || null
    });
  } catch (error) {
    console.error('Error fetching eNotes content:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
