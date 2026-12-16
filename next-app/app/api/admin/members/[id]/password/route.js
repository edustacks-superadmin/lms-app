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

async function findAuthUserByEmail(email) {
    if (!email) return null;
    const target = email.trim().toLowerCase();
    for (let page = 1; page <= 50; page++) {
        const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
        if (error) throw error;
        const users = data?.users || [];
        const match = users.find(u => u.email?.toLowerCase() === target);
        if (match) return match;
        if (users.length < 1000) break;
    }
    return null;
}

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

        const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        let memberQuery = supabaseAdmin.from('members').select('*');

        if (isUUID) {
            memberQuery = memberQuery.eq('auth_user_id', id);
        } else {
            const memberId = parseInt(id, 10);
            if (Number.isNaN(memberId)) {
                return NextResponse.json(
                    { success: false, error: 'Invalid member ID' },
                    { status: 400 }
                );
            }
            memberQuery = memberQuery.eq('id', memberId);
        }

        const { data: member, error: memberErr } = await memberQuery.single();

        if (memberErr || !member) {
            return NextResponse.json(
                { success: false, error: 'Member not found' },
                { status: 404 }
            );
        }

        const memberId = member.id;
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
            // Paginate through all auth.users to find existing user by email
            const existing = await findAuthUserByEmail(member.email);

            if (existing) {
                authUserId = existing.id;
                const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(authUserId, { password });
                if (updErr) {
                    console.error('Error updating existing auth password:', updErr);
                    return NextResponse.json({ success: false, error: updErr.message }, { status: 500 });
                }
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
