import prisma from '@/lib/prisma';
import { sendMessage } from '../client';

export async function handleResetDevice(chatId, authUserId, memberId = null) {
    try {
        if (!authUserId) {
            return sendMessage(chatId, '❌ Student has no active auth ID.');
        }

        // Delete from auth.sessions via Prisma raw execute
        await prisma.$executeRaw`
            DELETE FROM auth.sessions WHERE user_id = ${authUserId}::uuid
        `;

        return sendMessage(
            chatId,
            `✅ <b>Device Lock Cleared Successfully!</b>\n\nAll existing login sessions for student ID <code>${memberId || authUserId}</code> have been terminated.\nThe student can now immediately log in on their new phone or browser!`
        );
    } catch (err) {
        console.error('Error resetting device sessions:', err);
        return sendMessage(chatId, `⚠️ Failed to reset sessions: ${err.message}`);
    }
}
