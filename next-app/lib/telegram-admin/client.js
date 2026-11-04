import { TELEGRAM_API, INSTITUTES } from './config';

export async function sendTelegram(method, payload) {
    try {
        const res = await fetch(`${TELEGRAM_API}/${method}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!data.ok) {
            console.error(`[Telegram API Error ${method}]:`, data.description);
        }
        return data;
    } catch (err) {
        console.error(`[Telegram Fetch Error ${method}]:`, err.message);
        return { ok: false, error: err.message };
    }
}

export async function sendMessage(chatId, text, extra = {}) {
    return sendTelegram('sendMessage', {
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        ...extra,
    });
}

export async function answerCallback(callbackQueryId, text = '') {
    return sendTelegram('answerCallbackQuery', {
        callback_query_id: callbackQueryId,
        text,
    });
}

export function getMainKeyboard(activeInstId) {
    const instName = INSTITUTES[activeInstId]?.name || 'IES Academy';
    return {
        keyboard: [
            [{ text: "📊 Today's Revenue" }, { text: '👥 Recent Students' }],
            [{ text: '🛍️ Store Products' }, { text: '📖 Courses' }],
            [{ text: '📚 Batches' }, { text: '📝 Active Exams' }],
            [{ text: `🏛 ${instName} (Switch)` }, { text: 'ℹ️ Help & Commands' }]
        ],
        resize_keyboard: true,
        is_persistent: true,
    };
}
