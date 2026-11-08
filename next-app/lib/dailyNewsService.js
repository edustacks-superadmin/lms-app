/**
 * Daily News Service
 * Automatically fetches top national/business/science news from Google News RSS
 * and synthesizes high-yield, exam-oriented Current Affairs points using AI.
 */

import { callAI } from './server/aiExamService.js';

function formatDateDisplay(isoDate) {
    const d = new Date(isoDate);
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return `${d.getDate()} ${months[d.getMonth()]}`;
}

export async function fetchGoogleNewsRSS() {
    const feeds = [
        'https://news.google.com/rss/headlines/section/topic/NATION?hl=en-IN&gl=IN&ceid=IN:en',
        'https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-IN&gl=IN&ceid=IN:en',
        'https://news.google.com/rss/headlines/section/topic/SCIENCE?hl=en-IN&gl=IN&ceid=IN:en'
    ];

    const items = [];
    const seenTitles = new Set();

    for (const url of feeds) {
        try {
            const res = await fetch(url, {
                headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
            });
            if (!res.ok) continue;
            const xmlText = await res.text();
            const itemRegex = /<item>([\s\S]*?)<\/item>/g;
            let match;
            while ((match = itemRegex.exec(xmlText)) !== null) {
                const itemContent = match[1];
                const titleMatch = /<title>([\s\S]*?)<\/title>/.exec(itemContent);
                if (titleMatch) {
                    let title = titleMatch[1].replace(/<!\[CDATA\[(.*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').trim();
                    const cleanTitle = title.replace(/\s*-\s*[^-]+$/, '').trim();
                    if (cleanTitle && !seenTitles.has(cleanTitle)) {
                        seenTitles.add(cleanTitle);
                        items.push({ title: cleanTitle });
                    }
                }
            }
        } catch (e) {
            console.warn('[dailyNewsService] Feed fetch warning:', url, e.message);
        }
    }
    return items;
}

export async function generateExamCurrentAffairs(newsItems, targetDate) {
    const displayDate = formatDateDisplay(targetDate);
    const newsSummary = (newsItems && newsItems.length > 0)
        ? newsItems.slice(0, 35).map((n, i) => `${i + 1}. ${n.title}`).join('\n')
        : 'Latest major events in Indian Economy, Science & Technology, Government Schemes, and National Governance.';

    const systemPrompt = `You are a premier faculty and subject expert for Indian Government Competitive Exams (TNPSC, APPSC, SSC CGL/JE, RRB, UPSC). Output valid JSON only.`;

    const prompt = `Analyze these latest raw news headlines from India:

${newsSummary}

Select the 4 to 5 most important, high-yield events strictly relevant to competitive exam questions (National affairs, Schemes, Economy, Science & Tech, Appointments, Awards, Tamil Nadu / South India state initiatives).
Avoid political debates, crimes, local accidents, or celebrity gossip.

Format the response strictly as valid JSON with this exact schema:
{
  "title": "📰 Daily Current Affairs: ${displayDate}",
  "summary": "1 crisp sentence (max 100 characters) highlighting 2 key topics for push notification",
  "points": [
    "High-yield point 1 (2-3 concise sentences detailing the fact, ministry/organization, significance, and exam relevance)",
    "High-yield point 2",
    "High-yield point 3",
    "High-yield point 4"
  ]
}

Only return valid JSON. Do not include markdown code block syntax if possible.`;

    // 1. Primary: Use Universal callAI (NVIDIA NIM LLaMA 3.3 70B -> DeepSeek -> Groq)
    try {
        const { parsed } = await callAI({
            prompt,
            systemPrompt,
            provider: 'nvidia',
            jsonMode: true
        });

        if (parsed && Array.isArray(parsed.points) && parsed.points.length > 0) {
            return {
                title: parsed.title || `📰 Daily Current Affairs: ${displayDate}`,
                summary: parsed.summary || 'Key exam highlights for competitive exams.',
                points: parsed.points
            };
        }
    } catch (aiErr) {
        console.warn('[dailyNewsService] callAI failed, attempting Gemini fallback:', aiErr.message);
    }

    // 2. Fallback: Gemini API if GEMINI_API_KEY is configured
    const apiKey = process.env.GEMINI_API_KEY || process.env.EXPO_PUBLIC_GEMINI_API_KEY;
    if (apiKey) {
        const candidateModels = [
            'models/gemini-2.0-flash',
            'models/gemini-1.5-flash',
            'models/gemini-flash-latest'
        ];

        for (const modelName of candidateModels) {
            try {
                const url = `https://generativelanguage.googleapis.com/v1beta/${modelName}:generateContent?key=${apiKey}`;
                const res = await fetch(url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{ parts: [{ text: prompt }] }],
                        generationConfig: {
                            responseMimeType: 'application/json',
                            temperature: 0.2
                        }
                    })
                });

                if (res.ok) {
                    const data = await res.json();
                    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
                    if (rawText) {
                        return JSON.parse(rawText);
                    }
                }
            } catch (err) {
                console.warn(`[dailyNewsService] Gemini error with ${modelName}:`, err.message);
            }
        }
    }

    throw new Error('All AI providers failed to generate daily Current Affairs');
}

/**
 * High-level helper: Fetches news, generates Current Affairs via AI, and saves to database.
 */
export async function autoGenerateAndSaveDailyNews(targetDate, instituteId, supabaseAdmin) {
    let newsItems = [];
    try {
        newsItems = await fetchGoogleNewsRSS();
    } catch (rssErr) {
        console.warn('[dailyNewsService] RSS fetch warning:', rssErr.message);
    }

    const generated = await generateExamCurrentAffairs(newsItems, targetDate);

    const record = {
        institute_id: instituteId,
        publish_date: targetDate,
        type: 'current_affairs',
        title: generated.title,
        summary: generated.summary,
        content_data: {
            notes: 'Curated daily exam-oriented news points.',
            points: generated.points
        },
        is_published: true,
        push_sent: false
    };

    const { data: existing } = await supabaseAdmin
        .from('daily_scheduled_content')
        .select('id')
        .eq('publish_date', targetDate)
        .eq('type', 'current_affairs')
        .eq('institute_id', instituteId)
        .maybeSingle();

    if (existing) {
        const { data, error } = await supabaseAdmin
            .from('daily_scheduled_content')
            .update(record)
            .eq('id', existing.id)
            .select()
            .single();
        if (error) throw error;
        return data;
    } else {
        const { data, error } = await supabaseAdmin
            .from('daily_scheduled_content')
            .insert([record])
            .select()
            .single();
        if (error) throw error;
        return data;
    }
}
