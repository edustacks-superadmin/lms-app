import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { verifyCronSecret, isAgentEnabled, logAgentRun, MAX_WA_PER_RUN, WA_THROTTLE_MS, sleep } from '@/lib/server/cronAgentHelper';

export const dynamic = 'force-dynamic';

function normalizePhone(raw) {
    const d = String(raw || '').replace(/\D/g, '');
    if (d.length === 10) return `91${d}`;
    return d;
}

async function runRenewalReminder(req) {
    const start = Date.now();
    const agentId = 'renewal-reminder';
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

        const now = Date.now();
        const minIso = new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString();
        const maxIso = new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString();

        const [enrRes, setRes] = await Promise.all([
            supabaseAdmin
                .from('enrollments')
                .select('id, member_id, course_id, expires_at, members(display_name, first_name, phone_number), courses(title)')
                .eq('institute_id', instituteId)
                .not('expires_at', 'is', null)
                .gte('expires_at', minIso)
                .lte('expires_at', maxIso)
                .limit(200),
            supabaseAdmin
                .from('institute_settings')
                .select('admin_dashboard_config')
                .eq('institute_id', instituteId)
                .maybeSingle(),
        ]);

        if (enrRes.error) throw enrRes.error;

        const dash = setRes.data?.admin_dashboard_config || {};
        const sentSet = new Set(Array.isArray(dash.renewal_reminders_sent) ? dash.renewal_reminders_sent : []);

        let sentCount = 0;
        for (const enr of enrRes.data || []) {
            if (sentCount >= MAX_WA_PER_RUN) break;
            const digits = normalizePhone(enr.members?.phone_number);
            if (digits.length < 10 || digits.length > 15) continue;

            const expMs = Date.parse(enr.expires_at);
            const isExpired = expMs <= now;
            const stage = isExpired ? 'expired' : 'expiring_7d';
            const dedupKey = `${enr.id}:${stage}`;
            if (sentSet.has(dedupKey)) continue;

            const courseTitle = enr.courses?.title || 'your Mahesh IES Academy course';
            const studentName = enr.members?.display_name?.trim() || enr.members?.first_name?.trim() || 'Aspirant';
            const daysLeft = Math.max(1, Math.ceil((expMs - now) / (24 * 60 * 60 * 1000)));

            const msg = isExpired
                ? `Hi ${studentName}! ⏰\n\nYour access to *${courseTitle}* has just expired.\n\nRenew today to continue practicing Solved PYQs, E-Notes & Mock Tests without losing your streak!\n👉 Renew here: https://maheshiesacademy.edustacks.co.in/store`
                : `Hi ${studentName}! ⏳\n\nYour access to *${courseTitle}* expires in *${daysLeft} day${daysLeft > 1 ? 's' : ''}*.\n\nRenew early to keep uninterrupted access to your Mock Tests & E-Notes!\n👉 Renew here: https://maheshiesacademy.edustacks.co.in/store`;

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
            dash.renewal_reminders_sent = Array.from(sentSet).slice(-3000);
            await supabaseAdmin
                .from('institute_settings')
                .update({ admin_dashboard_config: dash })
                .eq('institute_id', instituteId);
        }

        await logAgentRun({ agentId, status: 'ok', provider: 'openwa', latencyMs: Date.now() - start, meta: { sentCount } });
        return NextResponse.json({ success: true, dryRun, sentCount });
    } catch (err) {
        console.error('[Renewal Reminder Cron] Error:', err);
        await logAgentRun({ agentId, status: 'error', provider: 'openwa', latencyMs: Date.now() - start, errorMessage: err.message });
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function GET(req) {
    return runRenewalReminder(req);
}

export async function POST(req) {
    return runRenewalReminder(req);
}
