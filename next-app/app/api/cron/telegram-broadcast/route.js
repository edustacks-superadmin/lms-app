import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

function escapeHtml(text = '') {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

// Helper: Filter products belonging to a specific channel
export function getChannelProducts(channel, allChannels, allProducts) {
    const hasCategoryIds = Array.isArray(channel.category_ids) && channel.category_ids.length > 0;

    // 1. If this channel has explicitly configured categories that match products, use them
    if (hasCategoryIds) {
        const matching = allProducts.filter(p => channel.category_ids.includes(p.category_id));
        if (matching.length > 0) {
            return matching;
        }
    }

    // 2. Primary/general channel fallback:
    // Receives all products that are NOT claimed by other channels that have dedicated categories
    const otherChannelsClaimedCategoryIds = new Set(
        allChannels
            .filter(c => c.id !== channel.id && Array.isArray(c.category_ids) && c.category_ids.length > 0)
            .flatMap(c => c.category_ids)
    );

    const unclaimedProducts = allProducts.filter(p => !otherChannelsClaimedCategoryIds.has(p.category_id));
    if (unclaimedProducts.length > 0) {
        return unclaimedProducts;
    }

    // 3. Fallback: all active products
    return allProducts;
}

export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const instituteId = parseInt(searchParams.get('instituteId') || '10', 10);
        const force = searchParams.get('force') === 'true'; // Allow manual "Run Now" testing
        const targetChannelId = searchParams.get('channelId'); // Optional: run for specific channel only

        // 1. Fetch institute settings and telegram config
        const { data: settings, error: sErr } = await supabaseAdmin
            .from('institute_settings')
            .select('admin_dashboard_config, website')
            .eq('institute_id', instituteId)
            .maybeSingle();

        if (sErr) throw sErr;

        const currentDashboardConfig = settings?.admin_dashboard_config || {};
        const telegramConfig = currentDashboardConfig.telegram_config || {};
        const botToken = telegramConfig.bot_token;
        const channels = telegramConfig.channels || [];
        const autoSchedule = telegramConfig.auto_schedule || { enabled: false };

        if (!botToken) {
            return NextResponse.json({ success: false, message: 'Telegram Bot Token not configured' });
        }

        if (channels.length === 0) {
            return NextResponse.json({ success: false, message: 'No Telegram channels configured' });
        }

        if (!autoSchedule.enabled && !force) {
            return NextResponse.json({
                success: true,
                message: 'Telegram automated schedule is currently paused. Enable it in Admin Settings.'
            });
        }

        // 2. Fetch all active products
        const { data: products, error: pErr } = await supabaseAdmin
            .from('products')
            .select('id, title, slug, price, strikethrough_price, image, category_id, is_active, short_description')
            .eq('institute_id', instituteId)
            .eq('is_active', true)
            .order('display_order', { ascending: true });

        if (pErr || !products || products.length === 0) {
            return NextResponse.json({ success: false, message: 'No active products found to broadcast' });
        }

        // 3. Fetch product categories lookup map
        const { data: allCategories } = await supabaseAdmin
            .from('product_categories')
            .select('id, name')
            .eq('institute_id', instituteId);
        const categoryMap = new Map((allCategories || []).map(c => [c.id, c.name]));

        // 4. Per-Channel Loop State
        const channelLoopState = { ...(telegramConfig.channel_loop_state || {}) };
        const channelsToProcess = targetChannelId
            ? channels.filter(c => c.id === targetChannelId || c.chat_id === targetChannelId)
            : channels;

        const baseUrl = (settings?.website || 'https://maheshiesacademy.edustacks.co.in').replace(/\/$/, '');
        const dispatchResults = [];
        const historyEntries = [];

        // 5. Dispatch 1 product per connected channel (3x daily per channel = 6x daily total for 2 channels)
        for (const ch of channelsToProcess) {
            const channelProducts = getChannelProducts(ch, channels, products);
            if (!channelProducts || channelProducts.length === 0) {
                dispatchResults.push({
                    channel_id: ch.id,
                    channel_name: ch.name,
                    success: false,
                    error: 'No active products found for this channel category'
                });
                continue;
            }

            const chState = channelLoopState[ch.id] || {};
            const lastIdx = typeof chState.last_index === 'number' ? chState.last_index : -1;
            const nextIdx = (lastIdx + 1) % channelProducts.length;
            const product = channelProducts[nextIdx];

            const categoryName = categoryMap.get(product.category_id) || '';
            const productUrl = `${baseUrl}/store/product/${product.id}`;
            const waPhone = (process.env.NEXT_PUBLIC_WHATSAPP_ENQUIRY_NUMBER || '917010056913').replace(/\D/g, '');
            const waText = `Hi, I would like to enquire about "${product.title}"${product.price != null ? ` (₹${product.price})` : ''}. Link: ${productUrl}`;
            const whatsappUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(waText)}`;

            // Build Caption
            const parts = [];
            parts.push(`<b>${escapeHtml(product.title)}</b>`);
            if (categoryName) {
                parts.push(`Category: <b>${escapeHtml(categoryName)}</b>`);
            }
            if (product.price !== undefined && product.price !== null) {
                if (product.strikethrough_price && Number(product.strikethrough_price) > Number(product.price)) {
                    parts.push(`Price: <b>₹${product.price}</b> <s>₹${product.strikethrough_price}</s> 🔥`);
                } else {
                    parts.push(`Price: <b>₹${product.price}</b>`);
                }
            }
            if (product.short_description) {
                parts.push(`\n<i>${escapeHtml(product.short_description)}</i>`);
            }
            parts.push(`\n👉 <a href="${productUrl}">View &amp; Enrol</a>`);
            parts.push(`💬 <a href="${whatsappUrl}">Enquire / Chat on WhatsApp</a>`);

            const cleanChatId = ch.chat_id.trim().startsWith('@') || ch.chat_id.trim().startsWith('-100')
                ? ch.chat_id.trim()
                : `@${ch.chat_id.trim()}`;

            const channelHashtags = ch.default_hashtags || '#MIAcademy';
            const finalCaption = `${parts.join('\n')}\n\n${channelHashtags}`;

            const inlineKeyboard = {
                inline_keyboard: [
                    [
                        { text: '🚀 View & Enrol', url: productUrl },
                        { text: '💬 Enquire / Chat', url: whatsappUrl }
                    ]
                ]
            };

            let sendSuccess = false;
            let sendError = null;

            try {
                let telegramRes;
                if (product.image) {
                    telegramRes = await fetch(`https://api.telegram.org/bot${botToken.trim()}/sendPhoto`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            chat_id: cleanChatId,
                            photo: product.image,
                            caption: finalCaption,
                            parse_mode: 'HTML',
                            reply_markup: inlineKeyboard
                        })
                    });
                } else {
                    telegramRes = await fetch(`https://api.telegram.org/bot${botToken.trim()}/sendMessage`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            chat_id: cleanChatId,
                            text: finalCaption,
                            parse_mode: 'HTML',
                            reply_markup: inlineKeyboard
                        })
                    });
                }

                const resJson = await telegramRes.json();
                sendSuccess = !!resJson.ok;
                if (!resJson.ok) {
                    sendError = resJson.description;
                }
            } catch (err) {
                sendSuccess = false;
                sendError = err.message;
            }

            // Update channel loop state
            channelLoopState[ch.id] = {
                last_index: nextIdx,
                last_product_id: product.id,
                last_product_title: product.title,
                last_sent_at: new Date().toISOString()
            };

            dispatchResults.push({
                channel_id: ch.id,
                channel_name: ch.name,
                chat_id: cleanChatId,
                product_id: product.id,
                product_title: product.title,
                index: nextIdx,
                total_channel_products: channelProducts.length,
                success: sendSuccess,
                error: sendError
            });

            historyEntries.push({
                id: Date.now() + Math.floor(Math.random() * 1000),
                product_id: product.id,
                product_title: product.title,
                sent_at: new Date().toISOString(),
                is_automated_cron: true,
                targets: [{
                    channel_name: ch.name,
                    chat_id: cleanChatId,
                    success: sendSuccess,
                    error: sendError
                }]
            });

            // Gentle delay between telegram requests to be friendly to rate limits
            if (channelsToProcess.length > 1) {
                await new Promise(r => setTimeout(r, 600));
            }
        }

        // 6. Update Database State
        const existingHistory = telegramConfig.history || [];
        const lastSuccessItem = dispatchResults.find(d => d.success) || dispatchResults[0];

        const updatedTelegramConfig = {
            ...telegramConfig,
            channel_loop_state: channelLoopState,
            last_loop_product_title: lastSuccessItem?.product_title || telegramConfig.last_loop_product_title,
            last_loop_sent_at: new Date().toISOString(),
            history: [...historyEntries, ...existingHistory].slice(0, 60)
        };

        await supabaseAdmin
            .from('institute_settings')
            .update({
                admin_dashboard_config: {
                    ...currentDashboardConfig,
                    telegram_config: updatedTelegramConfig
                }
            })
            .eq('institute_id', instituteId);

        return NextResponse.json({
            success: true,
            message: `Automated loop dispatched across ${dispatchResults.length} channel(s) (3 slots daily = ${dispatchResults.length * 3} posts/day)`,
            dispatches: dispatchResults
        });
    } catch (err) {
        console.error('[Telegram Cron] Error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
