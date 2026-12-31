import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import {
    SOM_VISUAL_CHARTS,
    sanitizePlainMath,
    loadMentorChatHistory,
    saveMentorChatTurn,
    generateStudyMentorReply,
    checkBotRateLimit,
} from '@/lib/aiStudyMentor';
import { extractTelegramMedia, handleTelegramMediaTurn } from '@/lib/telegramMedia';
import { isReminderIntent, handleReminderIntent } from '@/lib/studentReminders';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HANDOFF_RE = /\b(payment|upi|gpay|phonepe|paytm|refund|receipt|transaction|call me|talk to sir|speak to sir|mahesh sir|your number|contact number|phone number|helpline)\b/i;
const COMPLAINT_ALERT_RE = /\b(no content|not working|not opening|cheating|same qns|wrong answer|error|failed)\b/i;

async function loadTelegramSimContext(telegramUserId) {
    if (!telegramUserId) return { simLead: null, simTurns: [] };
    try {
        const uid = Number(telegramUserId);
        if (!Number.isFinite(uid) || uid <= 0) return { simLead: null, simTurns: [] };
        const [leadRes, msgRes] = await Promise.all([
            supabaseAdmin
                .from('telegram_outreach_leads')
                .select('inferred_exam, pain_point, first_name, category')
                .eq('telegram_user_id', uid)
                .limit(1)
                .maybeSingle(),
            supabaseAdmin
                .from('telegram_outreach_messages')
                .select('role, message, created_at')
                .eq('telegram_user_id', uid)
                .order('created_at', { ascending: false })
                .limit(8),
        ]);
        const simTurns = (msgRes.data || [])
            .reverse()
            .map((r) => ({
                role: r.role === 'assistant' ? 'model' : 'user',
                text: String(r.message || ''),
            }))
            .filter((r) => r.text);
        return { simLead: leadRes.data || null, simTurns };
    } catch {
        return { simLead: null, simTurns: [] };
    }
}

function mergeHistoryWithSim(botHistory = [], simLead = null, simTurns = []) {
    const merged = [];
    if (simLead?.inferred_exam) {
        merged.push({
            role: 'user',
            text: `[Known student profile from prior Telegram chat: Target Exam = ${simLead.inferred_exam}${simLead.pain_point ? `, Focus = ${simLead.pain_point}` : ''}]`,
        });
        merged.push({
            role: 'model',
            text: `Got it, I will continue helping with ${simLead.inferred_exam} without re-asking basic onboarding questions.`,
        });
    }
    for (const t of simTurns) {
        if (merged.length === 0 && t.role !== 'user') continue;
        if (merged.length > 0 && merged[merged.length - 1].role === t.role) {
            merged[merged.length - 1].text += `\n${t.text}`;
        } else {
            merged.push({ ...t });
        }
    }
    for (const b of botHistory) {
        if (merged.length === 0 && b.role !== 'user') continue;
        if (merged.length > 0 && merged[merged.length - 1].role === b.role) {
            merged[merged.length - 1].text += `\n${b.text}`;
        } else {
            merged.push({ ...b });
        }
    }
    return merged.slice(-16);
}

const processedUpdates = new Map();
function isDuplicateUpdate(updateId) {
    if (!updateId) return false;
    const now = Date.now();
    for (const [k, ts] of processedUpdates) {
        if (now - ts > 5 * 60 * 1000) processedUpdates.delete(k);
    }
    if (processedUpdates.has(updateId)) return true;
    processedUpdates.set(updateId, now);
    return false;
}

function getStudentBotToken() {
    return (process.env.TELEGRAM_STUDENT_BOT_TOKEN || '').trim();
}

async function callTelegram(token, method, payload) {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
    });
    return res.json().catch(() => ({ ok: false }));
}

const CIVIL_QUIZ_TOPICS = [
    'Surveying (Levelling, Compass, Theodolite, Curves)',
    'RCC Design (IS 456:2000 Limit State, Beams, Slabs, Columns)',
    'Geotechnical Engineering (Soil Index Properties, Permeability, Shear Strength, Bearing Capacity)',
    'Environmental Engineering (Water Quality IS 10500, BOD, Sewage Treatment, Air/Noise)',
    'Fluid Mechanics & Hydraulics (Bernoulli, Pipe Flow, Open Channel Manning/Chezy, Pumps)',
    'Transportation Engineering (IRC Geometric Design, Bitumen Tests, Traffic, Railways)',
    'Construction Materials (Cement Bogue Compounds, Concrete Mix, Bricks, Timber)',
    'Steel Structures (IS 800, Bolted/Welded Connections, Tension/Compression Members)',
    'Estimating, Costing & CPM/PERT (Earthwork, Valuation, Critical Path, Float)',
    'Strength of Materials (Bending Equation, Torsion, Columns Euler/Rankine, Principal Stresses)',
];

const MECH_QUIZ_TOPICS = [
    'Thermodynamics (Laws, Entropy, Carnot, Otto/Diesel Cycles)',
    'Fluid Mechanics & Hydraulic Machines (Turbines, Centrifugal Pumps, Bernoulli)',
    'Theory of Machines & Vibrations (Gears, Flywheel, Governors, Balancing)',
    'Manufacturing & Production (Casting, Welding, Metal Cutting, Metrology)',
    'Strength of Materials & Machine Design (Torsion, Principal Stresses, Fatigue)',
];

const EEE_QUIZ_TOPICS = [
    'Electric Circuits & Networks (KVL/KCL, Thevenin, Resonance, Three-Phase)',
    'Electrical Machines (Transformers, Induction Motors, Synchronous Machines, DC Machines)',
    'Power Systems (Transmission Lines, Fault Analysis, Switchgear & Protection)',
    'Control Systems & Measurements (Bode/Root Locus, Routh Stability, Bridges, CRO)',
    'Power Electronics & Analog/Digital Electronics (Rectifiers, MOSFET/IGBT, Op-Amps)',
];

function pickQuizTopic(history = []) {
    const userMsgs = history.filter((h) => h.role === 'user').map((h) => h.text || '');
    let pool = CIVIL_QUIZ_TOPICS;
    for (let i = userMsgs.length - 1; i >= 0; i--) {
        const t = userMsgs[i].toLowerCase();
        if (/\b(eee|electrical|code\s*:?\s*400|eee\s*400|power system|transformer|induction motor)\b/i.test(t)) {
            pool = EEE_QUIZ_TOPICS;
            break;
        }
        if (/\b(mech|mechanical|code\s*:?\s*399|mech\s*399|thermodynamics|ic engine|manufacturing)\b/i.test(t)) {
            pool = MECH_QUIZ_TOPICS;
            break;
        }
        if (/\b(civil|code\s*:?\s*398|code\s*:?\s*443|jdo|surveying|rcc|geotech|soil|construction materials)\b/i.test(t)) {
            pool = CIVIL_QUIZ_TOPICS;
            break;
        }
    }
    return pool[Math.floor(Math.random() * pool.length)];
}

function getRequestedSubjectLock(history = []) {
    const userMsgs = history.filter((h) => h.role === 'user').slice(-6);
    for (let i = userMsgs.length - 1; i >= 0; i--) {
        const text = (userMsgs[i].text || '').trim();
        if (!text || text.startsWith('Give me 1 high-yield MCQ') || text.startsWith('Option ') || text.startsWith('I am preparing for ')) {
            continue;
        }
        if (/\b(only|stick to|continue with|ask me|based on|focus on)\b/i.test(text) && text.length <= 200) {
            return text;
        }
    }
    return null;
}

function hasMcqOptions(text) {
    return /\bA\)\s*\S+/.test(text) && /\bB\)\s*\S+/.test(text) && /\bC\)\s*\S+/.test(text) && /\bD\)\s*\S+/.test(text);
}

function buildMcqKeyboard() {
    return {
        inline_keyboard: [
            [
                { text: 'A', callback_data: 'ans:A' },
                { text: 'B', callback_data: 'ans:B' },
                { text: 'C', callback_data: 'ans:C' },
                { text: 'D', callback_data: 'ans:D' },
            ],
        ],
    };
}

function buildNextMcqKeyboard() {
    return {
        inline_keyboard: [
            [
                { text: '⚡ Next MCQ', callback_data: 'cmd:quiz' },
                { text: '🛒 Store & Tests', url: 'https://maheshiesacademy.edustacks.co.in/store' },
            ],
        ],
    };
}

function buildStartKeyboard() {
    return {
        inline_keyboard: [
            [
                { text: 'TNPSC AE / CTS Civil', callback_data: 'exam:TNPSC AE Civil' },
                { text: 'JDO (Code 443)', callback_data: 'exam:TNPSC JDO Code 443' },
            ],
            [
                { text: 'Mech (399) / EEE (400)', callback_data: 'exam:TNPSC Mech 399 or EEE 400' },
                { text: 'GATE / SSC-JE', callback_data: 'exam:GATE / SSC-JE' },
            ],
            [
                { text: '⚡ Practice 1 MCQ', callback_data: 'cmd:quiz' },
                { text: '📊 SOM Charts', callback_data: 'cmd:charts' },
            ],
            [
                { text: '📚 Free 150k+ PYQs', url: 'https://maheshiesacademy.edustacks.co.in/questions-bank' },
                { text: '🛒 Store & Tests', url: 'https://maheshiesacademy.edustacks.co.in/store' },
            ],
        ],
    };
}

async function notifyAdminOfHandoff({ fromUser, chatId, text }) {
    const adminToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const adminIds = (process.env.TELEGRAM_ADMIN_CHAT_IDS || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    if (!adminToken || adminIds.length === 0) return;

    const name = [fromUser?.first_name, fromUser?.last_name].filter(Boolean).join(' ') || 'Student';
    const handle = fromUser?.username ? `@${fromUser.username}` : `Chat ${chatId}`;
    const alertText = `📩 Student Telegram Handoff\nFrom: ${name} (${handle})\nMessage: ${String(text || '').slice(0, 500)}`;

    await Promise.all(
        adminIds.map((id) =>
            callTelegram(adminToken, 'sendMessage', {
                chat_id: id,
                text: alertText,
            }).catch(() => {})
        )
    );
}

export async function GET() {
    const hasToken = Boolean(getStudentBotToken());
    return NextResponse.json({
        status: hasToken ? 'online' : 'missing_token',
        service: 'Mahesh IES Student AI Learning Assistant (Telegram)',
        timestamp: new Date().toISOString(),
    });
}

export async function POST(req) {
    try {
        const token = getStudentBotToken();
        if (!token) {
            console.warn('[Telegram Student Bot] TELEGRAM_STUDENT_BOT_TOKEN is not configured.');
            return NextResponse.json({ ok: false, error: 'Missing TELEGRAM_STUDENT_BOT_TOKEN' });
        }

        const update = await req.json().catch(() => ({}));
        const updateId = update?.update_id;
        if (isDuplicateUpdate(updateId)) {
            return NextResponse.json({ ok: true, ignored: 'duplicate_update' });
        }

        const cb = update?.callback_query;
        const msg = cb?.message || update?.message;
        const chatId = msg?.chat?.id;
        const fromUser = cb?.from || msg?.from;

        if (!chatId || (msg?.chat?.type && msg.chat.type !== 'private')) {
            return NextResponse.json({ ok: true, ignored: 'non_private_or_empty' });
        }

        if (cb?.id) {
            await callTelegram(token, 'answerCallbackQuery', { callback_query_id: cb.id }).catch(() => {});
        }

        const rawText = cb ? String(cb.data || '') : String(msg?.text || '').trim();
        const mediaInfo = !cb && (msg?.photo || msg?.voice || msg?.audio) ? await extractTelegramMedia({ token, msg }) : null;
        if (!rawText && !mediaInfo) {
            return NextResponse.json({ ok: true, ignored: 'empty_text' });
        }

        const senderLabel = fromUser?.username
            ? `@${fromUser.username}`
            : ([fromUser?.first_name, fromUser?.last_name].filter(Boolean).join(' ') || null);

        // Clear inline buttons once tapped so the student doesn't accidentally double-tap
        if (cb && (rawText.startsWith('ans:') || rawText.startsWith('exam:') || rawText === 'cmd:quiz') && cb.message?.message_id) {
            await callTelegram(token, 'editMessageReplyMarkup', {
                chat_id: chatId,
                message_id: cb.message.message_id,
                reply_markup: { inline_keyboard: [] },
            }).catch(() => {});
        }

        const dbChatId = `tg_${chatId}`;
        const dedupMsgId = updateId ? `tg_u_${updateId}` : null;
        if (dedupMsgId) {
            const { data: dupRow } = await supabaseAdmin
                .from('openwa_chat_messages')
                .select('id')
                .eq('wa_message_id', dedupMsgId)
                .limit(1);
            if (dupRow && dupRow.length > 0) {
                return NextResponse.json({ ok: true, ignored: 'db_duplicate_update' });
            }
        }

        if (!cb) {
            const rateCheck = await checkBotRateLimit({ chatId: dbChatId, isMedia: Boolean(mediaInfo), text: rawText });
            if (rateCheck.blocked) {
                if (rateCheck.notifyOnce && rateCheck.reply) {
                    await callTelegram(token, 'sendMessage', { chat_id: chatId, text: rateCheck.reply });
                    await saveMentorChatTurn({ chatId: dbChatId, phone: senderLabel ? senderLabel.slice(0, 60) : null, role: 'user', message: rawText || '[Media]', waMessageId: dedupMsgId });
                }
                return NextResponse.json({ ok: true, action: rateCheck.reason });
            }
        }

        if (mediaInfo) {
            await callTelegram(token, 'sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {});
            const [rawBotHistory, simCtx] = await Promise.all([
            loadMentorChatHistory(dbChatId),
            loadTelegramSimContext(fromUser?.id),
        ]);
        const history = mergeHistoryWithSim(rawBotHistory, simCtx.simLead, simCtx.simTurns);

        // 5b. Student Study Reminders & Daily Morning Quiz Streak
        if (!cb && isReminderIntent(rawText)) {
            const remRes = await handleReminderIntent({
                text: rawText,
                platform: 'telegram',
                chatId: dbChatId,
                botSlug: 'main-student',
                studentLabel: senderLabel,
                history,
            });
            if (remRes.handled) {
                await callTelegram(token, 'sendMessage', { chat_id: chatId, text: remRes.reply });
                await Promise.allSettled([
                    saveMentorChatTurn({ chatId: dbChatId, phone: senderLabel ? senderLabel.slice(0, 60) : null, role: 'user', message: rawText, waMessageId: dedupMsgId }),
                    saveMentorChatTurn({ chatId: dbChatId, phone: senderLabel ? senderLabel.slice(0, 60) : null, role: 'model', message: remRes.reply }),
                ]);
                return NextResponse.json({ ok: true, action: 'student_reminder' });
            }
        }
            const resMedia = await handleTelegramMediaTurn({
                token,
                chatId,
                dbChatId,
                senderLabel,
                dedupMsgId,
                botSlug: 'main-student',
                mediaInfo,
                history,
                onSupportMedia: (logText) => notifyAdminOfHandoff({ fromUser, chatId, text: logText }),
            });
            return NextResponse.json(resMedia);
        }

        // 1. /start command or simple greeting
        if (rawText === '/start' || /^(hi|hello|hey|vanakkam|start)[!.\s]*$/i.test(rawText)) {
            const { simLead } = await loadTelegramSimContext(fromUser?.id);
            const name = fromUser?.first_name ? ` ${fromUser.first_name}` : '';
            const welcome = simLead?.inferred_exam
                ? [
                      `Welcome back${name}! Continuing your ${simLead.inferred_exam} preparation.`,
                      ``,
                      `Ask any doubt, type /pyq, or tap /quiz to practice right away!`,
                  ].join('\n')
                : [
                      `Vanakkam${name}! Welcome to Mahesh IES Academy's AI Study Assistant.`,
                      ``,
                      `Ask any Civil / Mechanical / EEE / GS doubt, tap an exam below, or try /quiz for a quick MCQ!`,
                  ].join('\n');
            await callTelegram(token, 'sendMessage', {
                chat_id: chatId,
                text: welcome,
                reply_markup: buildStartKeyboard(),
            });
            return NextResponse.json({ ok: true, action: 'start' });
        }

        // 2. /charts or cmd:charts -> Send 7 high-res SOM & Structural Analysis charts
        if (rawText === '/charts' || rawText === 'cmd:charts') {
            await callTelegram(token, 'sendMessage', {
                chat_id: chatId,
                text: 'Sending your 7 high-res SOM & Structural Analysis formula charts...',
            });
            for (const chart of SOM_VISUAL_CHARTS) {
                const res = await callTelegram(token, 'sendPhoto', {
                    chat_id: chatId,
                    photo: chart.url,
                    caption: chart.title,
                });
                if (!res?.ok) {
                    await callTelegram(token, 'sendMessage', {
                        chat_id: chatId,
                        text: `${chart.title}\n${chart.url}`,
                    });
                }
            }
            await callTelegram(token, 'sendMessage', {
                chat_id: chatId,
                text: 'Saved! Which exam or subject would you like to practice next? (Or tap /quiz)',
            });
            return NextResponse.json({ ok: true, action: 'sent_charts' });
        }

        // 3. /pyq
        if (rawText === '/pyq') {
            await callTelegram(token, 'sendMessage', {
                chat_id: chatId,
                text: 'Practice 150,000+ free solved PYQs by subject & exam here:\nhttps://maheshiesacademy.edustacks.co.in/questions-bank',
            });
            return NextResponse.json({ ok: true, action: 'sent_pyq_link' });
        }

        // 4. /courses
        if (rawText === '/courses') {
            await callTelegram(token, 'sendMessage', {
                chat_id: chatId,
                text: 'Explore our Online Test Series, Master eNotes & Chapterwise PYQ E-Booklets (Civil, Mech 399, EEE 400, JDO 443, GATE, SSC-JE):\nhttps://maheshiesacademy.edustacks.co.in/store\n\nTell me your target exam and I can recommend the exact course!',
            });
            return NextResponse.json({ ok: true, action: 'sent_courses_link' });
        }

        // 5. Human handoff (/talk_to_sir or payment/UPI/call requests)
        if (rawText === '/talk_to_sir' || HANDOFF_RE.test(rawText)) {
            await callTelegram(token, 'sendMessage', {
                chat_id: chatId,
                text: 'Sure, give me a moment — I have forwarded your message to Mahesh Sir and our team will get back to you shortly.',
            });
            await notifyAdminOfHandoff({ fromUser, chatId, text: rawText });
            await saveMentorChatTurn({ chatId: dbChatId, role: 'user', message: rawText, waMessageId: dedupMsgId });
            return NextResponse.json({ ok: true, action: 'human_handoff' });
        }

        const [rawBotHistory, simCtx] = await Promise.all([
            loadMentorChatHistory(dbChatId),
            loadTelegramSimContext(fromUser?.id),
        ]);
        const history = mergeHistoryWithSim(rawBotHistory, simCtx.simLead, simCtx.simTurns);

        // 5b. Student Study Reminders & Daily Morning Quiz Streak
        if (!cb && isReminderIntent(rawText)) {
            const remRes = await handleReminderIntent({
                text: rawText,
                platform: 'telegram',
                chatId: dbChatId,
                botSlug: 'main-student',
                studentLabel: senderLabel,
                history,
            });
            if (remRes.handled) {
                await callTelegram(token, 'sendMessage', { chat_id: chatId, text: remRes.reply });
                await Promise.allSettled([
                    saveMentorChatTurn({ chatId: dbChatId, phone: senderLabel ? senderLabel.slice(0, 60) : null, role: 'user', message: rawText, waMessageId: dedupMsgId }),
                    saveMentorChatTurn({ chatId: dbChatId, phone: senderLabel ? senderLabel.slice(0, 60) : null, role: 'model', message: remRes.reply }),
                ]);
                return NextResponse.json({ ok: true, action: 'student_reminder' });
            }
        }

        // 6. Map commands / inline callbacks into natural user prompts for the AI mentor
        let userPromptText = rawText;
        if (rawText === '/quiz' || rawText === 'cmd:quiz') {
            const lockedTopic = getRequestedSubjectLock(history);
            if (lockedTopic) {
                userPromptText = `Give me 1 high-yield MCQ strictly matching my requested topic/syllabus ("${lockedTopic}") with 4 distinct options (A, B, C, D) on separate lines. Do NOT repeat any recent question and do NOT reveal the answer yet.`;
            } else {
                const topic = pickQuizTopic(history);
                userPromptText = `Give me 1 high-yield MCQ on ${topic} with 4 distinct options (A, B, C, D) on separate lines. Do NOT repeat any recent question and do NOT reveal the answer yet.`;
            }
        } else if (rawText.startsWith('ans:')) {
            const choice = rawText.slice(4).trim();
            userPromptText = `Option ${choice}`;
        } else if (rawText.startsWith('exam:')) {
            const examName = rawText.slice(5).trim();
            userPromptText = `I am preparing for ${examName}. Suggest how to start, share the matching course URL from the catalog, and ask me 1 quick MCQ (without revealing the answer).`;
        }

        // Deduplicate rapid identical callback/message taps within 15 seconds (e.g. double-taps across serverless instances)
        const { data: latestMsg } = await supabaseAdmin
            .from('openwa_chat_messages')
            .select('role, message, created_at')
            .eq('chat_id', dbChatId)
            .order('created_at', { ascending: false })
            .limit(1);
        if (latestMsg && latestMsg.length > 0) {
            const last = latestMsg[0];
            const ageMs = Date.now() - new Date(last.created_at).getTime();
            if (last.role === 'user' && last.message === userPromptText && ageMs < 15000) {
                return NextResponse.json({ ok: true, ignored: 'rapid_duplicate' });
            }
        }

        await saveMentorChatTurn({
            chatId: dbChatId,
            phone: senderLabel ? senderLabel.slice(0, 60) : null,
            role: 'user',
            message: userPromptText,
            waMessageId: dedupMsgId,
        });

        await callTelegram(token, 'sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {});

        const rawReply = await generateStudyMentorReply(userPromptText, history, { platform: 'telegram', chatId: dbChatId });
        if (!rawReply) {
            await callTelegram(token, 'sendMessage', {
                chat_id: chatId,
                text: 'Sorry, I am having a brief hiccup right now. Please try again in a few seconds!',
            });
            return NextResponse.json({ ok: false, error: 'AI unavailable' });
        }

        const reply = sanitizePlainMath(rawReply);
        const replyHasMcq = hasMcqOptions(reply);
        const isAnswerFeedback = rawText.startsWith('ans:') && !replyHasMcq;
        const sendPayload = {
            chat_id: chatId,
            text: reply,
            ...(replyHasMcq
                ? { reply_markup: buildMcqKeyboard() }
                : isAnswerFeedback
                  ? { reply_markup: buildNextMcqKeyboard() }
                  : {}),
        };

        const sendRes = await callTelegram(token, 'sendMessage', sendPayload);
        await saveMentorChatTurn({
            chatId: dbChatId,
            phone: senderLabel ? senderLabel.slice(0, 60) : null,
            role: 'model',
            message: reply,
            waMessageId: sendRes?.result?.message_id ? `tg_m_${sendRes.result.message_id}` : null,
        });
        if (COMPLAINT_ALERT_RE.test(rawText)) {
            await notifyAdminOfHandoff({ fromUser, chatId, text: `[Complaint/Issue] ${rawText}` });
        }

        return NextResponse.json({ ok: true, action: 'ai_student_reply', chatId });
    } catch (err) {
        console.error('[Telegram Student Webhook Error]:', err);
        return NextResponse.json({ ok: true });
    }
}
