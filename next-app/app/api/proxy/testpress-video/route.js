import { NextResponse } from 'next/server';
import { getTestpressToken } from '../../../../lib/testpressAuth';
import { getAuthenticatedUser } from '@/lib/server/auth';

export async function GET(request) {
    // 1. Require authenticated session
    const { isAuthenticated } = await getAuthenticatedUser();
    if (!isAuthenticated) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const targetUrl = searchParams.get('url');

    if (!targetUrl) {
        return NextResponse.json({ error: 'Missing url parameter' }, { status: 400 });
    }

    // 2. Strict URL validation to prevent SSRF and token leakage
    try {
        const parsed = new URL(targetUrl);
        if (parsed.protocol !== 'https:') {
            return NextResponse.json({ error: 'Only HTTPS URLs are permitted' }, { status: 400 });
        }
        const hostname = parsed.hostname.toLowerCase();
        const isAllowedDomain = hostname === 'testpress.in' || hostname.endsWith('.testpress.in');
        if (!isAllowedDomain) {
            return NextResponse.json({ error: 'Invalid target host: only Testpress endpoints allowed' }, { status: 400 });
        }
    } catch {
        return NextResponse.json({ error: 'Malformed URL provided' }, { status: 400 });
    }

    try {
        const token = await getTestpressToken();
        const response = await fetch(targetUrl, {
            headers: {
                'Authorization': `JWT ${token}`
            }
        });

        if (!response.ok) {
            return NextResponse.json({ error: `Testpress API Error: ${response.status}` }, { status: response.status });
        }

        const data = await response.json();

        // Logic to extract the best video source
        let videoUrl = null;
        let isEmbed = false;

        if (data.video) {
            // 1. Prefer direct MP4/YouTube URL
            if (data.video.url && (data.video.url.includes('http') || data.video.url.startsWith('//'))) {
                videoUrl = data.video.url;
            }
            // 2. Check for Embed code
            else if (data.video.embed_code) {
                const srcMatch = data.video.embed_code.match(/src="([^"]+)"/);
                if (srcMatch) {
                    videoUrl = srcMatch[1];
                    isEmbed = true;
                } else {
                    videoUrl = null;
                }
            }
            // 3. Transcoded (HLS)
            else if (data.video.transcoded_video && data.video.transcoded_video.url) {
                videoUrl = data.video.transcoded_video.url;
            }
        }

        if (videoUrl) {
            return NextResponse.json({ url: videoUrl, isEmbed });
        } else {
            return NextResponse.json({ error: 'No playable video URL found' }, { status: 404 });
        }

    } catch (error) {
        console.error('Testpress Proxy Error:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
