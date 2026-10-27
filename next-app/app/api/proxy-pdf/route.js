import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/server/auth';

export async function GET(request) {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
        return NextResponse.json({ error: 'Content ID is required' }, { status: 400 });
    }

    try {
        const contentId = parseInt(id);
        if (isNaN(contentId)) {
            return NextResponse.json({ error: 'Invalid content ID' }, { status: 400 });
        }

        // Fetch content details from database
        const content = await prisma.chapter_contents.findUnique({
            where: { id: contentId },
            select: {
                url: true,
                free_preview: true,
                title: true,
                chapters: {
                    select: { course_id: true }
                }
            }
        });

        if (!content || !content.url) {
            return NextResponse.json({ error: 'PDF Content Record Not Found' }, { status: 404 });
        }

        // If not a free preview, enforce authentication and enrollment check
        if (!content.free_preview) {
            const { user, member, isAdmin } = await getAuthenticatedUser();
            if (!user || !member) {
                return NextResponse.json(
                    { error: 'Authentication required to access paid content' },
                    { status: 401 }
                );
            }

            if (!isAdmin) {
                const courseId = content.chapters?.course_id;
                let hasAccess = false;

                if (courseId) {
                    // Check direct enrollment
                    const enrollment = await prisma.enrollments.findFirst({
                        where: {
                            course_id: courseId,
                            member_id: member.id,
                            status: { in: ['active', 'completed'] }
                        }
                    });

                    if (enrollment) {
                        hasAccess = true;
                    } else {
                        // Check batch enrollment
                        const memberBatches = await prisma.batch_members.findMany({
                            where: { member_id: member.id },
                            select: { batch_id: true }
                        });
                        const batchIds = memberBatches.map(b => b.batch_id);

                        if (batchIds.length > 0) {
                            const batchCourse = await prisma.batch_courses.findFirst({
                                where: {
                                    course_id: courseId,
                                    batch_id: { in: batchIds }
                                }
                            });
                            if (batchCourse) {
                                hasAccess = true;
                            }
                        }
                    }
                }

                if (!hasAccess) {
                    return NextResponse.json(
                        { error: 'Access denied: You are not enrolled in this course' },
                        { status: 403 }
                    );
                }
            }
        }

        // Fetch and stream the PDF
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 25000);

        const response = await fetch(content.url, {
            signal: controller.signal,
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; EdustacksBot/1.0)'
            }
        });
        clearTimeout(timeout);

        if (!response.ok) {
            return NextResponse.json(
                { error: 'Failed to fetch PDF from source' },
                { status: 502 }
            );
        }

        const responseHeaders = new Headers();
        responseHeaders.set('Content-Type', 'application/pdf');
        responseHeaders.set('Cache-Control', 'private, no-cache, no-store, must-revalidate');
        responseHeaders.set('X-Content-Title', encodeURIComponent(content.title));

        if (response.headers.get('content-length')) {
            responseHeaders.set('Content-Length', response.headers.get('content-length'));
        }

        return new NextResponse(response.body, {
            status: 200,
            headers: responseHeaders,
        });

    } catch (error) {
        console.error('Proxy PDF error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
