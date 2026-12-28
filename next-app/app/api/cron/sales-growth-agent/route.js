import { NextResponse } from 'next/server';
import { runDailySalesGrowthAgent } from '@/lib/salesGrowthAgent';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function handle(req) {
    try {
        const { searchParams } = new URL(req.url);
        const cronSecret = req.headers.get('x-cron-secret') || searchParams.get('secret') || req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
        if (process.env.CRON_SECRET && cronSecret !== process.env.CRON_SECRET) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const dryRun = searchParams.get('dryRun') === 'true';
        const force = searchParams.get('force') === 'true';
        const result = await runDailySalesGrowthAgent({ dryRun, force });
        return NextResponse.json(result);
    } catch (err) {
        console.error('[Cron Sales Growth Agent] Error:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

export async function GET(req) { return handle(req); }
export async function POST(req) { return handle(req); }
