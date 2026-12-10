import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { autoGenerateAndSaveDailyNews } from '@/lib/dailyNewsService';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

function getTodayIST() {
    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });
    return formatter.format(new Date());
}

function stripHtml(html = '') {
    return html.replace(/<[^>]*>?/gm, '').replace(/&nbsp;/g, ' ').trim();
}

export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const instituteId = parseInt(searchParams.get('instituteId') || '10', 10);
        const date = searchParams.get('date') || getTodayIST();

        // 1. Fetch current_affairs and daily_mcq for date
        const { data: items, error } = await supabaseAdmin
            .from('daily_scheduled_content')
            .select('*')
            .eq('institute_id', instituteId)
            .eq('publish_date', date);

        if (error) throw error;

        let currentAffairs = items?.find(i => i.type === 'current_affairs') || null;
        let dailyMcq = items?.find(i => i.type === 'daily_mcq') || null;

        // If no Current Affairs exists for today, automatically synthesize today's exam news on the fly
        if (!currentAffairs && date === getTodayIST()) {
            try {
                console.log('[Today Content API] No Current Affairs found for today. Auto-generating on the fly...');
                currentAffairs = await autoGenerateAndSaveDailyNews(date, instituteId, supabaseAdmin);
                console.log('[Today Content API] Successfully generated Current Affairs:', currentAffairs?.title);
            } catch (e) {
                console.error('[Today Content API] Auto-generating current affairs failed:', e.message);
            }
        }

        // If no daily MCQ exists for today, automatically pick one from Common Subjects
        // (General Studies, Aptitude & Mental Ability, Engineering Mathematics) so Civil, Mechanical,
        // and Electrical students all receive a shared relevant question.
        if (!dailyMcq && date === getTodayIST()) {
            const { data: allSubjects } = await supabaseAdmin
                .from('subjects')
                .select('id, name, parent_id');

            const commonRootRegex = /general studies|aptitude|mental ability|engineering mathematics|general science|current affairs/i;
            const commonIds = new Set(
                (allSubjects || [])
                    .filter(s => commonRootRegex.test(s.name || ''))
                    .map(s => s.id)
            );

            // Include child/descendant units under any common parent subject
            let added = true;
            while (added) {
                added = false;
                for (const s of (allSubjects || [])) {
                    if (s.parent_id && commonIds.has(s.parent_id) && !commonIds.has(s.id)) {
                        commonIds.add(s.id);
                        added = true;
                    }
                }
            }

            const commonSubjectIds = Array.from(commonIds);
            let candidates = [];
            if (commonSubjectIds.length > 0) {
                const { data: commonCandidates } = await supabaseAdmin
                    .from('questions')
                    .select('id, question_text, explanation, answer, subject_id, subjects(name), question_options(id, option_label, option_text, is_correct)')
                    .in('subject_id', commonSubjectIds)
                    .order('id', { ascending: false })
                    .limit(100);
                candidates = commonCandidates || [];
            }

            const validCandidates = (candidates || []).filter(q => 
                q.question_options && q.question_options.length >= 2
            );

            if (validCandidates.length > 0) {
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

                const newMcq = {
                    institute_id: instituteId,
                    publish_date: date,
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
                    is_published: true,
                    push_sent: false
                };

                const { data: inserted } = await supabaseAdmin
                    .from('daily_scheduled_content')
                    .insert([newMcq])
                    .select()
                    .maybeSingle();

                if (inserted) {
                    dailyMcq = inserted;
                }
            }
        }

        return NextResponse.json({
            success: true,
            date,
            current_affairs: currentAffairs,
            daily_mcq: dailyMcq
        });

    } catch (err) {
        console.error('Error fetching today daily content:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
