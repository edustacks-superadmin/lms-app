import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { logAgentRun } from '@/lib/server/agentTelemetry';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';

/**
 * Central Watchdog Supervisor Agent
 * GET /api/cron/agent-watchdog
 * Audits all registered AI agents for errors, budget overruns, and sends one clean summary to Admin Telegram.
 */
export async function GET(req) {
    const start = Date.now();
    try {
        const cronSecret = req.headers.get('x-cron-secret');
        const expectedSecret = process.env.CRON_SECRET;
        if (expectedSecret && cronSecret !== expectedSecret) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { data: agents, error } = await supabaseAdmin.from('ai_agents').select('*');
        if (error) {
            return NextResponse.json({ success: false, error: error.message }, { status: 500 });
        }

        const list = agents || [];
        const errored = list.filter(a => a.status === 'error');
        const overBudget = list.filter(
            a => a.status === 'active' && Number(a.daily_budget_inr) > 0 && Number(a.cost_today_inr) >= Number(a.daily_budget_inr)
        );

        // Auto-pause agents that exceed daily budget cap
        for (const a of overBudget) {
            await supabaseAdmin
                .from('ai_agents')
                .update({
                    status: 'paused',
                    last_error: `Auto-paused: daily budget ₹${a.daily_budget_inr} exceeded (₹${Number(a.cost_today_inr).toFixed(2)})`,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', a.id);
        }

        if (errored.length > 0 || overBudget.length > 0) {
            const lines = [];
            if (errored.length > 0) {
                lines.push(`🚨 <b>Errored Agents (${errored.length}):</b>`);
                errored.slice(0, 10).forEach(a => {
                    lines.push(`• <b>${a.name}</b>: ${a.last_error || 'Error'}`);
                });
            }
            if (overBudget.length > 0) {
                lines.push(`💸 <b>Auto-Paused (Budget Cap Hit):</b>`);
                overBudget.forEach(a => {
                    lines.push(`• <b>${a.name}</b> (₹${Number(a.cost_today_inr).toFixed(2)} / ₹${a.daily_budget_inr})`);
                });
            }

            const chatIds = await getAdminNotificationChatIds();
            const alertText = `🛡️ <b>Watchdog Supervisor Alert</b>\n\n${lines.join('\n')}`;
            for (const chatId of chatIds) {
                await sendMessage(chatId, alertText, { parse_mode: 'HTML' });
            }
        }

        await logAgentRun({
            agentId: 'watchdog-supervisor',
            status: 'ok',
            provider: 'internal',
            model: 'watchdog-cron',
            latencyMs: Date.now() - start,
            meta: {
                total: list.length,
                active: list.filter(a => a.status === 'active').length,
                errored: errored.length,
                autoPaused: overBudget.length,
            },
        });

        return NextResponse.json({
            success: true,
            total: list.length,
            errored: errored.length,
            autoPaused: overBudget.length,
        });
    } catch (err) {
        await logAgentRun({
            agentId: 'watchdog-supervisor',
            status: 'error',
            provider: 'internal',
            model: 'watchdog-cron',
            latencyMs: Date.now() - start,
            errorMessage: err?.message || 'Watchdog failed',
            notifyOnError: false,
        });
        return NextResponse.json({ success: false, error: err?.message || 'Watchdog failed' }, { status: 500 });
    }
}
