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
    const cleanTitle = (title || 'TNPSC Official Update').trim().slice(0, 100);
    const titleWords = cleanTitle.split(/\s+/);
    const splitAt = Math.min(3, Math.max(1, Math.floor(titleWords.length / 2)));
    const leadLine = titleWords.slice(0, splitAt).join(' ');
    const restLine = titleWords.slice(splitAt).join(' ');
    const headlineSize = cleanTitle.length > 70 ? 44 : cleanTitle.length > 48 ? 50 : 56;

    const cleanSummary = (summary || 'Check official notification details, important dates & direct PDF links inside.')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 135);

    const tree = el(
        'div',
        {
            style: {
                width: '1200px',
                height: '675px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: '38px 46px',
                background: 'linear-gradient(135deg, #090d1f 0%, #111c44 52%, #0f172a 100%)',
                color: '#ffffff',
                fontFamily: 'sans-serif',
                position: 'relative',
                overflow: 'hidden',
            },
        },
        el('div', {
            style: {
                position: 'absolute',
                top: '0px',
                left: '0px',
                width: '12px',
                height: '675px',
                background: 'linear-gradient(180deg, #f59e0b 0%, #ef4444 55%, #3b82f6 100%)',
            },
        }),
        el(
            'div',
            { style: { display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' } },
            el(
                'div',
                { style: { fontSize: '22px', fontWeight: 900, letterSpacing: '1.2px', color: '#f8fafc' } },
                'MAHESH IES ACADEMY'
            ),
            el(
                'div',
                {
                    style: {
                        display: 'flex',
                        alignItems: 'center',
                        background: 'linear-gradient(90deg, #dc2626 0%, #ea580c 100%)',
                        color: '#ffffff',
                        borderRadius: '999px',
                        padding: '10px 24px',
                        fontSize: '19px',
                        fontWeight: 900,
                    },
                },
                'TNPSC OFFICIAL UPDATE'
            )
        ),
        el(
            'div',
            { style: { display: 'flex', flexDirection: 'row', gap: '34px', marginTop: '14px', marginBottom: '14px' } },
            el(
                'div',
                { style: { display: 'flex', flexDirection: 'column', justifyContent: 'center', flex: 1.55, gap: '18px' } },
                examBadge
                    ? el(
                          'div',
                          {
                              style: {
                                  display: 'flex',
                                  alignSelf: 'flex-start',
                                  backgroundColor: 'rgba(250, 204, 21, 0.16)',
                                  border: '2px solid #facc15',
                                  color: '#fde047',
                                  borderRadius: '10px',
                                  padding: '8px 18px',
                                  fontSize: '21px',
                                  fontWeight: 800,
                              },
                          },
                          examBadge.slice(0, 52)
                      )
                    : null,
                el(
                    'div',
                    { style: { display: 'flex', flexDirection: 'column', fontSize: `${headlineSize}px`, fontWeight: 900, lineHeight: 1.15 } },
                    el('span', { style: { color: '#facc15' } }, leadLine),
                    restLine ? el('span', { style: { color: '#ffffff' } }, restLine) : null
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
                        backgroundColor: 'rgba(255, 255, 255, 0.08)',
                        border: '2px solid rgba(147, 197, 253, 0.28)',
                        borderRadius: '24px',
                        padding: '24px 26px',
                        gap: '14px',
                    },
                },
                el('div', { style: { fontSize: '16px', fontWeight: 800, color: '#60a5fa' } }, 'KEY HIGHLIGHTS'),
                el('div', { style: { fontSize: '20px', fontWeight: 500, lineHeight: 1.4, color: '#e2e8f0' } }, cleanSummary),
                dateBadge
                    ? el(
                          'div',
                          {
                              style: {
                                  display: 'flex',
                                  flexDirection: 'column',
                                  backgroundColor: 'rgba(16, 185, 129, 0.18)',
                                  border: '2px solid #34d399',
                                  borderRadius: '14px',
                                  padding: '12px 16px',
                              },
                          },
                          el('div', { style: { fontSize: '20px', fontWeight: 900, color: '#ffffff' } }, dateBadge.slice(0, 38))
                      )
                    : null
            )
        ),
        el(
            'div',
            {
                style: {
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: 'rgba(255,255,255,0.06)',
                    borderRadius: '16px',
                    padding: '14px 24px',
                },
            },
            el('div', { style: { fontSize: '19px', fontWeight: 700, color: '#cbd5e1' } }, 'Verified from @TNPSC_Office'),
            el('div', { style: { fontSize: '19px', fontWeight: 800, color: '#93c5fd' } }, 'Read Full Notice & PDF →')
        )
    );

    const imgResponse = new ImageResponse(tree, { width: 1200, height: 675 });
    const arrayBuffer = await imgResponse.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const key = `posts/tnpsc-${Date.now()}.png`;
    return uploadToR2(key, buffer, 'image/png');
}
