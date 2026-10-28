const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function inspectFks() {
  try {
    const fks = await prisma.$queryRawUnsafe(`
      SELECT
          tc.table_name, 
          kcu.column_name, 
          rc.delete_rule
      FROM 
          information_schema.table_constraints AS tc 
          JOIN information_schema.key_column_usage AS kcu
            ON tc.constraint_name = kcu.constraint_name
            AND tc.table_schema = kcu.table_schema
          JOIN information_schema.constraint_column_usage AS ccu
            ON ccu.constraint_name = tc.constraint_name
            AND ccu.table_schema = tc.table_schema
          JOIN information_schema.referential_constraints AS rc
            ON rc.constraint_name = tc.constraint_name
      WHERE ccu.table_name = 'exams';
    `);
    console.log('Foreign keys pointing to exams:');
    console.table(fks);
  } catch (err) {
    console.error('Error:', err);
  } finally {
    await prisma.$disconnect();
  }
}

inspectFks();
