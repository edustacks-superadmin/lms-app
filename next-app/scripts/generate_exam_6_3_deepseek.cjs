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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Agriculture, Industry, Infrastructure, Poverty & Employment Programs in India.
Follow the modern APPSC pattern strictly:
1. Multi-Statement Evaluation ("Consider the following statements... Which of the statements given above is/are correct?"). Must format statement lists using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following: Use clean, structured HTML tables with List-I and List-II:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Poverty Committee / Scheme / Policy)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Criteria / Core Mandate / Benchmark)</th>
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
4. Scheme parameters, Poverty/Employment formulas or MSME/Industrial guidelines.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading, citing relevant committee reports, government guidelines and statistical definitions.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Agricultural/Industrial/Poverty Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Conceptual / Scheme Criteria / Metric: 1 question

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

async function generateExam6_3() {
  const EXAM_ID = 4925;

  const BATCHES = [
    {
      title: 'Agricultural Price Policy, MSP, Food Security & Agricultural Finance',
      count: 5,
      scope: `
1. Minimum Support Price (MSP) & CACP: Commission for Agricultural Costs and Prices (CACP); Mandated crops (22 crops: 7 cereals, 5 pulses, 7 oilseeds, 3 commercial crops + FRP for sugarcane); Cost concepts: A2 (paid out direct costs), A2+FL (A2 + unpaid family labor), C2 (comprehensive cost including imputed rental value of land and capital interest); National Commission on Farmers (M.S. Swaminathan Committee) recommendation: MSP at least 50% above C2 cost; GoI policy setting MSP at 1.5 times A2+FL cost.
2. Agricultural Credit & Insurance: Priority Sector Lending (PSL - 40% of ANBC for commercial banks, 18% sub-target for agriculture, 10% for small & marginal farmers); Kisan Credit Card (KCC - interest subvention scheme); Pradhan Mantri Fasal Bima Yojana (PMFBY - uniform premium: 2% for Kharif crops, 1.5% for Rabi crops, 5% for commercial/horticultural crops; post-harvest and localized calamities covered).
3. Food Security Architecture: National Food Security Act (NFSA) 2013: Legal entitlement covering up to 75% rural and 50% urban population; Priority Households (PHH) receive 5 kg foodgrains per person per month; Antyodaya Anna Yojana (AAY) poorest households receive 35 kg per family per month; PM Garib Kalyan Anna Yojana (PMGKAY); Central Issue Price (CIP), Open Market Sale Scheme (OMSS); e-NAM (electronic National Agriculture Market); Agriculture Infrastructure Fund (AIF - Rs 1 lakh crore for post-harvest management).
`
    },
    {
      title: 'Industrial Policies, MSME Revised Classification & Infrastructure Mega-Pipelines',
      count: 5,
      scope: `
1. Industrial Policy Shifts: Industrial Policy Resolution 1948; IPR 1956 (Schedule A, B, C public sector reservation); New Industrial Policy 1991 (scrapping of industrial licensing except for 4 hazardous/defence sectors, abolition of MRTP asset limit, opening of FDI via automatic route).
2. Revised MSME Definition (effective 1 July 2020 under MSMED Act 2006, composite criteria of Investment in Plant & Machinery AND Annual Turnover):
   - Micro Enterprise: Investment <= Rs 1 Crore AND Turnover <= Rs 5 Crore.
   - Small Enterprise: Investment <= Rs 10 Crore AND Turnover <= Rs 50 Crore.
   - Medium Enterprise: Investment <= Rs 50 Crore AND Turnover <= Rs 250 Crore.
   - Export turnover is excluded from calculation of turnover for MSME classification. Udyam Registration portal.
3. Manufacturing Initiatives: Production Linked Incentive (PLI) schemes across 14 key sectors (mobile manufacturing, electronics, pharmaceuticals, solar PV, drones, automobiles, ACC battery); Make in India 2.0; PM Mega Integrated Textile Region and Apparel (PM MITRA) parks.
4. Infrastructure Pipelines: National Infrastructure Pipeline (NIP - Rs 111 lakh crore across energy, roads, railways, urban); National Monetisation Pipeline (NMP - brownfield asset recycling); PM Gati Shakti National Master Plan (multi-modal connectivity GIS platform coordinating 16 ministries); NaBFID (National Bank for Financing Infrastructure and Development - statutory DFI).
`
    },
    {
      title: 'Poverty Lines, Inequality Measures & Major Employment Generation Programs',
      count: 5,
      scope: `
1. Poverty Estimation in India:
   - Y.K. Alagh Committee 1979 (minimum calorie requirement: 2400 kcal/day in rural areas, 2100 kcal/day in urban areas).
   - D.T. Lakdawala Committee 1993 (state-specific poverty lines updated using CPI-AL for rural and CPI-IW for urban).
   - Suresh Tendulkar Committee 2009 (moved from calorie to mixed reference period MRP consumption expenditure on health, education, clothing; estimated rural poverty line at Rs 27.2/day and urban at Rs 33.3/day in 2011-12; national poverty head-count ratio of 21.9%).
   - C. Rangarajan Committee 2014 (Rs 32/day rural, Rs 47/day urban; national poverty ratio of 29.5%).
2. Inequality Concepts & Unemployment Metrics: Lorenz Curve (graphical representation of income distribution) and Gini Coefficient (ratio of area between Lorenz curve and line of perfect equality; 0 = perfect equality, 1 = complete inequality); Periodic Labour Force Survey (PLFS) by MoSPI: Labour Force Participation Rate (LFPR), Worker Population Ratio (WPR), Unemployment Rate (UR); Usual Status (UPSS) vs Current Weekly Status (CWS); Disguised Unemployment in Indian agriculture.
3. Major Welfare & Employment Programs: Mahatma Gandhi National Rural Employment Guarantee Act (MGNREGA 2005 - legal guarantee of 100 days of unskilled wage employment per rural household, 1/3rd reservation for women, unemployment allowance if work not given within 15 days, social audit); Deendayal Antyodaya Yojana - NRLM (SHG-bank linkage, women empowerment); PM SVANidhi (micro-credit for street vendors); PM-KISAN (Rs 6,000/year income support in 3 equal tranches).
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 6.3 Agriculture, Industry & Poverty Programs ===`);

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

generateExam6_3()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
