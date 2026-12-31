import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendWhatsAppMessage } from '@/lib/whatsapp';

export const dynamic = 'force-dynamic';

const OTP_SECRET =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXTAUTH_SECRET ||
    'edustacks-free-material-otp-secret';

const EXAM_STORE_LINKS = {
    'TNPSC AE / JDO': 'https://maheshiesacademy.edustacks.co.in/store?search=TNPSC',
    'GATE Civil': 'https://maheshiesacademy.edustacks.co.in/store?search=GATE',
    'SSC-JE / RRB JE': 'https://maheshiesacademy.edustacks.co.in/store?search=SSC',
    'TNPSC Group 4 / GS': 'https://maheshiesacademy.edustacks.co.in/store/product/84',
    'EEE / Mechanical': 'https://maheshiesacademy.edustacks.co.in/store',
};

function normalizePhone(raw) {
    const d = String(raw || '').replace(/\D/g, '');
    if (d.length === 10) return `91${d}`;
    return d;
}

function signOtpPayload(phone, otp, exp) {
    const data = `${phone}|${otp}|${exp}`;
    const sig = crypto.createHmac('sha256', OTP_SECRET).update(data).digest('hex');
    return Buffer.from(`${data}|${sig}`).toString('base64url');
}

function verifyOtpToken(token, phone, otp) {
    try {
        const decoded = Buffer.from(String(token || ''), 'base64url').toString('utf8');
        const [tPhone, tOtp, tExp, tSig] = decoded.split('|');
        if (!tPhone || !tOtp || !tExp || !tSig) return false;
        if (tPhone !== phone || tOtp !== otp) return false;
        if (Date.now() > Number(tExp)) return false;
        const expectedSig = crypto
            .createHmac('sha256', OTP_SECRET)
            .update(`${tPhone}|${tOtp}|${tExp}`)
            .digest('hex');
        return crypto.timingSafeEqual(Buffer.from(tSig), Buffer.from(expectedSig));
    } catch {
        return false;
    }
}

async function notifyAdminTelegram(lead) {
    try {
        let botToken = process.env.TELEGRAM_ADMIN_BOT_TOKEN || '';
        let chatId = process.env.TELEGRAM_ADMIN_CHAT_ID || '';

        if (!botToken || !chatId) {
            const { data } = await supabaseAdmin
                .from('institute_settings')
                .select('admin_dashboard_config')
                .eq('institute_id', lead.instituteId)
                .maybeSingle();
            const tg = data?.admin_dashboard_config?.telegram_config || {};
            botToken = botToken || tg.bot_token || '';
            chatId = chatId || tg.admin_chat_id || '';
        }

        if (!botToken || !chatId) return;

        const text =
            `🔔 <b>New Verified Study Material Lead!</b>\n\n` +
            `👤 <b>Name:</b> ${lead.name}\n` +
            `📱 <b>WhatsApp:</b> +${lead.phone}\n` +
            `🎯 <b>Target Exam:</b> ${lead.targetExam}\n` +
            `📄 <b>Material:</b> ${lead.materialTitle}\n` +
            `🔗 <b>Source:</b> ${lead.utmSource || 'direct'}`;

        await fetch(`https://api.telegram.org/bot${botToken.trim()}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' }),
        });
    } catch (e) {
        console.warn('[FreeMaterial Lead TG Warn]:', e.message);
    }
}

async function saveLeadRecord(lead) {
    try {
        const { data } = await supabaseAdmin
            .from('institute_settings')
            .select('admin_dashboard_config')
            .eq('institute_id', lead.instituteId)
            .maybeSingle();

        const dash = data?.admin_dashboard_config || {};
        const leads = Array.isArray(dash.free_material_leads) ? dash.free_material_leads : [];
        leads.push({
            name: lead.name,
            phone: lead.phone,
            target_exam: lead.targetExam,
            material_id: lead.materialId,
            material_title: lead.materialTitle,
            utm_source: lead.utmSource || 'direct',
            verified_at: new Date().toISOString(),
        });
        dash.free_material_leads = leads.slice(-2000);

        await supabaseAdmin
            .from('institute_settings')
            .update({ admin_dashboard_config: dash })
            .eq('institute_id', lead.instituteId);
    } catch (e) {
        console.warn('[FreeMaterial Lead Save Warn]:', e.message);
    }
}

export async function POST(req) {
    try {
        const body = await req.json();
        const action = body?.action;
        const instituteId = parseInt(body?.instituteId || '10', 10);
        const name = String(body?.name || '').trim();
        const digits = normalizePhone(body?.phone);
        const targetExam = String(body?.targetExam || 'TNPSC AE / JDO').trim();
        const materialId = parseInt(body?.materialId || '0', 10);
        const utmSource = String(body?.utmSource || 'direct').trim();

        if (!name || name.length < 2) {
            return NextResponse.json({ success: false, error: 'Please enter your full name' }, { status: 400 });
        }
        if (digits.length < 10 || digits.length > 15) {
            return NextResponse.json({ success: false, error: 'Enter a valid 10-digit WhatsApp mobile number' }, { status: 400 });
        }

        if (action === 'send_otp') {
            const otp = String(Math.floor(100000 + Math.random() * 900000));
            const exp = Date.now() + 10 * 60 * 1000;
            const otpToken = signOtpPayload(digits, otp, exp);

            const sendRes = await sendWhatsAppMessage({
                to: `${digits}@c.us`,
                message:
                    `🔐 Hi ${name}! Your *Mahesh IES Academy* Free Study Material OTP is *${otp}* (valid for 10 mins).\n\n` +
                    `Enter this OTP on the page to unlock your PDF download!`,
            });

            if (!sendRes?.success) {
                return NextResponse.json({
                    success: false,
                    error: 'Could not send OTP to this WhatsApp number. Please check your number and try again.',
                }, { status: 400 });
            }

            return NextResponse.json({
                success: true,
                otpToken,
                message: '6-digit OTP sent to your WhatsApp!',
            });
        }

        if (action === 'verify_otp') {
            const otp = String(body?.otp || '').trim();
            const otpToken = body?.otpToken;
            if (!/^\d{6}$/.test(otp)) {
                return NextResponse.json({ success: false, error: 'Enter the 6-digit OTP' }, { status: 400 });
            }
            if (!verifyOtpToken(otpToken, digits, otp)) {
                return NextResponse.json({ success: false, error: 'Invalid or expired OTP. Please try again.' }, { status: 400 });
            }

            if (!materialId) {
                return NextResponse.json({ success: false, error: 'Study material not selected' }, { status: 400 });
            }

            const { data: resRow } = await supabaseAdmin
                .from('resources')
                .select('id, title, file_url, category, exam_name')
                .eq('id', materialId)
                .eq('institute_id', instituteId)
                .eq('is_active', true)
                .maybeSingle();

            if (!resRow || !resRow.file_url) {
                return NextResponse.json({ success: false, error: 'Study material file not found' }, { status: 404 });
            }

            const lead = {
                instituteId,
                name,
                phone: digits,
                targetExam,
                materialId: resRow.id,
                materialTitle: resRow.title,
                utmSource,
            };

            const storeUrl = EXAM_STORE_LINKS[targetExam] || 'https://maheshiesacademy.edustacks.co.in/store';

            // Save lead, ping Admin Telegram, and send PDF + store link to student's WhatsApp
            await Promise.all([
                saveLeadRecord(lead),
                notifyAdminTelegram(lead),
                sendWhatsAppMessage({
                    to: `${digits}@c.us`,
                    message:
                        `✅ *Verified! Here is your Free Study Material:*\n\n` +
                        `📄 *${resRow.title}*\n` +
                        `👉 Download PDF: ${resRow.file_url}\n\n` +
                        `🎯 Preparing for *${targetExam}*?\n` +
                        `Practice 4,400+ Solved PYQs & Mock Tests here:\n` +
                        `🛒 ${storeUrl}\n` +
                        `📱 App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile`,
                }).catch(() => null),
            ]);

            return NextResponse.json({
                success: true,
                downloadUrl: resRow.file_url,
                title: resRow.title,
            });
        }

        return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 });
    } catch (err) {
        console.error('[FreeMaterial API] Error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
