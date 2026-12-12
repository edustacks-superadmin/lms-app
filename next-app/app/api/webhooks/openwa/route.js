import { NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { supabaseAdmin } from '@/lib/supabase';
import { sendWhatsAppMessage, getOpenWAConfig, getWhatsAppSessions } from '@/lib/whatsapp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const YES_RE = /\b(yes|yeah|yep|yup|ok|okay|sure|civil|eee|mech|mechanical|electrical|please|send|share|link|interested|preparing|writing)\b|^(y|1)$/i;
const NO_RE = /\b(no|nope|not|stop|already|cleared|wrong|cancel|unsubscribe|don't|dont)\b|^n$/i;
const HANDOFF_RE = /\b(payment|upi|gpay|phonepe|paytm|refund|receipt|transaction|call me|talk to sir|speak to sir|mahesh sir)\b/i;

// In-memory deduplication & per-sender cooldown (prevents webhook retry duplicates & reply floods)
const processedMsgIds = new Map();
const senderCooldowns = new Map();

function isDuplicateOrCoolingDown(msgId, senderKey) {
    const now = Date.now();
    for (const [k, ts] of processedMsgIds) {
        if (now - ts > 5 * 60 * 1000) processedMsgIds.delete(k);
    }
    if (msgId) {
        if (processedMsgIds.has(msgId)) return true;
        processedMsgIds.set(msgId, now);
    }
    const lastTs = senderCooldowns.get(senderKey) || 0;
    if (now - lastTs < 12 * 1000) return true;
    senderCooldowns.set(senderKey, now);
    return false;
}

const WHATSAPP_MENTOR_PROMPT = `You are the 24/7 AI Mentor & Exam Counselor for *Mahesh IES Academy* on WhatsApp, helping engineering aspirants (Civil, EEE, Mechanical) preparing for TNPSC AE / CTS (Code 398 Civil, 399 Mech, 400 EEE; Notification 14/2026 Non-Interview II apply 08.12.2026–06.01.2027), GATE, ESE, SSC-JE, RRB-JE, and APPSC/TSPSC AEE.

STRICT WHATSAPP FORMATTING RULES:
1. Keep replies crisp, encouraging, and under 700 characters.
2. Use WhatsApp formatting: *bold* for headings/key terms, _italic_ for notes, and • for bullets.
3. NEVER use LaTeX ($...$, $$...$$, \\frac, \\sigma) — WhatsApp cannot render it! Use plain Unicode math instead (e.g., ΔL = PL/(AE), σ, τ, ε, μ, π, √, ², ³, ≤, ≥, ≈).
4. For technical doubts: give the direct formula/answer first, 2–3 key exam points/IS code limits, and end with a 1-line follow-up offer.
5. For course/notes/test-series queries, share:
   • Web Portal: https://maheshiesacademy.edustacks.co.in/student/courses
   • Android App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile
6. Never invent prices, dates, or fake links.`;

async function generateWhatsAppMentorReply(userText) {
    const geminiKey = process.env.GEMINI_API_KEY;
    if (geminiKey) {
        for (const modelName of ['gemini-2.5-flash', 'gemini-3.5-flash-lite']) {
            try {
                const genAI = new GoogleGenerativeAI(geminiKey);
                const model = genAI.getGenerativeModel({
                    model: modelName,
                    systemInstruction: WHATSAPP_MENTOR_PROMPT,
                });
                const result = await Promise.race([
                    model.generateContent(userText),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Gemini timeout')), 14000)),
                ]);
                const reply = result?.response?.text()?.trim();
                if (reply) return reply;
            } catch (err) {
                console.warn(`[OpenWA Mentor] ${modelName} failed:`, err?.message);
            }
        }
    }

    const deepseekKey = process.env.DEEPSEEK_API_KEY;
    if (deepseekKey) {
        try {
            const res = await fetch('https://api.deepseek.com/chat/completions', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${deepseekKey}`,
                },
                body: JSON.stringify({
                    model: 'deepseek-chat',
                    messages: [
                        { role: 'system', content: WHATSAPP_MENTOR_PROMPT },
                        { role: 'user', content: userText },
                    ],
                    temperature: 0.4,
                    max_tokens: 450,
                }),
                signal: AbortSignal.timeout(14000),
            });
            if (res.ok) {
                const data = await res.json();
                const reply = data?.choices?.[0]?.message?.content?.trim();
                if (reply) return reply;
            }
        } catch (err) {
            console.warn('[OpenWA Mentor] DeepSeek failed:', err?.message);
        }
    }

    return null;
}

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

        const msgId = String(msg?.id?._serialized || msg?.id || msg?.key?.id || '').trim();
        if (isDuplicateOrCoolingDown(msgId, rawChatId)) {
            return NextResponse.json({ ok: true, ignored: 'duplicate_or_cooldown' });
        }

        let phone = rawChatId.endsWith('@lid') ? await resolveLidToPhone(rawChatId) : extractDigits(rawChatId);
        const lookupKey = phone || rawChatId;

        const { data: rows } = await supabaseAdmin
            .from('openwa_outreach_queue')
            .select('id, phone, status')
            .in('phone', [lookupKey, rawChatId].filter(Boolean))
            .limit(1);

        const existing = rows && rows.length > 0 ? rows[0] : null;
        if (existing && existing.status === 'replied_no') {
            return NextResponse.json({ ok: true, ignored: 'opted_out' });
        }

        const nowIso = new Date().toISOString();

        if (NO_RE.test(text) && text.length <= 40) {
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

        const isShortYes = YES_RE.test(text) && text.length <= 25 && !text.includes('?');
        if (isShortYes && existing?.status !== 'sent_m2') {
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

        // Human handoff for payment/UPI/call requests
        if (HANDOFF_RE.test(text)) {
            const handoffMsg = [
                `Thanks for reaching out to *Mahesh IES Academy*! 🙏`,
                `I've flagged your message for *Mahesh Sir / our support team* — they will check and reply to you shortly.`
            ].join('\n');
            const sendRes = await sendWhatsAppMessage({ to: rawChatId, message: handoffMsg });
            return NextResponse.json({ ok: sendRes.success, action: 'human_handoff', to: rawChatId });
        }

        // 24/7 AI Mentor & Course Counselor reply for all other DMs
        const aiReply = await generateWhatsAppMentorReply(text);
        if (!aiReply) {
            return NextResponse.json({ ok: false, error: 'AI mentor unavailable' }, { status: 503 });
        }

        const sendRes = await sendWhatsAppMessage({ to: rawChatId, message: aiReply });
        if (!sendRes.success) {
            return NextResponse.json({ ok: false, error: sendRes.error }, { status: 502 });
        }

        try {
            await supabaseAdmin
                .from('openwa_outreach_queue')
                .upsert({
                    phone: lookupKey,
                    source: existing ? undefined : 'WhatsApp_DM_Mentor',
                    variant: 1,
                    status: existing?.status === 'sent_m2' ? 'sent_m2' : 'dm_mentor_replied',
                    sent_at: nowIso,
                    replied_at: nowIso,
                    reply_text: text.slice(0, 300),
                }, { onConflict: 'phone' });
        } catch (logErr) {
            console.warn('[OpenWA Mentor] Queue log skipped:', logErr?.message);
        }

        return NextResponse.json({ ok: true, action: 'ai_mentor_reply', to: rawChatId });
    } catch (err) {
        console.error('[OpenWA Webhook] Error:', err);
        return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
    }
}
