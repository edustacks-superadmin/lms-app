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
        agentId: 'portal-watcher-state-psc',
        label: 'State PSC AE/JE Watcher',
        sources: [
            { name: 'TNPSC', url: 'https://www.tnpsc.gov.in/' },
            { name: 'APPSC', url: 'https://psc.ap.gov.in/' },
            { name: 'TSPSC', url: 'https://www.tspsc.gov.in/' },
            { name: 'MPSC', url: 'https://mpsc.gov.in/' },
            { name: 'UPPSC', url: 'https://uppsc.up.nic.in/' },
        ],
        keywordRegex: /assistant\s*engineer|junior\s*engineer|\bae\b|\bje\b|\baee\b|cts|technical|civil|mechanical|electrical|engineering|polytechnic|lecturer|recruitment|notification|hall\s*ticket|result/i,
    });

    return NextResponse.json(result, { status: result.success ? 200 : 500 });
}
