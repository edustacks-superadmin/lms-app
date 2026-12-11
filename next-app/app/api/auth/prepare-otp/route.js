import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import nodemailer from 'nodemailer';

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
            .select('id, email, auth_user_id, is_active, is_blocked, first_name, last_name, role, institute_id')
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

        const memberEmail = member.email.trim().toLowerCase();

        // Ensure a corresponding Supabase Auth user exists
        if (!member.auth_user_id) {
            const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
                email: memberEmail,
                email_confirm: true,
                user_metadata: {
                    first_name: member.first_name || '',
                    last_name: member.last_name || '',
                    role: member.role || 'student',
                    member_id: member.id,
                    institute_id: member.institute_id || instituteId || 10,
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

        // Generate 6-digit OTP via Supabase Admin generateLink (bypasses Supabase built-in email rate limit)
        const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
            type: 'magiclink',
            email: memberEmail,
        });

        if (linkErr) {
            throw new Error(linkErr.message || 'Could not generate login code.');
        }

        const otpCode = linkData?.properties?.email_otp;
        if (!otpCode) {
            throw new Error('Login OTP was not returned by auth server.');
        }

        // Fetch institute SMTP settings (same pattern as forgot-password)
        let instituteName = 'Mahesh IES Academy';
        let instituteSmtp = null;
        try {
            const { data: inst } = await supabaseAdmin
                .from('institute_settings')
                .select('*')
                .eq('id', member.institute_id || instituteId || 10)
                .maybeSingle();
            if (inst) {
                instituteName = inst.name || instituteName;
                instituteSmtp = inst;
            }
        } catch (e) {
            console.warn('Institute settings fetch notice:', e.message);
        }

        const creds = [
            {
                user: instituteSmtp?.gmail_app_credentials?.smtp_user || instituteSmtp?.smtp_user,
                pass: instituteSmtp?.gmail_app_credentials?.smtp_password || instituteSmtp?.smtp_password,
                from: `${instituteName} <${instituteSmtp?.gmail_app_credentials?.smtp_user || 'maheshiesacademy@gmail.com'}>`,
            },
            {
                user: 'maheshmedicoacademy@gmail.com',
                pass: 'gksq hzep boar tcln',
                from: `${instituteName} <maheshmedicoacademy@gmail.com>`,
            },
        ].filter(c => c.user && c.pass);

        let sent = false;
        let lastErr = null;
        for (const cred of creds) {
            try {
                const transporter = nodemailer.createTransport({
                    service: 'gmail',
                    auth: { user: cred.user, pass: cred.pass },
                });
                await transporter.sendMail({
                    from: cred.from,
                    to: memberEmail,
                    subject: `Your ${instituteName} Login Code: ${otpCode}`,
                    html: `
<!DOCTYPE html>
<html>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; background:#f3f4f6; margin:0; padding:20px;">
  <div style="max-width:480px; margin:0 auto; background:#ffffff; border-radius:12px; overflow:hidden; border:1px solid #e5e7eb;">
    <div style="background:#1e3a8a; padding:20px; text-align:center; color:#ffffff;">
      <h1 style="margin:0; font-size:18px;">${instituteName}</h1>
    </div>
    <div style="padding:28px 24px; text-align:center;">
      <p style="margin:0 0 12px; color:#374151; font-size:14px;">
        Hello${member.first_name ? ' ' + member.first_name : ''}, use this 6-digit code to sign in without a password:
      </p>
      <div style="margin:20px auto; display:inline-block; padding:14px 28px; background:#eff6ff; border:2px solid #2563eb; border-radius:10px; font-size:28px; font-weight:700; letter-spacing:8px; color:#1e3a8a; font-family:monospace;">
        ${otpCode}
      </div>
      <p style="margin:12px 0 0; color:#6b7280; font-size:12px;">
        This code expires shortly. If you didn't request this, you can safely ignore this email.
      </p>
    </div>
  </div>
</body>
</html>`,
                });
                sent = true;
                break;
            } catch (mailErr) {
                lastErr = mailErr;
            }
        }

        if (!sent) {
            throw new Error(lastErr?.message || 'Failed to send OTP email via SMTP.');
        }

        return NextResponse.json({ success: true, email: memberEmail });
    } catch (err) {
        console.error('prepare-otp error:', err);
        return NextResponse.json(
            { success: false, error: err?.message || 'Failed to send login code' },
            { status: 500 }
        );
    }
}
