const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const isExecute = process.argv.includes('--execute');
  console.log(`\n======================================================`);
  console.log(`BULK DELETION AUDIT: Duplicate Unassigned Course 5 Exams`);
  console.log(`Mode: ${isExecute ? ' EXECUTE (LIVE DELETION)' : ' DRY-RUN (NO CHANGES MADE)'}`);
  console.log(`======================================================\n`);

  // 1. Get Course 5 assigned exams
  const course5Contents = await prisma.chapter_contents.findMany({
    where: {
      exam_id: { not: null },
      chapters: { course_id: 5 }
    },
    select: { exam_id: true }
  });

  const course5Direct = await prisma.exams.findMany({
    where: { course_id: 5 },
    select: { id: true }
  });

  const course5CourseExams = await prisma.course_exams.findMany({
    where: { course_id: 5 },
    select: { exam_id: true }
  });

  const assignedExamIds = new Set([
    ...course5Contents.map(c => c.exam_id).filter(Boolean),
    ...course5Direct.map(e => e.id),
    ...course5CourseExams.map(ce => ce.exam_id).filter(Boolean)
  ]);

  console.log(`Found ${assignedExamIds.size} exams currently assigned to Course 5.`);

  // Get titles of all Course 5 assigned exams
  const assignedExams = await prisma.exams.findMany({
    where: { id: { in: Array.from(assignedExamIds) } },
    select: { id: true, title: true }
  });

  const assignedTitles = new Set(assignedExams.map(e => e.title.trim().toLowerCase()));

  // 2. Find all completely unassigned exams in the database
  const allExams = await prisma.exams.findMany({
    where: { course_id: null },
    include: {
      chapter_contents: { select: { id: true } },
      course_exams: { select: { id: true } },
      exam_attempts: { select: { id: true } }
    }
  });

  // Filter for unassigned duplicates matching Course 5 titles
  const duplicateCandidates = allExams.filter(e => {
    const isUnassigned = e.chapter_contents.length === 0 && e.course_exams.length === 0;
    const matchesCourse5 = assignedTitles.has(e.title.trim().toLowerCase());
    const isNotSelf = !assignedExamIds.has(e.id);
    return isUnassigned && matchesCourse5 && isNotSelf;
  });

  console.log(`Found ${duplicateCandidates.length} unassigned exams sharing titles with Course 5.`);

  // Separate safe candidates (0 attempts) from any with attempts
  const safeToDelete = duplicateCandidates.filter(e => e.exam_attempts.length === 0);
  const withAttempts = duplicateCandidates.filter(e => e.exam_attempts.length > 0);

  console.log(`- Safe to delete (0 attempts, 0 course links): ${safeToDelete.length}`);
  if (withAttempts.length > 0) {
    console.log(`-  Exams with student attempts (WILL NOT BE DELETED): ${withAttempts.length}`);
  }

  if (!isExecute) {
    console.log(`\nSample of safe candidates to be removed:`);
    safeToDelete.slice(0, 15).forEach(e => {
      console.log(`  - Exam ID ${e.id}: "${e.title}"`);
    });
    console.log(`  ... and ${Math.max(0, safeToDelete.length - 15)} more.`);
    console.log(`\nTo run the actual deletion, run: node scripts/bulk_delete_unassigned_duplicates.js --execute`);
    return;
  }

  // Live execution
  console.log(`\nExecuting deletion of ${safeToDelete.length} unassigned duplicate exams in batches...`);
  let deletedCount = 0;
  let deletedMappingsCount = 0;

  for (const exam of safeToDelete) {
    try {
      await prisma.$transaction(async (tx) => {
        const eq = await tx.exam_questions.deleteMany({ where: { exam_id: exam.id } });
        await tx.exam_sections.deleteMany({ where: { exam_id: exam.id } });
        await tx.exam_tags.deleteMany({ where: { exam_id: exam.id } });
        await tx.exam_sessions.deleteMany({ where: { exam_id: exam.id } });
        await tx.exams.delete({ where: { id: exam.id } });
        deletedMappingsCount += eq.count;
      });
      deletedCount++;
      if (deletedCount % 50 === 0 || deletedCount === safeToDelete.length) {
        console.log(`Progress: ${deletedCount}/${safeToDelete.length} exams deleted.`);
      }
    } catch (err) {
      console.error(`Error deleting exam ${exam.id} (${exam.title}):`, err.message);
    }
  }

  console.log(`\n Successfully deleted ${deletedCount} duplicate unassigned exams.`);
  console.log(`Removed ${deletedMappingsCount} orphaned exam_question mappings.`);
}

main()
  .catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
