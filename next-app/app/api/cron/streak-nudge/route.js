import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isAgentEnabled, logAgentRun } from '@/lib/server/agentTelemetry';

export const maxDuration = 30;

/**
 * Daily Streak & Habit Nudger
 * GET /api/cron/streak-nudge
 */
export async function GET(req) {
    const start = Date.now();
    try {
        const cronSecret = req.headers.get('x-cron-secret');
        const expectedSecret = process.env.CRON_SECRET;
        if (expectedSecret && cronSecret !== expectedSecret) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        if (!(await isAgentEnabled('streak-habit-nudger'))) {
            return NextResponse.json({ success: true, skipped: true, reason: 'Agent is paused' });
        }

        const cutoffIso = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();

        const [{ data: recentAttempts }, { data: tokens }] = await Promise.all([
            supabaseAdmin
                .from('exam_attempts')
                .select('member_id')
                .gte('created_at', cutoffIso),
            supabaseAdmin
                .from('push_tokens')
                .select('member_id, expo_push_token')
                .eq('is_active', true)
                .limit(500),
        ]);

        const activeRecently = new Set((recentAttempts || []).map(a => a.member_id).filter(Boolean));
        const targetTokens = Array.from(
            new Set(
                (tokens || [])
                    .filter(t => t.member_id && !activeRecently.has(t.member_id))
                    .map(t => t.expo_push_token)
                    .filter(Boolean)
            )
        );

        let sentOk = 0;
        for (let i = 0; i < targetTokens.length; i += 100) {
            const batch = targetTokens.slice(i, i + 100).map(to => ({
                to,
                sound: 'default',
                title: '🔥 Keep Your Exam Prep Streak Alive!',
                body: 'Solve today’s 5 quick PYQs in 3 minutes — stay ahead of the competition!',
                data: { type: 'daily_practice', url: '/(drawer)/daily-practice' },
            }));
            const res = await fetch('https://exp.host/--/api/v2/push/send', {
                method: 'POST',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
                body: JSON.stringify(batch),
            });
            const json = await res.json();
            sentOk += (json?.data || []).filter(r => r.status === 'ok').length;
        }

        await logAgentRun({
            agentId: 'streak-habit-nudger',
            status: 'ok',
            provider: 'internal',
            model: 'streak-nudger',
            latencyMs: Date.now() - start,
            meta: { targetTokens: targetTokens.length, sentOk },
        });

        return NextResponse.json({ success: true, targetTokens: targetTokens.length, sentOk });
    } catch (err) {
        await logAgentRun({
            agentId: 'streak-habit-nudger',
            status: 'error',
            provider: 'internal',
            model: 'streak-nudger',
            latencyMs: Date.now() - start,
            errorMessage: err?.message || 'Streak nudger failed',
        });
        return NextResponse.json({ success: false, error: err?.message || 'Streak nudger failed' }, { status: 500 });
    }
}
