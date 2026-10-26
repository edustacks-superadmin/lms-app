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

export async function POST(request, { params }) {
    try {
        const { id } = await params;
        const body = await request.json();
        const { password } = body || {};

        if (!password || password.length < 6) {
            return NextResponse.json(
                { success: false, error: 'Password must be at least 6 characters' },
                { status: 400 }
            );
        }

        const memberId = parseInt(id);
        const { data: member, error: memberErr } = await supabaseAdmin
            .from('members')
            .select('*')
            .eq('id', memberId)
            .single();

        if (memberErr || !member) {
            return NextResponse.json(
                { success: false, error: 'Member not found' },
                { status: 404 }
            );
        }

        let authUserId = member.auth_user_id;

        if (authUserId) {
            const { error: authErr } = await supabaseAdmin.auth.admin.updateUserById(
                authUserId,
                { password }
            );
            if (authErr) {
                console.error('Error updating auth password:', authErr);
                return NextResponse.json({ success: false, error: authErr.message }, { status: 500 });
            }
        } else {
            // Check if user already exists in auth.users by email
            const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
            const existing = listData?.users?.find(u => u.email?.toLowerCase() === member.email?.toLowerCase());

            if (existing) {
                authUserId = existing.id;
                await supabaseAdmin.auth.admin.updateUserById(authUserId, {
                    password,
                    email_confirm: true
                });
            } else {
                const { data: newUser, error: createErr } = await supabaseAdmin.auth.admin.createUser({
                    email: member.email,
                    password,
                    email_confirm: true,
                    user_metadata: {
                        first_name: member.first_name || '',
                        last_name: member.last_name || '',
                        display_name: member.display_name || 'Student',
                        role: member.role || 'student',
                        member_id: member.id,
                        institute_id: member.institute_id || 10
                    }
                });

                if (createErr) {
                    return NextResponse.json({ success: false, error: createErr.message }, { status: 500 });
                }
                authUserId = newUser.user.id;
            }
        }

        // Update members table with new password and auth_user_id
        await supabaseAdmin
            .from('members')
            .update({
                password,
                auth_user_id: authUserId,
                updated_at: new Date().toISOString()
            })
            .eq('id', memberId);

        return NextResponse.json({ success: true, auth_user_id: authUserId });
    } catch (error) {
        console.error('Password API error:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
