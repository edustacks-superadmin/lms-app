import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { saveMentorChatTurn, sanitizePlainMath } from '@/lib/aiStudyMentor';
import { sendMessage } from '@/lib/telegram-admin/client';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';

const VALID_ORDER_STATUSES = ['completed', 'COMPLETED', 'success', 'SUCCESS', 'paid', 'PAID'];
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function getIstWindows() {
    const now = new Date();
    const istNow = new Date(now.getTime() + IST_OFFSET_MS);
    const istMidnightUtc = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate());
    const todayStart = new Date(istMidnightUtc - IST_OFFSET_MS);
    const yesterdayStart = new Date(todayStart.getTime() - 24 * 60 * 60 * 1000);
    const weekStart = new Date(todayStart.getTime() - 7 * 24 * 60 * 60 * 1000);
    const prevWeekStart = new Date(todayStart.getTime() - 14 * 24 * 60 * 60 * 1000);
    const reportDate = new Date(istMidnightUtc).toISOString().slice(0, 10);
    return { now, todayStart, yesterdayStart, weekStart, prevWeekStart, reportDate };
}

function getGeminiKey() {
    const list = (process.env.GEMINI_API_KEYS || '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s && !s.endsWith('2ZXA'));
    if (list.length > 0) return list[Math.floor(Math.random() * list.length)];
    const single = (process.env.GEMINI_API_KEY || '').trim();
    return single && !single.endsWith('2ZXA') ? single : null;
}

function escapeHtml(str = '') {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

async function sendTelegramText(token, numericChatId, text) {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({ chat_id: numericChatId, text }),
    });
    return res.json().catch(() => ({ ok: false }));
}

export async function collectSalesSnapshot() {
    const { now, todayStart, yesterdayStart, weekStart, prevWeekStart, reportDate } = getIstWindows();
    const fortyEightHoursAgo = new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();

    const [ordersRes, pendingRes, productsRes, profilesRes] = await Promise.all([
        supabaseAdmin
            .from('orders')
            .select('id, amount, status, created_at, product_id, products(title)')
            .eq('institute_id', 10)
            .in('status', VALID_ORDER_STATUSES)
            .gte('created_at', prevWeekStart.toISOString()),
        supabaseAdmin
            .from('orders')
            .select('id, amount, created_at, products(title)')
            .eq('institute_id', 10)
            .eq('status', 'pending')
            .gte('created_at', fortyEightHoursAgo),
        supabaseAdmin
            .from('products')
            .select('id, title, slug, price')
            .eq('institute_id', 10)
            .eq('is_active', true)
            .order('id', { ascending: false })
            .limit(8),
        supabaseAdmin
            .from('bot_user_profiles')
            .select('chat_id, channel, phone, bot_slug, name, preparing_for, interests, lead_stage, last_bot_message_at, last_user_message_at')
            .neq('lead_stage', 'opted_out')
            .neq('lead_stage', 'enrolled')
            .order('last_user_message_at', { ascending: false })
            .limit(250),
    ]);

    if (ordersRes.error) throw ordersRes.error;
    if (profilesRes.error) throw profilesRes.error;

    let todayRevenue = 0, todayCount = 0;
    let yesterdayRevenue = 0, yesterdayCount = 0;
    let weekRevenue = 0, weekCount = 0;
    let prevWeekRevenue = 0, prevWeekCount = 0;
    const productCounts7d = new Map();

    for (const o of ordersRes.data || []) {
        const t = new Date(o.created_at).getTime();
        const amt = Number(o.amount) || 0;
        if (t >= todayStart.getTime()) {
            todayRevenue += amt;
            todayCount++;
        } else if (t >= yesterdayStart.getTime()) {
            yesterdayRevenue += amt;
            yesterdayCount++;
        }
        if (t >= weekStart.getTime()) {
            weekRevenue += amt;
            weekCount++;
            const title = o.products?.title || `Product #${o.product_id || 'N/A'}`;
            productCounts7d.set(title, (productCounts7d.get(title) || 0) + 1);
        } else {
            prevWeekRevenue += amt;
            prevWeekCount++;
        }
    }

    const weekDeltaPct = prevWeekRevenue > 0
        ? Math.round(((weekRevenue - prevWeekRevenue) / prevWeekRevenue) * 100)
        : null;

    const topProducts7d = [...productCounts7d.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([title, count]) => ({ title, count }));

    const pendingOrders = pendingRes.data || [];
    const pendingValue = pendingOrders.reduce((s, o) => s + (Number(o.amount) || 0), 0);

    // Filter outreach-eligible leads (1-on-1 only, not messaged by bot in last 24h)
    const eligibleLeads = (profilesRes.data || []).filter((p) => {
        if (!p.chat_id || p.chat_id.includes('@g.us')) return false;
        if (p.last_bot_message_at && p.last_bot_message_at > oneDayAgo) return false;
        return true;
    });

    const hotLeads = eligibleLeads.filter((p) => p.lead_stage === 'hot_lead');
    const examBuckets = new Map();
    for (const p of eligibleLeads) {
        const key = (p.preparing_for || '').trim();
        if (!key) continue;
        if (!examBuckets.has(key)) examBuckets.set(key, []);
        examBuckets.get(key).push(p);
    }

    const topExamSegments = [...examBuckets.entries()]
        .sort((a, b) => b[1].length - a[1].length)
        .slice(0, 3)
        .map(([exam, list]) => ({ exam, count: list.length, leads: list }));

    const segments = [];
    if (hotLeads.length > 0) {
        segments.push({
            id: 'hot_leads',
            label: `Hot Leads (Price / Enroll Intent)`,
            leads: hotLeads.slice(0, 25),
        });
    }
    for (const seg of topExamSegments) {
        if (seg.leads.length >= 2) {
            segments.push({
                id: `exam_${seg.exam.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24)}`,
                label: `${seg.exam} Aspirants`,
                leads: seg.leads.slice(0, 25),
            });
        }
    }

    return {
        reportDate,
        todayRevenue,
        todayCount,
        yesterdayRevenue,
        yesterdayCount,
        weekRevenue,
        weekCount,
        prevWeekRevenue,
        prevWeekCount,
        weekDeltaPct,
        topProducts7d,
        pendingCount: pendingOrders.length,
        pendingValue,
        storeProducts: (productsRes.data || []).slice(0, 5),
        eligibleLeadCount: eligibleLeads.length,
        hotLeadCount: hotLeads.length,
        segments,
    };
}

async function generateCampaignSuggestions(snapshot) {
    if (!snapshot.segments.length) return [];

    const fallback = snapshot.segments.slice(0, 2).map((seg) => ({
        segmentId: seg.id,
        title: `Follow-up: ${seg.label}`,
        rationale: `${seg.leads.length} active non-enrolled leads haven't been nudged in 24h+.`,
        messageTemplate:
            'Hi {name}! Quick check-in from Mahesh IES Academy — would you like sample PYQs or help picking the right test series / e-booklet for your target exam? Browse anytime at https://maheshiesacademy.edustacks.co.in/store',
    }));

    const key = getGeminiKey();
    if (!key) return fallback;

    const prompt = `You are a Revenue Growth Strategist for Mahesh IES Academy (TNPSC Civil/Mech/EEE, GATE, SSC JE coaching).
Pick up to 2 highest-ROI follow-up campaigns from the available lead segments below.

RULES:
- Return ONLY raw JSON: {"campaigns":[{"segmentId":"...","title":"...","rationale":"...","messageTemplate":"..."}]}
- "segmentId" MUST exactly match one of the provided segment IDs.
- "messageTemplate" MUST be plain text (NO Markdown/LaTeX), max 45 words, start warmly with "Hi {name}!" (we replace {name}), lead with value (sample PYQs / unit-wise tests / syllabus help) rather than fake discounts, and end with https://maheshiesacademy.edustacks.co.in/store .

Snapshot:
${JSON.stringify({
        todayRevenue: snapshot.todayRevenue,
        weekRevenue: snapshot.weekRevenue,
        weekDeltaPct: snapshot.weekDeltaPct,
        pendingCheckouts48h: snapshot.pendingCount,
        topProducts7d: snapshot.topProducts7d,
        storeProducts: snapshot.storeProducts.map((p) => ({ title: p.title, price: p.price })),
        segments: snapshot.segments.map((s) => ({ id: s.id, label: s.label, count: s.leads.length })),
    })}`;

    try {
        const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(12000),
                body: JSON.stringify({
                    contents: [{ parts: [{ text: prompt }] }],
                    generationConfig: { temperature: 0.3, maxOutputTokens: 700, responseMimeType: 'application/json' },
                }),
            }
        );
        if (res.ok) {
            const j = await res.json();
            const raw = j?.candidates?.[0]?.content?.parts?.[0]?.text;
            const parsed = raw ? JSON.parse(raw) : null;
            if (Array.isArray(parsed?.campaigns) && parsed.campaigns.length > 0) {
                return parsed.campaigns.slice(0, 2);
            }
        }
    } catch {}

    return fallback;
}

function serializeTargets(leads) {
    return leads.map((p) => ({
        chat_id: p.chat_id,
        channel: p.channel,
        phone: p.phone || null,
        bot_slug: p.bot_slug || 'main-student',
        name: p.name || null,
        preparing_for: p.preparing_for || null,
    }));
}

export async function runDailySalesGrowthAgent({ dryRun = false, force = false, targetChatId = null } = {}) {
    const snapshot = await collectSalesSnapshot();

    if (!dryRun && !force) {
        const { data: existing } = await supabaseAdmin
            .from('sales_growth_campaigns')
            .select('id')
            .eq('report_date', snapshot.reportDate)
            .limit(1);
        if (existing && existing.length > 0) {
            return { success: true, skipped: 'already_reported_today', reportDate: snapshot.reportDate };
        }
    }

    const suggestions = await generateCampaignSuggestions(snapshot);
    const segmentMap = new Map(snapshot.segments.map((s) => [s.id, s]));

    const deltaLabel = snapshot.weekDeltaPct === null
        ? 'N/A'
        : `${snapshot.weekDeltaPct >= 0 ? '📈 +' : '📉 '}${snapshot.weekDeltaPct}% vs prev 7d`;

    const topLines = snapshot.topProducts7d.length
        ? snapshot.topProducts7d.map((p, i) => `  ${i + 1}. ${escapeHtml(p.title)} (${p.count})`).join('\n')
        : '  • No completed orders in last 7 days';

    const digestText = [
        `📊 <b>Daily Sales &amp; Growth Brief</b> (<i>${snapshot.reportDate}</i>)`,
        `━━━━━━━━━━━━━━━━━━━`,
        `💰 <b>Today:</b> ₹${snapshot.todayRevenue.toLocaleString('en-IN')} (${snapshot.todayCount} orders)`,
        `📅 <b>Yesterday:</b> ₹${snapshot.yesterdayRevenue.toLocaleString('en-IN')} (${snapshot.yesterdayCount} orders)`,
        `📈 <b>Last 7 Days:</b> ₹${snapshot.weekRevenue.toLocaleString('en-IN')} (${snapshot.weekCount} orders | ${deltaLabel})`,
        ``,
        `🛒 <b>Pending Checkouts (48h):</b> ${snapshot.pendingCount} (₹${snapshot.pendingValue.toLocaleString('en-IN')})`,
        `🔥 <b>Outreach-Ready Leads:</b> ${snapshot.hotLeadCount} hot / ${snapshot.eligibleLeadCount} total`,
        ``,
        `🏆 <b>Top Products (7d):</b>`,
        topLines,
    ].join('\n');

    const createdCampaigns = [];
    for (const s of suggestions) {
        const seg = segmentMap.get(s.segmentId);
        if (!seg || !seg.leads.length) continue;

        const cleanMsg = sanitizePlainMath(String(s.messageTemplate || '').trim());
        const targets = serializeTargets(seg.leads);

        if (dryRun) {
            createdCampaigns.push({
                id: null,
                title: s.title,
                segment_label: seg.label,
                target_count: targets.length,
                rationale: s.rationale,
                message_template: cleanMsg,
            });
            continue;
        }

        const { data: row, error } = await supabaseAdmin
            .from('sales_growth_campaigns')
            .insert({
                report_date: snapshot.reportDate,
                title: String(s.title || seg.label).slice(0, 140),
                segment_label: seg.label,
                target_chat_ids: targets,
                message_template: cleanMsg,
                rationale: String(s.rationale || '').slice(0, 300),
                status: 'pending',
            })
            .select('*')
            .single();

        if (!error && row) {
            createdCampaigns.push({ ...row, target_count: targets.length });
        }
    }

    if (!dryRun) {
        const chatIds = targetChatId ? [targetChatId] : await getAdminNotificationChatIds(10);
        for (const adminChatId of chatIds) {
            await sendMessage(adminChatId, digestText);
            for (const c of createdCampaigns) {
                const card = [
                    `🎯 <b>Recommended Action #${c.id}: ${escapeHtml(c.title)}</b>`,
                    `👥 <b>Audience:</b> ${escapeHtml(c.segment_label)} (<b>${c.target_count}</b> leads)`,
                    c.rationale ? `💡 <b>Why:</b> ${escapeHtml(c.rationale)}` : null,
                    ``,
                    `💬 <b>Message Preview:</b>`,
                    `<i>${escapeHtml(c.message_template)}</i>`,
                ].filter(Boolean).join('\n');

                await sendMessage(adminChatId, card, {
                    reply_markup: {
                        inline_keyboard: [
                            [
                                { text: `✅ Approve & Send (${c.target_count})`, callback_data: `sales_send_${c.id}` },
                                { text: '❌ Skip', callback_data: `sales_skip_${c.id}` },
                            ],
                        ],
                    },
                });
            }
        }
    }

    return {
        success: true,
        dryRun,
        reportDate: snapshot.reportDate,
        todayRevenue: snapshot.todayRevenue,
        weekRevenue: snapshot.weekRevenue,
        campaignsCreated: createdCampaigns.length,
        campaigns: createdCampaigns.map((c) => ({
            id: c.id,
            title: c.title,
            segment: c.segment_label,
            targets: c.target_count,
            message: c.message_template,
        })),
    };
}

export async function executeSalesCampaign(campaignId) {
    const { data: campaign, error } = await supabaseAdmin
        .from('sales_growth_campaigns')
        .select('*')
        .eq('id', campaignId)
        .single();

    if (error || !campaign) throw new Error(`Campaign #${campaignId} not found`);
    if (campaign.status === 'sent') {
        return { alreadySent: true, sentCount: campaign.sent_count, failedCount: campaign.failed_count, title: campaign.title };
    }
    if (campaign.status === 'skipped') {
        return { alreadySkipped: true, title: campaign.title };
    }

    await supabaseAdmin
        .from('sales_growth_campaigns')
        .update({ status: 'approved' })
        .eq('id', campaignId);

    const targets = Array.isArray(campaign.target_chat_ids) ? campaign.target_chat_ids : [];
    const { data: tgBots } = await supabaseAdmin.from('telegram_bots').select('slug, bot_token').eq('is_active', true);
    const tgTokenMap = new Map((tgBots || []).map((b) => [b.slug, b.bot_token]));

    let sentCount = 0;
    let failedCount = 0;
    const BATCH_SIZE = 8;

    async function sendOne(target) {
        const firstName = target.name ? String(target.name).trim().split(/\s+/)[0] : 'there';
        const text = String(campaign.message_template || '').replace(/\{name\}/gi, firstName);

        let ok = false;
        if (target.channel === 'whatsapp') {
            const dest = String(target.chat_id).includes('@') ? target.chat_id : (target.phone || target.chat_id);
            const r = await sendWhatsAppMessage({ to: dest, message: text });
            ok = Boolean(r?.success);
        } else if (target.channel === 'telegram') {
            const numericId = String(target.chat_id).replace(/^tg_/, '');
            const token = (target.bot_slug && target.bot_slug !== 'main-student' ? tgTokenMap.get(target.bot_slug) : null)
                || (process.env.TELEGRAM_STUDENT_BOT_TOKEN || '').trim();
            if (token && numericId) {
                const r = await sendTelegramText(token, numericId, text);
                ok = Boolean(r?.ok);
            }
        }

        if (ok) {
            const nowIso = new Date().toISOString();
            await Promise.all([
                saveMentorChatTurn({
                    chatId: target.chat_id,
                    phone: target.phone,
                    role: 'model',
                    message: text,
                    botSlug: target.bot_slug || 'main-student',
                }),
                supabaseAdmin
                    .from('bot_user_profiles')
                    .update({ last_bot_message_at: nowIso, updated_at: nowIso })
                    .eq('chat_id', target.chat_id),
            ]);
        }
        return ok;
    }

    for (let i = 0; i < targets.length; i += BATCH_SIZE) {
        const batch = targets.slice(i, i + BATCH_SIZE);
        const results = await Promise.allSettled(batch.map(sendOne));
        for (const res of results) {
            if (res.status === 'fulfilled' && res.value) sentCount++;
            else failedCount++;
        }
    }

    await supabaseAdmin
        .from('sales_growth_campaigns')
        .update({
            status: 'sent',
            sent_count: sentCount,
            failed_count: failedCount,
            executed_at: new Date().toISOString(),
        })
        .eq('id', campaignId);

    return {
        alreadySent: false,
        title: campaign.title,
        sentCount,
        failedCount,
    };
}
