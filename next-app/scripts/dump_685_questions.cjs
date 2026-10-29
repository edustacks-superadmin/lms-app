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

const FOLDER_ID = 685; // AE CE 2024 (Oct)

async function main() {
    console.log(`Dumping questions for Folder ${FOLDER_ID}...`);
    const items = await prisma.question_folder_items.findMany({
        where: { folder_id: FOLDER_ID },
        orderBy: { position: 'asc' },
        include: {
            questions: {
                include: {
                    subjects: true,
                    question_options: {
                        orderBy: { option_order: 'asc' },
                        select: { option_label: true, option_text: true }
                    }
                }
            }
        }
    });

    console.log(`Found ${items.length} items in Folder ${FOLDER_ID}.`);

    const currentSubjects = {};
    items.forEach(it => {
        const sName = it.questions?.subjects?.name || 'No Subject';
        currentSubjects[sName] = (currentSubjects[sName] || 0) + 1;
    });
    console.log('Current tags before classification:');
    console.table(Object.entries(currentSubjects).sort((a,b) => b[1] - a[1]));

    const list = items.map((it, idx) => {
        const qText = (it.questions?.question_text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        const opts = (it.questions?.question_options || []).map(o => {
            const txt = (o.option_text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            return `${o.option_label}: ${txt}`;
        });

        return {
            position: idx + 1,
            question_id: it.question_id,
            question_text: qText,
            options: opts
        };
    });

    fs.writeFileSync('scripts/folder_685_questions.json', JSON.stringify(list, null, 2));
    console.log(`Saved ${list.length} questions to scripts/folder_685_questions.json`);
}

main().catch(console.error).finally(() => prisma.$disconnect());
