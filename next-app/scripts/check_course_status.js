const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function run() {
  const chapters = await prisma.chapters.findMany({
    where: { course_id: 6 },
    orderBy: { order: 'asc' },
    include: {
      chapter_contents: true
    }
  });

  console.log("=== COURSE 443 CHAPTER STATUS ===");
  let grandTotal = 0;
  let grandMissing = 0;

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
  }
  const grandCompleted = grandTotal - grandMissing;
  const grandPct = grandTotal > 0 ? ((grandCompleted / grandTotal) * 100).toFixed(1) : 0;
  console.log(`\nOVERALL: Total Questions: ${grandTotal} | Done: ${grandCompleted} (${grandPct}%) | Missing: ${grandMissing}`);
  await prisma.$disconnect();
}

run().catch(console.error);
