import React from 'react';
import { ImageResponse } from 'next/og';
import { uploadToR2 } from '@/lib/r2';

const el = React.createElement;

/**
 * Renders a high-impact 1200x675 (16:9) editorial TNPSC poster thumbnail PNG
 * (bold coaching-academy style with 2-tone headline, red OFFICIAL NOTICE badge,
 * frosted-glass Key Highlights card, and glowing accents) and uploads it to Cloudflare R2.
 */
export async function generateAndUploadTnpscThumbnail({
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
        // Glowing Gold/Blue Top-Right Spotlight
        el('div', {
            style: {
                position: 'absolute',
                top: '-140px',
                right: '-100px',
                width: '520px',
                height: '520px',
                borderRadius: '999px',
                background: 'radial-gradient(circle, rgba(245,158,11,0.28) 0%, rgba(37,99,235,0.12) 48%, rgba(0,0,0,0) 72%)',
            },
        }),
        // Glowing Cyan Bottom-Left Spotlight
        el('div', {
            style: {
                position: 'absolute',
                bottom: '-180px',
                left: '-120px',
                width: '480px',
                height: '480px',
                borderRadius: '999px',
                background: 'radial-gradient(circle, rgba(59,130,246,0.28) 0%, rgba(0,0,0,0) 70%)',
            },
        }),
        // Left Vertical Accent Bar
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

        // TOP BAR: Brand Pill + Red/Orange Official Alert Pill
        el(
            'div',
            {
                style: {
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                },
            },
            el(
                'div',
                {
                    style: {
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                    },
                },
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
                            background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                            color: '#0f172a',
                            fontSize: '20px',
                            fontWeight: 900,
                        },
                    },
                    'MI'
                ),
                el(
                    'div',
                    {
                        style: {
                            display: 'flex',
                            flexDirection: 'column',
                        },
                    },
                    el(
                        'div',
                        { style: { fontSize: '22px', fontWeight: 900, letterSpacing: '1.2px', color: '#f8fafc' } },
                        'MAHESH IES ACADEMY'
                    ),
                    el(
                        'div',
                        { style: { fontSize: '13px', fontWeight: 600, letterSpacing: '1.6px', color: '#93c5fd' } },
                        'TRUSTED TNPSC & ENGINEERING MENTOR'
                    )
                )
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
                        letterSpacing: '1px',
                        boxShadow: '0 8px 24px rgba(220,38,38,0.4)',
                    },
                },
                '🔥 TNPSC OFFICIAL UPDATE'
            )
        ),

        // MIDDLE SPLIT: Left Bold Headline + Right Frosted Highlights Card
        el(
            'div',
            {
                style: {
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'stretch',
                    justifyContent: 'space-between',
                    gap: '34px',
                    marginTop: '14px',
                    marginBottom: '14px',
                },
            },
            // Left Column (62%)
            el(
                'div',
                {
                    style: {
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        flex: 1.55,
                        gap: '18px',
                    },
                },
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
                                  letterSpacing: '0.4px',
                              },
                          },
                          `📌 ${examBadge.slice(0, 52)}`
                      )
                    : null,
                el(
                    'div',
                    {
                        style: {
                            display: 'flex',
                            flexDirection: 'column',
                            fontSize: `${headlineSize}px`,
                            fontWeight: 900,
                            lineHeight: 1.15,
                        },
                    },
                    el('span', { style: { color: '#facc15' } }, leadLine),
                    restLine ? el('span', { style: { color: '#ffffff' } }, restLine) : null
                )
            ),
            // Right Frosted Card (38%)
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
                el(
                    'div',
                    {
                        style: {
                            fontSize: '16px',
                            fontWeight: 800,
                            letterSpacing: '1.4px',
                            color: '#60a5fa',
                        },
                    },
                    'KEY HIGHLIGHTS'
                ),
                el(
                    'div',
                    {
                        style: {
                            fontSize: '20px',
                            fontWeight: 500,
                            lineHeight: 1.4,
                            color: '#e2e8f0',
                        },
                    },
                    cleanSummary + (summary && summary.length > 135 ? '...' : '')
                ),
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
                          el(
                              'div',
                              { style: { fontSize: '13px', fontWeight: 800, color: '#6ee7b7', letterSpacing: '1px' } },
                              'IMPORTANT DATES'
                          ),
                          el(
                              'div',
                              { style: { fontSize: '21px', fontWeight: 900, color: '#ffffff', marginTop: '2px' } },
                              `📅 ${dateBadge.slice(0, 38)}`
                          )
                      )
                    : el(
                          'div',
                          {
                              style: {
                                  display: 'flex',
                                  alignItems: 'center',
                                  backgroundColor: 'rgba(59, 130, 246, 0.2)',
                                  border: '2px solid #60a5fa',
                                  borderRadius: '14px',
                                  padding: '12px 16px',
                                  fontSize: '18px',
                                  fontWeight: 800,
                                  color: '#bfdbfe',
                              },
                          },
                          '📄 Official PDF & Link Attached'
                      )
            )
        ),

        // BOTTOM CTA STRIP
        el(
            'div',
            {
                style: {
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: 'rgba(255,255,255,0.06)',
                    border: '1px solid rgba(255,255,255,0.14)',
                    borderRadius: '16px',
                    padding: '14px 24px',
                },
            },
            el(
                'div',
                { style: { fontSize: '19px', fontWeight: 700, color: '#cbd5e1' } },
                '🏛️ Verified from Official TNPSC Channel (@TNPSC_Office)'
            ),
            el(
                'div',
                {
                    style: {
                        display: 'flex',
                        alignItems: 'center',
                        backgroundColor: '#2563eb',
                        color: '#ffffff',
                        borderRadius: '10px',
                        padding: '8px 18px',
                        fontSize: '19px',
                        fontWeight: 800,
                    },
                },
                'Read Full Notice & Download PDF →'
            )
        )
    );

    const imgResponse = new ImageResponse(tree, { width: 1200, height: 675 });
    const arrayBuffer = await imgResponse.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const key = `posts/tnpsc-${Date.now()}.png`;
    const publicUrl = await uploadToR2(key, buffer, 'image/png');
    return publicUrl;
}
