import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isAgentEnabled, logAgentRun } from '@/lib/server/agentTelemetry';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { latexToUnicode } from '@/lib/server/telegramFormat';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';

export const maxDuration = 60;

const WA_TARGETS = [
    {
        id: '120363319041451345@g.us',
        name: 'TNPSC AE 2026',
        header: '🔥 *Daily 5 TNPSC AE Civil PYQs — Mahesh IES Academy*',
        folderIds: [3817, 3819, 685, 1045, 1521, 1289, 1194],
    },
    {
        id: '120363323250085997@g.us',
        name: 'TNPSC JDO 2026',
        header: '🔥 *Daily 5 TNPSC JDO Civil PYQs — Mahesh IES Academy*',
        folderIds: [3902, 598, 600, 614, 615, 616, 617, 618, 619, 620, 623, 624, 625, 626, 627],
    },
    {
        id: '120363304699939867@g.us',
        name: 'TNPSC Surveyor & Draftsman 2027',
        header: '🔥 *Daily 5 Surveyor & Draughtsman PYQs — Mahesh IES Academy*',
        folderIds: [3814, 3903, 637, 650, 652, 902, 903],
    },
    {
        id: '120363183930160697@newsletter',
        name: 'Mahesh IES Academy Chennai (Channel)',
        header: '🔥 *Daily 5 Civil Engineering PYQs — Mahesh IES Academy*',
        folderIds: [64, 3817, 3902, 3814],
    },
];

const FOOTER_LINKS =
    `\n\n📲 *Join Mahesh IES Academy:*\n` +
    `• App & Store: https://maheshiesacademy.edustacks.co.in/store\n` +
    `• YouTube: https://www.youtube.com/channel/UCO-pkRGJeRZzmxwDokhOpsg\n` +
    `• Telegram: https://t.me/maheshiesacademy\n` +
    `• WhatsApp Channel: https://whatsapp.com/channel/0029Va9zzCt6mYPJDKgU0x1M`;

async function buildPyqMessageForTarget(target, usedQuestionIds) {
    const { data: folderItems } = await supabaseAdmin
        .from('question_folder_items')
        .select('question_id')
        .in('folder_id', target.folderIds)
        .limit(400);

    const candidateIds = Array.from(new Set((folderItems || []).map(f => f.question_id).filter(id => id && !usedQuestionIds.has(id))));
    if (candidateIds.length === 0) return null;

    const { data: pool } = await supabaseAdmin
        .from('questions')
        .select('id, question_text')
        .in('id', candidateIds.slice(0, 120));

const IMAGE_DEPENDENT_RX = /\b(shown below|given below|in the figure|given figure|diagram|following figure|circuit shown|above figure)\b/i;
const PLACEHOLDER_OPT_RX = /^(சரியான விடை|தவறான விடை|correct answer|wrong answer|option\s*[a-d])$/i;

    const picked = [];
    for (const q of pool || []) {
        if (usedQuestionIds.has(q.id)) continue;
        if (/<img\b/i.test(q.question_text || '')) continue;
        const txt = latexToUnicode(q.question_text);
        if (txt.length < 20 || txt.length > 260) continue;
        if (IMAGE_DEPENDENT_RX.test(txt)) continue;

        const { data: opts } = await supabaseAdmin
            .from('question_options')
            .select('option_label, option_text, is_correct')
            .eq('question_id', q.id)
            .order('option_order', { ascending: true });

        const optTexts = (opts || []).map(o => latexToUnicode(o.option_text));
        const hasPlaceholderOpt = optTexts.some(t => !t || PLACEHOLDER_OPT_RX.test(t));
        const allDistinct = new Set(optTexts.map(t => t.toLowerCase())).size === optTexts.length;
        const correct = (opts || []).find(o => o.is_correct);
        if (opts && opts.length >= 2 && correct && !hasPlaceholderOpt && allDistinct) {
            usedQuestionIds.add(q.id);
            picked.push({
                id: q.id,
                text: txt,
                opts: opts.map(o => `${o.option_label}) ${latexToUnicode(o.option_text)}`),
                answer: `${correct.option_label}) ${latexToUnicode(correct.option_text)}`,
            });
        }
        if (picked.length >= 5) break;
    }

    if (picked.length === 0) return null;

    const qBlock = picked.map((q, i) => `*Q${i + 1}.* ${q.text}\n${q.opts.join('\n')}`).join('\n\n');
    const ansBlock = picked.map((q, i) => `Q${i + 1}: *${q.answer}*`).join(' | ');

    return {
        questionIds: picked.map(q => q.id),
        text: `${target.header}\n\n${qBlock}\n\n✅ *Answers:* ${ansBlock}${FOOTER_LINKS}`,
    };
}

/**
 * WhatsApp Group & Channel Broadcaster
 * GET /api/cron/wa-broadcast
 */
export async function GET(req) {
    const start = Date.now();
    try {
        const cronSecret = req.headers.get('x-cron-secret');
        const expectedSecret = process.env.CRON_SECRET;
        if (expectedSecret && cronSecret !== expectedSecret) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        if (!(await isAgentEnabled('wa-channel-broadcaster'))) {
            return NextResponse.json({ success: true, skipped: true, reason: 'Agent is paused' });
        }

        const { searchParams } = new URL(req.url);
        const forceMode = searchParams.get('mode') || '';

        const { data: prevRuns } = await supabaseAdmin
            .from('ai_agent_runs')
            .select('meta')
            .eq('agent_id', 'wa-channel-broadcaster')
            .eq('status', 'ok')
            .order('created_at', { ascending: false })
            .limit(20);

        const sentPostIds = new Set();
        const usedQuestionIds = new Set();
        for (const r of prevRuns || []) {
            if (r?.meta?.postId) sentPostIds.add(Number(r.meta.postId));
            if (Array.isArray(r?.meta?.questionIds)) {
                r.meta.questionIds.forEach(id => usedQuestionIds.add(Number(id)));
            }
        }

        let contentType = 'daily_pyq';
        let postId = null;
        let sharedAlertText = '';

        if (forceMode !== 'pyq') {
            const { data: latestPost } = await supabaseAdmin
                .from('posts')
                .select('id, title, slug, summary')
                .eq('status', 'published')
                .eq('access_control', 'Public')
                .eq('is_deleted', false)
                .order('id', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (latestPost && !sentPostIds.has(latestPost.id)) {
                contentType = 'exam_alert';
                postId = latestPost.id;
                const postUrl = `https://maheshiesacademy.edustacks.co.in/posts/${latestPost.slug || latestPost.id}`;
                sharedAlertText =
                    `📢 *${latestPost.title}*\n\n` +
                    `${latestPost.summary || 'Latest exam alert & preparation guide from Mahesh IES Academy.'}\n\n` +
                    `👉 Read Full Details: ${postUrl}${FOOTER_LINKS}`;
            }
        }

        const allQuestionIds = [];
        const payloads = [];

        if (sharedAlertText) {
            for (const target of WA_TARGETS) {
                payloads.push({ target, message: sharedAlertText, qIds: [] });
            }
        } else {
            for (const target of WA_TARGETS) {
                const pyq = await buildPyqMessageForTarget(target, usedQuestionIds);
                if (pyq) {
                    allQuestionIds.push(...pyq.questionIds);
                    payloads.push({ target, message: pyq.text, qIds: pyq.questionIds });
                }
            }
        }

        if (payloads.length === 0) {
            return NextResponse.json({ success: true, message: 'No new post or PYQs to broadcast' });
        }

        const results = await Promise.all(
            payloads.map(async ({ target, message, qIds }) => {
                const res = await sendWhatsAppMessage({ to: target.id, message });
                return {
                    id: target.id,
                    name: target.name,
                    questionIds: qIds,
                    success: Boolean(res?.success),
                    error: res?.error || null,
                };
            })
        );

        const sentCount = results.filter(r => r.success).length;

        const chatIds = await getAdminNotificationChatIds();
        const summaryMsg =
            `💬 <b>WhatsApp Auto-Broadcast (${contentType})</b>\n` +
            `Delivered to <b>${sentCount}/${payloads.length}</b> targets:\n` +
            results.map(r => `• ${r.success ? '✅' : '❌'} ${r.name}${r.questionIds.length ? ` (${r.questionIds.length} Qs)` : ''}${r.error ? ` (${r.error})` : ''}`).join('\n');
        for (const chatId of chatIds) {
            await sendMessage(chatId, summaryMsg, { parse_mode: 'HTML' });
        }

        await logAgentRun({
            agentId: 'wa-channel-broadcaster',
            status: sentCount > 0 ? 'ok' : 'error',
            provider: 'openwa',
            model: contentType,
            latencyMs: Date.now() - start,
            errorMessage: sentCount === 0 ? 'Failed to deliver to all WhatsApp targets' : '',
            meta: { contentType, postId, questionIds: allQuestionIds, sentCount, results },
        });

        return NextResponse.json({ success: sentCount > 0, contentType, sentCount, results });
    } catch (err) {
        await logAgentRun({
            agentId: 'wa-channel-broadcaster',
            status: 'error',
            provider: 'openwa',
            model: 'wa-broadcast',
            latencyMs: Date.now() - start,
            errorMessage: err?.message || 'WA broadcast failed',
        });
        return NextResponse.json({ success: false, error: err?.message || 'WA broadcast failed' }, { status: 500 });
    }
}
