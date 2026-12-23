import React from 'react';
import { ImageResponse } from 'next/og';
import { uploadToR2 } from '@/lib/r2';

const el = React.createElement;

/**
 * Generates a high-impact 16:9 TNPSC poster thumbnail.
 * Tries Nano Banana (`gemini-nano-banana-3`) if a billed key has image quota,
 * and falls back seamlessly to a studio-grade `next/og` poster matching the
 * deep navy-to-crimson + gold-accent editorial style.
 */
export async function generateAndUploadTnpscThumbnail({
    title,
    examBadge = 'TNPSC Official Notification',
    dateBadge = '',
    summary = '',
}) {
    const rawPool = [
        ...(process.env.GEMINI_API_KEYS || '').split(','),
        process.env.GEMINI_API_KEY || '',
    ]
        .map(s => s.trim())
        .filter(Boolean);
    const uniqueKeys = [...new Set(rawPool)].reverse(); // Prefer later/freshly added keys first

    for (const apiKey of uniqueKeys.slice(0, 6)) {
        try {
            const nanoUrl = await generateWithNanoBanana({ apiKey, title, examBadge, dateBadge, summary });
            if (nanoUrl) return nanoUrl;
        } catch (err) {
            if (!/429|401|403|503|abort/i.test(err.message)) {
                console.warn('[TNPSC Thumbnail] Nano Banana error:', err.message);
            }
        }
    }

    return generateStudioEditorialPoster({ title, examBadge, dateBadge, summary });
}

async function generateWithNanoBanana({ apiKey, title, examBadge, dateBadge, summary }) {
    const cleanTitle = (title || 'TNPSC Official Update').trim().slice(0, 95);
    const cleanExam = (examBadge || 'TNPSC Official Notification').trim().slice(0, 60);
    const cleanDate = (dateBadge || '').trim().slice(0, 45);
    const cleanSummary = (summary || '').replace(/\s+/g, ' ').trim().slice(0, 120);

    const prompt = `Create a bold, studio-grade 16:9 YouTube/App announcement thumbnail for Indian competitive exam students (TNPSC) matching a dark navy-to-crimson gradient with bright gold (#FACC15) accents and a glowing golden official document/seal illustration on the right.

TEXT TO DISPLAY CLEARLY & ACCURATELY (zero typos):
- Top-left bright yellow pill: "${cleanExam}"
- Main huge bold uppercase headline (white + gold): "${cleanTitle}"
${cleanDate ? `- Bottom-left dark glass info bar: "${cleanDate}"` : ''}
${cleanSummary ? `- Clean subtitle: "${cleanSummary}"` : ''}
- Bottom-right subtle badge: "Mahesh IES Academy"

16:9 widescreen composition, crisp modern typography, no gibberish text.`;

    const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-image:generateContent?key=${apiKey}`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                generationConfig: {
                    responseModalities: ['IMAGE'],
                    imageConfig: { aspectRatio: '16:9' },
                },
            }),
            signal: AbortSignal.timeout(8000),
        }
    );

    if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Nano Banana HTTP ${res.status}: ${errText.slice(0, 160)}`);
    }

    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const imgPart = parts.find(p => p.inlineData?.data);
    if (!imgPart) {
        throw new Error('Nano Banana returned no image data');
    }

    const mimeType = imgPart.inlineData.mimeType || 'image/png';
    const ext = mimeType.includes('jpeg') || mimeType.includes('jpg') ? 'jpg' : 'png';
    const buffer = Buffer.from(imgPart.inlineData.data, 'base64');
    const key = `posts/tnpsc-nano-${Date.now()}.${ext}`;
    return uploadToR2(key, buffer, mimeType);
}

async function generateStudioEditorialPoster({
    title,
    examBadge = 'TNPSC OFFICIAL UPDATE',
    dateBadge = '',
    summary = '',
}) {
    const cleanTitle = (title || 'TNPSC Official Update').trim().slice(0, 90);
    const words = cleanTitle.toUpperCase().split(/\s+/);
    const splitIdx = Math.max(1, Math.min(3, Math.ceil(words.length * 0.45)));
    const topHeadline = words.slice(0, splitIdx).join(' ');
    const goldSubline = words.slice(splitIdx).join(' ');
    const mainFontSize = cleanTitle.length > 65 ? 52 : cleanTitle.length > 42 ? 60 : 68;
    const subFontSize = cleanTitle.length > 65 ? 32 : 38;

    const pillText = (examBadge || 'OFFICIAL UPDATE').toUpperCase().slice(0, 44);
    const dateText = (dateBadge || 'Official Notice').slice(0, 34);

    // Inline SVG for the golden official document + laurel seal illustration on the right
    const badgeSvg = el(
        'svg',
        {
            width: '130',
            height: '130',
            viewBox: '0 0 120 120',
            fill: 'none',
        },
        el('circle', { cx: '60', cy: '60', r: '50', stroke: '#FACC15', strokeWidth: '4', fill: 'rgba(250,204,21,0.12)' }),
        el('circle', { cx: '60', cy: '60', r: '38', stroke: '#FDE047', strokeWidth: '2.5', strokeDasharray: '6 4' }),
        el('path', {
            d: 'M42 61L54 73L79 47',
            stroke: '#FACC15',
            strokeWidth: '8',
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
        })
    );

    const tree = el(
        'div',
        {
            style: {
                width: '1200px',
                height: '675px',
                display: 'flex',
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'stretch',
                padding: '48px 56px',
                background: 'linear-gradient(125deg, #0b1628 0%, #10203a 42%, #3b1722 76%, #611d20 100%)',
                color: '#ffffff',
                fontFamily: 'sans-serif',
                position: 'relative',
                overflow: 'hidden',
            },
        },
        // Warm Gold Top-Right Spotlight Glow
        el('div', {
            style: {
                position: 'absolute',
                top: '-140px',
                right: '-80px',
                width: '560px',
                height: '560px',
                borderRadius: '999px',
                background: 'radial-gradient(circle, rgba(250,204,21,0.26) 0%, rgba(234,88,12,0.12) 45%, rgba(0,0,0,0) 72%)',
            },
        }),
        // Subtle Concentric Rings behind the right card
        el('div', {
            style: {
                position: 'absolute',
                top: '110px',
                right: '75px',
                width: '420px',
                height: '420px',
                borderRadius: '999px',
                border: '1.5px solid rgba(250,204,21,0.12)',
            },
        }),
        el('div', {
            style: {
                position: 'absolute',
                top: '165px',
                right: '130px',
                width: '310px',
                height: '310px',
                borderRadius: '999px',
                border: '1.5px solid rgba(250,204,21,0.16)',
            },
        }),

        // LEFT COLUMN: Yellow Pill + Giant White/Gold Headline + Bottom Dark Glass Info Bar
        el(
            'div',
            {
                style: {
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    width: '720px',
                    zIndex: 2,
                },
            },
            // Top Yellow Pill
            el(
                'div',
                {
                    style: {
                        display: 'flex',
                        alignSelf: 'flex-start',
                        backgroundColor: '#facc15',
                        color: '#0f172a',
                        borderRadius: '999px',
                        padding: '10px 24px',
                        fontSize: '19px',
                        fontWeight: 900,
                        letterSpacing: '0.8px',
                    },
                },
                pillText
            ),
            // Giant 2-Tone Headline
            el(
                'div',
                {
                    style: {
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                        marginTop: '12px',
                        marginBottom: '12px',
                    },
                },
                el(
                    'div',
                    {
                        style: {
                            fontSize: `${mainFontSize}px`,
                            fontWeight: 900,
                            lineHeight: 1.06,
                            color: '#ffffff',
                            letterSpacing: '-0.5px',
                        },
                    },
                    topHeadline
                ),
                goldSubline
                    ? el(
                          'div',
                          {
                              style: {
                                  fontSize: `${subFontSize}px`,
                                  fontWeight: 900,
                                  lineHeight: 1.15,
                                  color: '#facc15',
                              },
                          },
                          goldSubline
                      )
                    : null
            ),
            // Bottom-Left Translucent Stats/Info Bar
            el(
                'div',
                {
                    style: {
                        display: 'flex',
                        flexDirection: 'row',
                        alignItems: 'center',
                        backgroundColor: 'rgba(255, 255, 255, 0.08)',
                        border: '1.5px solid rgba(255, 255, 255, 0.18)',
                        borderRadius: '16px',
                        padding: '16px 24px',
                        gap: '24px',
                    },
                },
                el(
                    'div',
                    { style: { display: 'flex', flexDirection: 'column', gap: '2px' } },
                    el('div', { style: { fontSize: '13px', fontWeight: 700, color: '#94a3b8', letterSpacing: '0.8px' } }, 'SOURCE'),
                    el('div', { style: { fontSize: '20px', fontWeight: 800, color: '#ffffff' } }, 'TNPSC Official')
                ),
                el('div', { style: { width: '1.5px', height: '38px', backgroundColor: 'rgba(255,255,255,0.2)' } }),
                el(
                    'div',
                    { style: { display: 'flex', flexDirection: 'column', gap: '2px' } },
                    el('div', { style: { fontSize: '13px', fontWeight: 700, color: '#94a3b8', letterSpacing: '0.8px' } }, 'SCHEDULE / DATES'),
                    el('div', { style: { fontSize: '20px', fontWeight: 800, color: '#fde047' } }, dateText)
                ),
                el('div', { style: { width: '1.5px', height: '38px', backgroundColor: 'rgba(255,255,255,0.2)' } }),
                el(
                    'div',
                    { style: { display: 'flex', flexDirection: 'column', gap: '2px' } },
                    el('div', { style: { fontSize: '13px', fontWeight: 700, color: '#94a3b8', letterSpacing: '0.8px' } }, 'STATUS'),
                    el('div', { style: { fontSize: '20px', fontWeight: 800, color: '#34d399' } }, 'PDF & Link Inside')
                )
            )
        ),

        // RIGHT COLUMN: Floating Gold/Glass Official Document Card + Bottom-Right Brand Pill
        el(
            'div',
            {
                style: {
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    alignItems: 'flex-end',
                    width: '340px',
                    zIndex: 2,
                },
            },
            // Floating Official Document Card
            el(
                'div',
                {
                    style: {
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        width: '300px',
                        height: '410px',
                        marginTop: '14px',
                        marginRight: '14px',
                        borderRadius: '26px',
                        background: 'linear-gradient(155deg, rgba(255,255,255,0.16) 0%, rgba(250,204,21,0.08) 100%)',
                        border: '2px solid rgba(250,204,21,0.45)',
                        padding: '28px 24px',
                        boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
                    },
                },
                badgeSvg,
                // Stylized Gold Progress / Document Lines
                el(
                    'div',
                    { style: { display: 'flex', flexDirection: 'column', width: '100%', gap: '10px', marginTop: '8px' } },
                    el('div', {
                        style: {
                            width: '100%',
                            height: '12px',
                            borderRadius: '999px',
                            background: 'linear-gradient(90deg, #facc15 0%, rgba(250,204,21,0.25) 100%)',
                        },
                    }),
                    el('div', {
                        style: {
                            width: '78%',
                            height: '10px',
                            borderRadius: '999px',
                            backgroundColor: 'rgba(255,255,255,0.22)',
                        },
                    })
                ),
                // Mini Checklist Rows + Gold Badge
                el(
                    'div',
                    {
                        style: {
                            display: 'flex',
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            width: '100%',
                            marginTop: '10px',
                        },
                    },
                    el(
                        'div',
                        { style: { display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 } },
                        el('div', { style: { fontSize: '14px', fontWeight: 700, color: '#fde047' } }, '✓ Official Notice'),
                        el('div', { style: { fontSize: '14px', fontWeight: 700, color: '#e2e8f0' } }, '✓ Key Dates'),
                        el('div', { style: { fontSize: '14px', fontWeight: 700, color: '#e2e8f0' } }, '✓ Direct Link')
                    ),
                    el(
                        'div',
                        {
                            style: {
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: 'rgba(250,204,21,0.18)',
                                border: '1.5px solid #facc15',
                                borderRadius: '14px',
                                padding: '12px 14px',
                            },
                        },
                        el('div', { style: { fontSize: '12px', fontWeight: 900, color: '#fde047' } }, 'VERIFIED'),
                        el('div', { style: { fontSize: '18px', fontWeight: 900, color: '#ffffff', marginTop: '2px' } }, 'TNPSC')
                    )
                )
            ),
            // Bottom-Right Mahesh IES Academy Pill
            el(
                'div',
                {
                    style: {
                        display: 'flex',
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: '10px',
                        backgroundColor: 'rgba(15, 23, 42, 0.72)',
                        border: '1.5px solid rgba(255, 255, 255, 0.2)',
                        borderRadius: '12px',
                        padding: '10px 18px',
                    },
                },
                el(
                    'div',
                    {
                        style: {
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '26px',
                            height: '26px',
                            borderRadius: '6px',
                            backgroundColor: '#facc15',
                            color: '#0f172a',
                            fontSize: '13px',
                            fontWeight: 900,
                        },
                    },
                    'MI'
                ),
                el('div', { style: { fontSize: '18px', fontWeight: 700, color: '#f8fafc' } }, 'Mahesh IES Academy')
            )
        )
    );

    const imgResponse = new ImageResponse(tree, { width: 1200, height: 675 });
    const arrayBuffer = await imgResponse.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const key = `posts/tnpsc-${Date.now()}.png`;
    return uploadToR2(key, buffer, 'image/png');
}
