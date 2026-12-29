import { NextResponse } from 'next/server';
import { runPortalWatcher } from '@/lib/server/portalWatcher';

export const maxDuration = 30;

export async function GET(req) {
    const cronSecret = req.headers.get('x-cron-secret');
    const expectedSecret = process.env.CRON_SECRET;
    if (expectedSecret && cronSecret !== expectedSecret) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const result = await runPortalWatcher({
        agentId: 'portal-watcher-upsc-ese',
        label: 'UPSC ESE & GATE Portal Watcher',
        sources: [
            { name: 'GATE 2027 (IITM)', url: 'https://gate2027.iitm.ac.in/notifications.html' },
            { name: 'GATE 2027 Home', url: 'https://gate2027.iitm.ac.in/' },
            { name: 'UPSC Whats New', url: 'https://upsc.gov.in/' },
        ],
        keywordRegex: /gate|ese|engineering|admit|exam|schedule|scrutiny|rejected|result|notification|vacancy|revised/i,
    });

    return NextResponse.json(result, { status: result.success ? 200 : 500 });
}
