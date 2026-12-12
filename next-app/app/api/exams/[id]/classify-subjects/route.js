import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;

export const dynamic = 'force-dynamic';

function cleanSnippet(html = '') {
    if (!html) return '';
    return html
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 300);
}

// GET /api/exams/[id]/classify-subjects - Check question stats for classification
export async function GET(request, { params }) {
    try {
        const { id } = await params;
        const examId = parseInt(id);

        if (isNaN(examId)) {
            return NextResponse.json({ error: 'Invalid exam ID' }, { status: 400 });
        }

        const eqList = await prisma.exam_questions.findMany({
            where: { exam_id: examId },
            select: { question_id: true }
        });

        const qIds = eqList.map(eq => eq.question_id).filter(Boolean);
        const questions = qIds.length > 0 ? await prisma.questions.findMany({
            where: { id: { in: qIds } },
            select: { id: true, subject_id: true }
        }) : [];

        const total = questions.length;
        const unassigned = questions.filter(q => !q.subject_id).length;

        return NextResponse.json({
            success: true,
            totalQuestions: total,
            unassignedCount: unassigned,
            assignedCount: total - unassigned
        });
    } catch (err) {
        console.error('Error fetching exam classification stats:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

// POST /api/exams/[id]/classify-subjects
export async function POST(request, { params }) {
    try {
        const { id } = await params;
        const examId = parseInt(id);

        if (isNaN(examId)) {
            return NextResponse.json({ error: 'Invalid exam ID' }, { status: 400 });
        }

        const body = await request.json();
        const { action = 'get_targets', subjectIds = [], questionIds = [], overwriteAll = false, rangeStart, rangeEnd } = body;

        // 1. Get targets: Return list of question IDs to be classified
        if (action === 'get_targets') {
            const eqList = await prisma.exam_questions.findMany({
                where: { exam_id: examId },
                orderBy: { order: 'asc' },
                select: { question_id: true }
            });

            const qIds = eqList.map(eq => eq.question_id).filter(Boolean);
            const questions = qIds.length > 0 ? await prisma.questions.findMany({
                where: { id: { in: qIds } },
                select: { id: true, subject_id: true }
            }) : [];

            const qMap = new Map(questions.map(q => [q.id, q]));
            let targetItems = eqList.map(eq => qMap.get(eq.question_id)).filter(Boolean);

            const startIdx = Number.isInteger(Number(rangeStart)) && Number(rangeStart) > 0 ? Number(rangeStart) - 1 : 0;
            const endIdx = Number.isInteger(Number(rangeEnd)) && Number(rangeEnd) > 0 ? Number(rangeEnd) : targetItems.length;
            if (startIdx > endIdx) {
                return NextResponse.json({ error: 'Invalid question range: Start must be <= End.' }, { status: 400 });
            }
            targetItems = targetItems.slice(startIdx, endIdx);

            if (!overwriteAll) {
                targetItems = targetItems.filter(q => !q.subject_id);
            }

            return NextResponse.json({
                success: true,
                questionIds: targetItems.map(q => q.id),
                totalTargets: targetItems.length
            });
        }

        // 2. Classify Batch: Process a slice of questions
        if (action === 'classify_batch') {
            if (!subjectIds || subjectIds.length === 0) {
                return NextResponse.json({ error: 'Please select at least one candidate subject' }, { status: 400 });
            }

            if (!questionIds || questionIds.length === 0) {
                return NextResponse.json({ success: true, count: 0, results: [] });
            }

            // Fetch candidate subjects
            const subjects = await prisma.subjects.findMany({
                where: { id: { in: subjectIds.map(Number) } },
                select: { id: true, name: true, description: true }
            });

            if (!subjects || subjects.length === 0) {
                return NextResponse.json({ error: 'Selected subjects not found' }, { status: 400 });
            }

            const subjectMap = {};
            subjects.forEach(s => { subjectMap[s.id] = s.name; });

            // Fetch questions to classify
            const questions = await prisma.questions.findMany({
                where: { id: { in: questionIds.map(Number) } },
                select: { id: true, question_text: true, explanation: true }
            });

            const promptQuestions = (questions || []).map(q => ({
                id: q.id,
                text: cleanSnippet(q.question_text),
                explanation: cleanSnippet(q.explanation)
            }));

            // Call DeepSeek to classify
            // Build candidate list with syllabus descriptions for better accuracy
            const candidateList = subjects.map(s => ({
                id: s.id,
                name: s.name,
                ...(s.description ? { syllabus: s.description.slice(0, 2000) } : {})
            }));

            const systemPrompt = `You are an expert engineering academic syllabus classifier.
You are given a list of candidate subjects (each may include a syllabus description) and a list of examination questions.
For each question, classify it into the SINGLE most appropriate subject from the candidate list ONLY.
When a subject has a "syllabus" field, use it to match topics precisely — prefer the subject whose syllabus covers the topic in the question.
Return strictly a valid JSON object matching this schema:
{"classifications": [{"question_id": number, "subject_id": number}]}`;

            const userPrompt = `Candidate Subjects:\n${JSON.stringify(candidateList, null, 2)}\n\nQuestions to Classify:\n${JSON.stringify(promptQuestions, null, 2)}\n\nClassify each question into the most relevant subject based on its syllabus content. Return JSON strictly.`;

            let classifiedResults = [];
            try {
                const aiRes = await fetch('https://api.deepseek.com/chat/completions', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${DEEPSEEK_API_KEY}`
                    },
                    body: JSON.stringify({
                        model: 'deepseek-chat',
                        temperature: 0.1,
                        messages: [
                            { role: 'system', content: systemPrompt },
                            { role: 'user', content: userPrompt }
                        ],
                        response_format: { type: 'json_object' }
                    })
                });

                if (!aiRes.ok) {
                    throw new Error(`DeepSeek API Error (${aiRes.status}): ${await aiRes.text()}`);
                }

                const aiData = await aiRes.json();
                const content = JSON.parse(aiData.choices[0].message.content);
                classifiedResults = content.classifications || [];
            } catch (aiErr) {
                console.error('AI Classification failed for batch:', aiErr.message);
                classifiedResults = questionIds.map(qid => ({
                    question_id: qid,
                    subject_id: subjectIds[0]
                }));
            }

            // Update database for classified questions
            const validUpdates = [];
            for (const item of classifiedResults) {
                const validSubjectId = subjectMap[item.subject_id] ? item.subject_id : subjectIds[0];
                validUpdates.push({
                    question_id: item.question_id,
                    subject_id: validSubjectId,
                    subject_name: subjectMap[validSubjectId] || 'Unknown'
                });
            }

            await Promise.all(
                validUpdates.map(u =>
                    prisma.questions.update({
                        where: { id: u.question_id },
                        data: { subject_id: u.subject_id }
                    })
                )
            );

            return NextResponse.json({
                success: true,
                count: validUpdates.length,
                results: validUpdates
            });
        }

        return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    } catch (err) {
        console.error('Error in exam classify-subjects route:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
