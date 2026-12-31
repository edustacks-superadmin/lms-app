import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { verifyCronSecret, isAgentEnabled, logAgentRun } from '@/lib/server/cronAgentHelper';

export const dynamic = 'force-dynamic';

async function runPrimeLeadsDigest(req) {
    const start = Date.now();
    const agentId = 'prime-leads-radar';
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

        const { data, error } = await supabaseAdmin
            .from('institute_settings')
            .select('admin_dashboard_config')
            .eq('institute_id', instituteId)
            .maybeSingle();

        if (error) throw error;

        const dash = data?.admin_dashboard_config || {};
        const leads = Array.isArray(dash.prime_group_leads) ? dash.prime_group_leads : [];
        const topPrime = leads.filter((l) => l.is_prime).slice(0, 10);

        if (!dryRun && topPrime.length > 0) {
            const botToken = process.env.TELEGRAM_ADMIN_BOT_TOKEN || dash?.telegram_config?.bot_token;
            const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID || dash?.telegram_config?.admin_chat_id;
            if (botToken && chatId) {
                const lines = topPrime.map((l, i) => {
                    const contact = l.phone ? `+${l.phone}` : l.username ? `@${l.username}` : l.name;
                    return (
                        `${i + 1}. <b>[${String(l.platform).toUpperCase()}] ${l.name}</b> (${contact}) — <i>Score ${l.score}</i>\n` +
                        `   🎯 ${l.detected_exam} • 📌 ${l.group_name}\n` +
                        `   💬 "${String(l.sample_question || '').slice(0, 90)}"`
                    );
                });
                const text =
                    `🎯 <b>Prime Group Leads Radar (Top ${topPrime.length})</b>\n\n` +
                    `${lines.join('\n\n')}\n\n` +
                    `🔗 <a href="https://maheshiesacademy.edustacks.co.in/leads">Open /leads Dashboard</a>`;

                await fetch(`https://api.telegram.org/bot${botToken.trim()}/sendMessage`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' }),
                });
            }
        }

        await logAgentRun({ agentId, status: 'ok', provider: 'system', latencyMs: Date.now() - start, meta: { topPrime: topPrime.length } });
        return NextResponse.json({ success: true, dryRun, totalTracked: leads.length, topPrime });
    } catch (err) {
        console.error('[Prime Leads Digest] Error:', err);
        await logAgentRun({ agentId, status: 'error', provider: 'system', latencyMs: Date.now() - start, errorMessage: err.message });
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function GET(req) { return runPrimeLeadsDigest(req); }
export async function POST(req) { return runPrimeLeadsDigest(req); }
