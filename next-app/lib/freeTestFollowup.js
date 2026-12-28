import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { generateAiTextReply, sanitizePlainMath, saveMentorChatTurn } from '@/lib/aiStudyMentor';

const VALID_ORDER_STATUSES = ['completed', 'COMPLETED', 'success', 'SUCCESS', 'paid', 'PAID'];

function getIstHour() {
    const istMs = Date.now() + 5.5 * 60 * 60 * 1000;
    return new Date(istMs).getUTCHours();
}

function normalizePhoneDigits(raw) {
    const d = String(raw || '').replace(/\D/g, '');
    if (d.length === 10) return `91${d}`;
    return d;
}

async function buildAttemptFollowupMessage({ firstName, examTitle, courseTitle, score, totalMarks }) {
    const pct = totalMarks > 0 ? Math.round((score / totalMarks) * 100) : null;
    const scoreLine = totalMarks > 0 ? `${score}/${totalMarks} (${pct}%)` : `${score}`;

    const sys = `You are Mahesh IES Academy's friendly study mentor messaging a free-tier student 15+ minutes after they completed an online test.
Write ONE warm, encouraging 2-line message (max 45 words, plain text, no Markdown/LaTeX).
- Greet them by first name if known.
- Mention their test name and score (${scoreLine}).
- Give 1 brief encouraging tip and invite them to explore the full unit-wise PYQ test series / e-booklet at https://maheshiesacademy.edustacks.co.in/store or reply if they need help with any weak topic.
- Do NOT sound pushy or spammy.`;

    const prompt = JSON.stringify({ firstName, examTitle, courseTitle, scoreLine });
    const ai = await generateAiTextReply(sys, prompt, [], 130);
    if (ai && ai.trim().length > 15) {
        return sanitizePlainMath(ai.trim());
    }

    const greet = firstName ? `Hi ${firstName}!` : 'Hi there!';
    return `${greet} Great effort on "${examTitle}" (Score: ${scoreLine}). If you'd like to practice full unit-wise PYQs with step-by-step solutions, check out our Store: https://maheshiesacademy.edustacks.co.in/store — or reply here anytime for topic help!`;
}

export async function runFreeTestFollowup({ dryRun = false, force = false, limit = 12 } = {}) {
    const istHour = getIstHour();
    if (!force && (istHour < 10 || istHour >= 20)) {
        return { success: true, skipped: 'outside_daytime_window_ist', istHour };
    }

    const now = Date.now();
    const minAgeIso = new Date(now - 15 * 60 * 1000).toISOString();
    const maxAgeIso = new Date(now - 24 * 60 * 60 * 1000).toISOString();
    const oneDayAgoIso = new Date(now - 24 * 60 * 60 * 1000).toISOString();

    const { data: attempts, error } = await supabaseAdmin
        .from('exam_attempts')
        .select(`
            id, exam_id, member_id, score, total_marks, submitted_at,
            exams(id, title, course_id, courses(id, title))
        `)
        .eq('status', 'completed')
        .lte('submitted_at', minAgeIso)
        .gte('submitted_at', maxAgeIso)
        .order('submitted_at', { ascending: false })
        .limit(60);

    if (error) throw error;
    if (!attempts || attempts.length === 0) {
        return { success: true, dryRun, candidates: 0, sent: 0, skipped: 0, items: [] };
    }

    // Deduplicate by member_id (only most recent attempt per student)
    const seenMembers = new Set();
    const uniqueAttempts = [];
    for (const a of attempts) {
        if (!a.member_id || seenMembers.has(a.member_id)) continue;
        seenMembers.add(a.member_id);
        uniqueAttempts.push(a);
    }

    const attemptIds = uniqueAttempts.map((a) => a.id);
    const memberIds = uniqueAttempts.map((a) => a.member_id);

    const [logsRes, paidRes, recentLogsRes, membersRes] = await Promise.all([
        supabaseAdmin.from('exam_followup_logs').select('attempt_id').in('attempt_id', attemptIds),
        supabaseAdmin.from('orders').select('member_id').in('member_id', memberIds).in('status', VALID_ORDER_STATUSES),
        supabaseAdmin.from('exam_followup_logs').select('member_id').in('member_id', memberIds).gte('created_at', oneDayAgoIso),
        supabaseAdmin.from('members').select('id, name, phone, email, institute_id').in('id', memberIds),
    ]);

    const loggedAttemptSet = new Set((logsRes.data || []).map((r) => r.attempt_id));
    const paidMemberSet = new Set((paidRes.data || []).map((r) => r.member_id));
    const recentlyMessagedSet = new Set((recentLogsRes.data || []).map((r) => r.member_id));
    const memberMap = new Map((membersRes.data || []).map((m) => [m.id, m]));
    for (const a of uniqueAttempts) {
        a.members = memberMap.get(a.member_id) || null;
    }

    // Fetch matching bot profiles by phone to respect opt-out and 24h bot cooldown
    const phones = uniqueAttempts
        .map((a) => normalizePhoneDigits(a.members?.phone))
        .filter((p) => p.length >= 10);

    let profileByPhone = new Map();
    if (phones.length > 0) {
        const { data: profiles } = await supabaseAdmin
            .from('bot_user_profiles')
            .select('chat_id, phone, lead_stage, last_bot_message_at')
            .in('phone', [...new Set(phones)]);
        for (const p of profiles || []) {
            if (p.phone) profileByPhone.set(normalizePhoneDigits(p.phone), p);
        }
    }

    const eligible = [];
    let skipped = 0;

    for (const a of uniqueAttempts) {
        if (loggedAttemptSet.has(a.id) || paidMemberSet.has(a.member_id) || recentlyMessagedSet.has(a.member_id)) {
            skipped++;
            continue;
        }
        const phoneDigits = normalizePhoneDigits(a.members?.phone);
        if (phoneDigits.length < 10) {
            skipped++;
            continue;
        }
        const prof = profileByPhone.get(phoneDigits);
        if (prof?.lead_stage === 'opted_out' || prof?.lead_stage === 'enrolled') {
            skipped++;
            continue;
        }
        if (prof?.last_bot_message_at && prof.last_bot_message_at > oneDayAgoIso) {
            skipped++;
            continue;
        }
        eligible.push({ attempt: a, phoneDigits, profile: prof || null });
        if (eligible.length >= limit) break;
    }

    let sent = 0;
    const items = [];
    const BATCH_SIZE = 6;
    const startedAt = Date.now();

    async function processItem({ attempt, phoneDigits, profile }) {
        const firstName = attempt.members?.name ? String(attempt.members.name).trim().split(/\s+/)[0] : null;
        const examTitle = attempt.exams?.title || 'Online Mock Test';
        const courseTitle = attempt.exams?.courses?.title || null;
        const score = Number(attempt.score) || 0;
        const totalMarks = Number(attempt.total_marks) || 0;

        const text = await buildAttemptFollowupMessage({
            firstName,
            examTitle,
            courseTitle,
            score,
            totalMarks,
        });

        if (dryRun) {
            return { ok: true, dry: true, entry: { attemptId: attempt.id, memberId: attempt.member_id, examTitle, text } };
        }

        const waTarget = profile?.chat_id && String(profile.chat_id).includes('@')
            ? profile.chat_id
            : `${phoneDigits}@c.us`;

        const r = await sendWhatsAppMessage({ to: waTarget, message: text });
        const ok = Boolean(r?.success);

        await supabaseAdmin.from('exam_followup_logs').insert({
            attempt_id: attempt.id,
            member_id: attempt.member_id,
            exam_id: attempt.exam_id,
            channel: 'whatsapp',
            status: ok ? 'sent' : 'failed',
            message_text: text,
        });

        if (ok) {
            const chatId = profile?.chat_id || waTarget;
            const nowIso = new Date().toISOString();
            await Promise.all([
                saveMentorChatTurn({
                    chatId,
                    phone: phoneDigits,
                    role: 'model',
                    message: text,
                    botSlug: 'main-student',
                }),
                profile
                    ? supabaseAdmin
                        .from('bot_user_profiles')
                        .update({ last_bot_message_at: nowIso, updated_at: nowIso })
                        .eq('chat_id', profile.chat_id)
                    : Promise.resolve(),
            ]);
        }

        return { ok, entry: { attemptId: attempt.id, memberId: attempt.member_id, examTitle } };
    }

    for (let i = 0; i < eligible.length; i += BATCH_SIZE) {
        if (Date.now() - startedAt > 22000) break;
        const batch = eligible.slice(i, i + BATCH_SIZE);
        const results = await Promise.allSettled(batch.map(processItem));
        for (const res of results) {
            if (res.status === 'fulfilled' && res.value?.ok) {
                sent++;
                items.push(res.value.entry);
            } else {
                skipped++;
            }
        }
    }

    return {
        success: true,
        dryRun,
        durationMs: Date.now() - startedAt,
        candidates: eligible.length,
        sent,
        skipped,
        items,
    };
}
