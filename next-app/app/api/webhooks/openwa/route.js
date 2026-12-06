import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { sendWhatsAppMessage, getOpenWAConfig, getWhatsAppSessions } from '@/lib/whatsapp';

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

async function resolveLidToPhone(chatId) {
    try {
        const { gatewayUrl, apiKey, sessionId } = getOpenWAConfig();
        const sRes = await getWhatsAppSessions();
        const sid = (sRes.success && (sRes.sessions.find(s => s.status === 'ready')?.id || sRes.sessions[0]?.id)) || sessionId;
        const r = await fetch(`${gatewayUrl}/api/sessions/${sid}/chats/${encodeURIComponent(chatId)}`, {
            headers: { 'X-Api-Key': apiKey },
            signal: AbortSignal.timeout(5000)
        });
        if (!r.ok) return '';
        const d = await r.json();
        const candidate = d?.name || d?.phone || d?.id || '';
        const digits = String(candidate).replace(/\D/g, '');
        if (digits.length === 10) return `91${digits}`;
        if (digits.length === 12 && digits.startsWith('91')) return digits;
        return '';
    } catch {
        return '';
    }
}

export async function POST(req) {
    try {
        const payload = await req.json().catch(() => ({}));
        const msg = payload?.payload || payload?.data || payload?.message || payload;

        const rawChatId = String(
            msg?.from || msg?.chatId || msg?.key?.remoteJid || msg?.sender?.id || ''
        ).trim();

        if (!rawChatId || msg?.fromMe || msg?.key?.fromMe || msg?.isGroupMsg || rawChatId.includes('@g.us') || rawChatId === 'status@broadcast') {
            return NextResponse.json({ ok: true, ignored: true });
        }

        const text = String(
            msg?.body || msg?.text || msg?.content || msg?.message?.conversation || msg?.message?.extendedTextMessage?.text || ''
        ).trim();
        if (!text) {
            return NextResponse.json({ ok: true, ignored: true });
        }

        let phone = rawChatId.endsWith('@lid') ? await resolveLidToPhone(rawChatId) : extractDigits(rawChatId);
        const lookupKey = phone || rawChatId;

        const { data: rows } = await supabaseAdmin
            .from('openwa_outreach_queue')
            .select('id, phone, status')
            .in('phone', [lookupKey, rawChatId].filter(Boolean))
            .limit(1);

        const existing = rows && rows.length > 0 ? rows[0] : null;
        if (existing && (existing.status === 'sent_m2' || existing.status === 'replied_no')) {
            return NextResponse.json({ ok: true, ignored: 'already_handled' });
        }

        const nowIso = new Date().toISOString();

        if (NO_RE.test(text)) {
            if (existing) {
                await supabaseAdmin
                    .from('openwa_outreach_queue')
                    .update({ status: 'replied_no', replied_at: nowIso, reply_text: text.slice(0, 300) })
                    .eq('id', existing.id);
            }
            if (existing?.status === 'sent_m1') {
                await sendWhatsAppMessage({
                    to: rawChatId,
                    message: 'Got it, all the best for your preparation!'
                });
            }
            return NextResponse.json({ ok: true, action: 'replied_no', to: rawChatId });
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

            const sendRes = await sendWhatsAppMessage({ to: rawChatId, message: m2 });
            if (!sendRes.success) {
                return NextResponse.json({ ok: false, error: sendRes.error }, { status: 502 });
            }

            if (existing) {
                await supabaseAdmin
                    .from('openwa_outreach_queue')
                    .update({ status: 'sent_m2', replied_at: nowIso, reply_text: text.slice(0, 300) })
                    .eq('id', existing.id);
            } else {
                await supabaseAdmin
                    .from('openwa_outreach_queue')
                    .upsert({
                        phone: lookupKey,
                        source: 'WhatsApp_Group_Inbound',
                        variant: 1,
                        status: 'sent_m2',
                        sent_at: nowIso,
                        replied_at: nowIso,
                        reply_text: text.slice(0, 300)
                    }, { onConflict: 'phone' });
            }

            return NextResponse.json({ ok: true, action: 'sent_m2', to: rawChatId });
        }

        return NextResponse.json({ ok: true, ignored: 'unmatched_reply' });
    } catch (err) {
        console.error('[OpenWA Webhook] Error:', err);
        return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
    }
}
