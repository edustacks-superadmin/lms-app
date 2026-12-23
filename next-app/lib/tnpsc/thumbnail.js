import React from 'react';
import { ImageResponse } from 'next/og';
import { uploadToR2 } from '@/lib/r2';

const el = React.createElement;

/**
 * Generates a high-impact 16:9 modern YouTube-style TNPSC thumbnail.
 * Tries Nano Banana (`gemini-3.1-flash-image`) across GEMINI_API_KEYS/GEMINI_API_KEY,
 * and falls back seamlessly to a vibrant Blue-to-Orange YouTube-style `next/og` poster.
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
    const uniqueKeys = [...new Set(rawPool)].reverse();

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

    return generateYouTubeStylePoster({ title, examBadge, dateBadge, summary });
}

async function generateWithNanoBanana({ apiKey, title, examBadge, dateBadge, summary }) {
    const cleanTitle = (title || 'TNPSC Official Update').trim().slice(0, 85);
    const cleanExam = (examBadge || 'TNPSC OFFICIAL').trim().slice(0, 50);
    const cleanDate = (dateBadge || '').trim().slice(0, 40);

    const prompt = `Create a viral, modern YouTube-style 16:9 educational thumbnail for TNPSC exam aspirants in India.

VISUAL STYLE (exact reference feel):
- Vibrant split/diagonal gradient background: rich Electric Royal Blue (#0040B8) on the left blending into energetic Bright Orange/Amber (#EA580C / #F59E0B) on the right.
- Top-left: clean white rounded badge saying "TNPSC OFFICIAL".
- Left side (60% width): MASSIVE, punchy, uppercase bold typography in bright White and vibrant Yellow (#FDE047) with heavy dark drop-shadow/outline for instant readability on mobile.
- Middle-left dark navy horizontal ribbon/banner highlighting the key date or action.
- Right side (40% width): eye-catching 3D-style glossy vector illustrations relevant to government exams (official scroll/document with checkmark, magnifying glass, golden target/trophy, glowing path to success).
- Bottom-right small crisp pill: "Mahesh IES Academy".

EXACT TEXT TO DISPLAY CLEARLY (zero typos):
- Badge: "${cleanExam}"
- Main Giant Headline: "${cleanTitle}"
${cleanDate ? `- Highlight Banner: "${cleanDate}"` : ''}

16:9 widescreen YouTube thumbnail composition, ultra-sharp, zero gibberish text.`;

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

async function generateYouTubeStylePoster({
    title,
    examBadge = 'TNPSC OFFICIAL',
    dateBadge = '',
    summary = '',
}) {
    const cleanTitle = (title || 'TNPSC Official Update').trim().slice(0, 88);
    const words = cleanTitle.toUpperCase().split(/\s+/);
    const splitIdx = Math.max(1, Math.min(3, Math.ceil(words.length * 0.42)));
    const topLine = words.slice(0, splitIdx).join(' ');
    const yellowLine = words.slice(splitIdx).join(' ');
    const bigSize = cleanTitle.length > 62 ? 54 : cleanTitle.length > 42 ? 62 : 70;
    const subSize = cleanTitle.length > 62 ? 38 : 44;

    const pillLabel = (examBadge || 'TNPSC OFFICIAL').toUpperCase().slice(0, 38);
    const dateLabel = (dateBadge || 'OFFICIAL NOTICE OUT').toUpperCase().slice(0, 34);

    // Bold target/checkmark vector graphic for right side (YouTube thumbnail energy)
    const targetSvg = el(
        'svg',
        { width: '130', height: '130', viewBox: '0 0 120 120', fill: 'none' },
        el('circle', { cx: '60', cy: '60', r: '52', fill: '#FFFFFF', stroke: '#DC2626', strokeWidth: '10' }),
        el('circle', { cx: '60', cy: '60', r: '32', fill: '#FFFFFF', stroke: '#DC2626', strokeWidth: '10' }),
        el('circle', { cx: '60', cy: '60', r: '14', fill: '#DC2626' }),
        el('path', { d: 'M62 58L102 18', stroke: '#0F172A', strokeWidth: '7', strokeLinecap: 'round' }),
        el('path', { d: 'M92 14L106 14L106 28', stroke: '#FACC15', strokeWidth: '7', strokeLinecap: 'round', strokeLinejoin: 'round' })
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
                padding: '40px 48px',
                background: 'linear-gradient(108deg, #003399 0%, #0052cc 46%, #d97706 78%, #ea580c 100%)',
                color: '#ffffff',
                fontFamily: 'sans-serif',
                position: 'relative',
                overflow: 'hidden',
            },
        },
        // Bright Radial Burst Behind Right Graphic
        el('div', {
            style: {
                position: 'absolute',
                top: '40px',
                right: '-40px',
                width: '540px',
                height: '540px',
                borderRadius: '999px',
                background: 'radial-gradient(circle, rgba(253,224,71,0.35) 0%, rgba(255,255,255,0) 68%)',
            },
        }),

        // LEFT 62%: White TNPSC Emblem Pill + Huge White/Yellow Outlined Headline + Dark Navy Date Ribbon
        el(
            'div',
            {
                style: {
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    width: '710px',
                    zIndex: 2,
                },
            },
            // Top-left White Badge Row
            el(
                'div',
                { style: { display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '14px' } },
                el(
                    'div',
                    {
                        style: {
                            display: 'flex',
                            alignItems: 'center',
                            backgroundColor: '#ffffff',
                            color: '#0f172a',
                            borderRadius: '14px',
                            padding: '10px 22px',
                            fontSize: '22px',
                            fontWeight: 900,
                            letterSpacing: '0.6px',
                            boxShadow: '0 8px 20px rgba(0,0,0,0.3)',
                        },
                    },
                    '🏛️ TNPSC'
                ),
                el(
                    'div',
                    {
                        style: {
                            display: 'flex',
                            alignItems: 'center',
                            backgroundColor: '#dc2626',
                            color: '#ffffff',
                            border: '2px solid #ffffff',
                            borderRadius: '12px',
                            padding: '9px 18px',
                            fontSize: '18px',
                            fontWeight: 900,
                            letterSpacing: '0.5px',
                            boxShadow: '0 6px 16px rgba(0,0,0,0.3)',
                        },
                    },
                    pillLabel
                )
            ),

            // Giant Bold Headline (White + Bright Yellow with Heavy Drop-Shadow)
            el(
                'div',
                {
                    style: {
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                        marginTop: '8px',
                        marginBottom: '8px',
                    },
                },
                el(
                    'div',
                    {
                        style: {
                            fontSize: `${bigSize}px`,
                            fontWeight: 900,
                            lineHeight: 1.04,
                            color: '#ffffff',
                            textShadow: '0 6px 18px rgba(0,0,0,0.65)',
                        },
                    },
                    topLine
                ),
                yellowLine
                    ? el(
                          'div',
                          {
                              style: {
                                  fontSize: `${subSize}px`,
                                  fontWeight: 900,
                                  lineHeight: 1.12,
                                  color: '#fde047',
                                  textShadow: '0 6px 18px rgba(0,0,0,0.7)',
                              },
                          },
                          yellowLine
                      )
                    : null
            ),

            // High-Contrast Dark Navy Ribbon Banner
            el(
                'div',
                {
                    style: {
                        display: 'flex',
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        backgroundColor: '#0b1e42',
                        border: '3px solid #fde047',
                        borderRadius: '16px',
                        padding: '16px 24px',
                        boxShadow: '0 10px 26px rgba(0,0,0,0.45)',
                    },
                },
                el(
                    'div',
                    { style: { display: 'flex', flexDirection: 'column' } },
                    el('div', { style: { fontSize: '13px', fontWeight: 800, color: '#93c5fd', letterSpacing: '1px' } }, 'IMPORTANT DATES / ACTION'),
                    el('div', { style: { fontSize: '24px', fontWeight: 900, color: '#ffffff', marginTop: '2px' } }, dateLabel)
                ),
                el(
                    'div',
                    {
                        style: {
                            display: 'flex',
                            alignItems: 'center',
                            backgroundColor: '#22c55e',
                            color: '#052e16',
                            borderRadius: '999px',
                            padding: '8px 18px',
                            fontSize: '17px',
                            fontWeight: 900,
                        },
                    },
                    '✓ FULL PDF INSIDE'
                )
            )
        ),

        // RIGHT 38%: Crisp Cream/Parchment Notice Card + Bullseye Target + Mahesh IES Academy Ribbon
        el(
            'div',
            {
                style: {
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    width: '360px',
                    zIndex: 2,
                },
            },
            // Notice Scroll Card
            el(
                'div',
                {
                    style: {
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        width: '330px',
                        height: '440px',
                        backgroundColor: '#fef3c7',
                        border: '4px solid #b45309',
                        borderRadius: '24px',
                        padding: '24px 22px',
                        boxShadow: '0 22px 45px rgba(0,0,0,0.45)',
                    },
                },
                el(
                    'div',
                    {
                        style: {
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: '#0f172a',
                            color: '#fde047',
                            borderRadius: '999px',
                            padding: '6px 18px',
                            fontSize: '15px',
                            fontWeight: 900,
                            letterSpacing: '0.8px',
                        },
                    },
                    'OFFICIAL NOTICE'
                ),
                targetSvg,
                el(
                    'div',
                    {
                        style: {
                            display: 'flex',
                            flexDirection: 'column',
                            width: '100%',
                            backgroundColor: '#ffffff',
                            border: '2px solid #f59e0b',
                            borderRadius: '14px',
                            padding: '12px 14px',
                            gap: '6px',
                        },
                    },
                    el('div', { style: { fontSize: '15px', fontWeight: 900, color: '#0f172a' } }, '✓ Verified TNPSC Update'),
                    el('div', { style: { fontSize: '15px', fontWeight: 800, color: '#1d4ed8' } }, '✓ Direct Official Link'),
                    el('div', { style: { fontSize: '15px', fontWeight: 800, color: '#b45309' } }, '✓ Step-by-Step Guide')
                )
            ),

            // Bottom-Right Crisp Brand Banner
            el(
                'div',
                {
                    style: {
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: '#fef9c3',
                        border: '3px solid #0f172a',
                        borderRadius: '12px',
                        padding: '10px 22px',
                        fontSize: '19px',
                        fontWeight: 900,
                        color: '#0f172a',
                        boxShadow: '0 8px 20px rgba(0,0,0,0.35)',
                    },
                },
                'MAHESH IES ACADEMY'
            )
        )
    );

    const imgResponse = new ImageResponse(tree, { width: 1200, height: 675 });
    const arrayBuffer = await imgResponse.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const key = `posts/tnpsc-${Date.now()}.png`;
    return uploadToR2(key, buffer, 'image/png');
}
