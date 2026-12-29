import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isAgentEnabled, logAgentRun } from '@/lib/server/agentTelemetry';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';

export const maxDuration = 30;

/**
 * Broken Image & Answer Key QA Auditor
 * GET /api/cron/qa-audit
 */
export async function GET(req) {
    const start = Date.now();
    try {
        const cronSecret = req.headers.get('x-cron-secret');
        const expectedSecret = process.env.CRON_SECRET;
        if (expectedSecret && cronSecret !== expectedSecret) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        if (!(await isAgentEnabled('broken-media-qa'))) {
            return NextResponse.json({ success: true, skipped: true, reason: 'Agent is paused' });
        }

        // 1. Check latest 100 MCQ questions for missing correct option
        const { data: recentQuestions } = await supabaseAdmin
            .from('questions')
            .select('id, question_text, question_type, answer')
            .order('id', { ascending: false })
            .limit(100);

        const qIds = (recentQuestions || []).map(q => q.id);
        const { data: options } = qIds.length
            ? await supabaseAdmin
                .from('question_options')
                .select('question_id, is_correct')
                .in('question_id', qIds)
            : { data: [] };

        const qHasCorrectOption = new Set();
        const qOptionCount = new Map();
        for (const opt of options || []) {
            qOptionCount.set(opt.question_id, (qOptionCount.get(opt.question_id) || 0) + 1);
            if (opt.is_correct) qHasCorrectOption.add(opt.question_id);
        }

        const missingKeyIds = [];
        for (const q of recentQuestions || []) {
            const count = qOptionCount.get(q.id) || 0;
            if (count > 0 && !qHasCorrectOption.has(q.id) && !q.answer) {
                missingKeyIds.push(q.id);
            }
        }

        // 2. Check latest 25 published posts for missing or broken cover images
        const { data: recentPosts } = await supabaseAdmin
            .from('posts')
            .select('id, title, cover_image')
            .eq('is_deleted', false)
            .order('id', { ascending: false })
            .limit(25);

        const postsMissingImage = (recentPosts || []).filter(p => !p.cover_image).map(p => p.id);

        if (missingKeyIds.length > 0 || postsMissingImage.length > 0) {
            const chatIds = await getAdminNotificationChatIds();
            const lines = [];
            if (missingKeyIds.length > 0) {
                lines.push(`• <b>Questions missing answer key:</b> ${missingKeyIds.length} (IDs: ${missingKeyIds.slice(0, 10).join(', ')})`);
            }
            if (postsMissingImage.length > 0) {
                lines.push(`• <b>Posts missing cover image:</b> ${postsMissingImage.length} (IDs: ${postsMissingImage.slice(0, 10).join(', ')})`);
            }
            const msg = `🧪 <b>Content QA Audit Report</b>\n\n${lines.join('\n')}`;
            for (const chatId of chatIds) {
                await sendMessage(chatId, msg, { parse_mode: 'HTML' });
            }
        }

        await logAgentRun({
            agentId: 'broken-media-qa',
            status: 'ok',
            provider: 'internal',
            model: 'qa-auditor',
            latencyMs: Date.now() - start,
            meta: {
                checkedQuestions: recentQuestions?.length || 0,
                missingKeyCount: missingKeyIds.length,
                checkedPosts: recentPosts?.length || 0,
                postsMissingImageCount: postsMissingImage.length,
            },
        });

        return NextResponse.json({
            success: true,
            checkedQuestions: recentQuestions?.length || 0,
            missingKeyCount: missingKeyIds.length,
            checkedPosts: recentPosts?.length || 0,
            postsMissingImageCount: postsMissingImage.length,
        });
    } catch (err) {
        await logAgentRun({
            agentId: 'broken-media-qa',
            status: 'error',
            provider: 'internal',
            model: 'qa-auditor',
            latencyMs: Date.now() - start,
            errorMessage: err?.message || 'QA audit failed',
        });
        return NextResponse.json({ success: false, error: err?.message || 'QA audit failed' }, { status: 500 });
    }
}
