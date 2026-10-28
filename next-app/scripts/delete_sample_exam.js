const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function deleteSampleExam(targetExamId) {
  console.log(`Starting safe deletion for sample duplicate exam ID: ${targetExamId}...`);

  const exam = await prisma.exams.findUnique({
    where: { id: targetExamId }
  });

  if (!exam) {
    console.log(`Exam ${targetExamId} does not exist.`);
    return;
  }

  // Safety assertions: must NOT be linked to courses or have student attempts
  const chapterContentsCount = await prisma.chapter_contents.count({ where: { exam_id: targetExamId } });
  const courseExamsCount = await prisma.course_exams.count({ where: { exam_id: targetExamId } });
  const attemptsCount = await prisma.exam_attempts.count({ where: { exam_id: targetExamId } });

  console.log(`Exam details: "${exam.title}" (ID: ${exam.id})`);
  console.log(`- chapter_contents: ${chapterContentsCount}`);
  console.log(`- course_exams: ${courseExamsCount}`);
  console.log(`- exam_attempts: ${attemptsCount}`);

  if (chapterContentsCount > 0 || courseExamsCount > 0 || exam.course_id !== null) {
    throw new Error(`ABORT: Exam ${targetExamId} is assigned to a course! Deletion cancelled.`);
  }

  if (attemptsCount > 0) {
    throw new Error(`ABORT: Exam ${targetExamId} has student attempts! Deletion cancelled.`);
  }

  // Execute deletion in a transaction
  const result = await prisma.$transaction(async (tx) => {
    // 1. Delete junction mappings
    const deletedQuestions = await tx.exam_questions.deleteMany({ where: { exam_id: targetExamId } });
    const deletedSections = await tx.exam_sections.deleteMany({ where: { exam_id: targetExamId } });
    const deletedTags = await tx.exam_tags.deleteMany({ where: { exam_id: targetExamId } });
    const deletedSessions = await tx.exam_sessions.deleteMany({ where: { exam_id: targetExamId } });

    // 2. Delete exam record
    const deletedExam = await tx.exams.delete({ where: { id: targetExamId } });

    return {
      deletedExam,
      deletedQuestions: deletedQuestions.count,
      deletedSections: deletedSections.count,
      deletedTags: deletedTags.count,
      deletedSessions: deletedSessions.count,
    };
  });

  console.log(`\n Successfully deleted exam ID ${targetExamId} ("${result.deletedExam.title}"):`);
  console.log(`- Removed ${result.deletedQuestions} exam_question mappings`);
  console.log(`- Removed ${result.deletedSections} exam_sections`);
  console.log(`- Removed ${result.deletedTags} exam_tags`);
  console.log(`- Removed ${result.deletedSessions} exam_sessions`);
  console.log(`- Exam row deleted from exams table.`);

  // Verify that the assigned counterpart is intact
  const counterpart = await prisma.exams.findFirst({
    where: {
      title: exam.title,
      id: { not: targetExamId }
    },
    include: {
      chapter_contents: true
    }
  });

  if (counterpart) {
    const qCount = await prisma.exam_questions.count({ where: { exam_id: counterpart.id } });
    console.log(`\nVerified assigned counterpart exam:`);
    console.log(`- ID: ${counterpart.id}`);
    console.log(`- Title: "${counterpart.title}"`);
    console.log(`- Assigned chapter_contents count: ${counterpart.chapter_contents.length}`);
    console.log(`- Intact questions in exam: ${qCount}`);
  }
}

// Target exam: 1544 ("UNIT-1 PYQs (Degree Std)")
const examIdArg = process.argv[2] ? parseInt(process.argv[2], 10) : 1544;

deleteSampleExam(examIdArg)
  .catch((err) => {
    console.error('Error during deletion:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
