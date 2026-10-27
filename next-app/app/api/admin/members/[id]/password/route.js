import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getAuthenticatedUser } from '@/lib/server/auth';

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
        const { isAdmin } = await getAuthenticatedUser();
        if (!isAdmin) {
            return NextResponse.json(
                { success: false, error: 'Unauthorized: Admin access required' },
                { status: 403 }
            );
        }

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
                await supabaseAdmin.auth.admin.updateUserById(authUserId, { password });
            } else {
                // Create new auth user
                const { data: newUser, error: createErr } = await supabaseAdmin.auth.admin.createUser({
                    email: member.email,
                    password: password,
                    email_confirm: true,
                    user_metadata: {
                        name: member.display_name || member.first_name || 'Member',
                        institute_id: member.institute_id
                    }
                });

                if (createErr) {
                    console.error('Error creating auth user:', createErr);
                    return NextResponse.json({ success: false, error: createErr.message }, { status: 500 });
                }
                authUserId = newUser.user.id;
            }

            // Link the auth_user_id back to members table
            await supabaseAdmin
                .from('members')
                .update({ auth_user_id: authUserId })
                .eq('id', memberId);
        }

        return NextResponse.json({
            success: true,
            message: 'Password updated successfully'
        });

    } catch (err) {
        console.error('Admin password reset error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
