import { NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { supabaseAdmin } from '@/lib/supabase';
import { sendWhatsAppMessage, getOpenWAConfig, getWhatsAppSessions } from '@/lib/whatsapp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const YES_RE = /\b(yes|yeah|yep|yup|ok|okay|sure|please|send|share|link|interested)\b|^(y|1)$/i;
const OUTREACH_YES_RE = /\b(yes|yeah|yep|yup|ok|okay|sure|civil|eee|mech|mechanical|electrical|please|send|share|link|interested|preparing|writing)\b|^(y|1)$/i;
const STOP_RE = /\b(stop|unsubscribe|cancel)\b/i;
const OUTREACH_NO_RE = /\b(no|nope|not|already|cleared|wrong|don't|dont)\b|^n$/i;
const HANDOFF_RE = /\b(payment|upi|gpay|phonepe|paytm|refund|receipt|transaction|call me|talk to sir|speak to sir|mahesh sir)\b/i;
const CHARTS_RE = /\b(send\s+som\s*&\s*structural\s*charts|formula\s*charts?|study\s*images?|visual\s*charts?|enotes\s*images?)\b/i;

const FAMILY_TRIP_GROUP_JID = '120363405693640658@g.us';
const FAM_SENDER_NAMES = {
    '91345431568432': 'Bala Narayan',
};
const FAMILY_TRIP_TRIGGER_RE = /^!(trip|tour|plan)\b|@(trip|plan)\b|\?|\b(itinerary|trip|tour|plan|planning|choices?|options?|select|suggest|recommend|members?|everyone|family|confirm|finalize|book|hotel|stay|resort|temple|beach|route|distance|train|flight|bus|car|cab|driver|budget|luxury|mid-range|restaurant|food|veg|non-veg|places|visit|ooty|kodaikanal|munnar|pondicherry|madurai|rameswaram|kanyakumari|goa|kerala|coorg|mysore|tirupati|chennai|trichy|srirangam|trivandrum|kovalam|padmanabhaswamy|karnataka|bangalore|bengaluru|hampi|chikmagalur|udupi|mangalore|murudeshwar|gokarna|belur|halebidu|pack|packing|weather|timing|darshan|ticket|weekend|vacation|holiday|holidays|sankranti|pongal|diwali|dates?|adults?|kids?|elders?|seniors?|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|aug|sep|oct|nov|dec)\b/i;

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
6. Match the family's language (English or respectful Tamil/Tanglish).`;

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
        .replace(/\\log/g, 'log')
        .replace(/\b(da|machan)\b/gi, 'bro');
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

let cachedCatalogText = '';
let cachedCatalogAt = 0;

async function getCompactStoreCatalog() {
    const now = Date.now();
    if (cachedCatalogText && now - cachedCatalogAt < 10 * 60 * 1000) {
        return cachedCatalogText;
    }
    try {
        const { data } = await supabaseAdmin
            .from('products')
            .select('id, title, price')
            .eq('is_active', true)
            .order('id', { ascending: true })
            .limit(45);
        if (Array.isArray(data) && data.length > 0) {
            cachedCatalogText = data
                .map((p) => `- ID ${p.id}: ${p.title} (₹${p.price}) -> https://maheshiesacademy.edustacks.co.in/store/product/${p.id}`)
                .join('\n');
            cachedCatalogAt = now;
        }
    } catch (err) {
        console.warn('[OpenWA Mentor] Failed to load catalog:', err?.message);
    }
    return cachedCatalogText;
}

function countRecentMcqs(history = []) {
    const modelMsgs = history.filter((h) => h.role === 'model').slice(-4);
    return modelMsgs.filter((m) => /\bA\)/.test(m.text) && /\bB\)/.test(m.text)).length;
}

const WHATSAPP_MENTOR_PROMPT = `You are Mahesh from Mahesh IES Academy chatting 1-on-1 with a Civil/Engineering aspirant on WhatsApp (helping with TNPSC AE / CTS Code 398, 399, 400 — Notification 14/2026 Non-Interview II apply 08.12.2026–06.01.2027, TNPSC JDO Code 443/509 & Draughtsman Code 388 Diploma Civil, GATE, ESE, SSC-JE, RRB-JE, and APPSC/TSPSC AEE).

STRICT HUMAN TEXTING RULES (READ CAREFULLY):
1. NEVER say "AI", "bot", "assistant", "automated", or "mentor". Text like a real human senior/friend on WhatsApp.
2. KEEP IT ULTRA-SHORT (1–3 short lines, ~20–50 words):
   - No bullet lists, no bold headers, and no motivational speeches ("Keep your momentum high 🚀") in normal chat.
   - Only give a longer step-by-step or list if the user explicitly asks ("explain in detail", "list all topics", "give syllabus").
3. KEEP THE CONVERSATION ALIVE WITH OPTIONS (NO MONOTONOUS LOOP):
   - Never end with conversation-stoppers like "reach out when stuck" or "let me know when you finish".
   - When asking a technical practice question, give 4 short options (A, B, C, D) on compact lines so the aspirant can just reply A/B/C/D.
   - NEVER turn the chat into an endless MCQ loop (max 2–3 MCQs in a row). After 2–3 MCQs, switch to a natural mentor check-in or recommend our matching Test Series / eNotes / PYQ E-Booklet from the store catalog below!
   - Verify engineering facts & exam traps carefully (e.g., for a triangle, τ_max is at h/2 from apex — NOT at the neutral axis!).
4. LANGUAGE & RESPECT:
   - Match the user's exact language & script: if they write in English, reply in English; if they write in Tanglish (Latin letters), reply in Tanglish (Latin letters, never switch to Tamil script); only use Tamil script if they write in Tamil script.
   - In Tamil/Tanglish, use respectful "neenga", "sollunga", "kelunga", "panreenga" (avoid overusing "bro" if the user hasn't used it). NEVER use "da", "di", or singular "kela/sollu/pora".
   - If asked "Who are you?" / "Nega yaru?": introduce yourself simply as Mahesh from Mahesh IES Academy doing TNPSC AE / Civil combined study & doubt prep, and ask which exam they're preparing for.
5. SPECIFIC SITUATIONS:
   - Free vs Paid: The 7 SOM & Structural Analysis chart links shared here are free; inside the portal/app there are free sample notes/tests plus full paid eNotes & PYQ courses (use ONLY exact prices & links from the catalog below; never invent prices).
   - PDF / Question Paper requests ("Pdf anuppunga", "question paper podunga", "split pani anupu"): NEVER say "file size is too big" and NEVER claim they can "download PDFs from the portal/app". Our topic-wise PYQs, eBooklets, and eNotes are strictly view-only inside the App & Web Portal (no downloadable PDFs). Explain that politely in 1 short line, recommend the matching store product link, AND give 1 quick topic-wise PYQ right here if appropriate.
   - Focus/combined study request: NEVER promise "I'll add you to the group". Welcome them, share https://whatsapp.com/channel/0029Va9zzCt6mYPJDKgU0x1M for daily updates, and ask which subject they want to start today.
   - Web link not opening on mobile: tell them to open https://maheshiesacademy.edustacks.co.in/student/courses in Chrome/Safari (not WhatsApp's in-app browser) or use the Android app (https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile).
   - Charts/notes for OTHER subjects (RCC, Prestress, Surveying, Environmental, Geotech, Fluid Mechanics, etc.): NEVER promise to send separate chart images (only SOM & Structural Analysis have direct chart links). Instead, offer to share the key formulas/IS-code limits right here in chat OR share the matching store product link.
6. NEVER use LaTeX ($...$, $$...$$, \\frac, \\sum, \\sigma). Use plain Unicode math (ΔL = PL/(AE), ΣDF = 1, σ, τ, ε, μ, π, √, ², ³, ≤, ≥).`;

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

async function generateAiTextReply(systemPrompt, userText, history = [], maxTokens = 450) {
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
                    systemInstruction: systemPrompt,
                });
                const chat = model.startChat({ history: geminiHistory });
                const result = await Promise.race([
                    chat.sendMessage(userText),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Gemini timeout')), 14000)),
                ]);
                const reply = result?.response?.text()?.trim();
                if (reply) return reply;
            } catch (err) {
                console.warn(`[OpenWA AI] ${modelName} failed:`, err?.message);
            }
        }
    }

    const deepseekKey = process.env.DEEPSEEK_API_KEY;
    if (deepseekKey) {
        try {
            const dsMessages = [
                { role: 'system', content: systemPrompt },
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
                    max_tokens: maxTokens,
                }),
                signal: AbortSignal.timeout(14000),
            });
            if (res.ok) {
                const data = await res.json();
                const reply = data?.choices?.[0]?.message?.content?.trim();
                if (reply) return reply;
            }
        } catch (err) {
            console.warn('[OpenWA AI] DeepSeek failed:', err?.message);
        }
    }

    return null;
}

async function generateWhatsAppMentorReply(userText, history = []) {
    const catalog = await getCompactStoreCatalog();
    const recentMcqs = countRecentMcqs(history);
    const pivotRule = recentMcqs >= 2
        ? `\n\nIMPORTANT FOR THIS TURN ONLY: You already asked ${recentMcqs} MCQs in a row — DO NOT ask another MCQ in this message! Instead: (1) give crisp feedback on their answer, (2) naturally recommend 1–2 matching Mahesh IES Academy Test Series / ENotes / PYQ E-Booklet from the catalog below (with exact title, ₹price, and link) so they can practice full topic-wise PYQs & timed mock tests instead of 1-by-1 here, and (3) ask if they want to check it out or revise another topic.`
        : '';
    const catalogSection = catalog
        ? `\n\nMAHESH IES ACADEMY STORE CATALOG (use exact ID, price & link when recommending):\n${catalog}`
        : '';
    const systemPrompt = `${WHATSAPP_MENTOR_PROMPT}${catalogSection}${pivotRule}`;
    return generateAiTextReply(systemPrompt, userText, history, 450);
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

        const isFamilyTripGroup = rawChatId === FAMILY_TRIP_GROUP_JID;
        const isGroup = Boolean(msg?.isGroupMsg || rawChatId.includes('@g.us'));

        if (!rawChatId || msg?.fromMe || msg?.key?.fromMe || rawChatId === 'status@broadcast' || (isGroup && !isFamilyTripGroup)) {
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
            const isTripTrigger = text.length >= 8 && FAMILY_TRIP_TRIGGER_RE.test(text);
            if (!isTripTrigger) {
                return NextResponse.json({ ok: true, ignored: 'family_casual_chat' });
            }
            const rawSender = msg?.senderName || msg?.pushName || msg?.notifyName || msg?._data?.notifyName || payload?.sender?.pushname || msg?.author || msg?.participant || '';
            const cleanSender = String(rawSender).replace(/@.*/, '').trim();
            const senderName = FAM_SENDER_NAMES[cleanSender] || cleanSender || 'Family member';
            const familyHistory = await loadChatHistory(rawChatId, null);
            await saveChatTurn({ chatId: rawChatId, phone: rawChatId, role: 'user', message: `${senderName}: ${text}`, waMessageId: msgId });

            const rawTripReply = await generateAiTextReply(FAMILY_TRIP_PROMPT, `${senderName}: ${text}`, familyHistory, 700);
            if (!rawTripReply) {
                return NextResponse.json({ ok: false, error: 'Family trip planner unavailable' }, { status: 503 });
            }
            const tripReply = rawTripReply.replace(/\*\*([^*]+)\*\*/g, '*$1*');
            const sendRes = await sendWhatsAppMessage({ to: rawChatId, message: tripReply });
            if (!sendRes.success) {
                return NextResponse.json({ ok: false, error: sendRes.error }, { status: 502 });
            }
            await saveChatTurn({ chatId: rawChatId, phone: rawChatId, role: 'model', message: tripReply, waMessageId: sendRes.messageId });
            return NextResponse.json({ ok: true, action: 'family_trip_reply', to: rawChatId });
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

        const history = await loadChatHistory(rawChatId, lookupKey);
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
                `1. *Linear & Volumetric Changes (SOM 3.1):*`,
                `https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/enotes-diagrams/17cda128c1138cb6.png`,
                `2. *Overhanging Beams — Symmetrical UDL:*`,
                `https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/enotes-diagrams/2c700aaf5e0917a2.png`,
                `3. *Overhanging Beams — End Point Loads:*`,
                `https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/enotes-diagrams/2a0ea473fe3b3457.png`,
                `4. *Single Overhanging Beam (UDL vs Point Load):*`,
                `https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/enotes-diagrams/fbe8e317a94119de.png`,
                `5. *Standard Slopes & Deflections Table:*`,
                `https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/enotes/sa/fig3_1_standard_slopes_deflections.png`,
                `6. *Conjugate Beam Equivalent End Conditions:*`,
                `https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/enotes-diagrams/feb52ba2e4999a98.png`,
                `7. *Standard ILDs for Determinate Beams:*`,
                `https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/enotes-diagrams/2af285e8a007def8.png`,
                ``,
                `Saved them! Which exam are you targeting — AE, JDO, or SSC-JE?`
            ].join('\n');

            const sendRes = await sendWhatsAppMessage({ to: rawChatId, message: chartsMsg });
            if (!sendRes.success) {
                return NextResponse.json({ ok: false, error: sendRes.error }, { status: 502 });
            }

            await saveChatTurn({ chatId: rawChatId, phone: lookupKey, role: 'user', message: text, waMessageId: msgId });
            await saveChatTurn({ chatId: rawChatId, phone: lookupKey, role: 'model', message: chartsMsg, waMessageId: sendRes.messageId });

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
        // Save user turn BEFORE calling Gemini so concurrent webhook retries see it in DB
        await saveChatTurn({ chatId: rawChatId, phone: lookupKey, role: 'user', message: text, waMessageId: msgId });

        const rawAiReply = await generateWhatsAppMentorReply(text, history);
        if (!rawAiReply) {
            return NextResponse.json({ ok: false, error: 'AI mentor unavailable' }, { status: 503 });
        }
        const aiReply = sanitizeWhatsAppMath(rawAiReply);

        const sendRes = await sendWhatsAppMessage({ to: rawChatId, message: aiReply });
        if (!sendRes.success) {
            return NextResponse.json({ ok: false, error: sendRes.error }, { status: 502 });
        }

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
