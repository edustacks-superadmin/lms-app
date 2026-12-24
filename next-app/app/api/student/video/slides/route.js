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
    if (!doc || typeof doc !== 'object') return [];

    const groups = [
        ...(Array.isArray(doc.headings) ? doc.headings : []),
        ...(Array.isArray(doc.sections) ? doc.sections : []),
        ...(Array.isArray(doc.content?.headings) ? doc.content.headings : []),
        ...(Array.isArray(doc.content?.sections) ? doc.content.sections : []),
    ];

    let matchedGroup = null;
    if (groups.length > 0 && targetTitleNorm) {
        matchedGroup =
            groups.find((g) => normTitle(g?.heading || g?.title) === targetTitleNorm) ||
            groups.find((g) => {
                const gh = normTitle(g?.heading || g?.title);
                return gh && (gh.includes(targetTitleNorm) || targetTitleNorm.includes(gh));
            });
    }

    const rawSlides = matchedGroup?.slides
        ? matchedGroup.slides
        : Array.isArray(doc.slides)
            ? doc.slides
            : [];

    if (!Array.isArray(rawSlides) || rawSlides.length <= 1) return [];

    let acc = 0;
    const mapped = rawSlides.map((s, idx) => {
        const dur = Number(s?.duration || 0);
        const item = {
            index: idx,
            title: s?.title || s?.heading || `Slide ${idx + 1}`,
            startTime: Number(acc.toFixed(2)),
            duration: Number(dur.toFixed(2)),
        };
        acc += dur > 0 ? dur : 0;
        return item;
    });

    return acc > 0 ? mapped : [];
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
                const slides = extractSlidesFromDoc(doc, targetNorm);
                if (slides.length > 1) {
                    const totalDuration = slides.reduce((sum, s) => sum + (s.duration || 0), 0);
                    return NextResponse.json({
                        success: true,
                        sourceEnotesId: row.id,
                        totalDuration: Number(totalDuration.toFixed(2)),
                        slides,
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
