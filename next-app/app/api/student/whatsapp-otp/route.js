import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendWhatsAppMessage } from '@/lib/whatsapp';

export const dynamic = 'force-dynamic';

function normalizePhone(raw) {
    const d = String(raw || '').replace(/\D/g, '');
    if (d.length === 10) return `91${d}`;
    return d;
}

export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const memberId = parseInt(searchParams.get('memberId') || '0', 10);
        const examId = parseInt(searchParams.get('examId') || '0', 10);

        const [memberRes, scholRes] = await Promise.all([
            memberId
                ? supabaseAdmin.from('members').select('id, phone, whatsapp_verified').eq('id', memberId).maybeSingle()
                : Promise.resolve({ data: null }),
            examId
                ? supabaseAdmin.from('scholarship_events').select('id').eq('exam_id', examId).maybeSingle()
                : Promise.resolve({ data: null }),
        ]);

        return NextResponse.json({
            success: true,
            whatsappVerified: Boolean(memberRes.data?.whatsapp_verified),
            phone: memberRes.data?.phone || '',
            requiresWhatsappOtp: Boolean(scholRes.data?.id),
        });
    } catch (err) {
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const body = await req.json();
        const action = body?.action;
        const memberId = parseInt(body?.memberId || '0', 10);
        const digits = normalizePhone(body?.phone);

        if (!memberId) {
            return NextResponse.json({ success: false, error: 'Member ID is required' }, { status: 400 });
        }
        if (digits.length < 10 || digits.length > 15) {
            return NextResponse.json({ success: false, error: 'Enter a valid 10-digit WhatsApp mobile number' }, { status: 400 });
        }

        if (action === 'send') {
            const otp = String(Math.floor(100000 + Math.random() * 900000));
            const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

            const { error: insErr } = await supabaseAdmin.from('whatsapp_otps').insert({
                member_id: memberId,
                phone: digits,
                otp_code: otp,
                verified: false,
                expires_at: expiresAt,
            });
            if (insErr) throw insErr;

            const sendRes = await sendWhatsAppMessage({
                to: `${digits}@c.us`,
                message: `🔐 Your Mahesh IES Academy verification OTP is *${otp}* (valid for 10 mins). Enter this in the app to start your Free Scholarship Test!`,
            });

            if (!sendRes?.success) {
                return NextResponse.json({
                    success: false,
                    error: 'Could not deliver OTP to this WhatsApp number. Please check your number.',
                }, { status: 400 });
            }

            return NextResponse.json({ success: true, message: 'OTP sent to your WhatsApp' });
        }

        if (action === 'verify') {
            const otp = String(body?.otp || '').trim();
            if (!/^\d{6}$/.test(otp)) {
                return NextResponse.json({ success: false, error: 'Enter the 6-digit OTP' }, { status: 400 });
            }

            const nowIso = new Date().toISOString();
            const { data: row } = await supabaseAdmin
                .from('whatsapp_otps')
                .select('id, otp_code, expires_at')
                .eq('member_id', memberId)
                .eq('phone', digits)
                .eq('verified', false)
                .gte('expires_at', nowIso)
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (!row || row.otp_code !== otp) {
                return NextResponse.json({ success: false, error: 'Invalid or expired OTP' }, { status: 400 });
            }

            await Promise.all([
                supabaseAdmin.from('whatsapp_otps').update({ verified: true }).eq('id', row.id),
                supabaseAdmin.from('members').update({ phone: digits, whatsapp_verified: true }).eq('id', memberId),
            ]);

            return NextResponse.json({ success: true, whatsappVerified: true, phone: digits });
        }

        return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 });
    } catch (err) {
        console.error('[WhatsApp OTP API] Error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
