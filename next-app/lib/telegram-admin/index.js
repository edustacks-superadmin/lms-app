import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { INSTITUTES, getActiveInstitute, setActiveInstitute } from './config';
import { sendMessage, answerCallback, getMainKeyboard } from './client';
import { checkAuthorization } from './auth';
import { parseIntentWithDeepSeek } from './ai';

import { handleRevenue } from './handlers/revenue';
import { handleStudentSearch, handleRecentStudents } from './handlers/students';
import { handleResetDevice } from './handlers/device';
import { handleBatches, handleBatchSearch, handleBatchStudents, handleCreateBatch, handleAssignStudentToBatch } from './handlers/batches';
import { handleCourseSearch } from './handlers/courses';
import { handleProductSearch } from './handlers/products';
import { handleExams } from './handlers/exams';
import { handleSwitchMenu, sendWelcome } from './handlers/menu';

export async function processTelegramUpdate(update) {
    let currentChatId = null;

    try {
        // 1. Handle Inline Button Clicks (Callback Queries)
        if (update.callback_query) {
            const cq = update.callback_query;
            const chatId = cq.message?.chat?.id;
            currentChatId = chatId;

            if (!await checkAuthorization(chatId)) {
                await answerCallback(cq.id, 'Unauthorized');
                return;
            }

            const data = cq.data || '';

            if (data.startsWith('switch_to_')) {
                const targetId = parseInt(data.replace('switch_to_', ''), 10);
                if (INSTITUTES[targetId]) {
                    setActiveInstitute(chatId, targetId);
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

            return;
        }

        // 2. Handle Text Messages
        const message = update.message;
        if (!message || !message.text) return;

        const chatId = message.chat.id;
        currentChatId = chatId;

        // Security check
        if (!await checkAuthorization(chatId)) {
            return;
        }

        const text = message.text.trim();
        const activeInstId = getActiveInstitute(chatId);

        // Fast Regex & Direct Command Routing (Zero AI latency)
        if (text === '/start' || text.toLowerCase() === 'hi' || text.toLowerCase() === 'help' || text === 'ℹ️ Help & Commands') {
            await sendWelcome(chatId, activeInstId);
        } else if (text === "📊 Today's Revenue" || text.startsWith('/revenue') || text.toLowerCase() === 'revenue') {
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
        } else if (text === '🛍️ Products' || text.startsWith('/products') || text.toLowerCase() === 'products' || text.startsWith('/product ')) {
            const q = text.replace(/^(\/products|\/product|products)\s*/i, '').trim();
            await handleProductSearch(chatId, activeInstId, q);
        } else if (text === '📝 Active Exams' || text === '/exams') {
            await handleExams(chatId, activeInstId);
        } else if (text.includes('Switch') || text === '/switch') {
            await handleSwitchMenu(chatId);
        } else if (text.startsWith('/student ') || text.toLowerCase().startsWith('student ')) {
            const q = text.replace(/^(\/student|student)\s+/i, '');
            await handleStudentSearch(chatId, activeInstId, q);
        } else if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(text) && /(batch|course|member|student|active|detail)/i.test(text)) {
            const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)[0];
            await handleStudentSearch(chatId, activeInstId, emailMatch);
        } else if (/\b\d{10}\b/.test(text) && /(batch|course|member|student|active|detail)/i.test(text)) {
            const phoneMatch = text.match(/\b\d{10}\b/)[0];
            await handleStudentSearch(chatId, activeInstId, phoneMatch);
        } else if (text.startsWith('/reset ') || text.toLowerCase().startsWith('reset ')) {
            const q = text.replace(/^(\/reset|reset)\s+/i, '');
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
            // Natural Language Processing via DeepSeek AI
            const ai = await parseIntentWithDeepSeek(text, INSTITUTES[activeInstId]?.name || 'LMS');

            if (ai && ai.intent === 'search_products') {
                await handleProductSearch(chatId, activeInstId, ai.query || text, ai.status || 'active');
            } else if (ai && ai.intent === 'search_courses') {
                await handleCourseSearch(chatId, activeInstId, ai.query || text, ai.visibility);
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
                    setActiveInstitute(chatId, ai.target_id);
                    await sendMessage(chatId, `✅ Switched active institute to <b>${INSTITUTES[ai.target_id].name}</b>!`, getMainKeyboard(ai.target_id));
                } else {
                    await handleSwitchMenu(chatId);
                }
            } else if (ai && ai.reply) {
                await sendMessage(chatId, ai.reply);
            } else {
                // Fallback: direct phone or name search
                if (/^\d{10}$/.test(text) || text.length >= 3) {
                    await handleStudentSearch(chatId, activeInstId, text);
                } else {
                    await sendMessage(chatId, `❓ Command not recognized.\nTry asking: <i>"List all the appsc enotes courses"</i> or tap one of the buttons below.`, getMainKeyboard(activeInstId));
                }
            }
        }
    } catch (err) {
        console.error('[Telegram Admin Error]:', err);
        try {
            if (currentChatId) {
                await sendMessage(currentChatId, `⚠️ <i>Encountered an issue processing request:</i>\n<code>${err.message}</code>`);
            }
        } catch (_) {}
    }
}
