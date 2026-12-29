import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isAgentEnabled, logAgentRun } from '@/lib/server/agentTelemetry';

export const maxDuration = 30;

const SITE_HOST = 'maheshiesacademy.edustacks.co.in';
const SITE_URL = `https://${SITE_HOST}`;
const INDEXNOW_KEY = process.env.INDEXNOW_KEY || 'maheshies-indexnow-2026';

/**
 * Search IndexNow & Sitemap Pinger Agent
 * GET /api/cron/indexnow
 * Submits recently published posts & active store products to IndexNow (Bing/Yandex/Search engines).
 */
export async function GET(req) {
    const start = Date.now();
    try {
        const cronSecret = req.headers.get('x-cron-secret');
        const expectedSecret = process.env.CRON_SECRET;
        if (expectedSecret && cronSecret !== expectedSecret) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        if (!(await isAgentEnabled('seo-indexnow-pinger'))) {
            return NextResponse.json({ success: true, skipped: true, reason: 'Agent is paused' });
        }

        const sinceIso = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();

        const [{ data: recentPosts }, { data: recentProducts }] = await Promise.all([
            supabaseAdmin
                .from('posts')
                .select('id, slug')
                .eq('status', 'published')
                .eq('access_control', 'Public')
                .eq('is_deleted', false)
                .gte('created_at', sinceIso)
                .order('id', { ascending: false })
                .limit(25),
            supabaseAdmin
                .from('products')
                .select('id, slug')
                .eq('is_active', true)
                .gte('updated_at', sinceIso)
                .order('id', { ascending: false })
                .limit(25),
        ]);

        const urlList = [
            `${SITE_URL}/`,
            `${SITE_URL}/posts`,
            `${SITE_URL}/store`,
            `${SITE_URL}/questions-bank`,
            ...(recentPosts || []).map(p => `${SITE_URL}/posts/${p.slug || p.id}`),
            ...(recentProducts || []).map(p => `${SITE_URL}/store/product/${p.id}`),
        ];

        const uniqueUrls = Array.from(new Set(urlList));

        const indexNowRes = await fetch('https://api.indexnow.org/indexnow', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: JSON.stringify({
                host: SITE_HOST,
                key: INDEXNOW_KEY,
                keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`,
                urlList: uniqueUrls,
            }),
        });

        await logAgentRun({
            agentId: 'seo-indexnow-pinger',
            status: indexNowRes.ok || indexNowRes.status === 202 ? 'ok' : 'error',
            provider: 'internal',
            model: 'indexnow',
            latencyMs: Date.now() - start,
            errorMessage: indexNowRes.ok || indexNowRes.status === 202 ? '' : `IndexNow HTTP ${indexNowRes.status}`,
            meta: {
                submittedUrls: uniqueUrls.length,
                httpStatus: indexNowRes.status,
            },
        });

        return NextResponse.json({
            success: indexNowRes.ok || indexNowRes.status === 202,
            submittedUrls: uniqueUrls.length,
            httpStatus: indexNowRes.status,
        });
    } catch (err) {
        await logAgentRun({
            agentId: 'seo-indexnow-pinger',
            status: 'error',
            provider: 'internal',
            model: 'indexnow',
            latencyMs: Date.now() - start,
            errorMessage: err?.message || 'IndexNow ping failed',
        });
        return NextResponse.json({ success: false, error: err?.message || 'IndexNow ping failed' }, { status: 500 });
    }
}
