import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { INSTITUTES, getActiveInstitute, setActiveInstitute } from './config';
import { sendMessage, answerCallback, getMainKeyboard } from './client';
import { checkAuthorization } from './auth';
import { runAgent } from './agent/engine';

import { handleRevenue } from './handlers/revenue';
import { handleStudentSearch, handleRecentStudents } from './handlers/students';
import { handleResetDevice } from './handlers/device';
import { handleBatches, handleBatchSearch, handleBatchStudents, handleCreateBatch, handleAssignStudentToBatch } from './handlers/batches';
import { handleCourseSearch } from './handlers/courses';
import { handleProductSearch } from './handlers/products';
import { handleExams } from './handlers/exams';
import { handleSwitchMenu, sendWelcome } from './handlers/menu';
import { notifyTelegramNewOrder } from './orderNotifier';
import { publishTnpscDraft, regenerateTnpscDraft } from '@/lib/tnpsc/monitor';
import { runDailySalesGrowthAgent, executeSalesCampaign } from '@/lib/salesGrowthAgent';
import { createWeekendGsScholarshipExam } from '@/lib/scholarshipTest';

export { notifyTelegramNewOrder };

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
                    await setActiveInstitute(chatId, targetId);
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
            } else if (data.startsWith('tnpsc_pub_')) {
                const draftId = parseInt(data.replace('tnpsc_pub_', ''), 10);
                await answerCallback(cq.id, 'Publishing post...');
                const pub = await publishTnpscDraft(draftId);
                if (pub.alreadyPublished) {
                    await sendMessage(chatId, `ℹ️ Already published: <b>${pub.title}</b> (Post #${pub.postId})`);
                } else {
                    await sendMessage(chatId, `✅ <b>Published to Mahesh IES Academy App!</b>\n\n📰 <b>${pub.title}</b>\n🆔 Post ID: <code>#${pub.postId}</code>\n📲 Mobile push notifications will be sent automatically.`);
                }
            } else if (data.startsWith('tnpsc_regen_')) {
                const draftId = parseInt(data.replace('tnpsc_regen_', ''), 10);
                await answerCallback(cq.id, 'Regenerating draft & thumbnail...');
                await regenerateTnpscDraft(draftId);
            } else if (data.startsWith('tnpsc_skip_')) {
                const draftId = parseInt(data.replace('tnpsc_skip_', ''), 10);
                await supabaseAdmin
                    .from('tnpsc_telegram_drafts')
                    .update({ status: 'skipped', updated_at: new Date().toISOString() })
                    .eq('id', draftId);
                await answerCallback(cq.id, 'Skipped');
                await sendMessage(chatId, `⏭ Skipped TNPSC Draft #${draftId}.`);
            } else if (data.startsWith('sales_send_')) {
                const campaignId = parseInt(data.replace('sales_send_', ''), 10);
                await answerCallback(cq.id, 'Sending campaign...');
                const res = await executeSalesCampaign(campaignId);
                if (res.alreadySent) {
                    await sendMessage(chatId, `ℹ️ Campaign #${campaignId} (<b>${res.title}</b>) was already sent (${res.sentCount} delivered).`);
                } else if (res.alreadySkipped) {
                    await sendMessage(chatId, `⏭ Campaign #${campaignId} was already skipped.`);
                } else {
                    await sendMessage(chatId, `✅ <b>Sales Campaign #${campaignId} Sent!</b>\n\n🎯 <b>${res.title}</b>\n📤 Delivered: <b>${res.sentCount}</b>\n⚠️ Failed: <b>${res.failedCount}</b>`);
                }
            } else if (data.startsWith('sales_skip_')) {
                const campaignId = parseInt(data.replace('sales_skip_', ''), 10);
                await supabaseAdmin
                    .from('sales_growth_campaigns')
                    .update({ status: 'skipped' })
                    .eq('id', campaignId);
                await answerCallback(cq.id, 'Skipped');
                await sendMessage(chatId, `⏭ Skipped Sales Campaign #${campaignId}.`);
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
        const activeInstId = await getActiveInstitute(chatId);

        // Keep admin chat registered for real-time order alerts
        try {
            await supabaseAdmin.from('admin_preferences').upsert({
                chat_id: chatId,
                active_institute_id: activeInstId || 10,
                updated_at: new Date().toISOString()
            }, { onConflict: 'chat_id' });
        } catch (_) {}

        // Fast Direct Commands & Keyboard Buttons (Bypass AI for zero latency)
        if (text === '/start' || text.toLowerCase() === 'hi' || text.toLowerCase() === 'help' || text === 'ℹ️ Help & Commands') {
            await sendWelcome(chatId, activeInstId);
        } else if (text === "📊 Today's Revenue" || text === '/revenue' || text.toLowerCase() === 'revenue' || text.toLowerCase() === "today's revenue" || text.toLowerCase() === 'todays revenue') {
            await handleRevenue(chatId, activeInstId);
        } else if (text === '/sales_digest' || text.toLowerCase() === 'sales digest') {
            await sendMessage(chatId, '📊 Generating today\'s Sales & Growth brief...');
            await runDailySalesGrowthAgent({ force: true, targetChatId: chatId });
        } else if (text === '/scholarship_create') {
            await sendMessage(chatId, '🏆 Creating upcoming Sunday All-TN GS Scholarship Test (50 Qs)...');
            const res = await createWeekendGsScholarshipExam();
            if (res.alreadyExists) {
                await sendMessage(chatId, `ℹ️ Scholarship Test already exists for <b>${res.event.event_date}</b> (Exam ID: <code>${res.event.exam_id}</code>).`);
            } else {
                await sendMessage(chatId, `✅ <b>All-TN GS Scholarship Test Created!</b>\n\n📝 <b>${res.title}</b>\n🆔 Exam ID: <code>${res.examId}</code>\n❓ Questions: <b>${res.questionCount}</b> (GS + Aptitude)\n📅 Window: Sunday 10:00 AM – 8:00 PM IST\n🎁 48h Coupons Activated: <code>SCHOLAR40</code>, <code>SCHOLAR25</code>, <code>SCHOLAR15</code>`);
            }
        } else if (text === '👥 Recent Students' || text === '/students') {
            await handleRecentStudents(chatId, activeInstId);
        } else if (text === '📚 Batches' || text === '/batches') {
            await handleBatches(chatId, activeInstId);
        } else if (text === '📖 Courses' || text === '/courses') {
            await handleCourseSearch(chatId, activeInstId, '');
        } else if (text === '🛍️ Products' || text === '/products') {
            await handleProductSearch(chatId, activeInstId, '');
        } else if (text === '📝 Active Exams' || text === '/exams') {
            await handleExams(chatId, activeInstId);
        } else if (text.includes('Switch') || text === '/switch') {
            await handleSwitchMenu(chatId);
        } else if (text.startsWith('/new_batch ')) {
            const bName = text.replace(/^\/new_batch\s+/i, '').trim();
            await handleCreateBatch(chatId, activeInstId, bName);
        } else if (text.startsWith('/add_to_batch ')) {
            const parts = text.replace(/^\/add_to_batch\s+/i, '').split(/\s+/);
            const studentQ = parts[0];
            const bId = parts[1];
            await handleAssignStudentToBatch(chatId, activeInstId, studentQ, bId);
        } else if (text.startsWith('/reset ')) {
            const q = text.replace(/^\/reset\s+/i, '').trim();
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
            // Autonomous AI Agent via DeepSeek Native Tool Calling
            // Handles ALL natural-language inquiries, questions, student lookups, course searches, etc.
            const context = { instituteId: activeInstId, chatId };
            const agentResponse = await runAgent(text, context);
            await sendMessage(chatId, agentResponse.text, agentResponse.replyMarkup || getMainKeyboard(activeInstId));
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
