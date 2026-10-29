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

const FOLDER_ID = 685;
const CLASSIFIED_PATH = 'D:/dev/LMS APP/Temporary files/classified_685.json';

async function main() {
    console.log(`Loading classifications from ${CLASSIFIED_PATH}...`);
    const classifications = JSON.parse(fs.readFileSync(CLASSIFIED_PATH, 'utf-8'));
    console.log(`Found ${classifications.length} classified items.`);

    // Update questions subject_id in DB
    let updatedCount = 0;
    for (const item of classifications) {
        if (!item.question_id || !item.chapter_id) continue;
        await prisma.questions.update({
            where: { id: item.question_id },
            data: { subject_id: item.chapter_id }
        });
        updatedCount++;
    }
    console.log(`Updated subject_id for ${updatedCount} questions in DB.`);

    // Also update question_folder_items.position to 1..200 if they were all 0
    const folderItems = await prisma.question_folder_items.findMany({
        where: { folder_id: FOLDER_ID },
        orderBy: { id: 'asc' }
    });

    const needPositionUpdate = folderItems.some(it => it.position === 0 || it.position === null);
    if (needPositionUpdate) {
        console.log(`Assigning sequential positions 1 to ${folderItems.length} for Folder ${FOLDER_ID}...`);
        for (let i = 0; i < folderItems.length; i++) {
            await prisma.question_folder_items.update({
                where: { id: folderItems[i].id },
                data: { position: i + 1 }
            });
        }
        console.log(`Sequential positions set successfully.`);
    }

    // Now verify the distribution across Parent Units and Child Chapters
    const updatedItems = await prisma.question_folder_items.findMany({
        where: { folder_id: FOLDER_ID },
        orderBy: { position: 'asc' },
        include: {
            questions: {
                include: {
                    subjects: {
                        include: {
                            subjects: true // parent unit
                        }
                    }
                }
            }
        }
    });

    const parentUnitCounts = {};
    const childChapterCounts = {};

    updatedItems.forEach(it => {
        const childName = it.questions?.subjects?.name || 'Unassigned';
        const parentName = it.questions?.subjects?.subjects?.name || 'No Parent Unit';

        parentUnitCounts[parentName] = (parentUnitCounts[parentName] || 0) + 1;
        childChapterCounts[childName] = (childChapterCounts[childName] || 0) + 1;
    });

    console.log('\n======================================================');
    console.log('FOLDER 685 (AE CE 2024 Oct) - PARENT UNIT DISTRIBUTION:');
    console.log('======================================================');
    console.table(
        Object.entries(parentUnitCounts)
            .sort((a, b) => b[1] - a[1])
            .map(([unit, count]) => ({ 'Parent Unit': unit, 'MCQs': count }))
    );

    console.log('\nTop 15 Child Chapters in Folder 685:');
    console.table(
        Object.entries(childChapterCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 15)
            .map(([chapter, count]) => ({ 'Child Chapter': chapter, 'MCQs': count }))
    );

    console.log('\nSample Spot-Checks:');
    const samples = [1, 25, 50, 75, 100, 125, 150, 175, 200];
    samples.forEach(pos => {
        const it = updatedItems[pos - 1];
        if (it) {
            const qSnippet = (it.questions?.question_text || '').replace(/<[^>]+>/g, ' ').slice(0, 70);
            const child = it.questions?.subjects?.name;
            const parent = it.questions?.subjects?.subjects?.name;
            console.log(`Q${pos} (ID ${it.question_id}): "${qSnippet}..." -> [${parent}] > [${child}]`);
        }
    });
}

main().catch(console.error).finally(() => prisma.$disconnect());
