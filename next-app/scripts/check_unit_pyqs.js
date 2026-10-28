const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function checkUnitPYQs() {
    const exams = await prisma.exams.findMany({
        where: {
            title: {
                contains: 'PYQs (Degree Std)'
            }
        },
        include: {
            course_exams: true,
            chapter_contents: {
                include: {
                    chapters: true
                }
            }
        },
        orderBy: { id: 'asc' }
    });

    console.log(`Found ${exams.length} exams matching 'PYQs (Degree Std)':\n`);
    for (const e of exams) {
        const isAssigned = (e.course_id !== null) || (e.course_exams && e.course_exams.length > 0) || (e.chapter_contents && e.chapter_contents.length > 0);
        const chapter = e.chapter_contents && e.chapter_contents.length > 0 ? e.chapter_contents[0].chapters?.name : 'None';
        console.log(`ID: ${e.id} | Title: "${e.title}" | Status: ${isAssigned ? '✅ ASSIGNED (' + chapter + ')' : '❌ NOT ASSIGNED'} | Qs: ${e.number_of_questions}`);
    }
}

checkUnitPYQs().catch(console.error).finally(() => prisma.$disconnect());
