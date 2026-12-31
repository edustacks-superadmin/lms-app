import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { verifyCronSecret, isAgentEnabled, logAgentRun, MAX_WA_PER_RUN, WA_THROTTLE_MS, sleep } from '@/lib/server/cronAgentHelper';

export const dynamic = 'force-dynamic';

function normalizePhone(raw) {
    const d = String(raw || '').replace(/\D/g, '');
    return d.length === 10 ? `91${d}` : d;
}

async function runPaidCheckin(req) {
    const start = Date.now();
    const agentId = 'paid-student-checkin';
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

        const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
        const monthKey = new Date().toISOString().slice(0, 7);

        const [enrRes, setRes] = await Promise.all([
            supabaseAdmin
                .from('enrollments')
                .select('id, member_id, courses(title), members(display_name, first_name, phone_number)')
                .eq('institute_id', instituteId)
                .eq('status', 'active')
                .lt('last_accessed_at', tenDaysAgo)
                .limit(150),
            supabaseAdmin
                .from('institute_settings')
                .select('admin_dashboard_config')
                .eq('institute_id', instituteId)
                .maybeSingle(),
        ]);

        if (enrRes.error) throw enrRes.error;

        const dash = setRes.data?.admin_dashboard_config || {};
        const sentSet = new Set(Array.isArray(dash.paid_checkin_sent) ? dash.paid_checkin_sent : []);
        let sentCount = 0;

        for (const enr of enrRes.data || []) {
            if (sentCount >= MAX_WA_PER_RUN) break;
            const dedupKey = `${enr.member_id}:${monthKey}`;
            if (sentSet.has(dedupKey)) continue;

            const digits = normalizePhone(enr.members?.phone_number);
            if (digits.length < 10 || digits.length > 15) continue;

            const name = enr.members?.display_name?.trim() || enr.members?.first_name?.trim() || 'Aspirant';
            const courseTitle = enr.courses?.title || 'your enrolled course';
            const msg =
                `Hi ${name}! 👋\n\n` +
                `We missed you in *${courseTitle}* over the last 10 days!\n\n` +
                `⚡ Just 5 minutes of Daily Practice keeps your concepts fresh:\n` +
                `👉 https://maheshiesacademy.edustacks.co.in/student/daily-practice\n` +
                `📱 Or open the Mahesh IES Academy App today!`;

            if (!dryRun) {
                if (sentCount > 0) await sleep(WA_THROTTLE_MS);
                const res = await sendWhatsAppMessage({ to: `${digits}@c.us`, message: msg }).catch(() => null);
                if (res?.success) {
                    sentSet.add(dedupKey);
                    sentCount++;
                }
            } else {
                sentCount++;
            }
        }

        if (!dryRun && sentCount > 0) {
            dash.paid_checkin_sent = Array.from(sentSet).slice(-3000);
            await supabaseAdmin
                .from('institute_settings')
                .update({ admin_dashboard_config: dash })
                .eq('institute_id', instituteId);
        }

        await logAgentRun({ agentId, status: 'ok', provider: 'openwa', latencyMs: Date.now() - start, meta: { sentCount } });
        return NextResponse.json({ success: true, dryRun, sentCount });
    } catch (err) {
        console.error('[Paid Checkin] Error:', err);
        await logAgentRun({ agentId, status: 'error', provider: 'openwa', latencyMs: Date.now() - start, errorMessage: err.message });
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function GET(req) { return runPaidCheckin(req); }
export async function POST(req) { return runPaidCheckin(req); }
