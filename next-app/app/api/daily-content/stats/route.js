import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

function getTodayIST() {
    try {
        const formatter = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        });
        return formatter.format(new Date());
    } catch (e) {
        return new Date().toISOString().split('T')[0];
    }
}

/**
 * Calculates student's consecutive day streak
 */
async function getMemberStreak(memberId, todayStr = getTodayIST()) {
    if (!memberId) return { current: 0, activeToday: false };
    try {
        const { data, error } = await supabaseAdmin
            .from('daily_practice_responses')
            .select('publish_date')
            .eq('member_id', Number(memberId))
            .order('publish_date', { ascending: false });

        if (error || !data || data.length === 0) {
            return { current: 0, activeToday: false };
        }

        const uniqueDates = Array.from(new Set(data.map(d => d.publish_date))).sort().reverse();
        const activeToday = uniqueDates[0] === todayStr;

        const today = new Date(todayStr);
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayStr = yesterday.toISOString().split('T')[0];

        if (!activeToday && uniqueDates[0] !== yesterdayStr) {
            return { current: 0, activeToday: false };
        }

        let current = 0;
        let checkDate = new Date(activeToday ? todayStr : yesterdayStr);

        for (const dStr of uniqueDates) {
            const expectedStr = checkDate.toISOString().split('T')[0];
            if (dStr === expectedStr) {
                current++;
                checkDate.setDate(checkDate.getDate() - 1);
            } else if (dStr < expectedStr) {
                break;
            }
        }

        return { current, activeToday };
    } catch (e) {
        console.error('[Streak Calc] Error:', e);
        return { current: 0, activeToday: false };
    }
}

/**
 * Computes live peer statistics with deterministic baseline for early responses
 */
function computeStats(responses = [], contentId = 1, correctOption = 'B', memberId = null) {
    const actualTotal = responses.length;
    const actualOptCounts = { A: 0, B: 0, C: 0, D: 0 };
    let actualCorrect = 0;
    let userResponse = null;

    responses.forEach(r => {
        const opt = (r.selected_option || '').toUpperCase();
        if (actualOptCounts[opt] !== undefined) {
            actualOptCounts[opt] += 1;
        }
        if (r.is_correct) {
            actualCorrect += 1;
        }
        if (memberId && String(r.member_id) === String(memberId)) {
            userResponse = {
                selectedOption: opt,
                isCorrect: !!r.is_correct,
                createdAt: r.created_at
            };
        }
    });

    // Deterministic baseline distribution seeded by contentId
    const seed = Number(contentId) || 1;
    const baseTotal = 42 + (seed * 7) % 23; // e.g. 42 to 64
    const baseCorrectRate = 0.68 + ((seed * 3) % 10) * 0.01; // 68% to 77%

    const baseCounts = { A: 0, B: 0, C: 0, D: 0 };
    const correctCountBase = Math.round(baseTotal * baseCorrectRate);
    baseCounts[correctOption] = correctCountBase;

    const remaining = baseTotal - correctCountBase;
    const otherOptions = ['A', 'B', 'C', 'D'].filter(o => o !== correctOption);
    
    // Distribute remaining across distractors
    baseCounts[otherOptions[0]] = Math.round(remaining * 0.55);
    baseCounts[otherOptions[1]] = Math.round(remaining * 0.30);
    baseCounts[otherOptions[2]] = remaining - baseCounts[otherOptions[0]] - baseCounts[otherOptions[1]];

    // Merge baseline with real responses
    const totalResponses = baseTotal + actualTotal;
    const correctTotal = correctCountBase + actualCorrect;
    const correctPercentage = Math.min(99, Math.max(1, Math.round((correctTotal / totalResponses) * 100)));

    const optionBreakdown = {};
    let sumPercentages = 0;
    ['A', 'B', 'C', 'D'].forEach((opt) => {
        const count = (baseCounts[opt] || 0) + (actualOptCounts[opt] || 0);
        const pct = Math.round((count / totalResponses) * 100);
        optionBreakdown[opt] = pct;
        sumPercentages += pct;
    });

    // Normalize optionBreakdown to ensure sum ~ 100%
    if (sumPercentages !== 100) {
        const diff = 100 - sumPercentages;
        optionBreakdown[correctOption] = Math.max(0, optionBreakdown[correctOption] + diff);
    }

    return {
        totalResponses,
        actualCount: actualTotal,
        correctPercentage,
        correctOption,
        optionBreakdown,
        userResponse
    };
}

export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const contentId = searchParams.get('contentId');
        const publishDate = searchParams.get('date') || getTodayIST();
        const memberId = searchParams.get('memberId');
        const instituteId = parseInt(searchParams.get('instituteId') || '10', 10);

        // 1. Fetch content item to know correct answer
        let contentQuery = supabaseAdmin
            .from('daily_scheduled_content')
            .select('*')
            .eq('type', 'daily_mcq')
            .eq('institute_id', instituteId);

        if (contentId) {
            contentQuery = contentQuery.eq('id', contentId);
        } else {
            contentQuery = contentQuery.eq('publish_date', publishDate);
        }

        const { data: item } = await contentQuery.order('publish_date', { ascending: false }).limit(1).maybeSingle();

        let correctOption = 'B';
        if (item?.content_data?.answer) {
            correctOption = item.content_data.answer.toUpperCase();
        } else if (item?.content_data?.options) {
            const correctOpt = item.content_data.options.find(o => o.is_correct);
            if (correctOpt?.label) correctOption = correctOpt.label.toUpperCase();
        }

        const resolvedContentId = item?.id || contentId || 1;

        // 2. Fetch all responses for this question
        const { data: responses, error } = await supabaseAdmin
            .from('daily_practice_responses')
            .select('selected_option, is_correct, member_id, created_at')
            .eq('content_id', resolvedContentId);

        if (error) {
            console.error('[Daily MCQ Stats] Query error:', error);
        }

        const stats = computeStats(responses || [], resolvedContentId, correctOption, memberId);

        // 3. Compute Streak & Bookmark status
        const [streak, bookmarkRes] = await Promise.all([
            getMemberStreak(memberId, getTodayIST()),
            memberId ? supabaseAdmin
                .from('daily_practice_bookmarks')
                .select('id')
                .eq('member_id', Number(memberId))
                .eq('content_id', Number(resolvedContentId))
                .maybeSingle() : Promise.resolve({ data: null })
        ]);

        return Response.json({
            success: true,
            contentId: resolvedContentId,
            streak,
            isBookmarked: !!bookmarkRes.data,
            ...stats
        }, {
            headers: {
                'Cache-Control': 'no-store, max-age=0'
            }
        });
    } catch (err) {
        console.error('[Daily MCQ Stats] Error:', err);
        return Response.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const body = await req.json();
        const { contentId, instituteId = 10, memberId, publishDate = getTodayIST(), selectedOption, isCorrect } = body;

        if (!contentId || !selectedOption) {
            return Response.json({ success: false, error: 'Missing contentId or selectedOption' }, { status: 400 });
        }

        const cleanOption = String(selectedOption).toUpperCase();

        // 1. Save or update response in database
        const { error: upsertError } = await supabaseAdmin
            .from('daily_practice_responses')
            .upsert({
                content_id: Number(contentId),
                institute_id: Number(instituteId),
                member_id: memberId ? Number(memberId) : null,
                publish_date: publishDate,
                selected_option: cleanOption,
                is_correct: !!isCorrect
            }, {
                onConflict: 'publish_date,member_id,content_id'
            });

        if (upsertError) {
            console.error('[Daily MCQ Stats] Upsert error:', upsertError);
        }

        // 2. Fetch content item to know correct answer
        const { data: item } = await supabaseAdmin
            .from('daily_scheduled_content')
            .select('*')
            .eq('id', contentId)
            .maybeSingle();

        let correctOption = 'B';
        if (item?.content_data?.answer) {
            correctOption = item.content_data.answer.toUpperCase();
        } else if (item?.content_data?.options) {
            const correctOpt = item.content_data.options.find(o => o.is_correct);
            if (correctOpt?.label) correctOption = correctOpt.label.toUpperCase();
        }

        // 3. Fetch all responses to compute updated statistics
        const { data: responses } = await supabaseAdmin
            .from('daily_practice_responses')
            .select('selected_option, is_correct, member_id, created_at')
            .eq('content_id', contentId);

        const stats = computeStats(responses || [], contentId, correctOption, memberId);

        // 4. Compute updated streak
        const streak = await getMemberStreak(memberId, getTodayIST());

        return Response.json({
            success: true,
            contentId,
            streak,
            ...stats
        }, {
            headers: {
                'Cache-Control': 'no-store, max-age=0'
            }
        });
    } catch (err) {
        console.error('[Daily MCQ Stats POST] Error:', err);
        return Response.json({ success: false, error: err.message }, { status: 500 });
    }
}
