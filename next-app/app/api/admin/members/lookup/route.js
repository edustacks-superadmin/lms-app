import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

export async function POST(request) {
    try {
        const body = await request.json();
        const { memberIds } = body;

        if (!Array.isArray(memberIds) || memberIds.length === 0) {
            return NextResponse.json({ members: {} });
        }

        const validIds = memberIds.map(id => Number(id)).filter(id => !isNaN(id) && id > 0);
        if (validIds.length === 0) {
            return NextResponse.json({ members: {} });
        }

        const { data: members, error } = await supabaseAdmin
            .from('members')
            .select('id, display_name, first_name, last_name, email, username')
            .in('id', validIds);

        if (error) {
            console.error('Error fetching members lookup:', error);
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        const memberMap = {};
        (members || []).forEach(m => {
            const fullName = (m.display_name && m.display_name.trim()) ||
                [m.first_name, m.last_name].filter(Boolean).map(s => s.trim()).filter(Boolean).join(' ') ||
                (m.username && m.username.trim()) ||
                (m.email && m.email.trim()) ||
                'Student';

            memberMap[m.id] = {
                id: m.id,
                full_name: fullName,
                email: m.email || 'N/A',
                username: (m.username && m.username.trim()) || m.email || 'N/A'
            };
        });

        return NextResponse.json({ members: memberMap });
    } catch (err) {
        console.error('Lookup endpoint error:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
