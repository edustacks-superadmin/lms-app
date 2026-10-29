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

const ALL_19_FOLDERS = [1186, 1188, 1187, 1190, 1191, 1196, 1192, 1185, 1193, 1195, 1194, 1521, 1045, 1289, 1288, 685, 715, 3817, 3819];

async function main() {
    console.log(`Verifying ${ALL_19_FOLDERS.length} folders in Course 257...`);

    const items = await prisma.question_folder_items.findMany({
        where: { folder_id: { in: ALL_19_FOLDERS } },
        include: {
            questions: {
                include: {
                    subjects: {
                        include: {
                            subjects: true
                        }
                    }
                }
            }
        }
    });

    console.log(`Total questions across 19 folders: ${items.length}`);

    let unassignedSubject = 0;
    let unassignedParent = 0;
    const parentCounts = {};
    const foldersSummary = {};

    items.forEach(it => {
        const fid = it.folder_id;
        foldersSummary[fid] = (foldersSummary[fid] || 0) + 1;

        const sub = it.questions?.subjects;
        if (!sub) {
            unassignedSubject++;
            return;
        }
        const parent = sub.subjects;
        if (!parent) {
            unassignedParent++;
            return;
        }

        parentCounts[parent.name] = (parentCounts[parent.name] || 0) + 1;
    });

    console.log(`Unassigned Subjects: ${unassignedSubject}`);
    console.log(`Unassigned Parent Units: ${unassignedParent}`);

    console.log('\n======================================================');
    console.log('GRAND TOTAL BREAKDOWN (3,800 MCQs ACROSS 10 UNITS):');
    console.log('======================================================');
    console.table(
        Object.entries(parentCounts)
            .sort((a, b) => b[1] - a[1])
            .map(([unit, count]) => ({ 'Parent Unit': unit, 'Total MCQs': count }))
    );

    console.log('\nFolder question counts:');
    console.table(
        Object.entries(foldersSummary).map(([f, c]) => ({ 'Folder ID': f, 'Count': c }))
    );
}

main().catch(console.error).finally(() => prisma.$disconnect());
