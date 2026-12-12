import { NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { supabaseAdmin } from '@/lib/supabase';
import { sendWhatsAppMessage, getOpenWAConfig, getWhatsAppSessions } from '@/lib/whatsapp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const YES_RE = /\b(yes|yeah|yep|yup|ok|okay|sure|please|send|share|link|interested)\b|^(y|1)$/i;
const OUTREACH_YES_RE = /\b(yes|yeah|yep|yup|ok|okay|sure|civil|eee|mech|mechanical|electrical|please|send|share|link|interested|preparing|writing)\b|^(y|1)$/i;
const NO_RE = /\b(no|nope|not|stop|already|cleared|wrong|cancel|unsubscribe|don't|dont)\b|^n$/i;
const HANDOFF_RE = /\b(payment|upi|gpay|phonepe|paytm|refund|receipt|transaction|call me|talk to sir|speak to sir|mahesh sir)\b/i;

function sanitizeWhatsAppMath(text) {
    if (!text) return '';
    return String(text)
        .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
        .replace(/\$([^$\n]+?)\$/g, '$1')
        .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
        .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
        .replace(/\\sum/g, 'Σ')
        .replace(/\\times/g, '×')
        .replace(/\\cdot/g, '·')
        .replace(/\\pm/g, '±')
        .replace(/\\le/g, '≤')
        .replace(/\\ge/g, '≥')
        .replace(/\\neq/g, '≠')
        .replace(/\\approx/g, '≈')
        .replace(/\\infty/g, '∞')
        .replace(/\\pi/g, 'π')
        .replace(/\\sigma/g, 'σ')
        .replace(/\\tau/g, 'τ')
        .replace(/\\epsilon/g, 'ε')
        .replace(/\\mu/g, 'μ')
        .replace(/\\Delta/g, 'Δ')
        .replace(/\\theta/g, 'θ')
        .replace(/\\alpha/g, 'α')
        .replace(/\\beta/g, 'β')
        .replace(/\\gamma/g, 'γ')
        .replace(/\\ln/g, 'ln')
        .replace(/\\log/g, 'log');
}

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

const WHATSAPP_MENTOR_PROMPT = `You are a friendly, experienced human Civil/Engineering mentor from Mahesh IES Academy chatting with an aspirant on WhatsApp (helping with TNPSC AE / CTS Code 398, 399, 400 — Notification 14/2026 Non-Interview II apply 08.12.2026–06.01.2027, GATE, ESE, SSC-JE, RRB-JE, and APPSC/TSPSC AEE).

STRICT HUMAN MENTOR RULES:
1. NEVER say "AI", "bot", "assistant", "automated", or "24/7 AI Exam Mentor". Write naturally like a real mentor texting on WhatsApp.
2. LANGUAGE & RESPECT (VERY IMPORTANT):
   - If the user writes in Tamil or Tanglish (e.g., "Nega yaru", "eppadi padikalam"), reply in natural, respectful Tanglish using "neenga", "sollunga", "kelunga", "panreenga" (or friendly "bro"). NEVER use "da", "di", or disrespectful singular forms ("kela", "sollu", "pora").
   - If someone asks "Who are you?" / "Nega yaru?": introduce yourself naturally as Mahesh from Mahesh IES Academy helping Civil/Engineering aspirants with TNPSC AE / GATE / SSC-JE combined study and doubts, and ask which exam they're targeting.
3. Match the aspirant's message length and context (always read the chat history):
   - If they just say "Hi" / "Hello" / a short greeting: reply warmly in 1–2 short sentences. Do NOT dump bullet lists or links on a greeting.
   - If they name an exam (e.g., "Ae civil", "GATE", "SSC JE"): acknowledge it warmly and ask what specific subject, topic, or study-plan help they want to start with.
   - If they ask to join a **focus study group / combined study**: NEVER promise "I will add you to the group" (you cannot add people to WhatsApp groups). Instead, welcome them, share our WhatsApp Channel (https://whatsapp.com/channel/0029Va9zzCt6mYPJDKgU0x1M) for daily updates, and offer to set up a daily study target / PYQ routine right here in this chat.
   - If they say the web link isn't opening on mobile: tell them to open https://maheshiesacademy.edustacks.co.in/student/courses in Chrome/Safari (not WhatsApp's in-app browser) OR use the Android app (https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile).
   - If they ask a technical doubt: jump straight into a clear, conversational explanation with the direct formula/answer, 1–2 practical exam tips or IS code limits, and keep it under 650 characters.
   - ONLY share course/portal links if they specifically ask for courses, notes, test series, or study material:
     Web: https://maheshiesacademy.edustacks.co.in/student/courses
     App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile
3. Use WhatsApp formatting sparingly (*bold* for key terms, • for short bullets only when listing steps/points).
4. NEVER use LaTeX ($...$, $$...$$, \\frac, \\sum, \\sigma) — WhatsApp cannot render it. Use plain Unicode math instead (e.g., ΔL = PL/(AE), ΣDF = 1, σ, τ, ε, μ, π, √, ², ³, ≤, ≥, ≈).
5. Never invent prices, dates, or fake links.`;

async function loadChatHistory(chatId, phone) {
    try {
        const filters = [`chat_id.eq.${chatId}`];
        if (phone && phone !== chatId) filters.push(`phone.eq.${phone}`);
        const { data, error } = await supabaseAdmin
            .from('openwa_chat_messages')
            .select('role, message')
            .or(filters.join(','))
            .order('created_at', { ascending: false })
            .limit(10);
        if (error || !Array.isArray(data) || data.length === 0) return [];

        const chronological = [...data].reverse();
        // Gemini requires history to start with 'user' and alternate user/model
        const normalized = [];
        for (const row of chronological) {
            const role = row.role === 'model' ? 'model' : 'user';
            if (normalized.length === 0 && role !== 'user') continue;
            if (normalized.length > 0 && normalized[normalized.length - 1].role === role) {
                normalized[normalized.length - 1].text += `\n${row.message}`;
            } else {
                normalized.push({ role, text: row.message });
            }
        }
        // If history ends with 'user' (e.g., a failed prior turn), drop trailing user so next sendMessage is valid
        if (normalized.length > 0 && normalized[normalized.length - 1].role === 'user') {
            normalized.pop();
        }
        return normalized;
    } catch {
        return [];
    }
}

async function saveChatTurn({ chatId, phone, role, message, waMessageId = null }) {
    try {
        await supabaseAdmin.from('openwa_chat_messages').insert({
            chat_id: chatId,
            phone: phone || null,
            role,
            message: String(message || '').slice(0, 4000),
            wa_message_id: waMessageId || null,
        });
    } catch (err) {
        console.warn('[OpenWA Mentor] Failed to save chat turn:', err?.message);
    }
}

async function generateWhatsAppMentorReply(userText, history = []) {
    const geminiKey = process.env.GEMINI_API_KEY;
    if (geminiKey) {
        const geminiHistory = history.map((h) => ({
            role: h.role,
            parts: [{ text: h.text }],
        }));
        for (const modelName of ['gemini-2.5-flash', 'gemini-3.5-flash-lite']) {
            try {
                const genAI = new GoogleGenerativeAI(geminiKey);
                const model = genAI.getGenerativeModel({
                    model: modelName,
                    systemInstruction: WHATSAPP_MENTOR_PROMPT,
                });
                const chat = model.startChat({ history: geminiHistory });
                const result = await Promise.race([
                    chat.sendMessage(userText),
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
            const dsMessages = [
                { role: 'system', content: WHATSAPP_MENTOR_PROMPT },
                ...history.map((h) => ({
                    role: h.role === 'model' ? 'assistant' : 'user',
                    content: h.text,
                })),
                { role: 'user', content: userText },
            ];
            const res = await fetch('https://api.deepseek.com/chat/completions', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${deepseekKey}`,
                },
                body: JSON.stringify({
                    model: 'deepseek-chat',
                    messages: dsMessages,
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

        const history = await loadChatHistory(rawChatId, lookupKey);
        const isOutreachYes = existing?.status === 'sent_m1' && OUTREACH_YES_RE.test(text);
        const isFreshShortYes = history.length === 0 && YES_RE.test(text) && text.length <= 25 && !text.includes('?');
        const isShortYes = isOutreachYes || isFreshShortYes;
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

            await saveChatTurn({ chatId: rawChatId, phone: lookupKey, role: 'user', message: text, waMessageId: msgId });
            await saveChatTurn({ chatId: rawChatId, phone: lookupKey, role: 'model', message: m2, waMessageId: sendRes.messageId });

            return NextResponse.json({ ok: true, action: 'sent_m2', to: rawChatId });
        }

        // Human handoff for payment/UPI/call requests
        if (HANDOFF_RE.test(text)) {
            const handoffMsg = `Sure, give me a moment — checking this with Mahesh Sir and will get back to you shortly.`;
            const sendRes = await sendWhatsAppMessage({ to: rawChatId, message: handoffMsg });
            if (sendRes.success) {
                await saveChatTurn({ chatId: rawChatId, phone: lookupKey, role: 'user', message: text, waMessageId: msgId });
                await saveChatTurn({ chatId: rawChatId, phone: lookupKey, role: 'model', message: handoffMsg, waMessageId: sendRes.messageId });
            }
            return NextResponse.json({ ok: sendRes.success, action: 'human_handoff', to: rawChatId });
        }

        // 24/7 AI Mentor & Course Counselor reply with Supabase chat memory
        const rawAiReply = await generateWhatsAppMentorReply(text, history);
        if (!rawAiReply) {
            return NextResponse.json({ ok: false, error: 'AI mentor unavailable' }, { status: 503 });
        }
        const aiReply = sanitizeWhatsAppMath(rawAiReply);

        const sendRes = await sendWhatsAppMessage({ to: rawChatId, message: aiReply });
        if (!sendRes.success) {
            return NextResponse.json({ ok: false, error: sendRes.error }, { status: 502 });
        }

        await saveChatTurn({ chatId: rawChatId, phone: lookupKey, role: 'user', message: text, waMessageId: msgId });
        await saveChatTurn({ chatId: rawChatId, phone: lookupKey, role: 'model', message: aiReply, waMessageId: sendRes.messageId });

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
