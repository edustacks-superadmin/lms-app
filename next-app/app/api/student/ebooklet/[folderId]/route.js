import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(request, { params }) {
  try {
    const { folderId } = await params;
    const fId = parseInt(folderId, 10);

    if (isNaN(fId)) {
      return NextResponse.json({ error: 'Invalid folder ID' }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const memberIdParam = searchParams.get('memberId');
    const memberId = memberIdParam ? parseInt(memberIdParam, 10) : null;

    // 1. Fetch folder details
    const folder = await prisma.question_folders.findUnique({
      where: { id: fId },
      select: {
        id: true,
        name: true,
        description: true,
      }
    });

    if (!folder) {
      return NextResponse.json({ error: 'Question folder not found' }, { status: 404 });
    }

    // 2. Fetch folder items with questions and options
    const folderItems = await prisma.question_folder_items.findMany({
      where: { folder_id: fId },
      orderBy: { position: 'asc' },
      include: {
        questions: {
          include: {
            subjects: { select: { id: true, name: true } },
            question_options: {
              orderBy: { option_order: 'asc' },
              select: {
                id: true,
                option_label: true,
                option_text: true,
                is_correct: true
              }
            }
          }
        }
      }
    });

    // 3. Fetch member's bookmarks if memberId provided
    let bookmarkedQuestionIds = new Set();
    if (memberId && !isNaN(memberId)) {
      const qIds = folderItems.map(fi => fi.questions.id);
      const bookmarks = await prisma.bookmarks.findMany({
        where: {
          member_id: memberId,
          question_id: { in: qIds }
        },
        select: { question_id: true }
      });
      bookmarkedQuestionIds = new Set(bookmarks.map(b => b.question_id));
    }

    // 4. Transform into clean booklet format
    const questions = folderItems.map(item => {
      const q = item.questions;
      return {
        id: q.id,
        position: item.position,
        question_text: q.question_text,
        explanation: q.explanation || '',
        difficulty: q.difficulty_level || 'medium',
        subject: q.subjects?.name || 'General',
        is_bookmarked: bookmarkedQuestionIds.has(q.id),
        options: q.question_options.map(o => ({
          id: o.id,
          label: o.option_label,
          text: o.option_text,
          is_correct: o.is_correct
        }))
      };
    });

    return NextResponse.json({
      folder,
      total: questions.length,
      questions
    });
  } catch (error) {
    console.error('Error fetching ebooklet:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
