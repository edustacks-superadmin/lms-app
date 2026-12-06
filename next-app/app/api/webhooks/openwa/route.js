import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { sendWhatsAppMessage } from '@/lib/whatsapp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const YES_RE = /\b(yes|yeah|yep|yup|ok|okay|sure|civil|eee|mech|mechanical|electrical|please|send|share|link|interested|preparing|writing)\b|^(y|1)$/i;
const NO_RE = /\b(no|nope|not|stop|already|cleared|wrong|cancel|unsubscribe|don't|dont)\b|^n$/i;

function extractDigits(raw) {
    if (!raw || typeof raw !== 'string') return '';
    const digits = raw.replace(/@.*/, '').replace(/\D/g, '');
    if (digits.length === 10) return `91${digits}`;
    return digits;
}

export async function POST(req) {
    try {
        const payload = await req.json().catch(() => ({}));
        const msg = payload?.payload || payload?.data || payload?.message || payload;

        if (msg?.fromMe || msg?.isGroupMsg || (msg?.from || '').includes('@g.us')) {
            return NextResponse.json({ ok: true, ignored: true });
        }

        const phone = extractDigits(msg?.from || msg?.chatId || msg?.sender?.id || '');
        const text = String(msg?.body || msg?.text || msg?.content || '').trim();
        if (!phone || !text) {
            return NextResponse.json({ ok: true, ignored: true });
        }

        const { data: rows } = await supabaseAdmin
            .from('openwa_outreach_queue')
            .select('id, phone, status')
            .eq('phone', phone)
            .eq('status', 'sent_m1')
            .limit(1);

        if (!rows || rows.length === 0) {
            return NextResponse.json({ ok: true, ignored: 'not_in_sent_m1' });
        }

        const row = rows[0];
        const nowIso = new Date().toISOString();

        if (NO_RE.test(text)) {
            await supabaseAdmin
                .from('openwa_outreach_queue')
                .update({ status: 'replied_no', replied_at: nowIso, reply_text: text.slice(0, 300) })
                .eq('id', row.id);

            await sendWhatsAppMessage({
                to: phone,
                message: 'Got it, all the best for your preparation!'
            });
            return NextResponse.json({ ok: true, action: 'replied_no', phone });
        }

        if (YES_RE.test(text)) {
            const portalUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://maheshiesacademy.edustacks.co.in';
            const m2 = [
                `Great! Here are our free *TNPSC AE* study resources & channels from *Mahesh IES Academy*:`,
                ``,
                `🌐 *Web Portal:* ${portalUrl}/student/courses`,
                `📱 *Android App:* https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile`,
                `💬 *WhatsApp Channel:* https://whatsapp.com/channel/0029Va9zzCt6mYPJDKgU0x1M`,
                `📢 *Telegram Channel:* https://t.me/maheshiesacademy`,
                ``,
                `Join the channels for daily PYQ practice, formula charts & exam updates!`
            ].join('\n');

            await sendWhatsAppMessage({ to: phone, message: m2 });
            await supabaseAdmin
                .from('openwa_outreach_queue')
                .update({ status: 'sent_m2', replied_at: nowIso, reply_text: text.slice(0, 300) })
                .eq('id', row.id);

            return NextResponse.json({ ok: true, action: 'sent_m2', phone });
        }

        return NextResponse.json({ ok: true, ignored: 'unmatched_reply' });
    } catch (err) {
        console.error('[OpenWA Webhook] Error:', err);
        return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
    }
}
