const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function inspectSample() {
  const unassignedId = 1544;
  const assignedId = 1543;

  for (const id of [unassignedId, assignedId]) {
    const exam = await prisma.exams.findUnique({ where: { id } });
    const eqCount = await prisma.exam_questions.count({ where: { exam_id: id } });
    const esCount = await prisma.exam_sections.count({ where: { exam_id: id } });
    const etCount = await prisma.exam_tags.count({ where: { exam_id: id } });
    const eaCount = await prisma.exam_attempts.count({ where: { exam_id: id } });
    const sessCount = await prisma.exam_sessions.count({ where: { exam_id: id } });
    const ccCount = await prisma.chapter_contents.count({ where: { exam_id: id } });
    const ceCount = await prisma.course_exams.count({ where: { exam_id: id } });

    console.log(`\n=== Exam ${id} (${exam ? exam.title : 'NOT FOUND'}) ===`);
    console.log(`course_id: ${exam ? exam.course_id : 'N/A'}`);
    console.log(`exam_questions: ${eqCount}`);
    console.log(`exam_sections: ${esCount}`);
    console.log(`exam_tags: ${etCount}`);
    console.log(`exam_attempts: ${eaCount}`);
    console.log(`exam_sessions: ${sessCount}`);
    console.log(`chapter_contents: ${ccCount}`);
    console.log(`course_exams: ${ceCount}`);
  }

  // Check if questions are shared or distinct
  const uQuestions = await prisma.exam_questions.findMany({
    where: { exam_id: unassignedId },
    select: { question_id: true }
  });
  const aQuestions = await prisma.exam_questions.findMany({
    where: { exam_id: assignedId },
    select: { question_id: true }
  });

  const uSet = new Set(uQuestions.map(q => q.question_id));
  const aSet = new Set(aQuestions.map(q => q.question_id));
  let common = 0;
  for (const qid of uSet) {
    if (aSet.has(qid)) common++;
  }
  console.log(`\nQuestions in Unassigned (1544): ${uSet.size}`);
  console.log(`Questions in Assigned (1543): ${aSet.size}`);
  console.log(`Common Questions: ${common}`);

  await prisma.$disconnect();
}

inspectSample();
