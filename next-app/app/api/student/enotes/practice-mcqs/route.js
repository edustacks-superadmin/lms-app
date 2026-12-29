import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { logAgentRun } from '@/lib/server/agentTelemetry';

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

function getGeminiKeys() {
    const raw = [
        ...(process.env.GEMINI_API_KEYS || '').split(','),
        process.env.GEMINI_API_KEY || '',
    ]
        .map((s) => s.trim())
        .filter((s) => s && !s.endsWith('2ZXA'));
    return [...new Set(raw)];
}

function parseJsonResponse(raw = '') {
    const cleaned = String(raw)
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
    return JSON.parse(cleaned);
}

function normalizeAiPayload(parsed, needMcqs) {
    const flashcards = Array.isArray(parsed?.flashcards)
        ? parsed.flashcards
            .filter((c) => c?.front && c?.back)
            .slice(0, 6)
            .map((c) => ({ front: String(c.front).trim(), back: String(c.back).trim() }))
        : [];
    const mcqs = Array.isArray(parsed?.mcqs)
        ? parsed.mcqs
            .slice(0, needMcqs)
            .map((m, i) => ({
                id: `ai_${Date.now()}_${i}`,
                question: String(m.question || '').trim(),
                options: Array.isArray(m.options) ? m.options.slice(0, 4).map(String) : [],
                correctIndex: Number.isInteger(m.correctIndex) ? Math.max(0, Math.min(3, m.correctIndex)) : 0,
                explanation: String(m.explanation || '').trim(),
                source: 'ai',
            }))
            .filter((m) => m.question && m.options.length === 4)
        : [];
    return { flashcards, mcqs };
}

async function generateWithAi({ moduleTitle, topicTitle, topicText, needMcqs = 5 }) {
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

    const keys = getGeminiKeys().slice(0, 4);
    for (const key of keys) {
        for (const model of ['gemini-2.5-flash', 'gemini-flash-latest']) {
            try {
                const res = await fetch(
                    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        signal: AbortSignal.timeout(12000),
                        body: JSON.stringify({
                            contents: [{ parts: [{ text: prompt }] }],
                            generationConfig: { temperature: 0.25, maxOutputTokens: 1800, responseMimeType: 'application/json' },
                        }),
                    }
                );
                if (!res.ok) continue;
                const data = await res.json();
                const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
                if (!raw) continue;
                const normalized = normalizeAiPayload(parseJsonResponse(raw), needMcqs);
                if (normalized.mcqs.length > 0 || normalized.flashcards.length > 0) {
                    return normalized;
                }
            } catch {}
        }
    }

    const freeKey = (process.env.FREEAI_API_KEY || '').trim();
    const freeBase = (process.env.FREEAI_BASE_URL || 'https://www.freeai.com/api/v1').replace(/\/+$/, '');
    if (freeKey) {
        try {
            const res = await fetch(`${freeBase}/chat/completions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${freeKey}` },
                signal: AbortSignal.timeout(16000),
                body: JSON.stringify({
                    model: 'cheaperinference/beam-contributor',
                    messages: [
                        { role: 'system', content: 'Return ONLY valid JSON.' },
                        { role: 'user', content: prompt },
                    ],
                    temperature: 0.25,
                    max_tokens: 1800,
                }),
            });
            if (res.ok) {
                const j = await res.json();
                const raw = j?.choices?.[0]?.message?.content;
                if (raw) {
                    const normalized = normalizeAiPayload(parseJsonResponse(raw), needMcqs);
                    if (normalized.mcqs.length > 0 || normalized.flashcards.length > 0) {
                        return normalized;
                    }
                }
            }
        } catch {}
    }

    return { flashcards: [], mcqs: [] };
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

        const aiResult = await generateWithAi({
            moduleTitle,
            topicTitle,
            topicText,
            needMcqs: 5,
        });

        const mcqs = (aiResult.mcqs || []).slice(0, 5);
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

        await logAgentRun({
            agentId: 'enotes-practice-mcqs',
            status: 'ok',
            provider: 'gemini',
            meta: { contentId, topicTitle },
        });

        return NextResponse.json({
            success: true,
            cached: false,
            flashcards,
            mcqs,
        });
    } catch (error) {
        console.error('[ENotes Practice MCQs] Error:', error);
        await logAgentRun({
            agentId: 'enotes-practice-mcqs',
            status: 'error',
            provider: 'gemini',
            errorMessage: error?.message || 'Failed to generate practice MCQs',
        });
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
