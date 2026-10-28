const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function countMultiP() {
  // Check how many have more than one <p in option_text
  // In postgres: length(option_text) - length(replace(lower(option_text), '<p', '')) > 2 (i.e. at least two occurrences of <p)
  const result = await prisma.$queryRawUnsafe(`
    SELECT count(*) as count
    FROM question_options
    WHERE (LENGTH(option_text) - LENGTH(REPLACE(LOWER(option_text), '<p', ''))) > 2;
  `);

  console.log('Total options with 2 or more <p> tags in entire DB:', result[0].count);

  // How many end with an empty paragraph or non-breaking space paragraph?
  // Let's test a regex pattern in postgres
  const trailingEmpty = await prisma.$queryRawUnsafe(`
    SELECT count(*) as count
    FROM question_options
    WHERE option_text ~* '<p[^>]*>([[:space:]]|&nbsp;|&#160;|\\xc2\\xa0|<span[^>]*>([[:space:]]|&nbsp;|&#160;|\\xc2\\xa0)*</span>)*</p>[[:space:]]*$';
  `);
  console.log('Options matching regex for trailing empty paragraph in postgres:', trailingEmpty[0].count);

  await prisma.$disconnect();
}

countMultiP();
