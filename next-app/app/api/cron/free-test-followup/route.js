import { NextResponse } from 'next/server';
import { runFreeTestFollowup } from '@/lib/freeTestFollowup';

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
        const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '12', 10), 1), 25);

        const result = await runFreeTestFollowup({ dryRun, force, limit });
        return NextResponse.json(result);
    } catch (err) {
        console.error('[Cron Free Test Followup] Error:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

export async function GET(req) { return handle(req); }
export async function POST(req) { return handle(req); }
