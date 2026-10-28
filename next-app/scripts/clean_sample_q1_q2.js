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

async function cleanSampleOptions() {
  const targetIds = [48276, 48280]; // Option (d) of Question 12102 and 12103
  for (const id of targetIds) {
    const opt = await prisma.question_options.findUnique({ where: { id } });
    console.log(`\nBefore cleaning ID ${id}:`);
    console.log(JSON.stringify(opt.option_text));

    const cleaned = stripTrailingEmptyHTML(opt.option_text);
    console.log(`After cleaning ID ${id}:`);
    console.log(JSON.stringify(cleaned));

    await prisma.question_options.update({
      where: { id },
      data: { option_text: cleaned }
    });
    console.log(`Successfully updated ID ${id} in database.`);
  }

  await prisma.$disconnect();
}

cleanSampleOptions();
