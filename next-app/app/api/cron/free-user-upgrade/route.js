import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { verifyCronSecret, isAgentEnabled, logAgentRun, MAX_WA_PER_RUN, WA_THROTTLE_MS, sleep } from '@/lib/server/cronAgentHelper';

export const dynamic = 'force-dynamic';

function normalizePhone(raw) {
    const d = String(raw || '').replace(/\D/g, '');
    return d.length === 10 ? `91${d}` : d;
}

async function runFreeUserUpgrade(req) {
    const start = Date.now();
    const agentId = 'free-user-upgrade';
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

        const [attRes, paidRes, setRes] = await Promise.all([
            supabaseAdmin
                .from('exam_attempts')
                .select('member_id, members(display_name, first_name, phone_number)')
                .eq('institute_id', instituteId)
                .eq('status', 'completed')
                .gte('submitted_at', sevenDaysAgo)
                .limit(1000),
            supabaseAdmin
                .from('orders')
                .select('member_id')
                .eq('institute_id', instituteId)
                .eq('status', 'paid')
                .limit(2000),
            supabaseAdmin
                .from('institute_settings')
                .select('admin_dashboard_config')
                .eq('institute_id', instituteId)
                .maybeSingle(),
        ]);

        if (attRes.error) throw attRes.error;

        const paidSet = new Set((paidRes.data || []).map((o) => o.member_id).filter(Boolean));
        const dash = setRes.data?.admin_dashboard_config || {};
        const sentSet = new Set(Array.isArray(dash.free_upgrade_nudges) ? dash.free_upgrade_nudges : []);

        const counts = new Map();
        for (const a of attRes.data || []) {
            if (!a.member_id || paidSet.has(a.member_id)) continue;
            const cur = counts.get(a.member_id) || { count: 0, member: a.members };
            cur.count += 1;
            counts.set(a.member_id, cur);
        }

        let sentCount = 0;
        for (const [memberId, info] of counts.entries()) {
            if (sentCount >= MAX_WA_PER_RUN) break;
            if (info.count < 3) continue;
            const key = String(memberId);
            if (sentSet.has(key)) continue;

            const digits = normalizePhone(info.member?.phone_number);
            if (digits.length < 10 || digits.length > 15) continue;

            const name = info.member?.display_name?.trim() || info.member?.first_name?.trim() || 'Aspirant';
            const msg =
                `Hi ${name}! 🔥\n\n` +
                `Amazing consistency — you completed *${info.count} practice tests* this week on Mahesh IES Academy!\n\n` +
                `🚀 Unlock *4,400+ Solved PYQs, E-Notes & Full-Length Mock Tests* to boost your rank:\n` +
                `👉 https://maheshiesacademy.edustacks.co.in/store\n` +
                `📱 App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile`;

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
            dash.free_upgrade_nudges = Array.from(sentSet).slice(-3000);
            await supabaseAdmin
                .from('institute_settings')
                .update({ admin_dashboard_config: dash })
                .eq('institute_id', instituteId);
        }

        await logAgentRun({ agentId, status: 'ok', provider: 'openwa', latencyMs: Date.now() - start, meta: { sentCount } });
        return NextResponse.json({ success: true, dryRun, sentCount });
    } catch (err) {
        console.error('[Free User Upgrade] Error:', err);
        await logAgentRun({ agentId, status: 'error', provider: 'openwa', latencyMs: Date.now() - start, errorMessage: err.message });
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function GET(req) { return runFreeUserUpgrade(req); }
export async function POST(req) { return runFreeUserUpgrade(req); }
