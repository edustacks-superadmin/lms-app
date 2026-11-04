// Telegram Admin Configuration & Multi-Tenant Context

export const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '9068613424:AAETQRtabJCKpEfd-vNY1cqjvzd3wuQDBv8';
export const TELEGRAM_API = `https://api.telegram.org/bot${BOT_TOKEN}`;
export const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY || 'sk-170c8d86a2844112b5305f95b05c9d53';

export const INSTITUTES = {
    10: { name: 'Mahesh IES Academy', slug: 'maheshiesacademy', id: 10 },
    13: { name: "It's Time For TNPSC", slug: 'itstimefortnpsc', id: 13 },
};

// In-memory tenant map (fallback for active institute per chat ID)
const userInstituteMap = new Map();

export function getActiveInstitute(chatId) {
    return userInstituteMap.get(chatId) || 10;
}

export function setActiveInstitute(chatId, instId) {
    userInstituteMap.set(chatId, instId);
}

// Whitelist of authorized Telegram Chat IDs
export function getAuthorizedChatIds() {
    const raw = process.env.TELEGRAM_ADMIN_CHAT_IDS || '';
    if (!raw.trim()) return [];
    return raw.split(',').map(s => s.trim()).filter(Boolean);
}
