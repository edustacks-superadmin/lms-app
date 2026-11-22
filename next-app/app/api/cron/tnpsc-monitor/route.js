import { NextResponse } from 'next/server';
import * as cheerio from 'cheerio';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const INSTITUTE_ID = 10;
const TNPSC_PAGE_URL = 'https://tnpsc.gov.in/English/question_paper_withoutkey.html';
const TELEGRAM_PUBLIC_CHANNEL = '@thapovaninstitute';

// Target Subjects Configuration (Strictly matched by Subject Code)
const TARGET_SUBJECTS = {
    '443': {
        code: '443',
        title: 'Civil Engineering (Code: 443)',
        folderId: 3902,
        folderName: 'JDO CE 2026 PYQs',
        folderUrl: 'https://maheshiesacademy.edustacks.co.in/questions/folders/3902',
        parentSubjectId: 670
    },
    '508': {
        code: '508',
        title: 'Town and Country Planning (Code: 508)',
        folderId: 3904,
        folderName: 'Town and Country Planning (Code-508) 2026 PYQs',
        folderUrl: 'https://maheshiesacademy.edustacks.co.in/questions/folders/3904',
        parentSubjectId: 704
    },
    '388': {
        code: '388',
        title: 'Draughtsman (Code: 388)',
        folderId: 3903,
        folderName: 'Draughtsman (Code-388) 2026 PYQs',
        folderUrl: 'https://maheshiesacademy.edustacks.co.in/questions/folders/3903',
        parentSubjectId: 634
    }
};

/**
 * Strict Subject Code Extractor
 * Extracts the explicit numeric subject code from link text or URL filename.
 * Examples handled:
 * - "CIVIL ENGINEERING AND ARCHITECTURE (Sub.Code:509)" -> "509"
 * - "SURVEYOR AND DRAUGHTSMAN (Sub.Code:490)" -> "490"
 * - "Trade Engineering Drawing and DraughtsmanSub.Code:551)" -> "551"
 * - "443-Civil Engineering 06_2026.pdf" -> "443"
 */
function extractSubjectCode(text = '', href = '') {
    // 1. Check for explicit "Sub.Code: XYZ", "Code: XYZ", or "Sub.Code XYZ"
    const textMatch = text.match(/(?:sub\.?\s*code\s*[:\-]?\s*|code\s*[:\-]?\s*)(\d+)/i);
    if (textMatch && textMatch[1]) {
        return textMatch[1].trim();
    }

    // 2. Check for filename starting with code (e.g. "/443-", "/508-", "/388-")
    const hrefMatch = href.match(/(?:^|\/|\b)(\d{3})(?:-|\s|_)/);
    if (hrefMatch && hrefMatch[1]) {
        return hrefMatch[1].trim();
    }

    return null;
}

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

        // 2. Scan for our target subjects (443, 508, 388) with STRICT code matching
        const newlyDiscovered = [];

        $('tr').each((_, tr) => {
            const trText = $(tr).text();
            if (trText.includes('06/2026') || trText.includes('Combined Technical Services')) {
                $(tr).find('a').each((_, a) => {
                    const linkText = $(a).text().trim();
                    const href = $(a).attr('href') || '';
                    const fullUrl = href.startsWith('http') ? href : href.replace('../', 'https://tnpsc.gov.in/');

                    const detectedCode = extractSubjectCode(linkText, href);

                    // STRICT MATCH: Only trigger if the detected code is in our TARGET_SUBJECTS list!
                    if (detectedCode && TARGET_SUBJECTS[detectedCode]) {
                        const config = TARGET_SUBJECTS[detectedCode];
                        newlyDiscovered.push({
                            code: detectedCode,
                            config,
                            title: linkText || config.title,
                            url: fullUrl,
                            detected_at: new Date().toISOString()
                        });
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
        const monitorConfig = currentConfig.tnpsc_monitor || { known_links: [] };
        const knownLinks = monitorConfig.known_links || [];
        const activeBotToken = currentConfig.telegram_config?.bot_token || process.env.TELEGRAM_BOT_TOKEN;

        const results = [];

        // 4. Process each detected link
        for (const item of newlyDiscovered) {
            if (!knownLinks.includes(item.url)) {
                console.log(`[TNPSC Monitor] NEW Code ${item.code} verified and detected:`, item.title);

                const alertMessage = 
                    `🚨 <b>TNPSC Notification Alert: Code ${item.code} Released!</b>\n\n` +
                    `📋 <b>Subject:</b> ${item.title}\n` +
                    `📥 <a href="${item.url}"><b>Click Here to Download Official PDF</b></a>\n\n` +
                    `🎯 <b>Target Folder:</b> <a href="${item.config.folderUrl}">${item.config.folderName} (ID: ${item.config.folderId})</a>\n\n` +
                    `⚙️ <i>Automatic Question Ingestion into App has been triggered with AI Verified Solutions & Unit Mapping.</i>`;

                // Helper to send telegram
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
                        console.error(`[TNPSC Monitor] Failed to alert chat ${targetChatId}:`, e.message);
                    }
                };

                // A. Send to Admin Telegram Chats (928848583 / @thapovaninstitute)
                const adminChatIds = await getAdminNotificationChatIds(INSTITUTE_ID);
                for (const chatId of adminChatIds) {
                    await dispatchTg(chatId);
                }

                // B. Broadcast to public channel @thapovaninstitute
                await dispatchTg(TELEGRAM_PUBLIC_CHANNEL);

                knownLinks.push(item.url);
                results.push({ code: item.code, title: item.title, url: item.url, alerted: true });
            }
        }

        // 5. Update state in DB
        await supabaseAdmin
            .from('institute_settings')
            .update({
                admin_dashboard_config: {
                    ...currentConfig,
                    tnpsc_monitor: {
                        ...monitorConfig,
                        known_links: knownLinks,
                        last_checked_at: new Date().toISOString()
                    }
                }
            })
            .eq('institute_id', INSTITUTE_ID);

        return NextResponse.json({
            success: true,
            checked_targets: Object.keys(TARGET_SUBJECTS),
            new_releases_found: results.length,
            results,
            checked_at: new Date().toISOString()
        });

    } catch (error) {
        console.error('[TNPSC Monitor Cron Error]:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
