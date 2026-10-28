const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function findScreenshotQuestions() {
  const q1 = await prisma.questions.findFirst({
    where: { question_text: { contains: 'When the cement content and workability are kept constant' } },
    include: { question_options: { orderBy: { option_label: 'asc' } } }
  });

  const q2 = await prisma.questions.findFirst({
    where: { question_text: { contains: 'Admixtures which causes early setting' } },
    include: { question_options: { orderBy: { option_label: 'asc' } } }
  });

  for (const q of [q1, q2]) {
    if (!q) continue;
    console.log(`\n======================================================`);
    console.log(`QUESTION ${q.id}: ${q.question_text.slice(0, 80)}...`);
    for (const opt of q.question_options) {
      console.log(`  Option (${opt.option_label}) ID: ${opt.id}`);
      console.log(`  Raw Text: ${JSON.stringify(opt.option_text)}`);
    }
  }

  await prisma.$disconnect();
}

findScreenshotQuestions();
