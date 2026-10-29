import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function POST(request) {
  try {
    const { memberId, questionId } = await request.json();

    const mId = parseInt(memberId, 10);
    const qId = parseInt(questionId, 10);

    if (isNaN(mId) || isNaN(qId)) {
      return NextResponse.json({ error: 'Valid memberId and questionId are required' }, { status: 400 });
    }

    const existing = await prisma.bookmarks.findUnique({
      where: {
        member_id_question_id: {
          member_id: mId,
          question_id: qId
        }
      }
    });

    if (existing) {
      await prisma.bookmarks.delete({
        where: { id: existing.id }
      });
      return NextResponse.json({ bookmarked: false });
    } else {
      await prisma.bookmarks.create({
        data: {
          member_id: mId,
          question_id: qId,
          institute_id: 10n
        }
      });
      return NextResponse.json({ bookmarked: true });
    }
  } catch (error) {
    console.error('Error toggling bookmark:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
