import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

async function getUserFromRequest(request) {
    const authHeader = request.headers.get('Authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.substring(7);
        const supabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
        );
        const { data: { user }, error } = await supabase.auth.getUser(token);
        if (!error && user) return user;
    }

    try {
        const cookieStore = await cookies();
        const supabase = createServerClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
            {
                cookies: {
                    getAll() {
                        return cookieStore.getAll();
                    },
                    setAll() {},
                },
            }
        );
        const { data: { user }, error } = await supabase.auth.getUser();
        if (!error && user) return user;
    } catch {
        // Ignore cookie parsing errors for token-based requests
    }

    return null;
}

const getAdminClient = () =>
    createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );

export async function GET(request) {
    try {
        const user = await getUserFromRequest(request);
        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(request.url);
        const sinceParam = searchParams.get('since');
        let sinceIso = null;
        if (sinceParam) {
            const parsedDate = new Date(sinceParam);
            if (!Number.isNaN(parsedDate.getTime())) {
                sinceIso = parsedDate.toISOString();
            }
        }

        const adminClient = getAdminClient();
        let query = adminClient
            .from('ai_chat_logs')
            .select('id, question, answer, feedback, created_at')
            .order('created_at', { ascending: false })
            .limit(20);

        if (user.email) {
            query = query.or(`user_id.eq.${user.id},user_email.ilike.${user.email}`);
        } else {
            query = query.eq('user_id', user.id);
        }

        if (sinceIso) {
            query = query.gt('created_at', sinceIso);
        }

        const { data: logs, error } = await query;

        if (error) {
            console.error('[chat/history] Failed to fetch ai_chat_logs:', error.message);
            return NextResponse.json({ error: 'Failed to load chat history' }, { status: 500 });
        }

        const chronologicalLogs = (logs || []).slice().reverse();
        const messages = [];

        for (const row of chronologicalLogs) {
            const timestamp = row.created_at || new Date().toISOString();
            if (row.question) {
                messages.push({
                    id: `log-${row.id}-user`,
                    role: 'user',
                    text: row.question,
                    timestamp,
                });
            }
            if (row.answer) {
                messages.push({
                    id: `log-${row.id}-ai`,
                    role: 'ai',
                    text: row.answer,
                    timestamp,
                    logId: row.id,
                    feedback: row.feedback || null,
                    recommendations: [],
                });
            }
        }

        return NextResponse.json({
            success: true,
            messages,
        });
    } catch (error) {
        console.error('[chat/history] Unexpected error:', error);
        return NextResponse.json({ error: 'Failed to load chat history' }, { status: 500 });
    }
}
