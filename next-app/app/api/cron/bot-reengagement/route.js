import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { generateAiTextReply, saveMentorChatTurn, sanitizePlainMath } from '@/lib/aiStudyMentor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function getISTHour() {
    const istMs = Date.now() + 5.5 * 60 * 60 * 1000;
    return new Date(istMs).getUTCHours();
}

async function sendTelegramMessage(token, numericChatId, text) {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({ chat_id: numericChatId, text }),
    });
    return res.json().catch(() => ({ ok: false }));
}

async function buildPersonalizedReengagement(profile) {
    const sys = `You are Mahesh IES Academy's friendly study mentor reaching out to a student/aspirant who hasn't chatted in 3+ days.
Write ONE warm, ultra-short 1–2 line check-in (max 35 words, plain text, no Markdown/LaTeX).
- Use their name if known.
- Reference what they are preparing for or interested in if known.
- Offer ONE helpful next step (e.g., a quick 1-question practice MCQ in their subject or sharing their target exam's PYQs/notes).
- If they are already enrolled, NEVER pitch sales — ask how their study/tests are going.
- End naturally without sounding robotic.`;

    const userPrompt = `Profile: ${JSON.stringify({
        name: profile.name || null,
        preparing_for: profile.preparing_for || null,
        interests: profile.interests || [],
        summary: profile.summary || null,
        lead_stage: profile.lead_stage,
    })}`;

    const aiMsg = await generateAiTextReply(sys, userPrompt, [], 120);
    if (aiMsg && aiMsg.trim().length > 10) {
        return sanitizePlainMath(aiMsg.trim());
    }
    const greeting = profile.name ? `Hi ${profile.name}!` : 'Hi there!';
    const exam = profile.preparing_for ? ` for ${profile.preparing_for}` : '';
    return `${greeting} Checking in on your preparation${exam} — would you like a quick practice MCQ or help with any topic today?`;
}

async function handleReengagement(req) {
    try {
        const { searchParams } = new URL(req.url);
        const cronSecret = req.headers.get('x-cron-secret') || searchParams.get('secret') || req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
        if (process.env.CRON_SECRET && cronSecret !== process.env.CRON_SECRET) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const force = searchParams.get('force') === 'true';
        const dryRun = searchParams.get('dryRun') === 'true';
        const waCap = Math.min(Math.max(parseInt(searchParams.get('waCap') || '15', 10), 1), 30);
        const tgCap = Math.min(Math.max(parseInt(searchParams.get('tgCap') || '30', 10), 1), 60);

        const istHour = getISTHour();
        if (!force && (istHour < 10 || istHour >= 20)) {
            return NextResponse.json({ success: true, skipped: 'outside_daytime_window_ist', istHour });
        }

        const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
        const { data: candidates, error } = await supabaseAdmin
            .from('bot_user_profiles')
            .select('*')
            .neq('lead_stage', 'opted_out')
            .lt('reengagement_count', 2)
            .lte('last_user_message_at', threeDaysAgo)
            .order('last_user_message_at', { ascending: false })
            .limit(100);

        if (error) throw error;

        // Filter out threads pinged by bot or re-engaged within last 3 days
        const eligible = (candidates || []).filter((p) => {
            if (!p.chat_id || p.chat_id.includes('@g.us')) return false;
            if (p.last_reengaged_at && p.last_reengaged_at > threeDaysAgo) return false;
            if (p.last_bot_message_at && p.last_bot_message_at > threeDaysAgo) return false;
            return true;
        });

        // Load Telegram bot tokens for custom slugs
        const { data: tgBots } = await supabaseAdmin.from('telegram_bots').select('slug, bot_token').eq('is_active', true);
        const tgTokenMap = new Map((tgBots || []).map((b) => [b.slug, b.bot_token]));

        let waQuota = 0, tgQuota = 0, skipped = 0;
        const toProcess = [];
        for (const profile of eligible) {
            if (profile.channel === 'whatsapp') {
                if (waQuota >= waCap) { skipped++; continue; }
                waQuota++;
                toProcess.push(profile);
            } else if (profile.channel === 'telegram') {
                if (tgQuota >= tgCap) { skipped++; continue; }
                tgQuota++;
                toProcess.push(profile);
            } else {
                skipped++;
            }
        }

        let waSent = 0, tgSent = 0;
        const sentList = [];
        const BATCH_SIZE = 8;
        const startedAt = Date.now();

        async function processProfile(profile) {
            const text = await buildPersonalizedReengagement(profile);
            if (dryRun) {
                return { ok: true, dry: true, channel: profile.channel, entry: { chat_id: profile.chat_id, channel: profile.channel, name: profile.name, text } };
            }

            let ok = false;
            if (profile.channel === 'whatsapp') {
                const target = profile.chat_id.includes('@') ? profile.chat_id : (profile.phone || profile.chat_id);
                const r = await sendWhatsAppMessage({ to: target, message: text });
                ok = Boolean(r?.success);
            } else if (profile.channel === 'telegram') {
                const numericId = profile.chat_id.replace(/^tg_/, '');
                const token = (profile.bot_slug && profile.bot_slug !== 'main-student' ? tgTokenMap.get(profile.bot_slug) : null)
                    || (process.env.TELEGRAM_STUDENT_BOT_TOKEN || '').trim();
                if (token && numericId) {
                    const r = await sendTelegramMessage(token, numericId, text);
                    ok = Boolean(r?.ok);
                }
            }

            if (!ok) return { ok: false };

            const nowIso = new Date().toISOString();
            await Promise.all([
                saveMentorChatTurn({
                    chatId: profile.chat_id,
                    phone: profile.phone,
                    role: 'model',
                    message: text,
                    botSlug: profile.bot_slug || 'main-student',
                }),
                supabaseAdmin
                    .from('bot_user_profiles')
                    .update({
                        reengagement_count: (profile.reengagement_count || 0) + 1,
                        last_reengaged_at: nowIso,
                        last_bot_message_at: nowIso,
                        updated_at: nowIso,
                    })
                    .eq('chat_id', profile.chat_id),
            ]);
            return { ok: true, dry: false, channel: profile.channel, entry: { chat_id: profile.chat_id, channel: profile.channel, name: profile.name } };
        }

        let timedOutEarly = false;
        for (let i = 0; i < toProcess.length; i += BATCH_SIZE) {
            if (Date.now() - startedAt > 22000) {
                skipped += toProcess.length - i;
                timedOutEarly = true;
                break;
            }
            const batch = toProcess.slice(i, i + BATCH_SIZE);
            const results = await Promise.allSettled(batch.map(processProfile));
            for (const res of results) {
                if (res.status === 'fulfilled' && res.value?.ok) {
                    if (res.value.channel === 'whatsapp') waSent++; else tgSent++;
                    sentList.push(res.value.entry);
                } else {
                    skipped++;
                }
            }
        }

        return NextResponse.json({
            success: true,
            dryRun,
            timedOutEarly,
            durationMs: Date.now() - startedAt,
            eligible: eligible.length,
            waSent,
            tgSent,
            skipped,
            sentList,
        });
    } catch (err) {
        console.error('[Cron Bot Reengagement] Error:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

export async function GET(req) { return handleReengagement(req); }
export async function POST(req) { return handleReengagement(req); }
