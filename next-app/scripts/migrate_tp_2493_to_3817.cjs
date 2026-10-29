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

const TESTPRESS_BASE_URL = process.env.TESTPRESS_BASE_URL;
const TESTPRESS_USERNAME = process.env.TESTPRESS_USERNAME;
const TESTPRESS_PASSWORD = process.env.TESTPRESS_PASSWORD;

const SET_ID = 2493; // "AE 398 PYQ" on Testpress
const TARGET_FOLDER_ID = 3817; // "TNPSC AE 2026 PYQs" on LMS
const INSTITUTE_ID = 10n;

async function getTestpressToken() {
    const loginUrl = `${TESTPRESS_BASE_URL}/api/v2.5/auth-token/`;
    console.log(`🔐 Authenticating with Testpress at ${loginUrl}...`);
    const response = await fetch(loginUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: TESTPRESS_USERNAME, password: TESTPRESS_PASSWORD })
    });
    if (!response.ok) throw new Error(`Auth failed: ${response.status} ${response.statusText}`);
    const data = await response.json();
    return data.token;
}

async function fetchAllSetQuestions(token) {
    let url = `${TESTPRESS_BASE_URL}/api/v2.5/admin/question_sets/${SET_ID}/questions/?page=1&page_size=100`;
    const allQuestions = [];

    while (url) {
        console.log(`📥 Fetching: ${url}...`);
        const res = await fetch(url, { headers: { 'Authorization': `JWT ${token}` } });
        if (!res.ok) throw new Error(`Failed to fetch questions: ${res.status}`);
        const data = await res.json();
        allQuestions.push(...(data.results || []));
        url = data.next;
    }

    return allQuestions;
}

function cleanHtml(html) {
    if (!html) return '';
    return html.trim();
}

async function migrate() {
    console.log(`🚀 Fast Migrating remaining questions from Testpress Set ${SET_ID} to LMS Folder ${TARGET_FOLDER_ID}...`);

    // Check existing positions in folder 3817
    const existingItems = await prisma.question_folder_items.findMany({
        where: { folder_id: TARGET_FOLDER_ID },
        select: { position: true }
    });
    const existingPositions = new Set(existingItems.map(i => i.position));
    console.log(`ℹ️ Already imported positions: ${existingPositions.size}/200`);

    // Fetch questions from Testpress
    const token = await getTestpressToken();
    const tpQuestions = await fetchAllSetQuestions(token);
    console.log(`📦 Total questions in set: ${tpQuestions.length}`);

    let createdCount = 0;
    const optionLabels = ['A', 'B', 'C', 'D', 'E', 'F'];

    for (let i = 0; i < tpQuestions.length; i++) {
        const position = i + 1;

        if (existingPositions.has(position)) {
            continue; // Skip already migrated
        }

        const tpQ = tpQuestions[i];
        const questionText = cleanHtml(tpQ.question_html);
        const explanationText = cleanHtml(tpQ.explanation_html);
        const answers = tpQ.answers || [];

        // Create Question
        const question = await prisma.questions.create({
            data: {
                question_text: questionText,
                explanation: explanationText || null,
                subject_id: 14, // Civil Engineering
                difficulty_level: 'medium',
                question_type: 'MCQ, Single Correct Question',
                institute_id: INSTITUTE_ID
            }
        });

        // Create Options
        for (let optIdx = 0; optIdx < answers.length; optIdx++) {
            const ans = answers[optIdx];
            await prisma.question_options.create({
                data: {
                    question_id: question.id,
                    option_label: optionLabels[optIdx] || String(optIdx + 1),
                    option_text: cleanHtml(ans.text_html),
                    is_correct: Boolean(ans.is_correct),
                    option_order: optIdx + 1,
                    institute_id: INSTITUTE_ID
                }
            });
        }

        // Link into Folder 3817
        await prisma.question_folder_items.create({
            data: {
                folder_id: TARGET_FOLDER_ID,
                question_id: question.id,
                position: position,
                institute_id: INSTITUTE_ID
            }
        });

        createdCount++;

        if (position % 20 === 0 || position === tpQuestions.length) {
            console.log(`⏳ Imported Q${position}/${tpQuestions.length} (New this batch: ${createdCount})`);
        }
    }

    const finalCount = await prisma.question_folder_items.count({
        where: { folder_id: TARGET_FOLDER_ID }
    });

    console.log(`\n🎉 Migration Complete! Total questions in Folder ${TARGET_FOLDER_ID}: ${finalCount}`);
}

migrate()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
