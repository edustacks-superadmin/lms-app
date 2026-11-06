import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function DELETE(request) {
    try {
        const { searchParams } = new URL(request.url);
        let attemptId = searchParams.get('attemptId') || searchParams.get('id');

        if (!attemptId) {
            try {
                const body = await request.json();
                attemptId = body?.attemptId || body?.id;
            } catch (e) {
                // Ignore if body is not JSON
            }
        }

        if (!attemptId) {
            return NextResponse.json({ error: 'attemptId is required' }, { status: 400 });
        }

        const aid = parseInt(attemptId);
        if (isNaN(aid)) {
            return NextResponse.json({ error: 'Invalid attemptId' }, { status: 400 });
        }

        if (!supabaseAdmin) {
            return NextResponse.json({ error: 'Service role key not configured' }, { status: 500 });
        }

        // Clean up exam_answers child rows first
        await supabaseAdmin.from('exam_answers').delete().eq('attempt_id', aid);

        const { data, error } = await supabaseAdmin
            .from('exam_attempts')
            .delete()
            .eq('id', aid)
            .select();

        if (error) {
            console.error('Error deleting exam attempt:', error);
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({
            success: true,
            deleted: data,
            message: 'Attempt removed successfully'
        });
    } catch (err) {
        console.error('Delete attempt error:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
