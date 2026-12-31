import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

const SECRET =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXTAUTH_SECRET ||
    'edustacks-custom-test-secret';

const FREE_DAILY_LIMIT = 2;
const PAID_DAILY_LIMIT = 10;
const FREE_MAX_QS = 10;
const PAID_MAX_QS = 50;
const COOLDOWN_MS = 60 * 1000;

const lastGenMap = new Map();

function getTodayIST() {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());
}

function stripHtml(html = '') {
    return String(html || '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/p>/gi, '\n')
        .replace(/<[^>]*>?/gm, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .trim();
}

function signSession(payload) {
    const raw = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', SECRET).update(raw).digest('hex');
    return `${raw}.${sig}`;
}

function verifySession(token) {
    try {
        const [raw, sig] = String(token || '').split('.');
        if (!raw || !sig) return null;
        const expected = crypto.createHmac('sha256', SECRET).update(raw).digest('hex');
        if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
        const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
        if (!parsed?.exp || Date.now() > parsed.exp) return null;
        return parsed;
    } catch {
        return null;
    }
}

async function resolveMemberTier(memberId, instituteId = 10) {
    if (!memberId) return { isPaid: false, member: null };
    const [mRes, enrRes] = await Promise.all([
        supabaseAdmin
            .from('members')
            .select('id, display_name, first_name, phone_number')
            .eq('id', memberId)
            .maybeSingle(),
        supabaseAdmin
            .from('enrollments')
            .select('id')
            .eq('member_id', memberId)
            .eq('institute_id', instituteId)
            .eq('status', 'active')
            .limit(1),
    ]);
    const isPaid = Boolean(enrRes.data && enrRes.data.length > 0);
    return { isPaid, member: mRes.data || null };
}

async function getAndUpdateUsage(memberId, instituteId = 10, increment = false) {
    const today = getTodayIST();
    const { data } = await supabaseAdmin
        .from('institute_settings')
        .select('admin_dashboard_config')
        .eq('institute_id', instituteId)
        .maybeSingle();

    const dash = data?.admin_dashboard_config || {};
    const usage = dash.custom_test_usage || {};
    const entry = usage[String(memberId)] || { date: today, count: 0 };
    const countToday = entry.date === today ? Number(entry.count || 0) : 0;

    if (increment) {
        usage[String(memberId)] = { date: today, count: countToday + 1 };
        // Keep usage map bounded
        const entries = Object.entries(usage).filter(([, v]) => v?.date === today).slice(-1000);
        dash.custom_test_usage = Object.fromEntries(entries);
        await supabaseAdmin
            .from('institute_settings')
            .update({ admin_dashboard_config: dash })
            .eq('institute_id', instituteId);
        return countToday + 1;
    }

    return countToday;
}

function classifyExamGroup(name = '') {
    const n = String(name || '').toLowerCase();
    if (n.includes('503') || n.includes('tamil') || n.includes('general studies') || n.includes('indian polity')) {
        return 'TNPSC GS & Tamil';
    }
    if (n.includes('appsc')) return 'APPSC';
    if (n.includes('gate') || n.includes('ssc') || n.includes('rrb')) return 'GATE / SSC-JE';
    if (
        n.includes('unit ') ||
        n.includes('civil') ||
        n.includes('architecture') ||
        n.includes('survey') ||
        n.includes('structural') ||
        n.includes('geotech') ||
        n.includes('hydraulics') ||
        n.includes('environmental')
    ) {
        return 'TNPSC Civil';
    }
    return 'General & Other';
}

export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const memberId = parseInt(searchParams.get('memberId') || '0', 10);
        const instituteId = parseInt(searchParams.get('instituteId') || '10', 10);

        const [{ isPaid }, usedToday, subjRes] = await Promise.all([
            resolveMemberTier(memberId, instituteId),
            memberId ? getAndUpdateUsage(memberId, instituteId, false) : Promise.resolve(0),
            supabaseAdmin
                .from('subjects')
                .select('id, name, parent_id')
                .eq('institute_id', instituteId)
                .order('id', { ascending: true })
                .limit(2000),
        ]);

        const allRows = subjRes.data || [];
        const roots = allRows.filter((s) => !s.parent_id).slice(0, 35);
        const childrenByParent = new Map();
        for (const row of allRows) {
            if (!row.parent_id) continue;
            if (!childrenByParent.has(row.parent_id)) childrenByParent.set(row.parent_id, []);
            childrenByParent.get(row.parent_id).push({ id: row.id, name: row.name });
        }

        const subjects = roots.map((s, idx) => {
            const locked = !isPaid && idx >= 3;
            const children = (childrenByParent.get(s.id) || []).slice(0, 20).map((c) => ({
                id: c.id,
                name: c.name,
                locked,
            }));
            return {
                id: s.id,
                name: s.name,
                examGroup: classifyExamGroup(s.name),
                locked,
                children,
            };
        });

        return NextResponse.json({
            success: true,
            isPaid,
            dailyLimit: isPaid ? PAID_DAILY_LIMIT : FREE_DAILY_LIMIT,
            usedToday,
            maxQuestions: isPaid ? PAID_MAX_QS : FREE_MAX_QS,
            subjects,
        });
    } catch (err) {
        console.error('[Custom Test GET] Error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const body = await req.json();
        const action = body?.action || 'generate';
        const instituteId = parseInt(body?.instituteId || '10', 10);
        const memberId = parseInt(body?.memberId || '0', 10);

        if (action === 'check_one') {
            const session = verifySession(body?.sessionToken);
            if (!session) {
                return NextResponse.json({ success: false, error: 'Custom test session expired or invalid' }, { status: 400 });
            }
            const questionId = Number(body?.questionId || 0);
            const optionId = Number(body?.optionId || 0);
            if (!questionId || !(session.qIds || []).includes(questionId)) {
                return NextResponse.json({ success: false, error: 'Question not in session' }, { status: 400 });
            }
            const { data: qRow } = await supabaseAdmin
                .from('questions')
                .select('id, explanation, question_options(id, option_label, option_text, is_correct)')
                .eq('id', questionId)
                .maybeSingle();

            const correctOpt = (qRow?.question_options || []).find((o) => o.is_correct);
            return NextResponse.json({
                success: true,
                questionId,
                isCorrect: Boolean(optionId && correctOpt && optionId === correctOpt.id),
                correctOptionId: correctOpt?.id || null,
                correctLabel: String(correctOpt?.option_label || '').toUpperCase(),
                explanation: qRow?.explanation || '',
            });
        }

        if (action === 'grade') {
            const session = verifySession(body?.sessionToken);
            if (!session) {
                return NextResponse.json({ success: false, error: 'Custom test session expired or invalid' }, { status: 400 });
            }
            const userAnswers = body?.answers || {};
            const qIds = session.qIds || [];
            if (qIds.length === 0) {
                return NextResponse.json({ success: false, error: 'No questions in session' }, { status: 400 });
            }

            const { data: rows, error } = await supabaseAdmin
                .from('questions')
                .select('id, question_text, explanation, question_options(id, option_label, option_text, is_correct)')
                .in('id', qIds);

            if (error) throw error;

            const negMark = session.mode === 'exam' ? 0.33 : 0;
            let correctCount = 0;
            let wrongCount = 0;
            let skippedCount = 0;

            const rowById = new Map((rows || []).map((r) => [r.id, r]));
            const orderedRows = qIds.map((id) => rowById.get(id)).filter(Boolean);

            const review = orderedRows.map((q) => {
                const opts = (q.question_options || []).sort((a, b) =>
                    String(a.option_label || '').localeCompare(String(b.option_label || ''))
                );
                const correctOpt = opts.find((o) => o.is_correct);
                const pickedId = userAnswers[String(q.id)] ? Number(userAnswers[String(q.id)]) : null;
                const pickedOpt = pickedId ? opts.find((o) => o.id === pickedId) : null;
                const isCorrect = Boolean(pickedId && correctOpt && pickedId === correctOpt.id);

                if (!pickedId) skippedCount++;
                else if (isCorrect) correctCount++;
                else wrongCount++;

                return {
                    id: q.id,
                    questionText: q.question_text || '',
                    pickedOptionId: pickedId,
                    isSkipped: !pickedId,
                    selectedLabel: pickedOpt ? String(pickedOpt.option_label || '').toUpperCase() : '',
                    selectedText: pickedOpt?.option_text || '',
                    correctOptionId: correctOpt?.id || null,
                    correctLabel: String(correctOpt?.option_label || '').toUpperCase(),
                    correctText: correctOpt?.option_text || '',
                    isCorrect,
                    explanation: q.explanation || '',
                };
            });

            const score = Number((correctCount - wrongCount * negMark).toFixed(2));
            return NextResponse.json({
                success: true,
                summary: {
                    total: qIds.length,
                    correct: correctCount,
                    wrong: wrongCount,
                    skipped: skippedCount,
                    score,
                    maxScore: qIds.length,
                },
                review,
            });
        }

        // action === 'generate'
        if (!memberId) {
            return NextResponse.json({ success: false, error: 'Please login to create a custom test' }, { status: 401 });
        }

        const lastTs = lastGenMap.get(memberId) || 0;
        const waitSec = Math.ceil((COOLDOWN_MS - (Date.now() - lastTs)) / 1000);
        if (Date.now() - lastTs < COOLDOWN_MS) {
            return NextResponse.json({
                success: false,
                error: `Please wait ${waitSec}s before generating another custom test.`,
            }, { status: 429 });
        }

        const { isPaid } = await resolveMemberTier(memberId, instituteId);
        const dailyLimit = isPaid ? PAID_DAILY_LIMIT : FREE_DAILY_LIMIT;
        const maxAllowedQs = isPaid ? PAID_MAX_QS : FREE_MAX_QS;

        const usedToday = await getAndUpdateUsage(memberId, instituteId, false);
        if (usedToday >= dailyLimit) {
            return NextResponse.json({
                success: false,
                error: isPaid
                    ? `Daily limit of ${dailyLimit} custom tests reached.`
                    : `Free daily limit (${FREE_DAILY_LIMIT} tests/day) reached. Upgrade for 10 tests/day!`,
            }, { status: 403 });
        }

        const filter = String(body?.filter || 'all');
        if (!isPaid && filter === 'wrong') {
            return NextResponse.json({
                success: false,
                error: 'Wrong-Answers-Only filter requires an active Test Series / Course.',
            }, { status: 403 });
        }

        const requestedCount = Math.min(Math.max(parseInt(body?.count || '10', 10), 5), maxAllowedQs);
        const subjectIds = Array.isArray(body?.subjectIds)
            ? body.subjectIds.map((x) => Number(x)).filter(Boolean)
            : [];
        const mode = body?.mode === 'practice' ? 'practice' : 'exam';

        // Include child subjects of selected root subjects
        const { data: allSubjs } = await supabaseAdmin
            .from('subjects')
            .select('id, parent_id')
            .eq('institute_id', instituteId)
            .limit(1000);

        const expandedIds = new Set(subjectIds);
        let added = true;
        while (added && expandedIds.size > 0) {
            added = false;
            for (const s of allSubjs || []) {
                if (s.parent_id && expandedIds.has(s.parent_id) && !expandedIds.has(s.id)) {
                    expandedIds.add(s.id);
                    added = true;
                }
            }
        }

        let qQuery = supabaseAdmin
            .from('questions')
            .select('id, question_text, subject_id, question_options(id, option_label, option_text)')
            .eq('institute_id', instituteId)
            .limit(250);

        if (expandedIds.size > 0) {
            qQuery = qQuery.in('subject_id', Array.from(expandedIds).slice(0, 80));
        }

        const { data: candidates, error: qErr } = await qQuery;
        if (qErr) throw qErr;

        const valid = (candidates || []).filter((q) => Array.isArray(q.question_options) && q.question_options.length >= 2);
        // Shuffle in JS (avoids expensive Postgres ORDER BY RANDOM())
        for (let i = valid.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [valid[i], valid[j]] = [valid[j], valid[i]];
        }

        const picked = valid.slice(0, requestedCount);
        if (picked.length === 0) {
            return NextResponse.json({
                success: false,
                error: 'No questions found for the selected subjects. Try picking another subject.',
            }, { status: 404 });
        }

        lastGenMap.set(memberId, Date.now());
        await getAndUpdateUsage(memberId, instituteId, true);

        const qIds = picked.map((q) => q.id);
        const sessionToken = signSession({
            memberId,
            qIds,
            mode,
            exp: Date.now() + 3 * 60 * 60 * 1000, // 3 hours
        });

        // Strip is_correct & explanation completely from client payload!
        const questions = picked.map((q) => ({
            id: q.id,
            questionText: q.question_text || '',
            options: (q.question_options || [])
                .sort((a, b) => String(a.option_label || '').localeCompare(String(b.option_label || '')))
                .map((o) => ({
                    id: o.id,
                    label: String(o.option_label || '').toUpperCase(),
                    text: o.option_text || '',
                })),
        }));

        return NextResponse.json({
            success: true,
            mode,
            durationMinutes: Math.max(5, Math.round(questions.length * 1.2)),
            sessionToken,
            questions,
        });
    } catch (err) {
        console.error('[Custom Test POST] Error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
