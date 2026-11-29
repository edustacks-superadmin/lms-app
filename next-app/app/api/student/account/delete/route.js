import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * POST /api/student/account/delete
 * Allows a student to permanently delete / deactivate their account in compliance with Apple Guideline 5.1.1(v).
 */
export async function POST(req) {
    try {
        const authHeader = req.headers.get('authorization');
        let authUserId = null;
        let memberEmail = null;

        if (authHeader && authHeader.startsWith('Bearer ')) {
            const token = authHeader.replace('Bearer ', '');
            const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);
            if (!authError && user) {
                authUserId = user.id;
                memberEmail = user.email;
            }
        }

        const body = await req.json().catch(() => ({}));
        const email = memberEmail || body.email;

        if (!email && !authUserId) {
            return NextResponse.json({ success: false, error: 'Unauthorized or missing user identifier' }, { status: 401 });
        }

        // Find member
        let query = supabaseAdmin.from('members').select('id, email, auth_user_id');
        if (authUserId) {
            query = query.eq('auth_user_id', authUserId);
        } else {
            query = query.eq('email', email);
        }
        const { data: member } = await query.maybeSingle();

        if (member) {
            // 1. Remove active sessions
            await supabaseAdmin.from('user_sessions').delete().eq('user_id', member.id);

            // 2. Remove push tokens
            await supabaseAdmin.from('push_tokens').delete().eq('member_id', member.id);

            // 3. Mark member as deleted / anonymized
            await supabaseAdmin.from('members').update({
                is_active: false,
                is_deleted: true,
                display_name: 'Deleted Account',
                first_name: 'Deleted',
                last_name: 'User',
                phone_number: null,
                deleted_at: new Date().toISOString()
            }).eq('id', member.id);
        }

        // 4. Delete Supabase Auth User if available
        if (authUserId) {
            try {
                await supabaseAdmin.auth.admin.deleteUser(authUserId);
            } catch (err) {
                console.warn('Could not delete auth user:', err.message);
            }
        }

        return NextResponse.json({
            success: true,
            message: 'Your account and associated personal data have been successfully deleted.'
        });

    } catch (error) {
        console.error('Account deletion error:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
