import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { fetchInstituteServer } from '@/lib/server/institute';

export const dynamic = 'force-dynamic';

export async function GET(request) {
    try {
        const institute = await fetchInstituteServer();
        const instituteId = institute?.id ? BigInt(institute.id) : 10n;

        // Fetch courses
        const courses = await prisma.courses.findMany({
            where: {
                institute_id: instituteId,
                is_archived: false
            },
            select: {
                id: true,
                title: true
            },
            orderBy: { title: 'asc' }
        });

        // Fetch chapters with their parent relations
        const chapters = await prisma.chapters.findMany({
            where: {
                institute_id: instituteId
            },
            select: {
                id: true,
                name: true,
                course_id: true,
                parent_id: true,
                order: true
            },
            orderBy: { order: 'asc' }
        });

        // Fetch subjects
        const subjects = await prisma.subjects.findMany({
            where: {
                institute_id: instituteId
            },
            select: {
                id: true,
                name: true
            },
            orderBy: { name: 'asc' }
        });

        return NextResponse.json({
            success: true,
            courses,
            chapters,
            subjects
        });
    } catch (error) {
        console.error('Error fetching AI Exam metadata:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
