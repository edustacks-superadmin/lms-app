import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { verifyCronSecret, isAgentEnabled, logAgentRun, MAX_WA_PER_RUN, WA_THROTTLE_MS, sleep } from '@/lib/server/cronAgentHelper';

export const dynamic = 'force-dynamic';

function normalizePhone(raw) {
    const d = String(raw || '').replace(/\D/g, '');
    return d.length === 10 ? `91${d}` : d;
}

async function runStreakCelebration(req) {
    const start = Date.now();
    const agentId = 'streak-celebration';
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

        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

        const [attRes, setRes] = await Promise.all([
            supabaseAdmin
                .from('exam_attempts')
                .select('member_id, submitted_at, members(display_name, first_name, phone_number)')
                .eq('institute_id', instituteId)
                .eq('status', 'completed')
                .gte('submitted_at', thirtyDaysAgo)
                .limit(3000),
            supabaseAdmin
                .from('institute_settings')
                .select('admin_dashboard_config')
                .eq('institute_id', instituteId)
                .maybeSingle(),
        ]);

        if (attRes.error) throw attRes.error;

        const dash = setRes.data?.admin_dashboard_config || {};
        const sentSet = new Set(Array.isArray(dash.streak_milestones_sent) ? dash.streak_milestones_sent : []);

        const daysByMember = new Map();
        for (const a of attRes.data || []) {
            if (!a.member_id || !a.submitted_at) continue;
            const day = String(a.submitted_at).slice(0, 10);
            const cur = daysByMember.get(a.member_id) || { days: new Set(), member: a.members };
            cur.days.add(day);
            daysByMember.set(a.member_id, cur);
        }

        let sentCount = 0;
        for (const [memberId, info] of daysByMember.entries()) {
            if (sentCount >= MAX_WA_PER_RUN) break;
            const activeDays = info.days.size;
            const milestone = activeDays >= 30 ? 30 : activeDays >= 15 ? 15 : activeDays >= 7 ? 7 : 0;
            if (!milestone) continue;

            const key = `${memberId}:${milestone}d`;
            if (sentSet.has(key)) continue;

            const digits = normalizePhone(info.member?.phone_number);
            if (digits.length < 10 || digits.length > 15) continue;

            const name = info.member?.display_name?.trim() || info.member?.first_name?.trim() || 'Aspirant';
            const msg =
                `🎉 *CONGRATULATIONS, ${name}!* 🏆\n\n` +
                `You just hit a *${milestone}-Day Active Study Streak* on Mahesh IES Academy! 🔥\n\n` +
                `Toppers win through daily consistency. Keep going strong!\n` +
                `👉 https://maheshiesacademy.edustacks.co.in/student/daily-practice`;

            if (!dryRun) {
                if (sentCount > 0) await sleep(WA_THROTTLE_MS);
                const res = await sendWhatsAppMessage({ to: `${digits}@c.us`, message: msg }).catch(() => null);
                if (res?.success) {
                    sentSet.add(key);
                    sentCount++;
                }
            } else {
                sentCount++;
            }
        }

        if (!dryRun && sentCount > 0) {
            dash.streak_milestones_sent = Array.from(sentSet).slice(-3000);
            await supabaseAdmin
                .from('institute_settings')
                .update({ admin_dashboard_config: dash })
                .eq('institute_id', instituteId);
        }

        await logAgentRun({ agentId, status: 'ok', provider: 'openwa', latencyMs: Date.now() - start, meta: { sentCount } });
        return NextResponse.json({ success: true, dryRun, sentCount });
    } catch (err) {
        console.error('[Streak Celebration] Error:', err);
        await logAgentRun({ agentId, status: 'error', provider: 'openwa', latencyMs: Date.now() - start, errorMessage: err.message });
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function GET(req) { return runStreakCelebration(req); }
export async function POST(req) { return runStreakCelebration(req); }
