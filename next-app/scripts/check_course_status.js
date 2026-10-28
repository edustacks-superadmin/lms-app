const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function run() {
  const getArg = (flag) => {
    const idx = process.argv.indexOf(flag);
    return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : null;
  };

  const courseId = parseInt(getArg('--course') || '5', 10);

  const course = await prisma.courses.findUnique({
    where: { id: courseId },
    select: { id: true, title: true }
  });

  if (!course) {
    console.error(`Course ID ${courseId} not found.`);
    return;
  }

  const chapters = await prisma.chapters.findMany({
    where: { course_id: courseId },
    orderBy: { order: 'asc' },
    include: {
      chapter_contents: true
    }
  });

  console.log(`=== STATUS FOR COURSE ${courseId}: "${course.title}" ===`);
  console.log(`Total Chapters: ${chapters.length}\n`);

  let grandTotal = 0;
  let grandMissing = 0;
  const missingChapters = [];

  for (const ch of chapters) {
    const examMap = {};
    for (const c of ch.chapter_contents) {
      if (c.exam_id) examMap[c.exam_id] = true;
    }
    const examIds = Object.keys(examMap).map(Number);
    const eqList = await prisma.exam_questions.findMany({
      where: { exam_id: { in: examIds } },
      select: { question_id: true }
    });
    const qIds = Array.from(new Set(eqList.map(eq => eq.question_id).filter(Boolean)));

    let missing = 0;
    if (qIds.length > 0) {
      const qs = await prisma.questions.findMany({
        where: {
          id: { in: qIds },
          OR: [
            { explanation: null },
            { explanation: '' }
          ]
        },
        select: { id: true }
      });
      missing = qs.length;
    }
    grandTotal += qIds.length;
    grandMissing += missing;
    const completed = qIds.length - missing;
    const pct = qIds.length > 0 ? ((completed / qIds.length) * 100).toFixed(1) : 0;
    console.log(`Ch ${ch.order}: [ID: ${ch.id}] "${ch.name}" -> Total: ${qIds.length}, Missing: ${missing}, Done: ${completed} (${pct}%)`);

    if (missing > 0) {
      missingChapters.push({ id: ch.id, order: ch.order, name: ch.name, missing, total: qIds.length });
    }
  }

  const grandCompleted = grandTotal - grandMissing;
  const grandPct = grandTotal > 0 ? ((grandCompleted / grandTotal) * 100).toFixed(1) : 0;
  console.log(`\n=======================================================`);
  console.log(`OVERALL: Total Questions: ${grandTotal} | Done: ${grandCompleted} (${grandPct}%) | Missing: ${grandMissing}`);
  console.log(`Chapters with missing explanations: ${missingChapters.length}`);

  await prisma.$disconnect();
}

run().catch(console.error);
