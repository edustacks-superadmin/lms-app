import { INSTITUTES } from '../config';
import { sendMessage, getMainKeyboard } from '../client';

export async function handleSwitchMenu(chatId) {
    const buttons = [
        [{ text: '🏛 Mahesh IES Academy (ID 10)', callback_data: 'switch_to_10' }],
        [{ text: "🏛 It's Time For TNPSC (ID 13)", callback_data: 'switch_to_13' }]
    ];
    return sendMessage(
        chatId,
        '🏛 <b>Select Active Institute:</b>\nAll subsequent commands (revenue, students, batches, courses) will filter by your selection.',
        { inline_keyboard: buttons }
    );
}

export function sendWelcome(chatId, instId) {
    const instName = INSTITUTES[instId]?.name || 'Mahesh IES Academy';
    const text = `
🤖 <b>Welcome, Director Mahesh!</b>
━━━━━━━━━━━━━━━━━━━
Active Institute: <b>${instName}</b>

You can tap the buttons below or send natural commands:
• <code>/revenue</code> — Today's and weekly collections
• <code>/student rahul</code> — Lookup student & reset device
• <code>/courses &lt;keyword&gt;</code> — Search courses & study material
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
