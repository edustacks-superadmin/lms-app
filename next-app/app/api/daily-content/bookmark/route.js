import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const memberId = searchParams.get('memberId');
        const instituteId = parseInt(searchParams.get('instituteId') || '10', 10);

        if (!memberId) {
            return Response.json({ success: false, error: 'memberId is required' }, { status: 400 });
        }

        // Fetch bookmarks with content details
        const { data: bookmarks, error } = await supabaseAdmin
            .from('daily_practice_bookmarks')
            .select(`
                id,
                content_id,
                created_at,
                content:daily_scheduled_content (
                    id,
                    type,
                    title,
                    summary,
                    content_data,
                    publish_date
                )
            `)
            .eq('member_id', Number(memberId))
            .eq('institute_id', instituteId)
            .order('created_at', { ascending: false });

        if (error) {
            console.error('[Bookmarks GET] Error:', error);
            return Response.json({ success: false, error: error.message }, { status: 500 });
        }

        // Map into clean array of saved items
        const savedItems = (bookmarks || [])
            .map(b => ({
                bookmarkId: b.id,
                contentId: b.content_id,
                savedAt: b.created_at,
                ...(b.content || {})
            }))
            .filter(item => item.id);

        return Response.json({
            success: true,
            bookmarks: savedItems
        }, {
            headers: { 'Cache-Control': 'no-store, max-age=0' }
        });
    } catch (err) {
        console.error('[Bookmarks GET] Server error:', err);
        return Response.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const body = await req.json();
        const { contentId, memberId, instituteId = 10, action = 'toggle' } = body;

        if (!contentId || !memberId) {
            return Response.json({ success: false, error: 'contentId and memberId are required' }, { status: 400 });
        }

        const cId = Number(contentId);
        const mId = Number(memberId);

        // Check if already bookmarked
        const { data: existing } = await supabaseAdmin
            .from('daily_practice_bookmarks')
            .select('id')
            .eq('member_id', mId)
            .eq('content_id', cId)
            .maybeSingle();

        let isBookmarked = false;

        if (existing) {
            if (action === 'remove' || action === 'toggle') {
                // Delete
                await supabaseAdmin
                    .from('daily_practice_bookmarks')
                    .delete()
                    .eq('id', existing.id);
                isBookmarked = false;
            } else {
                isBookmarked = true;
            }
        } else {
            if (action === 'add' || action === 'toggle') {
                // Insert
                await supabaseAdmin
                    .from('daily_practice_bookmarks')
                    .insert({
                        content_id: cId,
                        member_id: mId,
                        institute_id: Number(instituteId)
                    });
                isBookmarked = true;
            }
        }

        return Response.json({
            success: true,
            contentId: cId,
            isBookmarked
        });
    } catch (err) {
        console.error('[Bookmarks POST] Server error:', err);
        return Response.json({ success: false, error: err.message }, { status: 500 });
    }
}
