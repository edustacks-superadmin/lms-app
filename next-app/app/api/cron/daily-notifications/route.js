import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { autoGenerateAndSaveDailyNews } from '@/lib/dailyNewsService';
import { verifyCronSecret } from '@/lib/server/cronAgentHelper';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

function stripHtml(html = '') {
    return html.replace(/<[^>]*>?/gm, '').replace(/&nbsp;/g, ' ').trim();
}

function getTodayIST() {
    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });
    return formatter.format(new Date()); // YYYY-MM-DD
}

function getCurrentHourIST() {
    const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Kolkata',
        hour: 'numeric',
        hour12: false
    });
    return parseInt(formatter.format(new Date()), 10);
}

export async function GET(req) {
    return handleDailyNotification(req);
}

export async function POST(req) {
    return handleDailyNotification(req);
}

async function handleDailyNotification(req) {
    try {
        if (!verifyCronSecret(req)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        const { searchParams } = new URL(req.url);
        let requestedType = searchParams.get('type');
        const force = searchParams.get('force') === 'true';
        const dryRun = searchParams.get('dryRun') === 'true';
        const testToken = searchParams.get('testToken');
        const instituteId = parseInt(searchParams.get('instituteId') || '10', 10);

        if (!requestedType && req.method === 'POST') {
            try {
                const body = await req.json();
                requestedType = body.type;
            } catch (e) {}
        }

        const currentHour = getCurrentHourIST();
        // If not specified, Morning (< 13:00 / 1 PM IST) sends Current Affairs; Evening (>= 13:00) sends Daily MCQ
        const targetType = requestedType || (currentHour < 13 ? 'current_affairs' : 'daily_mcq');
        const todayStr = getTodayIST();

        console.log(`[Daily Dispatcher] Date: ${todayStr}, Hour(IST): ${currentHour}, Type: ${targetType}`);

        // 1. Fetch today's queued content
        let { data: content, error: contentError } = await supabaseAdmin
            .from('daily_scheduled_content')
            .select('*')
            .eq('publish_date', todayStr)
            .eq('type', targetType)
            .eq('institute_id', instituteId)
            .maybeSingle();

        if (contentError) {
            console.error('[Daily Dispatcher] DB Error fetching content:', contentError);
            return NextResponse.json({ success: false, error: contentError.message }, { status: 500 });
        }

        // If already sent and not forcing re-send
        if (content && content.push_sent && !force) {
            return NextResponse.json({
                success: true,
                message: `Today's ${targetType} notification was already sent to ${content.push_sent_count} devices.`,
                content
            });
        }

        // 2. Automated Fallback for Daily MCQ if Admin hasn't queued one for today
        if (!content && targetType === 'daily_mcq') {
            console.log('[Daily Dispatcher] No MCQ queued for today. Picking random General Studies MCQ from Question Bank...');

            // Restrict to General Studies & Aptitude subjects common to all engineering branches
            const { data: gsSubjects } = await supabaseAdmin
                .from('subjects')
                .select('id, name')
                .or('name.ilike.General Studies%,name.ilike.Aptitude%,name.eq.Quantitative Aptitude,name.eq.Tamil Eligibility Test');

            const gsSubjectIds = (gsSubjects || []).map(s => s.id);

            let qQuery = supabaseAdmin
                .from('questions')
                .select('id, question_text, explanation, answer, subject_id, subjects(name), question_options(id, option_label, option_text, is_correct)')
                .order('id', { ascending: false })
                .limit(100);

            if (gsSubjectIds.length > 0) {
                qQuery = qQuery.in('subject_id', gsSubjectIds);
            }

            const { data: candidates, error: qError } = await qQuery;

            const validCandidates = (candidates || []).filter(q => 
                q.question_options && q.question_options.length >= 2
            );

            if (qError || validCandidates.length === 0) {
                console.error('[Daily Dispatcher] Failed to fetch fallback questions:', qError);
                return NextResponse.json({
                    success: false,
                    error: 'No question queued for today and question bank is empty.'
                }, { status: 404 });
            }

            // Pick a random question
            const picked = validCandidates[Math.floor(Math.random() * validCandidates.length)];
            const plainQuestion = stripHtml(picked.question_text);
            const subjectName = picked.subjects?.name || 'General Studies';

            const formattedOptions = (picked.question_options || [])
                .sort((a, b) => (a.option_label || '').localeCompare(b.option_label || ''))
                .map(opt => ({
                    id: opt.id,
                    label: opt.option_label,
                    text: stripHtml(opt.option_text),
                    raw_text: opt.option_text,
                    is_correct: opt.is_correct
                }));

            const correctOpt = formattedOptions.find(o => o.is_correct);

            const newContentRecord = {
                institute_id: instituteId,
                publish_date: todayStr,
                type: 'daily_mcq',
                title: `🎯 Question of the Day: ${subjectName}`,
                summary: `${plainQuestion.slice(0, 100)}... Tap to solve!`,
                content_data: {
                    question_id: picked.id,
                    question_text: picked.question_text,
                    options: formattedOptions,
                    answer: correctOpt?.label || picked.answer,
                    explanation: picked.explanation,
                    subject_name: subjectName
                },
                is_published: false,
                push_sent: false
            };

            const { data: createdRecord, error: insertError } = await supabaseAdmin
                .from('daily_scheduled_content')
                .insert([newContentRecord])
                .select()
                .single();

            if (insertError) {
                console.error('[Daily Dispatcher] Failed to insert fallback MCQ:', insertError);
            } else {
                content = createdRecord;
            }
        }

        // Automated Fallback for Current Affairs if Admin hasn't queued one for today
        if (!content && targetType === 'current_affairs') {
            console.log('[Daily Dispatcher] No Current Affairs queued for today. Auto-fetching daily news with Gemini AI...');
            try {
                content = await autoGenerateAndSaveDailyNews(todayStr, instituteId, supabaseAdmin);
                console.log('[Daily Dispatcher] Successfully generated Current Affairs for today:', content?.title);
            } catch (autoErr) {
                console.error('[Daily Dispatcher] Auto-generating news failed:', autoErr.message);
            }
        }

        // If content is still missing
        if (!content) {
            return NextResponse.json({
                success: false,
                message: `No ${targetType} content scheduled for today (${todayStr}). Please queue it from the Admin panel.`
            }, { status: 404 });
        }

        // 3. Fetch active push tokens
        const { data: pushTokens, error: tokensError } = await supabaseAdmin
            .from('push_tokens')
            .select('expo_push_token')
            .eq('is_active', true);

        if (tokensError) {
            console.error('[Daily Dispatcher] Error fetching push tokens:', tokensError);
            return NextResponse.json({ success: false, error: tokensError.message }, { status: 500 });
        }

        let validTokens = Array.from(new Set((pushTokens || []).map(t => t.expo_push_token).filter(Boolean)));
        console.log(`[Daily Dispatcher] Found ${validTokens.length} unique active devices.`);

        if (testToken) {
            validTokens = [testToken];
            console.log(`[Daily Dispatcher] Test mode: sending to single testToken: ${testToken}`);
        }

        if (validTokens.length === 0) {
            return NextResponse.json({
                success: true,
                message: 'Content ready, but 0 active devices registered for push.',
                content
            });
        }

        if (dryRun) {
            return NextResponse.json({
                success: true,
                dryRun: true,
                type: targetType,
                date: todayStr,
                recipientsCount: validTokens.length,
                message: `[Dry Run] Would send to ${validTokens.length} devices.`,
                content
            });
        }

        // 4. Construct Notification Messages
        const pushTitle = content.title || (targetType === 'current_affairs' ? '📰 Daily Current Affairs' : '🎯 Question of the Day');
        const pushBody = content.summary || (targetType === 'current_affairs' ? 'Tap to view today\'s key exam notes.' : 'Test your preparation with today\'s question.');

        const messages = validTokens.map(token => ({
            to: token,
            sound: 'default',
            title: pushTitle,
            body: pushBody,
            data: {
                type: targetType === 'current_affairs' ? 'daily_current_affairs' : 'daily_mcq',
                id: content.id,
                date: content.publish_date,
                url: `/(drawer)/daily-practice?dailyTab=${targetType === 'current_affairs' ? 'ca' : 'mcq'}`
            }
        }));

        // 5. Send in batches of 100 via Expo Push Gateway
        let successCount = 0;
        let failedCount = 0;
        const batchSize = 100;

        for (let i = 0; i < messages.length; i += batchSize) {
            const batch = messages.slice(i, i + batchSize);
            try {
                const response = await fetch('https://exp.host/--/api/v2/push/send', {
                    method: 'POST',
                    headers: {
                        'Accept': 'application/json',
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify(batch)
                });
                const result = await response.json();
                const sent = result.data?.filter(r => r.status === 'ok').length || 0;
                successCount += sent;
                failedCount += batch.length - sent;
            } catch (err) {
                console.error('[Daily Dispatcher] Batch push error:', err);
                failedCount += batch.length;
            }
        }

        // 6. Update delivery stats in DB
        await supabaseAdmin
            .from('daily_scheduled_content')
            .update({
                is_published: true,
                push_sent: true,
                push_sent_count: successCount,
                published_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            })
            .eq('id', content.id);

        console.log(`[Daily Dispatcher] Completed broadcast. Success: ${successCount}, Failed: ${failedCount}`);

        return NextResponse.json({
            success: true,
            type: targetType,
            date: todayStr,
            title: pushTitle,
            recipientsCount: validTokens.length,
            successCount,
            failedCount,
            content
        });

    } catch (error) {
        console.error('[Daily Dispatcher] Fatal error:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
