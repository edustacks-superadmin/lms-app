require('dotenv').config({ path: '.env.local' });
require('dotenv').config({ path: '.env' });
const { PrismaClient } = require('@prisma/client');
const fs = require('fs');

const prisma = new PrismaClient({
    datasources: {
        db: {
            url: process.env.DATABASE_URL || 'postgresql://postgres.xalbtjoykovnlbjeddtv:beTheBest12321@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true'
        }
    }
});

const FOLDER_ID = 3819;
const INSTITUTE_ID = 10n;
const SUBJECT_ID = 14; // Civil Engineering
const JSON_PATH = 'D:\\dev\\LMS APP\\Temporary files\\parsed_questions_398_092025.json';

async function main() {
    console.log(`================================================================`);
    console.log(`🚀 Starting Import of 398 PYQ into LMS Folder ${FOLDER_ID}...`);
    console.log(`================================================================`);

    if (!fs.existsSync(JSON_PATH)) {
        throw new Error(`JSON file not found at ${JSON_PATH}`);
    }

    const data = JSON.parse(fs.readFileSync(JSON_PATH, 'utf-8'));
    console.log(`📦 Loaded ${data.length} questions from JSON.`);

    // Verify folder exists
    const folder = await prisma.question_folders.findUnique({
        where: { id: FOLDER_ID }
    });
    if (!folder) throw new Error(`Folder ${FOLDER_ID} does not exist in DB!`);
    console.log(`📁 Target folder: "${folder.name}" (ID: ${folder.id})`);

    // Check existing positions
    const existing = await prisma.question_folder_items.findMany({
        where: { folder_id: FOLDER_ID },
        select: { position: true }
    });
    const existingPositions = new Set(existing.map(i => i.position));
    console.log(`ℹ️ Already in folder: ${existingPositions.size} questions`);

    const optionLabels = ['A', 'B', 'C', 'D'];
    let created = 0;

    for (const item of data) {
        const pos = item.q_number;
        if (existingPositions.has(pos)) continue;

        const qText = item.question ? `<p>${item.question.trim()}</p>` : '';
        const expText = item.explanation ? `<p>${item.explanation.trim()}</p>` : null;

        // 1. Create Question
        const qRecord = await prisma.questions.create({
            data: {
                question_text: qText,
                explanation: expText,
                subject_id: SUBJECT_ID,
                difficulty_level: 'medium',
                question_type: 'MCQ, Single Correct Question',
                institute_id: INSTITUTE_ID
            }
        });

        // 2. Create Options
        const optsData = optionLabels.map((lbl, idx) => {
            const optVal = item.options ? (item.options[lbl] || '') : '';
            return {
                question_id: qRecord.id,
                option_label: lbl,
                option_text: `<p>${optVal.trim()}</p>`,
                is_correct: (item.correct || '').toUpperCase() === lbl,
                option_order: idx + 1,
                institute_id: INSTITUTE_ID
            };
        });

        await prisma.question_options.createMany({
            data: optsData
        });

        // 3. Link to Folder Item
        await prisma.question_folder_items.create({
            data: {
                folder_id: FOLDER_ID,
                question_id: qRecord.id,
                position: pos,
                institute_id: INSTITUTE_ID
            }
        });

        created++;
        if (created % 25 === 0 || created === data.length) {
            console.log(`⏳ Imported Q${pos} (${created} new questions added)`);
        }
    }

    const finalCount = await prisma.question_folder_items.count({
        where: { folder_id: FOLDER_ID }
    });

    console.log(`\n================================================================`);
    console.log(`🎉 Import Complete! Total in Folder ${FOLDER_ID}: ${finalCount}/200 questions.`);
    console.log(`================================================================`);
}

main()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
