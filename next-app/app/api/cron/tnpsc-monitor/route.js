import { NextResponse } from 'next/server';
import * as cheerio from 'cheerio';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const INSTITUTE_ID = 10;
const TNPSC_PAGE_URL = 'https://tnpsc.gov.in/English/question_paper_withoutkey.html';
const TELEGRAM_PUBLIC_CHANNEL = '@thapovaninstitute';

export async function GET(req) {
    try {
        // Optional secret verification
        const cronSecret = req.headers.get('x-cron-secret') || req.nextUrl?.searchParams?.get('secret');
        const expectedSecret = process.env.CRON_SECRET;
        if (expectedSecret && cronSecret !== expectedSecret) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        // 1. Fetch current TNPSC page
        const response = await fetch(TNPSC_PAGE_URL, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
            cache: 'no-store'
        });

        if (!response.ok) {
            throw new Error(`Failed to fetch TNPSC page, status: ${response.status}`);
        }

        const html = await response.text();
        const $ = cheerio.load(html);

        // 2. Scan for Code 443 (Civil Engineering)
        let foundCode443 = null;

        $('tr').each((_, tr) => {
            const trText = $(tr).text();
            // Look for 06/2026 or 2026 combined technical services
            if (trText.includes('06/2026') || trText.includes('Combined Technical Services')) {
                $(tr).find('a').each((_, a) => {
                    const title = $(a).text().trim();
                    const href = $(a).attr('href') || '';
                    if (title.includes('443') || href.includes('443')) {
                        foundCode443 = {
                            title,
                            url: href.startsWith('http') ? href : href.replace('../', 'https://tnpsc.gov.in/'),
                            detected_at: new Date().toISOString()
                        };
                    }
                });
            }
        });

        // 3. Load known state from institute_settings
        const { data: settingsData } = await supabaseAdmin
            .from('institute_settings')
            .select('admin_dashboard_config')
            .eq('institute_id', INSTITUTE_ID)
            .single();

        const currentConfig = settingsData?.admin_dashboard_config || {};
        const monitorConfig = currentConfig.tnpsc_monitor || { known_443_links: [] };
        const knownLinks = monitorConfig.known_443_links || [];

        // 4. If a new Code 443 link is discovered that hasn't been alerted yet
        if (foundCode443 && !knownLinks.includes(foundCode443.url)) {
            console.log('[TNPSC Monitor] NEW Code 443 detected:', foundCode443);

            const activeBotToken = currentConfig.telegram_config?.bot_token || process.env.TELEGRAM_BOT_TOKEN;

            const alertMessage = 
                `🚨 <b>TNPSC Notification Alert: Code 443 Released!</b>\n\n` +
                `📋 <b>Subject:</b> ${foundCode443.title}\n` +
                `📥 <a href="${foundCode443.url}"><b>Click Here to Download Official PDF</b></a>\n\n` +
                `🎯 <b>Target Folder:</b> <a href="https://maheshiesacademy.edustacks.co.in/questions/folders/3902">Folder 3902 (JDO CE 2026 PYQs)</a>\n\n` +
                `⚙️ <i>Automatic processing for your app question bank has been triggered.</i>`;

            // Helper to dispatch Telegram message using active token
            const dispatchTg = async (targetChatId) => {
                if (!activeBotToken) return;
                try {
                    await fetch(`https://api.telegram.org/bot${activeBotToken}/sendMessage`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            chat_id: targetChatId,
                            text: alertMessage,
                            parse_mode: 'HTML',
                            disable_web_page_preview: false
                        })
                    });
                } catch (e) {
                    console.error('[TNPSC Monitor] Failed to send Telegram message:', e.message);
                }
            };

            // A. Send to Admin Telegram Chat
            const adminChatIds = await getAdminNotificationChatIds(INSTITUTE_ID);
            for (const chatId of adminChatIds) {
                await dispatchTg(chatId);
            }

            // B. Also send to @thapovaninstitute
            await dispatchTg(TELEGRAM_PUBLIC_CHANNEL);

            // C. Update known links in DB
            const updatedKnown = [...knownLinks, foundCode443.url];
            await supabaseAdmin
                .from('institute_settings')
                .update({
                    admin_dashboard_config: {
                        ...currentConfig,
                        tnpsc_monitor: {
                            ...monitorConfig,
                            known_443_links: updatedKnown,
                            last_detected: foundCode443,
                            last_checked_at: new Date().toISOString()
                        }
                    }
                })
                .eq('institute_id', INSTITUTE_ID);

            return NextResponse.json({
                success: true,
                new_release: true,
                subject: foundCode443
            });
        }

        // If not found yet, simply update last_checked_at
        return NextResponse.json({
            success: true,
            new_release: false,
            message: 'Code 443 not released yet on TNPSC portal.',
            checked_at: new Date().toISOString()
        });

    } catch (error) {
        console.error('[TNPSC Monitor Cron Error]:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
