import { NextResponse } from 'next/server';
import { notifyAdminAiIssue } from '@/lib/server/aiAdminAlert';

export async function POST(request) {
    try {
        const body = await request.json().catch(() => ({}));
        const failures = Array.isArray(body?.failures) ? body.failures : [];
        if (failures.length === 0) {
            return NextResponse.json({ ok: true, sent: false });
        }

        const res = await notifyAdminAiIssue({
            source: body?.source || 'Mobile Ask AI (Client Fallback)',
            failures,
            fallbackUsed: body?.fallbackUsed || null,
            allFailed: Boolean(body?.allFailed),
            studentLabel: body?.studentLabel || '',
            questionSnippet: body?.questionSnippet || '',
            instituteId: body?.instituteId || 10,
        });

        return NextResponse.json({ ok: true, ...res });
    } catch (err) {
        return NextResponse.json({ ok: false, error: err?.message }, { status: 500 });
    }
}
