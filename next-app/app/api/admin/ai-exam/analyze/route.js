import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { fetchInstituteServer } from '@/lib/server/institute';
import { analyzeTopic } from '@/lib/server/aiExamService';

export const dynamic = 'force-dynamic';

export async function POST(request) {
    try {
        const body = await request.json();
        const { topic, referenceText, provider = 'nvidia' } = body;

        if (!topic || !topic.trim()) {
            return NextResponse.json({ success: false, error: 'Topic is required' }, { status: 400 });
        }

        const institute = await fetchInstituteServer();
        const instituteId = institute?.id ? BigInt(institute.id) : 10n;

        // Fetch subjects & courses for matching
        const [subjects, courses] = await Promise.all([
            prisma.subjects.findMany({
                where: { institute_id: instituteId },
                select: { id: true, name: true }
            }),
            prisma.courses.findMany({
                where: { institute_id: instituteId, is_archived: false },
                select: { id: true, title: true }
            })
        ]);

        const analysis = await analyzeTopic({
            topic: topic.trim(),
            referenceText,
            subjects,
            courses,
            provider
        });

        return NextResponse.json({
            success: true,
            analysis
        });
    } catch (error) {
        console.error('Error analyzing topic:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
