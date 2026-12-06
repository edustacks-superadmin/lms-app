import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { sendWhatsAppMessage } from '@/lib/whatsapp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const VARIANTS = {
    1: "Hi! Quick check — are you preparing for the upcoming TNPSC AE (Civil / EEE / Mech) exam? Asking because we're sharing a free unit-wise PYQ & formula sheet for serious aspirants. (Just reply Yes/No — no worries if not!)",
    2: "Hello! Are you currently preparing for TNPSC AE (Civil, EEE, or Mech)? We're sharing a free PYQ & formula revision sheet if you're appearing this cycle — just reply Yes/No.",
    3: "Hi there! Quick question — are you writing the upcoming TNPSC AE / JDO exam? Happy to send over a free unit-wise PYQ & formula chart if you are (no worries at all if not).",
    4: "Hello! Checking in — are you preparing for TNPSC AE? We compiled a free formula & previous-year questions sheet for Civil/EEE/Mech aspirants. Let me know if you'd like it!"
};

function getISTClock(now = new Date()) {
    const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
    const istDate = new Date(istMs);
    const hour = istDate.getUTCHours();
    const yyyy = istDate.getUTCFullYear();
    const mm = String(istDate.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(istDate.getUTCDate()).padStart(2, '0');
    // Start of IST day in UTC ISO
    const startOfIstDayUtc = new Date(Date.UTC(yyyy, istDate.getUTCMonth(), istDate.getUTCDate()) - 5.5 * 60 * 60 * 1000).toISOString();
    return { hour, istDateStr: `${yyyy}-${mm}-${dd}`, startOfIstDayUtc };
}

async function handleOutreach(req) {
    try {
        const { searchParams } = new URL(req.url);
        const cronSecret = req.headers.get('x-cron-secret') || searchParams.get('secret');
        const expectedSecret = process.env.CRON_SECRET;

        if (expectedSecret && cronSecret !== expectedSecret) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const force = searchParams.get('force') === 'true';
        const dryRun = searchParams.get('dryRun') === 'true';
        const dailyCap = Math.min(Math.max(parseInt(searchParams.get('dailyCap') || '10', 10), 1), 25);

        const { hour, istDateStr, startOfIstDayUtc } = getISTClock();
        if (!force && (hour < 10 || hour >= 20)) {
            return NextResponse.json({
                success: true,
                skipped: 'outside_daytime_window_ist',
                ist_hour: hour,
                ist_date: istDateStr
            });
        }

        const { count: sentToday, error: countErr } = await supabaseAdmin
            .from('openwa_outreach_queue')
            .select('id', { count: 'exact', head: true })
            .gte('sent_at', startOfIstDayUtc)
            .in('status', ['sent_m1', 'sent_m2', 'replied_no']);

        if (countErr) {
            return NextResponse.json({ error: countErr.message }, { status: 500 });
        }

        if ((sentToday || 0) >= dailyCap) {
            return NextResponse.json({
                success: true,
                skipped: 'daily_limit_reached',
                sent_today: sentToday,
                daily_cap: dailyCap,
                ist_date: istDateStr
            });
        }

        const { data: nextRows, error: fetchErr } = await supabaseAdmin
            .from('openwa_outreach_queue')
            .select('id, phone, source, variant')
            .eq('status', 'pending')
            .order('id', { ascending: true })
            .limit(1);

        if (fetchErr) {
            return NextResponse.json({ error: fetchErr.message }, { status: 500 });
        }

        if (!nextRows || nextRows.length === 0) {
            return NextResponse.json({
                success: true,
                skipped: 'queue_empty',
                sent_today: sentToday || 0
            });
        }

        const row = nextRows[0];
        const message = VARIANTS[row.variant] || VARIANTS[1];

        if (dryRun) {
            return NextResponse.json({
                success: true,
                dry_run: true,
                would_send: { id: row.id, phone: row.phone, source: row.source, variant: row.variant },
                sent_today: sentToday || 0,
                daily_cap: dailyCap
            });
        }

        const sendRes = await sendWhatsAppMessage({ to: row.phone, message });
        const nowIso = new Date().toISOString();

        if (!sendRes.success) {
            await supabaseAdmin
                .from('openwa_outreach_queue')
                .update({ status: 'error', reply_text: sendRes.error || 'send_failed', sent_at: nowIso })
                .eq('id', row.id);
            return NextResponse.json({ success: false, id: row.id, phone: row.phone, error: sendRes.error }, { status: 502 });
        }

        await supabaseAdmin
            .from('openwa_outreach_queue')
            .update({ status: 'sent_m1', sent_at: nowIso })
            .eq('id', row.id);

        return NextResponse.json({
            success: true,
            sent: { id: row.id, phone: row.phone, source: row.source, variant: row.variant },
            sent_today: (sentToday || 0) + 1,
            daily_cap: dailyCap,
            ist_date: istDateStr
        });
    } catch (err) {
        console.error('[Cron OpenWA Outreach] Error:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

export async function GET(req) {
    return handleOutreach(req);
}

export async function POST(req) {
    return handleOutreach(req);
}
