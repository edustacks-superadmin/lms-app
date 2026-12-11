import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/server/auth';

const formatMemberInfo = (m) => ({
    name:
        m?.display_name ||
        [m?.first_name, m?.last_name].filter(Boolean).join(' ') ||
        m?.username ||
        'Member',
    photo_url: m?.photo_url || null,
});

export async function GET(request, { params }) {
    try {
        const { id } = await params;
        const postId = parseInt(id, 10);
        if (Number.isNaN(postId)) {
            return NextResponse.json({ error: 'Invalid post ID' }, { status: 400 });
        }

        const comments = await prisma.post_comments.findMany({
            where: { post_id: postId },
            orderBy: { created_at: 'asc' },
        });

        const memberIds = Array.from(
            new Set(comments.map((c) => c.user_id).filter((uid) => uid != null))
        );

        let memberMap = new Map();
        if (memberIds.length > 0) {
            const members = await prisma.members.findMany({
                where: { id: { in: memberIds } },
                select: {
                    id: true,
                    display_name: true,
                    first_name: true,
                    last_name: true,
                    username: true,
                    photo_url: true,
                },
            });
            memberMap = new Map(members.map((m) => [m.id, formatMemberInfo(m)]));
        }

        const formatted = comments.map((c) => ({
            ...c,
            institute_id: c.institute_id != null ? c.institute_id.toString() : null,
            members: memberMap.get(c.user_id) || { name: 'Unknown User', photo_url: null },
        }));

        return NextResponse.json({ data: formatted });
    } catch (error) {
        console.error('Error fetching post comments:', error);
        return NextResponse.json({ error: 'Failed to load comments' }, { status: 500 });
    }
}

export async function POST(request, { params }) {
    try {
        const { isAuthenticated, member } = await getAuthenticatedUser();
        if (!isAuthenticated || !member) {
            return NextResponse.json(
                { error: 'Please log in to leave a comment' },
                { status: 401 }
            );
        }

        const { id } = await params;
        const postId = parseInt(id, 10);
        if (Number.isNaN(postId)) {
            return NextResponse.json({ error: 'Invalid post ID' }, { status: 400 });
        }

        const body = await request.json().catch(() => ({}));
        const content = String(body?.content || '').trim();
        if (!content) {
            return NextResponse.json({ error: 'Comment cannot be empty' }, { status: 400 });
        }

        const created = await prisma.post_comments.create({
            data: {
                post_id: postId,
                user_id: member.id,
                content,
                institute_id: member.institute_id || BigInt(10),
            },
        });

        const memberRow = await prisma.members.findUnique({
            where: { id: member.id },
            select: {
                display_name: true,
                first_name: true,
                last_name: true,
                username: true,
                photo_url: true,
            },
        });

        return NextResponse.json({
            data: {
                ...created,
                institute_id: created.institute_id != null ? created.institute_id.toString() : null,
                members: formatMemberInfo(memberRow),
            },
        });
    } catch (error) {
        console.error('Error adding post comment:', error);
        return NextResponse.json({ error: 'Failed to add comment' }, { status: 500 });
    }
}

export async function DELETE(request, { params }) {
    try {
        const { isAuthenticated, isAdmin, member } = await getAuthenticatedUser();
        if (!isAuthenticated || !member) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(request.url);
        const commentId = parseInt(searchParams.get('commentId') || '', 10);
        if (Number.isNaN(commentId)) {
            return NextResponse.json({ error: 'Invalid comment ID' }, { status: 400 });
        }

        const existing = await prisma.post_comments.findUnique({
            where: { id: commentId },
        });
        if (!existing) {
            return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
        }

        if (!isAdmin && existing.user_id !== member.id) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        await prisma.post_comments.delete({ where: { id: commentId } });
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting post comment:', error);
        return NextResponse.json({ error: 'Failed to delete comment' }, { status: 500 });
    }
}
