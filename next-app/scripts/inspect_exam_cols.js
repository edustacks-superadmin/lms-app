const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function inspectExamIdCols() {
  try {
    const cols = await prisma.$queryRawUnsafe(`
      SELECT table_name, column_name, data_type
      FROM information_schema.columns
      WHERE column_name = 'exam_id' AND table_schema = 'public';
    `);
    console.log('Tables containing column exam_id:');
    console.table(cols);
  } catch (err) {
    console.error('Error:', err);
  } finally {
    await prisma.$disconnect();
  }
}

inspectExamIdCols();
