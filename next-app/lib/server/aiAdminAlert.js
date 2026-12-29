import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';

const memoryCooldowns = new Map();

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

export function classifyAiError(errOrMsg) {
    const msg = String(errOrMsg?.message || errOrMsg || '').trim();
    const lower = msg.toLowerCase();

    if (/\b402\b|insufficient.?balance|payment.?required|billing|out of credit|credit.?exhaust/i.test(lower)) {
        return { code: 'BILLING_EXHAUSTED', label: 'Billing / Balance Empty (402)', raw: msg };
    }
    if (/\b429\b|resource_exhausted|quota|rate.?limit|too many requests/i.test(lower)) {
        return { code: 'QUOTA_EXCEEDED', label: 'Quota / Rate Limit Reached (429)', raw: msg };
    }
    if (/\b401\b|\b403\b|api.?key.?not.?valid|invalid.?api.?key|unauthorized|permission_denied/i.test(lower)) {
        return { code: 'AUTH_INVALID', label: 'Invalid or Expired API Key', raw: msg };
    }
    if (/timeout|timed out|\b503\b|\b502\b|\b500\b|high demand|overloaded/i.test(lower)) {
        return { code: 'OUTAGE_OR_TIMEOUT', label: 'Service Busy / Timeout', raw: msg };
    }
    return { code: 'PROVIDER_ERROR', label: 'Provider Error', raw: msg };
}

async function shouldSendAlert(cooldownKey, cooldownMs) {
    const now = Date.now();
    const memLast = memoryCooldowns.get(cooldownKey) || 0;
    if (now - memLast < cooldownMs) return false;

    try {
        const { data } = await supabaseAdmin
            .from('ai_alert_cooldowns')
            .select('last_sent_at')
            .eq('alert_key', cooldownKey)
            .maybeSingle();

        if (data?.last_sent_at) {
            const lastMs = new Date(data.last_sent_at).getTime();
            if (Number.isFinite(lastMs) && now - lastMs < cooldownMs) {
                memoryCooldowns.set(cooldownKey, lastMs);
                return false;
            }
        }

        await supabaseAdmin
            .from('ai_alert_cooldowns')
            .upsert(
                { alert_key: cooldownKey, last_sent_at: new Date(now).toISOString() },
                { onConflict: 'alert_key' }
            );
    } catch {
        // Fallback cleanly to in-memory cooldown if table is unavailable
    }

    memoryCooldowns.set(cooldownKey, now);
    return true;
}

/**
 * Sends a deduplicated Telegram alert to all admin chats when an AI provider
 * hits quota, runs out of balance, or fails during a student chat.
 */
export async function notifyAdminAiIssue({
    source = 'Ask AI',
    failures = [],
    fallbackUsed = null,
    allFailed = false,
    studentLabel = '',
    questionSnippet = '',
    instituteId = 10,
} = {}) {
    try {
        if (!failures || failures.length === 0) return { sent: false, reason: 'no_failures' };

        const classified = failures.map((f) => ({
            provider: f.provider || 'AI',
            ...classifyAiError(f.error),
        }));

        // Only alert on actionable/significant issues (quota, billing, auth, or total outage)
        const hasActionable = allFailed || classified.some((c) =>
            ['BILLING_EXHAUSTED', 'QUOTA_EXCEEDED', 'AUTH_INVALID'].includes(c.code)
        );
        if (!hasActionable) return { sent: false, reason: 'transient_single_error' };

        const cooldownKey = allFailed
            ? `TOTAL_OUTAGE:${source}`
            : `WARN:${classified.map((c) => `${c.provider}:${c.code}`).join('|')}`;
        const cooldownMs = allFailed ? 5 * 60 * 1000 : 15 * 60 * 1000;

        const allowed = await shouldSendAlert(cooldownKey, cooldownMs);
        if (!allowed) return { sent: false, reason: 'cooldown_active' };

        const chatIds = await getAdminNotificationChatIds(instituteId);
        if (!chatIds.length) return { sent: false, reason: 'no_admin_chats' };

        const header = allFailed
            ? '🚨 <b>CRITICAL: Student AI Chat Down!</b>'
            : '⚠️ <b>AI Provider Quota / Billing Alert</b>';

        const failureLines = classified
            .map((c) => `• <b>${escapeHtml(c.provider)}</b>: ${escapeHtml(c.label)}\n  <code>${escapeHtml(c.raw.slice(0, 180))}</code>`)
            .join('\n');

        const statusLine = allFailed
            ? '❌ <b>Impact:</b> All AI providers failed — student saw an error / got no reply.'
            : `✅ <b>Fallback:</b> Auto-switched to <b>${escapeHtml(fallbackUsed || 'backup model')}</b> (student still got a reply).`;

        const studentLine = studentLabel
            ? `\n👤 <b>Student:</b> ${escapeHtml(studentLabel)}`
            : '';
        const questionLine = questionSnippet
            ? `\n💬 <b>Question:</b> "${escapeHtml(String(questionSnippet).slice(0, 120))}"`
            : '';

        const actionLinks = [
            '• <a href="https://platform.deepseek.com/top_up">Top up DeepSeek Balance</a>',
            '• <a href="https://aistudio.google.com/apikey">Check Gemini Quota / Keys</a>',
        ].join('\n');

        const message = [
            header,
            `📍 <b>Source:</b> ${escapeHtml(source)}`,
            '',
            failureLines,
            '',
            statusLine + studentLine + questionLine,
            '',
            '🔧 <b>Quick Action:</b>',
            actionLinks,
        ].join('\n');

        await Promise.allSettled(chatIds.map((id) => sendMessage(id, message)));
        return { sent: true, recipients: chatIds.length };
    } catch (err) {
        console.warn('[AI Admin Alert] Failed to notify:', err?.message);
        return { sent: false, reason: err?.message };
    }
}
