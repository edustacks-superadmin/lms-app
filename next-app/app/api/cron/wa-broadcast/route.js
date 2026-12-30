import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isAgentEnabled, logAgentRun } from '@/lib/server/agentTelemetry';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { latexToUnicode } from '@/lib/server/telegramFormat';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';

export const maxDuration = 60;

const WA_TARGETS = [
    { id: '120363319041451345@g.us', name: 'TNPSC AE 2026' },
    { id: '120363323250085997@g.us', name: 'TNPSC JDO 2026' },
    { id: '120363183930160697@newsletter', name: 'Mahesh IES Academy Chennai (Channel)' },
];

const FOOTER_LINKS =
    `\n\n📲 *Join Mahesh IES Academy:*\n` +
    `• App & Store: https://maheshiesacademy.edustacks.co.in/store\n` +
    `• YouTube: https://www.youtube.com/channel/UCO-pkRGJeRZzmxwDokhOpsg\n` +
    `• Telegram: https://t.me/maheshiesacademy\n` +
    `• WhatsApp Channel: https://whatsapp.com/channel/0029Va9zzCt6mYPJDKgU0x1M`;

const CIVIL_PYQ_FOLDER_IDS = [3902, 3814, 637, 903, 64];
const CIVIL_SUBJECT_IDS = [14, 5, 28, 35, 309, 312, 370, 412, 120, 158];

async function buildPyqMessage(usedQuestionIds) {
    // Prefer Civil Engineering PYQ folders first
    const { data: folderItems } = await supabaseAdmin
        .from('question_folder_items')
        .select('question_id')
        .in('folder_id', CIVIL_PYQ_FOLDER_IDS)
        .limit(300);

    const folderQIds = Array.from(new Set((folderItems || []).map(f => f.question_id).filter(Boolean)));
    let pool = [];

    if (folderQIds.length > 0) {
        const { data: civilQs } = await supabaseAdmin
            .from('questions')
            .select('id, question_text')
            .in('id', folderQIds.slice(0, 120));
        pool = civilQs || [];
    }

    if (pool.length < 15) {
        const { data: subjQs } = await supabaseAdmin
            .from('questions')
            .select('id, question_text')
            .in('subject_id', CIVIL_SUBJECT_IDS)
            .order('id', { ascending: false })
            .limit(80);
        pool = [...pool, ...(subjQs || [])];
    }

    const picked = [];
    for (const q of pool) {
        if (usedQuestionIds.has(q.id)) continue;
        const txt = latexToUnicode(q.question_text);
        if (txt.length < 20 || txt.length > 260) continue;

        const { data: opts } = await supabaseAdmin
            .from('question_options')
            .select('option_label, option_text, is_correct')
            .eq('question_id', q.id)
            .order('option_order', { ascending: true });

        const correct = (opts || []).find(o => o.is_correct);
        if (opts && opts.length >= 2 && correct) {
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
        text: `🔥 *Daily 5 Civil Engineering PYQs — Mahesh IES Academy*\n\n${qBlock}\n\n✅ *Answers:* ${ansBlock}${FOOTER_LINKS}`,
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
            .limit(15);

        const sentPostIds = new Set();
        const usedQuestionIds = new Set();
        for (const r of prevRuns || []) {
            if (r?.meta?.postId) sentPostIds.add(Number(r.meta.postId));
            if (Array.isArray(r?.meta?.questionIds)) {
                r.meta.questionIds.forEach(id => usedQuestionIds.add(Number(id)));
            }
        }

        let contentType = 'pyq';
        let postId = null;
        let questionIds = [];
        let messageText = '';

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
                messageText =
                    `📢 *${latestPost.title}*\n\n` +
                    `${latestPost.summary || 'Latest exam alert & preparation guide from Mahesh IES Academy.'}\n\n` +
                    `👉 Read Full Details: ${postUrl}${FOOTER_LINKS}`;
            }
        }

        if (!messageText) {
            const pyq = await buildPyqMessage(usedQuestionIds);
            if (!pyq) {
                return NextResponse.json({ success: true, message: 'No new post or PYQs to broadcast' });
            }
            contentType = 'daily_pyq';
            questionIds = pyq.questionIds;
            messageText = pyq.text;
        }

        const results = await Promise.all(
            WA_TARGETS.map(async (target) => {
                const res = await sendWhatsAppMessage({ to: target.id, message: messageText });
                return { id: target.id, name: target.name, success: Boolean(res?.success), error: res?.error || null };
            })
        );

        const sentCount = results.filter(r => r.success).length;

        const chatIds = await getAdminNotificationChatIds();
        const summaryMsg =
            `💬 <b>WhatsApp Auto-Broadcast (${contentType})</b>\n` +
            `Delivered to <b>${sentCount}/${WA_TARGETS.length}</b> targets:\n` +
            results.map(r => `• ${r.success ? '✅' : '❌'} ${r.name}${r.error ? ` (${r.error})` : ''}`).join('\n');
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
            meta: { contentType, postId, questionIds, sentCount, results },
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
