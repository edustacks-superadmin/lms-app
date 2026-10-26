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
        const { email, password } = body || {};

        if (!email || !password) {
            return NextResponse.json(
                { success: false, error: 'Email and password are required' },
                { status: 400 }
            );
        }

        const cleanEmail = email.trim().toLowerCase();

        // 1. Check if member exists in public.members
        const { data: member, error: memberErr } = await supabaseAdmin
            .from('members')
            .select('id, email, password, phone_number, first_name, last_name, display_name, role, auth_user_id, institute_id, is_active, is_blocked')
            .eq('email', cleanEmail)
            .maybeSingle();

        if (memberErr || !member) {
            return NextResponse.json(
                { success: false, error: 'Member not found' },
                { status: 404 }
            );
        }

        if (member.is_blocked || member.is_active === false) {
            return NextResponse.json(
                { success: false, error: 'Account is inactive or blocked' },
                { status: 403 }
            );
        }

        // 2. Validate password against members table
        // Matches member.password or member.phone_number
        const passwordMatches = (member.password && member.password === password) ||
                                (member.phone_number && member.phone_number === password);

        if (!passwordMatches) {
            return NextResponse.json(
                { success: false, error: 'Invalid password' },
                { status: 401 }
            );
        }

        // 3. Member password matches! Provision or update auth.users
        let authUserId = member.auth_user_id;

        if (authUserId) {
            // Already has an auth_user_id, update password in auth.users
            const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
                authUserId,
                { password: password }
            );
            if (updateError) {
                console.error('Error updating existing auth user password:', updateError);
            }
        } else {
            // Check if user already exists in auth.users by email
            const { data: existingUsers } = await supabaseAdmin.auth.admin.listUsers();
            const existingAuthUser = existingUsers?.users?.find(
                u => u.email?.toLowerCase() === cleanEmail
            );

            if (existingAuthUser) {
                authUserId = existingAuthUser.id;
                // Update password for existing auth user
                await supabaseAdmin.auth.admin.updateUserById(authUserId, {
                    password: password,
                    email_confirm: true
                });
            } else {
                // Create user in auth.users
                const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
                    email: cleanEmail,
                    password: password,
                    email_confirm: true,
                    user_metadata: {
                        first_name: member.first_name || '',
                        last_name: member.last_name || '',
                        display_name: member.display_name || member.first_name || 'Student',
                        role: member.role || 'student',
                        member_id: member.id,
                        institute_id: member.institute_id || 10
                    }
                });

                if (createError) {
                    console.error('Error creating auth user during migration:', createError);
                    return NextResponse.json(
                        { success: false, error: createError.message },
                        { status: 500 }
                    );
                }

                authUserId = newUser.user.id;
            }

            // Link auth_user_id in members table
            await supabaseAdmin
                .from('members')
                .update({
                    auth_user_id: authUserId,
                    password: password
                })
                .eq('id', member.id);
        }

        return NextResponse.json({
            success: true,
            auth_user_id: authUserId
        });

    } catch (error) {
        console.error('Migrate login route error:', error);
        return NextResponse.json(
            { success: false, error: 'Internal server error' },
            { status: 500 }
        );
    }
}
