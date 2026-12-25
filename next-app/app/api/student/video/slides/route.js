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

function extractSlidesFromDoc(doc, targetTitleNorm) {
    if (!doc || typeof doc !== 'object') return null;

    const groups = [
        ...(Array.isArray(doc.headings) ? doc.headings : []),
        ...(Array.isArray(doc.sections) ? doc.sections : []),
        ...(Array.isArray(doc.content?.headings) ? doc.content.headings : []),
        ...(Array.isArray(doc.content?.sections) ? doc.content.sections : []),
    ];

    let matchedGroup = null;
    let matchedIndex = 0;
    if (groups.length > 0 && targetTitleNorm) {
        matchedIndex = groups.findIndex((g) => normTitle(g?.heading || g?.title) === targetTitleNorm);
        if (matchedIndex < 0) {
            matchedIndex = groups.findIndex((g) => {
                const gh = normTitle(g?.heading || g?.title);
                return gh && (gh.includes(targetTitleNorm) || targetTitleNorm.includes(gh));
            });
        }
        if (matchedIndex >= 0) matchedGroup = groups[matchedIndex];
    }

    const rawSlides = matchedGroup?.slides
        ? matchedGroup.slides
        : Array.isArray(doc.slides)
            ? doc.slides
            : [];

    if (!Array.isArray(rawSlides) || rawSlides.length <= 1) return null;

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

    if (acc <= 0 && !slides.some((s) => s.audioUrl)) return null;

    return {
        headingIndex: Math.max(0, matchedIndex),
        headingTitle: matchedGroup?.heading || matchedGroup?.title || doc.title || '',
        slides,
    };
}

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const title = searchParams.get('title') || '';
        const targetNorm = normTitle(title);

        if (!targetNorm) {
            return NextResponse.json({ success: true, slides: [] });
        }

        const admin = getAdminClient();
        const { data: enotesRows, error } = await admin
            .from('chapter_contents')
            .select('id, title, url')
            .eq('type', 'enotes');

        if (error) throw error;

        for (const row of enotesRows || []) {
            if (!row?.url) continue;
            try {
                const doc = typeof row.url === 'string' ? JSON.parse(row.url) : row.url;
                const extracted = extractSlidesFromDoc(doc, targetNorm);
                if (extracted && extracted.slides.length > 1) {
                    const totalDuration = extracted.slides.reduce((sum, s) => sum + (s.duration || 0), 0);
                    return NextResponse.json({
                        success: true,
                        sourceEnotesId: row.id,
                        headingIndex: extracted.headingIndex,
                        headingTitle: extracted.headingTitle,
                        hasPerSlideAudio: extracted.slides.some((s) => Boolean(s.audioUrl)),
                        totalDuration: Number(totalDuration.toFixed(2)),
                        slides: extracted.slides,
                    });
                }
            } catch {
                // Skip non-JSON enotes URLs
            }
        }

        return NextResponse.json({ success: true, slides: [] });
    } catch (err) {
        console.error('[video-slides] Error:', err);
        return NextResponse.json(
            { success: false, error: err?.message || 'Failed to load video slides' },
            { status: 500 }
        );
    }
}
