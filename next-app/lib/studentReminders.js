import { supabaseAdmin } from '@/lib/supabase';
import { generateAiTextReply } from '@/lib/aiStudyMentor';

const REMINDER_CREATE_RE = /\b(remind(?:er)?(?:\s+me)?|set\s+(?:a\s+)?reminder|alarm|daily\s+quiz|daily\s+mcq|morning\s+quiz|study\s+reminder|nyabagam|gurthu)\b/i;
const REMINDER_STOP_RE = /\b(stop|cancel|disable|turn\s+off|pause|delete|venam|vendam|oddu)\s+(?:all\s+)?(?:my\s+)?(reminders?|alarms?|daily\s+quiz|daily\s+mcq)\b/i;
const REMINDER_LIST_RE = /\b(my|show|list|view|check)\s+(?:all\s+)?(reminders?|alarms?|daily\s+quiz|streak)\b/i;

export function isReminderIntent(text) {
    const t = String(text || '').trim();
    if (!t || t.length > 260) return false;
    return REMINDER_STOP_RE.test(t) || REMINDER_LIST_RE.test(t) || REMINDER_CREATE_RE.test(t);
}

function getNowISTParts(now = new Date()) {
    const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
    const d = new Date(istMs);
    return {
        year: d.getUTCFullYear(),
        month: d.getUTCMonth(),
        day: d.getUTCDate(),
        hour: d.getUTCHours(),
        minute: d.getUTCMinutes(),
        isoIst: d.toISOString().replace('Z', '+05:30'),
    };
}

function computeNextRunUtc({ timeIst = '07:00', dayOffset = 0, addMinutes = 0 }) {
    const now = new Date();
    if (addMinutes > 0) {
        return new Date(now.getTime() + addMinutes * 60 * 1000).toISOString();
    }
    const [hhStr, mmStr] = String(timeIst || '07:00').split(':');
    const hh = Math.min(Math.max(parseInt(hhStr, 10) || 7, 0), 23);
    const mm = Math.min(Math.max(parseInt(mmStr, 10) || 0, 0), 59);
    const ist = getNowISTParts(now);
    const targetUtcMs = Date.UTC(ist.year, ist.month, ist.day + dayOffset, hh, mm, 0) - 5.5 * 60 * 60 * 1000;
    if (dayOffset === 0 && targetUtcMs <= now.getTime() + 60 * 1000) {
        return new Date(targetUtcMs + 24 * 60 * 60 * 1000).toISOString();
    }
    return new Date(targetUtcMs).toISOString();
}

function formatIstTime12h(timeIst = '07:00') {
    const [hhStr, mmStr] = String(timeIst).split(':');
    let hh = parseInt(hhStr, 10) || 7;
    const mm = String(parseInt(mmStr, 10) || 0).padStart(2, '0');
    const ampm = hh >= 12 ? 'PM' : 'AM';
    hh = hh % 12 || 12;
    return `${hh}:${mm} ${ampm} IST`;
}

async function parseReminderRequest(text, history = []) {
    const ist = getNowISTParts();
    const recentUser = history.filter((h) => h.role === 'user').slice(-4).map((h) => h.text).join(' | ');
    const prompt = `Extract a student study reminder or daily quiz schedule from the message. Current IST time: ${String(ist.hour).padStart(2, '0')}:${String(ist.minute).padStart(2, '0')}. Recent chat context: "${recentUser.slice(0, 200)}".
Return ONLY valid JSON with these exact keys:
{
  "reminderType": "daily_quiz" or "reminder",
  "scheduleType": "daily" or "once",
  "timeIst": "HH:MM" (24-hour IST, default "07:00" if not specified),
  "dayOffset": 0 (today/next occurrence) or 1 (if "tomorrow" explicitly stated),
  "addMinutes": 0 (or integer minutes if "in X hours/minutes" stated),
  "topic": "short clean topic or task",
  "examStream": "TNPSC AE Civil" | "TNPSC JDO Code 443" | "TNPSC Mech 399" | "TNPSC EEE 400" | "TNPSC General Studies" | "GATE Civil" | "SSC-JE"
}`;
    try {
        const raw = await generateAiTextReply(prompt, text, [], 180, 'deepseek-chat');
        const m = String(raw || '').match(/\{[\s\S]*\}/);
        if (m) {
            const parsed = JSON.parse(m[0]);
            return {
                reminderType: parsed.reminderType === 'daily_quiz' ? 'daily_quiz' : 'reminder',
                scheduleType: parsed.scheduleType === 'daily' || parsed.reminderType === 'daily_quiz' ? 'daily' : 'once',
                timeIst: /^\d{1,2}:\d{2}$/.test(String(parsed.timeIst || '')) ? String(parsed.timeIst).padStart(5, '0') : '07:00',
                dayOffset: Number(parsed.dayOffset) === 1 ? 1 : 0,
                addMinutes: Math.max(0, parseInt(parsed.addMinutes, 10) || 0),
                topic: String(parsed.topic || 'Study Revision').slice(0, 120),
                examStream: String(parsed.examStream || 'TNPSC AE Civil').slice(0, 60),
            };
        }
    } catch {}

    const isQuiz = /daily\s*(quiz|mcq)|morning\s*quiz/i.test(text);
    const isDaily = /\bdaily\b|\bevery\s*day\b/i.test(text) || isQuiz;
    return {
        reminderType: isQuiz ? 'daily_quiz' : 'reminder',
        scheduleType: isDaily ? 'daily' : 'once',
        timeIst: '07:00',
        dayOffset: /\btomorrow\b/i.test(text) ? 1 : 0,
        addMinutes: 0,
        topic: isQuiz ? 'Daily 3 High-Yield MCQs' : text.replace(REMINDER_CREATE_RE, '').trim().slice(0, 100) || 'Exam Revision',
        examStream: 'TNPSC AE Civil',
    };
}

export async function handleReminderIntent({ text, platform, chatId, botSlug = 'main-student', studentLabel = null, history = [] }) {
    const cleanText = String(text || '').trim();

    if (REMINDER_STOP_RE.test(cleanText)) {
        await supabaseAdmin
            .from('student_reminders')
            .update({ is_active: false })
            .eq('chat_id', String(chatId))
            .eq('is_active', true);
        return {
            handled: true,
            reply: 'Done! Turned off all your active study reminders & daily quiz alerts. You can set a new one anytime (e.g. "Remind me daily at 7 AM to revise RCC").',
        };
    }

    if (REMINDER_LIST_RE.test(cleanText)) {
        const { data } = await supabaseAdmin
            .from('student_reminders')
            .select('reminder_type, topic, schedule_type, time_ist, streak_count')
            .eq('chat_id', String(chatId))
            .eq('is_active', true)
            .order('created_at', { ascending: false })
            .limit(5);
        if (!data || data.length === 0) {
            return {
                handled: true,
                reply: 'You have no active reminders right now. Try: "Remind me daily at 7 AM to revise Surveying" or "Daily quiz at 6:30 AM".',
            };
        }
        const lines = data.map((r, idx) =>
            `${idx + 1}. ${r.reminder_type === 'daily_quiz' ? '⚡ Daily Quiz' : '⏰ Reminder'}: ${r.topic} (${r.schedule_type === 'daily' ? 'Daily' : 'Once'} at ${formatIstTime12h(r.time_ist)}${r.streak_count > 0 ? ` • 🔥 ${r.streak_count}d streak` : ''})`
        );
        return {
            handled: true,
            reply: `Your Active Study Reminders:\n${lines.join('\n')}\n\nSay "stop reminders" anytime to pause.`,
        };
    }

    if (REMINDER_CREATE_RE.test(cleanText)) {
        const parsed = await parseReminderRequest(cleanText, history);
        const nextRunAt = computeNextRunUtc(parsed);

        if (parsed.reminderType === 'daily_quiz') {
            await supabaseAdmin
                .from('student_reminders')
                .update({ is_active: false })
                .eq('chat_id', String(chatId))
                .eq('reminder_type', 'daily_quiz')
                .eq('is_active', true);
        }

        const { error } = await supabaseAdmin.from('student_reminders').insert({
            platform,
            chat_id: String(chatId),
            bot_slug: botSlug,
            student_label: studentLabel,
            reminder_type: parsed.reminderType,
            topic: parsed.topic,
            exam_stream: parsed.examStream,
            schedule_type: parsed.scheduleType,
            time_ist: parsed.timeIst,
            next_run_at: nextRunAt,
            is_active: true,
        });
        if (error) throw error;

        const timeLabel = parsed.addMinutes > 0
            ? `in ${parsed.addMinutes} min`
            : `${formatIstTime12h(parsed.timeIst)}${parsed.scheduleType === 'daily' ? ' (Daily)' : parsed.dayOffset === 1 ? ' (Tomorrow)' : ''}`;

        const reply = parsed.reminderType === 'daily_quiz'
            ? `✅ Daily Quiz set for ${formatIstTime12h(parsed.timeIst)} (${parsed.examStream})!\nI'll send you 3 high-yield MCQs every day and track your 🔥 streak. Say "stop reminders" anytime to pause.`
            : `✅ Reminder set for ${timeLabel}!\n📌 Topic: ${parsed.topic}\nI'll ping you right here on time. Say "my reminders" to view or "stop reminders" to cancel.`;

        return { handled: true, reply };
    }

    return { handled: false };
}
