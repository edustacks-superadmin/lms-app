import { NextResponse } from 'next/server';
import { runSeoGuideBuilder } from '@/lib/server/seoGuideBuilder';

export const maxDuration = 30;

const CIVIL_TOPICS = [
    { key: 'ssc-je-civil-syllabus-cutoff-pyq', title: 'SSC JE Civil Engineering: Syllabus Weightage, Previous Year Cutoffs & PYQ Strategy' },
    { key: 'rrb-je-civil-preparation-guide', title: 'RRB JE Civil Engineering: Complete CBT-1 & CBT-2 Syllabus, Cutoffs & Solved PYQs' },
    { key: 'gate-ce-high-weightage-units', title: 'GATE Civil Engineering (CE): High-Weightage Subjects, Marks Distribution & Revision Plan' },
    { key: 'tnpsc-ae-civil-code-398-guide', title: 'TNPSC AE / CTS Civil Engineering: Subject-Wise Weightage & Best PYQ Strategy' },
];

export async function GET(req) {
    const cronSecret = req.headers.get('x-cron-secret');
    const expectedSecret = process.env.CRON_SECRET;
    if (expectedSecret && cronSecret !== expectedSecret) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const result = await runSeoGuideBuilder({
        agentId: 'seo-page-builder-civil',
        branchLabel: 'Civil Engineering',
        topics: CIVIL_TOPICS,
        storeFilterUrl: '/store?search=Civil',
    });

    return NextResponse.json(result, { status: result.success ? 200 : 500 });
}
