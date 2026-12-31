import { supabaseAdmin } from '@/lib/supabase';

export async function loadTelegramSimContext(telegramUserId) {
    if (!telegramUserId) return { simLead: null, simTurns: [] };
    try {
        const uid = Number(telegramUserId);
        if (!Number.isFinite(uid) || uid <= 0) return { simLead: null, simTurns: [] };
        const [leadRes, msgRes] = await Promise.all([
            supabaseAdmin
                .from('telegram_outreach_leads')
                .select('inferred_exam, pain_point, first_name, category')
                .eq('telegram_user_id', uid)
                .limit(1)
                .maybeSingle(),
            supabaseAdmin
                .from('telegram_outreach_messages')
                .select('role, message, created_at')
                .eq('telegram_user_id', uid)
                .order('created_at', { ascending: false })
                .limit(8),
        ]);
        const simTurns = (msgRes.data || [])
            .reverse()
            .map((r) => ({
                role: r.role === 'assistant' ? 'model' : 'user',
                text: String(r.message || ''),
            }))
            .filter((r) => r.text);
        return { simLead: leadRes.data || null, simTurns };
    } catch {
        return { simLead: null, simTurns: [] };
    }
}

export function mergeHistoryWithSim(botHistory = [], simLead = null, simTurns = []) {
    const merged = [];
    if (simLead?.inferred_exam) {
        merged.push({
            role: 'user',
            text: `[Known student profile from prior Telegram chat: Target Exam = ${simLead.inferred_exam}${simLead.pain_point ? `, Focus = ${simLead.pain_point}` : ''}]`,
        });
        merged.push({
            role: 'model',
            text: `Got it, I will continue helping with ${simLead.inferred_exam} without re-asking basic onboarding questions.`,
        });
    }
    for (const t of simTurns) {
        if (merged.length === 0 && t.role !== 'user') continue;
        if (merged.length > 0 && merged[merged.length - 1].role === t.role) {
            merged[merged.length - 1].text += `\n${t.text}`;
        } else {
            merged.push({ ...t });
        }
    }
    for (const b of botHistory) {
        if (merged.length === 0 && b.role !== 'user') continue;
        if (merged.length > 0 && merged[merged.length - 1].role === b.role) {
            merged[merged.length - 1].text += `\n${b.text}`;
        } else {
            merged.push({ ...b });
        }
    }
    return merged.slice(-16);
}
