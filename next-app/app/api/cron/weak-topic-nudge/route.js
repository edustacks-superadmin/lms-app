import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { verifyCronSecret, isAgentEnabled, logAgentRun, MAX_WA_PER_RUN, WA_THROTTLE_MS, sleep } from '@/lib/server/cronAgentHelper';

export const dynamic = 'force-dynamic';

function normalizePhone(raw) {
    const d = String(raw || '').replace(/\D/g, '');
    return d.length === 10 ? `91${d}` : d;
}

async function runWeakTopicNudge(req) {
    const start = Date.now();
    const agentId = 'weak-topic-nudge';
    try {
        if (!verifyCronSecret(req)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (!(await isAgentEnabled(agentId))) {
            return NextResponse.json({ success: true, skipped: true, reason: 'Agent is paused' });
        }
        const { searchParams } = new URL(req.url);
        const instituteId = parseInt(searchParams.get('instituteId') || '10', 10);
        const dryRun = searchParams.get('dryRun') === 'true';

        const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

        const [attRes, setRes] = await Promise.all([
            supabaseAdmin
                .from('exam_attempts')
                .select('id, member_id, score, total_marks, exams(title), members(display_name, first_name, phone_number)')
                .eq('institute_id', instituteId)
                .eq('status', 'completed')
                .gte('submitted_at', sinceIso)
                .limit(200),
            supabaseAdmin
                .from('institute_settings')
                .select('admin_dashboard_config')
                .eq('institute_id', instituteId)
                .maybeSingle(),
        ]);

        if (attRes.error) throw attRes.error;

        const dash = setRes.data?.admin_dashboard_config || {};
        const sentSet = new Set(Array.isArray(dash.weak_topic_nudges) ? dash.weak_topic_nudges : []);
        let sentCount = 0;

        for (const a of attRes.data || []) {
            if (sentCount >= MAX_WA_PER_RUN) break;
            const total = Number(a.total_marks || 0);
            const score = Number(a.score || 0);
            if (total <= 0 || score / total >= 0.5) continue;

            const key = String(a.id);
            if (sentSet.has(key)) continue;

            const digits = normalizePhone(a.members?.phone_number);
            if (digits.length < 10 || digits.length > 15) continue;

            const name = a.members?.display_name?.trim() || a.members?.first_name?.trim() || 'Aspirant';
            const examTitle = a.exams?.title || 'your recent mock test';
            const pct = Math.round((score / total) * 100);

            const msg =
                `Hi ${name}! 💪\n\n` +
                `You scored *${pct}%* in *${examTitle}* — don't worry, every topper improves by fixing weak areas!\n\n` +
                `📄 Grab our Free Formula Sheets & Revision Notes:\n👉 https://maheshiesacademy.edustacks.co.in/free-study-material\n` +
                `📚 Practice Topic-wise Solved PYQs:\n👉 https://maheshiesacademy.edustacks.co.in/store`;

            if (!dryRun) {
                if (sentCount > 0) await sleep(WA_THROTTLE_MS);
                const res = await sendWhatsAppMessage({ to: `${digits}@c.us`, message: msg }).catch(() => null);
                if (res?.success) {
                    sentSet.add(key);
                    sentCount++;
                }
            } else {
                sentCount++;
            }
        }

        if (!dryRun && sentCount > 0) {
            dash.weak_topic_nudges = Array.from(sentSet).slice(-3000);
            await supabaseAdmin
                .from('institute_settings')
                .update({ admin_dashboard_config: dash })
                .eq('institute_id', instituteId);
        }

        await logAgentRun({ agentId, status: 'ok', provider: 'openwa', latencyMs: Date.now() - start, meta: { sentCount } });
        return NextResponse.json({ success: true, dryRun, sentCount });
    } catch (err) {
        console.error('[Weak Topic Nudge] Error:', err);
        await logAgentRun({ agentId, status: 'error', provider: 'openwa', latencyMs: Date.now() - start, errorMessage: err.message });
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function GET(req) { return runWeakTopicNudge(req); }
export async function POST(req) { return runWeakTopicNudge(req); }
