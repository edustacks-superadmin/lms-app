import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { INSTITUTES } from '../config';
import { sendMessage } from '../client';

export async function handleStudentSearch(chatId, instId, query) {
    const cleanQ = (query || '').trim();
    if (!cleanQ) {
        return sendMessage(chatId, '⚠️ Please provide a student name, phone number, or email.');
    }

    const { data: members, error } = await supabaseAdmin
        .from('members')
        .select('id, first_name, last_name, display_name, email, phone_number, created_at, auth_user_id')
        .eq('institute_id', instId)
        .or(`email.ilike.%${cleanQ}%,phone_number.ilike.%${cleanQ}%,first_name.ilike.%${cleanQ}%,last_name.ilike.%${cleanQ}%,display_name.ilike.%${cleanQ}%`)
        .limit(5);

    if (error) {
        return sendMessage(chatId, `⚠️ Search error: ${error.message}`);
    }

    if (!members || members.length === 0) {
        return sendMessage(chatId, `🔍 No students found matching "<b>${cleanQ}</b>" in ${INSTITUTES[instId]?.name}.`);
    }

    for (const m of members) {
        const fullName = [m.first_name, m.last_name].filter(Boolean).join(' ') || m.display_name || 'Student';
        const phone = m.phone_number || 'N/A';
        const email = m.email || 'N/A';
        const joinedDate = m.created_at ? new Date(m.created_at).toLocaleDateString('en-IN') : 'N/A';

        // Fetch student's enrolled batches
        const { data: bm } = await supabaseAdmin
            .from('batch_members')
            .select('batch_id, batches(id, name)')
            .eq('member_id', m.id);

        const batchNames = (bm || []).map(b => b.batches?.name).filter(Boolean);
        const batchIds = (bm || []).map(b => b.batch_id).filter(Boolean);
        const batchesStr = batchNames.length > 0 
            ? batchNames.map(b => `  • <code>${b}</code>`).join('\n') 
            : '  <i>None (Unassigned)</i>';

        // Fetch accessible courses (via batches + direct enrollments)
        let courseList = [];
        if (batchIds.length > 0) {
            const { data: bc } = await supabaseAdmin
                .from('batch_courses')
                .select('course_id, courses(id, title)')
                .in('batch_id', batchIds);

            for (const row of (bc || [])) {
                if (row.courses?.title) {
                    courseList.push(row.courses.title);
                }
            }
        }

        const { data: directEnrollments } = await supabaseAdmin
            .from('enrollments')
            .select('course_id, courses(id, title)')
            .eq('member_id', m.id);

        for (const row of (directEnrollments || [])) {
            if (row.courses?.title) {
                courseList.push(row.courses.title);
            }
        }

        courseList = [...new Set(courseList)];
        const coursesStr = courseList.length > 0
            ? courseList.slice(0, 6).map(c => `  • <code>${c}</code>`).join('\n') + (courseList.length > 6 ? `\n  <i>...and ${courseList.length - 6} more</i>` : '')
            : '  <i>None</i>';

        const text = `
👤 <b>Student Profile</b> — <i>${INSTITUTES[instId]?.name}</i>
━━━━━━━━━━━━━━━━━━━
🆔 <b>ID:</b> <code>${m.id}</code>
📛 <b>Name:</b> ${fullName}
📱 <b>Phone:</b> <code>${phone}</code>
📧 <b>Email:</b> <code>${email}</code>
📅 <b>Enrolled:</b> ${joinedDate}
🔒 <b>Auth ID:</b> <code>${m.auth_user_id ? 'Active' : 'Unlinked'}</code>

📚 <b>Active Batches (${batchNames.length}):</b>
${batchesStr}

📖 <b>Accessible Courses (${courseList.length}):</b>
${coursesStr}
        `.trim();

        const buttons = [];
        const actionRow = [];

        if (m.auth_user_id) {
            actionRow.push({ text: '🔓 Reset Device Lock', callback_data: `reset_dev_${m.auth_user_id}_${m.id}` });
        }
        if (m.phone_number && m.phone_number.length >= 10) {
            const cleanPhone = m.phone_number.replace(/\D/g, '').slice(-10);
            actionRow.push({ text: '💬 WhatsApp', url: `https://wa.me/91${cleanPhone}` });
        }

        if (actionRow.length > 0) buttons.push(actionRow);

        await sendMessage(chatId, text, { inline_keyboard: buttons });
    }
}

export async function handleRecentStudents(chatId, instId) {
    const { data: members, error } = await supabaseAdmin
        .from('members')
        .select('id, first_name, last_name, display_name, email, phone_number, created_at')
        .eq('institute_id', instId)
        .order('id', { ascending: false })
        .limit(6);

    if (error || !members) {
        return sendMessage(chatId, '⚠️ Error fetching recent students.');
    }

    let text = `👥 <b>Recent Signups</b> — <i>${INSTITUTES[instId]?.name}</i>\n━━━━━━━━━━━━━━━━━━━\n`;
    for (const m of members) {
        const name = [m.first_name, m.last_name].filter(Boolean).join(' ') || m.display_name || m.email;
        const phone = m.phone_number ? ` • 📱 <code>${m.phone_number}</code>` : '';
        text += `• <b>${name}</b> (ID: <code>${m.id}</code>)${phone}\n  📧 <code>${m.email || 'N/A'}</code>\n`;
    }

    text += `━━━━━━━━━━━━━━━━━━━\n<i>Tip: Type any student name or phone number directly to view details or unlock devices!</i>`;
    return sendMessage(chatId, text);
}
