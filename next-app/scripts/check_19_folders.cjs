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

const FOLDER_IDS = [1186, 1188, 1187, 1190, 1191, 1196, 1192, 1185, 1193, 1195, 1194, 1521, 1045, 1289, 1288, 685, 715, 3817, 3819];

async function main() {
    const folders = await prisma.question_folders.findMany({
        where: { id: { in: FOLDER_IDS } },
        select: { id: true, name: true, _count: { select: { question_folder_items: true } } }
    });

    console.log('The 19 Folders:');
    folders.forEach(f => {
        console.log(`- Folder ID ${f.id.toString().padEnd(5)}: ${f.name.padEnd(40)} (${f._count.question_folder_items} Qs)`);
    });

    // Check distinct subjects across all 19 folders
    const items = await prisma.question_folder_items.findMany({
        where: { folder_id: { in: FOLDER_IDS } },
        include: {
            questions: {
                select: {
                    subject_id: true,
                    subjects: {
                        select: { id: true, name: true, parent_id: true, subjects: { select: { id: true, name: true } } }
                    }
                }
            }
        }
    });

    const subjectStats = {};
    for (const it of items) {
        const sName = it.questions?.subjects?.name || 'No Subject';
        const pName = it.questions?.subjects?.subjects?.name || 'No Parent';
        const key = `${pName} -> ${sName}`;
        subjectStats[key] = (subjectStats[key] || 0) + 1;
    }

    console.log(`\nTotal items across 19 folders: ${items.length}`);
    console.log('\nCurrent Subject Breakdown:');
    console.table(Object.entries(subjectStats).sort((a,b) => b[1] - a[1]));
}

main().catch(console.error).finally(() => prisma.$disconnect());
