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

const FOLDER_ID = 3818;
const INSTITUTE_ID = 10n;
const PARENT_ID = 4; // Geotech

async function main() {
    console.log('🚀 Setting up 10 subjects: "509 Unit 1" to "509 Unit 10"...');

    const subjectMap = {}; // unitNumber -> subjectId

    for (let u = 1; u <= 10; u++) {
        const name = `509 Unit ${u}`;
        let sub = await prisma.subjects.findFirst({
            where: {
                name: name,
                institute_id: INSTITUTE_ID
            }
        });

        if (!sub) {
            sub = await prisma.subjects.create({
                data: {
                    name: name,
                    parent_id: PARENT_ID,
                    institute_id: INSTITUTE_ID
                }
            });
            console.log(`✨ Created subject: "${sub.name}" (ID: ${sub.id})`);
        } else {
            console.log(`ℹ️ Subject already exists: "${sub.name}" (ID: ${sub.id})`);
        }

        subjectMap[u] = sub.id;
    }

    console.log('\n📦 Fetching folder items for folder', FOLDER_ID, '...');
    const items = await prisma.question_folder_items.findMany({
        where: { folder_id: FOLDER_ID },
        select: { position: true, question_id: true },
        orderBy: { position: 'asc' }
    });

    console.log(`Total folder items: ${items.length}`);

    // Group question IDs by unit number (1..10)
    const unitQuestionIds = {};
    for (let u = 1; u <= 10; u++) {
        unitQuestionIds[u] = [];
    }

    for (const item of items) {
        const unit = Math.ceil(item.position / 100);
        if (unit >= 1 && unit <= 10) {
            unitQuestionIds[unit].push(item.question_id);
        }
    }

    // Update each unit's questions in batch
    for (let u = 1; u <= 10; u++) {
        const qIds = unitQuestionIds[u];
        const subId = subjectMap[u];
        console.log(`🔄 Updating Unit ${u} (Subject ID ${subId}): ${qIds.length} questions...`);

        const res = await prisma.questions.updateMany({
            where: { id: { in: qIds } },
            data: { subject_id: subId }
        });

        console.log(`   ✅ Updated ${res.count} questions to "509 Unit ${u}".`);
    }

    console.log('\n🎉 All 10 units updated successfully!');
}

main()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
