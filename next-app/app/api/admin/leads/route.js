import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const search = String(searchParams.get('search') || '').trim();
        const status = String(searchParams.get('status') || 'all').trim();

        let q = supabaseAdmin
            .from('seo_leads')
            .select('*')
            .order('updated_at', { ascending: false })
            .limit(300);

        if (status && status !== 'all') {
            q = q.eq('status', status);
        }
        if (search) {
            q = q.or(`name.ilike.%${search}%,phone.ilike.%${search}%,subject_name.ilike.%${search}%,target_exam.ilike.%${search}%`);
        }

        const { data, error } = await q;
        if (error) throw error;

        return NextResponse.json({ success: true, leads: data || [] });
    } catch (err) {
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function PATCH(req) {
    try {
        const body = await req.json();
        const id = parseInt(body?.id, 10);
        if (!id) return NextResponse.json({ success: false, error: 'Lead ID required' }, { status: 400 });

        const updates = { updated_at: new Date().toISOString() };
        if (body.status) updates.status = String(body.status);
        if (body.notes !== undefined) updates.notes = String(body.notes || '');

        const { data, error } = await supabaseAdmin
            .from('seo_leads')
            .update(updates)
            .eq('id', id)
            .select('*')
            .single();

        if (error) throw error;
        return NextResponse.json({ success: true, lead: data });
    } catch (err) {
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
