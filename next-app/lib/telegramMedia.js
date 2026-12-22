import { uploadToR2 } from '@/lib/r2';
import {
    sanitizePlainMath,
    saveMentorChatTurn,
    generateStudyMentorMediaReply,
} from '@/lib/aiStudyMentor';

export async function extractTelegramMedia({ token, msg }) {
    if (!token || !msg) return null;
    let fileId = null;
    let mimeType = '';
    let isAudio = false;

    if (Array.isArray(msg.photo) && msg.photo.length > 0) {
        fileId = msg.photo[msg.photo.length - 1]?.file_id;
        mimeType = 'image/jpeg';
    } else if (msg.voice?.file_id) {
        fileId = msg.voice.file_id;
        mimeType = String(msg.voice.mime_type || 'audio/ogg').split(';')[0].trim();
        isAudio = true;
    } else if (msg.audio?.file_id) {
        fileId = msg.audio.file_id;
        mimeType = String(msg.audio.mime_type || 'audio/mpeg').split(';')[0].trim();
        isAudio = true;
    }

    if (!fileId) return null;

    try {
        const gf = await fetch(`https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`, {
            signal: AbortSignal.timeout(5000),
        });
        const gfj = await gf.json();
        const filePath = gfj?.result?.file_path;
        if (!filePath) return null;

        const dl = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`, {
            signal: AbortSignal.timeout(8000),
        });
        if (!dl.ok) return null;
        const buf = Buffer.from(await dl.arrayBuffer());
        if (!buf.length || buf.length > 8 * 1024 * 1024) return null;

        return {
            base64Data: buf.toString('base64'),
            mimeType,
            isAudio,
            caption: String(msg.caption || '').trim(),
        };
    } catch (err) {
        console.warn('[Telegram Media] Download failed:', err?.message);
        return null;
    }
}

export async function handleTelegramMediaTurn({
    token,
    chatId,
    dbChatId,
    senderLabel,
    dedupMsgId,
    botSlug = 'main-student',
    mediaInfo,
    history = [],
    onSupportMedia = null,
}) {
    let mediaUrl = '';
    try {
        const ext = mediaInfo.mimeType.split('/')[1]?.split('+')[0] || (mediaInfo.isAudio ? 'ogg' : 'jpg');
        const r2Key = `tg-media/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
        mediaUrl = await uploadToR2(r2Key, Buffer.from(mediaInfo.base64Data, 'base64'), mediaInfo.mimeType);
    } catch (err) {
        console.warn('[Telegram Media] R2 upload skipped:', err?.message);
    }

    const mediaResult = await generateStudyMentorMediaReply({ ...mediaInfo, history, platform: 'telegram' });
    const reply = mediaResult?.reply
        ? sanitizePlainMath(mediaResult.reply)
        : 'Thanks for sending that! Please type your question text or share your Order ID / doubt here so I can help right away.';

    const userMediaLog = [
        `${mediaInfo.isAudio ? '[Voice Note]' : '[Image]'}${mediaUrl ? ` ${mediaUrl}` : ''}`,
        mediaResult?.transcript ? `Transcript: ${mediaResult.transcript}` : '',
        mediaInfo.caption || '',
    ].filter(Boolean).join('\n');

    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text: reply }),
        signal: AbortSignal.timeout(8000),
    });

    await Promise.allSettled([
        saveMentorChatTurn({ chatId: dbChatId, phone: senderLabel ? senderLabel.slice(0, 60) : null, role: 'user', message: userMediaLog, waMessageId: dedupMsgId, botSlug }),
        saveMentorChatTurn({ chatId: dbChatId, phone: senderLabel ? senderLabel.slice(0, 60) : null, role: 'model', message: reply, botSlug }),
        ...(/mahesh sir|payment|upi|order id|screenshot/i.test(reply) && typeof onSupportMedia === 'function'
            ? [onSupportMedia(userMediaLog)]
            : []),
    ]);

    return { ok: true, action: 'telegram_media_reply' };
}
