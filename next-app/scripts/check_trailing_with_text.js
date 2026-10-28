const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function check() {
  const count = await prisma.$queryRawUnsafe(`
    SELECT count(*) as count
    FROM question_options
    WHERE option_text ~* '[a-zA-Z0-9].*<p[^>]*>([[:space:]]|&nbsp;|&#160;|\\xc2\\xa0|<span[^>]*>([[:space:]]|&nbsp;|&#160;|\\xc2\\xa0)*</span>)*</p>[[:space:]]*$';
  `);
  console.log('Options with actual text AND trailing empty paragraph:', count[0].count);
  await prisma.$disconnect();
}

check();
