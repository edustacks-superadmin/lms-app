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

        const rawIdentifier = (email || '').trim();
        const cleanEmail = rawIdentifier.toLowerCase();
        const cleanPassword = (password || '').trim();

        // 1. Identify member by email, username, or phone number
        let member = null;

        // Check if identifier looks like a phone number
        const isPhoneInput = /^\+?[0-9\s-]{10,15}$/.test(rawIdentifier);
        if (isPhoneInput) {
            const rawDigits = rawIdentifier.replace(/\D/g, '').slice(-10);
            const { data } = await supabaseAdmin
                .from('members')
                .select('id, email, username, password, phone_number, first_name, last_name, display_name, role, auth_user_id, institute_id, is_active, is_blocked')
                .ilike('phone_number', `%${rawDigits}`)
                .maybeSingle();
            member = data;
        }

        if (!member) {
            const { data } = await supabaseAdmin
                .from('members')
                .select('id, email, username, password, phone_number, first_name, last_name, display_name, role, auth_user_id, institute_id, is_active, is_blocked')
                .or(`email.eq.${cleanEmail},username.eq.${cleanEmail}`)
                .maybeSingle();
            member = data;
        }

        if (!member) {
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

        // 2. Validate password
        // Matches member.password OR member.phone_number (normalized to last 10 digits) OR default 'Welcome@123'
        const memberPwd = (member.password || '').trim();
        const memberPhone = (member.phone_number || '').trim();

        const memberPhoneDigits = memberPhone.replace(/\D/g, '');
        const inputDigits = cleanPassword.replace(/\D/g, '');

        const phoneMatches = memberPhoneDigits.length >= 10 && 
                             inputDigits.length >= 10 &&
                             (memberPhoneDigits === inputDigits || memberPhoneDigits.slice(-10) === inputDigits.slice(-10));

        const isDefaultPassword = cleanPassword === 'Welcome@123';

        const passwordMatches = (memberPwd && memberPwd === cleanPassword) || 
                                phoneMatches || 
                                isDefaultPassword;

        if (!passwordMatches) {
            return NextResponse.json(
                { success: false, error: 'Invalid credentials. If this is your first time logging in, try using Welcome@123 or your registered phone number, or use "Forgot Password".' },
                { status: 401 }
            );
        }

        const targetEmail = (member.email || '').trim().toLowerCase();
        if (!targetEmail) {
            return NextResponse.json(
                { success: false, error: 'No email address registered for this member.' },
                { status: 400 }
            );
        }

        // 3. Member validated! Provision or sync auth.users
        let authUserId = member.auth_user_id;

        if (authUserId) {
            // Already has an auth_user_id, sync password in auth.users and members
            await supabaseAdmin.auth.admin.updateUserById(authUserId, {
                password: cleanPassword
            });
            await supabaseAdmin
                .from('members')
                .update({ password: cleanPassword })
                .eq('id', member.id);
        } else {
            // Check if user already exists in auth.users by email
            const { data: existingUsers } = await supabaseAdmin.auth.admin.listUsers();
            const existingAuthUser = existingUsers?.users?.find(
                u => u.email?.toLowerCase() === targetEmail
            );

            if (existingAuthUser) {
                authUserId = existingAuthUser.id;
                await supabaseAdmin.auth.admin.updateUserById(authUserId, {
                    password: cleanPassword,
                    email_confirm: true
                });
            } else {
                // Create user in auth.users
                const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
                    email: targetEmail,
                    password: cleanPassword,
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

            // Link auth_user_id and set password in members table
            await supabaseAdmin
                .from('members')
                .update({
                    auth_user_id: authUserId,
                    password: cleanPassword
                })
                .eq('id', member.id);
        }

        return NextResponse.json({
            success: true,
            email: targetEmail,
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
