import { NextResponse } from 'next/server';
import { runSeoGuideBuilder } from '@/lib/server/seoGuideBuilder';

export const maxDuration = 30;

const MECH_EE_TOPICS = [
    { key: 'ssc-je-mech-ee-syllabus-cutoff', title: 'SSC JE Mechanical & Electrical: Syllabus Weightage, Cutoff Trends & PYQ Guide' },
    { key: 'rrb-je-mech-ee-preparation', title: 'RRB JE Mechanical & Electrical: CBT-2 Technical Weightage & Best Revision Plan' },
    { key: 'gate-me-ee-high-yield-topics', title: 'GATE Mechanical (ME) & Electrical (EE): High-Yield Topics & PYQ Formula Strategy' },
    { key: 'tnpsc-cts-mech-eee-guide', title: 'TNPSC CTS Mechanical & Electrical: Exam Pattern, Cutoffs & Chapterwise PYQs' },
];

export async function GET(req) {
    const cronSecret = req.headers.get('x-cron-secret');
    const expectedSecret = process.env.CRON_SECRET;
    if (expectedSecret && cronSecret !== expectedSecret) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const result = await runSeoGuideBuilder({
        agentId: 'seo-page-builder-mech-ee',
        branchLabel: 'Mechanical & Electrical Engineering',
        topics: MECH_EE_TOPICS,
        storeFilterUrl: '/store?board=GATE',
    });

    return NextResponse.json(result, { status: result.success ? 200 : 500 });
}
