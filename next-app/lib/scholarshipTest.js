import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { sendMessage as sendAdminTelegram } from '@/lib/telegram-admin/client';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

const GS_BLUEPRINT = [
    { subjectId: 583, label: 'Indian Polity', count: 8 },
    { subjectId: 580, label: 'History & Culture', count: 7 },
    { subjectId: 812, label: 'TN History & Dev Admin', count: 5 },
    { subjectId: 581, label: 'Geography of India & TN', count: 7 },
    { subjectId: 585, label: 'Indian Economy', count: 6 },
    { subjectId: 579, label: 'General Science', count: 6 },
    { subjectId: 584, label: 'Current Affairs & GK', count: 5 },
    { subjectId: 586, label: 'Aptitude & Mental Ability', count: 6 },
];

function getNextSundayIst(customDate = null) {
    if (customDate && /^\d{4}-\d{2}-\d{2}$/.test(customDate)) {
        return customDate;
    }
    const istNow = new Date(Date.now() + IST_OFFSET_MS);
    const day = istNow.getUTCDay(); // 0 = Sunday
    const daysToAdd = day === 0 ? 0 : 7 - day;
    const target = new Date(Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate() + daysToAdd));
    return target.toISOString().slice(0, 10);
}

function istToIso(dateStr, hour, minute = 0) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const utcMs = Date.UTC(y, m - 1, d, hour, minute, 0) - IST_OFFSET_MS;
    return new Date(utcMs).toISOString();
}

function normalizePhoneDigits(raw) {
    const d = String(raw || '').replace(/\D/g, '');
    if (d.length === 10) return `91${d}`;
    return d;
}

async function ensurePublicScholarshipCourse() {
    const title = 'All-TN Free GS Scholarship Tests';
    let { data: course } = await supabaseAdmin
        .from('courses')
        .select('id')
        .eq('title', title)
        .eq('institute_id', 10)
        .maybeSingle();

    if (!course?.id) {
        const { data: created, error } = await supabaseAdmin
            .from('courses')
            .insert({
                title,
                description: 'Free All-Tamil Nadu General Studies & Aptitude Scholarship Mock Tests for Civil, Mechanical & EEE aspirants.',
                is_public: true,
                institute_id: 10,
            })
            .select('id')
            .single();
        if (error) throw error;
        course = created;
    }

    let { data: chapter } = await supabaseAdmin
        .from('chapters')
        .select('id')
        .eq('course_id', course.id)
        .order('order', { ascending: true })
        .limit(1)
        .maybeSingle();

    if (!chapter?.id) {
        const { data: createdCh, error: chErr } = await supabaseAdmin
            .from('chapters')
            .insert({
                name: 'Scholarship Mock Tests',
                course_id: course.id,
                order: 1,
                institute_id: 10,
            })
            .select('id')
            .single();
        if (chErr) throw chErr;
        chapter = createdCh;
    }

    return { courseId: course.id, chapterId: chapter.id };
}

async function upsertScholarshipCoupons(expiryIso) {
    const tiers = [
        { code: 'SCHOLAR40', discount_value: '40', name: 'All-TN Scholarship Top 10% (40% OFF)' },
        { code: 'SCHOLAR25', discount_value: '25', name: 'All-TN Scholarship Top 30% (25% OFF)' },
        { code: 'SCHOLAR15', discount_value: '15', name: 'All-TN Scholarship Participant (15% OFF)' },
    ];

    const nowIso = new Date().toISOString();
    for (const t of tiers) {
        const { data: existing } = await supabaseAdmin
            .from('offers')
            .select('id')
            .eq('code', t.code)
            .eq('institute_id', 10)
            .maybeSingle();

        if (existing?.id) {
            await supabaseAdmin
                .from('offers')
                .update({
                    discount_type: 'percent',
                    discount_value: t.discount_value,
                    name: t.name,
                    start_date: nowIso,
                    end_date: expiryIso,
                    status: 'active',
                    show_on_checkout: false,
                    per_user_limit: 1,
                    updated_at: nowIso,
                })
                .eq('id', existing.id);
        } else {
            await supabaseAdmin.from('offers').insert({
                type: 'coupon',
                code: t.code,
                name: t.name,
                description: '48-hour reward for All-TN GS Scholarship Test participants.',
                discount_type: 'percent',
                discount_value: t.discount_value,
                start_date: nowIso,
                end_date: expiryIso,
                applicable_products: [],
                required_products: [],
                status: 'active',
                institute_id: 10,
                per_user_limit: 1,
                usage_count: 0,
                show_on_checkout: false,
            });
        }
    }
}

export async function createWeekendGsScholarshipExam({ sundayDate = null, dryRun = false } = {}) {
    const eventDate = getNextSundayIst(sundayDate);

    const { data: existing } = await supabaseAdmin
        .from('scholarship_events')
        .select('*')
        .eq('event_date', eventDate)
        .maybeSingle();

    if (existing) {
        return { success: true, alreadyExists: true, event: existing };
    }

    const startDate = istToIso(eventDate, 10, 0); // 10:00 AM IST
    const endDate = istToIso(eventDate, 20, 0);   // 8:00 PM IST
    const couponExpiry = new Date(new Date(endDate).getTime() + 48 * 60 * 60 * 1000).toISOString();

    const pickedIds = [];
    const seen = new Set();

    for (const part of GS_BLUEPRINT) {
        const { data: qs } = await supabaseAdmin
            .from('questions')
            .select('id')
            .eq('subject_id', part.subjectId)
            .limit(80);

        const pool = (qs || []).map((q) => q.id).filter((id) => !seen.has(id));
        // Shuffle pool
        for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const chosen = pool.slice(0, part.count);
        for (const id of chosen) {
            seen.add(id);
            pickedIds.push(id);
        }
    }

    const title = `All-TN Free GS Scholarship Mock Test (${eventDate})`;
    if (dryRun) {
        return {
            success: true,
            dryRun: true,
            eventDate,
            title,
            questionCount: pickedIds.length,
            startDate,
            endDate,
            couponExpiry,
        };
    }

    const { courseId, chapterId } = await ensurePublicScholarshipCourse();
    const slug = `all-tn-gs-scholarship-${eventDate}-${Date.now().toString(36).slice(-4)}`;
    const { data: exam, error: examErr } = await supabaseAdmin
        .from('exams')
        .insert({
            title,
            description: 'Free All-Tamil Nadu General Studies + Aptitude Scholarship Test for Civil, Mechanical & EEE aspirants. Top rankers win up to 40% scholarship!',
            slug,
            course_id: courseId,
            start_date: startDate,
            end_date: endDate,
            duration_minutes: 45,
            total_marks: pickedIds.length,
            passing_marks: Math.round(pickedIds.length * 0.4),
            is_active: true,
            randomize_questions: true,
            randomize_options: true,
            auto_submit_on_timeout: true,
            negative_marking_enabled: false,
            negative_marks_per_question: 0,
            max_attempts: 1,
            marks_per_question: 1,
            number_of_questions: pickedIds.length,
            show_answers: true,
            show_score: true,
            show_percentile: true,
            show_pass_or_fail: true,
            enable_ranks: true,
            institute_id: 10,
            notification_sent: false,
            allow_mistake_practice: false,
        })
        .select('id, title, slug')
        .single();

    if (examErr) throw examErr;

    const eqRows = pickedIds.map((qId, idx) => ({
        exam_id: exam.id,
        question_id: qId,
        marks: 1,
        order: idx + 1,
        is_mandatory: true,
        institute_id: 10,
    }));

    const { error: eqErr } = await supabaseAdmin.from('exam_questions').insert(eqRows);
    if (eqErr) throw eqErr;

    await supabaseAdmin.from('chapter_contents').insert({
        title,
        type: 'exam',
        chapter_id: chapterId,
        exam_id: exam.id,
        duration: 45,
        is_locked: false,
        free_preview: true,
        order: 0,
        institute_id: 10,
    });

    const { data: eventRow, error: evErr } = await supabaseAdmin
        .from('scholarship_events')
        .insert({
            exam_id: exam.id,
            title,
            event_date: eventDate,
            start_date: startDate,
            end_date: endDate,
            results_dispatched: false,
        })
        .select('*')
        .single();

    if (evErr) throw evErr;

    await upsertScholarshipCoupons(couponExpiry);

    return {
        success: true,
        dryRun: false,
        examId: exam.id,
        title,
        questionCount: pickedIds.length,
        event: eventRow,
    };
}

export async function dispatchScholarshipResults({ dryRun = false, force = false } = {}) {
    const nowIso = new Date().toISOString();
    let query = supabaseAdmin
        .from('scholarship_events')
        .select('*')
        .eq('results_dispatched', false);

    if (!force) {
        query = query.lte('end_date', nowIso);
    }

    const { data: events, error } = await query.order('end_date', { ascending: true }).limit(3);
    if (error) throw error;
    if (!events || events.length === 0) {
        return { success: true, processedEvents: 0, message: 'No finished scholarship events pending dispatch' };
    }

    const summaries = [];
    for (const ev of events) {
        const { data: attempts } = await supabaseAdmin
            .from('exam_attempts')
            .select('id, member_id, score, total_marks, submitted_at')
            .eq('exam_id', ev.exam_id)
            .eq('status', 'completed')
            .order('score', { ascending: false })
            .order('submitted_at', { ascending: true });

        const list = attempts || [];
        const totalParticipants = list.length;
        if (totalParticipants === 0) {
            if (!dryRun) {
                await supabaseAdmin
                    .from('scholarship_events')
                    .update({ results_dispatched: true, participants_count: 0, rewards_sent: 0 })
                    .eq('id', ev.id);
            }
            summaries.push({ eventId: ev.id, examId: ev.exam_id, participants: 0, sent: 0 });
            continue;
        }

        const memberIds = [...new Set(list.map((a) => a.member_id).filter(Boolean))];
        const [membersRes, tokensRes] = await Promise.all([
            supabaseAdmin.from('members').select('id, name, phone').in('id', memberIds),
            supabaseAdmin.from('push_tokens').select('member_id, expo_push_token').in('member_id', memberIds).eq('is_active', true),
        ]);

        const memberMap = new Map((membersRes.data || []).map((m) => [m.id, m]));
        const tokenMap = new Map();
        for (const t of tokensRes.data || []) {
            if (!tokenMap.has(t.member_id)) tokenMap.set(t.member_id, t.expo_push_token);
        }

        let rewardsSent = 0;
        const pushBatch = [];
        const BATCH_SIZE = 8;

        const ranked = list.map((att, idx) => {
            const rank = idx + 1;
            const percentile = Math.round(((totalParticipants - rank) / Math.max(1, totalParticipants)) * 100);
            const tier = rank <= Math.max(1, Math.ceil(totalParticipants * 0.1))
                ? { code: 'SCHOLAR40', pct: 40, label: 'Top 10% Scholarship' }
                : rank <= Math.max(2, Math.ceil(totalParticipants * 0.3))
                    ? { code: 'SCHOLAR25', pct: 25, label: 'Top 30% Merit Scholarship' }
                    : { code: 'SCHOLAR15', pct: 15, label: 'Participant Bonus' };
            return { att, rank, percentile, tier };
        });

        if (!dryRun) {
            for (let i = 0; i < ranked.length; i += BATCH_SIZE) {
                const slice = ranked.slice(i, i + BATCH_SIZE);
                await Promise.allSettled(
                    slice.map(async ({ att, rank, tier }) => {
                        const member = memberMap.get(att.member_id);
                        const firstName = member?.name ? String(member.name).trim().split(/\s+/)[0] : 'Aspirant';
                        const msg = `🏆 Congrats ${firstName}! In the All-TN GS Scholarship Test, you ranked #${rank}/${totalParticipants} (Score: ${att.score}/${att.total_marks}).\n\n🎁 Your ${tier.label}: Use code ${tier.code} for ${tier.pct}% OFF (valid 48 hrs) at https://maheshiesacademy.edustacks.co.in/store`;

                        await supabaseAdmin.from('scholarship_rewards').upsert({
                            event_id: ev.id,
                            member_id: att.member_id,
                            coupon_code: tier.code,
                            rank,
                        }, { onConflict: 'event_id, member_id' });

                        const phoneDigits = normalizePhoneDigits(member?.phone);
                        if (phoneDigits.length >= 10) {
                            const r = await sendWhatsAppMessage({ to: `${phoneDigits}@c.us`, message: msg });
                            if (r?.success) rewardsSent++;
                        }

                        const pushToken = tokenMap.get(att.member_id);
                        if (pushToken) {
                            pushBatch.push({
                                to: pushToken,
                                sound: 'default',
                                title: `🏆 All-TN Rank #${rank} — ${tier.pct}% Scholarship Unlocked!`,
                                body: `Score: ${att.score}/${att.total_marks}. Use code ${tier.code} within 48 hrs!`,
                                data: { type: 'manual' },
                            });
                        }
                    })
                );
            }

            for (let i = 0; i < pushBatch.length; i += 100) {
                await fetch('https://exp.host/--/api/v2/push/send', {
                    method: 'POST',
                    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
                    body: JSON.stringify(pushBatch.slice(i, i + 100)),
                }).catch(() => {});
            }

            await supabaseAdmin
                .from('scholarship_events')
                .update({
                    results_dispatched: true,
                    participants_count: totalParticipants,
                    rewards_sent: rewardsSent,
                })
                .eq('id', ev.id);

            const adminChats = await getAdminNotificationChatIds(10);
            for (const chatId of adminChats) {
                await sendAdminTelegram(
                    chatId,
                    `🏆 <b>All-TN Scholarship Results Dispatched</b>\n\n📝 ${ev.title}\n👥 Participants: <b>${totalParticipants}</b>\n📤 WhatsApp Rewards Sent: <b>${rewardsSent}</b>\n📲 Push Sent: <b>${pushBatch.length}</b>`
                );
            }
        }

        summaries.push({
            eventId: ev.id,
            examId: ev.exam_id,
            participants: totalParticipants,
            rewardsSent: dryRun ? 0 : rewardsSent,
        });
    }

    return { success: true, dryRun, processedEvents: summaries.length, summaries };
}
