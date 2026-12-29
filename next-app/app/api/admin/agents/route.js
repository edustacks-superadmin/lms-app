import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { clearAgentCache, logAgentRun } from '@/lib/server/agentTelemetry';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';

export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const division = searchParams.get('division') || 'all';

        let query = supabaseAdmin
            .from('ai_agents')
            .select('*')
            .order('status', { ascending: true })
            .order('division', { ascending: true })
            .order('name', { ascending: true });

        if (division !== 'all') {
            query = query.eq('division', division);
        }

        const [{ data: agents, error: agentsErr }, { data: runs, error: runsErr }] = await Promise.all([
            query,
            supabaseAdmin
                .from('ai_agent_runs')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(60),
        ]);

        if (agentsErr) {
            return NextResponse.json({ success: false, error: agentsErr.message }, { status: 500 });
        }

        const list = agents || [];
        const summary = {
            total: list.length,
            active: list.filter(a => a.status === 'active').length,
            paused: list.filter(a => a.status === 'paused').length,
            error: list.filter(a => a.status === 'error').length,
            runsToday: list.reduce((sum, a) => sum + (a.runs_today || 0), 0),
            errorsToday: list.reduce((sum, a) => sum + (a.errors_today || 0), 0),
            tokensToday: list.reduce((sum, a) => sum + (a.tokens_today || 0), 0),
            costTodayInr: Number(list.reduce((sum, a) => sum + Number(a.cost_today_inr || 0), 0).toFixed(2)),
        };

        return NextResponse.json({
            success: true,
            summary,
            agents: list,
            runs: runsErr ? [] : (runs || []),
        });
    } catch (err) {
        return NextResponse.json({ success: false, error: err?.message || 'Failed to load agents' }, { status: 500 });
    }
}

export async function PATCH(req) {
    try {
        const body = await req.json();
        const { agentId, division, status, daily_budget_inr, action } = body || {};

        if (action === 'reset_daily') {
            const { error } = await supabaseAdmin
                .from('ai_agents')
                .update({ runs_today: 0, errors_today: 0, tokens_today: 0, cost_today_inr: 0, updated_at: new Date().toISOString() })
                .neq('id', '');
            if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
            clearAgentCache();
            return NextResponse.json({ success: true });
        }

        if (division && status) {
            const { error } = await supabaseAdmin
                .from('ai_agents')
                .update({ status, updated_at: new Date().toISOString() })
                .eq('division', division);
            if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
            clearAgentCache();
            return NextResponse.json({ success: true });
        }

        if (!agentId) {
            return NextResponse.json({ success: false, error: 'agentId or division is required' }, { status: 400 });
        }

        const updates = { updated_at: new Date().toISOString() };
        if (status) {
            updates.status = status;
            if (status === 'active') updates.last_error = null;
        }
        if (daily_budget_inr !== undefined) {
            updates.daily_budget_inr = Number(daily_budget_inr) || 0;
        }

        const { data, error } = await supabaseAdmin
            .from('ai_agents')
            .update(updates)
            .eq('id', agentId)
            .select()
            .single();

        if (error) {
            return NextResponse.json({ success: false, error: error.message }, { status: 500 });
        }

        clearAgentCache(agentId);
        return NextResponse.json({ success: true, agent: data });
    } catch (err) {
        return NextResponse.json({ success: false, error: err?.message || 'Failed to update agent' }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const body = await req.json();

        if (body?.action === 'send_watchdog_digest') {
            const { data: agents } = await supabaseAdmin.from('ai_agents').select('*');
            const list = agents || [];
            const active = list.filter(a => a.status === 'active').length;
            const paused = list.filter(a => a.status === 'paused').length;
            const errored = list.filter(a => a.status === 'error');
            const runsToday = list.reduce((s, a) => s + (a.runs_today || 0), 0);
            const errorsToday = list.reduce((s, a) => s + (a.errors_today || 0), 0);
            const costToday = list.reduce((s, a) => s + Number(a.cost_today_inr || 0), 0);

            const errorLines = errored.length > 0
                ? `\n\n⚠️ <b>Agents with Errors:</b>\n` + errored.map(a => `• <b>${a.name}</b>: ${a.last_error || 'Error'}`).join('\n')
                : '\n\n✅ <b>All active agents are healthy.</b>';

            const msg =
                `🤖 <b>AI Command Center — Watchdog Digest</b>\n\n` +
                `• <b>Registered Swarm:</b> ${list.length} / 100\n` +
                `• <b>Active:</b> ${active} | <b>Paused:</b> ${paused} | <b>Error:</b> ${errored.length}\n` +
                `• <b>Runs Today:</b> ${runsToday} (Errors: ${errorsToday})\n` +
                `• <b>Est. AI Spend Today:</b> ₹${costToday.toFixed(2)}` +
                errorLines;

            const chatIds = await getAdminNotificationChatIds();
            for (const chatId of chatIds) {
                await sendMessage(chatId, msg, { parse_mode: 'HTML' });
            }

            await logAgentRun({
                agentId: 'watchdog-supervisor',
                status: 'ok',
                provider: 'internal',
                model: 'watchdog-digest',
                meta: { total: list.length, active, errored: errored.length, sentTo: chatIds.length },
            });

            return NextResponse.json({ success: true, sentTo: chatIds.length });
        }

        const { id, name, division, description, model_tier, provider, schedule_type, endpoint_path, daily_budget_inr } = body || {};
        if (!id || !name || !division) {
            return NextResponse.json({ success: false, error: 'id, name, and division are required' }, { status: 400 });
        }

        const cleanId = String(id).trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-');
        const { data, error } = await supabaseAdmin
            .from('ai_agents')
            .insert({
                id: cleanId,
                name: String(name).trim(),
                division: String(division).trim(),
                description: description || '',
                model_tier: model_tier || 'flash',
                provider: provider || 'gemini',
                schedule_type: schedule_type || 'on_demand',
                status: 'paused',
                endpoint_path: endpoint_path || '',
                daily_budget_inr: Number(daily_budget_inr) || 25,
            })
            .select()
            .single();

        if (error) {
            return NextResponse.json({ success: false, error: error.message }, { status: 500 });
        }

        return NextResponse.json({ success: true, agent: data });
    } catch (err) {
        return NextResponse.json({ success: false, error: err?.message || 'Failed to process request' }, { status: 500 });
    }
}
