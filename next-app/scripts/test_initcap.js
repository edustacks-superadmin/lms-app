const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function testInitCap() {
  const res = await prisma.$queryRawUnsafe(`
    SELECT 
      id,
      display_name,
      INITCAP(display_name) as initcap_name
    FROM members
    WHERE id IN (14550, 13969, 14549, 14551, 13965);
  `);
  console.table(res);
  await prisma.$disconnect();
}

testInitCap();
