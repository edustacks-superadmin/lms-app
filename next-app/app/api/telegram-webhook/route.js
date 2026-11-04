import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import prisma from '@/lib/prisma';

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '9068613424:AAETQRtabJCKpEfd-vNY1cqjvzd3wuQDBv8';
const TELEGRAM_API = `https://api.telegram.org/bot${BOT_TOKEN}`;
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY || 'sk-170c8d86a2844112b5305f95b05c9d53';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
);

// Memory state for user's selected institute (per chat ID)
const userInstituteMap = new Map();

const INSTITUTES = {
    10: { name: 'Mahesh IES Academy', slug: 'maheshiesacademy', id: 10 },
    13: { name: "It's Time For TNPSC", slug: 'itstimefortnpsc', id: 13 },
};

function getActiveInstitute(chatId) {
    return userInstituteMap.get(chatId) || 10; // Default: Mahesh IES Academy
}

// DeepSeek AI Orchestration Layer
async function parseIntentWithDeepSeek(userText, currentInstituteName) {
    try {
        const response = await fetch('https://api.deepseek.com/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${DEEPSEEK_API_KEY}`
            },
            body: JSON.stringify({
                model: 'deepseek-chat',
                messages: [
                    {
                        role: 'system',
                        content: `You are an AI Orchestration Layer for an LMS Admin managing institutes including "${currentInstituteName}".
Given a natural language user query, detect the exact admin intent and extract search parameters in JSON format.
Valid intents:
- "search_courses": user wants to list, search, or view courses, study material, notes, or test packages (e.g. "List all the appsc enotes courses", "show courses with civil", "find test series courses", "courses list") -> extract "query"
- "search_batches": user wants to list, filter, find, or search batches/cohorts (e.g. "batch names list needed with text 443", "find 2026 batches", "show me civil batch", "list batches") -> extract "query"
- "search_students": user wants to lookup/find a student by name, phone, or email -> extract "query"
- "get_revenue": user asks about revenue, collections, sales, admissions, money -> extract "period" ("today" or "week")
- "get_exams": user asks about tests, exams, mock series, question papers
- "reset_device": user wants to clear or reset a student's device lock or session -> extract "query" (student phone/name/email)
- "create_batch": user wants to create a new batch -> extract "batch_name"
- "add_to_batch": user wants to add/enroll a student into a batch -> extract "student_query" and "batch_id"
- "switch_institute": user wants to switch between Mahesh IES Academy and TNPSC -> extract "target_id" (10 or 13)
- "general_chat": general greetings or questions -> extract "reply"

Output strictly valid JSON with no markdown wrapping:
{"intent": "...", "query": "...", "batch_name": "...", "student_query": "...", "batch_id": "...", "target_id": 10, "reply": "..."}`
                    },
                    { role: 'user', content: userText }
                ],
                response_format: { type: 'json_object' }
            })
        });

        if (!response.ok) return null;
        const data = await response.json();
        const content = data.choices?.[0]?.message?.content;
        return JSON.parse(content);
    } catch (err) {
        console.error('[DeepSeek Intent Error]:', err);
        return null;
    }
}

// Telegram API Helpers
async function sendTelegram(method, payload) {
    try {
        const res = await fetch(`${TELEGRAM_API}/${method}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        return await res.json();
    } catch (err) {
        console.error(`[Telegram ${method}] Error:`, err);
        return null;
    }
}

async function sendMessage(chatId, text, replyMarkup = null) {
    const payload = {
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true
    };
    if (replyMarkup) payload.reply_markup = replyMarkup;
    return sendTelegram('sendMessage', payload);
}

async function answerCallback(callbackQueryId, text = null) {
    const payload = { callback_query_id: callbackQueryId };
    if (text) payload.text = text;
    return sendTelegram('answerCallbackQuery', payload);
}

// Main Persistent Menu Keyboard
function getMainKeyboard(activeInstId) {
    const instName = INSTITUTES[activeInstId]?.name || 'Mahesh IES';
    return {
        keyboard: [
            [{ text: '📊 Today\'s Revenue' }, { text: '👥 Recent Students' }],
            [{ text: '📚 Batches' }, { text: '📝 Active Exams' }],
            [{ text: `🏛 ${instName} (Switch)` }, { text: 'ℹ️ Help & Commands' }]
        ],
        resize_keyboard: true,
        is_persistent: true
    };
}

// Handlers
async function handleRevenue(chatId, instId) {
    const inst = INSTITUTES[instId] || INSTITUTES[10];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    weekAgo.setHours(0, 0, 0, 0);

    // Fetch Today's Orders
    const { data: todayOrders, error: tErr } = await supabaseAdmin
        .from('orders')
        .select('amount, status')
        .eq('institute_id', instId)
        .eq('status', 'completed')
        .gte('created_at', today.toISOString());

    // Fetch Last 7 Days Orders
    const { data: weekOrders } = await supabaseAdmin
        .from('orders')
        .select('amount, status')
        .eq('institute_id', instId)
        .eq('status', 'completed')
        .gte('created_at', weekAgo.toISOString());

    const todayTotal = (todayOrders || []).reduce((sum, o) => sum + (Number(o.amount) || 0), 0);
    const todayCount = (todayOrders || []).length;
    const weekTotal = (weekOrders || []).reduce((sum, o) => sum + (Number(o.amount) || 0), 0);
    const weekCount = (weekOrders || []).length;

    const message = `
💰 <b>Revenue Summary</b> — <i>${inst.name}</i>
━━━━━━━━━━━━━━━━━━━
📅 <b>Today:</b>
• Total Collections: <b>₹${todayTotal.toLocaleString('en-IN')}</b>
• Successful Admissions: <b>${todayCount}</b>

📈 <b>Last 7 Days:</b>
• Total Collections: <b>₹${weekTotal.toLocaleString('en-IN')}</b>
• Successful Admissions: <b>${weekCount}</b>
━━━━━━━━━━━━━━━━━━━
<i>Data synchronized in real-time with Razorpay & Supabase.</i>
    `.trim();

    return sendMessage(chatId, message, {
        inline_keyboard: [
            [{ text: '🔄 Refresh Revenue', callback_data: `refresh_revenue_${instId}` }]
        ]
    });
}

async function handleStudentSearch(chatId, instId, query) {
    const cleanQuery = query.trim();
    if (!cleanQuery) {
        return sendMessage(chatId, '⚠️ Please provide a name, email, or phone number.\nExample: <code>/student rahul</code> or <code>/student 9840123456</code>');
    }

    const { data: members, error } = await supabaseAdmin
        .from('members')
        .select('id, first_name, last_name, display_name, email, phone_number, auth_user_id, is_blocked, is_active')
        .eq('institute_id', instId)
        .or(`first_name.ilike.%${cleanQuery}%,last_name.ilike.%${cleanQuery}%,email.ilike.%${cleanQuery}%,phone_number.ilike.%${cleanQuery}%`)
        .limit(5);

    if (error || !members || members.length === 0) {
        return sendMessage(chatId, `🔍 No students found matching "<b>${cleanQuery}</b>" in ${INSTITUTES[instId]?.name || 'current institute'}.`);
    }

    for (const m of members) {
        const fullName = [m.first_name, m.last_name].filter(Boolean).join(' ') || m.display_name || 'Student';
        const phone = m.phone_number || 'Not provided';
        const email = m.email || 'N/A';
        const status = m.is_blocked ? '🔴 Blocked' : (m.is_active !== false ? '🟢 Active' : '⚪ Inactive');

        const card = `
👤 <b>${fullName}</b> (${status})
━━━━━━━━━━━━━━━━━━━
📧 Email: <code>${email}</code>
📱 Phone: <code>${phone}</code>
🆔 Member ID: <code>${m.id}</code>
━━━━━━━━━━━━━━━━━━━
        `.trim();

        const inlineButtons = [];
        const actionRow = [];

        if (m.auth_user_id) {
            actionRow.push({
                text: '🔄 Reset Device Lock',
                callback_data: `reset_dev_${m.auth_user_id}_${m.id}`
            });
        }

        if (m.phone_number && m.phone_number.length >= 10) {
            const cleanPhone = m.phone_number.replace(/\D/g, '');
            const waPhone = cleanPhone.startsWith('91') ? cleanPhone : `91${cleanPhone}`;
            actionRow.push({
                text: '💬 WhatsApp',
                url: `https://wa.me/${waPhone}?text=Hi%20${encodeURIComponent(fullName)}%2C%20from%20${encodeURIComponent(INSTITUTES[instId]?.name || 'LMS')}`
            });
        }

        if (actionRow.length > 0) inlineButtons.push(actionRow);

        await sendMessage(chatId, card, inlineButtons.length > 0 ? { inline_keyboard: inlineButtons } : null);
    }
}

async function handleRecentStudents(chatId, instId) {
    const { data: members, error } = await supabaseAdmin
        .from('members')
        .select('id, first_name, last_name, display_name, email, phone_number, auth_user_id, created_at')
        .eq('institute_id', instId)
        .order('id', { ascending: false })
        .limit(5);

    if (error || !members || members.length === 0) {
        return sendMessage(chatId, 'No students found.');
    }

    let text = `👥 <b>Recent Signups</b> — <i>${INSTITUTES[instId]?.name}</i>\n━━━━━━━━━━━━━━━━━━━\n`;
    for (const m of members) {
        const name = [m.first_name, m.last_name].filter(Boolean).join(' ') || m.display_name || m.email;
        const phone = m.phone_number ? ` • 📱 <code>${m.phone_number}</code>` : '';
        text += `• <b>${name}</b> (ID: ${m.id})${phone}\n  📧 <code>${m.email || 'N/A'}</code>\n\n`;
    }
    text += `<i>Type <code>/student &lt;name&gt;</code> to manage any student's device or access.</i>`;

    return sendMessage(chatId, text);
}

async function handleBatches(chatId, instId, page = 0) {
    const limit = 6;
    const offset = page * limit;

    const { data: batches, error } = await supabaseAdmin
        .from('batches')
        .select('id, name, created_at')
        .eq('institute_id', instId)
        .order('id', { ascending: false })
        .range(offset, offset + limit - 1);

    if (error || !batches || batches.length === 0) {
        return sendMessage(chatId, `📚 No batches found for <b>${INSTITUTES[instId]?.name}</b>.\n\nTo create one, type:\n<code>/new_batch &lt;Batch Name&gt;</code>\nExample: <code>/new_batch TNPSC Group II 2026</code>`);
    }

    // Get member counts for these batches
    const batchIds = batches.map(b => b.id);
    const { data: memberCounts } = await supabaseAdmin
        .from('batch_members')
        .select('batch_id')
        .in('batch_id', batchIds);

    const countMap = {};
    (memberCounts || []).forEach(m => {
        countMap[m.batch_id] = (countMap[m.batch_id] || 0) + 1;
    });

    let text = `📚 <b>Batches & Cohorts</b> — <i>${INSTITUTES[instId]?.name}</i>\n━━━━━━━━━━━━━━━━━━━\n`;
    const inlineButtons = [];

    for (const b of batches) {
        const count = countMap[b.id] || 0;
        text += `• <b>${b.name}</b> (ID: <code>${b.id}</code>)\n  👥 <b>${count}</b> Students enrolled\n\n`;

        inlineButtons.push([
            { text: `👥 View Students (${b.id})`, callback_data: `batch_students_${b.id}` },
            { text: `➕ Add Student`, callback_data: `batch_prompt_add_${b.id}` }
        ]);
    }

    text += `━━━━━━━━━━━━━━━━━━━\n<i>Commands:</i>\n• <code>/new_batch &lt;name&gt;</code> — Create a new batch\n• <code>/add_to_batch &lt;phone/email&gt; &lt;batch_id&gt;</code>`;

    return sendMessage(chatId, text, { inline_keyboard: inlineButtons });
}

async function handleBatchSearch(chatId, instId, query) {
    const cleanQ = (query || '').trim();
    if (!cleanQ) {
        return handleBatches(chatId, instId);
    }

    const { data: batches, error } = await supabaseAdmin
        .from('batches')
        .select('id, name, is_local')
        .eq('institute_id', instId)
        .ilike('name', `%${cleanQ}%`)
        .order('id', { ascending: false })
        .limit(10);

    if (error || !batches || batches.length === 0) {
        return sendMessage(chatId, `🔍 No batches found matching "<b>${cleanQ}</b>" in ${INSTITUTES[instId]?.name || 'current institute'}.`);
    }

    // Get count of students in each batch
    const batchIds = batches.map(b => b.id);
    const { data: membersCount } = await supabaseAdmin
        .from('batch_members')
        .select('batch_id')
        .in('batch_id', batchIds);

    const countMap = {};
    for (const row of (membersCount || [])) {
        countMap[row.batch_id] = (countMap[row.batch_id] || 0) + 1;
    }

    let text = `📚 <b>Batches Matching "${cleanQ}"</b> — <i>${INSTITUTES[instId]?.name}</i>\n━━━━━━━━━━━━━━━━━━━\n`;
    const inlineButtons = [];

    for (const b of batches) {
        const count = countMap[b.id] || 0;
        text += `• <b>${b.name}</b> (ID: <code>${b.id}</code>)\n  👥 <b>${count}</b> Students enrolled\n\n`;

        inlineButtons.push([
            { text: `👥 View (${b.id})`, callback_data: `batch_students_${b.id}` },
            { text: `➕ Add Student`, callback_data: `batch_prompt_add_${b.id}` }
        ]);
    }

    text += `━━━━━━━━━━━━━━━━━━━\n<i>Commands:</i>\n• <code>/add_to_batch &lt;phone/email&gt; &lt;batch_id&gt;</code>`;

    return sendMessage(chatId, text, { inline_keyboard: inlineButtons });
}

async function handleCourseSearch(chatId, instId, query) {
    const cleanQ = (query || '').trim();
    if (!cleanQ) {
        const { data: courses, error } = await supabaseAdmin
            .from('courses')
            .select('id, title, is_public')
            .eq('institute_id', instId)
            .order('id', { ascending: false })
            .limit(10);

        if (error || !courses || courses.length === 0) {
            return sendMessage(chatId, `📖 No courses found in ${INSTITUTES[instId]?.name}.`);
        }

        let text = `📖 <b>Recent Courses</b> — <i>${INSTITUTES[instId]?.name}</i>\n━━━━━━━━━━━━━━━━━━━\n`;
        for (const c of courses) {
            const status = c.is_public ? '🟢 Public' : '🔒 Private';
            text += `• <b>${c.title}</b> (ID: <code>${c.id}</code>)\n  Status: ${status}\n\n`;
        }
        return sendMessage(chatId, text);
    }

    const words = cleanQ.split(/\s+/).map(w => w.replace(/[^a-zA-Z0-9-]/g, '').toLowerCase()).filter(Boolean);

    let dbQuery = supabaseAdmin
        .from('courses')
        .select('id, title, is_public')
        .eq('institute_id', instId);

    for (const w of words) {
        if (w === 'enotes' || w === 'enote' || w === 'notes' || w === 'e-notes' || w === 'e-note') {
            dbQuery = dbQuery.or('title.ilike.%enote%,title.ilike.%e-note%,title.ilike.%note%');
        } else if (w !== 'courses' && w !== 'course') {
            const root = w.endsWith('s') && w.length > 4 ? w.slice(0, -1) : w;
            dbQuery = dbQuery.ilike('title', `%${root}%`);
        }
    }

    const { data: courses, error } = await dbQuery
        .order('id', { ascending: false })
        .limit(15);

    if (error || !courses || courses.length === 0) {
        return sendMessage(chatId, `🔍 No courses found matching "<b>${cleanQ}</b>" in ${INSTITUTES[instId]?.name || 'current institute'}.`);
    }

    let text = `📖 <b>Courses Matching "${cleanQ}"</b> — <i>${INSTITUTES[instId]?.name}</i>\n━━━━━━━━━━━━━━━━━━━\n`;
    for (const c of courses) {
        const status = c.is_public ? '🟢 Public' : '🔒 Private';
        text += `• <b>${c.title}</b> (ID: <code>${c.id}</code>)\n  Status: ${status}\n\n`;
    }
    text += `━━━━━━━━━━━━━━━━━━━\n<i>Showing ${courses.length} course(s)</i>`;

    return sendMessage(chatId, text);
}

async function handleBatchStudents(chatId, batchId) {
    const { data: batch } = await supabaseAdmin
        .from('batches')
        .select('id, name')
        .eq('id', batchId)
        .maybeSingle();

    if (!batch) return sendMessage(chatId, '❌ Batch not found.');

    const { data: bm, error } = await supabaseAdmin
        .from('batch_members')
        .select('member_id')
        .eq('batch_id', batchId)
        .limit(10);

    if (error || !bm || bm.length === 0) {
        return sendMessage(chatId, `📚 Batch: <b>${batch.name}</b>\n━━━━━━━━━━━━━━━━━━━\nNo students enrolled in this batch yet.\n\nTo add a student, use:\n<code>/add_to_batch &lt;phone&gt; ${batchId}</code>`);
    }

    const memberIds = bm.map(b => b.member_id);
    const { data: members } = await supabaseAdmin
        .from('members')
        .select('id, first_name, last_name, display_name, email, phone_number')
        .in('id', memberIds);

    let text = `📚 Batch: <b>${batch.name}</b> (ID: ${batch.id})\n👥 Enrolled Students (Showing first ${members?.length || 0}):\n━━━━━━━━━━━━━━━━━━━\n`;
    for (const m of (members || [])) {
        const name = [m.first_name, m.last_name].filter(Boolean).join(' ') || m.display_name || m.email;
        const phone = m.phone_number ? ` • 📱 <code>${m.phone_number}</code>` : '';
        text += `• <b>${name}</b> (ID: ${m.id})${phone}\n  📧 <code>${m.email || 'N/A'}</code>\n`;
    }

    return sendMessage(chatId, text);
}

async function handleCreateBatch(chatId, instId, batchName) {
    const cleanName = (batchName || '').trim();
    if (!cleanName) {
        return sendMessage(chatId, '⚠️ Please specify a batch name.\nExample: <code>/new_batch TNPSC Group II 2026 Batch</code>');
    }

    const { data: newBatch, error } = await supabaseAdmin
        .from('batches')
        .insert({
            name: cleanName,
            institute_id: instId,
            is_local: true
        })
        .select('id, name')
        .single();

    if (error) {
        return sendMessage(chatId, `❌ Error creating batch: ${error.message}`);
    }

    return sendMessage(chatId, `✅ <b>Batch Created Successfully!</b>\n━━━━━━━━━━━━━━━━━━━\n📚 Name: <b>${newBatch.name}</b>\n🆔 Batch ID: <code>${newBatch.id}</code>\n🏛 Institute: <b>${INSTITUTES[instId]?.name}</b>\n\nTo enroll a student into this batch, use:\n<code>/add_to_batch &lt;phone/email&gt; ${newBatch.id}</code>`);
}

async function handleAssignStudentToBatch(chatId, instId, studentQuery, batchId) {
    if (!studentQuery || !batchId) {
        return sendMessage(chatId, '⚠️ Format: <code>/add_to_batch &lt;phone/email&gt; &lt;batch_id&gt;</code>\nExample: <code>/add_to_batch 9840123456 1</code>');
    }

    const cleanQ = studentQuery.trim();
    const cleanBatchId = parseInt(batchId, 10);

    // 1. Verify batch exists
    const { data: batch, error: bErr } = await supabaseAdmin
        .from('batches')
        .select('id, name')
        .eq('id', cleanBatchId)
        .maybeSingle();

    if (bErr || !batch) {
        return sendMessage(chatId, `❌ Batch ID <code>${cleanBatchId}</code> not found.`);
    }

    // 2. Find student
    const { data: student, error: sErr } = await supabaseAdmin
        .from('members')
        .select('id, first_name, last_name, display_name, email, phone_number')
        .eq('institute_id', instId)
        .or(`email.eq.${cleanQ},phone_number.eq.${cleanQ},id.eq.${parseInt(cleanQ, 10) || 0}`)
        .maybeSingle();

    if (sErr || !student) {
        return sendMessage(chatId, `❌ Student "<b>${cleanQ}</b>" not found in ${INSTITUTES[instId]?.name}.`);
    }

    // 3. Add to batch_members (ignore duplicate if already present)
    const { error: insErr } = await supabaseAdmin
        .from('batch_members')
        .upsert({
            batch_id: cleanBatchId,
            member_id: student.id
        }, { onConflict: 'batch_id,member_id' });

    if (insErr) {
        return sendMessage(chatId, `❌ Failed to assign: ${insErr.message}`);
    }

    const name = [student.first_name, student.last_name].filter(Boolean).join(' ') || student.display_name || student.email;
    return sendMessage(chatId, `✅ <b>Student Enrolled in Batch!</b>\n━━━━━━━━━━━━━━━━━━━\n👤 Student: <b>${name}</b> (ID: ${student.id})\n📚 Batch: <b>${batch.name}</b> (ID: ${batch.id})\n🏛 Institute: <b>${INSTITUTES[instId]?.name}</b>`);
}

async function handleExams(chatId, instId) {
    const { data: exams, error } = await supabaseAdmin
        .from('exams')
        .select('id, title, duration_minutes, total_marks, is_active, created_at')
        .eq('institute_id', instId)
        .order('id', { ascending: false })
        .limit(8);

    if (error || !exams || exams.length === 0) {
        return sendMessage(chatId, `No exams found for ${INSTITUTES[instId]?.name}.`);
    }

    let text = `📝 <b>Latest Exams & Test Series</b> — <i>${INSTITUTES[instId]?.name}</i>\n━━━━━━━━━━━━━━━━━━━\n`;
    for (const ex of exams) {
        const status = ex.is_active ? '🟢 Published' : '⚪ Draft';
        text += `• <b>${ex.title}</b> (${status})\n  ⏱ ${ex.duration_minutes || 60} mins | 🎯 ${ex.total_marks || 100} Marks\n\n`;
    }

    return sendMessage(chatId, text);
}

async function handleResetDevice(chatId, authUserId, memberId = null) {
    try {
        if (!authUserId) {
            return sendMessage(chatId, '❌ Student has no active auth ID.');
        }

        // Delete from auth.sessions via Prisma raw execute
        await prisma.$executeRaw`
            DELETE FROM auth.sessions WHERE user_id = ${authUserId}::uuid
        `;

        return sendMessage(chatId, `✅ <b>Device Lock Cleared Successfully!</b>\n\nAll existing login sessions for student ID <code>${memberId || authUserId}</code> have been terminated.\nThe student can now immediately log in on their new phone or browser!`);
    } catch (err) {
        console.error('Error resetting device sessions:', err);
        return sendMessage(chatId, `⚠️ Failed to reset sessions: ${err.message}`);
    }
}

async function handleSwitchMenu(chatId) {
    const buttons = [
        [{ text: '🏛 Mahesh IES Academy (ID 10)', callback_data: 'switch_to_10' }],
        [{ text: '🏛 It\'s Time For TNPSC (ID 13)', callback_data: 'switch_to_13' }]
    ];
    return sendMessage(chatId, '🏛 <b>Select Active Institute:</b>\nAll subsequent commands (revenue, students, exams) will filter by your selection.', {
        inline_keyboard: buttons
    });
}

function sendWelcome(chatId, instId) {
    const instName = INSTITUTES[instId]?.name || 'Mahesh IES Academy';
    const text = `
🤖 <b>Welcome, Director Mahesh!</b>
━━━━━━━━━━━━━━━━━━━
Active Institute: <b>${instName}</b>

You can tap the buttons below or send natural commands:
• <code>/revenue</code> — Today's and weekly collections
• <code>/student rahul</code> — Lookup student & reset device
• <code>/courses &lt;query&gt;</code> — Search courses & study material
• <code>/batches</code> — View all batches & student counts
• <code>/new_batch &lt;name&gt;</code> — Create a new cohort
• <code>/add_to_batch &lt;phone&gt; &lt;batch_id&gt;</code> — Enroll student into batch
• <code>/exams</code> — Check active tests
• <code>/switch</code> — Switch between IES Academy & TNPSC
━━━━━━━━━━━━━━━━━━━
<i>Type or use the persistent menu below to get started!</i>
    `.trim();

    return sendMessage(chatId, text, getMainKeyboard(instId));
}

// Next.js Route Handler
export async function POST(req) {
    let currentChatId = null;
    try {
        const update = await req.json();

        // 1. Handle Inline Button Clicks (Callback Queries)
        if (update.callback_query) {
            const cq = update.callback_query;
            const chatId = cq.message?.chat?.id;
            currentChatId = chatId;
            const data = cq.data || '';

            if (data.startsWith('switch_to_')) {
                const targetId = parseInt(data.replace('switch_to_', ''), 10);
                if (INSTITUTES[targetId]) {
                    userInstituteMap.set(chatId, targetId);
                    await answerCallback(cq.id, `Switched to ${INSTITUTES[targetId].name}`);
                    await sendMessage(chatId, `✅ Switched active institute to <b>${INSTITUTES[targetId].name}</b>!`, getMainKeyboard(targetId));
                }
            } else if (data.startsWith('reset_dev_')) {
                const parts = data.split('_');
                const authUserId = parts[2];
                const memberId = parts[3];
                await answerCallback(cq.id, 'Resetting device...');
                await handleResetDevice(chatId, authUserId, memberId);
            } else if (data.startsWith('refresh_revenue_')) {
                const instId = parseInt(data.replace('refresh_revenue_', ''), 10) || 10;
                await answerCallback(cq.id, 'Refreshing...');
                await handleRevenue(chatId, instId);
            } else if (data.startsWith('batch_students_')) {
                const batchId = parseInt(data.replace('batch_students_', ''), 10);
                await answerCallback(cq.id);
                await handleBatchStudents(chatId, batchId);
            } else if (data.startsWith('batch_prompt_add_')) {
                const batchId = parseInt(data.replace('batch_prompt_add_', ''), 10);
                await answerCallback(cq.id);
                await sendMessage(chatId, `📝 To add a student to Batch <code>${batchId}</code>, send:\n<code>/add_to_batch &lt;phone or email&gt; ${batchId}</code>\n\nExample: <code>/add_to_batch 9840123456 ${batchId}</code>`);
            }

            return NextResponse.json({ ok: true });
        }

        // 2. Handle Text Messages
        const message = update.message;
        if (!message || !message.text) {
            return NextResponse.json({ ok: true });
        }

        const chatId = message.chat.id;
        currentChatId = chatId;
        const text = message.text.trim();
        const activeInstId = getActiveInstitute(chatId);

        // Routing Commands
        if (text === '/start' || text.toLowerCase() === 'hi' || text.toLowerCase() === 'help' || text === 'ℹ️ Help & Commands') {
            await sendWelcome(chatId, activeInstId);
        } else if (text === '📊 Today\'s Revenue' || text.startsWith('/revenue') || text.toLowerCase() === 'revenue') {
            await handleRevenue(chatId, activeInstId);
        } else if (text === '👥 Recent Students' || text === '/students') {
            await handleRecentStudents(chatId, activeInstId);
        } else if (text === '📚 Batches' || text.startsWith('/batches') || text.toLowerCase() === 'batches') {
            await handleBatches(chatId, activeInstId);
        } else if (text.startsWith('/new_batch ') || text.toLowerCase().startsWith('new batch ') || text.toLowerCase().startsWith('create batch ')) {
            const bName = text.replace(/^(\/new_batch|new batch|create batch)\s+/i, '');
            await handleCreateBatch(chatId, activeInstId, bName);
        } else if (text.startsWith('/add_to_batch ') || text.toLowerCase().startsWith('add to batch ')) {
            const parts = text.replace(/^(\/add_to_batch|add to batch)\s+/i, '').split(/\s+/);
            const studentQ = parts[0];
            const bId = parts[1];
            await handleAssignStudentToBatch(chatId, activeInstId, studentQ, bId);
        } else if (text.startsWith('/batch ')) {
            const q = text.replace(/^\/batch\s+/i, '').trim();
            await handleBatchSearch(chatId, activeInstId, q);
        } else if (text === '📖 Courses' || text.startsWith('/courses') || text.toLowerCase() === 'courses' || text.startsWith('/course ')) {
            const q = text.replace(/^(\/courses|\/course|courses)\s*/i, '').trim();
            await handleCourseSearch(chatId, activeInstId, q);
        } else if (text === '📝 Active Exams' || text === '/exams') {
            await handleExams(chatId, activeInstId);
        } else if (text.includes('Switch') || text === '/switch') {
            await handleSwitchMenu(chatId);
        } else if (text.startsWith('/student ') || text.toLowerCase().startsWith('student ')) {
            const q = text.replace(/^(\/student|student)\s+/i, '');
            await handleStudentSearch(chatId, activeInstId, q);
        } else if (text.startsWith('/reset ') || text.toLowerCase().startsWith('reset ')) {
            const q = text.replace(/^(\/reset|reset)\s+/i, '');
            // Search student first, then reset
            const { data: m } = await supabaseAdmin
                .from('members')
                .select('id, first_name, last_name, auth_user_id')
                .eq('institute_id', activeInstId)
                .or(`email.eq.${q},phone_number.eq.${q}`)
                .maybeSingle();

            if (m && m.auth_user_id) {
                await handleResetDevice(chatId, m.auth_user_id, m.id);
            } else {
                await handleStudentSearch(chatId, activeInstId, q);
            }
        } else {
            // AI Orchestration Layer with DeepSeek
            const ai = await parseIntentWithDeepSeek(text, INSTITUTES[activeInstId]?.name || 'LMS');

            if (ai && ai.intent === 'search_courses') {
                await handleCourseSearch(chatId, activeInstId, ai.query || text);
            } else if (ai && ai.intent === 'search_batches') {
                await handleBatchSearch(chatId, activeInstId, ai.query || text);
            } else if (ai && ai.intent === 'search_students') {
                await handleStudentSearch(chatId, activeInstId, ai.query || text);
            } else if (ai && ai.intent === 'get_revenue') {
                await handleRevenue(chatId, activeInstId);
            } else if (ai && ai.intent === 'get_exams') {
                await handleExams(chatId, activeInstId);
            } else if (ai && ai.intent === 'create_batch' && ai.batch_name) {
                await handleCreateBatch(chatId, activeInstId, ai.batch_name);
            } else if (ai && ai.intent === 'add_to_batch' && ai.student_query && ai.batch_id) {
                await handleAssignStudentToBatch(chatId, activeInstId, ai.student_query, ai.batch_id);
            } else if (ai && ai.intent === 'reset_device' && ai.query) {
                const { data: m } = await supabaseAdmin
                    .from('members')
                    .select('id, first_name, last_name, auth_user_id')
                    .eq('institute_id', activeInstId)
                    .or(`email.eq.${ai.query},phone_number.eq.${ai.query}`)
                    .maybeSingle();

                if (m && m.auth_user_id) {
                    await handleResetDevice(chatId, m.auth_user_id, m.id);
                } else {
                    await handleStudentSearch(chatId, activeInstId, ai.query);
                }
            } else if (ai && ai.intent === 'switch_institute' && ai.target_id) {
                if (INSTITUTES[ai.target_id]) {
                    userInstituteMap.set(chatId, ai.target_id);
                    await sendMessage(chatId, `✅ Switched active institute to <b>${INSTITUTES[ai.target_id].name}</b>!`, getMainKeyboard(ai.target_id));
                } else {
                    await handleSwitchMenu(chatId);
                }
            } else if (ai && ai.reply) {
                await sendMessage(chatId, ai.reply);
            } else {
                // Phone number or name fallback
                if (/^\d{10}$/.test(text) || text.length >= 3) {
                    await handleStudentSearch(chatId, activeInstId, text);
                } else {
                    await sendMessage(chatId, `❓ Command not recognized.\nTry asking: <i>"batch list with 443"</i> or tap one of the buttons below.`, getMainKeyboard(activeInstId));
                }
            }
        }

        return NextResponse.json({ ok: true });
    } catch (err) {
        console.error('[Telegram Webhook Error]:', err);
        try {
            if (currentChatId) {
                await sendMessage(currentChatId, `⚠️ <i>Oops, encountered an error processing your request:</i>\n<code>${err.message}</code>`);
            }
        } catch (_) {}
        return NextResponse.json({ ok: true });
    }
}

export async function GET() {
    return NextResponse.json({
        status: 'online',
        service: 'Mahesh LMS Telegram Agentic Admin',
        timestamp: new Date().toISOString()
    });
}
