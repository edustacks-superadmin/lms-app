import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { generateAiTextReply, sanitizePlainMath, saveMentorChatTurn } from '@/lib/aiStudyMentor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function sendTelegramText(botSlug, rawChatId, text) {
    const cleanId = String(rawChatId).replace(/^tg_(?:[^_]+_)?/, '');
    let token = (process.env.TELEGRAM_STUDENT_BOT_TOKEN || '').trim();
    if (botSlug && botSlug !== 'main-student') {
        const { data: bot } = await supabaseAdmin
            .from('telegram_bots')
            .select('bot_token')
            .eq('slug', botSlug)
            .maybeSingle();
        if (bot?.bot_token) token = bot.bot_token;
    }
    if (!token) return false;
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: cleanId, text }),
        signal: AbortSignal.timeout(8000),
    });
    return res.ok;
}

async function runReminders(req) {
    try {
        const { searchParams } = new URL(req.url);
        const authHeader = req.headers.get('authorization') || '';
        const cronSecret = req.headers.get('x-cron-secret') || searchParams.get('secret') || authHeader.replace(/^Bearer\s+/i, '');
        const expectedSecret = process.env.CRON_SECRET;

        if (expectedSecret && cronSecret !== expectedSecret) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const nowIso = new Date().toISOString();
        const { data: due, error } = await supabaseAdmin
            .from('student_reminders')
            .select('*')
            .eq('is_active', true)
            .lte('next_run_at', nowIso)
            .order('next_run_at', { ascending: true })
            .limit(30);

        if (error) throw error;
        if (!due || due.length === 0) {
            return NextResponse.json({ success: true, processed: 0, message: 'No due reminders' });
        }

        let sentCount = 0;
        for (const r of due) {
            try {
                const nextStreak = (r.streak_count || 0) + 1;
                let msgText = '';
                if (r.reminder_type === 'daily_quiz') {
                    const quizPrompt = `Generate 3 crisp, exam-standard high-yield MCQs for ${r.exam_stream || 'TNPSC AE Civil'} (${r.topic || 'Mixed Core Syllabus'}). Format cleanly with numbered questions 1, 2, 3 and A) B) C) D) options. Do NOT reveal the answers yet — end with "Reply your answers (e.g. 1A, 2C, 3B)!"`;
                    const rawQuiz = await generateAiTextReply(quizPrompt, 'Send today’s 3-question morning quiz.', [], 500, 'deepseek-chat');
                    const quizBody = sanitizePlainMath(rawQuiz || '') || '1. Which IS code governs Limit State Design of RCC in India?\nA) IS 456:2000\nB) IS 800:2007\nC) IS 1893\nD) IS 383';
                    msgText = `☀️ Good Morning! Day ${nextStreak} 🔥 Daily Quiz (${r.exam_stream})\n\n${quizBody}`;
                } else {
                    msgText = `⏰ Study Reminder (Mahesh IES Academy)\n📌 Topic: ${r.topic}\n${nextStreak > 1 ? `🔥 Consistency Streak: ${nextStreak}!\n` : ''}Reply here anytime if you want 1 quick practice MCQ or formula recap on this topic!`;
                }

                let ok = false;
                if (r.platform === 'whatsapp') {
                    const res = await sendWhatsAppMessage({ to: r.chat_id, message: msgText });
                    ok = Boolean(res.success);
                } else if (r.platform === 'telegram') {
                    ok = await sendTelegramText(r.bot_slug, r.chat_id, msgText);
                }

                if (ok) {
                    sentCount++;
                    await saveMentorChatTurn({
                        chatId: r.chat_id,
                        phone: r.student_label || null,
                        role: 'model',
                        message: msgText,
                        botSlug: r.bot_slug || 'main-student',
                    });

                    const isDaily = r.schedule_type === 'daily';
                    const nextRun = isDaily
                        ? new Date(new Date(r.next_run_at).getTime() + 24 * 60 * 60 * 1000).toISOString()
                        : r.next_run_at;
                    await supabaseAdmin
                        .from('student_reminders')
                        .update({
                            last_sent_at: nowIso,
                            streak_count: nextStreak,
                            next_run_at: nextRun,
                            is_active: isDaily,
                        })
                        .eq('id', r.id);
                }
            } catch (itemErr) {
                console.warn(`[Student Reminders Cron] Failed id=${r.id}:`, itemErr?.message);
            }
        }

        return NextResponse.json({ success: true, due: due.length, sent: sentCount });
    } catch (err) {
        console.error('[Student Reminders Cron] Error:', err);
        return NextResponse.json({ error: err?.message || 'Cron failed' }, { status: 500 });
    }
}

export async function GET(req) {
    return runReminders(req);
}

export async function POST(req) {
    return runReminders(req);
}
