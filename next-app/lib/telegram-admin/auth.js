import { getAuthorizedChatIds } from './config';
import { sendMessage } from './client';

export async function checkAuthorization(chatId) {
    const authorizedIds = getAuthorizedChatIds();

    // If whitelist is configured, strictly enforce it
    if (authorizedIds.length > 0) {
        const isAllowed = authorizedIds.includes(String(chatId));
        if (!isAllowed) {
            await sendMessage(
                chatId,
                `⛔ <b>Access Restricted</b>\n━━━━━━━━━━━━━━━━━━━\nThis admin bot is private to authorized institute directors.\n\nYour Telegram Chat ID: <code>${chatId}</code>\n\nPlease add this ID to <code>TELEGRAM_ADMIN_CHAT_IDS</code> in Coolify to grant access.`
            );
            return false;
        }
        return true;
    }

    // If no whitelist is configured yet, allow the interaction
    return true;
}
