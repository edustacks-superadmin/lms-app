const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function saveUnitContent(chapterId, unitData, description) {
    const existing = await prisma.chapter_contents.findFirst({
        where: {
            chapter_id: chapterId,
            type: 'enotes'
        }
    });

    if (existing) {
        const updated = await prisma.chapter_contents.update({
            where: { id: existing.id },
            data: {
                title: unitData.title,
                url: JSON.stringify(unitData),
                description: description || "Comprehensive textbook-quality study eNotes covering all core syllabus topics with multi-column tables, formulas, and high-yield exam takeaways."
            }
        });
        console.log(`Updated content ID ${updated.id} for Chapter ${chapterId}`);
        return updated;
    } else {
        const created = await prisma.chapter_contents.create({
            data: {
                chapter_id: chapterId,
                title: unitData.title,
                type: 'enotes',
                url: JSON.stringify(unitData),
                order: 1,
                institute_id: BigInt(10),
                is_locked: false,
                free_preview: false,
                description: description || "Comprehensive textbook-quality study eNotes covering all core syllabus topics with multi-column tables, formulas, and high-yield exam takeaways."
            }
        });
        console.log(`Created new content ID ${created.id} for Chapter ${chapterId}`);
        return created;
    }
}

module.exports = { saveUnitContent, prisma };
