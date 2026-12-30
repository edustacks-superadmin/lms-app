import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isAgentEnabled, logAgentRun } from '@/lib/server/agentTelemetry';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';
import { latexToUnicode, escapeTelegramHtml } from '@/lib/server/telegramFormat';

export const maxDuration = 30;

function cleanText(str = '') {
    return escapeTelegramHtml(latexToUnicode(str));
}

/**
 * Telegram Daily 5 PYQs Curator
 * GET /api/cron/tg-daily-pyq
 */
export async function GET(req) {
    const start = Date.now();
    try {
        const cronSecret = req.headers.get('x-cron-secret');
        const expectedSecret = process.env.CRON_SECRET;
        if (expectedSecret && cronSecret !== expectedSecret) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        if (!(await isAgentEnabled('tg-daily-pyq-curator'))) {
            return NextResponse.json({ success: true, skipped: true, reason: 'Agent is paused' });
        }

        const { data: prevRuns } = await supabaseAdmin
            .from('ai_agent_runs')
            .select('meta')
            .eq('agent_id', 'tg-daily-pyq-curator')
            .eq('status', 'ok')
            .order('created_at', { ascending: false })
            .limit(10);

        const usedIds = new Set();
        for (const r of prevRuns || []) {
            if (Array.isArray(r?.meta?.questionIds)) {
                r.meta.questionIds.forEach(id => usedIds.add(Number(id)));
            }
        }

        const { data: pool } = await supabaseAdmin
            .from('questions')
            .select('id, question_text')
            .order('id', { ascending: false })
            .limit(60);

        const picked = [];
        for (const q of pool || []) {
            if (usedIds.has(q.id)) continue;
            const txt = cleanText(q.question_text);
            if (txt.length < 20 || txt.length > 260) continue;
            const { data: opts } = await supabaseAdmin
                .from('question_options')
                .select('option_label, option_text, is_correct')
                .eq('question_id', q.id)
                .order('option_order', { ascending: true });

            const correct = (opts || []).find(o => o.is_correct);
            if (opts && opts.length >= 2 && correct) {
                picked.push({ id: q.id, text: txt, opts, answer: `${correct.option_label}) ${cleanText(correct.option_text)}` });
            }
            if (picked.length >= 5) break;
        }

        if (picked.length === 0) {
            throw new Error('No eligible PYQs found for Daily 5 post');
        }

        const qLines = picked.map((q, idx) => {
            const optText = q.opts.map(o => `${o.option_label}) ${cleanText(o.option_text)}`).join('\n');
            return `<b>Q${idx + 1}.</b> ${q.text}\n${optText}`;
        }).join('\n\n');

        const ansLines = picked.map((q, idx) => `Q${idx + 1}: <b>${q.answer}</b>`).join(' | ');

        const postText =
            `🔥 <b>Daily 5 PYQs Challenge — Mahesh IES Academy</b>\n\n` +
            `${qLines}\n\n` +
            `✅ <b>Answers:</b> <tg-spoiler>${ansLines}</tg-spoiler>\n\n` +
            `📚 Practice 4,400+ Solved PYQs & Mock Tests:\n` +
            `👉 https://maheshiesacademy.edustacks.co.in/store\n` +
            `📺 YouTube: https://www.youtube.com/channel/UCO-pkRGJeRZzmxwDokhOpsg`;

        const channelTarget = process.env.TELEGRAM_CHANNEL_ID || '@maheshiesacademy';
        const broadcastToken = process.env.TELEGRAM_BROADCAST_BOT_TOKEN;
        let channelRes = { ok: false };
        if (broadcastToken) {
            const tgRes = await fetch(`https://api.telegram.org/bot${broadcastToken}/sendMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: channelTarget,
                    text: postText,
                    parse_mode: 'HTML',
                    disable_web_page_preview: true,
                }),
            });
            channelRes = await tgRes.json();
        } else {
            channelRes = await sendMessage(channelTarget, postText, { parse_mode: 'HTML' });
        }

        let deliveredTo = channelTarget;
        if (!channelRes?.ok) {
            // Fallback: send ready-to-forward post to Admin Telegram if bot isn't channel admin
            const chatIds = await getAdminNotificationChatIds();
            for (const chatId of chatIds) {
                await sendMessage(
                    chatId,
                    `📣 <b>Daily 5 PYQs (Forward to @maheshiesacademy):</b>\n\n${postText}`,
                    { parse_mode: 'HTML' }
                );
            }
            deliveredTo = 'admin_fallback';
        }

        await logAgentRun({
            agentId: 'tg-daily-pyq-curator',
            status: 'ok',
            provider: 'internal',
            model: 'daily-5-pyq',
            latencyMs: Date.now() - start,
            meta: {
                questionIds: picked.map(q => q.id),
                deliveredTo,
                channelOk: Boolean(channelRes?.ok),
            },
        });

        return NextResponse.json({
            success: true,
            postedQuestions: picked.length,
            deliveredTo,
            channelOk: Boolean(channelRes?.ok),
        });
    } catch (err) {
        await logAgentRun({
            agentId: 'tg-daily-pyq-curator',
            status: 'error',
            provider: 'internal',
            model: 'daily-5-pyq',
            latencyMs: Date.now() - start,
            errorMessage: err?.message || 'Daily 5 PYQ curator failed',
        });
        return NextResponse.json({ success: false, error: err?.message || 'Daily 5 PYQ curator failed' }, { status: 500 });
    }
}
