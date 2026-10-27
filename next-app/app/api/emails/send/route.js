import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { supabase } from '@/lib/supabase';
import { getAuthenticatedUser } from '@/lib/server/auth';

export async function POST(req) {
    try {
        const { isAdmin } = await getAuthenticatedUser();
        if (!isAdmin) {
            return NextResponse.json({ success: false, error: 'Unauthorized: Admin access required' }, { status: 403 });
        }

        const { to, subject, html, text } = await req.json();

        if (!to || !subject || (!html && !text)) {
            return NextResponse.json({ success: false, error: 'Missing required email fields (to, subject, html/text)' }, { status: 400 });
        }

        // Basic recipient format validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(to)) {
            return NextResponse.json({ success: false, error: 'Invalid recipient email format' }, { status: 400 });
        }

        // 1. Fetch SMTP Settings from Database
        const { data: settings, error: settingsError } = await supabase
            .from('institute_settings')
            .select('smtp_host, smtp_port, smtp_user, smtp_password, smtp_from_email, gmail_app_credentials')
            .limit(1)
            .single();

        if (settingsError || !settings) {
            console.error("Failed to fetch SMTP settings:", settingsError);
            return NextResponse.json({ success: false, error: 'SMTP settings not found' }, { status: 500 });
        }

        const { smtp_host, smtp_port, smtp_user: legacyUser, smtp_password: legacyPassword, smtp_from_email, gmail_app_credentials } = settings;

        const smtpUser = gmail_app_credentials?.smtp_user || legacyUser;
        const smtpPassword = gmail_app_credentials?.smtp_password || legacyPassword;

        if (!smtpUser || !smtpPassword) {
            return NextResponse.json({ success: false, error: 'SMTP credentials not configured' }, { status: 400 });
        }

        // 2. Configure Transporter
        const transporter = nodemailer.createTransport({
            host: smtp_host || 'smtp.gmail.com',
            port: smtp_port || 465,
            secure: (smtp_port || 465) === 465,
            auth: {
                user: smtpUser,
                pass: smtpPassword,
            },
        });

        // 3. Send Email
        const info = await transporter.sendMail({
            from: smtp_from_email || smtpUser,
            to,
            subject,
            text,
            html,
        });

        console.log("Email sent:", info.messageId);
        return NextResponse.json({ success: true, messageId: info.messageId });

    } catch (error) {
        console.error("Error sending email:", error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
