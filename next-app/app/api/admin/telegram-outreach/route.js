import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const leadId = searchParams.get('leadId');
        const statusFilter = String(searchParams.get('status') || 'all').trim();
        const search = String(searchParams.get('search') || '').trim();

        if (leadId) {
            const { data: msgs, error } = await supabaseAdmin
                .from('telegram_outreach_messages')
                .select('*')
                .eq('lead_id', parseInt(leadId, 10))
                .order('created_at', { ascending: true })
                .limit(100);
            if (error) throw error;
            return NextResponse.json({ success: true, messages: msgs || [] });
        }

        const [accountsRes, groupsRes, leadsAllRes] = await Promise.all([
            supabaseAdmin.from('telegram_outreach_accounts').select('*').order('id', { ascending: true }),
            supabaseAdmin.from('telegram_outreach_groups').select('*').order('id', { ascending: false }),
            supabaseAdmin.from('telegram_outreach_leads').select('status'),
        ]);

        const allStatuses = leadsAllRes.data || [];
        const totalLeads = allStatuses.length;
        const sentCount = allStatuses.filter((l) => l.status === 'sent' || l.status === 'replied').length;
        const repliedCount = allStatuses.filter((l) => l.status === 'replied').length;
        const pendingCount = allStatuses.filter((l) => l.status === 'pending').length;
        const replyRatePct = sentCount > 0 ? Math.round((repliedCount / sentCount) * 100) : 0;

        let leadsQuery = supabaseAdmin
            .from('telegram_outreach_leads')
            .select('*')
            .order('sent_at', { ascending: false, nullsFirst: false })
            .order('priority_score', { ascending: false })
            .order('id', { ascending: true })
            .limit(200);

        if (statusFilter && statusFilter !== 'all') {
            leadsQuery = leadsQuery.eq('status', statusFilter);
        }
        if (search) {
            leadsQuery = leadsQuery.or(
                `first_name.ilike.%${search}%,username.ilike.%${search}%,inferred_exam.ilike.%${search}%,pain_point.ilike.%${search}%`
            );
        }

        const { data: leads, error: leadsErr } = await leadsQuery;
        if (leadsErr) throw leadsErr;

        return NextResponse.json({
            success: true,
            stats: {
                totalLeads,
                sentCount,
                repliedCount,
                pendingCount,
                replyRatePct,
            },
            accounts: accountsRes.data || [],
            groups: groupsRes.data || [],
            leads: leads || [],
        });
    } catch (err) {
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const body = await req.json();
        const groupLink = String(body?.group_link || '').trim();
        const category = String(body?.category || 'General').trim();
        if (!groupLink) {
            return NextResponse.json({ success: false, error: 'Group link or @username is required' }, { status: 400 });
        }

        const { data, error } = await supabaseAdmin
            .from('telegram_outreach_groups')
            .upsert({ group_link: groupLink, category, is_active: true }, { onConflict: 'group_link' })
            .select('*')
            .single();

        if (error) throw error;
        return NextResponse.json({ success: true, group: data });
    } catch (err) {
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function PATCH(req) {
    try {
        const body = await req.json();
        if (body?.type === 'account' && body?.id) {
            const updates = {};
            if (body.status) updates.status = String(body.status);
            if (body.daily_limit !== undefined) updates.daily_limit = Math.max(1, Math.min(30, parseInt(body.daily_limit, 10) || 15));
            const { data, error } = await supabaseAdmin
                .from('telegram_outreach_accounts')
                .update(updates)
                .eq('id', parseInt(body.id, 10))
                .select('*')
                .single();
            if (error) throw error;
            return NextResponse.json({ success: true, account: data });
        }

        if (body?.type === 'group' && body?.id) {
            const { data, error } = await supabaseAdmin
                .from('telegram_outreach_groups')
                .update({ is_active: Boolean(body.is_active) })
                .eq('id', parseInt(body.id, 10))
                .select('*')
                .single();
            if (error) throw error;
            return NextResponse.json({ success: true, group: data });
        }

        return NextResponse.json({ success: false, error: 'Invalid update payload' }, { status: 400 });
    } catch (err) {
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
