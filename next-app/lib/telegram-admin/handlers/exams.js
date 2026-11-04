import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { INSTITUTES } from '../config';
import { sendMessage } from '../client';

export async function handleExams(chatId, instId) {
    const { data: exams, error } = await supabaseAdmin
        .from('exams')
        .select('id, title, is_published, total_marks')
        .eq('institute_id', instId)
        .order('id', { ascending: false })
        .limit(6);

    if (error || !exams || exams.length === 0) {
        return sendMessage(chatId, `📝 No recent exams found for <b>${INSTITUTES[instId]?.name}</b>.`);
    }

    let text = `📝 <b>Active Exams & Tests</b> — <i>${INSTITUTES[instId]?.name}</i>\n━━━━━━━━━━━━━━━━━━━\n`;
    for (const ex of exams) {
        const status = ex.is_published ? '🟢 Published' : '🔒 Draft';
        text += `• <b>${ex.title}</b> (ID: <code>${ex.id}</code>)\n  Status: ${status} | Marks: ${ex.total_marks || 'N/A'}\n\n`;
    }

    return sendMessage(chatId, text);
}
