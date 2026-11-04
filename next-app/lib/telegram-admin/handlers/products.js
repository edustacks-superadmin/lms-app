import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { INSTITUTES } from '../config';
import { sendMessage } from '../client';

export async function handleProductSearch(chatId, instId, query, status = 'active') {
    let cleanQ = (query || '').trim();

    // Remove filler keywords
    cleanQ = cleanQ.replace(/\b(all|the|published|active|inactive|products|product|list|show|get)\b/gi, '').trim();

    let dbQuery = supabaseAdmin
        .from('products')
        .select('id, title, price, strikethrough_price, is_active')
        .eq('institute_id', instId);

    if (status === 'active') {
        dbQuery = dbQuery.eq('is_active', true);
    } else if (status === 'inactive') {
        dbQuery = dbQuery.eq('is_active', false);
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

    const { data: products, error } = await dbQuery
        .order('id', { ascending: false })
        .limit(15);

    const statusLabel = status === 'active' ? 'Active / Published ' : status === 'inactive' ? 'Draft / Inactive ' : '';
    const queryLabel = cleanQ ? ` matching "${cleanQ}"` : '';

    if (error || !products || products.length === 0) {
        return sendMessage(chatId, `🛍️ No ${statusLabel.toLowerCase()}products found${queryLabel} in ${INSTITUTES[instId]?.name || 'current institute'}.`);
    }

    let text = `🛍️ <b>${statusLabel}Store Products${queryLabel}</b> — <i>${INSTITUTES[instId]?.name}</i>\n━━━━━━━━━━━━━━━━━━━\n`;
    for (const p of products) {
        const state = p.is_active ? '🟢 Active' : '🔒 Inactive';
        const priceStr = `₹${p.price?.toLocaleString('en-IN') || 0}`;
        const strike = p.strikethrough_price ? ` <s>₹${p.strikethrough_price}</s>` : '';
        text += `• <b>${p.title}</b> (ID: <code>${p.id}</code>)\n  Price: <b>${priceStr}</b>${strike} | ${state}\n\n`;
    }
    text += `━━━━━━━━━━━━━━━━━━━\n<i>Showing ${products.length} product(s) on your storefront</i>`;

    return sendMessage(chatId, text);
}
