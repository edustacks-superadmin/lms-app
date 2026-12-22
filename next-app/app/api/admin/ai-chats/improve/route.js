import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/server/auth';
import { supabaseAdmin } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const { isAuthenticated, isAdmin } = await getAuthenticatedUser();
        if (!isAuthenticated || !isAdmin) {
            return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
        }

        const { data, error } = await supabaseAdmin
            .from('ai_chat_improvements')
            .select('source, target_key, improved_at');
        if (error) throw error;

        const webMap = {};
        const botMap = {};
        for (const row of data || []) {
            if (row.source === 'web_chat') webMap[row.target_key] = row.improved_at;
            else if (row.source === 'bot_thread') botMap[row.target_key] = row.improved_at;
        }

        return NextResponse.json({ success: true, webMap, botMap });
    } catch (err) {
        console.error('[AI Chat Improve GET] Error:', err);
        return NextResponse.json({ error: err?.message || 'Failed to load improvements' }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const { isAuthenticated, isAdmin } = await getAuthenticatedUser();
        if (!isAuthenticated || !isAdmin) {
            return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
        }

        const body = await request.json().catch(() => ({}));
        const source = body?.source === 'web_chat' ? 'web_chat' : body?.source === 'bot_thread' ? 'bot_thread' : null;
        const targetKey = String(body?.key || '').trim();
        const improved = Boolean(body?.improved);

        if (!source || !targetKey) {
            return NextResponse.json({ error: 'Invalid source or key' }, { status: 400 });
        }

        if (improved) {
            const { error } = await supabaseAdmin
                .from('ai_chat_improvements')
                .upsert({ source, target_key: targetKey, improved_at: new Date().toISOString() }, { onConflict: 'source,target_key' });
            if (error) throw error;
        } else {
            const { error } = await supabaseAdmin
                .from('ai_chat_improvements')
                .delete()
                .eq('source', source)
                .eq('target_key', targetKey);
            if (error) throw error;
        }

        return NextResponse.json({ success: true, source, key: targetKey, improved });
    } catch (err) {
        console.error('[AI Chat Improve POST] Error:', err);
        return NextResponse.json({ error: err?.message || 'Failed to update improved status' }, { status: 500 });
    }
}
