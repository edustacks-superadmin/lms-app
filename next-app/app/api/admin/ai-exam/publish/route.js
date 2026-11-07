import { NextResponse } from 'next/server';
import { fetchInstituteServer } from '@/lib/server/institute';
import { saveExamToDatabase } from '@/lib/server/aiExamService';

export const dynamic = 'force-dynamic';

export async function POST(request) {
    try {
        const body = await request.json();
        const {
            title,
            description,
            durationMinutes = 20,
            marksPerQuestion = 1,
            negativeMarks = 0.33,
            subjectId = 5,
            questions = [],
            courseId = null,
            chapterId = null,
            subChapterName = '',
            createSubChapter = false
        } = body;

        if (!title || !title.trim()) {
            return NextResponse.json({ success: false, error: 'Exam title is required' }, { status: 400 });
        }
        if (!questions || questions.length === 0) {
            return NextResponse.json({ success: false, error: 'At least 1 question is required to save an exam' }, { status: 400 });
        }

        const institute = await fetchInstituteServer();
        const instituteId = institute?.id ? BigInt(institute.id) : 10n;

        const result = await saveExamToDatabase({
            title: title.trim(),
            description,
            durationMinutes,
            marksPerQuestion,
            negativeMarks,
            subjectId,
            questions,
            courseId,
            chapterId,
            subChapterName,
            createSubChapter,
            instituteId
        });

        return NextResponse.json({
            success: true,
            exam: result
        });
    } catch (error) {
        console.error('Error publishing exam:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
