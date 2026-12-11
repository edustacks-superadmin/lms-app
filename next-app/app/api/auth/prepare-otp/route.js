import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false,
        },
    }
);

export async function POST(request) {
    try {
        const { email, instituteId } = await request.json();
        const cleanEmail = (email || '').trim().toLowerCase();

        if (!cleanEmail) {
            return NextResponse.json({ success: false, error: 'Email is required' }, { status: 400 });
        }

        let query = supabaseAdmin
            .from('members')
            .select('id, email, auth_user_id, is_active, is_blocked, first_name, last_name, role')
            .ilike('email', cleanEmail);

        if (instituteId) {
            query = query.eq('institute_id', instituteId);
        }

        const { data: member, error: memberError } = await query.maybeSingle();

        if (memberError || !member) {
            return NextResponse.json(
                { success: false, error: 'No registered account found for this email in this institute.' },
                { status: 404 }
            );
        }

        if (member.is_blocked || member.is_active === false) {
            return NextResponse.json(
                { success: false, error: 'Your account is inactive or blocked. Please contact the admin.' },
                { status: 403 }
            );
        }

        // Ensure a corresponding Supabase Auth user exists so signInWithOtp(shouldCreateUser: false) succeeds
        if (!member.auth_user_id) {
            const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
                email: member.email.trim().toLowerCase(),
                email_confirm: true,
                user_metadata: {
                    first_name: member.first_name || '',
                    last_name: member.last_name || '',
                    role: member.role || 'student',
                },
            });

            if (created?.user?.id) {
                await supabaseAdmin
                    .from('members')
                    .update({ auth_user_id: created.user.id })
                    .eq('id', member.id);
            } else if (createErr && !String(createErr.message || '').toLowerCase().includes('already')) {
                console.warn('prepare-otp createUser notice:', createErr.message);
            }
        }

        return NextResponse.json({ success: true, email: member.email.trim().toLowerCase() });
    } catch (err) {
        console.error('prepare-otp error:', err);
        return NextResponse.json(
            { success: false, error: err?.message || 'Failed to prepare OTP login' },
            { status: 500 }
        );
    }
}
