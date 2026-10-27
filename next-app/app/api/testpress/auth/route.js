import { NextResponse } from 'next/server';

export async function POST(request) {
    try {
        let body = {};
        try {
            body = await request.json();
        } catch (e) { }

        const { username, password, subdomain } = body;

        const testpressUsername = username || process.env.TESTPRESS_USERNAME;
        const testpressPassword = password || process.env.TESTPRESS_PASSWORD;
        const baseUrl = subdomain ? `https://${subdomain}.testpress.in` : (process.env.TESTPRESS_BASE_URL || 'https://thapovaninstitute.testpress.in');

        // First attempt with provided credentials
        let authResponse = await fetch(`${baseUrl}/api/v2.5/auth-token/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                username: testpressUsername,
                password: testpressPassword
            })
        });

        // If provided credentials failed and env credentials exist, fallback to env credentials
        if (!authResponse.ok && process.env.TESTPRESS_USERNAME && (username !== process.env.TESTPRESS_USERNAME || password !== process.env.TESTPRESS_PASSWORD)) {
            authResponse = await fetch(`${baseUrl}/api/v2.5/auth-token/`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    username: process.env.TESTPRESS_USERNAME,
                    password: process.env.TESTPRESS_PASSWORD
                })
            });
        }

        if (!authResponse.ok) {
            const errorText = await authResponse.text();
            return NextResponse.json(
                { error: 'Authentication failed. Please verify your Testpress credentials.', details: errorText },
                { status: authResponse.status }
            );
        }

        const data = await authResponse.json();

        return NextResponse.json({
            success: true,
            token: data.token
        });

    } catch (error) {
        console.error('Testpress auth error:', error);
        return NextResponse.json(
            { error: error.message || 'Internal server error' },
            { status: 500 }
        );
    }
}
