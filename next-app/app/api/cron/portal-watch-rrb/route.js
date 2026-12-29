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
        agentId: 'portal-watcher-ssc-rrb',
        label: 'SSC JE & RRB Recruitment Watcher',
        sources: [
            { name: 'RRB Chandigarh', url: 'https://www.rrbcdg.gov.in/' },
            { name: 'SSC Portal', url: 'https://ssc.gov.in/' },
        ],
        keywordRegex: /cen|je|alp|ntpc|group|technician|junior\s*engineer|admit|result|cbt|notice|corrigendum|recruitment/i,
    });

    return NextResponse.json(result, { status: result.success ? 200 : 500 });
}
