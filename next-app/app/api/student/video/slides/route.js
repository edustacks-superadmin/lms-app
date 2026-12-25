import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const getAdminClient = () =>
    createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );

const normTitle = (s) =>
    String(s || '')
        .replace(/^\d+\.\s*/, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

const CACHE_TTL_MS = 5 * 60 * 1000;
const getIndexCache = () => {
    if (!globalThis.__videoSlidesIndexCache) {
        globalThis.__videoSlidesIndexCache = { builtAt: 0, entries: [], building: null };
    }
    return globalThis.__videoSlidesIndexCache;
};

function parseEnotesDoc(row) {
    if (!row?.url) return [];
    let doc;
    try {
        doc = typeof row.url === 'string' ? JSON.parse(row.url) : row.url;
    } catch {
        return [];
    }
    if (!doc || typeof doc !== 'object') return [];

    const groups = [
        ...(Array.isArray(doc.headings) ? doc.headings : []),
        ...(Array.isArray(doc.sections) ? doc.sections : []),
        ...(Array.isArray(doc.content?.headings) ? doc.content.headings : []),
        ...(Array.isArray(doc.content?.sections) ? doc.content.sections : []),
    ];

    const out = [];
    const processSlides = (rawSlides, headingIndex, headingTitle) => {
        if (!Array.isArray(rawSlides) || rawSlides.length <= 1) return;
        let acc = 0;
        const slides = rawSlides.map((s, idx) => {
            const dur = Number(s?.duration || 0);
            const rawNotes = Array.isArray(s?.speakerNotes)
                ? s.speakerNotes.map((n) => (typeof n === 'string' ? n : n?.text || '')).filter(Boolean).join(' ')
                : typeof s?.speakerNotes === 'string'
                    ? s.speakerNotes
                    : '';
            const item = {
                index: idx,
                id: s?.id || `slide-${idx + 1}`,
                badge: s?.badge || '',
                title: s?.title || s?.heading || `Slide ${idx + 1}`,
                subtitle: s?.subtitle || '',
                points: Array.isArray(s?.points) ? s.points : [],
                imageUrl: s?.imageUrl || s?.image_url || null,
                table: s?.table || null,
                audioUrl: s?.audioUrl || s?.audio_url || null,
                speakerNotes: rawNotes.trim(),
                captionWords: Array.isArray(s?.captionWords) ? s.captionWords : null,
                startTime: Number(acc.toFixed(2)),
                duration: Number(dur.toFixed(2)),
            };
            acc += dur > 0 ? dur : 0;
            return item;
        });

        if (acc <= 0 && !slides.some((s) => s.audioUrl)) return;
        const totalDuration = slides.reduce((sum, s) => sum + (s.duration || 0), 0);
        out.push({
            normHeading: normTitle(headingTitle),
            payload: {
                success: true,
                sourceEnotesId: row.id,
                headingIndex,
                headingTitle,
                hasPerSlideAudio: slides.some((s) => Boolean(s.audioUrl)),
                totalDuration: Number(totalDuration.toFixed(2)),
                slides,
            },
        });
    };

    if (groups.length > 0) {
        groups.forEach((g, idx) => {
            const hTitle = g?.heading || g?.title || doc.title || '';
            processSlides(g?.slides, idx, hTitle);
        });
    } else if (Array.isArray(doc.slides)) {
        processSlides(doc.slides, 0, doc.title || row.title || '');
    }

    return out;
}

async function getEntries() {
    const cache = getIndexCache();
    const now = Date.now();
    if (cache.entries.length > 0 && now - cache.builtAt < CACHE_TTL_MS) {
        return cache.entries;
    }
    if (cache.building) return cache.building;

    cache.building = (async () => {
        try {
            const admin = getAdminClient();
            const { data: enotesRows, error } = await admin
                .from('chapter_contents')
                .select('id, title, url')
                .eq('type', 'enotes');
            if (error) throw error;
            const entries = [];
            for (const row of enotesRows || []) {
                entries.push(...parseEnotesDoc(row));
            }
            cache.entries = entries;
            cache.builtAt = Date.now();
            return entries;
        } finally {
            cache.building = null;
        }
    })();

    return cache.building;
}

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const title = searchParams.get('title') || '';
        const targetNorm = normTitle(title);

        if (!targetNorm) {
            return NextResponse.json({ success: true, slides: [] });
        }

        const entries = await getEntries();
        const match =
            entries.find((e) => e.normHeading === targetNorm) ||
            entries.find((e) => e.normHeading && (e.normHeading.includes(targetNorm) || targetNorm.includes(e.normHeading)));

        return NextResponse.json(
            match ? match.payload : { success: true, slides: [] },
            { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } }
        );
    } catch (err) {
        console.error('[video-slides] Error:', err);
        return NextResponse.json(
            { success: false, error: err?.message || 'Failed to load video slides' },
            { status: 500 }
        );
    }
}
