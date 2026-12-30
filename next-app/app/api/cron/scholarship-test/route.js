import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isAgentEnabled, logAgentRun } from '@/lib/server/agentTelemetry';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';

export const maxDuration = 30;

/**
 * All-India / All-TN Weekend Scholarship Test Coordinator
 * GET /api/cron/scholarship-test
 */
export async function GET(req) {
    const start = Date.now();
    try {
        const cronSecret = req.headers.get('x-cron-secret');
        const expectedSecret = process.env.CRON_SECRET;
        if (expectedSecret && cronSecret !== expectedSecret) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        if (!(await isAgentEnabled('scholarship-test-coordinator'))) {
            return NextResponse.json({ success: true, skipped: true, reason: 'Agent is paused' });
        }

        const { data: scholarshipExams } = await supabaseAdmin
            .from('exams')
            .select('id, title, start_time, end_time')
            .ilike('title', '%Scholarship%')
            .order('id', { ascending: false })
            .limit(3);

        const latest = scholarshipExams?.[0] || null;
        let attemptCount = 0;
        if (latest?.id) {
            const { count } = await supabaseAdmin
                .from('exam_attempts')
                .select('id', { count: 'exact', head: true })
                .eq('exam_id', latest.id);
            attemptCount = count || 0;
        }

        if (latest) {
            const chatIds = await getAdminNotificationChatIds();
            const msg =
                `🏆 <b>Scholarship Test Coordinator</b>\n` +
                `• <b>Latest Event:</b> ${latest.title} (#${latest.id})\n` +
                `• <b>Total Attempts:</b> ${attemptCount}`;
            for (const chatId of chatIds) {
                await sendMessage(chatId, msg, { parse_mode: 'HTML' });
            }
        }

        await logAgentRun({
            agentId: 'scholarship-test-coordinator',
            status: 'ok',
            provider: 'internal',
            model: 'scholarship-coordinator',
            latencyMs: Date.now() - start,
            meta: { examId: latest?.id || null, attemptCount },
        });

        return NextResponse.json({ success: true, latestExam: latest, attemptCount });
    } catch (err) {
        await logAgentRun({
            agentId: 'scholarship-test-coordinator',
            status: 'error',
            provider: 'internal',
            model: 'scholarship-coordinator',
            latencyMs: Date.now() - start,
            errorMessage: err?.message || 'Scholarship coordinator failed',
        });
        return NextResponse.json({ success: false, error: err?.message || 'Scholarship coordinator failed' }, { status: 500 });
    }
}
