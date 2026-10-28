const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function countCasingStats() {
  const allMembers = await prisma.members.findMany({
    where: { display_name: { not: null, gt: '' } },
    select: { id: true, display_name: true }
  });

  let allCaps = 0;
  let allLower = 0;
  let mixed = 0;
  let total = allMembers.length;

  for (const m of allMembers) {
    const name = m.display_name.trim();
    if (name === name.toUpperCase() && /[A-Z]/.test(name)) {
      allCaps++;
    } else if (name === name.toLowerCase() && /[a-z]/.test(name)) {
      allLower++;
    }
  }

  console.log(`Total members with display_name: ${total}`);
  console.log(`ALL CAPS names (e.g. MONISHA M): ${allCaps}`);
  console.log(`all lowercase names (e.g. loganathan chinnadurai): ${allLower}`);
  console.log(`Total needing title-casing: ${allCaps + allLower}`);

  await prisma.$disconnect();
}

countCasingStats();
