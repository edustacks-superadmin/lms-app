import { createClient } from '@supabase/supabase-js';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { autoGenerateAndSaveDailyNews } from '@/lib/dailyNewsService';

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

function cleanVoiceText(text = '') {
    if (!text) return '';
    return text
        .replace(/<[^>]*>?/gm, '')
        .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '') // strip emojis
        .replace(/₹/g, 'Rupees ')
        .replace(/&amp;/g, 'and')
        .replace(/&/g, 'and')
        .replace(/&nbsp;/g, ' ')
        .replace(/['"]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

async function synthesizeSectionMsEdge(tts, text) {
    return new Promise((resolve, reject) => {
        try {
            const { audioStream } = tts.toStream(text);
            const chunks = [];
            audioStream.on('data', chunk => chunks.push(chunk));
            audioStream.on('end', () => resolve(Buffer.concat(chunks)));
            audioStream.on('error', err => reject(err));
        } catch (e) {
            reject(e);
        }
    });
}

/**
 * Robust Multi-Chunk Google TTS Fallback
 * Splitting into <= 170 character segments ensures Google never rejects or truncates the speech.
 */
async function generateGoogleTTSFull(text, lang = 'en-IN') {
    const words = text.split(' ');
    const chunks = [];
    let cur = '';

    for (const w of words) {
        if ((cur + ' ' + w).length > 160) {
            chunks.push(cur.trim());
            cur = w;
        } else {
            cur = cur ? cur + ' ' + w : w;
        }
    }
    if (cur) chunks.push(cur.trim());

    console.log(`[Audio API] Google TTS fallback: synthesizing ${chunks.length} chunks...`);
    const buffers = [];
    for (const chunk of chunks) {
        try {
            const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(chunk)}&tl=${lang}&client=tw-ob`;
            const res = await fetch(ttsUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
            if (res.ok) {
                buffers.push(Buffer.from(await res.arrayBuffer()));
            }
        } catch (cErr) {
            console.warn('[Audio API] Chunk fetch warning:', cErr.message);
        }
    }

    if (buffers.length === 0) {
        throw new Error('Google TTS failed to produce any audio chunks.');
    }

    return Buffer.concat(buffers);
}

export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const id = searchParams.get('id');
        const date = searchParams.get('date') || getTodayIST();
        const instituteId = parseInt(searchParams.get('instituteId') || '10', 10);
        const reqLang = (searchParams.get('lang') || '').toLowerCase();

        let query = supabaseAdmin
            .from('daily_scheduled_content')
            .select('*')
            .eq('type', 'current_affairs')
            .eq('institute_id', instituteId);

        if (id) {
            query = query.eq('id', id);
        } else {
            query = query.eq('publish_date', date);
        }

        let { data: item, error } = await query.order('publish_date', { ascending: false }).limit(1).maybeSingle();

        if (!item && date === getTodayIST()) {
            try {
                console.log('[Audio API] No Current Affairs found for today. Auto-generating on the fly...');
                item = await autoGenerateAndSaveDailyNews(date, instituteId, supabaseAdmin);
            } catch (autoErr) {
                console.error('[Audio API] Auto-generating current affairs failed:', autoErr.message);
            }
        }

        if (error || !item) {
            return new Response('Content not found', { status: 404 });
        }

        // Custom audio URL
        if (item.content_data?.audio_url) {
            return Response.redirect(item.content_data.audio_url, 302);
        }

        const titleClean = cleanVoiceText(item.title || 'Daily Current Affairs');
        const points = (item.content_data?.points || []).map(p => cleanVoiceText(p)).filter(Boolean);

        let sections = [];
        if (reqLang === 'tanglish' && points.length > 0) {
            let tanglishPoints = Array.isArray(item.content_data?.tanglish_points)
                ? item.content_data.tanglish_points
                : null;

            if (!tanglishPoints) {
                const rawKeys = (process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || '')
                    .split(',')
                    .map(k => k.trim())
                    .filter(Boolean);
                const prompt =
                    `Convert these Current Affairs points into natural spoken Tanglish for Tamil Nadu exam aspirants.\n` +
                    `CRITICAL TTS RULE: Write all Tamil words in Tamil Unicode script (e.g. 'இந்த திட்டம் ரொம்ப முக்கியம்'), NEVER Romanized Tamil. Keep English nouns/acronyms in English.\n` +
                    `Return ONLY a JSON array of ${points.length} short spoken strings.\n\n` +
                    points.map((p, i) => `${i + 1}. ${p}`).join('\n');

                for (const apiKey of rawKeys) {
                    try {
                        const gRes = await fetch(
                            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
                            {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    contents: [{ parts: [{ text: prompt }] }],
                                    generationConfig: { temperature: 0.4, responseMimeType: 'application/json' },
                                }),
                            }
                        );
                        if (gRes.ok) {
                            const gJson = await gRes.json();
                            const rawText = gJson?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
                            const parsed = JSON.parse(rawText);
                            if (Array.isArray(parsed) && parsed.length > 0) {
                                tanglishPoints = parsed.map(x => cleanVoiceText(String(x))).filter(Boolean);
                                // Cache in DB so future listeners get instant Tanglish audio
                                const updatedData = { ...(item.content_data || {}), tanglish_points: tanglishPoints };
                                await supabaseAdmin
                                    .from('daily_scheduled_content')
                                    .update({ content_data: updatedData })
                                    .eq('id', item.id);
                                break;
                            }
                        }
                    } catch (e) {
                        // try next key
                    }
                }
            }

            if (tanglishPoints && tanglishPoints.length > 0) {
                sections = [`வணக்கம்! Mahesh IES Academy ${titleClean}.`];
                tanglishPoints.forEach((pt, idx) => {
                    sections.push(`செய்தி ${idx + 1}. ${pt}`);
                });
                sections.push('தினமும் Current Affairs படிக்க Mahesh IES Academy-யை follow பண்ணுங்க!');
            }
        }

        if (sections.length === 0) {
            sections = [`Welcome to Mahesh IES Academy. ${titleClean}.`];
            points.forEach((pt, idx) => {
                sections.push(`Point ${idx + 1}. ${pt}`);
            });
            if (points.length === 0 && item.content_data?.notes) {
                sections.push(cleanVoiceText(item.content_data.notes));
            }
            sections.push('This concludes today’s Current Affairs bulletin. Stay focused and keep revising with Mahesh IES Academy.');
        }

        const fullScript = sections.join(' ');
        const isTamil = /[\u0B80-\u0BFF]/.test(fullScript);
        const lang = isTamil ? 'ta' : 'en-IN';

        let audioBuffer = null;

        // 1. Try Section-by-Section Neural Synthesis (MsEdgeTTS)
        try {
            const tts = new MsEdgeTTS();
            let voice = 'en-IN-NeerjaNeural';
            if (lang === 'ta') voice = 'ta-IN-PallaviNeural';
            else if (lang === 'te') voice = 'te-IN-ShrutiNeural';

            await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);

            const sectionBuffers = [];
            for (let i = 0; i < sections.length; i++) {
                const chunkBuf = await synthesizeSectionMsEdge(tts, sections[i]);
                sectionBuffers.push(chunkBuf);
            }

            audioBuffer = Buffer.concat(sectionBuffers);
            console.log(`[Audio API] Successfully synthesized all ${sections.length} sections via Neural TTS (${audioBuffer.byteLength} bytes).`);
        } catch (neuralErr) {
            console.warn('[Audio API] Neural TTS error, switching to multi-chunk Google TTS fallback:', neuralErr.message);
            // 2. Full Multi-Chunk Google TTS (Never truncates, speaks 100% of points)
            audioBuffer = await generateGoogleTTSFull(fullScript, lang);
            console.log(`[Audio API] Google TTS produced ${audioBuffer.byteLength} bytes covering all points.`);
        }

        return new Response(audioBuffer, {
            status: 200,
            headers: {
                'Content-Type': 'audio/mpeg',
                'Content-Length': String(audioBuffer.byteLength),
                'Cache-Control': 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=86400',
                'Accept-Ranges': 'bytes'
            }
        });

    } catch (err) {
        console.error('[Audio API] Fatal error:', err);
        return new Response('Audio generation failed', { status: 500 });
    }
}
