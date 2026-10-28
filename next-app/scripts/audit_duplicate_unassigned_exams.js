const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function findDuplicateExams() {
    console.log("🔍 Auditing Course 5 exams and unassigned duplicate exams...\n");

    // 1. Get all chapters of Course 5
    const course5Chapters = await prisma.chapters.findMany({
        where: { course_id: 5 },
        include: {
            chapter_contents: {
                where: { exam_id: { not: null } }
            }
        }
    });

    const chapterExamIds = new Set();
    const chapterExamTitles = new Map();

    for (const ch of course5Chapters) {
        for (const cc of ch.chapter_contents) {
            if (cc.exam_id) {
                chapterExamIds.add(cc.exam_id);
                chapterExamTitles.set(cc.exam_id, {
                    title: cc.title,
                    chapterName: ch.name,
                    chapterId: ch.id
                });
            }
        }
    }

    // 2. Also check course_exams join table and direct course_id FK for Course 5
    const courseExamsJoins = await prisma.course_exams.findMany({
        where: { course_id: 5 }
    });
    for (const ce of courseExamsJoins) {
        chapterExamIds.add(ce.exam_id);
    }

    const directCourseExams = await prisma.exams.findMany({
        where: { course_id: 5 }
    });
    for (const de of directCourseExams) {
        chapterExamIds.add(de.id);
    }

    console.log(`Course 5 has ${chapterExamIds.size} unique assigned exams.`);

    // 3. Fetch details for all Course 5 exams
    const c5Exams = await prisma.exams.findMany({
        where: { id: { in: Array.from(chapterExamIds) } },
        select: { id: true, title: true, number_of_questions: true, created_at: true }
    });

    const c5ExamTitlesMap = new Map(); // normalized title -> array of c5 exams
    for (const e of c5Exams) {
        const normTitle = e.title.trim().toLowerCase();
        if (!c5ExamTitlesMap.has(normTitle)) {
            c5ExamTitlesMap.set(normTitle, []);
        }
        c5ExamTitlesMap.get(normTitle).push(e);
    }

    console.log(`Course 5 unique exam titles: ${c5ExamTitlesMap.size}\n`);

    // 4. Find all exams that are NOT assigned to any course:
    // That means:
    // - course_id IS NULL
    // - NOT in course_exams table
    // - NOT in chapter_contents table
    const allExams = await prisma.exams.findMany({
        select: {
            id: true,
            title: true,
            course_id: true,
            number_of_questions: true,
            created_at: true,
            course_exams: { select: { course_id: true } },
            chapter_contents: { select: { chapter_id: true } }
        }
    });

    const unassignedExams = allExams.filter(e => {
        const hasCourseId = Boolean(e.course_id);
        const hasCourseExams = e.course_exams && e.course_exams.length > 0;
        const hasChapters = e.chapter_contents && e.chapter_contents.length > 0;
        return !hasCourseId && !hasCourseExams && !hasChapters;
    });

    console.log(`Total completely unassigned exams across the system: ${unassignedExams.length}`);

    // 5. Match unassigned exams whose title matches an exam in Course 5
    const matchedDuplicates = [];

    for (const ue of unassignedExams) {
        const normTitle = ue.title.trim().toLowerCase();
        if (c5ExamTitlesMap.has(normTitle)) {
            const assignedList = c5ExamTitlesMap.get(normTitle);
            matchedDuplicates.push({
                unassignedExam: ue,
                assignedExams: assignedList
            });
        }
    }

    console.log(`\n===============================================================`);
    console.log(`📋 FOUND ${matchedDuplicates.length} UNASSIGNED EXAMS MATCHING COURSE 5 EXAM TITLES`);
    console.log(`===============================================================\n`);

    for (let i = 0; i < matchedDuplicates.length; i++) {
        const m = matchedDuplicates[i];
        console.log(`[${i + 1}] Title: "${m.unassignedExam.title}"`);
        console.log(`    ❌ UNASSIGNED EXAM: ID ${m.unassignedExam.id} | Qs: ${m.unassignedExam.number_of_questions} | Created: ${m.unassignedExam.created_at?.toISOString()}`);
        for (const ae of m.assignedExams) {
            const meta = chapterExamTitles.get(ae.id);
            console.log(`    ✅ ASSIGNED IN COURSE 5: ID ${ae.id} | Qs: ${ae.number_of_questions} | Chapter: "${meta?.chapterName || 'Direct/Join'}"`);
        }
        console.log('');
    }
}

findDuplicateExams().catch(console.error).finally(() => prisma.$disconnect());
