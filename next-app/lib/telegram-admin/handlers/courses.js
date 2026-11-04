import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { INSTITUTES } from '../config';
import { sendMessage } from '../client';

export async function handleCourseSearch(chatId, instId, query) {
    const cleanQ = (query || '').trim();
    if (!cleanQ) {
        const { data: courses, error } = await supabaseAdmin
            .from('courses')
            .select('id, title, is_public')
            .eq('institute_id', instId)
            .order('id', { ascending: false })
            .limit(10);

        if (error || !courses || courses.length === 0) {
            return sendMessage(chatId, `📖 No courses found in ${INSTITUTES[instId]?.name}.`);
        }

        let text = `📖 <b>Recent Courses</b> — <i>${INSTITUTES[instId]?.name}</i>\n━━━━━━━━━━━━━━━━━━━\n`;
        for (const c of courses) {
            const status = c.is_public ? '🟢 Public' : '🔒 Private';
            text += `• <b>${c.title}</b> (ID: <code>${c.id}</code>)\n  Status: ${status}\n\n`;
        }
        return sendMessage(chatId, text);
    }

    const words = cleanQ.split(/\s+/).map(w => w.replace(/[^a-zA-Z0-9-]/g, '').toLowerCase()).filter(Boolean);

    let dbQuery = supabaseAdmin
        .from('courses')
        .select('id, title, is_public')
        .eq('institute_id', instId);

    for (const w of words) {
        if (w === 'enotes' || w === 'enote' || w === 'notes' || w === 'e-notes' || w === 'e-note') {
            dbQuery = dbQuery.or('title.ilike.%enote%,title.ilike.%e-note%,title.ilike.%note%');
        } else if (w !== 'courses' && w !== 'course') {
            const root = w.endsWith('s') && w.length > 4 ? w.slice(0, -1) : w;
            dbQuery = dbQuery.ilike('title', `%${root}%`);
        }
    }

    const { data: courses, error } = await dbQuery
        .order('id', { ascending: false })
        .limit(15);

    if (error || !courses || courses.length === 0) {
        return sendMessage(chatId, `🔍 No courses found matching "<b>${cleanQ}</b>" in ${INSTITUTES[instId]?.name || 'current institute'}.`);
    }

    let text = `📖 <b>Courses Matching "${cleanQ}"</b> — <i>${INSTITUTES[instId]?.name}</i>\n━━━━━━━━━━━━━━━━━━━\n`;
    for (const c of courses) {
        const status = c.is_public ? '🟢 Public' : '🔒 Private';
        text += `• <b>${c.title}</b> (ID: <code>${c.id}</code>)\n  Status: ${status}\n\n`;
    }
    text += `━━━━━━━━━━━━━━━━━━━\n<i>Showing ${courses.length} course(s)</i>`;

    return sendMessage(chatId, text);
}
