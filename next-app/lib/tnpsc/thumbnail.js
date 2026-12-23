import React from 'react';
import { ImageResponse } from 'next/og';
import { uploadToR2 } from '@/lib/r2';

const el = React.createElement;

/**
 * Generates an attractive 16:9 TNPSC update poster using Nano Banana (`gemini-3.1-flash-image`)
 * and uploads it to Cloudflare R2. Falls back to `next/og` editorial poster if Nano Banana fails.
 */
export async function generateAndUploadTnpscThumbnail({
    title,
    examBadge = 'TNPSC Official Notification',
    dateBadge = '',
    summary = '',
}) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
        try {
            const nanoUrl = await generateWithNanoBanana({ apiKey, title, examBadge, dateBadge, summary });
            if (nanoUrl) return nanoUrl;
        } catch (err) {
            console.warn('[TNPSC Thumbnail] Nano Banana failed, falling back to ImageResponse:', err.message);
        }
    }

    return generateFallbackEditorialPoster({ title, examBadge, dateBadge, summary });
}

async function generateWithNanoBanana({ apiKey, title, examBadge, dateBadge, summary }) {
    const cleanTitle = (title || 'TNPSC Official Update').trim().slice(0, 95);
    const cleanExam = (examBadge || 'TNPSC Official Notification').trim().slice(0, 60);
    const cleanDate = (dateBadge || '').trim().slice(0, 45);
    const cleanSummary = (summary || '').replace(/\s+/g, ' ').trim().slice(0, 120);

    const prompt = `Create a super attractive, modern, high-contrast 16:9 YouTube/App announcement poster thumbnail for Indian competitive exam students (TNPSC).

TEXT TO DISPLAY CLEARLY & ACCURATELY (zero typos):
- Small top-left brand tag: "MAHESH IES ACADEMY"
- Top-right bright red/orange alert pill: "TNPSC OFFICIAL UPDATE"
- Exam badge: "${cleanExam}"
- Main bold headline (large, crisp, high-contrast gold & white typography): "${cleanTitle}"
${cleanDate ? `- Green/gold highlight pill: "${cleanDate}"` : ''}
${cleanSummary ? `- Short clean subtitle: "${cleanSummary}"` : ''}

DESIGN STYLE:
- Sleek dark royal-navy and indigo studio background with subtle glowing golden light rays, subtle Tamil Nadu government architecture / exam desk / official document silhouette in the background (not cluttering the text).
- Crisp modern editorial typography, strong visual hierarchy, vibrant gold (#FACC15), crisp white, and emerald/crimson accents.
- No gibberish text, no watermarks other than "MAHESH IES ACADEMY", clean margins, 16:9 widescreen composition.`;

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
        }
    );

    if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Nano Banana HTTP ${res.status}: ${errText.slice(0, 200)}`);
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

async function generateFallbackEditorialPoster({
    title,
    examBadge = 'TNPSC Official Notification',
    dateBadge = '',
    summary = '',
}) {
    const cleanTitle = (title || 'TNPSC Official Update').trim().slice(0, 96);
    const headlineSize = cleanTitle.length > 68 ? 42 : cleanTitle.length > 46 ? 48 : 54;

    // Trim summary cleanly at word boundary so words are never cut mid-word
    const rawSummary = (summary || 'Check official notification details, important dates & direct PDF links inside.')
        .replace(/\s+/g, ' ')
        .trim();
    let cleanSummary = rawSummary;
    if (rawSummary.length > 118) {
        const cut = rawSummary.slice(0, 118);
        cleanSummary = `${cut.slice(0, cut.lastIndexOf(' ')).trim()}...`;
    }

    const tree = el(
        'div',
        {
            style: {
                width: '1200px',
                height: '675px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: '44px 52px',
                background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 55%, #eff6ff 100%)',
                color: '#0f172a',
                fontFamily: 'sans-serif',
                position: 'relative',
                overflow: 'hidden',
            },
        },
        // Left Royal Blue Accent Strip
        el('div', {
            style: {
                position: 'absolute',
                top: '0px',
                left: '0px',
                width: '14px',
                height: '675px',
                background: 'linear-gradient(180deg, #1d4ed8 0%, #2563eb 100%)',
            },
        }),
        // Top Header: Brand + Official Update Pill
        el(
            'div',
            { style: { display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' } },
            el(
                'div',
                { style: { display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '14px' } },
                el(
                    'div',
                    {
                        style: {
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '44px',
                            height: '44px',
                            borderRadius: '12px',
                            backgroundColor: '#1d4ed8',
                            color: '#ffffff',
                            fontSize: '20px',
                            fontWeight: 900,
                        },
                    },
                    'MI'
                ),
                el(
                    'div',
                    { style: { fontSize: '22px', fontWeight: 800, letterSpacing: '0.8px', color: '#0f172a' } },
                    'MAHESH IES ACADEMY'
                )
            ),
            el(
                'div',
                {
                    style: {
                        display: 'flex',
                        alignItems: 'center',
                        backgroundColor: '#dbeafe',
                        border: '2px solid #93c5fd',
                        color: '#1e40af',
                        borderRadius: '999px',
                        padding: '9px 22px',
                        fontSize: '18px',
                        fontWeight: 800,
                        letterSpacing: '0.5px',
                    },
                },
                'TNPSC OFFICIAL UPDATE'
            )
        ),
        // Middle Split: Clean Headline + Soft Slate Highlights Card
        el(
            'div',
            { style: { display: 'flex', flexDirection: 'row', alignItems: 'stretch', gap: '36px', marginTop: '10px', marginBottom: '10px' } },
            el(
                'div',
                { style: { display: 'flex', flexDirection: 'column', justifyContent: 'center', flex: 1.5, gap: '18px' } },
                examBadge
                    ? el(
                          'div',
                          {
                              style: {
                                  display: 'flex',
                                  alignSelf: 'flex-start',
                                  backgroundColor: '#1d4ed8',
                                  color: '#ffffff',
                                  borderRadius: '10px',
                                  padding: '8px 18px',
                                  fontSize: '20px',
                                  fontWeight: 700,
                              },
                          },
                          examBadge.slice(0, 52)
                      )
                    : null,
                el(
                    'div',
                    {
                        style: {
                            fontSize: `${headlineSize}px`,
                            fontWeight: 900,
                            lineHeight: 1.18,
                            color: '#0f172a',
                        },
                    },
                    cleanTitle
                )
            ),
            el(
                'div',
                {
                    style: {
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        flex: 1,
                        backgroundColor: '#ffffff',
                        border: '2px solid #e2e8f0',
                        borderRadius: '22px',
                        padding: '26px 28px',
                        gap: '16px',
                        boxShadow: '0 10px 30px rgba(15, 23, 42, 0.06)',
                    },
                },
                el('div', { style: { fontSize: '15px', fontWeight: 800, letterSpacing: '1.2px', color: '#2563eb' } }, 'KEY HIGHLIGHTS'),
                el('div', { style: { fontSize: '20px', fontWeight: 500, lineHeight: 1.45, color: '#334155' } }, cleanSummary),
                dateBadge
                    ? el(
                          'div',
                          {
                              style: {
                                  display: 'flex',
                                  flexDirection: 'column',
                                  backgroundColor: '#eff6ff',
                                  border: '2px solid #bfdbfe',
                                  borderRadius: '14px',
                                  padding: '12px 16px',
                              },
                          },
                          el('div', { style: { fontSize: '12px', fontWeight: 800, color: '#2563eb', letterSpacing: '1px' } }, 'IMPORTANT DATES'),
                          el('div', { style: { fontSize: '20px', fontWeight: 800, color: '#0f172a', marginTop: '3px' } }, dateBadge.slice(0, 38))
                      )
                    : null
            )
        ),
        // Bottom Footer Bar
        el(
            'div',
            {
                style: {
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderTop: '2px solid #e2e8f0',
                    paddingTop: '18px',
                },
            },
            el('div', { style: { fontSize: '18px', fontWeight: 600, color: '#64748b' } }, 'Source: Official TNPSC Channel (@TNPSC_Office)'),
            el(
                'div',
                {
                    style: {
                        display: 'flex',
                        alignItems: 'center',
                        backgroundColor: '#1d4ed8',
                        color: '#ffffff',
                        borderRadius: '10px',
                        padding: '9px 20px',
                        fontSize: '18px',
                        fontWeight: 700,
                    },
                },
                'Read Full Notice & PDF →'
            )
        )
    );

    const imgResponse = new ImageResponse(tree, { width: 1200, height: 675 });
    const arrayBuffer = await imgResponse.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const key = `posts/tnpsc-${Date.now()}.png`;
    return uploadToR2(key, buffer, 'image/png');
}
