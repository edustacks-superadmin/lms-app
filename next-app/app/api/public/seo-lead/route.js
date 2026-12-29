import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';

export const dynamic = 'force-dynamic';

function normalizePhone(raw) {
    const d = String(raw || '').replace(/\D/g, '');
    if (d.length === 10) return `91${d}`;
    return d;
}

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

export async function POST(req) {
    try {
        const body = await req.json();
        const action = body?.action;
        const name = String(body?.name || '').trim().slice(0, 100);
        const digits = normalizePhone(body?.phone);
        const targetExam = String(body?.targetExam || '').trim().slice(0, 100);
        const subjectName = String(body?.subjectName || '').trim().slice(0, 160);
        const sourceUrl = String(body?.sourceUrl || '').trim().slice(0, 500);
        const questionId = body?.questionId ? parseInt(body.questionId, 10) : null;
        const instituteId = body?.instituteId ? parseInt(body.instituteId, 10) : 10;

        if (digits.length < 10 || digits.length > 15) {
            return NextResponse.json({ success: false, error: 'Enter a valid 10-digit WhatsApp mobile number' }, { status: 400 });
        }

        if (action === 'send_otp') {
            if (!name) {
                return NextResponse.json({ success: false, error: 'Please enter your name' }, { status: 400 });
            }

            const otp = String(Math.floor(100000 + Math.random() * 900000));
            const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

            const { error: insErr } = await supabaseAdmin.from('whatsapp_otps').insert({
                member_id: null,
                phone: digits,
                otp_code: otp,
                verified: false,
                expires_at: expiresAt,
            });
            if (insErr) throw insErr;

            const topicLabel = subjectName || 'TNPSC / GATE / SSC JE';
            const sendRes = await sendWhatsAppMessage({
                to: `${digits}@c.us`,
                message: `🔐 Hi ${name}! Your Mahesh IES Academy verification OTP is *${otp}* (valid for 10 mins). Enter this code to receive your free *${topicLabel}* PYQ & Formula Pack on WhatsApp!`,
            });

            if (!sendRes?.success) {
                return NextResponse.json({
                    success: false,
                    error: 'Could not deliver OTP on WhatsApp. Please verify the number is active on WhatsApp.',
                }, { status: 400 });
            }

            return NextResponse.json({ success: true, message: '6-digit OTP sent to your WhatsApp!' });
        }

        if (action === 'verify_otp') {
            const otp = String(body?.otp || '').trim();
            if (!/^\d{6}$/.test(otp)) {
                return NextResponse.json({ success: false, error: 'Enter the 6-digit OTP sent to your WhatsApp' }, { status: 400 });
            }

            const nowIso = new Date().toISOString();
            const { data: row } = await supabaseAdmin
                .from('whatsapp_otps')
                .select('id, otp_code, expires_at')
                .eq('phone', digits)
                .eq('verified', false)
                .gte('expires_at', nowIso)
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (!row || row.otp_code !== otp) {
                return NextResponse.json({ success: false, error: 'Invalid or expired OTP. Please try again.' }, { status: 400 });
            }

            await supabaseAdmin.from('whatsapp_otps').update({ verified: true }).eq('id', row.id);

            // Upsert verified SEO lead in Supabase
            const { data: leadRow, error: leadErr } = await supabaseAdmin
                .from('seo_leads')
                .upsert(
                    {
                        institute_id: instituteId,
                        name: name || 'Aspirant',
                        phone: digits,
                        whatsapp_verified: true,
                        target_exam: targetExam || null,
                        subject_name: subjectName || null,
                        source_url: sourceUrl || null,
                        question_id: Number.isFinite(questionId) ? questionId : null,
                        updated_at: nowIso,
                    },
                    { onConflict: 'institute_id,phone' }
                )
                .select('*')
                .single();

            if (leadErr) throw leadErr;

            // Seed bot_user_profiles so the WhatsApp Study Mentor remembers this lead
            supabaseAdmin
                .from('bot_user_profiles')
                .upsert(
                    {
                        platform: 'whatsapp',
                        chat_id: digits,
                        phone: digits,
                        name: name || null,
                        target_exam: targetExam || null,
                        interested_topic: subjectName || null,
                        institute_id: instituteId,
                        updated_at: nowIso,
                    },
                    { onConflict: 'platform,chat_id', ignoreDuplicates: false }
                )
                .then(() => {}, () => {});

            // Send instant WhatsApp free study pack + app/store links
            const topicLabel = subjectName || 'Engineering & GS';
            sendWhatsAppMessage({
                to: `${digits}@c.us`,
                message: [
                    `✅ *Verified!* Welcome to *Mahesh IES Academy*, ${name || 'Aspirant'}!`,
                    ``,
                    `📚 *Free ${topicLabel} Practice Bank:*`,
                    `https://maheshiesacademy.edustacks.co.in/questions-bank`,
                    ``,
                    `🏆 *Attempt Free All-TN Scholarship Mock Test & Topic Tests on our App:*`,
                    `📱 Android App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile`,
                    `🛒 Full Test Series & E-Notes: https://maheshiesacademy.edustacks.co.in/store`,
                    ``,
                    `Reply here anytime with a doubt or say *"Send ${topicLabel} MCQ"* to practice with our AI Study Mentor!`,
                ].join('\n'),
            }).catch(() => {});

            // Notify Admin on Telegram
            (async () => {
                try {
                    const chatIds = await getAdminNotificationChatIds(instituteId);
                    if (!chatIds.length) return;
                    const msg = [
                        '🎯 <b>New Verified SEO Lead!</b>',
                        `👤 <b>Name:</b> ${escapeHtml(name || 'Aspirant')}`,
                        `📱 <b>WhatsApp:</b> +${escapeHtml(digits)} ✅`,
                        targetExam ? `🎓 <b>Target Exam:</b> ${escapeHtml(targetExam)}` : '',
                        subjectName ? `📘 <b>Topic:</b> ${escapeHtml(subjectName)}` : '',
                        sourceUrl ? `🔗 <b>Page:</b> ${escapeHtml(sourceUrl)}` : '',
                        `💬 <a href="https://wa.me/${escapeHtml(digits)}">Message on WhatsApp</a>`,
                    ].filter(Boolean).join('\n');
                    await Promise.allSettled(chatIds.map((id) => sendMessage(id, msg)));
                } catch {}
            })();

            return NextResponse.json({
                success: true,
                verified: true,
                leadId: leadRow?.id,
                message: 'Verified! Your free practice links have been sent to your WhatsApp.',
            });
        }

        return NextResponse.json({ success: false, error: 'Unsupported action' }, { status: 400 });
    } catch (error) {
        console.error('[SEO Lead API] Error:', error);
        return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 });
    }
}
