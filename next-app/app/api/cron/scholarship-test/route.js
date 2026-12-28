import { NextResponse } from 'next/server';
import { createWeekendGsScholarshipExam, dispatchScholarshipResults } from '@/lib/scholarshipTest';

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

        const action = searchParams.get('action') || 'dispatch';
        const dryRun = searchParams.get('dryRun') === 'true';
        const force = searchParams.get('force') === 'true';
        const sundayDate = searchParams.get('date') || null;

        if (action === 'create') {
            const res = await createWeekendGsScholarshipExam({ sundayDate, dryRun });
            return NextResponse.json(res);
        }

        const res = await dispatchScholarshipResults({ dryRun, force });
        return NextResponse.json(res);
    } catch (err) {
        console.error('[Cron Scholarship Test] Error:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

export async function GET(req) { return handle(req); }
export async function POST(req) { return handle(req); }
