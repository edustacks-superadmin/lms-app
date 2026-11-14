import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/server/auth';
import {
    auditENotesGaps,
    enrichSingleTopic,
    linkQuestionBankPyqs,
    structureAndEnrichENotes,
} from '@/lib/server/eNotesAiService';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function POST(request) {
    try {
        const { isAuthenticated, isAdmin, member } = await getAuthenticatedUser();
        if (!isAuthenticated || !isAdmin) {
            return NextResponse.json(
                { success: false, error: 'Forbidden: Admin access required' },
                { status: isAuthenticated ? 403 : 401 }
            );
        }

        const body = await request.json();
        const {
            action = 'structure_unit',
            rawContent = '',
            inputFormat = 'auto',
            existingHeadings = [],
            topic = null,
            subAction = 'polish_and_takeaways',
            title = 'eNotes Module',
            examStandard = 'TNPSC / State PSC Competitive Exam',
            syllabusText = '',
            provider = 'nvidia',
            formatMode = 'enotes',
        } = body || {};

        if (action === 'structure_unit') {
            const result = await structureAndEnrichENotes({
                rawContent,
                inputFormat,
                existingHeadings,
                title,
                examStandard,
                syllabusText,
                provider,
                formatMode,
            });
            return NextResponse.json({ success: true, ...result });
        }

        if (action === 'enrich_topic') {
            const result = await enrichSingleTopic({
                topic,
                title,
                examStandard,
                subAction,
                provider,
                formatMode,
            });
                provider,
            });
            return NextResponse.json({ success: true, ...result });
        }

        if (action === 'link_pyqs') {
            const result = await linkQuestionBankPyqs({
                headings: existingHeadings,
                title,
                instituteId: member?.institute_id ? Number(member.institute_id) : 10,
                provider,
            });
            return NextResponse.json({ success: true, ...result });
        }

        if (action === 'audit_gaps') {
            const result = await auditENotesGaps({
                headings: existingHeadings,
                title,
                examStandard,
                syllabusText,
                provider,
            });
            return NextResponse.json({ success: true, ...result });
        }

        return NextResponse.json(
            { success: false, error: `Unknown action: ${action}` },
            { status: 400 }
        );
    } catch (err) {
        console.error('[POST /api/admin/enotes/ai-agent] Error:', err);
        return NextResponse.json(
            { success: false, error: err.message || 'AI Authoring Agent failed.' },
            { status: 500 }
        );
    }
}
