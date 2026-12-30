import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isAgentEnabled, logAgentRun } from '@/lib/server/agentTelemetry';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';

export const maxDuration = 30;

/**
 * Revenue Attribution & Cost Guard Agent
 * GET /api/cron/roi-audit
 */
export async function GET(req) {
    const start = Date.now();
    try {
        const cronSecret = req.headers.get('x-cron-secret');
        const expectedSecret = process.env.CRON_SECRET;
        if (expectedSecret && cronSecret !== expectedSecret) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        if (!(await isAgentEnabled('roi-attribution-auditor'))) {
            return NextResponse.json({ success: true, skipped: true, reason: 'Agent is paused' });
        }

        const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

        const [{ data: orders }, { data: agents }, { count: seoLeadsCount }] = await Promise.all([
            supabaseAdmin
                .from('orders')
                .select('amount')
                .eq('status', 'completed')
                .gte('created_at', since24h),
            supabaseAdmin
                .from('ai_agents')
                .select('runs_today, cost_today_inr'),
            supabaseAdmin
                .from('seo_leads')
                .select('id', { count: 'exact', head: true })
                .gte('created_at', since24h),
        ]);

        const revenue24h = (orders || []).reduce((s, o) => s + (Number(o.amount) || 0), 0);
        const aiSpendToday = (agents || []).reduce((s, a) => s + (Number(a.cost_today_inr) || 0), 0);
        const totalRunsToday = (agents || []).reduce((s, a) => s + (Number(a.runs_today) || 0), 0);

        const chatIds = await getAdminNotificationChatIds();
        const msg =
            `📊 <b>Daily ROI & Cost Guard Report (24h)</b>\n\n` +
            `• <b>Completed Sales:</b> ${orders?.length || 0} orders (<b>₹${revenue24h.toFixed(0)}</b>)\n` +
            `• <b>New SEO Leads:</b> ${seoLeadsCount || 0}\n` +
            `• <b>AI Agent Runs Today:</b> ${totalRunsToday}\n` +
            `• <b>Est. AI Spend Today:</b> ₹${aiSpendToday.toFixed(2)}`;

        for (const chatId of chatIds) {
            await sendMessage(chatId, msg, { parse_mode: 'HTML' });
        }

        await logAgentRun({
            agentId: 'roi-attribution-auditor',
            status: 'ok',
            provider: 'internal',
            model: 'roi-auditor',
            latencyMs: Date.now() - start,
            meta: { ordersCount: orders?.length || 0, revenue24h, seoLeadsCount: seoLeadsCount || 0, aiSpendToday },
        });

        return NextResponse.json({
            success: true,
            ordersCount: orders?.length || 0,
            revenue24h,
            seoLeadsCount: seoLeadsCount || 0,
            aiSpendToday,
        });
    } catch (err) {
        await logAgentRun({
            agentId: 'roi-attribution-auditor',
            status: 'error',
            provider: 'internal',
            model: 'roi-auditor',
            latencyMs: Date.now() - start,
            errorMessage: err?.message || 'ROI audit failed',
        });
        return NextResponse.json({ success: false, error: err?.message || 'ROI audit failed' }, { status: 500 });
    }
}
