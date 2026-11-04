import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { INSTITUTES } from '../config';
import { sendMessage } from '../client';

export async function handleBatches(chatId, instId) {
    const { data: batches, error } = await supabaseAdmin
        .from('batches')
        .select('id, name, is_local')
        .eq('institute_id', instId)
        .order('id', { ascending: false })
        .limit(8);

    if (error || !batches || batches.length === 0) {
        return sendMessage(chatId, `📚 No batches found for <b>${INSTITUTES[instId]?.name}</b>.\n\nUse <code>/new_batch &lt;name&gt;</code> to create one.`);
    }

    const batchIds = batches.map(b => b.id);
    const { data: membersCount } = await supabaseAdmin
        .from('batch_members')
        .select('batch_id')
        .in('batch_id', batchIds);

    const countMap = {};
    for (const row of (membersCount || [])) {
        countMap[row.batch_id] = (countMap[row.batch_id] || 0) + 1;
    }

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

export async function handleBatchSearch(chatId, instId, query) {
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

export async function handleBatchStudents(chatId, batchId) {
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

export async function handleCreateBatch(chatId, instId, batchName) {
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

    return sendMessage(
        chatId,
        `✅ <b>Batch Created Successfully!</b>\n━━━━━━━━━━━━━━━━━━━\n📚 Name: <b>${newBatch.name}</b>\n🆔 Batch ID: <code>${newBatch.id}</code>\n🏛 Institute: <b>${INSTITUTES[instId]?.name}</b>\n\nTo enroll a student into this batch, use:\n<code>/add_to_batch &lt;phone/email&gt; ${newBatch.id}</code>`
    );
}

export async function handleAssignStudentToBatch(chatId, instId, studentQuery, batchId) {
    if (!studentQuery || !batchId) {
        return sendMessage(chatId, '⚠️ Format: <code>/add_to_batch &lt;phone/email&gt; &lt;batch_id&gt;</code>\nExample: <code>/add_to_batch 9840123456 1</code>');
    }

    const cleanQ = studentQuery.trim();
    const cleanBatchId = parseInt(batchId, 10);

    const { data: batch } = await supabaseAdmin
        .from('batches')
        .select('id, name')
        .eq('id', cleanBatchId)
        .eq('institute_id', instId)
        .maybeSingle();

    if (!batch) {
        return sendMessage(chatId, `❌ Batch ID <code>${cleanBatchId}</code> not found in ${INSTITUTES[instId]?.name}.`);
    }

    const { data: member } = await supabaseAdmin
        .from('members')
        .select('id, first_name, last_name, display_name, phone_number, email')
        .eq('institute_id', instId)
        .or(`email.eq.${cleanQ},phone_number.eq.${cleanQ}`)
        .maybeSingle();

    if (!member) {
        return sendMessage(chatId, `❌ Student with phone/email "<b>${cleanQ}</b>" not found in ${INSTITUTES[instId]?.name}.`);
    }

    const { error: insertErr } = await supabaseAdmin
        .from('batch_members')
        .upsert({
            batch_id: cleanBatchId,
            member_id: member.id,
        }, { onConflict: 'batch_id, member_id' });

    if (insertErr) {
        return sendMessage(chatId, `⚠️ Failed to assign student: ${insertErr.message}`);
    }

    const studentName = [member.first_name, member.last_name].filter(Boolean).join(' ') || member.display_name || member.email;

    return sendMessage(
        chatId,
        `✅ <b>Student Added to Batch!</b>\n━━━━━━━━━━━━━━━━━━━\n👤 Student: <b>${studentName}</b> (ID: <code>${member.id}</code>)\n📚 Batch: <b>${batch.name}</b> (ID: <code>${batch.id}</code>)\n🏛 Institute: <b>${INSTITUTES[instId]?.name}</b>`
    );
}
