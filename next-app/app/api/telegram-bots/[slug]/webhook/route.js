import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import {
    sanitizePlainMath,
    loadMentorChatHistory,
    saveMentorChatTurn,
    generateStudyMentorReply,
    checkBotRateLimit,
} from '@/lib/aiStudyMentor';
import { extractTelegramMedia, handleTelegramMediaTurn } from '@/lib/telegramMedia';
import { loadTelegramSimContext, mergeHistoryWithSim } from '@/lib/server/telegramSimSync';
import { detectAndLogUnmetCourseDemand } from '@/lib/server/demandHunter';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HANDOFF_RE = /\b(payment|upi|gpay|phonepe|paytm|refund|receipt|transaction|call me|talk to sir|speak to sir|mahesh sir|your number|contact number|phone number|helpline)\b/i;
const COMPLAINT_ALERT_RE = /\b(no content|not working|not opening|cheating|same qns|wrong answer|error|failed)\b/i;

const botCache = new Map();
const processedUpdates = new Map();

function isDuplicateUpdate(key) {
    if (!key) return false;
    const now = Date.now();
    for (const [k, ts] of processedUpdates) {
        if (now - ts > 5 * 60 * 1000) processedUpdates.delete(k);
    }
    if (processedUpdates.has(key)) return true;
    processedUpdates.set(key, now);
    return false;
}

async function getBotConfig(slug) {
    const cached = botCache.get(slug);
    if (cached && Date.now() - cached.at < 5 * 60 * 1000) {
        return cached.data;
    }
    const { data, error } = await supabaseAdmin
        .from('telegram_bots')
        .select('*')
        .eq('slug', slug)
        .eq('is_active', true)
        .maybeSingle();
    if (error || !data) return null;
    botCache.set(slug, { data, at: Date.now() });
    return data;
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

function buildNextMcqKeyboard(botConfig) {
    const storeUrl = botConfig.coupon_code
        ? `https://maheshiesacademy.edustacks.co.in/store?utm_source=tg_${encodeURIComponent(botConfig.slug)}&coupon=${encodeURIComponent(botConfig.coupon_code)}`
        : `https://maheshiesacademy.edustacks.co.in/store?utm_source=tg_${encodeURIComponent(botConfig.slug)}`;
    return {
        inline_keyboard: [
            [
                { text: '⚡ Next MCQ', callback_data: 'cmd:quiz' },
                { text: '🛒 Store & Tests', url: storeUrl },
            ],
        ],
    };
}

function buildStartKeyboard(botConfig) {
    const customRows = Array.isArray(botConfig.start_buttons) && botConfig.start_buttons.length > 0
        ? botConfig.start_buttons
        : [];
    const storeUrl = botConfig.coupon_code
        ? `https://maheshiesacademy.edustacks.co.in/store?utm_source=tg_${encodeURIComponent(botConfig.slug)}&coupon=${encodeURIComponent(botConfig.coupon_code)}`
        : `https://maheshiesacademy.edustacks.co.in/store?utm_source=tg_${encodeURIComponent(botConfig.slug)}`;
    const pyqUrl = botConfig.free_pyq_url || 'https://maheshiesacademy.edustacks.co.in/questions-bank';

    return {
        inline_keyboard: [
            ...customRows,
            [
                { text: '⚡ Practice 1 MCQ', callback_data: 'cmd:quiz' },
                { text: '📚 Free PYQs', url: pyqUrl },
            ],
            [
                { text: '🛒 Courses & Tests', url: storeUrl },
            ],
        ],
    };
}

function pickTopicFromBot(botConfig, history = []) {
    const allTopics = Array.isArray(botConfig.quiz_topics) && botConfig.quiz_topics.length > 0
        ? botConfig.quiz_topics
        : [botConfig.subject_stream || botConfig.exam_category || 'Core Syllabus'];

    const recentUserText = history
        .filter((h) => h.role === 'user')
        .slice(-10)
        .map((h) => String(h.text || '').toLowerCase())
        .join(' ');

    const wantsCivil = /\b(civil|aee|ae|overseer|som|rcc|geotech|surveying)\b/i.test(recentUserText)
        && !/\b(mech|mechanical|eee|electrical)\b/i.test(recentUserText);
    const wantsMech = /\b(mech|mechanical|thermodynamics|manufacturing)\b/i.test(recentUserText);
    const wantsEee = /\b(eee|electrical|power system|transformer|circuits)\b/i.test(recentUserText);

    let filtered = allTopics;
    if (wantsCivil) {
        const sub = allTopics.filter((t) => !/\b(mechanical|electrical|eee)\b/i.test(t));
        if (sub.length > 0) filtered = sub;
    } else if (wantsMech) {
        const sub = allTopics.filter((t) => !/\b(civil|electrical|eee)\b/i.test(t));
        if (sub.length > 0) filtered = sub;
    } else if (wantsEee) {
        const sub = allTopics.filter((t) => !/\b(civil|mechanical)\b/i.test(t));
        if (sub.length > 0) filtered = sub;
    }

    return filtered[Math.floor(Math.random() * filtered.length)];
}

function extractIndianPhone(text) {
    const m = String(text || '').match(/(?:\+?91[\s-]?)?([6-9]\d{9})\b/);
    return m ? m[1] : null;
}

async function upsertLead({ botSlug, chatId, fromUser, phone = null }) {
    try {
        const { data: existing } = await supabaseAdmin
            .from('telegram_bot_leads')
            .select('id, phone')
            .eq('bot_slug', botSlug)
            .eq('chat_id', String(chatId))
            .maybeSingle();

        if (existing) {
            await supabaseAdmin
                .from('telegram_bot_leads')
                .update({
                    phone: phone || existing.phone || null,
                    first_name: fromUser?.first_name || null,
                    last_name: fromUser?.last_name || null,
                    username: fromUser?.username || null,
                    last_active_at: new Date().toISOString(),
                })
                .eq('id', existing.id);
            return phone || existing.phone || null;
        }

        await supabaseAdmin.from('telegram_bot_leads').insert({
            bot_slug: botSlug,
            chat_id: String(chatId),
            phone: phone || null,
            first_name: fromUser?.first_name || null,
            last_name: fromUser?.last_name || null,
            username: fromUser?.username || null,
        });
        return phone || null;
    } catch (err) {
        console.warn('[Multi-Bot Lead] upsert error:', err?.message);
        return phone || null;
    }
}

async function notifyAdminOfHandoff({ botConfig, fromUser, chatId, text }) {
    const adminToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const adminIds = (process.env.TELEGRAM_ADMIN_CHAT_IDS || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    if (!adminToken || adminIds.length === 0) return;

    const name = [fromUser?.first_name, fromUser?.last_name].filter(Boolean).join(' ') || 'Student';
    const handle = fromUser?.username ? `@${fromUser.username}` : `Chat ${chatId}`;
    const alertText = `📩 Student Telegram Handoff\nBot: ${botConfig.name} (${botConfig.state} · ${botConfig.subject_stream})\nFrom: ${name} (${handle})\nMessage: ${String(text || '').slice(0, 500)}`;

    await Promise.all(
        adminIds.map((id) =>
            callTelegram(adminToken, 'sendMessage', {
                chat_id: id,
                text: alertText,
            }).catch(() => {})
        )
    );
}

export async function GET(_req, context) {
    const { slug } = await context.params;
    const botConfig = await getBotConfig(slug);
    return NextResponse.json({
        status: botConfig ? 'online' : 'not_found_or_inactive',
        slug,
        name: botConfig?.name || null,
        timestamp: new Date().toISOString(),
    });
}

export async function POST(req, context) {
    try {
        const { slug } = await context.params;
        const botConfig = await getBotConfig(slug);
        if (!botConfig) {
            return NextResponse.json({ ok: false, error: 'Bot not found or inactive' }, { status: 404 });
        }

        const secretHeader = req.headers.get('x-telegram-bot-api-secret-token') || '';
        if (botConfig.webhook_secret && secretHeader !== botConfig.webhook_secret) {
            return NextResponse.json({ ok: false, error: 'Invalid webhook secret' }, { status: 401 });
        }

        const token = botConfig.bot_token;
        const update = await req.json().catch(() => ({}));
        const updateId = update?.update_id;
        if (isDuplicateUpdate(`${slug}:${updateId}`)) {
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

        // Handle 1-tap Phone Number Share (Lead Capture)
        if (msg?.contact?.phone_number) {
            const savedPhone = await upsertLead({
                botSlug: slug,
                chatId,
                fromUser,
                phone: msg.contact.phone_number,
            });
            const pyqUrl = botConfig.free_pyq_url || 'https://maheshiesacademy.edustacks.co.in/questions-bank';
            const couponLine = botConfig.coupon_code
                ? `\n🎁 Exclusive Discount Code: ${botConfig.coupon_code}`
                : '';
            await callTelegram(token, 'sendMessage', {
                chat_id: chatId,
                text: `Thank you! Your number (${savedPhone}) is verified.${couponLine}\n\n📚 Free PYQs: ${pyqUrl}\n\nTap /quiz anytime to practice ${botConfig.subject_stream} MCQs!`,
                reply_markup: { remove_keyboard: true },
            });
            return NextResponse.json({ ok: true, action: 'contact_captured' });
        }

        const rawText = cb ? String(cb.data || '') : String(msg?.text || '').trim();
        const mediaInfo = !cb && (msg?.photo || msg?.voice || msg?.audio) ? await extractTelegramMedia({ token, msg }) : null;
        if (!rawText && !mediaInfo) {
            return NextResponse.json({ ok: true, ignored: 'empty_text' });
        }

        const typedPhone = cb ? null : extractIndianPhone(rawText);
        const knownPhone = await upsertLead({ botSlug: slug, chatId, fromUser, phone: typedPhone });
        const senderLabel = knownPhone
            || (fromUser?.username ? `@${fromUser.username}` : ([fromUser?.first_name, fromUser?.last_name].filter(Boolean).join(' ') || null));

        if (cb && (rawText.startsWith('ans:') || rawText.startsWith('exam:') || rawText === 'cmd:quiz') && cb.message?.message_id) {
            await callTelegram(token, 'editMessageReplyMarkup', {
                chat_id: chatId,
                message_id: cb.message.message_id,
                reply_markup: { inline_keyboard: [] },
            }).catch(() => {});
        }

        const dbChatId = `tg_${slug}_${chatId}`;
        const dedupMsgId = updateId ? `tg_${slug}_u_${updateId}` : null;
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
                    await saveMentorChatTurn({ chatId: dbChatId, phone: senderLabel, role: 'user', message: rawText || '[Media]', waMessageId: dedupMsgId, botSlug: slug });
                }
                return NextResponse.json({ ok: true, action: rateCheck.reason });
            }
        }

        if (mediaInfo) {
            await callTelegram(token, 'sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {});

        detectAndLogUnmetCourseDemand({
            message: rawText,
            channel: 'telegram',
            contactId: String(chatId),
            contactName: fromUser?.first_name || fromUser?.username || senderLabel,
            botSlug: slug,
        }).catch(() => {});
            const [rawBotHistory, simCtx] = await Promise.all([
            loadMentorChatHistory(dbChatId),
            loadTelegramSimContext(fromUser?.id),
        ]);
        const history = mergeHistoryWithSim(rawBotHistory, simCtx.simLead, simCtx.simTurns);
            const resMedia = await handleTelegramMediaTurn({
                token,
                chatId,
                dbChatId,
                senderLabel,
                dedupMsgId,
                botSlug: slug,
                mediaInfo,
                history,
                onSupportMedia: (logText) => notifyAdminOfHandoff({ botConfig, fromUser, chatId, text: logText }),
            });
            return NextResponse.json(resMedia);
        }

        // 1. /start
        if (rawText === '/start' || /^(hi|hello|hey|vanakkam|namaskaram|namaste|start)[!.\s]*$/i.test(rawText)) {
            const { simLead } = await loadTelegramSimContext(fromUser?.id);
            const name = fromUser?.first_name ? ` ${fromUser.first_name}` : '';
            const welcome = simLead?.inferred_exam
                ? [
                      `Welcome back${name}! Continuing your ${simLead.inferred_exam} prep with ${botConfig.name}.`,
                      `Stream: ${botConfig.exam_category} (${botConfig.subject_stream})`,
                      ``,
                      `Ask any doubt in ${botConfig.language_mode}, or tap Practice 1 MCQ below!`,
                  ].join('\n')
                : [
                      `Welcome${name}! You are chatting with Mahesh IES Academy's ${botConfig.name}.`,
                      `Stream: ${botConfig.exam_category} (${botConfig.subject_stream}) · ${botConfig.state}`,
                      ``,
                      `Ask any doubt in ${botConfig.language_mode}, or tap Practice 1 MCQ below!`,
                  ].join('\n');
            await callTelegram(token, 'sendMessage', {
                chat_id: chatId,
                text: welcome,
                reply_markup: buildStartKeyboard(botConfig),
            });
            if (!knownPhone) {
                await callTelegram(token, 'sendMessage', {
                    chat_id: chatId,
                    text: `Tap below to share your phone number and unlock free PYQs${botConfig.coupon_code ? ` + coupon ${botConfig.coupon_code}` : ''}:`,
                    reply_markup: {
                        keyboard: [[{ text: '📱 Unlock Free PYQs & Coupon', request_contact: true }]],
                        resize_keyboard: true,
                        one_time_keyboard: true,
                    },
                });
            }
            return NextResponse.json({ ok: true, action: 'start' });
        }

        // 2. /pyq
        if (rawText === '/pyq') {
            await callTelegram(token, 'sendMessage', {
                chat_id: chatId,
                text: `Practice free solved PYQs here:\n${botConfig.free_pyq_url || 'https://maheshiesacademy.edustacks.co.in/questions-bank'}`,
            });
            return NextResponse.json({ ok: true, action: 'sent_pyq_link' });
        }

        // 3. /courses
        if (rawText === '/courses') {
            const storeUrl = botConfig.coupon_code
                ? `https://maheshiesacademy.edustacks.co.in/store?utm_source=tg_${encodeURIComponent(botConfig.slug)}&coupon=${encodeURIComponent(botConfig.coupon_code)}`
                : `https://maheshiesacademy.edustacks.co.in/store?utm_source=tg_${encodeURIComponent(botConfig.slug)}`;
            await callTelegram(token, 'sendMessage', {
                chat_id: chatId,
                text: `Explore ${botConfig.exam_category} (${botConfig.subject_stream}) courses, ENotes & Test Series:\n${storeUrl}${botConfig.coupon_code ? `\nUse code: ${botConfig.coupon_code}` : ''}`,
            });
            return NextResponse.json({ ok: true, action: 'sent_courses_link' });
        }

        // 4. Human handoff
        if (rawText === '/talk_to_sir' || HANDOFF_RE.test(rawText)) {
            await callTelegram(token, 'sendMessage', {
                chat_id: chatId,
                text: 'Sure, give me a moment — I have forwarded your message to Mahesh Sir and our team will get back to you shortly.',
            });
            await notifyAdminOfHandoff({ botConfig, fromUser, chatId, text: rawText });
            await saveMentorChatTurn({ chatId: dbChatId, phone: senderLabel, role: 'user', message: rawText, waMessageId: dedupMsgId, botSlug: slug });
            return NextResponse.json({ ok: true, action: 'human_handoff' });
        }

        const [rawBotHistory, simCtx] = await Promise.all([
            loadMentorChatHistory(dbChatId),
            loadTelegramSimContext(fromUser?.id),
        ]);
        const history = mergeHistoryWithSim(rawBotHistory, simCtx.simLead, simCtx.simTurns);

        let userPromptText = rawText;
        if (rawText === '/quiz' || rawText === 'cmd:quiz') {
            const pickedTopic = pickTopicFromBot(botConfig, history);
            userPromptText = `Give me 1 exam-standard high-yield MCQ specifically on "${pickedTopic}" for ${botConfig.exam_category} (${botConfig.subject_stream}) with 4 options (A, B, C, D) on separate lines, without revealing the answer yet.`;
        } else if (rawText.startsWith('ans:')) {
            userPromptText = `Option ${rawText.slice(4)}`;
        } else if (rawText.startsWith('exam:')) {
            userPromptText = `I am preparing for ${rawText.slice(5)}. Ask me 1 quick high-yield MCQ in that exam's syllabus.`;
        }

        await callTelegram(token, 'sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {});

        detectAndLogUnmetCourseDemand({
            message: rawText,
            channel: 'telegram',
            contactId: String(chatId),
            contactName: fromUser?.first_name || fromUser?.username || senderLabel,
            botSlug: slug,
        }).catch(() => {});

        const rawReply = await generateStudyMentorReply(userPromptText, history, {
            platform: 'telegram',
            botConfig,
            chatId: dbChatId,
        });
        const cleanReply = sanitizePlainMath(rawReply || '').trim()
            || `Could you clarify your ${botConfig.subject_stream} question? You can also tap /quiz for a quick MCQ.`;

        const isMcq = hasMcqOptions(cleanReply);
        const isAnswerFeedback = rawText.startsWith('ans:');

        await callTelegram(token, 'sendMessage', {
            chat_id: chatId,
            text: cleanReply,
            ...(isMcq
                ? { reply_markup: buildMcqKeyboard() }
                : isAnswerFeedback
                    ? { reply_markup: buildNextMcqKeyboard(botConfig) }
                    : {}),
        });

        await saveMentorChatTurn({ chatId: dbChatId, phone: senderLabel, role: 'user', message: userPromptText, waMessageId: dedupMsgId, botSlug: slug });
        await saveMentorChatTurn({ chatId: dbChatId, phone: senderLabel, role: 'model', message: cleanReply, botSlug: slug });
        if (COMPLAINT_ALERT_RE.test(rawText)) {
            await notifyAdminOfHandoff({ botConfig, fromUser, chatId, text: `[Complaint/Issue] ${rawText}` });
        }

        return NextResponse.json({ ok: true, action: 'replied', slug, isMcq });
    } catch (err) {
        console.error('[Telegram Multi-Bot Webhook] Error:', err);
        return NextResponse.json({ ok: false, error: err?.message || 'Internal error' }, { status: 500 });
    }
}
