const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function checkMembers() {
  const samples = await prisma.members.findMany({
    where: {
      email: {
        in: [
          'santhagnanaprakasam@gmail.com',
          'logu.hero.111@gmail.com',
          'monisha3458@gmail.com',
          'sriparthiban1997@gmail.com',
          'peketisanyasirao01061998@gmail.com'
        ]
      }
    },
    select: { id: true, display_name: true, email: true }
  });
  console.log('Sample members from screenshot:');
  console.table(samples);
  await prisma.$disconnect();
}

checkMembers();
