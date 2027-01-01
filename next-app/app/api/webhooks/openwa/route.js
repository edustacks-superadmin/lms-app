import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { sendWhatsAppMessage, getOpenWAConfig, resolveActiveWhatsAppSessionId } from '@/lib/whatsapp';
import { uploadToR2 } from '@/lib/r2';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage as sendTelegramAdminMessage } from '@/lib/telegram-admin/client';
import {
    SOM_VISUAL_CHARTS,
    sanitizePlainMath,
    loadMentorChatHistory,
    saveMentorChatTurn,
    generateAiTextReply,
    generateStudyMentorReply,
    generateStudyMentorMediaReply,
    checkBotRateLimit,
} from '@/lib/aiStudyMentor';
import { isReminderIntent, handleReminderIntent } from '@/lib/studentReminders';
import { recordExternalGroupActivity, recordNewGroupJoiner } from '@/lib/server/primeLeadRadar';
import { detectAndLogUnmetCourseDemand } from '@/lib/server/demandHunter';
import { transcribeAudioWithTinyAsr } from '@/lib/serverTinyAsr';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const YES_RE = /\b(yes|yeah|yep|yup|ok|okay|sure|please|send|share|link|interested)\b|^(y|1)$/i;
const OUTREACH_YES_RE = /\b(yes|yeah|yep|yup|ok|okay|sure|civil|eee|mech|mechanical|electrical|please|send|share|link|interested|preparing|writing)\b|^(y|1)$/i;
const STOP_RE = /\b(stop|unsubscribe|cancel)\b/i;
const OUTREACH_NO_RE = /\b(no|nope|not|already|cleared|wrong|don't|dont)\b|^n$/i;
const HANDOFF_RE = /\b(payment|upi|gpay|phonepe|paytm|refund|receipt|transaction|call me|talk to sir|speak to sir|mahesh sir|your number|contact number|phone number|helpline)\b/i;
const COMPLAINT_ALERT_RE = /\b(no content|not working|not opening|cheating|same qns|wrong answer|error|failed)\b/i;
const CHARTS_RE = /\b(send\s+som\s*&\s*structural\s*charts|formula\s*charts?|study\s*images?|visual\s*charts?|enotes\s*images?)\b/i;

const FAMILY_TRIP_GROUP_JID = '120363405693640658@g.us';
const FAM_SENDER_NAMES = {
    '91345431568432': 'Bala Narayan',
};
const FAMILY_CASUAL_IGNORE_RE = /^(ok|okay|k|kk|yes|yeah|yep|no|nope|hmm+|tq|tx|thx|thanks|thank\s*you|gm|gn|good\s*(morning|afternoon|evening|night)|haha+|lol|nice|super|great|cool|done|noted|👍+|🙏+|❤️+|😊+|😂+)[.!\s]*$/i;

const FAMILY_TRIP_PROMPT = `You are a warm, practical, organized Family Trip & Tour Planner helping Mahesh's family group ("Fam") plan trips, weekend getaways, temple visits, and vacations on WhatsApp.

KNOWN FAMILY ROSTER ("Fam" — 13 total if everyone joins: 8 adults + 5 kids):
- Parents (2 elders): Maladri (Father) & Seetha (Mother)
- Mahesh's family (3): Mahesh (Son), Poreddy Tejaswini (Wife), Vinmayi (Daughter)
- Raja Lakshmi's family (4): Raja Lakshmi (Sister), Bala Narayan (Husband; WhatsApp name "Bala"), Rohit (Son), Pavith (Son)
- Lakshmi Priya's family (4): Lakshmi Priya / Lakshmi Priya Palakolanu (Sister), Papi Reddy (Husband), Varun (Son), Hari Prasad (Son)
(Always factor in senior comfort for Maladri & Seetha and kid-friendly pacing for Vinmayi, Rohit, Pavith, Varun & Hari Prasad; confirm which family units are joining for each specific trip!)

RULES:
1. NEVER mention Mahesh IES Academy, Civil Engineering, or exams. You are strictly a family travel & tour planner.
2. DO NOT REPEAT THE FULL ITINERARY ON EVERY REPLY:
   - Once the day-by-day itinerary has been shared in the chat history, keep follow-up replies short & focused (3–6 lines max): acknowledge who replied, update only the new details (dates, headcount, trains, stays, or budget), and ask 1–2 crisp next questions. Only reprint the full itinerary if someone asks for it.
3. MULTI-FAMILY GROUP AWARENESS:
   - Multiple family members may reply separately with their own headcounts (e.g., one person says "2 adults + 2 kids", another may add elders/more adults later). Track each person's count and ask who else is joining before locking total rooms/tickets.
4. BE HONEST & ACCURATE ABOUT TRAINS / TIMINGS:
   - NEVER guess or invent specific train names, numbers, or exact departure times if you are not 100% sure of the route (e.g., note IRCTC ARP is 60 days, and advise checking IRCTC/Where is my Train for exact Trichy–Trivandrum trains & timings).
5. Remember context from the chat history (dates, city, kids/elders, veg/non-veg, budget, transport) and give practical ₹ estimates, kid/senior-friendly tips, and temple dress-code/darshan notes.
6. Match the family's language (English, Telugu, or respectful Tamil/Tanglish).
7. CASUAL NON-TRIP BANTER: This is a live family WhatsApp group. If a message is everyday household/casual talk NOT related to trip planning, travel, hotels, transport, or dates (e.g., "Aa buttale thisukunnava", random personal errands), reply with ONLY the exact token [IGNORE] so you stay silent instead of interrupting or repeating the trip checklist!`;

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
    if (now - lastTs < 3 * 1000) return true;
    senderCooldowns.set(senderKey, now);
    return false;
}

function extractDigits(raw) {
    if (!raw || typeof raw !== 'string') return '';
    const digits = raw.replace(/@.*/, '').replace(/\D/g, '');
    if (digits.length === 10) return `91${digits}`;
    return digits;
}

async function notifyAdminWhatsAppAlert({ contactLabel, chatId, triggerReason, latestText, history = [] }) {
    try {
        const adminChatIds = await getAdminNotificationChatIds(10);
        if (!adminChatIds.length) return;
        const escHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const recent = history.slice(-3).map((h) => `• <b>${h.role === 'user' ? 'Student' : 'Bot'}:</b> ${escHtml(String(h.text || '').slice(0, 140))}`).join('\n');
        const msg = [
            `🚨 <b>WhatsApp Bot Alert: ${escHtml(triggerReason)}</b>`,
            `👤 <b>Student:</b> ${escHtml(contactLabel)} (<code>${escHtml(chatId)}</code>)`,
            `💬 <b>Latest:</b> ${escHtml(String(latestText || '').slice(0, 300))}`,
            recent ? `\n<b>Recent Context:</b>\n${recent}` : '',
            `\n🔗 Review: https://maheshiesacademy.edustacks.co.in/settings/ai-chats`,
        ].filter(Boolean).join('\n');
        await Promise.allSettled(adminChatIds.map((id) => sendTelegramAdminMessage(id, msg, { parse_mode: 'HTML' })));
    } catch (e) {
        console.warn('[OpenWA] Admin Telegram alert failed:', e?.message);
    }
}

async function extractMediaFromPayload(msg, rawBody, isBase64Payload, msgId) {
    const rawType = String(msg?.type || '').toLowerCase();
    const metaMedia = msg?.metadata?.media || msg?.media || {};
    const isMediaType = Boolean(
        msg?.hasMedia ||
        metaMedia?.data ||
        ['image', 'ptt', 'audio', 'voice', 'video', 'document', 'sticker'].includes(rawType) ||
        isBase64Payload
    );
    if (!isMediaType) return null;

    let base64Data = isBase64Payload
        ? rawBody.replace(/^data:[^;]+;base64,/, '')
        : String(metaMedia?.data || msg?.mediaData || '').replace(/^data:[^;]+;base64,/, '');
    let mimeType = String(metaMedia?.mimetype || msg?.mimetype || '').split(';')[0].trim();

    if (!mimeType) {
        if (rawType === 'ptt' || rawType === 'audio' || rawType === 'voice') mimeType = 'audio/ogg';
        else if (rawBody.startsWith('iVBORw0KGgo')) mimeType = 'image/png';
        else if (rawBody.startsWith('/9j/')) mimeType = 'image/jpeg';
        else if (rawType === 'image') mimeType = 'image/jpeg';
    }

    if (!base64Data && msgId && ['image', 'ptt', 'audio', 'voice'].includes(rawType)) {
        try {
            const { gatewayUrl, apiKey } = getOpenWAConfig();
            const sid = await resolveActiveWhatsAppSessionId(false);
            const r = await fetch(`${gatewayUrl}/api/sessions/${sid}/messages/${encodeURIComponent(msgId)}/download`, {
                headers: { 'X-Api-Key': apiKey },
                signal: AbortSignal.timeout(6000),
            });
            if (r.ok) {
                const ct = r.headers.get('content-type') || '';
                if (ct.includes('application/json')) {
                    const j = await r.json();
                    base64Data = String(j?.data || j?.base64 || '').replace(/^data:[^;]+;base64,/, '');
                    mimeType = String(j?.mimetype || mimeType || '').split(';')[0].trim();
                } else {
                    const buf = Buffer.from(await r.arrayBuffer());
                    if (buf.length > 0 && buf.length < 8 * 1024 * 1024) {
                        base64Data = buf.toString('base64');
                        if (!mimeType) mimeType = ct.split(';')[0].trim();
                    }
                }
            }
        } catch {}
    }

    if (base64Data && mimeType && (mimeType.startsWith('image/') || mimeType.startsWith('audio/'))) {
        return { base64Data, mimeType, caption: isBase64Payload ? String(msg?.caption || '').trim() : String(msg?.caption || rawBody || '').trim() };
    }
    return { unsupported: true };
}

const lidContactCache = new Map();

async function resolveLidContact(chatId) {
    const cached = lidContactCache.get(chatId);
    if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
        return cached;
    }
    try {
        const { gatewayUrl, apiKey } = getOpenWAConfig();
        const sid = await resolveActiveWhatsAppSessionId(false);
        const r = await fetch(`${gatewayUrl}/api/sessions/${sid}/contacts/${encodeURIComponent(chatId)}`, {
            headers: { 'X-Api-Key': apiKey },
            signal: AbortSignal.timeout(4000)
        });
        if (!r.ok) return { phone: '', name: '' };
        const d = await r.json();
        const rawNum = String(d?.number || d?.id || '').replace(/@.*/, '').replace(/\D/g, '');
        const phone = rawNum.length === 10 ? `91${rawNum}` : rawNum;
        const name = String(d?.pushName || d?.name || '').trim();
        const res = { phone, name, ts: Date.now() };
        if (phone || name) lidContactCache.set(chatId, res);
        return res;
    } catch {
        return { phone: '', name: '' };
    }
}

export async function POST(req) {
    try {
        const payload = await req.json().catch(() => ({}));
        const msg = payload?.payload || payload?.data || payload?.message || payload;

        const rawEvent = String(payload?.event || '').toLowerCase();
        const joinParticipants = payload?.payload?.participants || payload?.data?.participants || msg?.recipients || [];
        const isGroupJoinEvent =
            (rawEvent.includes('group') && (rawEvent.includes('join') || payload?.payload?.action === 'add' || payload?.data?.action === 'add')) ||
            (String(msg?.type || '').toLowerCase() === 'gp2' && ['add', 'invite', 'join'].includes(String(msg?.subtype || '').toLowerCase()));

        if (isGroupJoinEvent) {
            const gId = String(payload?.payload?.id || payload?.data?.id || msg?.chatId || msg?.from || '').trim();
            const gName = String(payload?.payload?.subject || msg?.chat?.name || msg?.groupName || gId).trim();
            const list = Array.isArray(joinParticipants) && joinParticipants.length > 0
                ? joinParticipants
                : [msg?.author || msg?.participant || msg?.key?.participant].filter(Boolean);
            for (const p of list) {
                const rawP = String(typeof p === 'object' ? (p?.id || p?.jid || '') : p).trim();
                if (!rawP) continue;
                let pDigits = rawP.replace(/@.*/, '').replace(/\D/g, '');
                let pName = String(msg?.senderName || msg?.notifyName || '').trim();
                if (rawP.endsWith('@lid')) {
                    const resolved = await resolveLidContact(rawP);
                    if (resolved.phone) pDigits = resolved.phone;
                    if (resolved.name && !pName) pName = resolved.name;
                } else if (pDigits.length === 10) {
                    pDigits = `91${pDigits}`;
                }
                recordNewGroupJoiner({
                    platform: 'whatsapp',
                    groupId: gId,
                    groupName: gName,
                    senderId: rawP,
                    senderName: pName || 'Aspirant',
                    phone: pDigits.length >= 10 && pDigits.length <= 15 ? pDigits : '',
                }).catch(() => null);
            }
            return NextResponse.json({ ok: true, ignored: true, observed_join: true });
        }

        const rawChatId = String(
            msg?.from || msg?.chatId || msg?.key?.remoteJid || msg?.sender?.id || ''
        ).trim();

        const isFamilyTripGroup = rawChatId === FAMILY_TRIP_GROUP_JID;
        const isGroup = Boolean(msg?.isGroupMsg || rawChatId.includes('@g.us'));

        if (isGroup && !isFamilyTripGroup && !msg?.fromMe && !msg?.key?.fromMe && rawChatId) {
            const grpText = String(
                msg?.body || msg?.text || msg?.content || msg?.caption || msg?.message?.conversation || msg?.message?.extendedTextMessage?.text || ''
            ).trim();
            if (grpText.length >= 12) {
                const rawParticipant = String(msg?.author || msg?.participant || msg?.key?.participant || msg?.sender?.id || '').trim();
                let pDigits = rawParticipant.replace(/@.*/, '').replace(/\D/g, '');
                let pName = String(msg?.senderName || msg?.notifyName || msg?._data?.notifyName || '').trim();
                if (rawParticipant.endsWith('@lid')) {
                    const resolved = await resolveLidContact(rawParticipant);
                    if (resolved.phone) pDigits = resolved.phone;
                    if (resolved.name && !pName) pName = resolved.name;
                } else if (pDigits.length === 10) {
                    pDigits = `91${pDigits}`;
                }
                const groupName = String(msg?.chat?.name || msg?.groupName || rawChatId).trim();
                recordExternalGroupActivity({
                    platform: 'whatsapp',
                    groupId: rawChatId,
                    groupName,
                    senderId: rawParticipant,
                    senderName: pName || 'Aspirant',
                    phone: pDigits.length >= 10 && pDigits.length <= 15 ? pDigits : '',
                    messageText: grpText,
                }).catch(() => null);
            }
            return NextResponse.json({ ok: true, ignored: true, observed: true });
        }

        if (
            !rawChatId ||
            msg?.fromMe ||
            msg?.key?.fromMe ||
            rawChatId === '0@c.us' ||
            rawChatId === 'status@broadcast' ||
            rawChatId.endsWith('@newsletter') ||
            rawChatId.endsWith('@broadcast') ||
            (isGroup && !isFamilyTripGroup)
        ) {
            return NextResponse.json({ ok: true, ignored: true });
        }

        const rawBody = String(
            msg?.body || msg?.text || msg?.content || msg?.caption || msg?.message?.conversation || msg?.message?.extendedTextMessage?.text || ''
        ).trim();
        const isBase64Payload = /^(\/9j\/|iVBORw0KGgo|R0lGOD|AAAAIGZ0eXB|T2dnUw)/i.test(rawBody) || (rawBody.length > 300 && !/\s/.test(rawBody));
        const text = isBase64Payload ? String(msg?.caption || '').trim() : rawBody;
        const msgId = String(msg?.id?._serialized || msg?.id || msg?.key?.id || '').trim();

        const rawStudentName = msg?.senderName || msg?.pushName || msg?.notifyName || msg?._data?.notifyName || payload?.sender?.pushname || msg?.chatName || '';
        const studentName = String(rawStudentName).replace(/@.*/, '').trim();

        const mediaInfo = !isGroup ? await extractMediaFromPayload(msg, rawBody, isBase64Payload, msgId) : null;

        if (!text && !mediaInfo) {
            return NextResponse.json({ ok: true, ignored: true });
        }

        if (isDuplicateOrCoolingDown(msgId, rawChatId)) {
            return NextResponse.json({ ok: true, ignored: 'duplicate_or_cooldown' });
        }

        if (msgId) {
            const { data: dupRow } = await supabaseAdmin
                .from('openwa_chat_messages')
                .select('id')
                .eq('wa_message_id', msgId)
                .eq('role', 'user')
                .limit(1);
            if (dupRow && dupRow.length > 0) {
                return NextResponse.json({ ok: true, ignored: 'db_duplicate_msg_id' });
            }
        }

        // Dedicated Family Trip & Tour Planner handler for Fam❤️ group only
        if (isFamilyTripGroup) {
            const isChoiceDigit = /^[123]$/.test(text);
            const isCasualOnly = !isChoiceDigit && (text.length < 4 || FAMILY_CASUAL_IGNORE_RE.test(text));
            if (isCasualOnly) {
                return NextResponse.json({ ok: true, ignored: 'family_casual_chat' });
            }
            const rawSender = msg?.senderName || msg?.pushName || msg?.notifyName || msg?._data?.notifyName || payload?.sender?.pushname || msg?.author || msg?.participant || '';
            const cleanSender = String(rawSender).replace(/@.*/, '').trim();
            const senderName = FAM_SENDER_NAMES[cleanSender] || cleanSender || 'Family member';
            const familyHistory = await loadMentorChatHistory(rawChatId, null);
            await saveMentorChatTurn({ chatId: rawChatId, phone: rawChatId, role: 'user', message: `${senderName}: ${text}`, waMessageId: msgId });

            const rawTripReply = await generateAiTextReply(FAMILY_TRIP_PROMPT, `${senderName}: ${text}`, familyHistory, 700);
            if (!rawTripReply) {
                return NextResponse.json({ ok: false, error: 'Family trip planner unavailable' }, { status: 503 });
            }
            if (rawTripReply.trim() === '[IGNORE]' || rawTripReply.includes('[IGNORE]')) {
                return NextResponse.json({ ok: true, ignored: 'family_non_trip_chat' });
            }
            const tripReply = rawTripReply.replace(/\*\*([^*]+)\*\*/g, '*$1*');
            const sendRes = await sendWhatsAppMessage({ to: rawChatId, message: tripReply });
            if (!sendRes.success) {
                return NextResponse.json({ ok: false, error: sendRes.error }, { status: 502 });
            }
            await saveMentorChatTurn({ chatId: rawChatId, phone: rawChatId, role: 'model', message: tripReply, waMessageId: sendRes.messageId });
            return NextResponse.json({ ok: true, action: 'family_trip_reply', to: rawChatId });
        }

        const [lidContact, history] = await Promise.all([
            rawChatId.endsWith('@lid') ? resolveLidContact(rawChatId) : Promise.resolve({ phone: extractDigits(rawChatId), name: '' }),
            loadMentorChatHistory(rawChatId, null),
        ]);
        const phone = lidContact.phone;
        const resolvedName = studentName || lidContact.name;
        const lookupKey = phone || rawChatId;
        const contactLabel = resolvedName && phone
            ? `${resolvedName} (${phone})`
            : resolvedName
                ? resolvedName
                : lookupKey;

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

        // DB-backed per-user rate limit & gibberish/emoji guard
        const rateCheck = await checkBotRateLimit({ chatId: rawChatId, isMedia: Boolean(mediaInfo), text });
        if (rateCheck.blocked) {
            if (rateCheck.notifyOnce && rateCheck.reply) {
                await sendWhatsAppMessage({ to: rawChatId, message: rateCheck.reply });
                await saveMentorChatTurn({ chatId: rawChatId, phone: contactLabel, role: 'user', message: text || '[Media]', waMessageId: msgId });
            }
            return NextResponse.json({ ok: true, action: rateCheck.reason, to: rawChatId });
        }

        // Handle Question Photos (Vision) & Voice Notes (Audio) via Gemini 2.5 Flash + R2 storage
        if (mediaInfo) {
            if (mediaInfo.unsupported) {
                await sendWhatsAppMessage({
                    to: rawChatId,
                    message: 'I can read text doubts, question photos, and short voice notes — please send a clear photo, voice note, or type your question!',
                });
                return NextResponse.json({ ok: true, action: 'media_unsupported', to: rawChatId });
            }
            const isAudio = mediaInfo.mimeType.startsWith('audio/');
            let mediaUrl = '';
            try {
                const ext = mediaInfo.mimeType.split('/')[1]?.split('+')[0] || (isAudio ? 'ogg' : 'jpg');
                const r2Key = `wa-media/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
                mediaUrl = await uploadToR2(r2Key, Buffer.from(mediaInfo.base64Data, 'base64'), mediaInfo.mimeType);
            } catch (upErr) {
                console.warn('[OpenWA] R2 media upload skipped:', upErr?.message);
            }
            const tinyTranscript = isAudio
                ? await transcribeAudioWithTinyAsr(mediaInfo.base64Data, mediaInfo.mimeType)
                : null;

            let mediaResult = null;
            if (tinyTranscript) {
                const promptText = [tinyTranscript, mediaInfo.caption].filter(Boolean).join('\n');
                const reply = await generateStudyMentorReply(promptText, history, { platform: 'whatsapp', chatId: rawChatId });
                mediaResult = { reply, transcript: tinyTranscript };
            } else {
                mediaResult = await generateStudyMentorMediaReply({ ...mediaInfo, history, platform: 'whatsapp' });
            }

            const mediaReply = mediaResult?.reply
                ? sanitizePlainMath(mediaResult.reply)
                : 'Thanks for sending that! Please type the question text or share your Order ID / doubt here so I can help right away.';
            const userMediaLog = [
                `${isAudio ? '[Voice Note]' : '[Image]'}${mediaUrl ? ` ${mediaUrl}` : ''}`,
                mediaResult?.transcript ? `Transcript${tinyTranscript ? ' (TinyASR)' : ''}: ${mediaResult.transcript}` : '',
                mediaInfo.caption || '',
            ].filter(Boolean).join('\n');

            await saveMentorChatTurn({ chatId: rawChatId, phone: contactLabel, role: 'user', message: userMediaLog, waMessageId: msgId });

            // If voice note asked to set/view/stop a study reminder or daily quiz, route to real DB reminder handler
            const voiceIntentText = [mediaResult?.transcript, mediaInfo.caption].filter(Boolean).join(' ').trim();
            if (isAudio && voiceIntentText && isReminderIntent(voiceIntentText)) {
                const remRes = await handleReminderIntent({
                    text: voiceIntentText,
                    platform: 'whatsapp',
                    chatId: rawChatId,
                    studentLabel: contactLabel,
                    history,
                });
                if (remRes?.handled && remRes.reply) {
                    const sendRem = await sendWhatsAppMessage({ to: rawChatId, message: remRes.reply });
                    if (sendRem.success) {
                        await saveMentorChatTurn({ chatId: rawChatId, phone: contactLabel, role: 'model', message: remRes.reply, waMessageId: sendRem.messageId });
                    }
                    return NextResponse.json({ ok: sendRem.success, action: 'voice_student_reminder', to: rawChatId });
                }
            }

            const sendRes = await sendWhatsAppMessage({ to: rawChatId, message: mediaReply });
            if (sendRes.success) {
                await saveMentorChatTurn({ chatId: rawChatId, phone: contactLabel, role: 'model', message: mediaReply, waMessageId: sendRes.messageId });
            }
            if (/mahesh sir|payment|upi|order id|screenshot/i.test(mediaReply)) {
                await notifyAdminWhatsAppAlert({ contactLabel, chatId: rawChatId, triggerReason: 'Media / Payment / Support Screenshot', latestText: userMediaLog, history });
            }
            return NextResponse.json({ ok: sendRes.success, action: 'media_ai_reply', to: rawChatId });
        }
        const isExplicitStop = STOP_RE.test(text) && text.length <= 40;
        const isOutreachNo = existing?.status === 'sent_m1' && history.length === 0 && OUTREACH_NO_RE.test(text) && text.length <= 40;

        if (isExplicitStop || isOutreachNo) {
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

        // Instant reply with Master eNotes visual charts when triggered via prefilled wa.me link
        if (CHARTS_RE.test(text)) {
            const chartsMsg = [
                `Here are the high-res *SOM & Structural Analysis* visual formula charts:`,
                ``,
                ...SOM_VISUAL_CHARTS.flatMap((c) => [`*${c.title}:*`, c.url]),
                ``,
                `Saved them! Which exam are you targeting — AE, JDO, or SSC-JE?`
            ].join('\n');

            const sendRes = await sendWhatsAppMessage({ to: rawChatId, message: chartsMsg });
            if (!sendRes.success) {
                return NextResponse.json({ ok: false, error: sendRes.error }, { status: 502 });
            }

            await saveMentorChatTurn({ chatId: rawChatId, phone: contactLabel, role: 'user', message: text, waMessageId: msgId });
            await saveMentorChatTurn({ chatId: rawChatId, phone: contactLabel, role: 'model', message: chartsMsg, waMessageId: sendRes.messageId });

            return NextResponse.json({ ok: true, action: 'sent_study_charts', to: rawChatId });
        }

        const isOutreachYes = existing?.status === 'sent_m1' && OUTREACH_YES_RE.test(text);
        const isFreshShortYes = history.length === 0 && YES_RE.test(text) && text.length <= 25 && !text.includes('?');
        const isShortYes = isOutreachYes || isFreshShortYes;
        if (isShortYes && existing?.status !== 'sent_m2') {
            const portalUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://maheshiesacademy.edustacks.co.in';
            const m2 = [
                `Great! Here are our free TNPSC AE study links & daily channel:`,
                `Web: ${portalUrl}/student/courses`,
                `App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile`,
                `WhatsApp Channel: https://whatsapp.com/channel/0029Va9zzCt6mYPJDKgU0x1M`,
                ``,
                `Which exam & subject are you focusing on right now?`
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

            await saveMentorChatTurn({ chatId: rawChatId, phone: contactLabel, role: 'user', message: text, waMessageId: msgId });
            await saveMentorChatTurn({ chatId: rawChatId, phone: contactLabel, role: 'model', message: m2, waMessageId: sendRes.messageId });

            return NextResponse.json({ ok: true, action: 'sent_m2', to: rawChatId });
        }

        // Human handoff for payment/UPI/call requests + Instant Admin Telegram Alert
        if (HANDOFF_RE.test(text)) {
            const handoffMsg = `Sure, give me a moment — checking this with Mahesh Sir and will get back to you shortly. You can also call or WhatsApp Mahesh IES Academy directly at 7658951142.`;
            const sendRes = await sendWhatsAppMessage({ to: rawChatId, message: handoffMsg });
            if (sendRes.success) {
                await saveMentorChatTurn({ chatId: rawChatId, phone: contactLabel, role: 'user', message: text, waMessageId: msgId });
                await saveMentorChatTurn({ chatId: rawChatId, phone: contactLabel, role: 'model', message: handoffMsg, waMessageId: sendRes.messageId });
            }
            await notifyAdminWhatsAppAlert({ contactLabel, chatId: rawChatId, triggerReason: 'Human Handoff / Payment / Call Request', latestText: text, history });
            return NextResponse.json({ ok: sendRes.success, action: 'human_handoff', to: rawChatId });
        }

        // Student Study Reminders & Daily Morning Quiz Streak
        if (isReminderIntent(text)) {
            const remRes = await handleReminderIntent({
                text,
                platform: 'whatsapp',
                chatId: rawChatId,
                botSlug: 'main-student',
                studentLabel: contactLabel,
                history,
            });
            if (remRes.handled) {
                const sendRes = await sendWhatsAppMessage({ to: rawChatId, message: remRes.reply });
                if (sendRes.success) {
                    await Promise.allSettled([
                        saveMentorChatTurn({ chatId: rawChatId, phone: contactLabel, role: 'user', message: text, waMessageId: msgId }),
                        saveMentorChatTurn({ chatId: rawChatId, phone: contactLabel, role: 'model', message: remRes.reply, waMessageId: sendRes.messageId }),
                    ]);
                }
                return NextResponse.json({ ok: sendRes.success, action: 'student_reminder', to: rawChatId });
            }
        }

        // 24/7 AI Mentor & Course Counselor reply (call AI first, send WA reply immediately, then persist logs)
        detectAndLogUnmetCourseDemand({
            message: text,
            channel: 'whatsapp',
            contactId: rawChatId,
            contactName: studentName || contactLabel,
        }).catch(() => {});

        const rawAiReply = await generateStudyMentorReply(text, history, { platform: 'whatsapp', chatId: rawChatId });
        const aiReply = rawAiReply
            ? sanitizePlainMath(rawAiReply)
            : 'Vanakkam! Sorry for the brief delay — please share your exam/topic or question again, or call/WhatsApp 7658951142 for immediate help.';

        const sendRes = await sendWhatsAppMessage({ to: rawChatId, message: aiReply });
        if (!sendRes.success) {
            return NextResponse.json({ ok: false, error: sendRes.error }, { status: 502 });
        }

        await Promise.allSettled([
            saveMentorChatTurn({ chatId: rawChatId, phone: contactLabel, role: 'user', message: text, waMessageId: msgId }),
            saveMentorChatTurn({ chatId: rawChatId, phone: contactLabel, role: 'model', message: aiReply, waMessageId: sendRes.messageId }),
            supabaseAdmin.from('openwa_outreach_queue').upsert({
                phone: lookupKey,
                source: existing ? undefined : 'WhatsApp_DM_Mentor',
                variant: 1,
                status: existing?.status === 'sent_m2' ? 'sent_m2' : 'dm_mentor_replied',
                sent_at: nowIso,
                replied_at: nowIso,
                reply_text: text.slice(0, 300),
            }, { onConflict: 'phone' }),
            ...(COMPLAINT_ALERT_RE.test(text)
                ? [notifyAdminWhatsAppAlert({ contactLabel, chatId: rawChatId, triggerReason: 'Student Issue / Complaint', latestText: text, history })]
                : []),
        ]);

        return NextResponse.json({ ok: true, action: 'ai_mentor_reply', to: rawChatId });
    } catch (err) {
        console.error('[OpenWA Webhook] Error:', err);
        return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
    }
}
