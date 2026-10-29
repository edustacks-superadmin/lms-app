require('dotenv').config({ path: '.env.local' });
require('dotenv').config({ path: '.env' });
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL || 'postgresql://postgres.xalbtjoykovnlbjeddtv:beTheBest12321@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true'
    }
  }
});

function cleanTitle(title) {
  // Remove occurrences of Mahi or Hanif (case‑insensitive), along with possible surrounding whitespace or parentheses
  let cleaned = title.replace(/\s*\(?(Mahi|Hanif)\)?\s*/gi, ' ');
  // Collapse multiple spaces and trim
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  return cleaned;
}

async function main() {
  // Find all folders whose name contains Mahi or Hanif
  const folders = await prisma.question_folders.findMany({
    where: {
      OR: [
        { name: { contains: 'Mahi', mode: 'insensitive' } },
        { name: { contains: 'Hanif', mode: 'insensitive' } }
      ]
    }
  });

  console.log(`Found ${folders.length} folders to rename:`);
  for (const f of folders) {
    const newName = cleanTitle(f.name);
    console.log(`- ID ${f.id}: "${f.name}" ➜ "${newName}"`);
    await prisma.question_folders.update({
      where: { id: f.id },
      data: { name: newName }
    });
  }

  // Also check chapter_contents titles (if any) – optional but harmless
  const contents = await prisma.chapter_contents.findMany({
    where: {
      OR: [
        { title: { contains: 'Mahi', mode: 'insensitive' } },
        { title: { contains: 'Hanif', mode: 'insensitive' } }
      ]
    }
  });

  if (contents.length) {
    console.log(`\nFound ${contents.length} chapter contents to rename:`);
    for (const c of contents) {
      const newTitle = cleanTitle(c.title);
      console.log(`- ID ${c.id}: "${c.title}" ➜ "${newTitle}"`);
      await prisma.chapter_contents.update({
        where: { id: c.id },
        data: { title: newTitle }
      });
    }
  } else {
    console.log('\nNo chapter_contents needed renaming.');
  }

  console.log('\nRenaming complete.');
}

main()
  .catch(e => console.error('Error:', e))
  .finally(() => prisma.$disconnect());
