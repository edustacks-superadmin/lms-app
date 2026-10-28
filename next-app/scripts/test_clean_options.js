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

async function testClean() {
  const opt = await prisma.question_options.findUnique({ where: { id: 48276 } });
  console.log('Original option 48276:');
  console.log(JSON.stringify(opt.option_text));
  const cleaned = stripTrailingEmptyParagraphs(opt.option_text);
  console.log('Cleaned option 48276:');
  console.log(JSON.stringify(cleaned));

  const opt2 = await prisma.question_options.findUnique({ where: { id: 48280 } });
  console.log('\nOriginal option 48280:');
  console.log(JSON.stringify(opt2.option_text));
  const cleaned2 = stripTrailingEmptyParagraphs(opt2.option_text);
  console.log('Cleaned option 48280:');
  console.log(JSON.stringify(cleaned2));

  await prisma.$disconnect();
}

testClean();
