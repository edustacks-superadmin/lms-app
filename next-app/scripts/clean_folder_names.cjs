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

async function main() {
    const folders = await prisma.question_folders.findMany({
        where: {
            OR: [
                { name: { contains: 'Mahi', mode: 'insensitive' } },
                { name: { contains: 'Hanif', mode: 'insensitive' } }
            ]
        }
    });

    console.log('--- Question Folders ---');
    folders.forEach(f => console.log(`Folder ID: ${f.id} | Original: "${f.name}"`));

    const exams = await prisma.exams.findMany({
        where: {
            OR: [
                { title: { contains: 'Mahi', mode: 'insensitive' } },
                { title: { contains: 'Hanif', mode: 'insensitive' } }
            ]
        }
    });
    console.log('\n--- Exams ---');
    exams.forEach(e => console.log(`Exam ID: ${e.id} | Original: "${e.title}"`));
}

main().catch(console.error).finally(() => prisma.$disconnect());
