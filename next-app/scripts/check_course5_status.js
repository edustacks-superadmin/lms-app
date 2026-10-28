const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function checkCourse5Status() {
  const chapters = await prisma.chapters.findMany({
    where: { course_id: 5 },
    orderBy: { id: 'asc' },
    include: {
      chapter_contents: {
        where: { exam_id: { not: null } },
        select: { exam_id: true }
      }
    }
  });

  let grandTotal = 0;
  let grandWithExpl = 0;
  let incompleteChapters = [];

  for (const ch of chapters) {
    const examIds = ch.chapter_contents.map(c => c.exam_id).filter(Boolean);
    if (examIds.length === 0) continue;

    const eq = await prisma.exam_questions.findMany({
      where: { exam_id: { in: examIds } },
      select: { question_id: true }
    });
    const qIds = Array.from(new Set(eq.map(e => e.question_id).filter(Boolean)));
    if (qIds.length === 0) continue;

    const withExpl = await prisma.questions.count({
      where: {
        id: { in: qIds },
        explanation: { not: null, gt: '' }
      }
    });

    const total = qIds.length;
    const missing = total - withExpl;
    grandTotal += total;
    grandWithExpl += withExpl;

    if (missing > 0) {
      incompleteChapters.push({
        id: ch.id,
        name: ch.title,
        total,
        withExpl,
        missing,
        pct: ((withExpl / total) * 100).toFixed(1) + '%'
      });
    }
  }

  console.log(`\n======================================================`);
  console.log(`COURSE 5 EXPLANATION STATUS SUMMARY`);
  console.log(`Overall: ${grandWithExpl} / ${grandTotal} (${((grandWithExpl/grandTotal)*100).toFixed(1)}%) Complete`);
  console.log(`Remaining Missing: ${grandTotal - grandWithExpl}`);
  console.log(`======================================================\n`);

  if (incompleteChapters.length === 0) {
    console.log('🎉 100% COMPLETE! All questions in Course 5 have explanations!');
  } else {
    console.log('Remaining Incomplete Chapters:');
    console.table(incompleteChapters);
  }

  await prisma.$disconnect();
}

checkCourse5Status();
