import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { INSTITUTES } from '../config';
import { sendMessage } from '../client';

export async function handleCourseSearch(chatId, instId, query, visibility = 'all') {
    let cleanQ = (query || '').trim();

    // Detect visibility filters in query
    let effectiveVis = visibility || 'all';
    const lower = cleanQ.toLowerCase();

    if (lower.includes('public')) {
        effectiveVis = 'public';
        cleanQ = cleanQ.replace(/\bpublic\b|\baccessed\b/gi, '').trim();
    } else if (lower.includes('private')) {
        effectiveVis = 'private';
        cleanQ = cleanQ.replace(/\bprivate\b/gi, '').trim();
    }

    // Strip generic filler words
    cleanQ = cleanQ.replace(/\b(all|courses|course|list|show|get)\b/gi, '').trim();

    let dbQuery = supabaseAdmin
        .from('courses')
        .select('id, title, is_public')
        .eq('institute_id', instId);

    if (effectiveVis === 'public') {
        dbQuery = dbQuery.eq('is_public', true);
    } else if (effectiveVis === 'private') {
        dbQuery = dbQuery.eq('is_public', false);
    }

    if (cleanQ) {
        const words = cleanQ.split(/\s+/).map(w => w.replace(/[^a-zA-Z0-9-]/g, '').toLowerCase()).filter(Boolean);

        for (const w of words) {
            if (w === 'enotes' || w === 'enote' || w === 'notes' || w === 'e-notes' || w === 'e-note') {
                dbQuery = dbQuery.or('title.ilike.%enote%,title.ilike.%e-note%,title.ilike.%note%');
            } else {
                const root = w.endsWith('s') && w.length > 4 ? w.slice(0, -1) : w;
                dbQuery = dbQuery.ilike('title', `%${root}%`);
            }
        }
    }

    const { data: courses, error } = await dbQuery
        .order('id', { ascending: false })
        .limit(20);

    const filterLabel = effectiveVis === 'public' ? 'Public ' : effectiveVis === 'private' ? 'Private ' : '';
    const queryLabel = cleanQ ? ` matching "${cleanQ}"` : '';

    if (error || !courses || courses.length === 0) {
        return sendMessage(chatId, `🔍 No ${filterLabel.toLowerCase()}courses found${queryLabel} in ${INSTITUTES[instId]?.name || 'current institute'}.`);
    }

    let text = `📖 <b>${filterLabel}Courses${queryLabel}</b> — <i>${INSTITUTES[instId]?.name}</i>\n━━━━━━━━━━━━━━━━━━━\n`;
    for (const c of courses) {
        const status = c.is_public ? '🟢 Public' : '🔒 Private';
        text += `• <b>${c.title}</b> (ID: <code>${c.id}</code>)\n  Status: ${status}\n\n`;
    }
    text += `━━━━━━━━━━━━━━━━━━━\n<i>Showing ${courses.length} course(s)</i>`;

    return sendMessage(chatId, text);
}
