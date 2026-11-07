import { NextResponse } from 'next/server';
import { regenerateSingleQuestion } from '@/lib/server/aiExamService';

export const dynamic = 'force-dynamic';

export async function POST(request) {
    try {
        const body = await request.json();
        const {
            topic,
            existingQuestion,
            reason,
            toughness = 'Medium',
            examStandard = 'TNPSC / APPSC / SSC-JE',
            provider = 'nvidia'
        } = body;

        if (!topic || !existingQuestion) {
            return NextResponse.json({ success: false, error: 'Topic and existingQuestion are required' }, { status: 400 });
        }

        const result = await regenerateSingleQuestion({
            topic,
            existingQuestion,
            reason,
            toughness,
            examStandard,
            provider
        });

        return NextResponse.json({
            success: true,
            question: result.question,
            usedProvider: result.usedProvider
        });
    } catch (error) {
        console.error('Error regenerating question:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
