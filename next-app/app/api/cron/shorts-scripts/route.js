import { NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isAgentEnabled, logAgentRun } from '@/lib/server/agentTelemetry';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';
import { latexToUnicode, markdownToTelegramHtml } from '@/lib/server/telegramFormat';

export const maxDuration = 30;

function cleanText(str = '') {
    return latexToUnicode(str);
}

/**
 * YouTube Shorts & Reels Script Agent
 * GET /api/cron/shorts-scripts
 */
export async function GET(req) {
    const start = Date.now();
    try {
        const cronSecret = req.headers.get('x-cron-secret');
        const expectedSecret = process.env.CRON_SECRET;
        if (expectedSecret && cronSecret !== expectedSecret) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        if (!(await isAgentEnabled('yt-shorts-script-agent'))) {
            return NextResponse.json({ success: true, skipped: true, reason: 'Agent is paused' });
        }

        const apiKey = (process.env.GEMINI_API_KEYS || '').split(',').map(s => s.trim()).find(Boolean) || process.env.GEMINI_API_KEY;
        if (!apiKey) {
            throw new Error('GEMINI_API_KEY not configured');
        }

        const { data: questions } = await supabaseAdmin
            .from('questions')
            .select('id, question_text, explanation, percentage_correct')
            .not('explanation', 'is', null)
            .order('percentage_correct', { ascending: true, nullsFirst: false })
            .limit(20);

        const q = (questions || []).find(item => cleanText(item.question_text).length >= 25);
        if (!q) {
            throw new Error('No question found for Shorts script');
        }

        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({ model: 'gemini-3.5-flash-lite' });

        const prompt = `Create a crisp 45-second YouTube Shorts / Instagram Reels script for Indian competitive exam aspirants (GATE / SSC JE / RRB / TNPSC) based on this high-trap question:

Question: ${cleanText(q.question_text)}
Explanation: ${cleanText(q.explanation).slice(0, 600)}

Return a short, punchy output with:
1. Hook (first 3 seconds, curiosity-driven)
2. 20s Trap & Concept Explanation
3. 10s Exam-Hall Shortcut
4. CTA (mention Mahesh IES Academy App & Store)
5. Short Title + 5 hashtags
Keep it practical and ready to record.`;

        const result = await model.generateContent(prompt);
        const scriptText = result.response.text();

        const formattedScript = markdownToTelegramHtml(scriptText);
        const chatIds = await getAdminNotificationChatIds();
        const tgMsg = `🎬 <b>YouTube Shorts Script Ready (Q#${q.id})</b>\n\n${formattedScript.slice(0, 3500)}`;
        for (const chatId of chatIds) {
            await sendMessage(chatId, tgMsg, { parse_mode: 'HTML' });
        }

        await logAgentRun({
            agentId: 'yt-shorts-script-agent',
            status: 'ok',
            provider: 'gemini',
            model: 'gemini-3.5-flash-lite',
            latencyMs: Date.now() - start,
            meta: { questionId: q.id, sentToAdmin: chatIds.length },
        });

        return NextResponse.json({ success: true, questionId: q.id, scriptPreview: scriptText.slice(0, 300) });
    } catch (err) {
        await logAgentRun({
            agentId: 'yt-shorts-script-agent',
            status: 'error',
            provider: 'gemini',
            model: 'gemini-3.5-flash-lite',
            latencyMs: Date.now() - start,
            errorMessage: err?.message || 'Shorts script generation failed',
        });
        return NextResponse.json({ success: false, error: err?.message || 'Shorts script generation failed' }, { status: 500 });
    }
}
