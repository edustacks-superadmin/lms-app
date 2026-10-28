const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function testInitCapSample() {
  const sample = await prisma.$queryRawUnsafe(`
    SELECT id, display_name, INITCAP(display_name) as formatted
    FROM members
    WHERE display_name != INITCAP(display_name)
    LIMIT 20;
  `);

  console.log('Sample of 20 names transformed by INITCAP:');
  console.table(sample);
  await prisma.$disconnect();
}

testInitCapSample();
