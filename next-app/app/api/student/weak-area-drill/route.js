import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isAgentEnabled, logAgentRun } from '@/lib/server/agentTelemetry';

export const maxDuration = 30;

/**
 * Auto Weak-Area Practice Builder
 * POST /api/student/weak-area-drill
 * Body: { attemptId?, memberId?, subjectId? }
 */
export async function POST(req) {
    const start = Date.now();
    try {
        if (!(await isAgentEnabled('weak-area-practice-builder'))) {
            return NextResponse.json({ success: false, error: 'Weak-area drill builder is currently paused' }, { status: 503 });
        }

        const body = await req.json();
        let targetSubjectId = body?.subjectId ? Number(body.subjectId) : null;
        let weakUnitLabel = '';

        if (!targetSubjectId && body?.attemptId) {
            const { data: attempt } = await supabaseAdmin
                .from('exam_attempts')
                .select('id, ai_analysis')
                .eq('id', Number(body.attemptId))
                .maybeSingle();

            const topicStats = attempt?.ai_analysis?.topicStats;
            if (Array.isArray(topicStats) && topicStats.length > 0) {
                const weakest = [...topicStats].sort((a, b) => (a.accuracy ?? 100) - (b.accuracy ?? 100))[0];
                if (weakest?.subjectId) targetSubjectId = Number(weakest.subjectId);
                weakUnitLabel = weakest?.topic || weakest?.name || '';
            }
        }

        let qQuery = supabaseAdmin
            .from('questions')
            .select('id, question_text, explanation, subject_id')
            .order('percentage_correct', { ascending: true, nullsFirst: false })
            .limit(10);

        if (targetSubjectId) {
            qQuery = qQuery.eq('subject_id', targetSubjectId);
        }

        const { data: questions, error } = await qQuery;
        if (error) throw new Error(error.message);

        await logAgentRun({
            agentId: 'weak-area-practice-builder',
            status: 'ok',
            provider: 'internal',
            model: 'weak-area-drill',
            latencyMs: Date.now() - start,
            meta: { subjectId: targetSubjectId, weakUnitLabel, questionCount: questions?.length || 0 },
        });

        return NextResponse.json({
            success: true,
            weakUnit: weakUnitLabel || 'Targeted Practice',
            subjectId: targetSubjectId,
            questions: questions || [],
        });
    } catch (err) {
        await logAgentRun({
            agentId: 'weak-area-practice-builder',
            status: 'error',
            provider: 'internal',
            model: 'weak-area-drill',
            latencyMs: Date.now() - start,
            errorMessage: err?.message || 'Weak-area drill builder failed',
        });
        return NextResponse.json({ success: false, error: err?.message || 'Weak-area drill builder failed' }, { status: 500 });
    }
}
