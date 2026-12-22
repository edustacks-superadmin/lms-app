import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/server/auth';
import { supabaseAdmin } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
    try {
        const { isAuthenticated, isAdmin } = await getAuthenticatedUser();
        if (!isAuthenticated || !isAdmin) {
            return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
        }

        const { searchParams } = new URL(request.url);
        const channel = searchParams.get('channel') || 'all'; // all | telegram | whatsapp
        const botSlug = searchParams.get('bot_slug') || 'all';

        let query = supabaseAdmin
            .from('openwa_chat_messages')
            .select('id, chat_id, phone, role, message, bot_slug, created_at')
            .order('created_at', { ascending: false })
            .limit(600);

        if (channel === 'telegram') {
            query = query.like('chat_id', 'tg_%');
        } else if (channel === 'whatsapp') {
            query = query.not('chat_id', 'like', 'tg_%');
        }
        if (botSlug && botSlug !== 'all') {
            query = query.eq('bot_slug', botSlug);
        }

        const [{ data, error }, { data: impRows }] = await Promise.all([
            query,
            supabaseAdmin
                .from('ai_chat_improvements')
                .select('target_key, improved_at')
                .eq('source', 'bot_thread'),
        ]);
        if (error) throw error;

        const improvedMap = new Map((impRows || []).map((r) => [r.target_key, r.improved_at]));

const NEEDS_REVIEW_RE = /\b(same qns|no content|not working|not opening|cheating|wrong answer|error|failed|talk to sir|speak to sir|mahesh sir|refund|payment|upi|gpay|phonepe|your number|unavailable)\b/i;

        const threadsMap = new Map();
        for (const row of data || []) {
            const cid = row.chat_id || 'unknown';
            if (!threadsMap.has(cid)) {
                const isTelegram = cid.startsWith('tg_');
                threadsMap.set(cid, {
                    chatId: cid,
                    platform: isTelegram ? 'telegram' : 'whatsapp',
                    botSlug: row.bot_slug || (isTelegram ? 'main-student' : 'whatsapp'),
                    label: row.phone || cid,
                    lastAt: row.created_at,
                    lastMessage: row.message,
                    userCount: 0,
                    modelCount: 0,
                    hasReviewSignal: false,
                    messages: [],
                });
            }
            const t = threadsMap.get(cid);
            if (row.phone && (!t.label || t.label === cid || String(t.label).endsWith('@lid')) && !String(row.phone).endsWith('@lid')) {
                t.label = row.phone;
            }
            if (row.role === 'user') {
                t.userCount++;
                if (NEEDS_REVIEW_RE.test(String(row.message || ''))) {
                    t.hasReviewSignal = true;
                }
            } else {
                t.modelCount++;
            }
            t.messages.push({
                id: row.id,
                role: row.role,
                message: row.message,
                created_at: row.created_at,
            });
        }

        const threads = Array.from(threadsMap.values()).map((t) => {
            const isImproved = improvedMap.has(t.chatId);
            return {
                ...t,
                isImproved,
                needsReview: !isImproved && t.hasReviewSignal,
                improvedAt: improvedMap.get(t.chatId) || null,
                messages: [...t.messages].reverse(),
            };
        });

        const telegramUsers = threads.filter((t) => t.platform === 'telegram').length;
        const whatsappUsers = threads.filter((t) => t.platform === 'whatsapp').length;
        const improvedUsers = threads.filter((t) => t.isImproved).length;
        const needsReviewUsers = threads.filter((t) => t.needsReview).length;

        return NextResponse.json({
            success: true,
            stats: {
                totalUsers: threads.length,
                telegramUsers,
                whatsappUsers,
                improvedUsers,
                needsReviewUsers,
                totalMessages: (data || []).length,
            },
            threads,
        });
    } catch (err) {
        console.error('[Admin Bot Chats API] Error:', err);
        return NextResponse.json({ error: err?.message || 'Failed to load bot chats' }, { status: 500 });
    }
}
