import { NextResponse } from 'next/server';
import { generateExamQuestions } from '@/lib/server/aiExamService';

export const dynamic = 'force-dynamic';

export async function POST(request) {
    try {
        const body = await request.json();
        const {
            topic,
            count = 15,
            toughness = 'Competitive Exam Mix',
            examStandard = 'TNPSC / APPSC / SSC-JE',
            referenceText = '',
            subjectName = '',
            provider = 'nvidia'
        } = body;

        if (!topic || !topic.trim()) {
            return NextResponse.json({ success: false, error: 'Topic is required' }, { status: 400 });
        }

        const result = await generateExamQuestions({
            topic: topic.trim(),
            count: Math.min(Math.max(Number(count) || 10, 1), 50),
            toughness,
            examStandard,
            referenceText,
            subjectName,
            provider
        });

        return NextResponse.json({
            success: true,
            questions: result.questions,
            usedProvider: result.usedProvider
        });
    } catch (error) {
        console.error('Error generating questions:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
