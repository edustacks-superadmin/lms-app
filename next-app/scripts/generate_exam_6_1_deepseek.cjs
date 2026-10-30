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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Economic Planning in India, Five-Year Plans, NITI Aayog & National Income Trends.
Follow the modern APPSC pattern strictly:
1. Multi-Statement Evaluation ("Consider the following statements... Which of the statements given above is/are correct?"). Must format statement lists using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following: Use clean, structured HTML tables with List-I and List-II:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Five Year Plan / Model / Index)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Focus Objective / Architect / Indicator)</th>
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
4. National Income Concepts, Economic Models or NITI Aayog indices.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading, citing relevant economic formulas, reports and official NITI Aayog/CSO data.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Economic Planning / National Income Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Conceptual / Formula / Index: 1 question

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

async function generateExam6_1() {
  const EXAM_ID = 4923;

  const BATCHES = [
    {
      title: 'National Income Accounting, Macroeconomic Aggregates & Measurement in India',
      count: 5,
      scope: `
1. Macroeconomic Aggregates: GDP (Gross Domestic Product) vs GNP (Gross National Product = GDP + NFIA); NDP vs NNP; Factor Cost (FC) vs Market Price (MP = FC + Net Indirect Taxes); National Income defined formally as NNP at Factor Cost (NNP_FC). Gross Value Added (GVA) at basic prices (GVA at basic prices = GVA at factor cost + production taxes - production subsidies).
2. Real vs Nominal GDP: Nominal GDP (at current market prices) vs Real GDP (at constant base year prices, currently 2011-12 base year); GDP Deflator = (Nominal GDP / Real GDP) * 100, measures comprehensive economy-wide inflation; Per Capita Income trends in India and structural transformation (decline in agriculture's share to ~15-17% while services share >54%).
3. Methods of Measuring National Income: Product/Value Added method (avoiding double counting), Income method (wages, rent, interest, profit), Expenditure method (C + I + G + (X - M)); Transfer payments excluded; Green GDP concept (adjusting GDP for environmental degradation and depletion of natural capital).
`
    },
    {
      title: 'History of Economic Planning, Five-Year Plans & Structural Shifts in India',
      count: 5,
      scope: `
1. Pre-Independence Planning: Planned Economy for India (1934 by Sir M. Visvesvaraya); National Planning Committee (1938 chaired by Jawaharlal Nehru); Bombay Plan (1944 by 8 leading industrialists); Gandhian Plan (1944 by S.N. Agarwal); Peoples Plan (1945 by M.N. Roy); Sarvodaya Plan (1950 by Jaiprakash Narayan).
2. Institutional Evolution: Planning Commission (established 15 March 1950 by non-statutory executive resolution, advisory body); National Development Council (NDC, established August 1952, presided by PM, approving Five Year Plans).
3. Landmark Five-Year Plans:
   - 1st Plan (1951-56): Harrod-Domar Model; priority to agriculture, price stability, power and irrigation (Bhakra Nangal, Hirakud, Damodar Valley).
   - 2nd Plan (1956-61): Nehru-Mahalanobis Strategy (P.C. Mahalanobis); emphasis on heavy basic industries and capital goods (Bhilai, Rourkela, Durgapur steel plants); Industrial Policy Resolution 1956.
   - 3rd Plan (1961-66): Gadgil Yojana; self-reliant and self-generating economy; affected by 1962 China war, 1965 Pak war and drought.
   - Plan Holidays (1966-69): Three annual plans; launch of HYV Green Revolution seeds.
   - 4th Plan (1969-74): Growth with stability and progressive achievement of self-reliance; 14 major banks nationalized in 1969; Pokhran-I test 1974.
   - 5th Plan (1974-79): Garibi Hatao (poverty eradication) and self-reliance; Minimum Needs Programme; terminated a year early by Janata Party.
   - Rolling Plan (1978-80): Concept by Gunnar Myrdal, implemented by D.T. Lakdawala.
   - 6th Plan (1980-85): Direct attack on poverty; IRDP, NREP; establishment of NABARD and EXIM Bank (1982).
   - 7th Plan (1985-90): Food, Work and Productivity; Pranab Mukherjee model; modernization and tech upgrade.
   - Annual Plans (1990-92): Balance of Payments crisis; adoption of LPG (Liberalisation, Privatisation, Globalisation) reforms under Rao-Manmohan model.
   - 8th Plan (1992-97): Indicative planning, human development priority.
   - 12th Plan (2012-17): "Faster, Sustainable and More Inclusive Growth"; last five-year plan of India.
`
    },
    {
      title: 'NITI Aayog, New Planning Paradigm & Contemporary Economic Indices',
      count: 5,
      scope: `
1. NITI Aayog (National Institution for Transforming India): Established 1 January 2015 by Union Cabinet executive resolution, replacing 65-year-old Planning Commission; Bottom-up approach replacing top-down central planning; Functions as think-tank and policy advisor; Structure: Chairperson (Prime Minister), Vice Chairperson (appointed by PM), CEO, Ex-officio members (Union Cabinet Ministers), Full-Time Members; Governing Council comprising CMs of all States & UTs with legislature and Lt. Governors of other UTs.
2. Cooperative & Competitive Federalism: NITI Aayog fosters cooperative federalism through structured stakeholder consultations and competitive federalism through comparative ranking of states on development outcomes. Three-tier planning framework replacing FYPs: 15-year Vision Document, 7-year National Strategy, and 3-year Action Agenda.
3. Flagship Indices & Initiatives of NITI Aayog:
   - SDG India Index: Monitors progress across 16 Sustainable Development Goals; categorizes states into Aspirant (0-49), Performer (50-64), Front Runner (65-99), Achiever (100).
   - National Multidimensional Poverty Index (MPI): Baseline based on NFHS-4/5; 3 equal dimensions (Health, Education, Standard of Living) with 12 weighted indicators (nutrition, child mortality, maternal health, years of schooling, school attendance, cooking fuel, sanitation, drinking water, electricity, housing, assets, bank accounts); notable reduction in multidimensional poverty in India.
   - Export Preparedness Index (EPI): 4 pillars (Policy, Business Ecosystem, Export Ecosystem, Export Performance).
   - Aspirational Districts Programme (ADP) & Aspirational Blocks Programme (ABP): Real-time delta ranking of backward districts across health, education, agriculture, infrastructure and financial inclusion.
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 6.1 Economic Planning, FYPs & NITI Aayog ===`);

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

generateExam6_1()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
