import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { INSTITUTES, getAuthorizedChatIds } from './config';
import { sendMessage } from './client';

/**
 * Fetches all authorized Telegram chat IDs for receiving real-time order alerts.
 * Combines chat IDs from:
 * 1. TELEGRAM_ADMIN_CHAT_IDS environment variable
 * 2. Active admin chats stored in `admin_preferences` table in Supabase
 */
export async function getAdminNotificationChatIds(instituteId = 10) {
    const chatIds = new Set();

    // 1. Chat IDs from environment variable
    try {
        const envIds = getAuthorizedChatIds();
        for (const id of envIds) {
            if (id) chatIds.add(String(id).trim());
        }
    } catch (e) {
        console.warn('[Telegram Notifier] Error reading env chat IDs:', e.message);
    }

    // 2. Chat IDs from admin_preferences table in DB
    try {
        const { data: dbAdmins, error } = await supabaseAdmin
            .from('admin_preferences')
            .select('chat_id')
            .or(`active_institute_id.eq.${instituteId},active_institute_id.is.null`);

        if (!error && Array.isArray(dbAdmins)) {
            for (const admin of dbAdmins) {
                if (admin.chat_id) {
                    chatIds.add(String(admin.chat_id).trim());
                }
            }
        }
    } catch (e) {
        console.warn('[Telegram Notifier] Error reading db chat IDs:', e.message);
    }

    return Array.from(chatIds);
}

/**
 * Sends a real-time order alert to all admin Telegram chats.
 *
 * @param {Object} params
 * @param {string|number} params.orderId - Database Order ID (e.g. 113) or custom ID
 * @param {number|string} params.amount - Order amount (e.g. 199)
 * @param {string} [params.productName] - Title of the course / product purchased
 * @param {string} [params.userEmail] - Email of the student
 * @param {string} [params.userName] - Full name of the student
 * @param {string} [params.userPhone] - Phone number of the student
 * @param {string} [params.paymentMethod] - e.g. "Razorpay", "Wallet", "UPI QR", "Cash"
 * @param {number} [params.instituteId=10] - Institute ID (defaults to 10 for Mahesh IES Academy)
 */
export async function notifyTelegramNewOrder({
    orderId,
    amount,
    productName = 'Course / Test Series',
    userEmail = 'N/A',
    userName = '',
    userPhone = '',
    paymentMethod = 'Online',
    instituteId = 10
}) {
    try {
        const instId = parseInt(instituteId, 10) || 10;
        const instName = INSTITUTES[instId]?.name || 'Mahesh IES Academy';

        const chatIds = await getAdminNotificationChatIds(instId);

        if (!chatIds || chatIds.length === 0) {
            console.log(`[Telegram Notifier] No admin chat IDs registered for institute ${instId}. Notification skipped.`);
            return;
        }

        const formattedOrderId = String(orderId).startsWith('MAHESH')
            ? String(orderId)
            : `MAHESH${orderId}`;

        const formattedAmount = Number(amount || 0).toLocaleString('en-IN', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });

        const dateStr = new Date().toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata',
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
        });

        const messageLines = [
            `🎉 <b>New Order Received!</b>`,
            `━━━━━━━━━━━━━━━━━━━`,
            `📦 <b>Product:</b> ${escapeHtml(productName)}`,
            `💰 <b>Amount:</b> <b>₹${formattedAmount}</b>`,
            `💳 <b>Payment:</b> ${escapeHtml(paymentMethod)}`,
            `🆔 <b>Order ID:</b> <code>${escapeHtml(formattedOrderId)}</code>`,
            ``,
            `👤 <b>Student Details:</b>`,
            userName ? `• <b>Name:</b> ${escapeHtml(userName)}` : null,
            userEmail ? `• <b>Email:</b> <code>${escapeHtml(userEmail)}</code>` : null,
            userPhone ? `• <b>Phone:</b> <code>${escapeHtml(userPhone)}</code>` : null,
            ``,
            `📅 <b>Date:</b> ${dateStr}`,
            `🏛 <b>Institute:</b> <i>${escapeHtml(instName)}</i>`
        ].filter(Boolean);

        const text = messageLines.join('\n');

        const promises = chatIds.map(chatId =>
            sendMessage(chatId, text).catch(err => {
                console.error(`[Telegram Notifier] Failed to send order alert to chat ${chatId}:`, err.message);
            })
        );

        await Promise.all(promises);
        console.log(`[Telegram Notifier] Sent order alert for ${formattedOrderId} to ${chatIds.length} admin chat(s).`);
    } catch (err) {
        console.error('[Telegram Notifier] Unexpected error sending order alert:', err);
    }
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}
