require('dotenv').config({ path: '.env.local' });
require('dotenv').config({ path: '.env' });
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({
  datasources: {
    db: { url: process.env.DATABASE_URL || 'postgresql://postgres.xalbtjoykovnlbjeddtv:beTheBest12321@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true' }
  }
});

async function main() {
  const items = await prisma.question_folder_items.findMany({
    where: { folder_id: 1187 },
    include: {
      questions: {
        include: {
          subjects: {
            include: { subjects: true }
          }
        }
      }
    }
  });

  console.log('Folder 1187 has', items.length, 'questions.');
  const unit1Questions = items.filter(it => it.questions?.subjects?.subjects?.name?.includes('Building Materials'));
  console.log('Folder 1187 has', unit1Questions.length, 'questions in Unit I.');
  const chapterCounts = {};
  unit1Questions.forEach(it => {
    const ch = it.questions?.subjects?.name;
    chapterCounts[ch] = (chapterCounts[ch] || 0) + 1;
  });
  console.log('Chapters in Unit I for Folder 1187:');
  console.table(chapterCounts);
}

main().catch(console.error).finally(() => prisma.$disconnect());
