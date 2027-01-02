// Telegram Admin Configuration & Multi-Tenant Context
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
export const TELEGRAM_API = BOT_TOKEN ? `https://api.telegram.org/bot${BOT_TOKEN}` : '';
export const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY || '';

export const INSTITUTES = {
    10: { name: 'Mahesh IES Academy', slug: 'maheshiesacademy', id: 10 },
    13: { name: "It's Time For TNPSC", slug: 'itstimefortnpsc', id: 13 },
};

// In-memory cache for ultra-fast lookup (0ms) backed by Supabase DB persistence
const userInstituteCache = new Map();

export async function getActiveInstitute(chatId) {
    if (userInstituteCache.has(chatId)) {
        return userInstituteCache.get(chatId);
    }
    try {
        const { data, error } = await supabaseAdmin
            .from('admin_preferences')
            .select('active_institute_id')
            .eq('chat_id', chatId)
            .maybeSingle();

        if (data && data.active_institute_id && INSTITUTES[data.active_institute_id]) {
            userInstituteCache.set(chatId, data.active_institute_id);
            return data.active_institute_id;
        }
    } catch (err) {
        console.error('[Config] Failed to fetch admin preference from DB:', err.message);
    }
    return 10; // Default to Mahesh IES Academy
}

export async function setActiveInstitute(chatId, instId) {
    userInstituteCache.set(chatId, instId);
    try {
        await supabaseAdmin
            .from('admin_preferences')
            .upsert({
                chat_id: chatId,
                active_institute_id: instId,
                updated_at: new Date().toISOString()
            }, { onConflict: 'chat_id' });
    } catch (err) {
        console.error('[Config] Failed to persist admin preference to DB:', err.message);
    }
}

// Whitelist of authorized Telegram Chat IDs
export function getAuthorizedChatIds() {
    const raw = process.env.TELEGRAM_ADMIN_CHAT_IDS || '';
    if (!raw.trim()) return [];
    return raw.split(',').map(s => s.trim()).filter(Boolean);
}
