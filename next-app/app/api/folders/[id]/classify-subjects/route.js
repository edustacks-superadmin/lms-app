import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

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

// GET /api/folders/[id]/classify-subjects - Check question stats for classification
export async function GET(request, { params }) {
    try {
        const { id: folderId } = await params;

        // Fetch folder items with question subject
        const { data: items, error } = await supabaseAdmin
            .from('question_folder_items')
            .select('question_id, position, questions(id, subject_id)')
            .eq('folder_id', folderId);

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        const total = items?.length || 0;
        const unassigned = (items || []).filter(i => !i.questions?.subject_id).length;

        return NextResponse.json({
            success: true,
            totalQuestions: total,
            unassignedCount: unassigned,
            assignedCount: total - unassigned
        });
    } catch (err) {
        console.error('Error fetching classification stats:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

// POST /api/folders/[id]/classify-subjects
export async function POST(request, { params }) {
    try {
        const { id: folderId } = await params;
        const body = await request.json();
        const { action = 'get_targets', subjectIds = [], questionIds = [], overwriteAll = false, rangeStart, rangeEnd } = body;

        // 1. Get targets: Return list of question IDs to be classified
        if (action === 'get_targets') {
            const { data: items, error } = await supabaseAdmin
                .from('question_folder_items')
                .select('question_id, position, questions(id, subject_id)')
                .eq('folder_id', folderId)
                .order('position', { ascending: true });

            if (error) throw error;

            let targetItems = items || [];
            const startIdx = Number.isInteger(Number(rangeStart)) && Number(rangeStart) > 0 ? Number(rangeStart) - 1 : 0;
            const endIdx = Number.isInteger(Number(rangeEnd)) && Number(rangeEnd) > 0 ? Number(rangeEnd) : targetItems.length;
            if (startIdx > endIdx) {
                return NextResponse.json({ error: 'Invalid question range: Start must be <= End.' }, { status: 400 });
            }
            targetItems = targetItems.slice(startIdx, endIdx);

            if (!overwriteAll) {
                targetItems = targetItems.filter(i => !i.questions?.subject_id);
            }

            return NextResponse.json({
                success: true,
                questionIds: targetItems.map(i => i.question_id),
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
            const { data: subjects, error: subjErr } = await supabaseAdmin
                .from('subjects')
                .select('id, name, description')
                .in('id', subjectIds);

            if (subjErr) throw subjErr;
            if (!subjects || subjects.length === 0) {
                return NextResponse.json({ error: 'Selected subjects not found' }, { status: 400 });
            }

            const subjectMap = {};
            subjects.forEach(s => { subjectMap[s.id] = s.name; });

            // Fetch questions to classify
            const { data: questions, error: qErr } = await supabaseAdmin
                .from('questions')
                .select('id, question_text, explanation')
                .in('id', questionIds);

            if (qErr) throw qErr;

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
                // Fallback to first selected subject if AI fails
                classifiedResults = questionIds.map(qid => ({
                    question_id: qid,
                    subject_id: subjectIds[0]
                }));
            }

            // Update database for classified questions
            const validUpdates = [];
            for (const item of classifiedResults) {
                // Verify returned subject_id is valid
                const validSubjectId = subjectMap[item.subject_id] ? item.subject_id : subjectIds[0];
                validUpdates.push({
                    question_id: item.question_id,
                    subject_id: validSubjectId,
                    subject_name: subjectMap[validSubjectId] || 'Unknown'
                });
            }

            // Bulk update using Promise.all
            await Promise.all(
                validUpdates.map(u =>
                    supabaseAdmin
                        .from('questions')
                        .update({ subject_id: u.subject_id })
                        .eq('id', u.question_id)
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
        console.error('Error in classify-subjects route:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
