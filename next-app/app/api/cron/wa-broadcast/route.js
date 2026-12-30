import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isAgentEnabled, logAgentRun } from '@/lib/server/agentTelemetry';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';

export const maxDuration = 30;

/**
 * WhatsApp Channel Update Formatter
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

        const { data: post } = await supabaseAdmin
            .from('posts')
            .select('id, title, slug, summary')
            .eq('status', 'published')
            .eq('access_control', 'Public')
            .eq('is_deleted', false)
            .order('id', { ascending: false })
            .limit(1)
            .maybeSingle();

        if (!post) {
            return NextResponse.json({ success: true, message: 'No published post found' });
        }

        const postUrl = `https://maheshiesacademy.edustacks.co.in/posts/${post.slug || post.id}`;
        const waDraft =
            `📢 *${post.title}*\n\n` +
            `${post.summary || 'Latest exam alert & preparation guide from Mahesh IES Academy.'}\n\n` +
            `👉 Read Full Details: ${postUrl}\n` +
            `🛒 Explore Courses & PYQs: https://maheshiesacademy.edustacks.co.in/store\n\n` +
            `📲 Join Us:\n` +
            `• YouTube: https://www.youtube.com/channel/UCO-pkRGJeRZzmxwDokhOpsg\n` +
            `• Telegram: https://t.me/maheshiesacademy\n` +
            `• WhatsApp Channel: https://whatsapp.com/channel/0029Va9zzCt6mYPJDKgU0x1M`;

        const chatIds = await getAdminNotificationChatIds();
        for (const chatId of chatIds) {
            await sendMessage(
                chatId,
                `💬 <b>WhatsApp Channel Broadcast Draft (Copy & Post):</b>\n\n<pre>${waDraft}</pre>`,
                { parse_mode: 'HTML' }
            );
        }

        await logAgentRun({
            agentId: 'wa-channel-broadcaster',
            status: 'ok',
            provider: 'internal',
            model: 'wa-formatter',
            latencyMs: Date.now() - start,
            meta: { postId: post.id, sentToAdmin: chatIds.length },
        });

        return NextResponse.json({ success: true, postId: post.id, waDraft });
    } catch (err) {
        await logAgentRun({
            agentId: 'wa-channel-broadcaster',
            status: 'error',
            provider: 'internal',
            model: 'wa-formatter',
            latencyMs: Date.now() - start,
            errorMessage: err?.message || 'WA broadcast formatter failed',
        });
        return NextResponse.json({ success: false, error: err?.message || 'WA broadcast formatter failed' }, { status: 500 });
    }
}
