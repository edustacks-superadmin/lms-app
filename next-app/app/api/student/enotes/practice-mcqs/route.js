import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function stripHtml(html = '') {
    return String(html)
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function getGeminiKey() {
    const list = (process.env.GEMINI_API_KEYS || '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s && !s.endsWith('2ZXA'));
    if (list.length > 0) return list[Math.floor(Math.random() * list.length)];
    const single = (process.env.GEMINI_API_KEY || '').trim();
    return single && !single.endsWith('2ZXA') ? single : null;
}

async function fetchMatchingBankMcqs(topicTitle, limit = 5) {
    try {
        const words = String(topicTitle || '')
            .replace(/[^a-zA-Z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length >= 4)
            .slice(0, 3);
        if (words.length === 0) return [];

        const keyword = words[0];
        const { data: qs } = await supabaseAdmin
            .from('questions')
            .select('id, question_text, explanation, question_options(id, option_label, option_text, is_correct)')
            .ilike('question_text', `%${keyword}%`)
            .limit(15);

        const mapped = [];
        for (const q of qs || []) {
            const opts = (q.question_options || []).sort((a, b) =>
                String(a.option_label || '').localeCompare(String(b.option_label || ''))
            );
            if (opts.length < 4) continue;
            const cleanOpts = opts.slice(0, 4).map((o) => stripHtml(o.option_text));
            const correctIdx = opts.slice(0, 4).findIndex((o) => o.is_correct);
            if (correctIdx < 0 || cleanOpts.some((t) => !t)) continue;

            const qText = stripHtml(q.question_text);
            if (qText.length < 15 || qText.length > 350) continue;

            mapped.push({
                id: `pyq_${q.id}`,
                question: qText,
                options: cleanOpts,
                correctIndex: correctIdx,
                explanation: stripHtml(q.explanation || 'Refer to the topic notes for the concept derivation.').slice(0, 280),
                source: 'pyq',
            });
            if (mapped.length >= limit) break;
        }
        return mapped;
    } catch {
        return [];
    }
}

async function generateWithGemini({ moduleTitle, topicTitle, topicText, needMcqs }) {
    const key = getGeminiKey();
    if (!key) return { flashcards: [], mcqs: [] };

    const snippet = stripHtml(topicText).slice(0, 3200);
    const prompt = `You are an expert Engineering exam mentor (GATE / TNPSC AE / SSC JE).
Based strictly on the E-Notes section below, return ONLY valid JSON:
{
  "flashcards": [
    {"front": "Key formula or concept title (max 10 words)", "back": "Exact formula, units, condition or 1-line exam rule (max 30 words)"}
  ],
  "mcqs": [
    {
      "question": "Clear exam-style MCQ based on the notes",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Concise 1-2 sentence explanation"
    }
  ]
}

Rules:
- Generate 5 flashcards (prioritize formulas, standard limits, IS code rules, or key definitions).
- Generate ${needMcqs} high-yield MCQs (plain text, clean readable formulas, no Markdown/LaTeX).
- "correctIndex" must be 0, 1, 2, or 3.

Module: ${moduleTitle || 'Engineering Notes'}
Topic: ${topicTitle || 'Current Topic'}
Notes Content:
${snippet || topicTitle}`;

    try {
        const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(18000),
                body: JSON.stringify({
                    contents: [{ parts: [{ text: prompt }] }],
                    generationConfig: { temperature: 0.25, maxOutputTokens: 1600, responseMimeType: 'application/json' },
                }),
            }
        );
        if (!res.ok) return { flashcards: [], mcqs: [] };
        const data = await res.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        const parsed = raw ? JSON.parse(raw) : {};
        return {
            flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards.slice(0, 6) : [],
            mcqs: Array.isArray(parsed.mcqs)
                ? parsed.mcqs.slice(0, needMcqs).map((m, i) => ({
                    id: `ai_${Date.now()}_${i}`,
                    question: String(m.question || '').trim(),
                    options: Array.isArray(m.options) ? m.options.slice(0, 4).map(String) : [],
                    correctIndex: Number.isInteger(m.correctIndex) ? m.correctIndex : 0,
                    explanation: String(m.explanation || '').trim(),
                    source: 'ai',
                })).filter((m) => m.question && m.options.length === 4)
                : [],
        };
    } catch {
        return { flashcards: [], mcqs: [] };
    }
}

export async function POST(req) {
    try {
        const body = await req.json();
        const contentId = body?.contentId ? String(body.contentId) : 'adhoc';
        const topicIndex = Number.isFinite(Number(body?.topicIndex)) ? Number(body.topicIndex) : 0;
        const moduleTitle = String(body?.moduleTitle || '');
        const topicTitle = String(body?.topicTitle || 'Topic');
        const topicText = String(body?.topicText || '');
        const refresh = body?.refresh === true;

        const cacheKey = `${contentId}::${topicIndex}`;

        if (!refresh && contentId !== 'adhoc') {
            const { data: cached } = await supabaseAdmin
                .from('enotes_topic_practice_cache')
                .select('flashcards, mcqs')
                .eq('cache_key', cacheKey)
                .maybeSingle();

            if (cached && Array.isArray(cached.mcqs) && cached.mcqs.length > 0) {
                return NextResponse.json({
                    success: true,
                    cached: true,
                    flashcards: cached.flashcards || [],
                    mcqs: cached.mcqs,
                });
            }
        }

        const bankMcqs = await fetchMatchingBankMcqs(topicTitle, 5);
        const needMcqs = Math.max(0, 5 - bankMcqs.length);
        const aiResult = await generateWithGemini({
            moduleTitle,
            topicTitle,
            topicText,
            needMcqs: needMcqs > 0 ? needMcqs : 0,
        });

        const mcqs = [...bankMcqs, ...(aiResult.mcqs || [])].slice(0, 5);
        const flashcards = aiResult.flashcards || [];

        if (contentId !== 'adhoc' && (mcqs.length > 0 || flashcards.length > 0)) {
            await supabaseAdmin
                .from('enotes_topic_practice_cache')
                .upsert({
                    cache_key: cacheKey,
                    flashcards,
                    mcqs,
                    created_at: new Date().toISOString(),
                }, { onConflict: 'cache_key' });
        }

        return NextResponse.json({
            success: true,
            cached: false,
            flashcards,
            mcqs,
        });
    } catch (error) {
        console.error('[ENotes Practice MCQs] Error:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
