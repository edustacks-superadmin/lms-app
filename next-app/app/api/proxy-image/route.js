import { NextResponse } from 'next/server';

function isPrivateIpOrHost(hostname) {
    const host = hostname.toLowerCase().trim();

    // Loopback & host aliases
    if (host === 'localhost' || host === '0.0.0.0' || host === '::1' || host === '127.0.0.1') {
        return true;
    }

    // Cloud metadata services
    if (host === '169.254.169.254' || host === 'metadata.google.internal' || host === 'instance-data') {
        return true;
    }

    // Check IPv4 octets
    const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4Match) {
        const [_, a, b, c, d] = ipv4Match.map(Number);
        if (a === 10) return true; // 10.0.0.0/8
        if (a === 127) return true; // 127.0.0.0/8
        if (a === 169 && b === 254) return true; // 169.254.0.0/16 Link-local
        if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
        if (a === 192 && b === 168) return true; // 192.168.0.0/16
        if (a === 0) return true; // 0.0.0.0/8
    }

    // Check for internal/local domain names
    if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.lan')) {
        return true;
    }

    return false;
}

export async function GET(request) {
    const { searchParams } = new URL(request.url);
    const url = searchParams.get('url');

    if (!url) {
        return NextResponse.json({ error: 'URL is required' }, { status: 400 });
    }

    try {
        const parsed = new URL(url);

        // Enforce safe protocols
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            return NextResponse.json({ error: 'Invalid URL protocol' }, { status: 400 });
        }

        // Prevent SSRF against loopback, private networks, or metadata endpoints
        if (isPrivateIpOrHost(parsed.hostname)) {
            return NextResponse.json({ error: 'Access to internal or private addresses is restricted' }, { status: 403 });
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000); // 10s timeout

        const response = await fetch(url, {
            signal: controller.signal,
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; LMSImageProxy/1.0)'
            }
        });
        clearTimeout(timeout);

        if (!response.ok) {
            return NextResponse.json({ error: 'Failed to fetch image' }, { status: response.status });
        }

        const contentType = (response.headers.get('content-type') || '').toLowerCase();
        // Allow images only
        if (!contentType.startsWith('image/')) {
            return NextResponse.json({ error: 'Remote URL did not return an image' }, { status: 415 });
        }

        const blob = await response.blob();
        // Enforce maximum size (15 MB) to avoid memory exhaustion
        if (blob.size > 15 * 1024 * 1024) {
            return NextResponse.json({ error: 'Image exceeds maximum allowed size (15MB)' }, { status: 413 });
        }

        const headers = new Headers();
        headers.set('Content-Type', contentType);
        headers.set('Cache-Control', 'public, max-age=3600');
        headers.set('Access-Control-Allow-Origin', '*');

        return new Response(blob, {
            status: 200,
            headers: headers,
        });
    } catch (error) {
        console.error('Image proxy error:', error);
        return NextResponse.json({ error: 'Failed to proxy image' }, { status: 500 });
    }
}
