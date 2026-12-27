import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Helper: Escape HTML characters for Telegram HTML parse mode
function escapeHtml(text = '') {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

// GET: Fetch config, channels, categories, and products
export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const instituteId = parseInt(searchParams.get('instituteId') || '10', 10);

        // 1. Fetch institute settings
        const { data: settings, error: sErr } = await supabaseAdmin
            .from('institute_settings')
            .select('admin_dashboard_config, website')
            .eq('institute_id', instituteId)
            .maybeSingle();

        if (sErr) throw sErr;

        const telegramConfig = settings?.admin_dashboard_config?.telegram_config || {
            bot_token: '',
            channels: [],
            auto_schedule: { enabled: false, frequency: 'weekly', time: '10:00' },
            history: []
        };

        // 2. Fetch product categories
        const { data: categories } = await supabaseAdmin
            .from('product_categories')
            .select('id, name')
            .eq('institute_id', instituteId)
            .order('name', { ascending: true });

        // 3. Fetch active products
        const { data: products } = await supabaseAdmin
            .from('products')
            .select('id, title, slug, price, strikethrough_price, image, category_id, is_active, short_description')
            .eq('institute_id', instituteId)
            .eq('is_active', true)
            .order('display_order', { ascending: true });

        return NextResponse.json({
            success: true,
            config: {
                has_bot_token: !!telegramConfig.bot_token,
                bot_token: telegramConfig.bot_token, // Provided so admin can edit if needed
                channels: telegramConfig.channels || [],
                auto_schedule: telegramConfig.auto_schedule || { enabled: true, frequency: '3x_daily' },
                last_loop_index: typeof telegramConfig.last_loop_index === 'number' ? telegramConfig.last_loop_index : -1,
                last_loop_product_title: telegramConfig.last_loop_product_title || null,
                last_loop_sent_at: telegramConfig.last_loop_sent_at || null,
                channel_loop_state: telegramConfig.channel_loop_state || {},
                history: (telegramConfig.history || []).slice(0, 30)
            },
            quiz_config: settings?.admin_dashboard_config?.telegram_quiz_config || {
                enabled: true,
                history: []
            },
            categories: categories || [],
            products: products || [],
            websiteUrl: settings?.website || 'https://maheshiesacademy.edustacks.co.in'
        });
    } catch (err) {
        console.error('[Telegram API] GET Error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

// POST: Save config, test connection, or broadcast
export async function POST(req) {
    try {
        const body = await req.json();
        const { action, instituteId = 10 } = body;

        // 1. Action: Test Bot Token (getMe)
        if (action === 'test_bot') {
            const { bot_token } = body;
            if (!bot_token) {
                return NextResponse.json({ success: false, error: 'Bot token is required' }, { status: 400 });
            }

            const res = await fetch(`https://api.telegram.org/bot${bot_token.trim()}/getMe`);
            const data = await res.json();

            if (!data.ok) {
                return NextResponse.json({
                    success: false,
                    error: `Telegram rejected token: ${data.description || 'Invalid token'}`
                }, { status: 400 });
            }

            return NextResponse.json({
                success: true,
                bot: {
                    id: data.result.id,
                    first_name: data.result.first_name,
                    username: data.result.username
                }
            });
        }

        // 2. Action: Save Configuration
        if (action === 'save_config') {
            const { bot_token, channels, auto_schedule } = body;

            const { data: currentSettings } = await supabaseAdmin
                .from('institute_settings')
                .select('admin_dashboard_config')
                .eq('institute_id', instituteId)
                .maybeSingle();

            const currentDashboardConfig = currentSettings?.admin_dashboard_config || {};
            const existingTelegram = currentDashboardConfig.telegram_config || {};

            const updatedTelegramConfig = {
                ...existingTelegram,
                bot_token: bot_token !== undefined ? bot_token.trim() : existingTelegram.bot_token,
                channels: channels || existingTelegram.channels || [],
                auto_schedule: auto_schedule || existingTelegram.auto_schedule || { enabled: false }
            };

            const { error: updateErr } = await supabaseAdmin
                .from('institute_settings')
                .update({
                    admin_dashboard_config: {
                        ...currentDashboardConfig,
                        telegram_config: updatedTelegramConfig
                    }
                })
                .eq('institute_id', instituteId);

            if (updateErr) throw updateErr;

            return NextResponse.json({ success: true, message: 'Configuration saved successfully' });
        }

        // 2b. Action: Save Quiz Configuration
        if (action === 'save_quiz_config') {
            const { quiz_config } = body;

            const { data: currentSettings } = await supabaseAdmin
                .from('institute_settings')
                .select('admin_dashboard_config')
                .eq('institute_id', instituteId)
                .maybeSingle();

            const currentDashboardConfig = currentSettings?.admin_dashboard_config || {};
            const existingQuizConfig = currentDashboardConfig.telegram_quiz_config || {};

            const updatedQuizConfig = {
                ...existingQuizConfig,
                ...quiz_config
            };

            const { error: updateErr } = await supabaseAdmin
                .from('institute_settings')
                .update({
                    admin_dashboard_config: {
                        ...currentDashboardConfig,
                        telegram_quiz_config: updatedQuizConfig
                    }
                })
                .eq('institute_id', instituteId);

            if (updateErr) throw updateErr;

            return NextResponse.json({ success: true, message: 'Quiz configuration saved successfully' });
        }

        // 3. Action: Send Test Message to a Channel
        if (action === 'test_channel') {
            const { bot_token, chat_id } = body;
            if (!bot_token || !chat_id) {
                return NextResponse.json({ success: false, error: 'Bot token and Chat ID are required' }, { status: 400 });
            }

            const cleanChatId = chat_id.trim().startsWith('@') || chat_id.trim().startsWith('-100')
                ? chat_id.trim()
                : `@${chat_id.trim()}`;

            const res = await fetch(`https://api.telegram.org/bot${bot_token.trim()}/sendMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: cleanChatId,
                    text: `✅ <b>Mahesh IES Academy Bot Connected!</b>\n\nThis channel is successfully configured for automated promotions.`,
                    parse_mode: 'HTML'
                })
            });

            const data = await res.json();
            if (!data.ok) {
                return NextResponse.json({
                    success: false,
                    error: `Telegram error: ${data.description || 'Could not send message. Please ensure the bot is added as an Administrator with "Post Messages" permission.'}`
                }, { status: 400 });
            }

            return NextResponse.json({ success: true, message: `Test message sent successfully to ${cleanChatId}` });
        }

        // 4. Action: Broadcast Product to Channel(s)
        if (action === 'broadcast_product') {
            const {
                productId,
                channelChatIds, // array of chat_ids e.g. ['@maheshiesacademy']
                customCaption,
                customButtonText,
                hashtags
            } = body;

            if (!productId || !channelChatIds || channelChatIds.length === 0) {
                return NextResponse.json({ success: false, error: 'Product and at least one channel are required' }, { status: 400 });
            }

            // Fetch stored bot token
            const { data: settings } = await supabaseAdmin
                .from('institute_settings')
                .select('admin_dashboard_config, website')
                .eq('institute_id', instituteId)
                .maybeSingle();

            const botToken = settings?.admin_dashboard_config?.telegram_config?.bot_token;
            if (!botToken) {
                return NextResponse.json({ success: false, error: 'Telegram Bot Token is not configured. Please save it first.' }, { status: 400 });
            }

            // Fetch product details
            const { data: product, error: pErr } = await supabaseAdmin
                .from('products')
                .select('*')
                .eq('id', productId)
                .single();

            if (pErr || !product) {
                console.error('[Telegram Broadcast] Product fetch error:', pErr);
                return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
            }

            let categoryName = '';
            if (product.category_id) {
                const { data: cat } = await supabaseAdmin
                    .from('product_categories')
                    .select('name')
                    .eq('id', product.category_id)
                    .maybeSingle();
                categoryName = cat?.name || '';
            }
            const baseUrl = (settings?.website || 'https://maheshiesacademy.edustacks.co.in').replace(/\/$/, '');
            const productUrl = `${baseUrl}/store/product/${product.id}`;
            const waPhone = (process.env.NEXT_PUBLIC_WHATSAPP_ENQUIRY_NUMBER || '917010056913').replace(/\D/g, '');
            const waText = `Hi, I would like to enquire about "${product.title}"${product.price != null ? ` (₹${product.price})` : ''}. Link: ${productUrl}`;
            const whatsappUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(waText)}`;
            const btnText = customButtonText || '🚀 View & Enrol';

            // Build Caption
            let caption = '';
            if (customCaption && customCaption.trim()) {
                caption = customCaption.trim();
            } else {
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

                const tagStr = hashtags ? hashtags.trim() : '#MIAcademy';
                if (tagStr) {
                    parts.push(`\n${tagStr}`);
                }

                caption = parts.join('\n');
            }

            const inlineKeyboard = {
                inline_keyboard: [
                    [
                        { text: btnText, url: productUrl },
                        { text: '💬 Enquire / Chat', url: whatsappUrl }
                    ]
                ]
            };

            const results = [];

            for (const rawChatId of channelChatIds) {
                const cleanChatId = rawChatId.trim().startsWith('@') || rawChatId.trim().startsWith('-100')
                    ? rawChatId.trim()
                    : `@${rawChatId.trim()}`;

                try {
                    let telegramRes;
                    if (product.image) {
                        // Send with Photo
                        telegramRes = await fetch(`https://api.telegram.org/bot${botToken.trim()}/sendPhoto`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                chat_id: cleanChatId,
                                photo: product.image,
                                caption: caption,
                                parse_mode: 'HTML',
                                reply_markup: inlineKeyboard
                            })
                        });
                    } else {
                        // Send text only if no photo
                        telegramRes = await fetch(`https://api.telegram.org/bot${botToken.trim()}/sendMessage`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                chat_id: cleanChatId,
                                text: caption,
                                parse_mode: 'HTML',
                                reply_markup: inlineKeyboard
                            })
                        });
                    }

                    const resJson = await telegramRes.json();
                    results.push({
                        chat_id: cleanChatId,
                        success: !!resJson.ok,
                        message_id: resJson.result?.message_id,
                        error: resJson.ok ? null : resJson.description
                    });
                } catch (sendErr) {
                    results.push({
                        chat_id: cleanChatId,
                        success: false,
                        error: sendErr.message
                    });
                }
            }

            // Append to history
            const historyEntry = {
                id: Date.now(),
                product_id: product.id,
                product_title: product.title,
                sent_at: new Date().toISOString(),
                targets: results
            };

            const currentDashboardConfig = settings?.admin_dashboard_config || {};
            const existingTelegram = currentDashboardConfig.telegram_config || {};
            const history = [historyEntry, ...(existingTelegram.history || [])].slice(0, 50);

            await supabaseAdmin
                .from('institute_settings')
                .update({
                    admin_dashboard_config: {
                        ...currentDashboardConfig,
                        telegram_config: {
                            ...existingTelegram,
                            history
                        }
                    }
                })
                .eq('institute_id', instituteId);

            const allSuccess = results.every(r => r.success);
            return NextResponse.json({
                success: allSuccess,
                results,
                message: allSuccess ? 'Broadcast sent successfully to all channels!' : 'Broadcast finished with some errors.'
            });
        }

        return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 });
    } catch (err) {
        console.error('[Telegram API] POST Error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
