require('dotenv').config({ path: '.env.local' });
require('dotenv').config({ path: '.env' });
const fs = require('fs');

const TESTPRESS_BASE_URL = process.env.TESTPRESS_BASE_URL;
const TESTPRESS_USERNAME = process.env.TESTPRESS_USERNAME;
const TESTPRESS_PASSWORD = process.env.TESTPRESS_PASSWORD;

async function getWebSession() {
    console.log('🔑 Logging into Testpress web session (/login/)...');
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

    const authedCookies = Object.entries(cookieMap).map(([k, v]) => `${k}=${v}`).join('; ');
    const finalCsrf = cookieMap['csrftoken'];

    if (!cookieMap['sessionid']) {
        throw new Error('Failed to obtain authenticated sessionid');
    }

    console.log('✅ Web login successful.');
    return { authedCookies, finalCsrf };
}

function loadTargetIds() {
    const filePath = 'C:/Users/mahes/.gemini/antigravity/brain/389dca10-7c70-46fe-81ca-f21262ff9088/.system_generated/steps/32413/output.txt';
    const content = fs.readFileSync(filePath, 'utf8');
    const regex = /- ID:\s*(\d+)\s*\|\s*Title:\s*"Question Paper Title 1"\s*\|\s*Q count:\s*0/g;
    const ids = [];
    let m;
    while ((m = regex.exec(content)) !== null) {
        ids.push(parseInt(m[1], 10));
    }
    return ids;
}

async function runBatchDelete() {
    const ids = loadTargetIds();
    console.log(`📋 Found ${ids.length} verified empty set IDs to delete.`);

    if (ids.length === 0) {
        console.log('No IDs found to delete.');
        return;
    }

    const { authedCookies, finalCsrf } = await getWebSession();

    console.log(`🗑️ Deleting ${ids.length} empty sets on Testpress...`);
    let deletedCount = 0;
    let alreadyGoneCount = 0;
    let failedCount = 0;

    for (let i = 0; i < ids.length; i++) {
        const setId = ids[i];
        const delUrl = `${TESTPRESS_BASE_URL}/set/${setId}/delete/`;

        const delParams = new URLSearchParams();
        delParams.append('csrfmiddlewaretoken', finalCsrf);

        try {
            const res = await fetch(delUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Referer': delUrl,
                    'Cookie': authedCookies
                },
                body: delParams.toString(),
                redirect: 'manual'
            });

            if (res.status === 302 || res.status === 200 || res.status === 204) {
                deletedCount++;
            } else if (res.status === 404) {
                alreadyGoneCount++;
            } else {
                console.warn(`  ⚠️ Set ${setId} returned HTTP ${res.status}`);
                failedCount++;
            }
        } catch (err) {
            console.error(`  ❌ Error on Set ${setId}:`, err.message);
            failedCount++;
        }

        if ((i + 1) % 50 === 0 || i + 1 === ids.length) {
            console.log(`⏳ Progress: ${i + 1}/${ids.length} (Deleted: ${deletedCount}, Already Gone: ${alreadyGoneCount}, Failed: ${failedCount})`);
        }

        // Tiny throttle of 50ms between requests
        await new Promise(r => setTimeout(r, 50));
    }

    console.log(`\n🎉 Finished deleting empty "Question Paper Title 1" sets!`);
    console.log(`- Total Deleted: ${deletedCount}`);
    console.log(`- Already Gone: ${alreadyGoneCount}`);
    console.log(`- Failed: ${failedCount}`);
}

runBatchDelete().catch(console.error);
