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
    const civilChildren = await prisma.subjects.findMany({
        where: {
            OR: [
                { id: 14 },
                { parent_id: 14 }
            ]
        },
        select: { id: true, name: true, parent_id: true }
    });
    console.log('Civil and children:', civilChildren);
}

main().catch(console.error).finally(() => prisma.$disconnect());
