import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isAgentEnabled, logAgentRun } from '@/lib/server/agentTelemetry';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';

export const maxDuration = 30;

/**
 * Abandoned Cart & Parent-Pay Recovery Agent
 * GET /api/cron/cart-recovery
 */
export async function GET(req) {
    const start = Date.now();
    try {
        const cronSecret = req.headers.get('x-cron-secret');
        const expectedSecret = process.env.CRON_SECRET;
        if (expectedSecret && cronSecret !== expectedSecret) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        if (!(await isAgentEnabled('cart-recovery-agent'))) {
            return NextResponse.json({ success: true, skipped: true, reason: 'Agent is paused' });
        }

        const now = Date.now();
        const minAgeIso = new Date(now - 30 * 60 * 1000).toISOString();
        const maxAgeIso = new Date(now - 24 * 60 * 60 * 1000).toISOString();

        const { data: pendingOrders } = await supabaseAdmin
            .from('orders')
            .select('id, member_id, product_id, amount, created_at')
            .eq('status', 'pending')
            .gte('created_at', maxAgeIso)
            .lte('created_at', minAgeIso)
            .order('id', { ascending: false })
            .limit(30);

        // Load recently nudged order IDs so we never spam
        const { data: prevRuns } = await supabaseAdmin
            .from('ai_agent_runs')
            .select('meta')
            .eq('agent_id', 'cart-recovery-agent')
            .eq('status', 'ok')
            .order('created_at', { ascending: false })
            .limit(10);

        const alreadyNudged = new Set();
        for (const r of prevRuns || []) {
            if (Array.isArray(r?.meta?.nudgedOrderIds)) {
                r.meta.nudgedOrderIds.forEach(id => alreadyNudged.add(Number(id)));
            }
        }

        const candidates = (pendingOrders || []).filter(o => o.member_id && o.product_id && !alreadyNudged.has(o.id));
        if (candidates.length === 0) {
            await logAgentRun({
                agentId: 'cart-recovery-agent',
                status: 'ok',
                provider: 'internal',
                model: 'cart-recovery',
                latencyMs: Date.now() - start,
                meta: { pendingChecked: pendingOrders?.length || 0, nudged: 0 },
            });
            return NextResponse.json({ success: true, pendingChecked: pendingOrders?.length || 0, nudged: 0 });
        }

        const memberIds = Array.from(new Set(candidates.map(c => c.member_id)));
        const productIds = Array.from(new Set(candidates.map(c => c.product_id)));

        const [{ data: completedOrders }, { data: tokens }, { data: products }] = await Promise.all([
            supabaseAdmin
                .from('orders')
                .select('member_id, product_id')
                .in('member_id', memberIds)
                .eq('status', 'completed'),
            supabaseAdmin
                .from('push_tokens')
                .select('member_id, expo_push_token')
                .in('member_id', memberIds)
                .eq('is_active', true),
            supabaseAdmin
                .from('products')
                .select('id, title')
                .in('id', productIds),
        ]);

        const completedPairs = new Set((completedOrders || []).map(o => `${o.member_id}:${o.product_id}`));
        const productMap = new Map((products || []).map(p => [p.id, p.title]));
        const tokenMap = new Map();
        for (const t of tokens || []) {
            if (!tokenMap.has(t.member_id)) tokenMap.set(t.member_id, []);
            tokenMap.get(t.member_id).push(t.expo_push_token);
        }

        const pushMessages = [];
        const nudgedOrderIds = [];

        for (const ord of candidates) {
            if (completedPairs.has(`${ord.member_id}:${ord.product_id}`)) continue;
            const userTokens = tokenMap.get(ord.member_id) || [];
            if (userTokens.length === 0) continue;

            const prodTitle = productMap.get(ord.product_id) || 'your course';
            for (const to of userTokens) {
                pushMessages.push({
                    to,
                    sound: 'default',
                    title: '⏳ Complete Your Enrollment',
                    body: `Your checkout for ${prodTitle} is pending. Tap to finish or share via Father/Mother Pay!`,
                    data: {
                        type: 'cart_recovery',
                        product_id: ord.product_id,
                        url: `/checkout?productId=${ord.product_id}`,
                    },
                });
            }
            nudgedOrderIds.push(ord.id);
        }

        let sentOk = 0;
        for (let i = 0; i < pushMessages.length; i += 100) {
            const batch = pushMessages.slice(i, i + 100);
            const res = await fetch('https://exp.host/--/api/v2/push/send', {
                method: 'POST',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
                body: JSON.stringify(batch),
            });
            const json = await res.json();
            sentOk += (json?.data || []).filter(r => r.status === 'ok').length;
        }

        if (nudgedOrderIds.length > 0) {
            const chatIds = await getAdminNotificationChatIds();
            const msg = `🛒 <b>Cart Recovery Agent:</b> Sent ${sentOk} push reminder(s) for ${nudgedOrderIds.length} pending checkout(s).`;
            for (const chatId of chatIds) {
                await sendMessage(chatId, msg, { parse_mode: 'HTML' });
            }
        }

        await logAgentRun({
            agentId: 'cart-recovery-agent',
            status: 'ok',
            provider: 'internal',
            model: 'cart-recovery',
            latencyMs: Date.now() - start,
            meta: { pendingChecked: pendingOrders?.length || 0, nudged: nudgedOrderIds.length, sentOk, nudgedOrderIds },
        });

        return NextResponse.json({ success: true, nudged: nudgedOrderIds.length, sentOk });
    } catch (err) {
        await logAgentRun({
            agentId: 'cart-recovery-agent',
            status: 'error',
            provider: 'internal',
            model: 'cart-recovery',
            latencyMs: Date.now() - start,
            errorMessage: err?.message || 'Cart recovery failed',
        });
        return NextResponse.json({ success: false, error: err?.message || 'Cart recovery failed' }, { status: 500 });
    }
}
