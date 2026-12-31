import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { verifyCronSecret, isAgentEnabled, logAgentRun, MAX_WA_PER_RUN, WA_THROTTLE_MS, sleep } from '@/lib/server/cronAgentHelper';

export const dynamic = 'force-dynamic';

const EXAM_OFFERS = {
    'TNPSC AE / JDO': {
        label: 'TNPSC AE & JDO Civil Test Series + E-Notes',
        url: 'https://maheshiesacademy.edustacks.co.in/store?search=TNPSC',
    },
    'GATE Civil': {
        label: 'GATE Civil 2027 PYQs & Mock Tests',
        url: 'https://maheshiesacademy.edustacks.co.in/store?search=GATE',
    },
    'SSC-JE / RRB JE': {
        label: 'SSC-JE & RRB JE Technical + Non-Tech Test Series',
        url: 'https://maheshiesacademy.edustacks.co.in/store?search=SSC',
    },
    'TNPSC Group 4 / GS': {
        label: 'TNPSC Group 4 & General Studies Test Series',
        url: 'https://maheshiesacademy.edustacks.co.in/store/product/84',
    },
    'EEE / Mechanical': {
        label: 'EEE & Mechanical Technical Test Series + E-Notes',
        url: 'https://maheshiesacademy.edustacks.co.in/store',
    },
};

async function runFollowup(req) {
    const start = Date.now();
    const agentId = 'lead-followup';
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
        const leads = Array.isArray(dash.free_material_leads) ? dash.free_material_leads : [];

        const cutoffMs = Date.now() - 20 * 60 * 60 * 1000; // >= 20 hours after download
        let sentCount = 0;
        const sentPhones = new Set();

        for (let i = 0; i < leads.length; i++) {
            if (sentCount >= MAX_WA_PER_RUN) break;
            const lead = leads[i];
            if (lead.followup_sent) continue;
            const verifiedMs = lead.verified_at ? Date.parse(lead.verified_at) : 0;
            if (!verifiedMs || verifiedMs > cutoffMs) continue;
            if (!lead.phone || sentPhones.has(lead.phone)) {
                lead.followup_sent = true;
                continue;
            }

            const offer = EXAM_OFFERS[lead.target_exam] || {
                label: 'Solved PYQs, E-Notes & Mock Test Series',
                url: 'https://maheshiesacademy.edustacks.co.in/store',
            };

            const msg =
                `Hi ${lead.name || 'Aspirant'}! 👋\n\n` +
                `Hope you found *${lead.material_title || 'our Free Study Material'}* useful for your *${lead.target_exam || 'Exam'}* preparation!\n\n` +
                `🚀 Ready to boost your score with *4,400+ Solved PYQs & Full-Length Mock Tests*?\n` +
                `📚 *${offer.label}*\n` +
                `👉 Check here: ${offer.url}\n` +
                `📱 App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile\n\n` +
                `Reply here anytime if you need guidance! — *Mahesh IES Academy*`;

            if (!dryRun) {
                if (sentCount > 0) await sleep(WA_THROTTLE_MS);
                const res = await sendWhatsAppMessage({ to: `${lead.phone}@c.us`, message: msg }).catch(() => null);
                if (res?.success) {
                    lead.followup_sent = true;
                    lead.followup_sent_at = new Date().toISOString();
                    sentPhones.add(lead.phone);
                    sentCount++;
                }
            } else {
                sentPhones.add(lead.phone);
                sentCount++;
            }
        }

        if (!dryRun && sentCount > 0) {
            dash.free_material_leads = leads;
            await supabaseAdmin
                .from('institute_settings')
                .update({ admin_dashboard_config: dash })
                .eq('institute_id', instituteId);
        }

        await logAgentRun({ agentId, status: 'ok', provider: 'openwa', latencyMs: Date.now() - start, meta: { sentCount } });
        return NextResponse.json({ success: true, dryRun, sentCount });
    } catch (err) {
        console.error('[Lead Followup Cron] Error:', err);
        await logAgentRun({ agentId, status: 'error', provider: 'openwa', latencyMs: Date.now() - start, errorMessage: err.message });
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function GET(req) {
    return runFollowup(req);
}

export async function POST(req) {
    return runFollowup(req);
}
