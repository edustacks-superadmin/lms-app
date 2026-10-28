const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

function stripTrailingEmptyParagraphs(html) {
    if (!html) return html;
    let text = html.trim();
    let prev;
    
    // Check if the string ends with a paragraph that does not contain another opening <p
    const trailingPRegex = /<p[^>]*>((?:(?!<p[\s>])[\s\S])*?)<\/p>\s*$/i;

    do {
        prev = text;
        const match = text.match(trailingPRegex);
        if (match) {
            const inner = match[1];
            // Strip all tags and check if inner content is purely whitespace or NBSP
            const textOnly = inner.replace(/<[^>]+>/g, '').replace(/&nbsp;|&#160;|\u00A0|\s/g, '');
            // Also ensure there are no images inside the paragraph!
            const hasImg = /<img\b/i.test(inner);
            if (textOnly.length === 0 && !hasImg) {
                text = text.slice(0, match.index).trim();
            }
        }
    } while (text !== prev);

    return text;
}

async function cleanRemainingOptions() {
    console.log("🚀 Starting universal empty paragraph cleanup on remaining multi-p options...");

    const totalRemaining = await prisma.question_options.count({
        where: {
            option_text: { contains: '</p><p' }
        }
    });

    console.log(`Remaining options with multiple <p> tags: ${totalRemaining}`);

    const BATCH_SIZE = 500;
    let lastId = 0;
    let totalUpdated = 0;
    let totalChecked = 0;
    const startTime = Date.now();

    while (true) {
        const options = await prisma.question_options.findMany({
            where: {
                id: { gt: lastId },
                option_text: { contains: '</p><p' }
            },
            take: BATCH_SIZE,
            select: { id: true, option_text: true },
            orderBy: { id: 'asc' }
        });

        if (options.length === 0) break;

        lastId = options[options.length - 1].id;
        totalChecked += options.length;

        const updates = [];
        for (const opt of options) {
            const cleaned = stripTrailingEmptyParagraphs(opt.option_text);
            if (cleaned !== opt.option_text) {
                updates.push({ id: opt.id, cleaned });
            }
        }

        if (updates.length > 0) {
            const CONCURRENCY = 4;
            for (let i = 0; i < updates.length; i += CONCURRENCY) {
                const chunk = updates.slice(i, i + CONCURRENCY);
                await Promise.all(chunk.map(u =>
                    prisma.question_options.update({
                        where: { id: u.id },
                        data: { option_text: u.cleaned }
                    })
                ));
            }
            totalUpdated += updates.length;
        }

        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        console.log(`Progress: Checked ${totalChecked}/${totalRemaining} options | Cleaned: ${totalUpdated} [${elapsed}s]`);
    }

    console.log(`\n🎉 Universal sweep complete! Successfully stripped trailing empty paragraphs from ${totalUpdated} options.`);
}

cleanRemainingOptions().catch(console.error).finally(() => prisma.$disconnect());
