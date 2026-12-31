import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { verifyCronSecret, isAgentEnabled, logAgentRun } from '@/lib/server/cronAgentHelper';

export const dynamic = 'force-dynamic';

async function runDailyBrief(req) {
    const start = Date.now();
    const agentId = 'admin-daily-brief';
    try {
        if (!verifyCronSecret(req)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (!(await isAgentEnabled(agentId))) {
            return NextResponse.json({ success: true, skipped: true, reason: 'Agent is paused' });
        }
        const { searchParams } = new URL(req.url);
        const instituteId = parseInt(searchParams.get('instituteId') || '10', 10);
        const dryRun = searchParams.get('dryRun') === 'true';

        const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

        const [ordersRes, membersRes, attemptsRes, settingsRes] = await Promise.all([
            supabaseAdmin
                .from('orders')
                .select('amount')
                .eq('institute_id', instituteId)
                .eq('status', 'paid')
                .gte('created_at', sinceIso),
            supabaseAdmin
                .from('members')
                .select('id', { count: 'exact', head: true })
                .eq('institute_id', instituteId)
                .gte('created_at', sinceIso),
            supabaseAdmin
                .from('exam_attempts')
                .select('id', { count: 'exact', head: true })
                .eq('institute_id', instituteId)
                .eq('status', 'completed')
                .gte('submitted_at', sinceIso),
            supabaseAdmin
                .from('institute_settings')
                .select('admin_dashboard_config')
                .eq('institute_id', instituteId)
                .maybeSingle(),
        ]);

        const paidOrders = ordersRes.data || [];
        const revenue = paidOrders.reduce((acc, o) => acc + Number(o.amount || 0), 0);
        const newSignups = membersRes.count || 0;
        const testsCompleted = attemptsRes.count || 0;

        const dash = settingsRes.data?.admin_dashboard_config || {};
        const leads = Array.isArray(dash.free_material_leads) ? dash.free_material_leads : [];
        const newLeads = leads.filter((l) => l.verified_at && l.verified_at >= sinceIso).length;

        const summaryText =
            `☀️ <b>Mahesh IES Academy — Morning CEO Brief (Last 24h)</b>\n\n` +
            `💰 <b>Paid Orders:</b> ${paidOrders.length} (₹${Math.round(revenue).toLocaleString('en-IN')})\n` +
            `👤 <b>New Signups:</b> ${newSignups}\n` +
            `📄 <b>Verified PDF Leads:</b> ${newLeads}\n` +
            `📝 <b>Mock Tests Completed:</b> ${testsCompleted}\n\n` +
            `🔗 <a href="https://maheshiesacademy.edustacks.co.in/leads">View Verified Leads</a>`;

        if (!dryRun) {
            const botToken = process.env.TELEGRAM_ADMIN_BOT_TOKEN || dash?.telegram_config?.bot_token;
            const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID || dash?.telegram_config?.admin_chat_id;
            if (botToken && chatId) {
                await fetch(`https://api.telegram.org/bot${botToken.trim()}/sendMessage`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ chat_id: chatId, text: summaryText, parse_mode: 'HTML' }),
                });
            }
        }

        await logAgentRun({ agentId, status: 'ok', provider: 'system', latencyMs: Date.now() - start, meta: { paidOrders: paidOrders.length, newLeads } });
        return NextResponse.json({
            success: true,
            dryRun,
            metrics: { paidOrders: paidOrders.length, revenue, newSignups, newLeads, testsCompleted },
        });
    } catch (err) {
        console.error('[Admin Daily Brief] Error:', err);
        await logAgentRun({ agentId, status: 'error', provider: 'system', latencyMs: Date.now() - start, errorMessage: err.message });
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function GET(req) { return runDailyBrief(req); }
export async function POST(req) { return runDailyBrief(req); }
