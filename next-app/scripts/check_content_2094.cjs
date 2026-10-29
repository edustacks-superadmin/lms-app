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
    const contents = await prisma.chapter_contents.findMany({
        where: {
            title: { contains: 'EBooklet', mode: 'insensitive' }
        },
        select: { id: true, title: true, type: true, url: true, description: true }
    });
    console.log('EBooklet contents:', contents);
}

main().catch(console.error).finally(() => prisma.$disconnect());
