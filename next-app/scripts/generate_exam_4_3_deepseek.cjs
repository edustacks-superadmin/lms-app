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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on the Physical Geography of Andhra Pradesh (Relief, Physiography, Eastern Ghats, River Basins, Climate, Soils, Forests & Lakes).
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
4. Elevation/Location/Drainage/Geological feature questions.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Physical Geography of AP Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Elevation/Location/Geological/Conceptual: 1 question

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

async function generateExam4_3() {
  const EXAM_ID = 4917;

  const BATCHES = [
    {
      title: 'Physiographic Regions, Relief & Eastern Ghats of Andhra Pradesh',
      count: 5,
      scope: `
1. Three Physiographic Divisions of AP: Coastal Plains (Circars coast extending ~974 km, delta formations, width variations from 19 km in Visakhapatnam to 70 km in deltas); Eastern Ghats (discontinuous, eroded relict mountains); Western/Interior Peneplain (Rayalaseema plateau, elevation 300-600 m).
2. Mountain Ranges & Peaks: Jindhagada / Aroma Konda (1,690 m, highest peak of Eastern Ghats and Andhra Pradesh in Alluri Sitharama Raju district), Arma Konda, Galikonda, Sankaram hills; Borra caves (limestone karst topography carved by Gosthani river); Nallamala hills (Bhairani Konda, Gundla Brahmeswara); Erramala hills; Seshachalam hills (Tirumala 7 peaks, Seshachalam Biosphere Reserve); Palakonda and Velikonda ranges; Horsley Hills (Yenugu Mallamma Konda, 1,265 m in Annamayya district).
3. Geology & Landforms: Cuddapah Basin/Supergroup (crescent-shaped Proterozoic basin rich in quartzites, limestones, shales, barytes); Dharwar schist belts; Gondwana rock formations along Godavari graben (coal deposits); Deccan Traps near Rajahmundry.
`
    },
    {
      title: 'River Systems, Drainage Basins & Natural Lakes/Wetlands of Andhra Pradesh',
      count: 5,
      scope: `
1. Godavari River System: Enters AP near Kunavaram/Bhairavunipadu, passes through picturesque Papikondalu gorge, splits at Sir Arthur Cotton Barrage (Dowleswaram) into Gautami, Vasishta, Vainateya, and Vriddha Gautami branches before meeting Bay of Bengal. Left-bank tributaries Sabari (with Sileru) meet in AP.
2. Krishna River System: Enters AP near Moravakonda / Srisailam gorge, demarcates Palnadu/Guntur and Kurnool, branches into delta channels before Bay of Bengal at Hamsaladeevi. Tributaries: Tungabhadra (meets Krishna at Sangameswaram), Munneru, Dindi, Musi, Paleru.
3. Pennar River & Minor Rivers: Pennar (originates at Nandi Hills, flows through Sri Sathya Sai, Anantapur, Kadapa, Nellore; tributaries Chitravati, Papagni, Cheyyeru, Kunderu); Vamsadhara (originates in Odisha, enters Srikakulam at Battili, mouth at Kalingapatnam); Nagavali (Langulya, origin in Kalahandi Odisha, mouth at Mofazbandar); Gundlakamma, Swarnamukhi, Gosthani, Sarada, Tandava.
4. Natural Lakes & Wetlands: Kolleru Lake (largest natural freshwater lake between Godavari and Krishna deltas, Ramsar site, fed by Budameru and Tammileru rivers, drained by Upputeru into Bay of Bengal); Pulicat Lake (second largest brackish water lagoon in India, Sriharikota barrier island, flamingo haven); Coringa Mangroves (second largest mangrove forest in India at Godavari estuary/Kakinada Bay).
`
    },
    {
      title: 'Climate, Monsoons, Soils, Agro-Climatic Zones & Forest Wealth of AP',
      count: 5,
      scope: `
1. Climate & Monsoon Patterns: Tropical semi-arid to humid; South-West Monsoon (June-Sept) accounts for rainfall in North Coastal AP and Godavari basin; North-East (Retreating) Monsoon (Oct-Dec) gives major rainfall to South Coastal districts (Nellore, Tirupati, Prakasam) and accounts for ~60% of Nellore's annual rain; Rain-shadow effect in Rayalaseema leading to recurrent drought. Bay of Bengal cyclonic storms.
2. Agro-Climatic Zones of AP (6 zones): High Altitude and Tribal Zone, North Coastal Zone, Godavari Zone, Krishna Zone, Southern Zone, and Scarce Rainfall Zone of Rayalaseema.
3. Soils of Andhra Pradesh: Red Soils (occupy >65% area, Alfisols/Inceptisols, deficient in nitrogen, phosphorus, organic matter, iron oxide gives reddish color); Black Cotton Soils (Regur/Vertisols, ~25%, high clay, self-ploughing cracks, moisture retention, Guntur, Krishna, Kurnool); Alluvial Deltaic Soils (Entisols, highly fertile in Godavari and Krishna deltas); Coastal sands; Laterite soils.
4. Forests & Wildlife: India State of Forest Report (ISFR) forest cover in AP (~17-18% of geographic area); Tropical dry deciduous forests (largest share), moist deciduous, scrub forests, and littoral mangroves. Red Sanders (Pterocarpus santalinus, endemic to Seshachalam, Velikonda and Palakonda hills of Rayalaseema, CITES Appendix II). Protected Areas: Seshachalam Biosphere Reserve, Nagarjunasagar-Srisailam Tiger Reserve (NSTR - India's largest tiger reserve), Coringa Wildlife Sanctuary, Rollapadu Wildlife Sanctuary (Great Indian Bustard), Sri Venkateswara National Park.
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 4.3 Physical Geography of Andhra Pradesh ===`);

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

generateExam4_3()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
