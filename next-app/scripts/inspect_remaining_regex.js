const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function inspectRemaining() {
  const sample = await prisma.$queryRawUnsafe(`
    SELECT id, option_text
    FROM question_options
    WHERE option_text ~* '<p[^>]*>([[:space:]]|&nbsp;|&#160;|\\xc2\\xa0|<span[^>]*>([[:space:]]|&nbsp;|&#160;|\\xc2\\xa0)*</span>)*</p>[[:space:]]*$'
    LIMIT 10;
  `);

  console.log(`Found ${sample.length} sample rows:`);
  for (const s of sample) {
    console.log(`\n--- ID: ${s.id} ---`);
    console.log(JSON.stringify(s.option_text));
  }

  await prisma.$disconnect();
}

inspectRemaining();
