import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import nodemailer from 'nodemailer';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xalbtjoykovnlbjeddtv.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});

export async function POST(request) {
    try {
        const body = await request.json();
        const { email, origin } = body || {};

        if (!email || typeof email !== 'string') {
            return NextResponse.json(
                { success: false, error: 'Valid email address is required' },
                { status: 400 }
            );
        }

        const cleanEmail = email.trim().toLowerCase();

        // Determine tenant site origin
        let siteOrigin = origin;
        if (!siteOrigin || siteOrigin.includes('localhost')) {
            const referer = request.headers.get('referer') || request.headers.get('origin');
            if (referer && !referer.includes('localhost')) {
                try {
                    const parsed = new URL(referer).origin;
                    if (parsed && parsed !== 'https://edustacks.co.in') {
                        siteOrigin = parsed;
                    }
                } catch (e) {}
            }
        }
        if (!siteOrigin || siteOrigin.includes('localhost')) {
            siteOrigin = 'https://maheshiesacademy.edustacks.co.in';
        }

        const redirectUrl = `${siteOrigin}/reset-password`;

        // 1. Check if member exists in public.members
        const { data: member } = await supabaseAdmin
            .from('members')
            .select('id, first_name, last_name, email, institute_id, auth_user_id')
            .eq('email', cleanEmail)
            .maybeSingle();

        // 2. Generate recovery link
        let recoveryRes = await supabaseAdmin.auth.admin.generateLink({
            type: 'recovery',
            email: cleanEmail,
            options: {
                redirectTo: redirectUrl
            }
        });

        // If member exists in members table but not in auth.users yet (legacy/migrated user), create them now
        if (recoveryRes.error && recoveryRes.error.message?.includes('User not found') && member) {
            const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
                email: cleanEmail,
                email_confirm: true,
                user_metadata: {
                    first_name: member.first_name || '',
                    last_name: member.last_name || '',
                    role: 'student',
                    member_id: member.id,
                    institute_id: member.institute_id || 10
                }
            });

            if (!createError && newUser?.user) {
                // Link auth_user_id in members
                await supabaseAdmin
                    .from('members')
                    .update({ auth_user_id: newUser.user.id })
                    .eq('id', member.id);

                recoveryRes = await supabaseAdmin.auth.admin.generateLink({
                    type: 'recovery',
                    email: cleanEmail,
                    options: {
                        redirectTo: redirectUrl
                    }
                });
            }
        } else if (member && !member.auth_user_id && recoveryRes.data?.user?.id) {
            // Already in auth.users but not linked in members
            await supabaseAdmin
                .from('members')
                .update({ auth_user_id: recoveryRes.data.user.id })
                .eq('id', member.id);
        }

        if (recoveryRes.error) {
            console.error('generateLink error:', recoveryRes.error);
            return NextResponse.json(
                { success: false, error: recoveryRes.error.message || 'Could not generate reset link.' },
                { status: 400 }
            );
        }

        const tokenHash = recoveryRes.data?.properties?.hashed_token;
        const actionLink = recoveryRes.data?.properties?.action_link;

        if (!actionLink && !tokenHash) {
            return NextResponse.json(
                { success: false, error: 'Failed to generate password recovery link' },
                { status: 500 }
            );
        }

        const resetUrl = tokenHash
            ? `${siteOrigin}/reset-password?token_hash=${tokenHash}&type=recovery`
            : actionLink;

        // 3. Fetch Institute Details for Branding & SMTP
        let instituteName = 'Mahesh IES Academy';
        let instituteSmtp = null;

        try {
            const { data: settings } = await supabaseAdmin
                .from('institute_settings')
                .select('*')
                .limit(5);

            if (settings && settings.length > 0) {
                const inst = settings.find(s => s.id === (member?.institute_id || 10)) || settings[0];
                instituteName = inst.name || instituteName;
                instituteSmtp = inst;
            }
        } catch (e) {
            console.warn('Failed to fetch institute settings:', e.message);
        }

        // 4. Configure Email Transporter
        const creds = [
            {
                user: instituteSmtp?.gmail_app_credentials?.smtp_user || instituteSmtp?.smtp_user,
                pass: instituteSmtp?.gmail_app_credentials?.smtp_password || instituteSmtp?.smtp_password,
                from: `${instituteName} <${instituteSmtp?.gmail_app_credentials?.smtp_user || 'maheshiesacademy@gmail.com'}>`
            },
            {
                user: 'maheshmedicoacademy@gmail.com',
                pass: 'gksq hzep boar tcln',
                from: `${instituteName} <maheshmedicoacademy@gmail.com>`
            }
        ].filter(c => c.user && c.pass);

        const emailHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reset Your Password</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f3f4f6; margin: 0; padding: 20px;">
  <div style="max-width: 520px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.05); border: 1px solid #e5e7eb;">
    <div style="background-color: #1e3a8a; padding: 24px; text-align: center; color: white;">
      <h1 style="margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.5px;">${instituteName}</h1>
    </div>
    <div style="padding: 32px 24px;">
      <h2 style="margin-top: 0; font-size: 18px; color: #111827;">Reset Your Password</h2>
      <p style="color: #4b5563; font-size: 14px; line-height: 1.6;">
        Hello${member?.first_name ? ' ' + member.first_name : ''},<br><br>
        We received a request to reset the password for your account (<strong>${cleanEmail}</strong>). Click the button below to choose a new password:
      </p>
      <div style="text-align: center; margin: 32px 0;">
        <a href="${resetUrl}" style="background-color: #2563eb; color: #ffffff; padding: 12px 28px; text-decoration: none; font-size: 14px; font-weight: 600; border-radius: 8px; display: inline-block;">
          Reset Password
        </a>
      </div>
      <p style="color: #6b7280; font-size: 13px; line-height: 1.5;">
        If you did not make this request, you can safely ignore this email. Your password will remain unchanged.
      </p>
      <hr style="border: none; border-top: 1px solid #f3f4f6; margin: 24px 0;" />
      <p style="color: #9ca3af; font-size: 11px; word-break: break-all; margin: 0;">
        If the button doesn't work, copy and paste this link into your browser:<br>
        <a href="${resetUrl}" style="color: #2563eb;">${resetUrl}</a>
      </p>
    </div>
  </div>
</body>
</html>
`;

        let sent = false;
        let lastError = null;

        for (const cred of creds) {
            try {
                const transporter = nodemailer.createTransport({
                    host: 'smtp.gmail.com',
                    port: 465,
                    secure: true,
                    auth: {
                        user: cred.user,
                        pass: cred.pass
                    }
                });

                await transporter.sendMail({
                    from: cred.from,
                    to: cleanEmail,
                    subject: `Reset Your Password - ${instituteName}`,
                    html: emailHtml
                });

                sent = true;
                break;
            } catch (err) {
                console.warn(`SMTP send attempt failed with ${cred.user}:`, err.message);
                lastError = err;
            }
        }

        if (!sent) {
            console.error('All SMTP send attempts failed:', lastError);
            return NextResponse.json(
                { success: false, error: 'Failed to send recovery email. Please contact support.' },
                { status: 500 }
            );
        }

        return NextResponse.json({
            success: true,
            message: 'Password reset link sent to your email.'
        });

    } catch (err) {
        console.error('Forgot password error:', err);
        return NextResponse.json(
            { success: false, error: err.message || 'Internal server error' },
            { status: 500 }
        );
    }
}
