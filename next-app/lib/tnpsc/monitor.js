import { supabaseAdmin } from '@/lib/supabaseAdmin';
import prisma from '@/lib/prisma';
import { sendTelegram, sendMessage } from '@/lib/telegram-admin/client';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { generateAndUploadTnpscThumbnail } from './thumbnail';

const CHANNEL_USERNAME = 'TNPSC_Office';
const CHANNEL_URL = `https://t.me/s/${CHANNEL_USERNAME}`;
const QUIET_WINDOW_MS = 10 * 60 * 1000; // Wait 10 mins if TNPSC is mid-posting multiple parts

function decodeHtmlEntities(str = '') {
    return str
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'");
}

function stripHtml(html = '') {
    return decodeHtmlEntities(
        html
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<[^>]+>/g, '')
    ).trim();
}

/**
 * Fetches and parses recent public messages from https://t.me/s/TNPSC_Office
 */
export async function scrapeTnpscChannel() {
    const res = await fetch(CHANNEL_URL, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
        throw new Error(`Failed to fetch ${CHANNEL_URL}: HTTP ${res.status}`);
    }
    const html = await res.text();
    const blocks = html.split('<div class="tgme_widget_message_wrap');
    const messages = [];

    for (const block of blocks.slice(1)) {
        const idMatch = block.match(/data-post="TNPSC_Office\/(\d+)"/);
        if (!idMatch) continue;

        const msgId = Number(idMatch[1]);
        const timeMatch = block.match(/datetime="([^"]+)"/);
        const textMatch = block.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/);
        const docTitleMatch = block.match(/<div class="tgme_widget_message_document_title[^"]*"[^>]*>([\s\S]*?)<\/div>/);
        const photos = [...block.matchAll(/background-image:url\('([^']+)'\)/g)].map(m => m[1]);
        const links = [...block.matchAll(/href="(https?:\/\/[^"]+)"/g)]
            .map(m => decodeHtmlEntities(m[1]))
            .filter(u => !u.startsWith('https://t.me/'));

        messages.push({
            msgId,
            time: timeMatch?.[1] || null,
            text: stripHtml(textMatch?.[1] || ''),
            docTitle: stripHtml(docTitleMatch?.[1] || ''),
            photos: [...new Set(photos)],
            links: [...new Set(links)],
        });
    }

    return messages.sort((a, b) => a.msgId - b.msgId);
}

async function fetchImageAsBase64(url) {
    try {
        const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
        if (!res.ok) return null;
        const buf = Buffer.from(await res.arrayBuffer());
        const mime = res.headers.get('content-type') || 'image/jpeg';
        return { mimeType: mime.split(';')[0], data: buf.toString('base64') };
    } catch {
        return null;
    }
}

/**
 * Uses Gemini 2.5 Flash to group related consecutive TNPSC messages (images + PDFs + links)
 * into single coherent topics and generate structured post drafts.
 */
export async function analyzeAndGroupWithGemini(messages) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error('GEMINI_API_KEY is missing');

    const parts = [];
    const msgDescriptions = [];

    // Attach up to 4 images across the batch so Gemini can read notice text inside images
    let attachedImages = 0;
    for (const m of messages) {
        const lines = [
            `Message ID: ${m.msgId}`,
            `Timestamp: ${m.time || 'unknown'}`,
            m.text ? `Text: ${m.text}` : null,
            m.docTitle ? `Attached PDF/File: ${m.docTitle}` : null,
            m.links?.length ? `Links: ${m.links.join(', ')}` : null,
            m.photos?.length ? `Has ${m.photos.length} image(s)` : null,
        ].filter(Boolean);
        msgDescriptions.push(lines.join('\n'));

        for (const photoUrl of m.photos || []) {
            if (attachedImages >= 4) break;
            const img = await fetchImageAsBase64(photoUrl);
            if (img) {
                parts.push({ text: `[Image from Message ID ${m.msgId}]` });
                parts.push({ inlineData: img });
                attachedImages++;
            }
        }
    }

    const prompt = `You are an expert editor for Mahesh IES Academy (a TNPSC / GATE / Engineering coaching institute).
Below are ${messages.length} consecutive message(s) from the official TNPSC Telegram channel (@TNPSC_Office):

${msgDescriptions.join('\n\n---\n\n')}

CRITICAL GROUPING RULE:
TNPSC frequently posts 2 to 4 separate messages for ONE single announcement (for example: an image notice, then a PDF file, then a checkmemo/result link 5-15 minutes later).
- You MUST group all messages that belong to the SAME exam/notification/topic into ONE single post draft!
- Only create multiple groups if the messages are clearly about DIFFERENT exams or unrelated notifications.

For each topic group, return clean JSON matching this exact schema:
{
  "groups": [
    {
      "msg_ids": [2994, 2995],
      "title": "Clear, attractive student-friendly headline (max 85 chars)",
      "summary": "Concise 1-2 sentence summary for the mobile notification and card preview.",
      "exam_badge": "Short exam/notification label e.g. Group I Services (05/2026)",
      "date_badge": "Key date window if any e.g. 23.12.2026 - 06.01.2027 (or empty string)",
      "content_html": "Well-structured HTML (<p>, <h3>, <ul><li>, <a href=\\"...\\">) explaining the update, important dates, action required by candidates, and all official TNPSC links/PDF names."
    }
  ]
}`;

    parts.push({ text: prompt });

    let geminiRes;
    let lastErr = '';
    const modelsToTry = ['gemini-3.8-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest'];
    for (const modelName of modelsToTry) {
        geminiRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ role: 'user', parts }],
                    generationConfig: {
                        responseMimeType: 'application/json',
                        temperature: 0.2,
                    },
                }),
                signal: AbortSignal.timeout(15000),
            }
        );
        if (geminiRes.ok) break;
        lastErr = `Gemini API error ${geminiRes.status} (${modelName}): ${await geminiRes.text()}`;
        if (geminiRes.status !== 503 && geminiRes.status !== 404 && geminiRes.status !== 429) {
            throw new Error(lastErr);
        }
    }

    if (!geminiRes?.ok) {
        throw new Error(lastErr || 'Gemini API failed');
    }

    const geminiJson = await geminiRes.json();
    const rawText = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText);
    return Array.isArray(parsed.groups) ? parsed.groups : [];
}

/**
 * Sends a draft preview (generated 16:9 thumbnail + summary + Approve/Regenerate/Skip buttons)
 * to all authorized Admin Telegram chats.
 */
export async function sendDraftForApproval(draft) {
    const chatIds = await getAdminNotificationChatIds(10);
    if (!chatIds.length) {
        console.warn('[TNPSC Monitor] No admin Telegram chat IDs found.');
        return;
    }

    const linksText = (draft.source_links || []).length
        ? `\n🔗 <b>Links:</b>\n${draft.source_links.map(l => `• ${l}`).join('\n')}`
        : '';

    const caption =
        `📢 <b>New TNPSC Channel Update Draft (#${draft.id})</b>\n\n` +
        `<b>${draft.title}</b>\n\n` +
        `${draft.summary || ''}\n` +
        (draft.exam_badge ? `\n🏷 <b>Exam:</b> ${draft.exam_badge}` : '') +
        (draft.date_badge ? `\n📅 <b>Dates:</b> ${draft.date_badge}` : '') +
        `\n🧩 <b>Grouped Msgs:</b> ${(draft.channel_msg_ids || []).join(', ')}` +
        linksText;

    const replyMarkup = {
        inline_keyboard: [
            [
                { text: '✅ Approve & Publish', callback_data: `tnpsc_pub_${draft.id}` },
                { text: '🔄 Regenerate', callback_data: `tnpsc_regen_${draft.id}` },
            ],
            [
                { text: '❌ Skip', callback_data: `tnpsc_skip_${draft.id}` },
            ],
        ],
    };

    for (const chatId of chatIds) {
        if (draft.thumbnail_url) {
            const res = await sendTelegram('sendPhoto', {
                chat_id: chatId,
                photo: draft.thumbnail_url,
                caption: caption.slice(0, 1020),
                parse_mode: 'HTML',
                reply_markup: replyMarkup,
            });
            if (res?.ok) continue;
        }
        await sendMessage(chatId, caption, { reply_markup: replyMarkup });
    }
}

/**
 * Main cron runner: checks @TNPSC_Office, groups new messages, generates thumbnail,
 * saves draft, and asks admin for approval on Telegram.
 */
export async function runTnpscMonitor({ force = false } = {}) {
    let step = 'scrape_channel';
    try {
        const allMessages = await scrapeTnpscChannel();
        if (!allMessages.length) {
            return { success: true, message: 'No messages scraped from @TNPSC_Office' };
        }

        step = 'supabase_cursor';
        const { data: latestRow } = await supabaseAdmin
            .from('tnpsc_telegram_drafts')
            .select('max_msg_id')
            .eq('channel_username', CHANNEL_USERNAME)
            .order('max_msg_id', { ascending: false })
            .limit(1)
            .maybeSingle();

        let newMessages;
        if (!latestRow) {
            const latestMsgId = allMessages[allMessages.length - 1].msgId;
            newMessages = allMessages.filter(m => m.msgId >= latestMsgId - 2);
        } else {
            newMessages = allMessages.filter(m => m.msgId > latestRow.max_msg_id);
        }

        if (!newMessages.length) {
            return { success: true, message: 'No new TNPSC messages', lastMaxMsgId: latestRow?.max_msg_id || null };
        }

        const newest = newMessages[newMessages.length - 1];
        if (!force && newest.time) {
            const ageMs = Date.now() - new Date(newest.time).getTime();
            if (ageMs >= 0 && ageMs < QUIET_WINDOW_MS) {
                return {
                    success: true,
                    waitingForMoreParts: true,
                    message: `Newest message (${newest.msgId}) is ${Math.round(ageMs / 60000)}m old; waiting 10m quiet window to group multi-part posts.`,
                };
            }
        }

        step = 'gemini_analyze';
        const groups = await analyzeAndGroupWithGemini(newMessages);
        const createdDrafts = [];

        for (const grp of groups) {
            const grpIds = Array.isArray(grp.msg_ids) && grp.msg_ids.length
                ? grp.msg_ids.map(Number)
                : newMessages.map(m => m.msgId);

            const grpMessages = newMessages.filter(m => grpIds.includes(m.msgId));
            const sourceLinks = [...new Set(grpMessages.flatMap(m => m.links || []))];
            const sourcePhotos = [...new Set(grpMessages.flatMap(m => m.photos || []))];
            const maxMsgId = Math.max(...grpIds);

            step = 'thumbnail_r2';
            const thumbnailUrl = await generateAndUploadTnpscThumbnail({
                title: grp.title,
                examBadge: grp.exam_badge || 'TNPSC Official Notification',
                dateBadge: grp.date_badge || '',
                summary: grp.summary || '',
            });

            step = 'supabase_insert';
            const { data: inserted, error: insErr } = await supabaseAdmin
                .from('tnpsc_telegram_drafts')
                .insert({
                    channel_username: CHANNEL_USERNAME,
                    channel_msg_ids: grpIds,
                    max_msg_id: maxMsgId,
                    title: grp.title,
                    summary: grp.summary || '',
                    content: grp.content_html || grp.summary || '',
                    exam_badge: grp.exam_badge || '',
                    date_badge: grp.date_badge || '',
                    thumbnail_url: thumbnailUrl,
                    source_links: sourceLinks,
                    source_photos: sourcePhotos,
                    raw_messages: grpMessages,
                    status: 'pending',
                })
                .select('*')
                .single();

            if (insErr) throw insErr;

            step = 'telegram_send';
            await sendDraftForApproval(inserted);
            createdDrafts.push({ id: inserted.id, title: inserted.title, msgIds: grpIds });
        }

        return {
            success: true,
            processedMessages: newMessages.map(m => m.msgId),
            draftsCreated: createdDrafts,
        };
    } catch (err) {
        const causeMsg = err?.cause ? ` (${err.cause.code || ''} ${err.cause.message || ''})`.trim() : '';
        throw new Error(`[${step}] ${err.message}${causeMsg}`);
    }
}

/**
 * Publishes an approved TNPSC draft to the `posts` table (and triggers push notifications on next cron).
 */
export async function publishTnpscDraft(draftId) {
    const { data: draft, error } = await supabaseAdmin
        .from('tnpsc_telegram_drafts')
        .select('*')
        .eq('id', draftId)
        .single();

    if (error || !draft) throw new Error('Draft not found');
    if (draft.status === 'published' && draft.published_post_id) {
        return { alreadyPublished: true, postId: draft.published_post_id, title: draft.title };
    }

    const slugBase = (draft.title || 'tnpsc-update')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '')
        .slice(0, 60);
    const slug = `${slugBase}-${Date.now().toString(36).slice(-4)}`;

    const newPost = await prisma.posts.create({
        data: {
            title: draft.title,
            summary: draft.summary || draft.title,
            description: draft.summary || draft.title,
            content: draft.content,
            cover_image: draft.thumbnail_url,
            status: 'published',
            institute_id: BigInt(10),
            slug,
            publication_date: new Date(),
            access_control: 'Public',
            allow_comments: true,
            is_featured: true,
            is_deleted: false,
            notification_sent: false,
        },
    });

    await supabaseAdmin
        .from('tnpsc_telegram_drafts')
        .update({
            status: 'published',
            published_post_id: Number(newPost.id),
            updated_at: new Date().toISOString(),
        })
        .eq('id', draftId);

    return { alreadyPublished: false, postId: Number(newPost.id), title: draft.title };
}

/**
 * Regenerates a draft's Gemini summary & thumbnail and re-sends it to Telegram for approval.
 */
export async function regenerateTnpscDraft(draftId) {
    const { data: draft, error } = await supabaseAdmin
        .from('tnpsc_telegram_drafts')
        .select('*')
        .eq('id', draftId)
        .single();

    if (error || !draft) throw new Error('Draft not found');
    const rawMsgs = Array.isArray(draft.raw_messages) ? draft.raw_messages : [];
    if (!rawMsgs.length) throw new Error('No raw messages stored for regeneration');

    const groups = await analyzeAndGroupWithGemini(rawMsgs);
    const grp = groups[0];
    if (!grp) throw new Error('Gemini returned no draft');

    const thumbnailUrl = await generateAndUploadTnpscThumbnail({
        title: grp.title,
        examBadge: grp.exam_badge || 'TNPSC Official Notification',
        dateBadge: grp.date_badge || '',
        summary: grp.summary || '',
    });

    const { data: updated, error: updErr } = await supabaseAdmin
        .from('tnpsc_telegram_drafts')
        .update({
            title: grp.title,
            summary: grp.summary || '',
            content: grp.content_html || grp.summary || '',
            exam_badge: grp.exam_badge || '',
            date_badge: grp.date_badge || '',
            thumbnail_url: thumbnailUrl,
            updated_at: new Date().toISOString(),
        })
        .eq('id', draftId)
        .select('*')
        .single();

    if (updErr) throw updErr;
    await sendDraftForApproval(updated);
    return updated;
}
