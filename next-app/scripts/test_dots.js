const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function testDots() {
  const res = await prisma.$queryRawUnsafe(`
    SELECT 
      INITCAP('K.RAMESH') as k_ramesh,
      INITCAP('m.karthik') as m_karthik,
      INITCAP('S. VIJAY') as s_vijay,
      INITCAP('DR. R.K. BANSAL') as dr_rk,
      INITCAP('MONISHA M') as monisha_m,
      INITCAP('loganathan chinnadurai') as loganathan
  `);
  console.table(res);
  await prisma.$disconnect();
}

testDots();
