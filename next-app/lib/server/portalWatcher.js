import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isAgentEnabled, logAgentRun } from '@/lib/server/agentTelemetry';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';

function stripHtmlTags(text = '') {
    return String(text)
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function extractHeadlinesFromHtml(html, baseUrl, keywordRegex) {
    const matches = [];
    const seen = new Set();
    const rx = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = rx.exec(html)) !== null) {
        const rawHref = m[1].trim();
        const title = stripHtmlTags(m[2]);
        if (!title || title.length < 15 || title.length > 220) continue;
        if (keywordRegex && !keywordRegex.test(title)) continue;

        let fullUrl = rawHref;
        try {
            fullUrl = new URL(rawHref, baseUrl).toString();
        } catch {
            continue;
        }
        const key = `${title.toLowerCase()}|${fullUrl}`;
        if (seen.has(key)) continue;
        seen.add(key);
        matches.push({ title, url: fullUrl });
        if (matches.length >= 15) break;
    }
    return matches;
}

export async function runPortalWatcher({ agentId, label, sources, keywordRegex }) {
    const start = Date.now();

    if (!(await isAgentEnabled(agentId))) {
        return { success: true, skipped: true, reason: 'Agent is paused' };
    }

    try {
        const foundItems = [];
        const fetchErrors = [];

        for (const src of sources) {
            try {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), 8000);
                const res = await fetch(src.url, {
                    signal: controller.signal,
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (compatible; MaheshIESAcademyBot/1.0)',
                        Accept: 'text/html,application/xhtml+xml',
                    },
                });
                clearTimeout(timer);

                if (!res.ok) {
                    fetchErrors.push(`${src.name}: HTTP ${res.status}`);
                    continue;
                }
                const html = await res.text();
                const items = extractHeadlinesFromHtml(html, src.url, keywordRegex);
                for (const item of items) {
                    foundItems.push({ ...item, source: src.name });
                }
            } catch (err) {
                fetchErrors.push(`${src.name}: ${err?.name === 'AbortError' ? 'Timeout' : (err?.message || 'Fetch error')}`);
            }
        }

        // Load previously seen headlines from recent runs of this agent
        const { data: prevRuns } = await supabaseAdmin
            .from('ai_agent_runs')
            .select('meta')
            .eq('agent_id', agentId)
            .eq('status', 'ok')
            .order('created_at', { ascending: false })
            .limit(10);

        const seenTitles = new Set();
        for (const r of prevRuns || []) {
            const list = r?.meta?.seenTitles;
            if (Array.isArray(list)) {
                list.forEach(t => seenTitles.add(String(t).toLowerCase()));
            }
        }

        const newItems = foundItems.filter(it => !seenTitles.has(it.title.toLowerCase()));
        const isBaseline = seenTitles.size === 0;

        if (!isBaseline && newItems.length > 0) {
            const lines = newItems.slice(0, 6).map(
                it => `• <b>[${it.source}]</b> <a href="${it.url}">${it.title}</a>`
            );
            const msg = `📢 <b>${label} — ${newItems.length} New Update(s)</b>\n\n${lines.join('\n')}`;
            const chatIds = await getAdminNotificationChatIds();
            for (const chatId of chatIds) {
                await sendMessage(chatId, msg, { parse_mode: 'HTML', disable_web_page_preview: true });
            }
        }

        const mergedSeen = Array.from(new Set([
            ...Array.from(seenTitles),
            ...foundItems.map(i => i.title.toLowerCase()),
        ])).slice(-60);

        await logAgentRun({
            agentId,
            status: 'ok',
            provider: 'internal',
            model: 'portal-watcher',
            latencyMs: Date.now() - start,
            meta: {
                scannedSources: sources.length,
                matchedCount: foundItems.length,
                newCount: isBaseline ? 0 : newItems.length,
                baselineInitialized: isBaseline,
                fetchErrors,
                seenTitles: mergedSeen,
            },
        });

        return {
            success: true,
            scannedSources: sources.length,
            matchedCount: foundItems.length,
            newCount: isBaseline ? 0 : newItems.length,
            baselineInitialized: isBaseline,
            fetchErrors,
        };
    } catch (err) {
        await logAgentRun({
            agentId,
            status: 'error',
            provider: 'internal',
            model: 'portal-watcher',
            latencyMs: Date.now() - start,
            errorMessage: err?.message || 'Portal watcher failed',
        });
        return { success: false, error: err?.message || 'Portal watcher failed' };
    }
}
