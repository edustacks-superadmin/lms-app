const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function migrateCustomDataToColumns() {
  console.log('Migrating custom_data fields into top-level columns...');

  const membersWithCustom = await prisma.members.findMany({
    where: {
      custom_data: { not: null }
    },
    select: {
      id: true,
      email: true,
      display_name: true,
      phone_number: true,
      birth_date: true,
      gender: true,
      city: true,
      state: true,
      custom_data: true
    }
  });

  let updated = 0;
  for (const m of membersWithCustom) {
    const cd = m.custom_data;
    if (!cd || typeof cd !== 'object') continue;

    const newPhone = m.phone_number || cd.phone_number || cd.phone || cd.mobile || null;
    const newGender = m.gender || cd.gender || null;
    const newCity = m.city || cd.city || null;
    const newState = m.state || cd.state || null;

    let newDob = m.birth_date;
    if (!newDob && (cd.birth_date || cd.dob)) {
      const rawDob = cd.birth_date || cd.dob;
      // Check if format is YYYY-MM-DD or DD/MM/YYYY
      if (/^\d{4}-\d{2}-\d{2}$/.test(rawDob)) {
        newDob = new Date(rawDob);
      } else if (/^\d{2}\/\d{2}\/\d{4}$/.test(rawDob)) {
        const [d, mon, y] = rawDob.split('/');
        newDob = new Date(`${y}-${mon}-${d}`);
      } else {
        const parsed = new Date(rawDob);
        if (!isNaN(parsed.getTime())) newDob = parsed;
      }
    }

    const needsUpdate = 
      newPhone !== m.phone_number ||
      newGender !== m.gender ||
      newCity !== m.city ||
      newState !== m.state ||
      (newDob && (!m.birth_date || newDob.getTime() !== new Date(m.birth_date).getTime()));

    if (needsUpdate) {
      await prisma.members.update({
        where: { id: m.id },
        data: {
          ...(newPhone && { phone_number: newPhone }),
          ...(newGender && { gender: newGender }),
          ...(newCity && { city: newCity }),
          ...(newState && { state: newState }),
          ...(newDob && { birth_date: newDob })
        }
      });
      console.log(`Updated ID ${m.id} (${m.display_name} / ${m.email}):`);
      console.log(`  Phone: ${newPhone}, DOB: ${newDob ? newDob.toISOString().split('T')[0] : null}, Gender: ${newGender}`);
      updated++;
    }
  }

  console.log(`\n🎉 Successfully migrated custom_data for ${updated} members.`);
  await prisma.$disconnect();
}

migrateCustomDataToColumns();
