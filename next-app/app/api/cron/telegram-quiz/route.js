import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

function cleanText(html = '') {
    return String(html)
        .replace(/<[^>]*>?/gm, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        // Strip Testpress scraping artifacts, stamps, dates, and page ratios
        .replace(/Minimum Instruction Time\s*:\s*\d+/gi, '')
        .replace(/Minimum Instruction Time/gi, '')
        .replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4},?\s*\d{1,2}:\d{2}\s*(?:AM|PM|am|pm)\b/g, '')
        .replace(/\b\d+\/\d+\b/g, '')
        .replace(/^(?:Question|Q\.?|Qno\.?)\s*\d+[\s:.-]*/i, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function hasLatexEquation(raw = '') {
    if (!raw || typeof raw !== 'string') return false;
    return (
        /\$\$[\s\S]+?\$\$/.test(raw) ||
        /\$[^$\n]+\$/.test(raw) ||
        /\\\([\s\S]*?\\\)/.test(raw) ||
        /\\\[[\s\S]*?\\\]/.test(raw) ||
        /class=["'][^"']*katex/i.test(raw) ||
        /<math\b/i.test(raw) ||
        /\\(?:frac|dfrac|tfrac|sqrt|times|div|sum|int|prod|alpha|beta|gamma|delta|epsilon|theta|lambda|mu|nu|rho|sigma|tau|phi|psi|omega|Delta|Sigma|Omega|pi|cdot|leq|geq|neq|approx|pm|mp|circ|text|mathrm|mathbf|textbf|begin|left|right|overline|underline|vec|hat|bar|partial|infty|sin|cos|tan|log|ln)\b/.test(raw)
    );
}

function getCurrentHourIST() {
    const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Kolkata',
        hour: 'numeric',
        hour12: false
    });
    return parseInt(formatter.format(new Date()), 10);
}

function isQuestionValidForTelegramPoll(q) {
    if (!q || !q.question_text) return false;
    const rawHtml = String(q.question_text || '');
    const cleanQ = cleanText(rawHtml);

    // 1. Skip if question contains visual images or references a figure/diagram (Telegram Poll cannot render images)
    if (/<img\b/i.test(rawHtml) || q.image_url || q.diagram_url) return false;
    const referencesVisual =
        /\b(shown\s+in\s+(the\s+)?(fig|figure|diagram|circuit|graph|sketch|table|above|below)|given\s+(fig|figure|diagram|circuit)|following\s+(fig|figure|diagram|circuit)|refer\s+(to\s+)?(the\s+)?(fig|figure|diagram)|as\s+shown\s+(above|below)|in\s+the\s+(above|below)\s+(fig|figure|diagram|circuit)|figure\s+shows)\b/i.test(cleanQ);
    if (referencesVisual) return false;

    // 1b. Skip if question or any option contains LaTeX / math equations (Telegram Poll cannot render LaTeX)
    if (hasLatexEquation(rawHtml)) return false;
    if ((q.question_options || []).some(o => hasLatexEquation(o.option_text))) return false;

    // 2. Skip Match the Following questions (tables, list pairings, and match stems)
    const isMatchQuestion =
        /\bmatch\s+(the\s+)?following\b/i.test(rawHtml) ||
        /\bmatch\s+list\b/i.test(rawHtml) ||
        /\b(list|group|column)\s*[-–—I1]\b.*\b(list|group|column)\s*[-–—II2]\b/is.test(rawHtml) ||
        /<table\b/i.test(rawHtml) ||
        /\bq-match-(table|lead)\b/i.test(rawHtml) ||
        /\bList\s*[-–—:]\s*[I1]\b/i.test(rawHtml);

    if (isMatchQuestion) return false;

    // Telegram total poll question limit is 300 characters.
    // We allow up to 250 characters for the question text to leave room for emoji & category tags.
    if (cleanQ.length < 15 || cleanQ.length > 250) return false;

    const opts = q.question_options || [];
    if (opts.length < 2 || opts.length > 10) return false;

    // 3. Skip if options have match-the-following pairing formats (e.g. "A-1, B-2, C-3, D-4" or "(i)-A, (ii)-B" or "1 2 3 4")
    const hasMatchOptions = opts.some(o => {
        const optText = cleanText(o.option_text);
        return (
            /\b[A-Da-d]\s*[-–—:]\s*\d\b/i.test(optText) ||
            /\b\d\s*[-–—:]\s*[A-Da-d]\b/i.test(optText) ||
            /\b[I|V|X]+\s*[-–—:]\s*[a-zA-Z0-9]/i.test(optText) ||
            /\([ivxIVX]+\)\s*[-–—:]\s*[a-zA-Z0-9]/i.test(optText) ||
            /^\s*\d\s+[\d\s]+\s*\d\s*$/.test(optText)
        );
    });
    if (hasMatchOptions) return false;

    // Telegram poll option limit is 100 characters per option.
    const allOptionsFit = opts.every(o => {
        const optText = cleanText(o.option_text);
        return optText.length >= 1 && optText.length <= 95;
    });
    if (!allOptionsFit) return false;

    // Must have at least one valid correct option
    return opts.some(o => o.is_correct === true);
}

// Resolve a set of root subject IDs into all descendant subject IDs for the institute
async function getDescendantSubjectIds(rootIds, instituteId = 10) {
    const { data: allSubs } = await supabaseAdmin
        .from('subjects')
        .select('id, parent_id')
        .eq('institute_id', instituteId);

    const result = new Set(rootIds);
    let added = true;
    while (added) {
        added = false;
        for (const s of allSubs || []) {
            if (s.parent_id && result.has(s.parent_id) && !result.has(s.id)) {
                result.add(s.id);
                added = true;
            }
        }
    }
    return Array.from(result);
}

// Fetch a high-quality MCQ for a specific channel and topic (strictly scoped — never cross-subject)
async function fetchQuizQuestion(channelType, topic, sentIds = [], instituteId = 10) {
    let question = null;

    if (topic === 'civil') {
        if (channelType === 'appsc') {
            // Sourced strictly from APPSC Civil subject tree
            const civilSubjectIds = await getDescendantSubjectIds(
                [14, 433, 446, 459, 472, 484, 498, 511, 526, 539, 552, 601, 692],
                instituteId
            );
            const { data: candidates } = await supabaseAdmin
                .from('questions')
                .select('id, question_text, explanation, subject_id, question_options(id, option_label, option_text, is_correct, option_order)')
                .eq('institute_id', instituteId)
                .in('subject_id', civilSubjectIds)
                .order('id', { ascending: false })
                .limit(250);

            const filtered = (candidates || []).filter(q =>
                !sentIds.includes(q.id) &&
                isQuestionValidForTelegramPoll(q)
            );
            if (filtered.length > 0) {
                question = filtered[Math.floor(Math.random() * Math.min(filtered.length, 15))];
            }
        } else {
            // Sourced from TNPSC Civil (Folder 3818 - Code 509 1000 Qns, then TNPSC Civil subject tree)
            const { data: folderItems } = await supabaseAdmin
                .from('question_folder_items')
                .select('question_id')
                .eq('folder_id', 3818)
                .order('position', { ascending: true })
                .limit(500);

            const qIds = (folderItems || []).map(f => f.question_id).filter(id => !sentIds.includes(id));
            if (qIds.length > 0) {
                const targetIds = qIds.slice(0, 60);
                const { data: qDataList } = await supabaseAdmin
                    .from('questions')
                    .select('id, question_text, explanation, subject_id, question_options(id, option_label, option_text, is_correct, option_order)')
                    .in('id', targetIds);

                const validList = (qDataList || []).filter(q => isQuestionValidForTelegramPoll(q));
                if (validList.length > 0) {
                    question = validList[Math.floor(Math.random() * validList.length)];
                }
            }

            if (!question) {
                const tnpscCivilIds = await getDescendantSubjectIds([620, 670, 645, 634, 658, 762, 14], instituteId);
                const { data: candidates } = await supabaseAdmin
                    .from('questions')
                    .select('id, question_text, explanation, subject_id, question_options(id, option_label, option_text, is_correct, option_order)')
                    .eq('institute_id', instituteId)
                    .in('subject_id', tnpscCivilIds)
                    .order('id', { ascending: false })
                    .limit(200);

                const filtered = (candidates || []).filter(q =>
                    !sentIds.includes(q.id) &&
                    isQuestionValidForTelegramPoll(q)
                );
                if (filtered.length > 0) {
                    question = filtered[Math.floor(Math.random() * Math.min(filtered.length, 15))];
                }
            }
        }
    } else if (topic === 'aptitude') {
        // Aptitude & Mental Ability
        const aptSubjectIds = await getDescendantSubjectIds(
            channelType === 'appsc' ? [566, 18, 7] : [586, 7, 18],
            instituteId
        );
        const { data: candidates } = await supabaseAdmin
            .from('questions')
            .select('id, question_text, explanation, subject_id, question_options(id, option_label, option_text, is_correct, option_order)')
            .eq('institute_id', instituteId)
            .in('subject_id', aptSubjectIds)
            .order('id', { ascending: false })
            .limit(200);

        const filtered = (candidates || []).filter(q =>
            !sentIds.includes(q.id) &&
            isQuestionValidForTelegramPoll(q)
        );
        if (filtered.length > 0) {
            question = filtered[Math.floor(Math.random() * Math.min(filtered.length, 15))];
        }
    } else {
        // General Studies (GS)
        const folderId = channelType === 'appsc' ? 3848 : 3886; // APPSC AEE GS or TNPSC CTS GS
        const { data: folderItems } = await supabaseAdmin
            .from('question_folder_items')
            .select('question_id')
            .eq('folder_id', folderId)
            .limit(300);

        const qIds = (folderItems || []).map(f => f.question_id).filter(id => !sentIds.includes(id));
        if (qIds.length > 0) {
            const targetIds = qIds.slice(0, 60);
            const { data: qDataList } = await supabaseAdmin
                .from('questions')
                .select('id, question_text, explanation, subject_id, question_options(id, option_label, option_text, is_correct, option_order)')
                .in('id', targetIds);

            const validList = (qDataList || []).filter(q => isQuestionValidForTelegramPoll(q));
            if (validList.length > 0) {
                question = validList[Math.floor(Math.random() * validList.length)];
            }
        }

        if (!question) {
            const gsSubjectIds = await getDescendantSubjectIds(
                channelType === 'appsc' ? [564] : [577],
                instituteId
            );
            const { data: candidates } = await supabaseAdmin
                .from('questions')
                .select('id, question_text, explanation, subject_id, question_options(id, option_label, option_text, is_correct, option_order)')
                .eq('institute_id', instituteId)
                .in('subject_id', gsSubjectIds)
                .order('id', { ascending: false })
                .limit(200);

            const filtered = (candidates || []).filter(q =>
                !sentIds.includes(q.id) &&
                isQuestionValidForTelegramPoll(q)
            );
            if (filtered.length > 0) {
                question = filtered[Math.floor(Math.random() * Math.min(filtered.length, 15))];
            }
        }
    }

    return question;
}

export async function GET(req) {
    return handleTelegramQuiz(req);
}

export async function POST(req) {
    return handleTelegramQuiz(req);
}

async function handleTelegramQuiz(req) {
    try {
        const { searchParams } = new URL(req.url);
        const instituteId = parseInt(searchParams.get('instituteId') || '10', 10);
        const force = searchParams.get('force') === 'true';
        const requestedTopic = searchParams.get('topic'); // 'civil', 'general_studies', 'aptitude', 'all'
        const targetChannelId = searchParams.get('channelId');

        // 1. Fetch settings & config
        const { data: settings, error: sErr } = await supabaseAdmin
            .from('institute_settings')
            .select('admin_dashboard_config, website')
            .eq('institute_id', instituteId)
            .maybeSingle();

        if (sErr) throw sErr;

        const currentDashboardConfig = settings?.admin_dashboard_config || {};
        const telegramConfig = currentDashboardConfig.telegram_config || {};
        const quizConfig = currentDashboardConfig.telegram_quiz_config || {
            enabled: true,
            sent_question_ids: [],
            history: []
        };

        const botToken = telegramConfig.bot_token;
        const channels = telegramConfig.channels || [];

        if (!botToken) {
            return NextResponse.json({ success: false, message: 'Telegram Bot Token not configured' });
        }

        if (channels.length === 0) {
            return NextResponse.json({ success: false, message: 'No Telegram channels configured' });
        }

        if (!quizConfig.enabled && !force) {
            return NextResponse.json({
                success: true,
                message: 'Daily quiz automation is paused. Enable it in Admin Settings.'
            });
        }

        // Determine topics to dispatch
        const hour = getCurrentHourIST();
        let topicsToRun = [];

        if (requestedTopic === 'all') {
            topicsToRun = ['civil', 'aptitude', 'general_studies'];
        } else if (requestedTopic && ['civil', 'general_studies', 'aptitude'].includes(requestedTopic)) {
            topicsToRun = [requestedTopic];
        } else {
            // Slot schedule: Morning = civil, Afternoon = aptitude, Evening = general_studies
            if (hour < 13) {
                topicsToRun = ['civil'];
            } else if (hour < 17) {
                topicsToRun = ['aptitude'];
            } else {
                topicsToRun = ['general_studies'];
            }
        }

        const topicLabels = {
            civil: 'Civil Engineering',
            aptitude: 'Aptitude & Mental Ability',
            general_studies: 'General Studies'
        };

        const topicCourseLinks = {
            tnpsc: {
                civil: { title: 'TNPSC JDO Civil (Code: 509) Test Series', url: 'https://maheshiesacademy.edustacks.co.in/store/product/57' },
                general_studies: { title: 'TNPSC General Studies & Tamil Eligibility', url: 'https://maheshiesacademy.edustacks.co.in/store/product/86' },
                aptitude: { title: 'TNPSC Aptitude & Mental Ability E-Booklet', url: 'https://maheshiesacademy.edustacks.co.in/store/product/84' }
            },
            appsc: {
                civil: { title: 'APPSC AEE/AE Civil Engineering Test Series', url: 'https://maheshiesacademy.edustacks.co.in/store/product/30' },
                general_studies: { title: 'APPSC General Studies & Mental Ability Test Series', url: 'https://maheshiesacademy.edustacks.co.in/store/product/67' },
                aptitude: { title: 'APPSC Mental Ability & Aptitude Prep', url: 'https://maheshiesacademy.edustacks.co.in/store/product/69' }
            }
        };

        const channelsToProcess = targetChannelId
            ? channels.filter(c => c.id === targetChannelId || c.chat_id === targetChannelId)
            : channels;

        const sentIds = Array.isArray(quizConfig.sent_question_ids) ? [...quizConfig.sent_question_ids] : [];
        const dispatchResults = [];
        const historyEntries = [];

        for (const topic of topicsToRun) {
            for (const ch of channelsToProcess) {
                const isAppsc = /appsc/i.test(ch.name) || (ch.category_ids && ch.category_ids.some(id => [25, 28, 29, 34].includes(id)));
                const channelType = isAppsc ? 'appsc' : 'tnpsc';

                const question = await fetchQuizQuestion(channelType, topic, sentIds, instituteId);
                if (!question) {
                    dispatchResults.push({
                        channel_name: ch.name,
                        topic: topicLabels[topic],
                        success: false,
                        error: 'No available questions found'
                    });
                    continue;
                }

                // Prepare Poll
                const tag = `🎯 [${topicLabels[topic]}] `;
                const maxQuestionLen = 290 - tag.length; // Guarantees poll title is always <= 290 characters (well under Telegram's 300 limit)
                const cleanQuestionText = cleanText(question.question_text);
                const finalQuestionPrompt = cleanQuestionText.length > maxQuestionLen
                    ? cleanQuestionText.slice(0, maxQuestionLen - 3) + '...'
                    : cleanQuestionText;

                const sortedOpts = (question.question_options || [])
                    .sort((a, b) => (a.option_order || 0) - (b.option_order || 0))
                    .slice(0, 10);

                const optionsStrings = sortedOpts.map(o => cleanText(o.option_text).slice(0, 95));
                const correctIdx = sortedOpts.findIndex(o => o.is_correct === true);

                if (optionsStrings.length < 2 || correctIdx < 0) {
                    continue;
                }

                const cleanChatId = ch.chat_id.trim().startsWith('@') || ch.chat_id.trim().startsWith('-100')
                    ? ch.chat_id.trim()
                    : `@${ch.chat_id.trim()}`;

                const explanationText = cleanText(question.explanation || 'Refer to course solution for in-depth analysis.').slice(0, 195);
                const pollTitle = `${tag}${finalQuestionPrompt}`;

                let sendSuccess = false;
                let sendError = null;

                try {
                    const pollRes = await fetch(`https://api.telegram.org/bot${botToken.trim()}/sendPoll`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            chat_id: cleanChatId,
                            question: pollTitle,
                            options: optionsStrings,
                            type: 'quiz',
                            correct_option_id: correctIdx,
                            is_anonymous: true,
                            explanation: explanationText
                        })
                    });

                    const resJson = await pollRes.json();
                    sendSuccess = !!resJson.ok;
                    if (!resJson.ok) {
                        sendError = resJson.description;
                    } else {
                        sentIds.push(question.id);

                        // Optional companion message with enroll link
                        const coursePromo = topicCourseLinks[channelType]?.[topic];
                        if (coursePromo) {
                            const promoCaption = `💡 <b>Practice 1,000+ more ${topicLabels[topic]} MCQs with full explanations:</b>\n👉 <a href="${coursePromo.url}">Enroll in ${coursePromo.title}</a>`;
                            await fetch(`https://api.telegram.org/bot${botToken.trim()}/sendMessage`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    chat_id: cleanChatId,
                                    text: promoCaption,
                                    parse_mode: 'HTML',
                                    reply_markup: {
                                        inline_keyboard: [[{ text: '🚀 View & Enrol', url: coursePromo.url }]]
                                    }
                                })
                            });
                        }
                    }
                } catch (err) {
                    sendSuccess = false;
                    sendError = err.message;
                }

                dispatchResults.push({
                    channel_name: ch.name,
                    topic: topicLabels[topic],
                    question_id: question.id,
                    success: sendSuccess,
                    error: sendError
                });

                historyEntries.push({
                    id: Date.now() + Math.floor(Math.random() * 1000),
                    topic: topicLabels[topic],
                    question_id: question.id,
                    question_text: cleanQuestionText,
                    channel_name: ch.name,
                    chat_id: cleanChatId,
                    sent_at: new Date().toISOString(),
                    success: sendSuccess,
                    error: sendError
                });

                // Polite pause between poll dispatches
                await new Promise(r => setTimeout(r, 600));
            }
        }

        // 4. Update Database State
        const existingHistory = quizConfig.history || [];
        const updatedQuizConfig = {
            ...quizConfig,
            sent_question_ids: sentIds.slice(-2000), // Keep last 2000 sent question IDs
            last_sent_at: new Date().toISOString(),
            history: [...historyEntries, ...existingHistory].slice(0, 60)
        };

        await supabaseAdmin
            .from('institute_settings')
            .update({
                admin_dashboard_config: {
                    ...currentDashboardConfig,
                    telegram_quiz_config: updatedQuizConfig
                }
            })
            .eq('institute_id', instituteId);

        return NextResponse.json({
            success: true,
            message: `Dispatched ${dispatchResults.length} quiz poll(s) across channels`,
            dispatches: dispatchResults
        });
    } catch (err) {
        console.error('[Telegram Quiz Cron] Error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
