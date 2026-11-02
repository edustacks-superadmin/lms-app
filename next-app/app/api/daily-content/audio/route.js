import { createClient } from '@supabase/supabase-js';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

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

function stripHtml(html = '') {
    if (!html) return '';
    return html
        .replace(/<br\s*[\/]?>/gi, '. ')
        .replace(/<\/p>/gi, '. ')
        .replace(/<[^>]*>?/gm, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, ' ')
        .trim();
}

async function generateNeuralAudio(text, lang = 'en-IN') {
    return new Promise(async (resolve, reject) => {
        try {
            const tts = new MsEdgeTTS();
            let voice = 'en-IN-NeerjaNeural'; // Indian English natural newsreader voice
            if (lang === 'ta') voice = 'ta-IN-PallaviNeural';
            else if (lang === 'te') voice = 'te-IN-ShrutiNeural';

            await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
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

// Fallback: Google TTS
async function generateGoogleTTSFallback(text, lang = 'en-IN') {
    const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(text.slice(0, 200))}&tl=${lang}&client=tw-ob`;
    const res = await fetch(ttsUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!res.ok) throw new Error('Fallback failed');
    return Buffer.from(await res.arrayBuffer());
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

        const { data: item, error } = await query.order('publish_date', { ascending: false }).limit(1).maybeSingle();

        if (error || !item) {
            return new Response('Content not found', { status: 404 });
        }

        // Custom audio URL
        if (item.content_data?.audio_url) {
            return Response.redirect(item.content_data.audio_url, 302);
        }

        const titleClean = stripHtml(item.title || 'Daily Current Affairs');
        const points = (item.content_data?.points || []).map(p => stripHtml(p)).filter(Boolean);

        let scriptParts = [`Welcome to Mahesh IES Academy. ${titleClean}.`];
        points.forEach((pt, idx) => {
            scriptParts.push(`Point ${idx + 1}. ${pt}`);
        });

        if (points.length === 0 && item.content_data?.notes) {
            scriptParts.push(stripHtml(item.content_data.notes));
        }

        const fullScript = scriptParts.join(' .. ');
        const isTamil = /[\u0B80-\u0BFF]/.test(fullScript);
        const lang = isTamil ? 'ta' : 'en-IN';

        let audioBuffer = null;
        try {
            audioBuffer = await generateNeuralAudio(fullScript, lang);
        } catch (neuralErr) {
            console.warn('[Audio API] Neural TTS error, falling back to Google TTS:', neuralErr.message);
            audioBuffer = await generateGoogleTTSFallback(fullScript, lang);
        }

        return new Response(audioBuffer, {
            status: 200,
            headers: {
                'Content-Type': 'audio/mpeg',
                'Content-Length': String(audioBuffer.byteLength),
                'Cache-Control': 'public, max-age=86400, s-maxage=86400',
                'Accept-Ranges': 'bytes'
            }
        });

    } catch (err) {
        console.error('[Audio API] Error:', err);
        return new Response('Audio generation failed', { status: 500 });
    }
}
