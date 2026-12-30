import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isAgentEnabled, logAgentRun } from '@/lib/server/agentTelemetry';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';
import { latexToUnicode, escapeTelegramHtml } from '@/lib/server/telegramFormat';

export const maxDuration = 60;

const IMAGE_DEPENDENT_RX = /\b(shown below|given below|in the figure|given figure|diagram|following figure|circuit shown|above figure)\b/i;
const PLACEHOLDER_OPT_RX = /^(சரியான விடை|தவறான விடை|correct answer|wrong answer|option\s*[a-d])$/i;
const PLACEHOLDER_Q_RX = /விடை தெரியவில்லை என்பதைக் குறிக்கும்|பின்வரும் வினாக்களுக்கு \(A\), \(B\), \(C\), \(D\) மற்றும் \(E\)|^கீழ்க்கண்டவற்றுள் சரியான விடையைத் தேர்ந்தெடுக்கவும்[.।]?$/i;

const TG_CHANNEL_TARGETS = [
    {
        chatId: '@maheshiesacademy',
        name: 'Mahesh IES Academy Chennai',
        header: '🔥 <b>Daily 5 Civil &amp; GS PYQs — Mahesh IES Academy</b>',
        folderIds: [3817, 3819, 685, 3902, 3814, 64, 3885, 3884],
        storeUrl: 'https://maheshiesacademy.edustacks.co.in/store?search=TNPSC',
        ctaLabel: 'Explore All TNPSC Civil &amp; GS Courses',
    },
    {
        chatId: '@tnpsc_group4exam',
        name: 'TNPSC Group 4',
        header: '🔥 <b>Daily 5 TNPSC Group 4 &amp; GS PYQs — Mahesh IES Academy</b>',
        folderIds: [3885, 3884, 3883, 3882, 3876, 3879],
        storeUrl: 'https://maheshiesacademy.edustacks.co.in/store/product/84',
        ctaLabel: '4,400+ Solved TNPSC Group IV &amp; GS PYQs E-Booklet',
    },
    {
        chatId: '@gateexam2026',
        name: 'GATE 2027',
        header: '🔥 <b>Daily 5 GATE Civil PYQs — Mahesh IES Academy</b>',
        folderIds: [3912, 3910, 3911, 3908, 3909, 3906, 3907, 1287, 1304],
        storeUrl: 'https://maheshiesacademy.edustacks.co.in/store?search=GATE',
        ctaLabel: 'Explore All GATE Test Series, E-Notes &amp; Charts',
    },
    {
        chatId: '@sscje_civilengg',
        name: 'SSC-JE',
        header: '🔥 <b>Daily 5 SSC-JE &amp; AE Civil PYQs — Mahesh IES Academy</b>',
        folderIds: [3817, 3819, 3902, 64, 685, 1045, 1521],
        storeUrl: 'https://maheshiesacademy.edustacks.co.in/store?search=SSC',
        ctaLabel: 'Explore SSC-JE &amp; Civil Engineering Courses',
    },
];

function cleanText(str = '') {
    return escapeTelegramHtml(latexToUnicode(str));
}

async function buildPyqPostForChannel(target, usedIds) {
    const { data: folderItems } = await supabaseAdmin
        .from('question_folder_items')
        .select('question_id')
        .in('folder_id', target.folderIds)
        .limit(500);

    const candidateIds = Array.from(
        new Set((folderItems || []).map(f => f.question_id).filter(id => id && !usedIds.has(id)))
    );
    if (candidateIds.length === 0) return null;

    const { data: pool } = await supabaseAdmin
        .from('questions')
        .select('id, question_text')
        .in('id', candidateIds.slice(0, 150));

    const picked = [];
    for (const q of pool || []) {
        if (usedIds.has(q.id)) continue;
        if (/<img\b/i.test(q.question_text || '')) continue;
        const txt = cleanText(q.question_text);
        if (txt.length < 20 || txt.length > 260) continue;
        if (IMAGE_DEPENDENT_RX.test(txt) || PLACEHOLDER_Q_RX.test(txt)) continue;

        const { data: opts } = await supabaseAdmin
            .from('question_options')
            .select('option_label, option_text, is_correct')
            .eq('question_id', q.id)
            .order('option_order', { ascending: true });

        const optTexts = (opts || []).map(o => cleanText(o.option_text));
        const hasPlaceholderOpt = optTexts.some(t => !t || PLACEHOLDER_OPT_RX.test(t));
        const allDistinct = new Set(optTexts.map(t => t.toLowerCase())).size === optTexts.length;
        const correct = (opts || []).find(o => o.is_correct);
        if (opts && opts.length >= 2 && correct && !hasPlaceholderOpt && allDistinct) {
            usedIds.add(q.id);
            picked.push({
                id: q.id,
                text: txt,
                opts,
                answer: `${correct.option_label}) ${cleanText(correct.option_text)}`,
            });
        }
        if (picked.length >= 5) break;
    }

    if (picked.length === 0) return null;

    const qLines = picked
        .map((q, idx) => {
            const optText = q.opts.map(o => `${o.option_label}) ${cleanText(o.option_text)}`).join('\n');
            return `<b>Q${idx + 1}.</b> ${q.text}\n${optText}`;
        })
        .join('\n\n');

    const ansLines = picked.map((q, idx) => `Q${idx + 1}: <b>${q.answer}</b>`).join(' | ');

    const text =
        `${target.header}\n\n` +
        `${qLines}\n\n` +
        `✅ <b>Answers:</b> <tg-spoiler>${ansLines}</tg-spoiler>\n\n` +
        `📚 ${target.ctaLabel}:\n` +
        `👉 ${target.storeUrl}\n` +
        `📺 YouTube: https://www.youtube.com/channel/UCO-pkRGJeRZzmxwDokhOpsg`;

    return { questionIds: picked.map(q => q.id), text };
}

/**
 * Multi-Channel Telegram Daily 5 PYQs Curator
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
            .limit(20);

        const usedIds = new Set();
        for (const r of prevRuns || []) {
            if (Array.isArray(r?.meta?.questionIds)) {
                r.meta.questionIds.forEach(id => usedIds.add(Number(id)));
            }
        }

        const broadcastToken = process.env.TELEGRAM_BROADCAST_BOT_TOKEN;
        const allQuestionIds = [];
        const results = [];

        for (const target of TG_CHANNEL_TARGETS) {
            const built = await buildPyqPostForChannel(target, usedIds);
            if (!built) {
                results.push({ chatId: target.chatId, name: target.name, ok: false, error: 'No eligible PYQs' });
                continue;
            }

            allQuestionIds.push(...built.questionIds);
            let res = { ok: false };
            if (broadcastToken) {
                const tgRes = await fetch(`https://api.telegram.org/bot${broadcastToken}/sendMessage`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        chat_id: target.chatId,
                        text: built.text,
                        parse_mode: 'HTML',
                        disable_web_page_preview: true,
                    }),
                });
                res = await tgRes.json();
            } else {
                res = await sendMessage(target.chatId, built.text, { parse_mode: 'HTML' });
            }

            results.push({
                chatId: target.chatId,
                name: target.name,
                questionIds: built.questionIds,
                ok: Boolean(res?.ok),
                messageId: res?.result?.message_id || null,
                error: res?.ok ? null : (res?.description || 'Failed'),
            });
        }

        const sentCount = results.filter(r => r.ok).length;

        const chatIds = await getAdminNotificationChatIds();
        const summaryMsg =
            `📣 <b>Telegram Daily 5 PYQs Broadcast</b> (${sentCount}/${TG_CHANNEL_TARGETS.length} channels)\n` +
            results.map(r => `• ${r.ok ? '✅' : '❌'} <b>${r.name}</b> (${r.chatId})${r.error ? ` — ${r.error}` : ''}`).join('\n');
        for (const cid of chatIds) {
            await sendMessage(cid, summaryMsg, { parse_mode: 'HTML' });
        }

        await logAgentRun({
            agentId: 'tg-daily-pyq-curator',
            status: sentCount > 0 ? 'ok' : 'error',
            provider: 'telegram',
            model: 'multi-channel-5-pyq',
            latencyMs: Date.now() - start,
            errorMessage: sentCount === 0 ? 'Failed to post to all Telegram channels' : '',
            meta: {
                questionIds: allQuestionIds,
                sentCount,
                results,
            },
        });

        return NextResponse.json({
            success: sentCount > 0,
            sentCount,
            results,
        });
    } catch (err) {
        await logAgentRun({
            agentId: 'tg-daily-pyq-curator',
            status: 'error',
            provider: 'telegram',
            model: 'multi-channel-5-pyq',
            latencyMs: Date.now() - start,
            errorMessage: err?.message || 'Daily 5 PYQ curator failed',
        });
        return NextResponse.json({ success: false, error: err?.message || 'Daily 5 PYQ curator failed' }, { status: 500 });
    }
}
