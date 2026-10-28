const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

function stripTrailingEmptyHTML(html) {
    if (!html) return html;
    let s = html.trim();
    let prev;
    const trailingEmptyRegex = /(?:<p[^>]*>((?:(?!<p[\s>])[\s\S])*?)<\/p>|<div[^>]*>((?:(?!<div[\s>])[\s\S])*?)<\/div>|<br\s*\/?>)\s*$/i;
    do {
        prev = s;
        const match = s.match(trailingEmptyRegex);
        if (match) {
            const inner = match[1] || match[2] || '';
            const textOnly = inner.replace(/<[^>]+>/g, '').replace(/&nbsp;|&#160;|\u00A0|\s/g, '');
            const hasImg = /<img\b/i.test(inner);
            if (textOnly.length === 0 && !hasImg) {
                s = s.slice(0, match.index).trim();
            }
        }
    } while (s !== prev);
    return s;
}

async function cleanAllRemainingTrailingParagraphs() {
    console.log("🚀 Starting database cleanup for all options with trailing empty paragraphs/newlines...");

    // Find all question_options that have multiple <p> tags
    const targetRows = await prisma.$queryRawUnsafe(`
        SELECT id, option_text
        FROM question_options
        WHERE (LENGTH(option_text) - LENGTH(REPLACE(LOWER(option_text), '<p', ''))) > 2
        ORDER BY id ASC;
    `);

    console.log(`Total candidate options with 2+ <p> tags found: ${targetRows.length}`);

    const updates = [];
    for (const row of targetRows) {
        const cleaned = stripTrailingEmptyHTML(row.option_text);
        if (cleaned !== row.option_text) {
            updates.push({ id: row.id, cleaned });
        }
    }

    console.log(`Identified ${updates.length} options containing trailing empty paragraphs to be cleaned.`);

    if (updates.length === 0) {
        console.log("Everything is already clean!");
        return;
    }

    const CONCURRENCY = 4;
    let totalUpdated = 0;
    const startTime = Date.now();

    for (let i = 0; i < updates.length; i += CONCURRENCY) {
        const chunk = updates.slice(i, i + CONCURRENCY);
        await Promise.all(chunk.map(u =>
            prisma.question_options.update({
                where: { id: u.id },
                data: { option_text: u.cleaned }
            })
        ));
        totalUpdated += chunk.length;

        if (totalUpdated % 200 === 0 || totalUpdated === updates.length) {
            const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
            console.log(`Cleaned: ${totalUpdated}/${updates.length} options [${elapsed}s]`);
        }
    }

    console.log(`\n🎉 Done! Successfully cleaned all ${totalUpdated} options in ${((Date.now() - startTime) / 1000).toFixed(1)}s.`);
}

cleanAllRemainingTrailingParagraphs()
    .catch(console.error)
    .finally(async () => {
        await prisma.$disconnect();
    });
