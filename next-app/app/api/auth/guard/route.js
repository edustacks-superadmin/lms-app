import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isAgentEnabled, logAgentRun } from '@/lib/server/agentTelemetry';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';

export const maxDuration = 30;

const FAKE_PHONE_RX = /^(\d)\1{6,}$|^(1234567890|0123456789|9876543210)$/;
const DISPOSABLE_EMAIL_RX = /@(mailinator\.com|tempmail\.com|yopmail\.com|10minutemail\.com|guerrillamail\.com)$/i;

/**
 * Fake Account & OTP Abuse Guard
 * GET /api/auth/guard
 */
export async function GET(req) {
    const start = Date.now();
    try {
        const cronSecret = req.headers.get('x-cron-secret');
        const expectedSecret = process.env.CRON_SECRET;
        if (expectedSecret && cronSecret !== expectedSecret) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        if (!(await isAgentEnabled('fraud-otp-guard'))) {
            return NextResponse.json({ success: true, skipped: true, reason: 'Agent is paused' });
        }

        const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const { data: recentMembers, error } = await supabaseAdmin
            .from('members')
            .select('id, email, phone, created_at')
            .gte('created_at', since24h)
            .order('id', { ascending: false })
            .limit(200);

        if (error) throw new Error(error.message);

        const suspicious = [];
        for (const m of recentMembers || []) {
            const digits = String(m.phone || '').replace(/\D/g, '');
            const isBadPhone = digits && (digits.length < 10 || FAKE_PHONE_RX.test(digits.slice(-10)));
            const isBadEmail = m.email && DISPOSABLE_EMAIL_RX.test(String(m.email).trim());
            if (isBadPhone || isBadEmail) {
                suspicious.push({ id: m.id, phone: m.phone, email: m.email });
            }
        }

        if (suspicious.length >= 3) {
            const chatIds = await getAdminNotificationChatIds();
            const msg = `🛡️ <b>Fraud & OTP Guard Alert:</b> Detected ${suspicious.length} suspicious signup(s) in the last 24h out of ${recentMembers?.length || 0} new members.`;
            for (const chatId of chatIds) {
                await sendMessage(chatId, msg, { parse_mode: 'HTML' });
            }
        }

        await logAgentRun({
            agentId: 'fraud-otp-guard',
            status: 'ok',
            provider: 'internal',
            model: 'fraud-guard',
            latencyMs: Date.now() - start,
            meta: { checkedSignups: recentMembers?.length || 0, suspiciousCount: suspicious.length },
        });

        return NextResponse.json({
            success: true,
            checkedSignups: recentMembers?.length || 0,
            suspiciousCount: suspicious.length,
        });
    } catch (err) {
        await logAgentRun({
            agentId: 'fraud-otp-guard',
            status: 'error',
            provider: 'internal',
            model: 'fraud-guard',
            latencyMs: Date.now() - start,
            errorMessage: err?.message || 'Fraud guard failed',
        });
        return NextResponse.json({ success: false, error: err?.message || 'Fraud guard failed' }, { status: 500 });
    }
}
