const path = require('path');
const { PrismaClient } = require(path.resolve(__dirname, '../next-app/node_modules/@prisma/client'));
const prisma = new PrismaClient();

const INSTITUTE_ID = BigInt(10);
const BANNER_IMAGE = 'https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/icons/Custom/1792910581611-lvegk72i0n_1792492534365.png';

const SYLLABUS_UNITS = [
  'Unit 1: Major Current Events (AP, National & International)',
  'Unit 2: General Science, S&T and IT Applications',
  'Unit 3: History of India & Indian National Movement (Focus on AP)',
  'Unit 4: Geography of India with Focus on Andhra Pradesh',
  'Unit 5: Indian Polity, Governance, Public Policy & e-Governance',
  'Unit 6: Indian Economy and Planning',
  'Unit 7: Sustainable Development and Environmental Protection',
  'Unit 8: Disaster Management, Remote Sensing & GIS',
  'Unit 9: Logical Reasoning, Analytical Ability & Logical Interpretation',
  'Unit 10: Data Analysis & Basic Statistics'
];

async function main() {
  console.log('=== Creating APPSC GS Companion Courses & Products ===');

  // 1. Get or confirm Category
  const category = await prisma.product_categories.findFirst({
    where: { name: 'APPSC General Studies & Mental Ability' }
  });
  if (!category) throw new Error('Category not found!');
  console.log(`Using Category ID: ${category.id}`);

  // 2. Create Products
  // 2a. ENotes Product
  const prodENotes = await prisma.products.create({
    data: {
      title: 'ENotes (APPSC General Studies & Mental Ability)',
      slug: `enotes-appsc-general-studies-mental-ability-${Date.now()}`,
      price: 999.00,
      strikethrough_price: 1499.00,
      category_id: category.id,
      validity_type: 'Relative (in days)',
      validity: '365',
      image: BANNER_IMAGE,
      short_description: 'Comprehensive chapter-wise Digital Study Material & E-Notes for APPSC Paper-1 General Studies & Mental Ability.',
      description: 'High-yield, well-organized digital study notes covering all 10 official syllabus units for APPSC Paper-I examinations.',
      is_active: true,
      display_order: 13,
      institute_id: INSTITUTE_ID
    }
  });
  console.log(`Created ENotes Product: ID ${prodENotes.id}`);

  // 2b. PYQs Booklet Product
  const prodPYQ = await prisma.products.create({
    data: {
      title: 'Chapterwise PYQs E-Booklet (APPSC General Studies & Mental Ability)',
      slug: `chapterwise-pyqs-ebooklet-appsc-general-studies-${Date.now()}`,
      price: 499.00,
      strikethrough_price: 999.00,
      category_id: category.id,
      validity_type: 'Relative (in days)',
      validity: '365',
      image: BANNER_IMAGE,
      short_description: 'Chapter-wise previous year questions (PYQs) booklet with detailed solutions for APPSC General Studies.',
      description: 'Topic-wise segregated previous year question bank with authentic answers and explanations according to APPSC key.',
      is_active: true,
      display_order: 14,
      institute_id: INSTITUTE_ID
    }
  });
  console.log(`Created PYQs E-Booklet Product: ID ${prodPYQ.id}`);

  // 2c. Quick Revision Chart Product
  const prodChart = await prisma.products.create({
    data: {
      title: 'Quick Revision Chart (APPSC General Studies & Mental Ability)',
      slug: `quick-revision-chart-appsc-general-studies-${Date.now()}`,
      price: 199.00,
      strikethrough_price: 399.00,
      category_id: category.id,
      validity_type: 'Relative (in days)',
      validity: '365',
      image: BANNER_IMAGE,
      short_description: 'Concise high-yield mind maps and quick revision charts for APPSC GS & Mental Ability.',
      description: 'Rapid recall visual summaries, comparative tables, and formula sheets for last-minute APPSC revision.',
      is_active: true,
      display_order: 15,
      institute_id: INSTITUTE_ID
    }
  });
  console.log(`Created Quick Revision Chart Product: ID ${prodChart.id}`);

  // 2d. Complete Preparation Combo Product
  const prodCombo = await prisma.products.create({
    data: {
      title: 'Complete Preparation Combo (APPSC General Studies & Mental Ability)',
      slug: `complete-preparation-combo-appsc-general-studies-${Date.now()}`,
      price: 1999.00,
      strikethrough_price: 3499.00,
      category_id: category.id,
      validity_type: 'Relative (in days)',
      validity: '365',
      image: BANNER_IMAGE,
      short_description: 'All-in-One preparation bundle: Online Test Series (54 Tests) + Comprehensive ENotes + Chapterwise PYQs Booklet + Quick Revision Charts.',
      description: 'Master APPSC Paper-1 with complete access to Online Tests, structured notes, previous exam questions, and quick revision charts with 365 days unlimited access.',
      is_active: true,
      display_order: 16,
      institute_id: INSTITUTE_ID
    }
  });
  console.log(`Created Complete Combo Product: ID ${prodCombo.id}`);

  // 3. Update Course 258 (Online Test Series) allowed_products to include Combo product
  await prisma.courses.update({
    where: { id: 258 },
    data: {
      allowed_products: [67, prodCombo.id]
    }
  });
  console.log(`Updated Course 258 allowed_products with [67, ${prodCombo.id}]`);

  // 4. Create Companion Courses
  // 4a. Course: Comprehensive ENotes
  const courseENotes = await prisma.courses.create({
    data: {
      title: 'APPSC General Studies & Mental Ability - Comprehensive ENotes',
      category: 'APPSC',
      description: 'Chapter-wise digital study material and theory notes covering all 10 Units of APPSC Paper-I General Studies and Mental Ability.',
      image: BANNER_IMAGE,
      level: 'Beginner',
      duration: '80h',
      order: 13,
      is_public: false,
      allowed_products: [prodENotes.id, prodCombo.id],
      institute_id: INSTITUTE_ID
    }
  });
  console.log(`Created Course: ID ${courseENotes.id} - ${courseENotes.title}`);

  // 4b. Course: Chapterwise PYQs E-Booklet
  const coursePYQ = await prisma.courses.create({
    data: {
      title: 'APPSC General Studies & Mental Ability - Chapterwise PYQs E-Booklet',
      category: 'APPSC',
      description: 'Topic-wise solved previous year question papers for APPSC General Studies and Mental Ability with step-by-step solutions.',
      image: BANNER_IMAGE,
      level: 'Beginner',
      duration: '50h',
      order: 14,
      is_public: false,
      allowed_products: [prodPYQ.id, prodCombo.id],
      institute_id: INSTITUTE_ID
    }
  });
  console.log(`Created Course: ID ${coursePYQ.id} - ${coursePYQ.title}`);

  // 4c. Course: Quick Revision E-Chart
  const courseChart = await prisma.courses.create({
    data: {
      title: 'APPSC General Studies & Mental Ability - Quick Revision E-Chart',
      category: 'APPSC',
      description: 'Visual infographics, summary flowcharts, and quick revision mindmaps for fast recall before the APPSC exam.',
      image: BANNER_IMAGE,
      level: 'Beginner',
      duration: '20h',
      order: 15,
      is_public: false,
      allowed_products: [prodChart.id, prodCombo.id],
      institute_id: INSTITUTE_ID
    }
  });
  console.log(`Created Course: ID ${courseChart.id} - ${courseChart.title}`);

  // 5. Populate Chapters (Units 1 to 10) in each companion course
  for (const c of [courseENotes, coursePYQ, courseChart]) {
    for (let u = 0; u < SYLLABUS_UNITS.length; u++) {
      await prisma.chapters.create({
        data: {
          name: SYLLABUS_UNITS[u],
          course_id: c.id,
          order: u,
          parent_id: null,
          institute_id: INSTITUTE_ID
        }
      });
    }
    console.log(`  Added 10 syllabus chapters to Course ${c.id}`);
  }

  console.log('\n=== All Companion Courses and Products Created Successfully! ===');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
