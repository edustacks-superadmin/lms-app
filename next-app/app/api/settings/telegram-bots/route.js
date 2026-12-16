import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/server/auth';
import { supabaseAdmin } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function maskToken(token) {
    if (!token) return '';
    const s = String(token);
    if (s.length <= 12) return '••••••••';
    return `${s.slice(0, 8)}...${s.slice(-6)}`;
}

async function registerTelegramWebhook({ token, slug, secret, baseUrl }) {
    const cleanBase = (baseUrl || process.env.NEXT_PUBLIC_APP_URL || 'https://maheshiesacademy.edustacks.co.in').replace(/\/$/, '');
    const webhookUrl = `${cleanBase}/api/telegram-bots/${encodeURIComponent(slug)}/webhook`;

    const whRes = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            url: webhookUrl,
            secret_token: secret,
            allowed_updates: ['message', 'callback_query'],
        }),
        signal: AbortSignal.timeout(10000),
    }).then((r) => r.json()).catch((e) => ({ ok: false, description: e?.message }));

    if (whRes?.ok) {
        await fetch(`https://api.telegram.org/bot${token}/setMyCommands`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                commands: [
                    { command: 'start', description: 'Welcome menu & free PYQs' },
                    { command: 'quiz', description: 'Practice 1 high-yield MCQ' },
                    { command: 'pyq', description: 'Free 150k+ solved PYQs' },
                    { command: 'courses', description: 'View matching courses & tests' },
                    { command: 'talk_to_sir', description: 'Contact Mahesh Sir / Support' },
                ],
            }),
            signal: AbortSignal.timeout(8000),
        }).catch(() => {});
    }

    return { ok: Boolean(whRes?.ok), webhookUrl, telegramResponse: whRes };
}

export async function GET() {
    try {
        const { isAuthenticated, isAdmin } = await getAuthenticatedUser();
        if (!isAuthenticated || !isAdmin) {
            return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
        }

        const [{ data: bots, error }, { data: leads }, { data: msgs }] = await Promise.all([
            supabaseAdmin.from('telegram_bots').select('*').order('id', { ascending: false }),
            supabaseAdmin.from('telegram_bot_leads').select('bot_slug, phone'),
            supabaseAdmin.from('openwa_chat_messages').select('bot_slug').not('bot_slug', 'is', null).limit(2000),
        ]);
        if (error) throw error;

        const leadStats = new Map();
        for (const l of leads || []) {
            const entry = leadStats.get(l.bot_slug) || { users: 0, phones: 0 };
            entry.users++;
            if (l.phone) entry.phones++;
            leadStats.set(l.bot_slug, entry);
        }

        const msgCounts = new Map();
        for (const m of msgs || []) {
            msgCounts.set(m.bot_slug, (msgCounts.get(m.bot_slug) || 0) + 1);
        }

        const safeBots = (bots || []).map((b) => {
            const ls = leadStats.get(b.slug) || { users: 0, phones: 0 };
            const hasToken = Boolean(b.bot_token && !String(b.bot_token).startsWith('PENDING_'));
            return {
                ...b,
                has_token: hasToken,
                bot_token_masked: hasToken ? maskToken(b.bot_token) : 'Needs @BotFather Token',
                bot_token: undefined,
                lead_count: ls.users,
                phone_count: ls.phones,
                message_count: msgCounts.get(b.slug) || 0,
            };
        });

        return NextResponse.json({ success: true, bots: safeBots });
    } catch (err) {
        console.error('[Telegram Bots Admin GET]', err);
        return NextResponse.json({ error: err?.message || 'Failed to load bots' }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const { isAuthenticated, isAdmin } = await getAuthenticatedUser();
        if (!isAuthenticated || !isAdmin) {
            return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
        }

        const body = await req.json();
        const {
            id,
            slug,
            name,
            bot_username,
            bot_token,
            is_active = true,
            state = 'All India',
            exam_category = 'General',
            subject_stream = 'General',
            language_mode = 'English',
            ai_model = 'gemini-2.5-flash',
            system_prompt = '',
            quiz_topics = [],
            store_keywords = [],
            free_pyq_url = 'https://maheshiesacademy.edustacks.co.in/questions-bank',
            coupon_code = '',
            channel_username = '',
            registerWebhook = true,
            baseUrl,
        } = body || {};

        const cleanSlug = String(slug || '')
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, '-')
            .replace(/^-|-$/g, '');

        if (!cleanSlug || !name) {
            return NextResponse.json({ error: 'Slug and Bot Name are required' }, { status: 400 });
        }

        const cleanTopics = Array.isArray(quiz_topics)
            ? quiz_topics.map((s) => String(s).trim()).filter(Boolean)
            : String(quiz_topics || '').split('\n').map((s) => s.trim()).filter(Boolean);

        const cleanKeywords = Array.isArray(store_keywords)
            ? store_keywords.map((s) => String(s).trim()).filter(Boolean)
            : String(store_keywords || '').split(',').map((s) => s.trim()).filter(Boolean);

        let existing = null;
        if (id) {
            const { data } = await supabaseAdmin.from('telegram_bots').select('*').eq('id', id).maybeSingle();
            existing = data;
        }

        const finalToken = String(bot_token || '').trim() || existing?.bot_token || '';
        if (!finalToken) {
            return NextResponse.json({ error: 'Bot Token is required' }, { status: 400 });
        }
        const finalSecret = existing?.webhook_secret || crypto.randomBytes(20).toString('hex');

        const payload = {
            slug: cleanSlug,
            name: String(name).trim(),
            bot_username: bot_username ? String(bot_username).trim().replace(/^@/, '') : null,
            bot_token: finalToken,
            webhook_secret: finalSecret,
            is_active: Boolean(is_active),
            state: String(state || 'All India').trim(),
            exam_category: String(exam_category || 'General').trim(),
            subject_stream: String(subject_stream || 'General').trim(),
            language_mode: String(language_mode || 'English').trim(),
            ai_model: String(ai_model || 'gemini-2.5-flash').trim(),
            system_prompt: system_prompt ? String(system_prompt).trim() : null,
            quiz_topics: cleanTopics,
            store_keywords: cleanKeywords,
            free_pyq_url: free_pyq_url ? String(free_pyq_url).trim() : 'https://maheshiesacademy.edustacks.co.in/questions-bank',
            coupon_code: coupon_code ? String(coupon_code).trim().toUpperCase() : null,
            channel_username: channel_username ? String(channel_username).trim().replace(/^@/, '') : null,
            updated_at: new Date().toISOString(),
        };

        let saved;
        if (existing?.id) {
            const { data, error } = await supabaseAdmin
                .from('telegram_bots')
                .update(payload)
                .eq('id', existing.id)
                .select('*')
                .single();
            if (error) throw error;
            saved = data;
        } else {
            const { data, error } = await supabaseAdmin
                .from('telegram_bots')
                .insert(payload)
                .select('*')
                .single();
            if (error) throw error;
            saved = data;
        }

        let webhookResult = null;
        if (registerWebhook) {
            webhookResult = await registerTelegramWebhook({
                token: finalToken,
                slug: cleanSlug,
                secret: finalSecret,
                baseUrl,
            });
        }

        return NextResponse.json({
            success: true,
            bot: {
                ...saved,
                bot_token_masked: maskToken(saved.bot_token),
                bot_token: undefined,
            },
            webhookResult,
        });
    } catch (err) {
        console.error('[Telegram Bots Admin POST]', err);
        return NextResponse.json({ error: err?.message || 'Failed to save bot' }, { status: 500 });
    }
}

export async function DELETE(req) {
    try {
        const { isAuthenticated, isAdmin } = await getAuthenticatedUser();
        if (!isAuthenticated || !isAdmin) {
            return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
        }
        const { searchParams } = new URL(req.url);
        const id = searchParams.get('id');
        if (!id) {
            return NextResponse.json({ error: 'Bot ID required' }, { status: 400 });
        }
        const { error } = await supabaseAdmin.from('telegram_bots').delete().eq('id', id);
        if (error) throw error;
        return NextResponse.json({ success: true });
    } catch (err) {
        console.error('[Telegram Bots Admin DELETE]', err);
        return NextResponse.json({ error: err?.message || 'Failed to delete bot' }, { status: 500 });
    }
}
