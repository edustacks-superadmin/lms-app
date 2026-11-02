import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

// GET: List scheduled daily items
export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const instituteId = parseInt(searchParams.get('instituteId') || '10', 10);
        const type = searchParams.get('type');
        const startDate = searchParams.get('startDate');
        const endDate = searchParams.get('endDate');
        const limit = parseInt(searchParams.get('limit') || '50', 10);

        let query = supabaseAdmin
            .from('daily_scheduled_content')
            .select('*')
            .eq('institute_id', instituteId)
            .order('publish_date', { ascending: false })
            .limit(limit);

        if (type) {
            query = query.eq('type', type);
        }
        if (startDate) {
            query = query.gte('publish_date', startDate);
        }
        if (endDate) {
            query = query.lte('publish_date', endDate);
        }

        const { data, error } = await query;
        if (error) throw error;

        return NextResponse.json({ success: true, items: data || [] });
    } catch (err) {
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

// POST: Schedule or update a daily item
export async function POST(req) {
    try {
        const body = await req.json();
        const { id, publish_date, type, title, summary, content_data, institute_id = 10 } = body;

        if (!publish_date || !type || !title) {
            return NextResponse.json({
                success: false,
                error: 'publish_date, type, and title are required.'
            }, { status: 400 });
        }

        if (id) {
            // Update
            const { data, error } = await supabaseAdmin
                .from('daily_scheduled_content')
                .update({
                    publish_date,
                    type,
                    title,
                    summary: summary || null,
                    content_data: content_data || {},
                    updated_at: new Date().toISOString()
                })
                .eq('id', id)
                .select()
                .single();

            if (error) throw error;
            return NextResponse.json({ success: true, item: data });
        }

        // Upsert by publish_date + type + institute_id (so 1 CA and 1 MCQ per day)
        const { data: existing } = await supabaseAdmin
            .from('daily_scheduled_content')
            .select('id')
            .eq('publish_date', publish_date)
            .eq('type', type)
            .eq('institute_id', institute_id)
            .maybeSingle();

        if (existing) {
            const { data, error } = await supabaseAdmin
                .from('daily_scheduled_content')
                .update({
                    title,
                    summary: summary || null,
                    content_data: content_data || {},
                    updated_at: new Date().toISOString()
                })
                .eq('id', existing.id)
                .select()
                .single();

            if (error) throw error;
            return NextResponse.json({ success: true, item: data, message: 'Existing schedule for date updated.' });
        }

        // Insert new
        const { data, error } = await supabaseAdmin
            .from('daily_scheduled_content')
            .insert([{
                institute_id,
                publish_date,
                type,
                title,
                summary: summary || null,
                content_data: content_data || {},
                is_published: false,
                push_sent: false
            }])
            .select()
            .single();

        if (error) throw error;
        return NextResponse.json({ success: true, item: data });
    } catch (err) {
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

// DELETE: Cancel/delete a scheduled item
export async function DELETE(req) {
    try {
        const { searchParams } = new URL(req.url);
        const id = searchParams.get('id');
        if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

        const { error } = await supabaseAdmin
            .from('daily_scheduled_content')
            .delete()
            .eq('id', id);

        if (error) throw error;
        return NextResponse.json({ success: true });
    } catch (err) {
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
