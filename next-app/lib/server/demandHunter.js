import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { MAX_WA_PER_RUN, WA_THROTTLE_MS, sleep } from '@/lib/server/cronAgentHelper';

const DEMAND_INTENT_RE =
    /\b(test\s*series|mock\s*test|e-?notes|notes|pyq|booklet|course|batch|classes|coaching|syllabus|material|pdf|chart|available|irukka|venum|launch|start\s*pannunga|need\s*for|looking\s*for)\b/i;

const EXAM_PATTERNS = [
    { key: 'rrb je mechanical', label: 'RRB JE Mechanical', rx: /\brrb\s*je\b.*\bmech/i },
    { key: 'rrb je electrical', label: 'RRB JE Electrical', rx: /\brrb\s*je\b.*\b(eee|elec)/i },
    { key: 'rrb je civil', label: 'RRB JE Civil', rx: /\brrb\s*je\b.*\bcivil/i },
    { key: 'rrb sse', label: 'RRB Senior Section Engineer (SSE)', rx: /\b(rrb\s*sse|senior\s*section\s*engineer)\b/i },
    { key: 'rrb alp technician', label: 'RRB ALP & Technician', rx: /\b(rrb\s*alp|loco\s*pilot|rrb\s*technician)\b/i },
    { key: 'rrb ntpc', label: 'RRB NTPC', rx: /\brrb\s*ntpc\b/i },
    { key: 'ssc je mechanical', label: 'SSC-JE Mechanical', rx: /\bssc[\s-]*je\b.*\bmech/i },
    { key: 'ssc je electrical', label: 'SSC-JE Electrical', rx: /\bssc[\s-]*je\b.*\b(eee|elec)/i },
    { key: 'trb civil', label: 'TN TRB Civil / Polytechnic', rx: /\b(trb|polytechnic)\b.*\bcivil/i },
    { key: 'trb eee', label: 'TN TRB Electrical / Polytechnic', rx: /\b(trb|polytechnic)\b.*\b(eee|elec)/i },
    { key: 'trb mechanical', label: 'TN TRB Mechanical', rx: /\b(trb|polytechnic)\b.*\bmech/i },
    { key: 'tneb ae', label: 'TNEB / TANGEDCO AE', rx: /\b(tneb|tangedco)\b/i },
    { key: 'tnpsc group 2 mains', label: 'TNPSC Group 2 Mains', rx: /\bgroup\s*(2|ii)\s*mains?\b/i },
    { key: 'tnpsc group 1', label: 'TNPSC Group 1', rx: /\bgroup\s*(1|i)\b/i },
    { key: 'tnpsc ae mechanical', label: 'TNPSC AE Mechanical', rx: /\btnpsc\b.*\bmech/i },
    { key: 'tnpsc ae eee', label: 'TNPSC AE Electrical (EEE)', rx: /\btnpsc\b.*\b(eee|electrical)\b/i },
    { key: 'gate mechanical', label: 'GATE Mechanical', rx: /\bgate\b.*\bmech/i },
    { key: 'gate eee', label: 'GATE Electrical (EE)', rx: /\bgate\b.*\b(ee|eee|electrical)\b/i },
    { key: 'gate ece', label: 'GATE ECE', rx: /\bgate\b.*\b(ece|electronics)\b/i },
    { key: 'isro civil', label: 'ISRO Scientist/Engineer Civil', rx: /\bisro\b.*\bcivil/i },
    { key: 'isro mechanical', label: 'ISRO Scientist/Engineer Mechanical', rx: /\bisro\b.*\bmech/i },
    { key: 'kpsc ae', label: 'KPSC AE / JE', rx: /\bkpsc\b/i },
    { key: 'kerala psc', label: 'Kerala PSC Overseer / AE', rx: /\bkerala\s*psc\b/i },
];

const STOP_WORDS = new Set([
    'test', 'series', 'online', 'mock', 'comprehensive', 'enotes', 'notes', 'pyq', 'pyqs',
    'chapterwise', 'ebooklet', 'booklet', 'quick', 'revision', 'chart', 'code', 'exam',
    'for', 'and', 'with', 'the', 'civil', 'engineering', 'engg', '2026', '2027',
]);

export function extractTopicCandidate(message = '') {
    const text = String(message || '').trim();
    if (!text || text.length < 4 || !DEMAND_INTENT_RE.test(text)) return null;

    for (const rule of EXAM_PATTERNS) {
        if (rule.rx.test(text)) {
            return { topicKey: rule.key, topicLabel: rule.label };
        }
    }
    return null;
}

export function extractKeywordsFromTitle(title = '', extra = []) {
    const tokens = String(title || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
    return Array.from(new Set([...extra.map((e) => String(e).toLowerCase().trim()).filter(Boolean), ...tokens])).slice(0, 10);
}

function textMatchesKeywords(text = '', keywords = []) {
    const lower = String(text || '').toLowerCase();
    if (!lower || !keywords.length) return false;
    let hits = 0;
    for (const kw of keywords) {
        if (kw && lower.includes(kw.toLowerCase())) hits++;
    }
    return keywords.length >= 2 ? hits >= 2 || (keywords[0].length >= 4 && lower.includes(keywords[0])) : hits >= 1;
}

/**
 * Phase 1: Detects unmet course/product demand in incoming WA / TG / YT / Web chats
 * and logs it into `course_demand_requests` if no matching store product exists yet.
 */
export async function detectAndLogUnmetCourseDemand({
    message,
    channel,
    contactId,
    contactName = '',
    botSlug = '',
    instituteId = 10,
}) {
    try {
        const candidate = extractTopicCandidate(message);
        if (!candidate || !contactId) return null;

        // Check if an active store product already covers this exact topic
        const { data: products } = await supabaseAdmin
            .from('products')
            .select('id, title')
            .eq('institute_id', instituteId)
            .eq('is_active', true);

        const keyTokens = candidate.topicKey.split(' ').filter((w) => w.length >= 2);
        const alreadyCovered = (products || []).some((p) => {
            const title = String(p.title || '').toLowerCase();
            return keyTokens.every((t) => title.includes(t));
        });

        if (alreadyCovered) return null;

        // Deduplicate by contact + topic_key while waiting
        const { data: existing } = await supabaseAdmin
            .from('course_demand_requests')
            .select('id')
            .eq('institute_id', instituteId)
            .eq('contact_id', String(contactId))
            .eq('topic_key', candidate.topicKey)
            .eq('status', 'waiting')
            .limit(1);

        if (existing && existing.length > 0) {
            return { logged: false, duplicate: true, ...candidate };
        }

        await supabaseAdmin.from('course_demand_requests').insert({
            institute_id: instituteId,
            topic_key: candidate.topicKey,
            topic_label: candidate.topicLabel,
            channel: String(channel || 'unknown').toLowerCase(),
            contact_id: String(contactId),
            contact_name: String(contactName || '').slice(0, 120) || null,
            bot_slug: botSlug || null,
            raw_message: String(message || '').slice(0, 500),
            status: 'waiting',
        });

        return { logged: true, ...candidate };
    } catch (err) {
        console.warn('[DemandRadar] Error:', err?.message || err);
        return null;
    }
}

async function sendTelegramBotMessage(botToken, chatId, text) {
    if (!botToken || !chatId) return false;
    try {
        const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                chat_id: chatId,
                text,
                disable_web_page_preview: false,
            }),
            signal: AbortSignal.timeout(10000),
        });
        const j = await res.json().catch(() => ({}));
        return Boolean(j?.ok);
    } catch {
        return false;
    }
}

/**
 * Phase 2: Once a course/product is created, hunts matching leads across:
 *   1) Unmet Demand Waitlist (`course_demand_requests`)
 *   2) WhatsApp (`free_material_leads` + `openwa_chat_messages`)
 *   3) Telegram (`ai_chat_logs` + `telegram_bots`)
 *   4) YouTube (`course_demand_requests` where channel='youtube', queued for reply)
 */
export async function runLaunchHunterForProduct({
    productId,
    instituteId = 10,
    customKeywords = [],
    couponCode = '',
    dryRun = false,
}) {
    const { data: product, error: pErr } = await supabaseAdmin
        .from('products')
        .select('id, title, price, strikethrough_price')
        .eq('id', productId)
        .maybeSingle();

    if (pErr || !product) {
        throw new Error('Product not found');
    }

    const keywords = extractKeywordsFromTitle(product.title, customKeywords);
    const productUrl = `https://maheshiesacademy.edustacks.co.in/store/product/${product.id}`;
    const couponLine = couponCode ? `\n🎁 Use Early-Bird Code: *${couponCode.trim().toUpperCase()}*` : '';
    const priceLine = product.price > 0 ? ` (₹${product.price})` : '';

    const launchTextWa =
        `🚀 *Just Launched for You!*\n\n` +
        `You previously asked about *${product.title}*${priceLine}.\n` +
        `It is now LIVE on Mahesh IES Academy!${couponLine}\n\n` +
        `👉 Start now: ${productUrl}`;

    const launchTextTg =
        `🚀 Just Launched for You!\n\n` +
        `${product.title}${priceLine} is now LIVE on Mahesh IES Academy!` +
        (couponCode ? `\n🎁 Early-Bird Code: ${couponCode.trim().toUpperCase()}` : '') +
        `\n\n👉 Enroll / Preview: ${productUrl}`;

    // 1. Fetch existing buyers so we skip anyone who already bought this product
    const { data: orders } = await supabaseAdmin
        .from('orders')
        .select('member_id, phone, members(phone, email)')
        .eq('product_id', product.id)
        .in('status', ['paid', 'completed', 'success']);

    const buyerPhones = new Set();
    for (const o of orders || []) {
        const p1 = String(o.phone || o.members?.phone || '').replace(/\D/g, '').slice(-10);
        if (p1.length === 10) buyerPhones.add(p1);
    }

    const waTargets = new Map(); // normalized 10-digit phone -> { contactId, name, source, demandId? }
    const tgTargets = new Map(); // `${botSlug}:${chatId}` -> { chatId, botSlug, name, demandId? }
    const ytQueuedIds = [];
    const waitlistIds = [];

    // 2. Waitlist (`course_demand_requests`)
    const { data: waitlistRows } = await supabaseAdmin
        .from('course_demand_requests')
        .select('*')
        .eq('institute_id', instituteId)
        .eq('status', 'waiting')
        .order('created_at', { ascending: false })
        .limit(500);

    for (const row of waitlistRows || []) {
        const hay = `${row.topic_key} ${row.topic_label} ${row.raw_message || ''}`;
        if (!textMatchesKeywords(hay, keywords)) continue;
        waitlistIds.push(row.id);

        if (row.channel === 'whatsapp') {
            const digits = String(row.contact_id || '').replace(/\D/g, '').slice(-10);
            if (digits.length === 10 && !buyerPhones.has(digits)) {
                waTargets.set(digits, { contactId: row.contact_id, name: row.contact_name || 'Aspirant', source: 'waitlist', demandId: row.id });
            }
        } else if (row.channel === 'telegram') {
            const key = `${row.bot_slug || 'default'}:${row.contact_id}`;
            tgTargets.set(key, { chatId: row.contact_id, botSlug: row.bot_slug, name: row.contact_name || 'Aspirant', source: 'waitlist', demandId: row.id });
        } else if (row.channel === 'youtube') {
            ytQueuedIds.push(row.id);
        }
    }

    // 3. WhatsApp Leads (`free_material_leads` + `openwa_chat_messages`)
    const { data: instRow } = await supabaseAdmin
        .from('institute_settings')
        .select('admin_dashboard_config')
        .eq('institute_id', instituteId)
        .maybeSingle();

    const freeLeads = Array.isArray(instRow?.admin_dashboard_config?.free_material_leads)
        ? instRow.admin_dashboard_config.free_material_leads
        : [];

    for (const lead of freeLeads) {
        if (!textMatchesKeywords(`${lead.target_exam || ''} ${lead.material_title || ''}`, keywords)) continue;
        const digits = String(lead.phone || '').replace(/\D/g, '').slice(-10);
        if (digits.length === 10 && !buyerPhones.has(digits) && !waTargets.has(digits)) {
            waTargets.set(digits, { contactId: digits, name: lead.name || 'Aspirant', source: 'free_material_lead' });
        }
    }

    const { data: waChats } = await supabaseAdmin
        .from('openwa_chat_messages')
        .select('chat_id, phone, message, bot_slug')
        .eq('role', 'user')
        .is('bot_slug', null)
        .order('created_at', { ascending: false })
        .limit(800);

    for (const chat of waChats || []) {
        if (!textMatchesKeywords(chat.message, keywords)) continue;
        const digits = String(chat.phone || chat.chat_id || '').replace(/\D/g, '').slice(-10);
        if (digits.length === 10 && !buyerPhones.has(digits) && !waTargets.has(digits)) {
            waTargets.set(digits, { contactId: chat.chat_id || digits, name: 'Aspirant', source: 'wa_chat_history' });
        }
    }

    // 4. Telegram Bot Chats (`openwa_chat_messages` with `bot_slug` + `telegram_bots`)
    const { data: bots } = await supabaseAdmin
        .from('telegram_bots')
        .select('slug, bot_token')
        .eq('is_active', true);

    const botTokenBySlug = new Map((bots || []).map((b) => [b.slug, b.bot_token]));
    const fallbackBotToken = (bots || [])[0]?.bot_token || process.env.TELEGRAM_STUDENT_BOT_TOKEN || '';

    const { data: tgChats } = await supabaseAdmin
        .from('openwa_chat_messages')
        .select('chat_id, bot_slug, message, phone')
        .eq('role', 'user')
        .not('bot_slug', 'is', null)
        .order('created_at', { ascending: false })
        .limit(800);

    for (const log of tgChats || []) {
        if (!textMatchesKeywords(log.message, keywords)) continue;
        const rawTgId = String(log.chat_id || '').replace(/^tg:/, '').trim();
        if (!rawTgId) continue;
        const slug = log.bot_slug || 'default';
        const key = `${slug}:${rawTgId}`;
        if (!tgTargets.has(key)) {
            tgTargets.set(key, { chatId: rawTgId, botSlug: log.bot_slug, name: log.phone || 'Aspirant', source: 'tg_chat_history' });
        }
    }

    const summary = {
        productId: product.id,
        productTitle: product.title,
        keywords,
        matched: {
            waitlist: waitlistIds.length,
            whatsapp: waTargets.size,
            telegram: tgTargets.size,
            youtube: ytQueuedIds.length,
        },
        sent: { whatsapp: 0, telegram: 0, waitlistNotified: 0, youtubeQueued: ytQueuedIds.length },
        dryRun,
    };

    if (dryRun) {
        return summary;
    }

    const contactedContacts = [];

    // 5. Execute WhatsApp Outreach (throttled)
    for (const [digits, target] of waTargets.entries()) {
        if (summary.sent.whatsapp >= MAX_WA_PER_RUN) break;
        const res = await sendWhatsAppMessage({ to: digits, message: launchTextWa }).catch(() => ({ success: false }));
        if (res?.success) {
            summary.sent.whatsapp++;
            contactedContacts.push({
                channel: 'whatsapp',
                contact_id: digits,
                name: target.name,
                source: target.source,
                stage: 'launch',
                sent_at: new Date().toISOString(),
            });
            await sleep(WA_THROTTLE_MS);
        }
    }

    // 6. Execute Telegram Outreach (up to 40 per run)
    let tgCount = 0;
    for (const [, target] of tgTargets.entries()) {
        if (tgCount >= 40) break;
        const token = botTokenBySlug.get(target.botSlug) || fallbackBotToken;
        if (!token) continue;
        const ok = await sendTelegramBotMessage(token, target.chatId, launchTextTg);
        if (ok) {
            tgCount++;
            summary.sent.telegram++;
            contactedContacts.push({
                channel: 'telegram',
                contact_id: target.chatId,
                bot_slug: target.botSlug || null,
                name: target.name,
                source: target.source,
                stage: 'launch',
                sent_at: new Date().toISOString(),
            });
        }
    }

    // 7. Mark matched waitlist items as notified
    if (waitlistIds.length > 0) {
        await supabaseAdmin
            .from('course_demand_requests')
            .update({
                status: 'notified',
                matched_product_id: product.id,
                notified_at: new Date().toISOString(),
            })
            .in('id', waitlistIds);
        summary.sent.waitlistNotified = waitlistIds.length;
    }

    // 8. Save campaign run for 24h / 72h automated follow-ups
    await supabaseAdmin.from('launch_hunter_runs').insert({
        institute_id: instituteId,
        product_id: product.id,
        product_title: product.title,
        keywords,
        coupon_code: couponCode ? couponCode.trim().toUpperCase() : null,
        waitlist_notified: summary.sent.waitlistNotified,
        wa_sent: summary.sent.whatsapp,
        tg_sent: summary.sent.telegram,
        yt_queued: summary.sent.youtubeQueued,
        contacted_contacts: contactedContacts,
        status: 'active',
    });

    return summary;
}
