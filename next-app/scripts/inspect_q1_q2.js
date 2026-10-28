const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function inspectQ1Q2() {
  const eq = await prisma.exam_questions.findMany({
    where: { exam_id: 1543 },
    orderBy: { order: 'asc' },
    take: 2,
    select: { question_id: true, order: true }
  });

  const questionIds = eq.map(e => e.question_id);
  console.log('Question IDs for Exam 1543 #1 and #2:', questionIds);

  for (const qid of questionIds) {
    const question = await prisma.questions.findUnique({
      where: { id: qid }
    });
    const options = await prisma.question_options.findMany({
      where: { question_id: qid },
      orderBy: { option_label: 'asc' }
    });

    console.log(`\n========================================`);
    console.log(`QUESTION ID ${qid}: ${question.question_text}`);
    console.log(`========================================`);
    options.forEach(opt => {
      console.log(`--- Option (${opt.option_label}) ID ${opt.id} ---`);
      console.log(`RAW JSON: ${JSON.stringify(opt.option_text)}`);
    });
  }

  await prisma.$disconnect();
}

inspectQ1Q2();
