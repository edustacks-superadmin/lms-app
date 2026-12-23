import { NextResponse } from 'next/server';
import { runTnpscMonitor } from '@/lib/tnpsc/monitor';

export const maxDuration = 60;

/**
 * Cron endpoint to monitor @TNPSC_Office, group multi-part posts,
 * generate a branded 16:9 thumbnail, and send an approval card to Admin Telegram.
 *
 * Called by cron-job.org every 10–15 minutes:
 * GET /api/cron/tnpsc-monitor
 */
export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const cronSecret = req.headers.get('x-cron-secret') || searchParams.get('secret');
        const expectedSecret = process.env.CRON_SECRET;

        if (expectedSecret && cronSecret !== expectedSecret) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const force = searchParams.get('force') === '1';
        const result = await runTnpscMonitor({ force });
        return NextResponse.json(result);
    } catch (err) {
        console.error('[TNPSC Monitor Cron Error]:', err);
        return NextResponse.json(
            { success: false, error: err.message || 'Internal Server Error' },
            { status: 500 }
        );
    }
}
