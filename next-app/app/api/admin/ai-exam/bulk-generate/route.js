import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { fetchInstituteServer } from '@/lib/server/institute';
import { analyzeTopic, generateExamQuestions, saveExamToDatabase } from '@/lib/server/aiExamService';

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
            provider = 'nvidia',
            courseId = null,
            chapterId = null,
            subChapterName = '',
            createSubChapter = false,
            subjectId = null,
            durationMinutes = null
        } = body;

        if (!topic || !topic.trim()) {
            return NextResponse.json({ success: false, error: 'Topic is required' }, { status: 400 });
        }

        const institute = await fetchInstituteServer();
        const instituteId = institute?.id ? BigInt(institute.id) : 10n;

        // 1. Quick analyze to derive best title and subject
        let finalTitle = topic.trim();
        let finalSubjectId = subjectId;

        try {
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

            if (analysis.suggestedTitle) finalTitle = analysis.suggestedTitle;
            if (!finalSubjectId && analysis.suggestedSubjectId) finalSubjectId = analysis.suggestedSubjectId;
        } catch (e) {
            console.warn('Auto-analysis warning (using fallback title):', e.message);
        }

        // 2. Generate questions
        const genResult = await generateExamQuestions({
            topic: topic.trim(),
            count: Math.min(Math.max(Number(count) || 10, 1), 50),
            toughness,
            examStandard,
            referenceText,
            provider
        });

        const questions = genResult.questions;
        if (!questions || questions.length === 0) {
            throw new Error('No questions could be generated for this topic');
        }

        // 3. Save directly to database
        const computedDuration = durationMinutes || Math.round(questions.length * 1.2);
        const savedExam = await saveExamToDatabase({
            title: finalTitle,
            description: `Autonomous AI Practice Exam on "${topic.trim()}". Covers ${questions.length} competitive MCQs.`,
            durationMinutes: computedDuration,
            marksPerQuestion: 1,
            negativeMarks: 0.33,
            subjectId: finalSubjectId || 5,
            questions,
            courseId: courseId ? Number(courseId) : null,
            chapterId: chapterId ? Number(chapterId) : null,
            subChapterName: subChapterName || (createSubChapter ? topic.trim() : ''),
            createSubChapter,
            instituteId
        });

        return NextResponse.json({
            success: true,
            examId: savedExam.examId,
            title: savedExam.title,
            questionsCount: savedExam.questionsCount,
            provider: genResult.usedProvider
        });
    } catch (error) {
        console.error('Error in autonomous bulk generation for topic:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
