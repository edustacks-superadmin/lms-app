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

export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const instituteId = parseInt(searchParams.get('instituteId') || '10', 10);
        const force = searchParams.get('force') === 'true'; // Allow manual "Run Now" testing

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

        // 3. Round-Robin Loop Index Calculation
        const lastIndex = typeof telegramConfig.last_loop_index === 'number' ? telegramConfig.last_loop_index : -1;
        const nextIndex = (lastIndex + 1) % products.length;
        const product = products[nextIndex];

        // 4. Resolve Product Category Name from product_categories
        let categoryName = '';
        if (product.category_id) {
            const { data: cat } = await supabaseAdmin
                .from('product_categories')
                .select('name')
                .eq('id', product.category_id)
                .maybeSingle();
            categoryName = cat?.name || '';
        }

        // 5. Target Channel Selection
        // Find channels specifically mapped to this product's category
        let targetChannels = channels.filter(c =>
            c.category_ids && c.category_ids.includes(product.category_id)
        );

        // Fallback: If no channel is specifically mapped to this category, send to the first channel
        if (targetChannels.length === 0) {
            targetChannels = [channels[0]];
        }

        const baseUrl = (settings?.website || 'https://maheshiesacademy.edustacks.co.in').replace(/\/$/, '');
        const productUrl = `${baseUrl}/products/${product.slug || product.id}`;

        // 6. Build High-Converting Message Caption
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

        const results = [];

        // 7. Dispatch to Target Channel(s)
        for (const ch of targetChannels) {
            const cleanChatId = ch.chat_id.trim().startsWith('@') || ch.chat_id.trim().startsWith('-100')
                ? ch.chat_id.trim()
                : `@${ch.chat_id.trim()}`;

            const channelHashtags = ch.default_hashtags || '#MIAcademy';
            const finalCaption = `${parts.join('\n')}\n\n${channelHashtags}`;

            const inlineKeyboard = {
                inline_keyboard: [
                    [{ text: '🚀 View & Enrol', url: productUrl }]
                ]
            };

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
                results.push({
                    channel_name: ch.name,
                    chat_id: cleanChatId,
                    success: !!resJson.ok,
                    error: resJson.ok ? null : resJson.description
                });
            } catch (err) {
                results.push({
                    channel_name: ch.name,
                    chat_id: cleanChatId,
                    success: false,
                    error: err.message
                });
            }
        }

        // 8. Update Loop State & History in Database
        const historyEntry = {
            id: Date.now(),
            product_id: product.id,
            product_title: product.title,
            sent_at: new Date().toISOString(),
            is_automated_cron: true,
            targets: results
        };

        const existingHistory = telegramConfig.history || [];
        const updatedTelegramConfig = {
            ...telegramConfig,
            last_loop_index: nextIndex,
            last_loop_product_id: product.id,
            last_loop_product_title: product.title,
            last_loop_sent_at: new Date().toISOString(),
            history: [historyEntry, ...existingHistory].slice(0, 50)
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
            message: `Automated broadcast sent: [${nextIndex + 1}/${products.length}] ${product.title}`,
            product: {
                id: product.id,
                title: product.title,
                index: nextIndex,
                total: products.length
            },
            channels: results
        });
    } catch (err) {
        console.error('[Telegram Cron] Error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
