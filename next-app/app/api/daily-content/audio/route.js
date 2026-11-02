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

// Split text into chunks < 180 chars for Google TTS
function splitIntoChunks(text, maxLen = 175) {
    const sentences = text.split(/(?<=[.!?])\s+/);
    const chunks = [];
    let currentChunk = '';

    for (const sentence of sentences) {
        if (!sentence) continue;
        if ((currentChunk + ' ' + sentence).trim().length <= maxLen) {
            currentChunk = (currentChunk + ' ' + sentence).trim();
        } else {
            if (currentChunk) chunks.push(currentChunk);
            // If sentence itself is longer than maxLen, slice it
            if (sentence.length > maxLen) {
                const words = sentence.split(' ');
                let subChunk = '';
                for (const word of words) {
                    if ((subChunk + ' ' + word).trim().length <= maxLen) {
                        subChunk = (subChunk + ' ' + word).trim();
                    } else {
                        if (subChunk) chunks.push(subChunk);
                        subChunk = word;
                    }
                }
                if (subChunk) currentChunk = subChunk;
                else currentChunk = '';
            } else {
                currentChunk = sentence;
            }
        }
    }
    if (currentChunk) chunks.push(currentChunk);
    return chunks.filter(Boolean);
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

        // 1. If admin provided custom audio URL
        if (item.content_data?.audio_url) {
            return Response.redirect(item.content_data.audio_url, 302);
        }

        // 2. Prepare text script
        const titleClean = stripHtml(item.title || 'Daily Current Affairs');
        const points = (item.content_data?.points || []).map(p => stripHtml(p)).filter(Boolean);

        let scriptParts = [`Welcome to Mahesh IES Academy. ${titleClean}.`];
        points.forEach((pt, idx) => {
            scriptParts.push(`Point ${idx + 1}. ${pt}`);
        });

        if (points.length === 0 && item.content_data?.notes) {
            scriptParts.push(stripHtml(item.content_data.notes));
        }

        const fullScript = scriptParts.join(' ');
        const chunks = splitIntoChunks(fullScript);

        // 3. Fetch each chunk audio from TTS in parallel with rate limit safety
        const audioBuffers = [];
        for (const chunk of chunks) {
            // Check if chunk is mostly Tamil
            const isTamil = /[\u0B80-\u0BFF]/.test(chunk);
            const lang = isTamil ? 'ta' : 'en-IN';
            const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(chunk)}&tl=${lang}&client=tw-ob`;

            try {
                const res = await fetch(ttsUrl, {
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                    }
                });
                if (res.ok) {
                    const ab = await res.arrayBuffer();
                    audioBuffers.push(Buffer.from(ab));
                }
            } catch (err) {
                console.warn('[Audio API] Chunk fetch error:', err.message);
            }
        }

        if (audioBuffers.length === 0) {
            return new Response('Failed to generate audio', { status: 500 });
        }

        const combinedMp3 = Buffer.concat(audioBuffers);

        return new Response(combinedMp3, {
            status: 200,
            headers: {
                'Content-Type': 'audio/mpeg',
                'Content-Length': String(combinedMp3.byteLength),
                'Cache-Control': 'public, max-age=86400, s-maxage=86400',
                'Accept-Ranges': 'bytes'
            }
        });

    } catch (err) {
        console.error('[Audio API] Error:', err);
        return new Response('Audio generation failed', { status: 500 });
    }
}
