require('dotenv').config({ path: '.env.local' });
require('dotenv').config({ path: '.env' });
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient({
    datasources: {
        db: {
            url: process.env.DATABASE_URL || 'postgresql://postgres.xalbtjoykovnlbjeddtv:beTheBest12321@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true'
        }
    }
});

const TESTPRESS_BASE_URL = process.env.TESTPRESS_BASE_URL || 'https://thapovaninstitute.testpress.in';
const TESTPRESS_USERNAME = process.env.TESTPRESS_USERNAME;
const TESTPRESS_PASSWORD = process.env.TESTPRESS_PASSWORD;

const SET_ID = 2492; // "509 GT (1000 Qns)" on Testpress
const TARGET_FOLDER_ID = 3818; // "509 GT (1000 Qns)" on LMS
const INSTITUTE_ID = 10n;
const SUBJECT_ID = 4; // Geotech (parent: Civil)

async function getAuthHeaders() {
    // Try JWT first
    try {
        const loginUrl = `${TESTPRESS_BASE_URL}/api/v2.5/auth-token/`;
        const res = await fetch(loginUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: TESTPRESS_USERNAME, password: TESTPRESS_PASSWORD })
        });
        if (res.ok) {
            const data = await res.json();
            console.log('🔑 JWT token obtained successfully.');
            return { 'Authorization': `JWT ${data.token}` };
        }
        console.log(`JWT auth returned HTTP ${res.status}, falling back to web session login...`);
    } catch (err) {
        console.log('JWT auth failed, falling back to web session login...', err.message);
    }

    // Web session fallback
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
    if (!cookieMap['sessionid']) {
        throw new Error('Failed to obtain authenticated sessionid');
    }

    console.log('✅ Web login successful.');
    return { 'Cookie': authedCookies };
}

async function fetchAllSetQuestions(headers) {
    let url = `${TESTPRESS_BASE_URL}/api/v2.5/admin/question_sets/${SET_ID}/questions/?page=1&page_size=100`;
    const allQuestions = [];
    let pageNum = 1;

    while (url) {
        console.log(`📥 Fetching page ${pageNum} (${url})...`);
        const res = await fetch(url, { headers });
        if (!res.ok) throw new Error(`Failed to fetch page ${pageNum}: ${res.status} ${res.statusText}`);
        const data = await res.json();
        const results = data.results || [];
        allQuestions.push(...results);
        console.log(`   Fetched ${results.length} questions (Total accumulated: ${allQuestions.length}/${data.count})`);
        url = data.next;
        pageNum++;
    }

    return allQuestions;
}

function cleanHtml(html) {
    if (!html) return '';
    return html.trim();
}

async function migrate() {
    console.log(`================================================================`);
    console.log(`🚀 Starting Migration from Testpress Set ${SET_ID} to LMS Folder ${TARGET_FOLDER_ID}`);
    console.log(`================================================================`);

    // Verify folder exists
    const targetFolder = await prisma.question_folders.findUnique({
        where: { id: TARGET_FOLDER_ID }
    });
    if (!targetFolder) {
        throw new Error(`Target folder ${TARGET_FOLDER_ID} does not exist in database!`);
    }
    console.log(`📁 Target folder: "${targetFolder.name}" (ID: ${targetFolder.id})`);

    // Check existing positions in folder 3818
    const existingItems = await prisma.question_folder_items.findMany({
        where: { folder_id: TARGET_FOLDER_ID },
        select: { position: true }
    });
    const existingPositions = new Set(existingItems.map(i => i.position));
    console.log(`ℹ️ Already imported in folder: ${existingPositions.size} questions`);

    // Fetch questions from Testpress
    const authHeaders = await getAuthHeaders();
    const tpQuestions = await fetchAllSetQuestions(authHeaders);
    console.log(`\n📦 Total questions fetched from Testpress: ${tpQuestions.length}`);

    const optionLabels = ['A', 'B', 'C', 'D', 'E', 'F'];
    let createdCount = 0;
    const startTime = Date.now();

    // Concurrency control for fast parallel batching
    const CONCURRENCY = 10;
    const pendingIndexes = [];
    for (let i = 0; i < tpQuestions.length; i++) {
        const position = i + 1;
        if (!existingPositions.has(position)) {
            pendingIndexes.push(i);
        }
    }

    console.log(`⚡ Questions to import: ${pendingIndexes.length} (Running with concurrency ${CONCURRENCY})...\n`);

    async function processQuestion(idx) {
        const position = idx + 1;
        const tpQ = tpQuestions[idx];
        const questionText = cleanHtml(tpQ.question_html);
        const explanationText = cleanHtml(tpQ.explanation_html);
        const answers = tpQ.answers || [];

        // 1. Create Question
        const question = await prisma.questions.create({
            data: {
                question_text: questionText,
                explanation: explanationText || null,
                subject_id: SUBJECT_ID,
                difficulty_level: 'medium',
                question_type: 'MCQ, Single Correct Question',
                institute_id: INSTITUTE_ID
            }
        });

        // 2. Create Options (batch insert)
        if (answers.length > 0) {
            const optionsData = answers.map((ans, optIdx) => ({
                question_id: question.id,
                option_label: optionLabels[optIdx] || String(optIdx + 1),
                option_text: cleanHtml(ans.text_html),
                is_correct: Boolean(ans.is_correct),
                option_order: optIdx + 1,
                institute_id: INSTITUTE_ID
            }));
            await prisma.question_options.createMany({
                data: optionsData
            });
        }

        // 3. Link into Folder
        await prisma.question_folder_items.create({
            data: {
                folder_id: TARGET_FOLDER_ID,
                question_id: question.id,
                position: position,
                institute_id: INSTITUTE_ID
            }
        });

        createdCount++;
        if (createdCount % 50 === 0 || createdCount === pendingIndexes.length) {
            const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
            const rate = (createdCount / (Date.now() - startTime) * 1000).toFixed(1);
            console.log(`⏳ Progress: ${createdCount}/${pendingIndexes.length} imported (${(createdCount / pendingIndexes.length * 100).toFixed(1)}%) | Elapsed: ${elapsed}s | Rate: ${rate} q/s`);
        }
    }

    // Process in batches of CONCURRENCY
    for (let i = 0; i < pendingIndexes.length; i += CONCURRENCY) {
        const batch = pendingIndexes.slice(i, i + CONCURRENCY);
        await Promise.all(batch.map(idx => processQuestion(idx)));
    }

    const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);
    const finalCount = await prisma.question_folder_items.count({
        where: { folder_id: TARGET_FOLDER_ID }
    });

    console.log(`\n================================================================`);
    console.log(`🎉 Migration Completed in ${durationSec}s!`);
    console.log(`📁 Total questions in LMS Folder ${TARGET_FOLDER_ID}: ${finalCount}/1000`);
    console.log(`================================================================`);
}

migrate()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
