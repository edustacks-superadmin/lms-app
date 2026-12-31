import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { verifyCronSecret, isAgentEnabled, logAgentRun } from '@/lib/server/cronAgentHelper';

export const dynamic = 'force-dynamic';

const TG_CHANNEL = '@maheshiesacademy';
const WA_NEWSLETTER = '120363183930160697@newsletter';

async function runWeeklyToppers(req) {
    const start = Date.now();
    const agentId = 'weekly-toppers';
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

        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

        const { data: attempts, error } = await supabaseAdmin
            .from('exam_attempts')
            .select('member_id, score, total_marks, submitted_at, members(display_name, first_name)')
            .eq('institute_id', instituteId)
            .eq('status', 'completed')
            .gte('submitted_at', sevenDaysAgo)
            .limit(2000);

        if (error) throw error;

        const board = new Map();
        for (const a of attempts || []) {
            if (!a.member_id) continue;
            const name = a.members?.display_name?.trim() || a.members?.first_name?.trim() || `Aspirant #${a.member_id}`;
            const score = Number(a.score || 0);
            const cur = board.get(a.member_id) || { name, totalScore: 0, tests: 0 };
            cur.totalScore += score;
            cur.tests += 1;
            board.set(a.member_id, cur);
        }

        const top5 = Array.from(board.values())
            .sort((a, b) => b.totalScore - a.totalScore || b.tests - a.tests)
            .slice(0, 5);

        if (top5.length === 0) {
            return NextResponse.json({ success: true, toppers: [], message: 'No completed attempts in last 7 days.' });
        }

        const medals = ['🥇', '🥈', '🥉', '🏅', '🏅'];
        const rowsText = top5
            .map((t, i) => `${medals[i]} *#${i + 1} ${t.name}* — ${Math.round(t.totalScore)} pts (${t.tests} tests)`)
            .join('\n');

        const waMessage =
            `🏆 *WEEKLY TOPPERS LEADERBOARD* 🏆\n` +
            `_Mahesh IES Academy • Top Performers of the Week_\n\n` +
            `${rowsText}\n\n` +
            `🔥 Want your name on next Sunday's Leaderboard?\n` +
            `Practice 4,400+ Solved PYQs & Mock Tests:\n` +
            `👉 https://maheshiesacademy.edustacks.co.in/store\n` +
            `📱 App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile`;

        const tgRows = top5
            .map((t, i) => `${medals[i]} <b>#${i + 1} ${t.name}</b> — ${Math.round(t.totalScore)} pts (${t.tests} tests)`)
            .join('\n');
        const tgMessage =
            `🏆 <b>WEEKLY TOPPERS LEADERBOARD</b> 🏆\n` +
            `<i>Mahesh IES Academy • Top Performers of the Week</i>\n\n` +
            `${tgRows}\n\n` +
            `🔥 Take Mock Tests &amp; climb the leaderboard!\n` +
            `👉 https://maheshiesacademy.edustacks.co.in/store`;

        if (!dryRun) {
            const { data: settings } = await supabaseAdmin
                .from('institute_settings')
                .select('admin_dashboard_config')
                .eq('institute_id', instituteId)
                .maybeSingle();

            const botToken = settings?.admin_dashboard_config?.telegram_config?.bot_token;
            const ops = [sendWhatsAppMessage({ to: WA_NEWSLETTER, message: waMessage }).catch(() => null)];
            if (botToken) {
                ops.push(
                    fetch(`https://api.telegram.org/bot${botToken.trim()}/sendMessage`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ chat_id: TG_CHANNEL, text: tgMessage, parse_mode: 'HTML' }),
                    }).catch(() => null)
                );
            }
            await Promise.all(ops);
        }

        await logAgentRun({ agentId, status: 'ok', provider: 'system', latencyMs: Date.now() - start, meta: { count: top5.length } });
        return NextResponse.json({ success: true, dryRun, toppers: top5 });
    } catch (err) {
        console.error('[Weekly Toppers Cron] Error:', err);
        await logAgentRun({ agentId, status: 'error', provider: 'system', latencyMs: Date.now() - start, errorMessage: err.message });
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function GET(req) {
    return runWeeklyToppers(req);
}

export async function POST(req) {
    return runWeeklyToppers(req);
}
