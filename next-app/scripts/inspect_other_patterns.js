const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function inspectOtherPatterns() {
  // 1. Trailing <br>
  const brEnding = await prisma.$queryRawUnsafe(`
    SELECT id, option_text
    FROM question_options
    WHERE option_text ~* '<br\\s*/?>[[:space:]]*$'
    LIMIT 5;
  `);
  console.log('Options ending with <br> count sample:', brEnding.length);
  brEnding.forEach(r => console.log('  ID', r.id, JSON.stringify(r.option_text)));

  // 2. Trailing &nbsp;
  const nbspEnding = await prisma.$queryRawUnsafe(`
    SELECT id, option_text
    FROM question_options
    WHERE option_text ~* '(&nbsp;|&#160;|\\xc2\\xa0)[[:space:]]*$'
    LIMIT 5;
  `);
  console.log('Options ending with raw &nbsp; count sample:', nbspEnding.length);
  nbspEnding.forEach(r => console.log('  ID', r.id, JSON.stringify(r.option_text)));

  await prisma.$disconnect();
}

inspectOtherPatterns();
