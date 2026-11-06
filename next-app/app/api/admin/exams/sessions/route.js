import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function DELETE(request) {
    try {
        const { searchParams } = new URL(request.url);
        let sessionId = searchParams.get('sessionId') || searchParams.get('id');

        if (!sessionId) {
            try {
                const body = await request.json();
                sessionId = body?.sessionId || body?.id;
            } catch (e) {
                // Ignore if body is not JSON
            }
        }

        if (!sessionId) {
            return NextResponse.json({ error: 'sessionId is required' }, { status: 400 });
        }

        const sid = parseInt(sessionId);
        if (isNaN(sid)) {
            return NextResponse.json({ error: 'Invalid sessionId' }, { status: 400 });
        }

        if (!supabaseAdmin) {
            return NextResponse.json({ error: 'Service role key not configured' }, { status: 500 });
        }

        const { data, error } = await supabaseAdmin
            .from('exam_sessions')
            .delete()
            .eq('id', sid)
            .select();

        if (error) {
            console.error('Error deleting exam session:', error);
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({
            success: true,
            deleted: data,
            message: 'Active session ended and removed successfully'
        });
    } catch (err) {
        console.error('Delete session error:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
