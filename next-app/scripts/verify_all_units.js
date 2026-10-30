const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    const chapters = await prisma.chapters.findMany({
        where: { course_id: 259 },
        orderBy: { order: 'asc' },
        include: { chapter_contents: true }
    });

    console.log(`Course 259: Total ${chapters.length} Chapters Status:`);
    for (const ch of chapters) {
        const contents = ch.chapter_contents.map(c => {
            let topicCount = 0;
            try {
                const parsed = JSON.parse(c.url);
                topicCount = parsed.headings ? parsed.headings.length : 0;
            } catch (e) {}
            return `Content #${c.id} [${c.type}] "${c.title}" (${(c.url ? c.url.length : 0)} bytes, ${topicCount} topics)`;
        }).join('; ');
        console.log(`Unit ${ch.order + 1} (Chapter ${ch.id}): "${ch.name}" -> ${contents || 'NO CONTENT'}`);
    }
}

main()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
