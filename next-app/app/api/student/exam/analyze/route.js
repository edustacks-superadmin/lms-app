import { NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { isNatQuestion, evaluateNatAnswer } from '@/utils/natEvaluator';
import { logAgentRun } from '@/lib/server/agentTelemetry';

const GEMINI_MODELS = [
    'gemini-3-flash-preview',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite-preview',
    'gemini-2.5-flash',
];
const DEFAULT_INSTITUTE_ID = 10;

async function getUserFromRequest(request) {
    const authHeader = request.headers.get('Authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.substring(7);
        const supabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
        );
        const { data: { user }, error } = await supabase.auth.getUser(token);
        if (!error && user) return user;
    }

    const cookieStore = await cookies();
    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        {
            cookies: {
                getAll() {
                    return cookieStore.getAll();
                },
                setAll(cookiesToSet) {
                    try {
                        cookiesToSet.forEach(({ name, value, options }) =>
                            cookieStore.set(name, value, options)
                        );
                    } catch {
                        // Ignore in route handlers
                    }
                },
            },
        }
    );
    const { data: { user } } = await supabase.auth.getUser();
    return user;
}

const getAdminClient = () =>
    createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );

const stripHtml = (html, maxLen = 150) => {
    if (!html) return '';
    return String(html)
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLen);
};

function classifyPersona({ total, attempted, wrong, skipped, accuracy, uniqueTopics }) {
    if (attempted === 0 || attempted < Math.min(3, total)) {
        return {
            key: 'zero_attempt',
            label: 'Unattempted / Warm-Up Needed',
        };
    }
    const attemptRate = total > 0 ? attempted / total : 0;
    const skipRate = total > 0 ? skipped / total : 0;

    if (uniqueTopics <= 1 && wrong >= Math.max(3, Math.floor(total * 0.3))) {
        return {
            key: 'single_topic_struggler',
            label: 'Single-Topic Deep-Dive Needed',
        };
    }
    if (attemptRate >= 0.6 && accuracy < 45 && wrong >= 3) {
        return {
            key: 'over_attempter',
            label: 'Over-Attempter (Negative Marking Risk)',
        };
    }
    if (skipRate >= 0.4 && accuracy >= 75) {
        return {
            key: 'over_cautious',
            label: 'High Accuracy • Speed / Skip Bottleneck',
        };
    }
    if (accuracy >= 80 && attemptRate >= 0.6) {
        return {
            key: 'topper',
            label: 'Strong Contender • Rank-Booster Mode',
        };
    }
    return {
        key: 'balanced_improver',
        label: 'Targeted Concept Recovery',
    };
}

function buildSampleQuestions(evaluated, topicStats, isSingleTopic) {
    const wrongs = evaluated.filter((q) => q.evalStatus === 'wrong');
    const skipped = evaluated.filter((q) => q.evalStatus === 'skipped');
    const maxSample = 28;
    const selected = [];
    const seen = new Set();

    const pushItem = (q) => {
        if (selected.length >= maxSample || seen.has(q.qNo)) return;
        seen.add(q.qNo);
        selected.push({
            qNo: q.qNo,
            topic: q.topicLabel,
            status: q.evalStatus,
            stem: stripHtml(q.question_text, 140),
            chosen: q.chosenText ? stripHtml(q.chosenText, 60) : 'Skipped',
            correct: stripHtml(q.correctText, 60),
            hint: stripHtml(q.explanation, 90),
        });
    };

    if (isSingleTopic) {
        wrongs.slice(0, 24).forEach(pushItem);
        skipped.slice(0, maxSample - selected.length).forEach(pushItem);
    } else {
        // Prioritize top 4 highest marks-lost topics proportionally
        const topTopics = topicStats.slice(0, 4).map((t) => t.name);
        for (const tName of topTopics) {
            const tWrongs = wrongs.filter((q) => q.topicLabel === tName);
            tWrongs.slice(0, 5).forEach(pushItem);
        }
        // Fill remaining slots with other wrongs, then skipped from top topics
        wrongs.forEach(pushItem);
        skipped.forEach(pushItem);
    }

    return selected;
}

async function generateWithGemini(prompt) {
    const keys = [...new Set([
        ...(process.env.GEMINI_API_KEY ? [process.env.GEMINI_API_KEY.trim()] : []),
        ...(process.env.GEMINI_API_KEYS || '').split(',').map((s) => s.trim()).filter(Boolean),
    ])];

    for (const apiKey of keys) {
        const genAI = new GoogleGenerativeAI(apiKey);
        for (const modelName of GEMINI_MODELS) {
            try {
                const model = genAI.getGenerativeModel({
                    model: modelName,
                    generationConfig: {
                        responseMimeType: 'application/json',
                        temperature: 0.25,
                        maxOutputTokens: 1600,
                    },
                });
                const result = await model.generateContent(prompt);
                const raw = result?.response?.text() || '';
                const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
                return JSON.parse(cleaned);
            } catch (err) {
                const msg = err?.message || '';
                console.warn(`[exam-analyze] ${modelName} failed:`, msg);
                if (/429|quota|403|401|API_KEY_INVALID/i.test(msg)) break; // rotate key on quota/auth error
            }
        }
    }

    // Fallback to FreeAI (OpenAI-compatible) if all Gemini keys/models fail
    const freeAiKey = (process.env.FREEAI_API_KEY || '').trim();
    const freeAiBase = (process.env.FREEAI_BASE_URL || 'https://www.freeai.com/api/v1').replace(/\/+$/, '');
    if (freeAiKey) {
        for (const model of ['cheaperinference/glyph-cluster', 'auto/chat:free']) {
            try {
                const res = await fetch(`${freeAiBase}/chat/completions`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${freeAiKey}`,
                    },
                    signal: AbortSignal.timeout(45000),
                    body: JSON.stringify({
                        model,
                        messages: [
                            { role: 'system', content: 'Return ONLY valid raw JSON with no markdown fences.' },
                            { role: 'user', content: prompt },
                        ],
                        max_tokens: 4096,
                        temperature: 0.25,
                    }),
                });
                if (!res.ok) continue;
                const data = await res.json();
                const raw = data?.choices?.[0]?.message?.content || '';
                const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
                if (cleaned) return JSON.parse(cleaned);
            } catch (err) {
                console.warn(`[exam-analyze] FreeAI ${model} failed:`, err?.message);
            }
        }
    }

    throw new Error('All AI models failed to generate analysis');
}

export async function POST(request) {
    try {
        const user = await getUserFromRequest(request);
        if (!user) {
            return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json().catch(() => ({}));
        const attemptId = body?.attemptId ? Number(body.attemptId) : null;
        const examId = body?.examId ? Number(body.examId) : null;
        const forceRefresh = Boolean(body?.forceRefresh);

        if (!attemptId && !examId) {
            return NextResponse.json({ success: false, error: 'attemptId or examId is required' }, { status: 400 });
        }

        const admin = getAdminClient();
        const { data: member } = await admin
            .from('members')
            .select('id, name, email, role')
            .eq('institute_id', DEFAULT_INSTITUTE_ID)
            .ilike('email', user.email)
            .maybeSingle();

        let attempt = null;
        if (attemptId) {
            const { data } = await admin
                .from('exam_attempts')
                .select('*')
                .eq('id', attemptId)
                .maybeSingle();
            attempt = data;
        } else if (examId && member?.id) {
            const { data } = await admin
                .from('exam_attempts')
                .select('*')
                .eq('exam_id', examId)
                .eq('member_id', member.id)
                .in('status', ['submitted', 'completed'])
                .order('submitted_at', { ascending: false })
                .limit(1)
                .maybeSingle();
            attempt = data;
        }

        if (!attempt) {
            return NextResponse.json({ success: false, error: 'Exam attempt not found' }, { status: 404 });
        }

        const isStaff = ['admin', 'instructor', 'staff'].includes((member?.role || '').toLowerCase());
        if (!isStaff && member?.id && Number(attempt.member_id) !== Number(member.id)) {
            return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
        }

        if (attempt.ai_analysis && !forceRefresh) {
            return NextResponse.json({
                success: true,
                cached: true,
                attemptId: attempt.id,
                analysis: attempt.ai_analysis,
            });
        }

        const targetExamId = attempt.exam_id || examId;
        const [{ data: exam }, { data: eqRows }] = await Promise.all([
            admin.from('exams').select('*').eq('id', targetExamId).maybeSingle(),
            admin
                .from('exam_questions')
                .select('*')
                .eq('exam_id', targetExamId)
                .order('order', { ascending: true })
                .order('id', { ascending: true }),
        ]);

        if (!exam) {
            return NextResponse.json({ success: false, error: 'Exam not found' }, { status: 404 });
        }

        let baseEqRows = eqRows || [];
        let questionIds = baseEqRows.map((eq) => eq.question_id).filter(Boolean);
        if (questionIds.length === 0) {
            const ansKeys = Object.keys(attempt.answers || {}).map((k) => Number(k)).filter(Boolean);
            questionIds = ansKeys;
            baseEqRows = ansKeys.map((qId, i) => ({ question_id: qId, order: i + 1 }));
        }

        if (questionIds.length === 0) {
            return NextResponse.json({ success: false, error: 'Exam questions not found' }, { status: 404 });
        }

        const { data: qRows, error: qErr } = await admin
            .from('questions')
            .select(`
                id,
                question_text,
                question_type,
                answer,
                explanation,
                subjects (name),
                question_options (
                    id,
                    option_label,
                    option_text,
                    is_correct
                )
            `)
            .in('id', questionIds);

        if (qErr || !qRows || qRows.length === 0) {
            return NextResponse.json({ success: false, error: 'Exam questions not found' }, { status: 404 });
        }

        const qById = new Map(qRows.map((q) => [Number(q.id), q]));
        const examQuestions = baseEqRows
            .map((eq) => ({ ...eq, questions: qById.get(Number(eq.question_id)) }))
            .filter((eq) => Boolean(eq.questions));

        // Order questions matching student's attempt if question_order exists
        let orderedRows = [...examQuestions];
        if (Array.isArray(attempt.question_order) && attempt.question_order.length > 0) {
            const idxMap = new Map(attempt.question_order.map((qid, idx) => [Number(qid), idx]));
            orderedRows.sort((a, b) => {
                const ia = idxMap.has(Number(a.question_id)) ? idxMap.get(Number(a.question_id)) : 999999;
                const ib = idxMap.has(Number(b.question_id)) ? idxMap.get(Number(b.question_id)) : 999999;
                return ia - ib;
            });
        }

        const answersObj = attempt.answers && typeof attempt.answers === 'object' ? attempt.answers : {};
        const defaultPos = Number(exam.positive_marks ?? 1);
        const defaultNeg = Number(exam.negative_marks ?? 0);

        let attempted = 0;
        let correct = 0;
        let wrong = 0;
        let skipped = 0;
        let negativeMarksLost = 0;
        const topicMap = new Map();

        const evaluated = orderedRows.map((row, idx) => {
            const q = row.questions || {};
            const qNo = idx + 1;
            const topicLabel = (q.subjects?.name || q.topic || q.subject || 'General').trim();
            const posMark = Number(row.marks ?? defaultPos);
            const negMark = Number(row.negative_marks ?? defaultNeg);

            const opts = [...(q.question_options || [])].sort((a, b) =>
                String(a.option_label || a.id).localeCompare(String(b.option_label || b.id))
            );
            const rawAns = answersObj[String(q.id)] ?? answersObj[q.id];

            let evalStatus = 'skipped';
            let chosenText = '';
            let correctText = '';

            if (isNatQuestion(q)) {
                correctText = String(q.answer ?? q.correct_answer ?? '');
                if (rawAns !== undefined && rawAns !== null && String(rawAns).trim() !== '') {
                    attempted++;
                    chosenText = String(rawAns);
                    if (evaluateNatAnswer(rawAns, q.answer ?? q.correct_answer)) {
                        evalStatus = 'correct';
                        correct++;
                    } else {
                        evalStatus = 'wrong';
                        wrong++;
                        negativeMarksLost += negMark;
                    }
                } else {
                    skipped++;
                }
            } else {
                const correctOpt = opts.find((o) => o.is_correct);
                correctText = correctOpt?.option_text || '';
                const hasAns = rawAns !== undefined && rawAns !== null && rawAns !== '';
                if (hasAns) {
                    attempted++;
                    let chosenOpt = null;
                    if (typeof rawAns === 'number' || /^\d+$/.test(String(rawAns))) {
                        const numVal = Number(rawAns);
                        chosenOpt = opts[numVal] || opts.find((o) => Number(o.id) === numVal);
                    } else {
                        chosenOpt = opts.find((o) => String(o.id) === String(rawAns));
                    }
                    chosenText = chosenOpt?.option_text || String(rawAns);
                    if (chosenOpt?.is_correct) {
                        evalStatus = 'correct';
                        correct++;
                    } else {
                        evalStatus = 'wrong';
                        wrong++;
                        negativeMarksLost += negMark;
                    }
                } else {
                    skipped++;
                }
            }

            if (!topicMap.has(topicLabel)) {
                topicMap.set(topicLabel, {
                    name: topicLabel,
                    total: 0,
                    attempted: 0,
                    correct: 0,
                    wrong: 0,
                    skipped: 0,
                    marksLost: 0,
                });
            }
            const tStat = topicMap.get(topicLabel);
            tStat.total++;
            if (evalStatus === 'correct') {
                tStat.attempted++;
                tStat.correct++;
            } else if (evalStatus === 'wrong') {
                tStat.attempted++;
                tStat.wrong++;
                tStat.marksLost += posMark + negMark;
            } else {
                tStat.skipped++;
                tStat.marksLost += posMark;
            }

            return {
                ...q,
                qNo,
                topicLabel,
                evalStatus,
                chosenText,
                correctText,
            };
        });

        const total = evaluated.length;
        const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
        const score = Number(attempt.score ?? 0);
        const totalMarks = Number(attempt.total_marks ?? exam.total_marks ?? total * defaultPos);

        const topicStats = Array.from(topicMap.values())
            .map((t) => ({
                ...t,
                accuracy: t.attempted > 0 ? Math.round((t.correct / t.attempted) * 100) : 0,
                marksLost: Number(t.marksLost.toFixed(2)),
            }))
            .sort((a, b) => b.marksLost - a.marksLost || b.wrong - a.wrong);

        const uniqueTopics = topicStats.length;
        const persona = classifyPersona({ total, attempted, wrong, skipped, accuracy, uniqueTopics });

        // CASE 1: Zero / Too-Few Attempts -> Deterministic Diagnostic (0 LLM cost)
        if (persona.key === 'zero_attempt') {
            const analysis = {
                generatedAt: new Date().toISOString(),
                persona: persona.key,
                personaLabel: persona.label,
                stats: { total, attempted, correct, wrong, skipped, accuracy, score, totalMarks, negativeMarksLost: Number(negativeMarksLost.toFixed(2)) },
                topicStats: topicStats.slice(0, 8),
                headline: attempted === 0
                    ? 'You submitted this test without answering any questions yet.'
                    : `Only ${attempted} of ${total} questions were attempted — too few for a full mistake pattern.`,
                summary: `This paper (${exam.title}) has ${total} questions across ${uniqueTopics} topic${uniqueTopics === 1 ? '' : 's'}. Attempt at least 20–30% of the paper so AI can diagnose your exact conceptual traps and negative-marking patterns.`,
                scoreBoost: {
                    currentScore: score,
                    potentialScore: totalMarks,
                    message: 'Start with a fresh timed or untimed attempt to unlock personalized weak-concept clustering.',
                },
                painPoints: topicStats.slice(0, 4).map((t) => ({
                    title: `${t.name} (${t.total} Qs in paper)`,
                    severity: 'medium',
                    wrongCount: t.total,
                    questionNumbers: evaluated.filter((q) => q.topicLabel === t.name).slice(0, 5).map((q) => q.qNo),
                    whyItHappened: 'Not attempted yet — high-weightage area in this exam.',
                    fixAction: `Review core formulas & solved PYQs in ${t.name} before re-attempting.`,
                })),
                actionPlan: [
                    { step: 1, title: 'Attempt at least 25–30% first', detail: 'Even if unsure, solve the questions you recognize so we can measure real accuracy vs speed.' },
                    { step: 2, title: 'Target the top-weightage topic first', detail: `Begin with ${topicStats[0]?.name || 'the first section'} (${topicStats[0]?.total || 0} questions).` },
                    { step: 3, title: 'Re-run Analyze with AI after submission', detail: 'Once you submit a real attempt, AI will pinpoint your exact recurring traps.' },
                ],
                studyTip: 'Use a 2-pass strategy: answer all 100% sure questions in Pass 1, then return to 50-50 questions in Pass 2.',
            };

            await admin.from('exam_attempts').update({ ai_analysis: analysis }).eq('id', attempt.id);
            return NextResponse.json({ success: true, cached: false, attemptId: attempt.id, analysis });
        }

        // CASE 2 & 3: Single-Topic OR Mega-Exam (200-300 MCQs) -> Compressed Map-Aggregate LLM Call
        const isSingleTopic = uniqueTopics <= 1;
        const mistakeSample = buildSampleQuestions(evaluated, topicStats, isSingleTopic);
        const potentialScore = Number(Math.min(totalMarks, score + negativeMarksLost + Math.min(wrong, 5) * defaultPos).toFixed(2));

        const prompt = `You are an expert Engineering Exam Mentor (TNPSC AE, TGPSC Technical, GATE, SSC-JE) analyzing a student's completed exam.

EXAM: "${exam.title}"
TOTAL QUESTIONS: ${total} | ATTEMPTED: ${attempted} | CORRECT: ${correct} | WRONG: ${wrong} | SKIPPED: ${skipped}
ACCURACY: ${accuracy}% | SCORE: ${score} / ${totalMarks} | NEGATIVE MARKS LOST: ${negativeMarksLost.toFixed(2)}
DETECTED STUDENT PROFILE: ${persona.key} (${persona.label})
SINGLE-TOPIC EXAM: ${isSingleTopic ? 'YES (Cluster mistakes into specific MICRO-CONCEPTS / trap types instead of repeating the single topic name!)' : 'NO'}

TOPICS BY MARKS LOST:
${JSON.stringify(topicStats.slice(0, 8))}

REPRESENTATIVE MISTAKES / SKIPPED SAMPLE (${mistakeSample.length} items):
${JSON.stringify(mistakeSample)}

Return STRICT JSON matching this exact schema (no markdown, no LaTeX, use plain Unicode math like σ, τ, ², √):
{
  "headline": "1 crisp empathetic sentence naming their biggest pain point",
  "summary": "2-3 concrete sentences referencing their exact score, accuracy, and biggest recovery opportunity",
  "scoreBoost": {
    "currentScore": ${score},
    "potentialScore": ${potentialScore},
    "message": "1 short sentence explaining how to recover those marks"
  },
  "painPoints": [
    {
      "title": "Specific micro-concept or trap pattern (3-7 words)",
      "severity": "high",
      "wrongCount": 4,
      "questionNumbers": [12, 18],
      "whyItHappened": "1 clear sentence on why students make this mistake",
      "fixAction": "1 specific actionable fix (formula, IS code, or rule to revise)"
    }
  ],
  "actionPlan": [
    { "step": 1, "title": "Short step title", "detail": "Concrete 1-sentence action for today" },
    { "step": 2, "title": "Short step title", "detail": "Concrete 1-sentence action for next 2 days" },
    { "step": 3, "title": "Short step title", "detail": "Concrete 1-sentence re-test target" }
  ],
  "studyTip": "1 practical exam-hall strategy tailored to their profile"
}`;

        const aiJson = await generateWithGemini(prompt);

        const analysis = {
            generatedAt: new Date().toISOString(),
            persona: persona.key,
            personaLabel: persona.label,
            stats: {
                total,
                attempted,
                correct,
                wrong,
                skipped,
                accuracy,
                score,
                totalMarks,
                negativeMarksLost: Number(negativeMarksLost.toFixed(2)),
            },
            topicStats: topicStats.slice(0, 8),
            headline: aiJson.headline || 'Exam Diagnostic Ready',
            summary: aiJson.summary || '',
            scoreBoost: aiJson.scoreBoost || { currentScore: score, potentialScore, message: '' },
            painPoints: Array.isArray(aiJson.painPoints) ? aiJson.painPoints.slice(0, 5) : [],
            actionPlan: Array.isArray(aiJson.actionPlan) ? aiJson.actionPlan.slice(0, 3) : [],
            studyTip: aiJson.studyTip || '',
        };

        await admin.from('exam_attempts').update({ ai_analysis: analysis }).eq('id', attempt.id);

        await logAgentRun({
            agentId: 'exam-diagnostic',
            status: 'ok',
            provider: 'gemini',
            meta: { attemptId: attempt.id },
        });

        return NextResponse.json({
            success: true,
            cached: false,
            attemptId: attempt.id,
            analysis,
        });
    } catch (error) {
        console.error('[exam-analyze] Error:', error);
        await logAgentRun({
            agentId: 'exam-diagnostic',
            status: 'error',
            provider: 'gemini',
            errorMessage: error?.message || 'Failed to analyze exam',
        });
        return NextResponse.json(
            { success: false, error: error?.message || 'Failed to analyze exam' },
            { status: 500 }
        );
    }
}
