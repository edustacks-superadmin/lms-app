/**
 * Daily News Service
 * Automatically fetches top national/business/science news from Google News RSS
 * and synthesizes high-yield, exam-oriented Current Affairs points using Gemini AI.
 */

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

export async function generateExamCurrentAffairs(newsItems, targetDate, apiKey) {
    if (!apiKey) {
        throw new Error('Gemini API key is not configured (GEMINI_API_KEY).');
    }

    const newsSummary = newsItems.slice(0, 35).map((n, i) => `${i + 1}. ${n.title}`).join('\n');
    const displayDate = formatDateDisplay(targetDate);

    const prompt = `You are a premier faculty for Indian Government Competitive Exams (TNPSC, APPSC, SSC CGL/JE, RRB, UPSC).
Analyze these latest raw news headlines from India:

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

    const candidateModels = [
        'models/gemini-3.5-flash',
        'models/gemini-3.8-flash',
        'models/gemini-flash-latest',
        'models/gemini-3.7-flash',
        'models/gemini-flash-lite-latest'
    ];

    let lastError = null;
    for (const modelName of candidateModels) {
        try {
            console.log(`[dailyNewsService] Querying Gemini model: ${modelName}...`);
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

            if (!res.ok) {
                const errText = await res.text();
                console.warn(`[dailyNewsService] Model ${modelName} status ${res.status}: ${errText.substring(0, 150)}`);
                lastError = new Error(`${modelName} status ${res.status}`);
                continue;
            }

            const data = await res.json();
            const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
            if (rawText) {
                return JSON.parse(rawText);
            }
        } catch (err) {
            console.warn(`[dailyNewsService] Error with ${modelName}:`, err.message);
            lastError = err;
        }
    }

    throw lastError || new Error('All candidate Gemini models failed to generate content');
}

/**
 * High-level helper: Fetches news, generates Current Affairs via Gemini, and saves to database.
 */
export async function autoGenerateAndSaveDailyNews(targetDate, instituteId, supabaseAdmin) {
    const apiKey = process.env.GEMINI_API_KEY || process.env.EXPO_PUBLIC_GEMINI_API_KEY;
    const newsItems = await fetchGoogleNewsRSS();
    if (!newsItems.length) {
        throw new Error('Unable to fetch news items from RSS feeds.');
    }

    const generated = await generateExamCurrentAffairs(newsItems, targetDate, apiKey);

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
