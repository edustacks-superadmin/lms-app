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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on the Economic & Human Geography of Andhra Pradesh (Agriculture, Aquaculture, Irrigation Projects, Minerals, Industrial Corridors, Ports & 26 Districts Demographics).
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
4. Ranking/District/Economic infrastructure questions.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Economic/Human Geography of AP Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Ranking/District/Infrastructure: 1 question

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

async function generateExam4_4() {
  const EXAM_ID = 4918;

  const BATCHES = [
    {
      title: 'Agriculture, Major Crops, Horticulture & Aquaculture of Andhra Pradesh',
      count: 5,
      scope: `
1. Agrarian Economy & Major Crops: "Rice Bowl of India" - Paddy cultivation in Godavari and Krishna alluvial deltas; Chillies (Guntur Mirchi Yard is Asia's largest chilli market); Virginia Flue-Cured (VFC) Tobacco (Tobacco Board headquarters located at Guntur, cultivated in Prakasam and Godavari light soils); Groundnut (predominant oilseed in dry Rayalaseema, Anantapur district); Cotton (black soils of Guntur, Palnadu, Kurnool); Sugarcane (Visakhapatnam, Godavari belt).
2. Horticulture & GI Crops of AP: AP ranks 1st in Palm Oil production in India; 1st in Papaya, Chillies, Lime/Lemon, Tomato; Mangoes (Banganapalle mango GI tag from Kurnool/Nandyal, Totapuri, Suvarnarekha); Ulavapadu mangoes; Guntur Sannam chilli (GI tag); Polavaram, Madanapalle tomato market (Asia's largest tomato trading hub).
3. Fisheries & "Aqua Capital of India": Andhra Pradesh ranks 1st in India in total fish and shrimp production (~30% of national fish production and >70% of cultured shrimp exports); Litopenaeus vannamei (Pacific white shrimp) brackish water farming in Nellore, Bapatla, Krishna, West Godavari/Eluru; Marine fisheries along 974 km coastline; Inland fisheries in Kolleru lake and Godavari/Krishna reservoirs.
`
    },
    {
      title: 'Major Irrigation Projects, River Water Sharing & Mineral Wealth of AP',
      count: 5,
      scope: `
1. Major Irrigation Projects: Polavaram National Irrigation Project (Indira Sagar on Godavari at Polavaram, Eluru district - Earth-cum-Rockfill ECRF dam, spillway, Godavari-Krishna link via Right Main Canal to Prakasam Barrage, Left Main Canal to Visakhapatnam); Prakasam Barrage across Krishna at Vijayawada; Sir Arthur Cotton Barrage across Godavari at Dowleswaram; Srisailam Hydroelectric and Irrigation Project; Nagarjuna Sagar Project (Jawahar Right Canal irrigating Palnadu/Guntur/Prakasam); Handri-Neeva Sujala Sravanthi (HNSS - lifting Krishna water to Rayalaseema); Galeru-Nagari Sujala Sravanthi (GNSS); Veligonda Project (Pula Subbaiah Veligonda tunnel project drawing Krishna floodwaters from Srisailam foreshore to Prakasam, Nellore, Kadapa); Thotapalli Barrage on Nagavali.
2. Inter-State River Tribunals: Krishna Water Disputes Tribunal (KWDT-I Bachawat Award, KWDT-II Brijesh Kumar Tribunal); Godavari Water Disputes Tribunal (GWDT Award); Apex Council under AP Reorganisation Act 2014; Krishna River Management Board (KRMB) and Godavari River Management Board (GRMB).
3. Mineral Wealth of AP: Barytes (Mangampeta in YSR Kadapa district holds >90% of India's and ~28% of world's known bedded barytes reserves); Uranium (Tummalapalle in YSR Kadapa - discovered by UCIL, one of the world's largest uranium deposits in Vempalle dolomites); Beach Sand Minerals / Heavy Minerals (Ilmenite, Rutile, Zircon, Monazite in Srikakulam Bhavanapadu and Visakhapatnam-Bapatla coast); Limestone & Cement (Palnadu, Kurnool, Kadapa - AP is among top cement producing states); Bauxite (Ananthagiri, Chintapalle in Eastern Ghats); Krishna-Godavari (KG-D6) deepwater petroleum and natural gas basin.
`
    },
    {
      title: 'Transport Networks, Seaports, Industrial Corridors & AP Demographics (26 Districts)',
      count: 5,
      scope: `
1. Seaports & AP Maritime Board: Andhra Pradesh has second longest coastline among mainland states (~974 km); Visakhapatnam Port (Major Port under Central Govt, landlocked natural harbor with dolphin's nose); Non-Major / Private / State Ports: Gangavaram Port (deep draft all-weather port), Kakinada Deep Water Port, Krishnapatnam Port (Nellore district), Ramayapatnam Port (Prakasam), Bhavanapadu / Mulapeta Port (Srikakulam), Machilipatnam Port (Krishna).
2. Industrial Corridors & Transport: Visakhapatnam-Chennai Industrial Corridor (VCIC - ADB funded, key nodes: Visakhapatnam, Machilipatnam, Donakonda, Srikalahasti-Yerpedu); Chennai-Bengaluru Industrial Corridor (CBIC - JICA supported, Krishnapatnam node); Hyderabad-Bengaluru Industrial Corridor (HBIC - Orvakal node in Kurnool); National Waterway 4 (NW-4 on Godavari, Krishna, and Buckingham Canal); Major Airports (Visakhapatnam, Vijayawada/Gannavaram, Tirupati International, Rajahmundry, Kadapa, Kurnool/Orvakal, upcoming Bhogapuram International Airport).
3. Demographics of AP (Census 2011 & District Reorganization into 26 Districts in 2022): Population (~4.95 crore residual AP); Population density (304 per sq km); Sex ratio (997 females per 1000 males, favorable compared to national 943); Overall literacy (67.4%); Urbanization (~29.6%).
4. 26 Reorganized Districts: Division of 13 districts into 26 districts in April 2022. Names honoring historical legends: Alluri Sitharama Raju (Paderu HQ), Parvathipuram Manyam, Dr. B.R. Ambedkar Konaseema (Amalapuram HQ), NTR (Vijayawada HQ), Sri Sathya Sai (Puttaparthi HQ), Annamayya (Rayachoti HQ), YSR Kadapa, Tirupati. District distribution across North Coastal, Coastal, and Rayalaseema regions.
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 4.4 Economic & Human Geography of Andhra Pradesh ===`);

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

generateExam4_4()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
