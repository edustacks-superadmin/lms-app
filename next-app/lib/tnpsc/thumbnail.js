import React from 'react';
import { ImageResponse } from 'next/og';
import { uploadToR2 } from '@/lib/r2';

const el = React.createElement;

/**
 * Renders a crisp 1200x675 (16:9) branded TNPSC update thumbnail PNG
 * using Next.js built-in `next/og` (ImageResponse) and uploads it to Cloudflare R2.
 */
export async function generateAndUploadTnpscThumbnail({
    title,
    examBadge = 'TNPSC Official Notification',
    dateBadge = '',
}) {
    const cleanTitle = (title || 'TNPSC Official Update').slice(0, 110);
    const fontSize = cleanTitle.length > 75 ? 40 : cleanTitle.length > 48 ? 46 : 52;

    const tree = el(
        'div',
        {
            style: {
                width: '1200px',
                height: '675px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: '48px 56px',
                background: 'linear-gradient(135deg, #0b132b 0%, #1c2541 48%, #1d4ed8 100%)',
                color: '#ffffff',
                fontFamily: 'sans-serif',
                position: 'relative',
            },
        },
        // Top Header Bar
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
                        backgroundColor: 'rgba(255,255,255,0.12)',
                        border: '2px solid rgba(255,255,255,0.22)',
                        borderRadius: '999px',
                        padding: '10px 24px',
                        fontSize: '22px',
                        fontWeight: 700,
                        letterSpacing: '1px',
                    },
                },
                'MAHESH IES ACADEMY'
            ),
            el(
                'div',
                {
                    style: {
                        display: 'flex',
                        alignItems: 'center',
                        backgroundColor: '#f59e0b',
                        color: '#0f172a',
                        borderRadius: '999px',
                        padding: '10px 24px',
                        fontSize: '20px',
                        fontWeight: 800,
                        letterSpacing: '0.8px',
                    },
                },
                'TNPSC OFFICIAL UPDATE'
            )
        ),
        // Center Title + Exam Badge
        el(
            'div',
            {
                style: {
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '20px',
                    marginTop: '10px',
                    marginBottom: '10px',
                },
            },
            examBadge
                ? el(
                      'div',
                      {
                          style: {
                              display: 'flex',
                              alignSelf: 'flex-start',
                              backgroundColor: 'rgba(59,130,246,0.28)',
                              border: '2px solid #60a5fa',
                              color: '#bfdbfe',
                              borderRadius: '12px',
                              padding: '8px 20px',
                              fontSize: '24px',
                              fontWeight: 700,
                          },
                      },
                      examBadge.slice(0, 65)
                  )
                : null,
            el(
                'div',
                {
                    style: {
                        fontSize: `${fontSize}px`,
                        fontWeight: 800,
                        lineHeight: 1.22,
                        color: '#f8fafc',
                        textShadow: '0 4px 16px rgba(0,0,0,0.35)',
                    },
                },
                cleanTitle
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
                    borderTop: '2px solid rgba(255,255,255,0.16)',
                    paddingTop: '24px',
                },
            },
            dateBadge
                ? el(
                      'div',
                      {
                          style: {
                              display: 'flex',
                              alignItems: 'center',
                              backgroundColor: '#10b981',
                              color: '#052e16',
                              borderRadius: '12px',
                              padding: '10px 22px',
                              fontSize: '22px',
                              fontWeight: 800,
                          },
                      },
                      `📅 ${dateBadge.slice(0, 45)}`
                  )
                : el(
                      'div',
                      {
                          style: {
                              fontSize: '22px',
                              fontWeight: 600,
                              color: '#cbd5e1',
                          },
                      },
                      'Official Commission Update'
                  ),
            el(
                'div',
                {
                    style: {
                        fontSize: '22px',
                        fontWeight: 700,
                        color: '#93c5fd',
                    },
                },
                'Full Details & Official Link Inside →'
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
