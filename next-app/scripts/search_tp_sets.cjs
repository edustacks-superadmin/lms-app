require('dotenv').config({ path: '.env.local' });
require('dotenv').config({ path: '.env' });

const TESTPRESS_BASE_URL = process.env.TESTPRESS_BASE_URL || 'https://thapovaninstitute.testpress.in';
const TESTPRESS_USERNAME = process.env.TESTPRESS_USERNAME;
const TESTPRESS_PASSWORD = process.env.TESTPRESS_PASSWORD;

async function getWebSession() {
    const loginPageRes = await fetch(`${TESTPRESS_BASE_URL}/login/`);
    const cookiesHeader = loginPageRes.headers.getSetCookie ? loginPageRes.headers.getSetCookie() : [loginPageRes.headers.get('set-cookie')];

    let cookieMap = {};
    (cookiesHeader || []).forEach(cStr => {
        if (!cStr) return;
        cStr.split(';').forEach(part => {
            const [k, v] = part.trim().split('=');
            if (k && v && !cookieMap[k]) cookieMap[k] = v;
        });
    });

    const html = await loginPageRes.text();
    let csrfToken = cookieMap['csrftoken'];
    const match = html.match(/name=["']csrfmiddlewaretoken["']\s+value=["']([^"']+)["']/);
    if (match) csrfToken = match[1];

    const p = new URLSearchParams();
    p.append('csrfmiddlewaretoken', csrfToken);
    p.append('username', TESTPRESS_USERNAME);
    p.append('password', TESTPRESS_PASSWORD);

    const postRes = await fetch(`${TESTPRESS_BASE_URL}/login/`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Referer': `${TESTPRESS_BASE_URL}/login/`,
            'Cookie': `csrftoken=${csrfToken}`
        },
        body: p.toString(),
        redirect: 'manual'
    });

    const postCookies = postRes.headers.getSetCookie ? postRes.headers.getSetCookie() : [postRes.headers.get('set-cookie')];
    (postCookies || []).forEach(cStr => {
        if (!cStr) return;
        cStr.split(';').forEach(part => {
            const [k, v] = part.trim().split('=');
            if (k && v) cookieMap[k] = v;
        });
    });

    return Object.entries(cookieMap).map(([k, v]) => `${k}=${v}`).join('; ');
}

async function searchSets() {
    const cookies = await getWebSession();
    // Fetch sets list
    let page = 1;
    let found = [];
    while (page <= 5) {
        const res = await fetch(`${TESTPRESS_BASE_URL}/set/?page=${page}`, {
            headers: { 'Cookie': cookies }
        });
        if (!res.ok) break;
        const html = await res.text();
        const matches = [...html.matchAll(/href="\/set\/(\d+)\/questions\/"[^>]*>(.*?)<\/a>/gis)];
        if (matches.length === 0) break;
        for (const m of matches) {
            const id = m[1];
            const title = m[2].replace(/<[^>]+>/g, '').trim();
            if (title.includes('398') || title.includes('092025') || title.includes('Civil') || title.includes('CIVIL')) {
                found.push({ id, title });
            }
        }
        page++;
    }
    console.log('Matching sets on Testpress:', found);
}

searchSets().catch(console.error);
