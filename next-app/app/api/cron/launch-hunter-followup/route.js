import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { verifyCronSecret, isAgentEnabled, logAgentRun, MAX_WA_PER_RUN, WA_THROTTLE_MS, sleep } from '@/lib/server/cronAgentHelper';

export const dynamic = 'force-dynamic';

async function sendTelegramBotMessage(botToken, chatId, text) {
    if (!botToken || !chatId) return false;
    try {
        const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: chatId, text }),
            signal: AbortSignal.timeout(10000),
        });
        const j = await res.json().catch(() => ({}));
        return Boolean(j?.ok);
    } catch {
        return false;
    }
}

async function runFollowup(req) {
    const start = Date.now();
    const agentId = 'launch-hunter-followup';
    try {
        if (!verifyCronSecret(req)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (!(await isAgentEnabled(agentId))) {
            return NextResponse.json({ success: true, skipped: true, reason: 'Agent is paused' });
        }

        const { data: runs, error } = await supabaseAdmin
            .from('launch_hunter_runs')
            .select('*')
            .eq('status', 'active')
            .order('created_at', { ascending: false })
            .limit(20);

        if (error) throw error;

        const { data: bots } = await supabaseAdmin.from('telegram_bots').select('slug, bot_token').eq('is_active', true);
        const botTokenBySlug = new Map((bots || []).map((b) => [b.slug, b.bot_token]));
        const fallbackBotToken = (bots || [])[0]?.bot_token || process.env.TELEGRAM_STUDENT_BOT_TOKEN || '';

        const now = Date.now();
        let total24h = 0;
        let total72h = 0;
        let waUsed = 0;

        for (const run of runs || []) {
            const contacts = Array.isArray(run.contacted_contacts) ? [...run.contacted_contacts] : [];
            if (contacts.length === 0) continue;

            const { data: orders } = await supabaseAdmin
                .from('orders')
                .select('phone, members(phone)')
                .eq('product_id', run.product_id)
                .in('status', ['paid', 'completed', 'success']);

            const buyerPhones = new Set();
            for (const o of orders || []) {
                const p = String(o.phone || o.members?.phone || '').replace(/\D/g, '').slice(-10);
                if (p.length === 10) buyerPhones.add(p);
            }

            const productUrl = `https://maheshiesacademy.edustacks.co.in/store/product/${run.product_id}`;
            let changed = false;

            for (const c of contacts) {
                if (c.channel === 'whatsapp' && buyerPhones.has(String(c.contact_id).slice(-10))) continue;

                const sentAtMs = c.sent_at ? Date.parse(c.sent_at) : 0;
                if (!sentAtMs) continue;
                const ageHrs = (now - sentAtMs) / (60 * 60 * 1000);

                // 24h Follow-Up
                if (c.stage === 'launch' && ageHrs >= 24 && ageHrs < 72) {
                    const msg24 =
                        `👋 Quick reminder for *${run.product_title}*!\n\n` +
                        `Preview the syllabus & sample tests before starting your prep:\n${productUrl}` +
                        (run.coupon_code ? `\n🎁 Code: ${run.coupon_code}` : '');

                    let ok = false;
                    if (c.channel === 'whatsapp' && waUsed < MAX_WA_PER_RUN) {
                        const res = await sendWhatsAppMessage({ to: c.contact_id, message: msg24 }).catch(() => ({ success: false }));
                        ok = Boolean(res?.success);
                        if (ok) { waUsed++; await sleep(WA_THROTTLE_MS); }
                    } else if (c.channel === 'telegram') {
                        const token = botTokenBySlug.get(c.bot_slug) || fallbackBotToken;
                        ok = await sendTelegramBotMessage(token, c.contact_id, msg24.replace(/\*/g, ''));
                    }
                    if (ok) {
                        c.stage = '24h';
                        total24h++;
                        changed = true;
                    }
                }
                // 72h Early-Bird Closer
                else if (c.stage === '24h' && ageHrs >= 72) {
                    const msg72 =
                        `⏳ *Final Launch Reminder — ${run.product_title}*\n\n` +
                        (run.coupon_code ? `Your Early-Bird code *${run.coupon_code}* expires soon!\n` : '') +
                        `Join fellow aspirants now: ${productUrl}`;

                    let ok = false;
                    if (c.channel === 'whatsapp' && waUsed < MAX_WA_PER_RUN) {
                        const res = await sendWhatsAppMessage({ to: c.contact_id, message: msg72 }).catch(() => ({ success: false }));
                        ok = Boolean(res?.success);
                        if (ok) { waUsed++; await sleep(WA_THROTTLE_MS); }
                    } else if (c.channel === 'telegram') {
                        const token = botTokenBySlug.get(c.bot_slug) || fallbackBotToken;
                        ok = await sendTelegramBotMessage(token, c.contact_id, msg72.replace(/\*/g, ''));
                    }
                    if (ok) {
                        c.stage = '72h';
                        total72h++;
                        changed = true;
                    }
                }
            }

            if (changed) {
                await supabaseAdmin
                    .from('launch_hunter_runs')
                    .update({
                        contacted_contacts: contacts,
                        followup_24h_sent: (run.followup_24h_sent || 0) + total24h,
                        followup_72h_sent: (run.followup_72h_sent || 0) + total72h,
                        updated_at: new Date().toISOString(),
                    })
                    .eq('id', run.id);
            }
        }

        await logAgentRun({
            agentId,
            status: 'success',
            itemsProcessed: total24h + total72h,
            durationMs: Date.now() - start,
            details: { total24h, total72h },
        });

        return NextResponse.json({ success: true, total24h, total72h });
    } catch (err) {
        await logAgentRun({ agentId, status: 'error', errorMessage: err.message, durationMs: Date.now() - start }).catch(() => {});
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function GET(req) {
    return runFollowup(req);
}

export async function POST(req) {
    return runFollowup(req);
}
