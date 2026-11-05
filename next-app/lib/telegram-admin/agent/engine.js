import { DEEPSEEK_API_KEY, INSTITUTES } from '../config.js';
import { LMS_TOOLS } from './registry.js';
import { executeTool } from './executor.js';

/**
 * Runs the DeepSeek Tool-Calling Agent Loop.
 * 
 * 1. Submits user query + Tool definitions to DeepSeek.
 * 2. If DeepSeek invokes a tool, executes it via executeTool().
 * 3. Returns structured result + rich Telegram formatting and buttons.
 *
 * @param {string} userMessage - Natural language question from admin
 * @param {object} context - { instituteId, chatId }
 * @returns {Promise<{ text: string, replyMarkup?: object }>}
 */
export async function runAgent(userMessage, context) {
    if (!DEEPSEEK_API_KEY) {
        return { text: '⚠️ DeepSeek API Key is not configured.' };
    }

    const { instituteId } = context;
    const instName = INSTITUTES[instituteId]?.name || 'Institute';

    const systemPrompt = `You are an AI Executive Assistant for the Director of "${instName}".
You have access to a set of administrative tools to query the LMS database.
Always choose the most appropriate tool to answer the admin's question.

CRITICAL TOOL SELECTION RULES:
- If the message mentions a SPECIFIC student (email, phone, name) AND asks about their courses, batches, status, or profile → use lookup_student
- If the message asks to LIST or SHOW all courses/products in the institute (no specific student) → use search_courses or search_store_products
- For search_courses and search_store_products: pass ONLY the actual search keyword (e.g. 'APPSC', 'civil'). Do NOT pass filler words like 'all', 'active', 'list', 'public'. Use the visibility/status parameter for filters.
- If the question is a general greeting or unrelated to LMS data, respond politely and explain your capabilities.
When answering, format numbers clearly in Indian style (e.g. ₹1,999).`;

    const messages = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage }
    ];

    try {
        // Step 1: Call DeepSeek with Tools enabled
        const response = await fetch('https://api.deepseek.com/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${DEEPSEEK_API_KEY}`
            },
            body: JSON.stringify({
                model: 'deepseek-chat',
                messages: messages,
                tools: LMS_TOOLS,
                tool_choice: 'auto'
            })
        });

        if (!response.ok) {
            const errText = await response.text();
            console.error('[DeepSeek API Error]:', response.status, errText);
            return { text: `⚠️ DeepSeek API error (${response.status}). Please try again.` };
        }

        const data = await response.json();
        const choice = data.choices?.[0];
        const assistantMessage = choice?.message;

        if (!assistantMessage) {
            return { text: '⚠️ No response from AI assistant.' };
        }

        // Step 2: Check if DeepSeek requested a tool call
        const toolCalls = assistantMessage.tool_calls;
        if (!toolCalls || toolCalls.length === 0) {
            // General text response without tools
            return { text: assistantMessage.content || 'How can I assist you with the LMS today?' };
        }

        // Step 3: Execute tool calls
        const firstCall = toolCalls[0];
        const toolName = firstCall.function.name;
        let toolArgs = {};
        try {
            toolArgs = JSON.parse(firstCall.function.arguments || '{}');
        } catch (e) {
            console.error('[Tool Args Parse Error]:', e);
        }

        console.log(`[Agent Tool Call]: ${toolName}`, toolArgs);
        const toolResult = await executeTool(toolName, toolArgs, context);

        // Step 4: Format high-quality Telegram response with interactive buttons
        return formatToolResponseForTelegram(toolName, toolResult, instName, instituteId);

    } catch (err) {
        console.error('[Agent Execution Error]:', err);
        return { text: `⚠️ Error executing request: ${err.message}` };
    }
}

/**
 * Formats tool execution output into rich Telegram HTML cards with inline buttons.
 */
function formatToolResponseForTelegram(toolName, result, instName, instituteId) {
    if (result.error) {
        return { text: `⚠️ <b>Error:</b> ${result.error}` };
    }

    switch (toolName) {
        case 'lookup_student': {
            if (!result.found || !result.students || result.students.length === 0) {
                return { text: result.message || `🔍 No students found in ${instName}.` };
            }

            // Return cards for matching students
            const student = result.students[0]; // Primary match
            const batchesList = (student.batches || []).map(b => `  • <code>${b.name}</code>`).join('\n') || '  <i>None (Unassigned)</i>';
            const coursesList = (student.accessible_courses || []).slice(0, 6).map(c => `  • <code>${c}</code>`).join('\n') || '  <i>None</i>';
            const extraCourses = (student.accessible_courses?.length || 0) > 6 
                ? `\n  <i>...and ${student.accessible_courses.length - 6} more</i>` 
                : '';

            const text = `
👤 <b>Student Profile</b> — <i>${instName}</i>
━━━━━━━━━━━━━━━━━━━
🆔 <b>ID:</b> <code>${student.id}</code>
📛 <b>Name:</b> ${student.name}
📱 <b>Phone:</b> <code>${student.phone || 'N/A'}</code>
📧 <b>Email:</b> <code>${student.email || 'N/A'}</code>
📅 <b>Enrolled:</b> ${student.enrolled_date || 'N/A'}
🔒 <b>Auth ID:</b> <code>${student.has_auth_account ? 'Active' : 'Unlinked'}</code>

📚 <b>Active Batches (${student.batches?.length || 0}):</b>
${batchesList}

📖 <b>Accessible Courses (${student.accessible_courses?.length || 0}):</b>
${coursesList}${extraCourses}
            `.trim();

            const actionRow = [];
            if (student.auth_user_id) {
                actionRow.push({ text: '🔓 Reset Device Lock', callback_data: `reset_dev_${student.auth_user_id}_${student.id}` });
            }
            if (student.phone && student.phone.length >= 10) {
                const cleanPhone = student.phone.replace(/\D/g, '').slice(-10);
                actionRow.push({ text: '💬 WhatsApp', url: `https://wa.me/91${cleanPhone}` });
            }

            const buttons = actionRow.length > 0 ? [actionRow] : [];
            return { text, replyMarkup: buttons.length > 0 ? { inline_keyboard: buttons } : undefined };
        }

        case 'search_store_products': {
            if (result.total_found === 0) {
                const qLabel = result.query ? ` matching "${result.query}"` : '';
                return { text: `🛍️ No products found${qLabel} in ${instName}.` };
            }

            const qLabel = result.query ? ` matching "${result.query}"` : '';
            let text = `🛍️ <b>Store Products${qLabel}</b> — <i>${instName}</i>\n━━━━━━━━━━━━━━━━━━━\n`;
            for (const p of result.products.slice(0, 10)) {
                const status = p.is_active ? '🟢 Active' : '🔒 Inactive';
                const price = `₹${(p.price || 0).toLocaleString('en-IN')}`;
                const strike = p.strikethrough_price ? ` <s>₹${p.strikethrough_price}</s>` : '';
                text += `• <b>${p.title}</b> (ID: <code>${p.id}</code>)\n  Price: <b>${price}</b>${strike} | ${status}\n\n`;
            }
            text += `━━━━━━━━━━━━━━━━━━━\n<i>Showing ${Math.min(result.total_found, 10)} of ${result.total_found} product(s)</i>`;
            return { text };
        }

        case 'search_courses': {
            if (result.total_found === 0) {
                const qLabel = result.query ? ` matching "${result.query}"` : '';
                return { text: `📖 No courses found${qLabel} in ${instName}.` };
            }

            const visLabel = result.visibility_filter === 'public' ? 'Public ' : result.visibility_filter === 'private' ? 'Private ' : '';
            const qLabel = result.query ? ` matching "${result.query}"` : '';
            let text = `📖 <b>${visLabel}Courses${qLabel}</b> — <i>${instName}</i>\n━━━━━━━━━━━━━━━━━━━\n`;
            for (const c of result.courses.slice(0, 12)) {
                const status = c.is_public ? '🟢 Public' : '🔒 Private';
                text += `• <b>${c.title}</b> (ID: <code>${c.id}</code>)\n  Status: ${status}\n\n`;
            }
            text += `━━━━━━━━━━━━━━━━━━━\n<i>Showing ${Math.min(result.total_found, 12)} of ${result.total_found} course(s)</i>`;
            return { text };
        }

        case 'list_batches': {
            if (result.total_found === 0) {
                const qLabel = result.query ? ` matching "${result.query}"` : '';
                return { text: `📚 No batches found${qLabel} in ${instName}.` };
            }

            const qLabel = result.query ? ` matching "${result.query}"` : '';
            let text = `📚 <b>Batches${qLabel}</b> — <i>${instName}</i>\n━━━━━━━━━━━━━━━━━━━\n`;
            const buttons = [];
            for (const b of result.batches.slice(0, 8)) {
                text += `• <b>${b.name}</b> (ID: <code>${b.id}</code>)\n  👥 <b>${b.enrolled_students}</b> Students enrolled\n\n`;
                buttons.push([
                    { text: `👥 View (${b.id})`, callback_data: `batch_students_${b.id}` },
                    { text: `➕ Add Student`, callback_data: `batch_prompt_add_${b.id}` }
                ]);
            }
            text += `━━━━━━━━━━━━━━━━━━━\n<i>Showing ${Math.min(result.total_found, 8)} of ${result.total_found} batch(es)</i>`;
            return { text, replyMarkup: buttons.length > 0 ? { inline_keyboard: buttons } : undefined };
        }

        case 'get_revenue_report': {
            const todayTotal = (result.today?.total_amount_inr || 0).toLocaleString('en-IN');
            const todayCount = result.today?.admissions_count || 0;
            const weekTotal = (result.last_7_days?.total_amount_inr || 0).toLocaleString('en-IN');
            const weekCount = result.last_7_days?.admissions_count || 0;

            const text = `
💰 <b>Revenue Summary</b> — <i>${instName}</i>
━━━━━━━━━━━━━━━━━━━
📅 <b>Today:</b>
• Total Collections: <b>₹${todayTotal}</b>
• Successful Admissions: <b>${todayCount}</b>

📈 <b>Last 7 Days:</b>
• Total Collections: <b>₹${weekTotal}</b>
• Successful Admissions: <b>${weekCount}</b>

<i>Data synchronized in real-time with Razorpay & Supabase.</i>
            `.trim();

            return {
                text,
                replyMarkup: {
                    inline_keyboard: [
                        [{ text: '🔄 Refresh Revenue', callback_data: `refresh_revenue_${instituteId || 10}` }]
                    ]
                }
            };
        }

        case 'get_student_performance': {
            if (!result.found || !result.student) {
                return { text: result.message || `🔍 No student found in ${instName}.` };
            }

            const s = result.student;
            const stats = result.stats;
            const attemptsList = (result.recent_attempts || []).map(a => {
                const markStr = a.score !== 'Pending' ? `<b>${a.score}/${a.total_marks}</b>` : '<i>Pending</i>';
                return `• <b>${a.exam_title}</b>: ${markStr} (${a.date})`;
            }).join('\n') || '  <i>No exams taken yet</i>';

            const text = `
📊 <b>Student Performance</b> — <i>${instName}</i>
━━━━━━━━━━━━━━━━━━━
👤 <b>Name:</b> ${s.name}
🆔 <b>ID:</b> <code>${s.id}</code>
📧 <b>Email:</b> <code>${s.email || 'N/A'}</code>
📱 <b>Phone:</b> <code>${s.phone || 'N/A'}</code>

📈 <b>Performance Overview:</b>
• Total Tests Taken: <b>${stats.total_attempts}</b>
• Tests Completed: <b>${stats.completed_tests}</b>
• Average Score: <b>${stats.average_percentage}%</b>
• Highest Score: <b>${stats.highest_score}</b>

📝 <b>Recent Test Scores:</b>
${attemptsList}
            `.trim();

            const actionRow = [];
            if (s.phone && s.phone.length >= 10) {
                const cleanPhone = s.phone.replace(/\D/g, '').slice(-10);
                actionRow.push({ text: '💬 WhatsApp Student', url: `https://wa.me/91${cleanPhone}` });
            }

            return {
                text,
                replyMarkup: actionRow.length > 0 ? { inline_keyboard: [actionRow] } : undefined
            };
        }

        case 'get_pending_payments': {
            if (result.total_count === 0) {
                return { text: `🎉 No pending or abandoned payments in the last ${result.days} days for ${instName}!` };
            }

            const totalAmt = (result.total_amount || 0).toLocaleString('en-IN');
            let text = `⏳ <b>Pending / Abandoned Checkouts</b> — <i>${instName}</i>\n━━━━━━━━━━━━━━━━━━━\n`;
            text += `💰 <b>Total Pending Amount:</b> ₹${totalAmt}\n`;
            text += `👥 <b>Pending Students:</b> ${result.total_count}\n\n`;

            for (const o of result.orders.slice(0, 6)) {
                const amt = `₹${o.amount.toLocaleString('en-IN')}`;
                text += `• <b>${o.student_name}</b> (Order #${o.id})\n  📦 ${o.product_title} | <b>${amt}</b>\n  📅 ${o.date} | <code>${o.student_phone || o.student_email}</code>\n\n`;
            }

            text += `━━━━━━━━━━━━━━━━━━━\n<i>Showing top ${Math.min(result.total_count, 6)} pending order(s)</i>`;
            return { text };
        }

        case 'search_exams': {
            if (result.total_found === 0) {
                const qLabel = result.query ? ` matching "${result.query}"` : '';
                return { text: `📝 No exams found${qLabel} in ${instName}.` };
            }

            const qLabel = result.query ? ` matching "${result.query}"` : '';
            const statusLabel = result.status_filter === 'published' ? 'Published ' : result.status_filter === 'draft' ? 'Draft ' : '';
            let text = `📝 <b>${statusLabel}Exams & Tests${qLabel}</b> — <i>${instName}</i>\n━━━━━━━━━━━━━━━━━━━\n`;

            for (const e of result.exams.slice(0, 10)) {
                const status = e.is_published ? '🟢 Published' : '🔒 Draft';
                text += `• <b>${e.title}</b> (ID: <code>${e.id}</code>)\n  Marks: <b>${e.total_marks || 'N/A'}</b> | ${status}\n\n`;
            }

            text += `━━━━━━━━━━━━━━━━━━━\n<i>Showing ${Math.min(result.total_found, 10)} of ${result.total_found} exam(s)</i>`;
            return { text };
        }

        case 'get_batch_students': {
            if (!result.found || !result.batch) {
                return { text: result.message || `🔍 No batch found in ${instName}.` };
            }

            if (result.total_students === 0) {
                return {
                    text: `📚 Batch: <b>${result.batch.name}</b> (ID: <code>${result.batch.id}</code>)\n━━━━━━━━━━━━━━━━━━━\nNo students enrolled in this cohort yet.`
                };
            }

            let text = `📚 Batch: <b>${result.batch.name}</b> (ID: <code>${result.batch.id}</code>)\n👥 <b>Enrolled Students (${result.total_students}):</b>\n━━━━━━━━━━━━━━━━━━━\n`;
            for (const s of result.students) {
                const phone = s.phone ? ` • 📱 <code>${s.phone}</code>` : '';
                text += `• <b>${s.name}</b> (ID: <code>${s.id}</code>)${phone}\n  📧 <code>${s.email || 'N/A'}</code>\n\n`;
            }

            if (result.total_students > result.students.length) {
                text += `<i>...and ${result.total_students - result.students.length} more students.</i>\n`;
            }
            text += `━━━━━━━━━━━━━━━━━━━`;
            return { text };
        }

        case 'create_batch': {
            if (!result.success) {
                return { text: `❌ Failed to create batch: ${result.error || 'Unknown error'}` };
            }
            return {
                text: `✅ <b>Batch Created Successfully!</b>\n━━━━━━━━━━━━━━━━━━━\n📚 <b>Name:</b> ${result.batch.name}\n🆔 <b>Batch ID:</b> <code>${result.batch.id}</code>\n🏛 <b>Institute:</b> ${instName}\n\n<i>Students can now be enrolled into this cohort.</i>`
            };
        }

        case 'enroll_student_in_batch': {
            if (!result.success) {
                return { text: `❌ ${result.error || 'Failed to enroll student'}` };
            }
            return {
                text: `✅ <b>Student Successfully Enrolled!</b>\n━━━━━━━━━━━━━━━━━━━\n👤 <b>Student:</b> ${result.student.name} (ID: <code>${result.student.id}</code>)\n📚 <b>Batch:</b> ${result.batch.name} (ID: <code>${result.batch.id}</code>)\n🏛 <b>Institute:</b> ${instName}\n\n<i>The student now has immediate access to all courses linked to this batch.</i>`
            };
        }

        case 'reset_student_device': {
            if (!result.success) {
                return { text: result.message || `⚠️ Could not reset device: ${result.error || 'Unknown error'}` };
            }
            return {
                text: `🔓 <b>Device Lock Cleared Successfully!</b>\n━━━━━━━━━━━━━━━━━━━\n👤 <b>Student:</b> ${result.student.name} (ID: <code>${result.student.id}</code>)\n📱 <b>Phone:</b> <code>${result.student.phone || 'N/A'}</code>\n📧 <b>Email:</b> <code>${result.student.email || 'N/A'}</code>\n\n✅ <i>All previous device sessions have been terminated. The student can now log in freely on their new phone or browser!</i>`
            };
        }

        case 'get_recent_admissions': {
            if (!result.students || result.students.length === 0) {
                return { text: `👥 No recent signups found in ${instName}.` };
            }
            let text = `👥 <b>Recent Signups & Admissions</b> — <i>${instName}</i>\n━━━━━━━━━━━━━━━━━━━\n`;
            for (const s of result.students) {
                const phone = s.phone ? ` • 📱 <code>${s.phone}</code>` : '';
                text += `• <b>${s.name}</b> (ID: <code>${s.id}</code>)${phone}\n  📧 <code>${s.email || 'N/A'}</code> | 📅 ${s.joined_date}\n\n`;
            }
            text += `━━━━━━━━━━━━━━━━━━━\n<i>Showing latest ${result.students.length} student(s)</i>`;
            return { text };
        }

        default:
            return { text: `✅ Completed action <code>${toolName}</code>.` };
    }
}
