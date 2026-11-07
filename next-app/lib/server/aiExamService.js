import prisma from '../prisma.js';

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;

// Available Groq and DeepSeek models
const GROQ_MODEL = 'openai/gpt-oss-120b';
const DEEPSEEK_MODEL = 'deepseek-chat';

/**
 * Universal LLM caller with JSON extraction and automatic fallback
 */
export async function callAI({ prompt, systemPrompt, provider = 'groq', jsonMode = true }) {
    const tryGroq = async () => {
        if (!GROQ_API_KEY) throw new Error('GROQ_API_KEY is not configured');
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${GROQ_API_KEY}`
            },
            body: JSON.stringify({
                model: GROQ_MODEL,
                temperature: 0.3,
                ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
                messages: [
                    { role: 'system', content: systemPrompt || 'You are an expert exam question setter. Respond strictly in valid JSON.' },
                    { role: 'user', content: prompt }
                ]
            })
        });

        if (!res.ok) {
            const errText = await res.text();
            throw new Error(`Groq API Error (${res.status}): ${errText}`);
        }

        const data = await res.json();
        return data.choices?.[0]?.message?.content;
    };

    const tryDeepSeek = async () => {
        if (!DEEPSEEK_API_KEY) throw new Error('DEEPSEEK_API_KEY is not configured');
        const res = await fetch('https://api.deepseek.com/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${DEEPSEEK_API_KEY}`
            },
            body: JSON.stringify({
                model: DEEPSEEK_MODEL,
                temperature: 0.3,
                ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
                messages: [
                    { role: 'system', content: systemPrompt || 'You are an expert exam question setter. Respond strictly in valid JSON.' },
                    { role: 'user', content: prompt }
                ]
            })
        });

        if (!res.ok) {
            const errText = await res.text();
            throw new Error(`DeepSeek API Error (${res.status}): ${errText}`);
        }

        const data = await res.json();
        return data.choices?.[0]?.message?.content;
    };

    let rawContent = null;
    let chosenProvider = provider;

    if (provider === 'deepseek') {
        try {
            rawContent = await tryDeepSeek();
        } catch (err) {
            console.warn('DeepSeek failed, attempting Groq fallback:', err.message);
            rawContent = await tryGroq();
            chosenProvider = 'groq (fallback)';
        }
    } else {
        // Default to Groq, fallback to DeepSeek
        try {
            rawContent = await tryGroq();
        } catch (err) {
            console.warn('Groq failed, attempting DeepSeek fallback:', err.message);
            rawContent = await tryDeepSeek();
            chosenProvider = 'deepseek (fallback)';
        }
    }

    if (!rawContent) {
        throw new Error('No content returned from AI providers');
    }

    if (jsonMode) {
        // Strip markdown code fences if model returned ```json ... ```
        let clean = rawContent.trim();
        if (clean.startsWith('```')) {
            clean = clean.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
        }
        try {
            const parsed = JSON.parse(clean);
            return { parsed, provider: chosenProvider };
        } catch (e) {
            // Attempt to find outermost JSON object
            const firstBrace = clean.indexOf('{');
            const lastBrace = clean.lastIndexOf('}');
            if (firstBrace !== -1 && lastBrace !== -1) {
                const sub = clean.substring(firstBrace, lastBrace + 1);
                const parsed = JSON.parse(sub);
                return { parsed, provider: chosenProvider };
            }
            throw new Error(`Failed to parse AI response as JSON: ${e.message}\nRaw: ${rawContent.substring(0, 300)}...`);
        }
    }

    return { content: rawContent, provider: chosenProvider };
}

/**
 * Step 1: Analyze topic and suggest Title, Subject, and Scope
 */
export async function analyzeTopic({ topic, referenceText, subjects = [], courses = [], provider = 'groq' }) {
    const subjectsList = subjects.map(s => `ID: ${s.id}, Name: "${s.name}"`).slice(0, 80).join('\n');
    const coursesList = courses.map(c => `ID: ${c.id}, Title: "${c.title}"`).slice(0, 50).join('\n');

    const systemPrompt = `You are an AI Curriculum Specialist for competitive engineering & civil exams (TNPSC, APPSC, SSC-JE, AE, IES).
Analyze the given topic and suggest an official Exam Title, match it to the best Subject ID from the database, and match to the best Course ID if applicable.
Output strictly JSON matching this structure:
{
  "suggestedTitle": "Clean concise exam title (e.g., 'Surveying – Planimeter, Pantograph and Area Computation')",
  "suggestedSubjectId": number or null,
  "suggestedSubjectName": "Matched subject name",
  "suggestedCourseId": number or null,
  "scopeSummary": "2-3 sentences summarizing the key concepts to test",
  "recommendedQuestionsCount": 15,
  "recommendedDurationMinutes": 20
}`;

    const prompt = `Topic: "${topic}"
${referenceText ? `Reference Notes/Syllabus: "${referenceText.substring(0, 1500)}"` : ''}

Available Subjects in Database:
${subjectsList || 'None provided'}

Available Courses in Database:
${coursesList || 'None provided'}`;

    const { parsed, provider: usedProvider } = await callAI({
        prompt,
        systemPrompt,
        provider,
        jsonMode: true
    });

    return {
        ...parsed,
        usedProvider
    };
}

/**
 * Step 2: Generate Full MCQs with HTML and KaTeX Math formatting
 */
export async function generateExamQuestions({
    topic,
    count = 15,
    toughness = 'Competitive Exam Mix',
    examStandard = 'TNPSC / APPSC / SSC-JE',
    referenceText = '',
    subjectName = '',
    provider = 'groq'
}) {
    const systemPrompt = `You are an expert question paper setter for Indian Competitive Examinations (${examStandard}).
Generate authentic, high-quality Multiple-Choice Questions (MCQs) for the requested topic.

Formatting Rules:
1. "question_text": Clean HTML (<p>, <ol>, <table>).
   - Multi-statement questions: format statements inside:
     <ol style="margin-left: 20px; margin-top: 6px; margin-bottom: 6px; list-style-type: decimal;">
       <li style="margin-bottom: 4px;">Statement text</li>
     </ol>
     Then ask: "Which of the statements given above is/are correct?"
   - Match the following questions: format as a clean comparison table:
     <table style="width: 100%; border-collapse: collapse; margin-top: 8px; margin-bottom: 8px; border: 1px solid #cbd5e1;">
       <thead><tr style="background-color: #f1f5f9;"><th style="padding: 6px; border: 1px solid #cbd5e1;">List-I</th><th style="padding: 6px; border: 1px solid #cbd5e1;">List-II</th></tr></thead>
       <tbody>...</tbody>
     </table>
   - Use KaTeX / LaTeX math notation for formulas: \\( formula \\) or $ formula $.
2. "options": Array of EXACTLY 4 options with "label" ("A", "B", "C", "D"), "text" (string), and "is_correct" (boolean).
   - EXACTLY ONE option must have is_correct: true.
3. "answer": "A" | "B" | "C" | "D".
4. "explanation": Comprehensive, crystal-clear explanation of why the correct option is true AND why each of the other three distractors is false or misleading.
5. "difficulty_level": "Easy" | "Medium" | "Hard".

Strict Output Schema:
{
  "questions": [
    {
      "question_text": "<p>...</p>",
      "options": [
        { "label": "A", "text": "...", "is_correct": false },
        { "label": "B", "text": "...", "is_correct": true },
        { "label": "C", "text": "...", "is_correct": false },
        { "label": "D", "text": "...", "is_correct": false }
      ],
      "answer": "B",
      "explanation": "...",
      "difficulty_level": "Medium"
    }
  ]
}`;

    let toughnessInstruction = '';
    if (toughness === 'Easy') {
        toughnessInstruction = 'All questions should be foundational, definitions, direct formula recall, and simple concept verification.';
    } else if (toughness === 'Hard') {
        toughnessInstruction = 'All questions should be tricky, analytical, multi-statement evaluations, numericals, and assertion-reason.';
    } else if (toughness === 'Medium') {
        toughnessInstruction = 'Standard conceptual and application-based questions.';
    } else {
        // Competitive Exam Mix (default)
        toughnessInstruction = 'Create a realistic competitive examination mix: ~30% Easy (foundational), ~50% Medium (conceptual/application), ~20% Hard (multi-statement/assertion-reason/tricky).';
    }

    const prompt = `Generate exactly ${count} MCQs on the following topic:
Topic: "${topic}"
Subject: "${subjectName || 'General Engineering / Surveying'}"
Target Exam Standard: "${examStandard}"
Difficulty Requirement: ${toughnessInstruction}
${referenceText ? `Reference Notes / Source Syllabus (Prioritize concepts from this text):\n${referenceText.substring(0, 3000)}` : ''}

Remember: Generate exactly ${count} unique, non-duplicate questions strictly following the requested JSON schema.`;

    const { parsed, provider: usedProvider } = await callAI({
        prompt,
        systemPrompt,
        provider,
        jsonMode: true
    });

    const questions = parsed.questions || parsed.mcqs || parsed.data || [];
    if (!Array.isArray(questions) || questions.length === 0) {
        throw new Error('AI returned an invalid format: no questions array found');
    }

    // Sanitize and validate options
    const sanitized = questions.map((q, idx) => {
        let options = q.options || [];
        if (!Array.isArray(options) || options.length !== 4) {
            // If options format was an object { A: "...", B: "..." }
            if (options && typeof options === 'object' && !Array.isArray(options)) {
                options = ['A', 'B', 'C', 'D'].map(l => ({
                    label: l,
                    text: options[l] || '',
                    is_correct: (q.answer || '').toUpperCase() === l
                }));
            }
        }

        // Ensure labels and is_correct sanity
        const correctLabel = (q.answer || 'A').toUpperCase();
        options = options.map((opt, oIdx) => {
            const label = opt.label || String.fromCharCode(65 + oIdx);
            const isCorrect = opt.is_correct === true || label === correctLabel;
            return {
                label,
                text: opt.text || '',
                is_correct: isCorrect
            };
        });

        // Ensure at least one is correct
        if (!options.some(o => o.is_correct)) {
            options[0].is_correct = true;
        }

        return {
            id: `temp_${idx + 1}_${Date.now()}`,
            question_text: q.question_text || `<p>${q.question || 'Question'}</p>`,
            options,
            answer: options.find(o => o.is_correct)?.label || 'A',
            explanation: q.explanation || 'Detailed explanation not provided.',
            difficulty_level: q.difficulty_level || 'Medium'
        };
    });

    return {
        questions: sanitized,
        usedProvider
    };
}

/**
 * Step 3: Regenerate a single question with fresh context
 */
export async function regenerateSingleQuestion({
    topic,
    existingQuestion,
    reason = 'Provide a different concept or better application question',
    toughness = 'Medium',
    examStandard = 'TNPSC / APPSC / SSC-JE',
    provider = 'groq'
}) {
    const systemPrompt = `You are an expert exam question setter. Generate EXACTLY ONE high-quality MCQ on the topic to replace an existing question.
Output strictly JSON matching this structure:
{
  "question": {
    "question_text": "<p>...</p>",
    "options": [
      { "label": "A", "text": "...", "is_correct": false },
      { "label": "B", "text": "...", "is_correct": true },
      { "label": "C", "text": "...", "is_correct": false },
      { "label": "D", "text": "...", "is_correct": false }
    ],
    "answer": "B",
    "explanation": "...",
    "difficulty_level": "Medium"
  }
}`;

    const prompt = `Topic: "${topic}"
Exam Standard: "${examStandard}"
Difficulty: "${toughness}"
User Reason for Regeneration: "${reason}"
Existing Question to Replace (DO NOT DUPLICATE THIS):
"${existingQuestion?.question_text || ''}"

Generate a fresh, distinct, high-yield question following the JSON schema.`;

    const { parsed, provider: usedProvider } = await callAI({
        prompt,
        systemPrompt,
        provider,
        jsonMode: true
    });

    const q = parsed.question || parsed;
    let options = q.options || [];
    const correctLabel = (q.answer || 'A').toUpperCase();
    options = options.map((opt, oIdx) => ({
        label: opt.label || String.fromCharCode(65 + oIdx),
        text: opt.text || '',
        is_correct: opt.is_correct === true || opt.label === correctLabel
    }));
    if (!options.some(o => o.is_correct)) options[0].is_correct = true;

    return {
        question: {
            id: `temp_regen_${Date.now()}`,
            question_text: q.question_text || `<p>${q.question || 'Question'}</p>`,
            options,
            answer: options.find(o => o.is_correct)?.label || 'A',
            explanation: q.explanation || 'Detailed explanation provided.',
            difficulty_level: q.difficulty_level || toughness
        },
        usedProvider
    };
}

/**
 * Step 4: Transactional Save to Database (Exams, Questions, Course Links, Curriculum)
 */
export async function saveExamToDatabase({
    title,
    description = '',
    durationMinutes = 20,
    marksPerQuestion = 1,
    negativeMarks = 0.33,
    subjectId = 5,
    questions = [],
    courseId = null,
    chapterId = null,
    subChapterName = '',
    createSubChapter = false,
    instituteId = 10n
}) {
    if (!questions || questions.length === 0) {
        throw new Error('Cannot save an exam with 0 questions');
    }

    const totalMarks = questions.length * marksPerQuestion;
    const passingMarks = Math.round(totalMarks * 0.4);
    const slugBase = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').substring(0, 60);
    const slug = `${slugBase}-${Date.now()}`;

    // Perform atomic creation
    return await prisma.$transaction(async (tx) => {
        // 1. Create the Exam
        const exam = await tx.exams.create({
            data: {
                title,
                description: description || `AI Generated practice exam for ${title}. Total ${questions.length} Questions.`,
                slug,
                duration_minutes: Number(durationMinutes) || 20,
                total_marks: totalMarks,
                passing_marks: passingMarks,
                marks_per_question: marksPerQuestion,
                number_of_questions: questions.length,
                is_active: true,
                randomize_questions: true,
                randomize_options: false,
                auto_submit_on_timeout: true,
                negative_marking_enabled: Boolean(negativeMarks > 0),
                negative_marks_per_question: negativeMarks || 0,
                variable_marks: false,
                show_answers: true,
                show_score: true,
                show_pass_or_fail: true,
                institute_id: BigInt(instituteId),
                allow_mistake_practice: true
            }
        });

        // 2. Insert questions, options, and link to exam_questions
        for (let i = 0; i < questions.length; i++) {
            const item = questions[i];
            const qRecord = await tx.questions.create({
                data: {
                    question_text: item.question_text,
                    answer: item.answer || 'A',
                    explanation: item.explanation || '',
                    subject_id: subjectId ? Number(subjectId) : 5,
                    difficulty_level: item.difficulty_level || 'Medium',
                    institute_id: BigInt(instituteId),
                    question_type: 'MCQ'
                }
            });

            // Insert options
            for (let j = 0; j < (item.options || []).length; j++) {
                const opt = item.options[j];
                await tx.question_options.create({
                    data: {
                        question_id: qRecord.id,
                        option_label: opt.label || String.fromCharCode(65 + j),
                        option_text: opt.text || '',
                        is_correct: Boolean(opt.is_correct),
                        option_order: j + 1,
                        institute_id: BigInt(instituteId)
                    }
                });
            }

            // Link to exam_questions
            await tx.exam_questions.create({
                data: {
                    exam_id: exam.id,
                    question_id: qRecord.id,
                    marks: marksPerQuestion,
                    order: i + 1,
                    is_mandatory: true,
                    institute_id: BigInt(instituteId)
                }
            });
        }

        // 3. Link to course_exams if courseId is specified
        if (courseId) {
            await tx.course_exams.create({
                data: {
                    course_id: Number(courseId),
                    exam_id: exam.id,
                    institute_id: BigInt(instituteId)
                }
            });
        }

        // 4. Handle Chapter & Sub-Chapter Curriculum Placement
        let targetChapterId = chapterId ? Number(chapterId) : null;

        if (createSubChapter && subChapterName && subChapterName.trim()) {
            // Find max order
            const lastChapter = await tx.chapters.findFirst({
                where: {
                    course_id: courseId ? Number(courseId) : undefined,
                    parent_id: targetChapterId
                },
                orderBy: { order: 'desc' }
            });
            const newOrder = (lastChapter?.order || 0) + 1;

            const newSubChapter = await tx.chapters.create({
                data: {
                    name: subChapterName.trim(),
                    course_id: courseId ? Number(courseId) : null,
                    parent_id: targetChapterId,
                    order: newOrder,
                    institute_id: BigInt(instituteId)
                }
            });
            targetChapterId = newSubChapter.id;
        }

        // If targetChapterId exists, create chapter_contents record
        if (targetChapterId) {
            const lastContent = await tx.chapter_contents.findFirst({
                where: { chapter_id: targetChapterId },
                orderBy: { order: 'desc' }
            });
            const contentOrder = (lastContent?.order || 0) + 1;

            await tx.chapter_contents.create({
                data: {
                    title: exam.title,
                    type: 'exam',
                    chapter_id: targetChapterId,
                    exam_id: exam.id,
                    order: contentOrder,
                    is_locked: false,
                    free_preview: false,
                    institute_id: BigInt(instituteId)
                }
            });
        }

        return {
            examId: exam.id,
            title: exam.title,
            slug: exam.slug,
            questionsCount: questions.length,
            targetChapterId
        };
    });
}
