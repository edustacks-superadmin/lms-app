import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { verifyCronSecret, isAgentEnabled, logAgentRun } from '@/lib/server/cronAgentHelper';

export const dynamic = 'force-dynamic';

const PORTALS = [
    { name: 'SSC', url: 'https://ssc.gov.in/api/general-notice/notices?page=1&size=10' },
    { name: 'ISRO', url: 'https://www.isro.gov.in/Careers.html' },
];

const KEYWORDS = /(junior engineer|ssc.?je|civil|electrical|mechanical|scientist|engineer|technical|recruitment|admit card|result)/i;

async function runWatcher(req) {
    const start = Date.now();
    const agentId = 'portal-watch-ssc-isro';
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

        const { data: settings } = await supabaseAdmin
            .from('institute_settings')
            .select('admin_dashboard_config')
            .eq('institute_id', instituteId)
            .maybeSingle();

        const dash = settings?.admin_dashboard_config || {};
        const seen = new Set(Array.isArray(dash.ssc_isro_seen) ? dash.ssc_isro_seen : []);
        const found = [];

        for (const p of PORTALS) {
            try {
                const res = await fetch(p.url, {
                    headers: { 'User-Agent': 'Mozilla/5.0' },
                    signal: AbortSignal.timeout(10000),
                });
                if (!res.ok) continue;
                const text = await res.text();
                const matches = text.match(/>([^<]{15,140})</g) || [];
                for (const raw of matches) {
                    const clean = raw.slice(1, -1).replace(/\s+/g, ' ').trim();
                    if (KEYWORDS.test(clean) && !seen.has(`${p.name}:${clean}`)) {
                        seen.add(`${p.name}:${clean}`);
                        found.push({ portal: p.name, title: clean, url: p.url });
                        if (found.length >= 10) break;
                    }
                }
            } catch {
                // portal timeout/skip
            }
        }

        if (!dryRun && found.length > 0) {
            dash.ssc_isro_seen = Array.from(seen).slice(-500);
            await supabaseAdmin
                .from('institute_settings')
                .update({ admin_dashboard_config: dash })
                .eq('institute_id', instituteId);

            const botToken = process.env.TELEGRAM_ADMIN_BOT_TOKEN || dash?.telegram_config?.bot_token;
            const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID || dash?.telegram_config?.admin_chat_id;
            if (botToken && chatId) {
                const lines = found.slice(0, 5).map((f) => `• <b>[${f.portal}]</b> ${f.title}`).join('\n');
                await fetch(`https://api.telegram.org/bot${botToken.trim()}/sendMessage`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        chat_id: chatId,
                        parse_mode: 'HTML',
                        text: `🚨 <b>SSC / ISRO Portal Watcher Alert</b>\n\n${lines}`,
                    }),
                }).catch(() => null);
            }
        }

        await logAgentRun({ agentId, status: 'ok', provider: 'system', latencyMs: Date.now() - start, meta: { newAlerts: found.length } });
        return NextResponse.json({ success: true, dryRun, newAlerts: found.length, found });
    } catch (err) {
        console.error('[SSC/ISRO Watcher] Error:', err);
        await logAgentRun({ agentId, status: 'error', provider: 'system', latencyMs: Date.now() - start, errorMessage: err.message });
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function GET(req) { return runWatcher(req); }
export async function POST(req) { return runWatcher(req); }
