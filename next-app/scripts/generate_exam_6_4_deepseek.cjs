const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
if (!process.env.DEEPSEEK_API_KEY) {
  dotenv.config({ path: path.resolve(__dirname, '../next-app/.env') });
}

const { PrismaClient } = require(path.resolve(__dirname, '../next-app/node_modules/@prisma/client'));
const prisma = new PrismaClient();

const INSTITUTE_ID = BigInt(10);
const API_KEY = process.env.DEEPSEEK_API_KEY;

if (!API_KEY) {
  console.error('Missing DEEPSEEK_API_KEY in environment!');
  process.exit(1);
}

const SYSTEM_PROMPT = `You are a premier question paper setter and subject matter expert for the Andhra Pradesh Public Service Commission (APPSC) General Studies & Mental Ability (Paper-I) examination.

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on the Economy of Andhra Pradesh: State Budget, GSDP, Growth Drivers, Welfare Programs & AP Reorganisation Act 2014.
Follow the modern APPSC pattern strictly:
1. Multi-Statement Evaluation ("Consider the following statements... Which of the statements given above is/are correct?"). Must format statement lists using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following: Use clean, structured HTML tables with List-I and List-II:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Section / Scheme / Institution)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Provision / Mandate / Location)</th>
       </tr>
     </thead>
     <tbody>
       <tr><td style="padding: 8px 12px; border: 1px solid #cbd5e1;">A. Item 1</td><td style="padding: 8px 12px; border: 1px solid #cbd5e1;">1. Match 1</td></tr>
     </tbody>
   </table>
3. Assertion (A) & Reason (R): Format with standard 4-option matrix:
   (a) Both (A) and (R) are true, and (R) is the correct explanation of (A).
   (b) Both (A) and (R) are true, but (R) is not the correct explanation of (A).
   (c) (A) is true, but (R) is false.
   (d) (A) is false, but (R) is true.
4. AP Socio-Economic Survey, Budget figures, or AP Reorganisation Act provisions.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading, citing relevant Sections of AP Reorganisation Act 2014, AP Socio-Economic Survey and Budget publications.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & AP Economic Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Conceptual / Section / Survey Data: 1 question

Return your response strictly as a JSON object:
{
  "questions": [
    {
      "archetype": "Multi-Statement" | "Match the Following" | "Assertion & Reason" | "Conceptual",
      "question_text": "<p>...question text with HTML formatting...</p>",
      "explanation": "<p><strong>Correct Answer: (...)</strong></p><p>...detailed explanation...</p>",
      "difficulty": "Medium" | "Hard",
      "options": [
        { "label": "a", "text": "...", "is_correct": false },
        { "label": "b", "text": "...", "is_correct": true },
        { "label": "c", "text": "...", "is_correct": false },
        { "label": "d", "text": "...", "is_correct": false }
      ]
    }
  ]
}`;

  const response = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${API_KEY}`
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt }
      ],
      temperature: 0.3,
      max_tokens: 4000
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`DeepSeek API error ${response.status}: ${errorText}`);
  }

  const data = await response.json();
  const rawContent = data.choices[0].message.content;
  const parsed = JSON.parse(rawContent);
  const list = parsed.questions || parsed.data || [];
  console.log(`  -> Successfully received ${list.length} questions for "${batchTitle}"`);
  return list;
}

async function generateExam6_4() {
  const EXAM_ID = 4926;

  const BATCHES = [
    {
      title: 'Macro-Economic Profile of AP: GSDP Growth, Sectoral Composition & Socio-Economic Survey',
      count: 5,
      scope: `
1. GSDP & Sectoral Trends in AP: Gross State Domestic Product (GSDP) at constant vs current prices; Structural composition of Gross State Value Added (GSVA): Agriculture and Allied sectors (~34-36% share, more than double national share of ~16-18%), Industrial Sector (~22-24%), Services Sector (~40-42%).
2. High Growth Drivers: Horticulture, Livestock (dairy, poultry) and Fisheries/Aquaculture driving primary sector resilience; Coastal corridor industrialization (petrochemicals, pharmaceuticals, food processing).
3. Per Capita Income & Human Development: Per Capita Income (PCI) of Andhra Pradesh standing higher than All-India average; Regional variations across 26 districts (Visakhapatnam, Krishna, Guntur leading vs Rayalaseema and Manyam tribal areas); Multidimensional Poverty trends per NITI Aayog report.
`
    },
    {
      title: 'Andhra Pradesh State Budget, Fiscal Indicators & Major Welfare Architectures',
      count: 5,
      scope: `
1. AP Public Finances & Budget Dynamics: State Own Tax Revenue (SOTR: SGST, Stamps and Registration, State Excise, Motor Vehicles tax); State Own Non-Tax Revenue (SONTR: mines and minerals royalties); Central transfers (Share in Central Taxes under 15th FC recommendations and Grants-in-Aid); Revenue Deficit and Fiscal Deficit trajectories; AP Fiscal Responsibility and Budget Management (APFRBM) compliance and debt sustainability challenges.
2. Major Welfare Architectures & Social Safety Nets:
   - AP Super Six / Coalition Guarantees: Deepam-2 scheme (3 free LPG cylinders annually for eligible BPL households), Annadata Sukhibhava (Rs 20,000/year farmer support integrating PM-KISAN), Thalliki Vandanam (school financial support per child), Stree Shakti (free RTC bus travel for women), Yuva Galam (unemployment allowance and job creation), NTR Bharosa / Pension Kanuka (pension enhanced to Rs 4,000 for elderly/widows, Rs 6,000 for disabled).
   - Direct Benefit Transfer (DBT) delivery via Village and Ward Secretariats; Social welfare hostels, tribal sub-plan, and SC/ST sub-plan expenditure tracking.
`
    },
    {
      title: 'AP Reorganisation Act 2014: Bifurcation Provisions, Special Package & Capital Development',
      count: 5,
      scope: `
1. AP Reorganisation Act 2014 (Central Act No. 6 of 2014):
   - Section 46: Resource allocation and Special Development Package for 7 backward districts of Rayalaseema (Anantapur, Kadapa, Kurnool, Chittoor) and North Coastal AP (Srikakulam, Vizianagaram, Visakhapatnam).
   - Section 90: Polavaram Irrigation Project declared as a National Project; Union Government to execute and finance the remaining project cost including environmental, forest, and R&R components.
   - Section 93 & 13th Schedule: Establishment of premier national institutions in AP (IIT Tirupati, NIT Tadepalligudem, IIM Visakhapatnam, IISER Tirupati, AIIMS Mangalagiri, Central University of AP in Anantapur, National Institute of Ocean Technology, Tribal University in Salur, Petroleum University in Visakhapatnam).
   - Section 94: Fiscal measures, industrial concessions, and special financial assistance for the creation of new capital city Amaravati.
2. Capital City Amaravati & Infrastructure Financing: Land Pooling Scheme (LPS) covering ~33,000 acres in Guntur/Krishna delta; Multilateral funding commitments (World Bank, Asian Development Bank - ADB providing Rs 15,000 crore loan support); High Court at Nelapadu, Amaravati Secretariat and Assembly complex.
3. Special Category Status (SCS) vs Special Assistance Package: Gadgil-Mukherjee formula criteria for SCS (hilly terrain, low population density, non-viable finances); 14th Finance Commission recommendations doing away with distinction between general and special category states; Special Assistance Package in lieu of SCS and external aided projects (EAP) funding mechanism.
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 6.4 Economy of Andhra Pradesh & AP Reorganisation Act ===`);

  await prisma.exam_questions.deleteMany({
    where: { exam_id: EXAM_ID }
  });
  console.log(`Cleared previous questions from Exam ${EXAM_ID}`);

  let allQuestions = [];
  for (const b of BATCHES) {
    const questions = await callDeepSeekBatch(b.title, b.scope, b.count);
    allQuestions = allQuestions.concat(questions);
  }

  console.log(`\nTotal questions generated across all batches: ${allQuestions.length}`);

  let insertedCount = 0;
  for (let i = 0; i < allQuestions.length; i++) {
    const q = allQuestions[i];

    let formattedText = q.question_text;
    if (formattedText.includes('<ol') && !formattedText.includes('list-style-type')) {
      formattedText = formattedText.replace(
        /<ol\b[^>]*>/g,
        '<ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">'
      );
      formattedText = formattedText.replace(
        /<li\b[^>]*>/g,
        '<li style="margin-bottom: 6px; display: list-item;">'
      );
    }

    const createdQuestion = await prisma.questions.create({
      data: {
        question_text: formattedText,
        explanation: q.explanation,
        question_type: 'single_choice',
        difficulty_level: q.difficulty || 'Medium',
        institute_id: INSTITUTE_ID
      }
    });

    for (let optIdx = 0; optIdx < q.options.length; optIdx++) {
      const opt = q.options[optIdx];
      await prisma.question_options.create({
        data: {
          question_id: createdQuestion.id,
          option_label: opt.label.toLowerCase(),
          option_text: opt.text,
          is_correct: !!opt.is_correct,
          option_order: optIdx + 1,
          institute_id: INSTITUTE_ID
        }
      });
    }

    await prisma.exam_questions.create({
      data: {
        exam_id: EXAM_ID,
        question_id: createdQuestion.id,
        order: i + 1,
        marks: 1,
        institute_id: INSTITUTE_ID
      }
    });

    insertedCount++;
    console.log(`  [Q${i + 1}] (${q.archetype || 'MCQ'}) Stored ID: ${createdQuestion.id}`);
  }

  await prisma.exams.update({
    where: { id: EXAM_ID },
    data: {
      number_of_questions: insertedCount,
      total_marks: insertedCount,
      duration_minutes: 20,
      passing_marks: 6,
      is_active: true
    }
  });

  console.log(`\n=== Exam ${EXAM_ID} successfully populated with ${insertedCount} questions! ===`);
}

generateExam6_4()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
