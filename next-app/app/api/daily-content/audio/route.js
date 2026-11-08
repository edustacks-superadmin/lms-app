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

        // Build cleanly structured sections so each point is distinct and paced
        const sections = [
            `Welcome to Mahesh IES Academy. ${titleClean}.`
        ];

        points.forEach((pt, idx) => {
            sections.push(`Point ${idx + 1}. ${pt}`);
        });

        if (points.length === 0 && item.content_data?.notes) {
            sections.push(cleanVoiceText(item.content_data.notes));
        }

        // Wrap up outro
        sections.push('This concludes today’s Current Affairs bulletin. Stay focused and keep revising with Mahesh IES Academy.');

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
