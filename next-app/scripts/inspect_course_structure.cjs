require('dotenv').config({ path: '.env.local' });
require('dotenv').config({ path: '.env' });
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL || 'postgresql://postgres.xalbtjoykovnlbjeddtv:beTheBest12321@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true' } }
});

async function main() {
  const courses = await prisma.courses.findMany({
    where: { institute_id: 10n },
    select: { id: true, title: true, category: true, is_public: true, description: true, image: true },
    orderBy: { id: 'desc' },
    take: 10
  });
  console.log('Recent courses for institute 10:');
  console.table(courses.map(c => ({ id: Number(c.id), title: c.title, category: c.category })));

  // Check one test series course if exists, to see its chapters structure
  const appscCourses = await prisma.courses.findMany({
    where: { 
      institute_id: 10n,
      title: { contains: 'APPSC', mode: 'insensitive' }
    },
    select: { id: true, title: true, category: true, is_public: true },
    orderBy: { id: 'asc' }
  });

  console.log(`Found ${appscCourses.length} APPSC courses:`);
  for (const c of appscCourses) {
    console.log(`\n========================================`);
    console.log(`Course [ID: ${c.id}] "${c.title}" (Category: ${c.category})`);
    console.log(`========================================`);
    const allCh = await prisma.chapters.findMany({
      where: { course_id: c.id },
      orderBy: { order: 'asc' },
      include: {
        chapter_contents: {
          select: { id: true, title: true, type: true }
        }
      }
    });

    const roots = allCh.filter(ch => ch.parent_id === null);
    roots.forEach(r => {
      console.log(`📁 [Root Ch ID: ${r.id}, order: ${r.order}] ${r.name}`);
      r.chapter_contents.forEach(cnt => console.log(`     📄 [${cnt.type}] ${cnt.title} (ID: ${cnt.id})`));
      const subs = allCh.filter(ch => ch.parent_id === r.id);
      subs.forEach(s => {
        console.log(`   📂 [Sub Ch ID: ${s.id}, order: ${s.order}] ${s.name}`);
        s.chapter_contents.forEach(cnt => console.log(`        📄 [${cnt.type}] ${cnt.title} (ID: ${cnt.id})`));
      });
    });
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
