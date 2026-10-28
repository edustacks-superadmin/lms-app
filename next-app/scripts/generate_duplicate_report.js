const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const fs = require('fs');
const path = require('path');

async function generateDuplicateReport() {
    console.log("Generating Duplicate Unassigned Exams Report...");

    // 1. Get all assigned exams in Course 5
    const course5Chapters = await prisma.chapters.findMany({
        where: { course_id: 5 },
        include: {
            chapter_contents: {
                where: { exam_id: { not: null } }
            }
        }
    });

    const chapterExamIds = new Set();
    const chapterExamMap = new Map();

    for (const ch of course5Chapters) {
        for (const cc of ch.chapter_contents) {
            if (cc.exam_id) {
                chapterExamIds.add(cc.exam_id);
                chapterExamMap.set(cc.exam_id, {
                    chapterName: ch.name,
                    chapterId: ch.id,
                    contentTitle: cc.title
                });
            }
        }
    }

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

    const c5Exams = await prisma.exams.findMany({
        where: { id: { in: Array.from(chapterExamIds) } },
        select: { id: true, title: true, number_of_questions: true, created_at: true }
    });

    const c5TitlesMap = new Map();
    for (const e of c5Exams) {
        const norm = e.title.trim().toLowerCase();
        if (!c5TitlesMap.has(norm)) c5TitlesMap.set(norm, []);
        c5TitlesMap.get(norm).push(e);
    }

    // 2. Fetch all unassigned exams across the system
    const allExams = await prisma.exams.findMany({
        select: {
            id: true,
            title: true,
            course_id: true,
            number_of_questions: true,
            created_at: true,
            course_exams: { select: { course_id: true } },
            chapter_contents: { select: { chapter_id: true } }
        },
        orderBy: { title: 'asc' }
    });

    const unassignedExams = allExams.filter(e => {
        const hasCourseId = Boolean(e.course_id);
        const hasCourseExams = e.course_exams && e.course_exams.length > 0;
        const hasChapters = e.chapter_contents && e.chapter_contents.length > 0;
        return !hasCourseId && !hasCourseExams && !hasChapters;
    });

    // 3. Match unassigned exams to Course 5 exams by title
    const duplicates = [];
    for (const ue of unassignedExams) {
        const norm = ue.title.trim().toLowerCase();
        if (c5TitlesMap.has(norm)) {
            const assigned = c5TitlesMap.get(norm);
            duplicates.push({
                unassigned: ue,
                assignedList: assigned
            });
        }
    }

    console.log(`Matched ${duplicates.length} duplicate unassigned exams.`);

    // 4. Group by chapter in Course 5 for clean presentation
    const byChapter = {};
    for (const d of duplicates) {
        const primeAssigned = d.assignedList[0];
        const meta = chapterExamMap.get(primeAssigned.id);
        const chapterName = meta ? meta.chapterName : 'Direct Course Exams';
        if (!byChapter[chapterName]) byChapter[chapterName] = [];
        byChapter[chapterName].push(d);
    }

    // 5. Generate Markdown Report
    let md = `# Duplicate Exams Audit: Unassigned vs Course 5\n\n`;
    md += `**Total Duplicate Unassigned Exams Found:** ${duplicates.length}\n\n`;
    md += `These exams share the **exact same title** as exams assigned to Course 5 (*TNPSC AE Civil Engineering - Online Test Series*), but are currently **"Not assigned to course"** (unlinked).\n\n`;

    for (const [chapter, items] of Object.entries(byChapter)) {
        md += `### 📁 Chapter: ${chapter} (${items.length} duplicate exams)\n\n`;
        md += `| # | Exam Title | Unassigned Exam ID | Qs | Assigned Course 5 Exam ID | Course 5 Qs |\n`;
        md += `| :---: | :--- | :---: | :---: | :---: | :---: |\n`;

        items.forEach((item, idx) => {
            const assignedIds = item.assignedList.map(a => a.id).join(', ');
            const assignedQs = item.assignedList.map(a => a.number_of_questions).join(', ');
            md += `| ${idx + 1} | **${item.unassigned.title}** | \`${item.unassigned.id}\` | ${item.unassigned.number_of_questions || 0} | \`${assignedIds}\` | ${assignedQs || 0} |\n`;
        });
        md += `\n`;
    }

    const artifactPath = path.join(__dirname, 'duplicate_exams_report.md');
    fs.writeFileSync(artifactPath, md, 'utf8');
    console.log(`Saved report to ${artifactPath}`);

    // Print summary to console
    const summary = duplicates.slice(0, 20).map((d, i) => ({
        index: i + 1,
        title: d.unassigned.title,
        unassigned_id: d.unassigned.id,
        assigned_id: d.assignedList[0].id
    }));
    console.log("Sample 20 duplicates:\n", JSON.stringify(summary, null, 2));
}

generateDuplicateReport().catch(console.error).finally(() => prisma.$disconnect());
