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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) focusing on the State of Andhra Pradesh.
Follow the modern APPSC pattern strictly:
1. Multi-Statement Evaluation ("Consider the following statements... Which of the statements given above is/are correct?"). Must format statement lists using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following: Use clean, structured HTML tables with List-I and List-II:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (...)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (...)</th>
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
4. Chronological Sequence: Landmark events or scheme launches in AP.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Key Concepts (Andhra Pradesh specific):
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Chronological or Conceptual: 1 question

Return your response strictly as a JSON object:
{
  "questions": [
    {
      "archetype": "Multi-Statement" | "Match the Following" | "Assertion & Reason" | "Chronological",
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

async function generateExam1_3() {
  const EXAM_ID = 4905;

  const BATCHES = [
    {
      title: 'Andhra Pradesh Government Welfare Schemes & Super Six Initiatives',
      count: 5,
      scope: `
1. Deepam 2.0 Scheme: Provision of 3 free LPG cylinders per year to eligible households, DBT subsidy transfer, launch in 2024.
2. Annadata Sukhibhava Scheme: Financial assistance of ₹20,000 per year per farmer family (including ₹6,000 from central PM-KISAN and ₹14,000 from AP state budget).
3. Thalliki Vandanam Scheme: Financial aid of ₹15,000 per school-going child per year regardless of the number of children in the family.
4. Yuva Galam & Aadabidda Nidhi: Monthly financial aid of ₹1,500 for women aged 19-59, ₹3,000 unemployment allowance for youth, and free travel for women in RTC buses (Stree Shakti).
5. Comparison with previous welfare programs (Rythu Bharosa, Amma Vodi, Cheyutha, Aasara) and eligibility criteria.
`
    },
    {
      title: 'Amaravati Capital City, Polavaram & Strategic Infrastructure in AP',
      count: 5,
      scope: `
1. Amaravati Capital City Development: APCRDA revival, World Bank and Asian Development Bank (ADB) joint funding package of ₹15,000 crore ($1.8 billion), Greenfield smart capital plans.
2. Polavaram Irrigation Project (National Project): Central Cabinet approval of revised Phase-1 cost of ₹12,157 crore, completion target 2026, construction of new diaphragm wall, water storage at 41.15 metres initial contour.
3. Seaports and Maritime Infrastructure: Non-major greenfield ports in AP: Machilipatnam Port (Krishna district), Ramayapatnam Port (Prakasam/Nellore), Mulapeta Port (Bhavanapadu, Srikakulam).
4. Industrial Corridors & Logistics: Visakhapatnam-Chennai Industrial Corridor (VCIC) nodes, Chennai-Bengaluru Industrial Corridor (CBIC) Krishnapatnam node, Hyderabad-Bengaluru Industrial Corridor (HBIC) Orvakal node in Kurnool.
`
    },
    {
      title: 'AP Reorganisation Act 2014, State Economy & Geographical Indications (GI Tags)',
      count: 5,
      scope: `
1. Andhra Pradesh Reorganisation Act, 2014: Section 46 (special financial assistance to Rayalaseema & North Coastal AP), Section 85 (Krishna River Management Board - KRMB & Godavari River Management Board - GRMB), Section 90 (Polavaram project declaration as National Project), Schedule IX & X asset distribution.
2. AP State Economy & Socio-Economic Survey 2023-24: GSDP growth rate, sectoral contribution (Agriculture & allied, Industry, Services), fiscal deficit targets, revenue trends.
3. Geographical Indications (GI Tags) of Andhra Pradesh: Kondapalli Toys, Etikoppaka Lacquerware, Machilipatnam Kalamkari, Srikalahasti Kalamkari, Venkatagiri Sarees, Dharmavaram Sarees, Mangalagiri Textiles, Tirupati Laddu, Araku Valley Arabica Coffee.
4. Renewable Energy & Green Hydrogen: AP Integrated Clean Energy Policy 2024, pumped storage hydro projects, Visakhapatnam green hydrogen hub.
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 1.3 Andhra Pradesh Current Affairs & Governance ===`);

  // Clear previous associations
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

    // Ensure list styles if <ol> exists without inline style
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

    // 1. Create Question
    const createdQuestion = await prisma.questions.create({
      data: {
        question_text: formattedText,
        explanation: q.explanation,
        question_type: 'single_choice',
        difficulty_level: q.difficulty || 'Medium',
        institute_id: INSTITUTE_ID
      }
    });

    // 2. Create Options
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

    // 3. Link to Exam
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

  // Update Exam statistics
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

generateExam1_3()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(() => prisma.$disconnect());
