import { NextResponse } from 'next/server';
import { sendEmail } from '@/lib/emailHelper';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { supabaseAdmin } from '@/lib/supabase';

export const runtime = 'nodejs';

export async function POST(req) {
    try {
        const { email, first_name, last_name, phone_number, institute_name, login_url } = await req.json();

        if (!email) {
            return NextResponse.json({ success: false, error: 'Email is required' }, { status: 400 });
        }

        const fullName = [first_name, last_name].filter(Boolean).join(' ') || 'Student';
        const dashboardUrl = login_url || `${process.env.NEXT_PUBLIC_APP_URL || 'https://maheshiesacademy.edustacks.co.in'}/student/dashboard`;
        const academyName = institute_name || 'Mahesh IES Academy';

        // 1. Send Welcome Email
        let emailResult = { success: true };
        try {
            emailResult = await sendEmail({
                to: email,
                instituteId: 10,
                templateName: 'Welcome Email',
                variables: {
                    '{{student_name}}': fullName,
                    '{{username}}': email,
                    '{{email}}': email,
                    '{{login_link}}': dashboardUrl,
                    '{{institute_name}}': academyName
                },
                subject: `Welcome to ${academyName}!`,
                html: `
                    <div style="font-family: Arial, sans-serif;">
                        <h2>Welcome, ${fullName}!</h2>
                        <p>Thank you for registering. Your student account has been created.</p>
                        <p><a href="${dashboardUrl}">Log in to your Student Dashboard</a></p>
                    </div>
                `
            });
        } catch (emailErr) {
            console.error('[Welcome API] Error sending welcome email:', emailErr);
        }

        // 2. Send Automated WhatsApp Welcome Message
        try {
            let recipientPhone = phone_number;
            let recipientName = fullName;

            // If phone wasn't passed in body, lookup from members table
            if (!recipientPhone) {
                const { data: member } = await supabaseAdmin
                    .from('members')
                    .select('phone_number, display_name, first_name, custom_data')
                    .eq('email', email)
                    .maybeSingle();

                recipientPhone = member?.phone_number || member?.custom_data?.phone_number;
                if (member?.display_name) recipientName = member.display_name;
            }

            if (recipientPhone) {
                const waMessage = `👋 *Welcome to ${academyName}!*

Dear *${recipientName}*,

We are thrilled to welcome you to our official learning platform! 🎓

Here is what you can do right now:
✅ Access high-yield video lectures & study materials
✅ Practice unit-wise & full-length mock test series
✅ Track your test scores and performance analytics

🔑 *Your Student Portal:*
${dashboardUrl}

Need assistance? Reply directly to this WhatsApp message.

We wish you the very best in your preparation journey! 🚀`;

                await sendWhatsAppMessage({
                    to: recipientPhone,
                    message: waMessage
                });
            } else {
                console.log(`[Welcome API] No phone number available for ${email}, skipping WhatsApp.`);
            }
        } catch (waErr) {
            console.error('[Welcome API] Error sending welcome WhatsApp:', waErr);
        }

        return NextResponse.json({ success: true });

    } catch (error) {
        console.error('[Welcome API] Unhandled error:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
