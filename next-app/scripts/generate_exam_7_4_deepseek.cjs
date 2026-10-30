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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Sustainable Development Goals (SDGs), Renewable Energy Missions (Solar, Wind, Green Hydrogen) & Indian Environmental Legislation (EPA 1986, WPA 1972, NGT Act, Biodiversity Act 2002).
Follow the modern APPSC pattern strictly:
1. Multi-Statement Evaluation ("Consider the following statements... Which of the statements given above is/are correct?"). Must format statement lists using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following: Use clean, structured HTML tables with List-I and List-II:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Act / SDG / Policy)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Salient Provision / Objective / Target)</th>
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
4. SDG goals mapping, Renewable project capacities, or Environmental Law jurisprudence.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading, citing relevant Sections of Environmental Acts, Supreme Court environmental rulings, and official MNRE data.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & SDGs / Renewable Energy / Environmental Laws:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Conceptual / SDG Mapping / Statutory Provision: 1 question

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

async function generateExam7_4() {
  const EXAM_ID = 4930;

  const BATCHES = [
    {
      title: 'Evolution of Sustainable Development, Brundtland Report & UN SDGs (2030 Agenda)',
      count: 5,
      scope: `
1. Historical Evolution of Sustainable Development: Club of Rome\'s "Limits to Growth" 1972; UN Conference on the Human Environment (Stockholm 1972 - first global environmental conference, resulting in establishment of UNEP); World Commission on Environment and Development (WCED / Brundtland Commission Report 1987 "Our Common Future", formally defining sustainable development as development that meets the needs of the present without compromising the ability of future generations to meet their own needs); Rio Earth Summit 1992 (Agenda 21, Rio Declaration on Environment and Development, Forest Principles).
2. Millennium Development Goals (MDGs 2000-2015 - 8 goals) vs Sustainable Development Goals (SDGs 2015-2030 - 17 goals, 169 targets): Universal applicability across developed and developing countries alike; 5 Ps of 2030 Agenda: People, Planet, Prosperity, Peace, and Partnership.
3. Specific SDG Goals: SDG 1 (No Poverty), SDG 2 (Zero Hunger), SDG 3 (Good Health and Well-being), SDG 5 (Gender Equality), SDG 6 (Clean Water and Sanitation), SDG 7 (Affordable and Clean Energy), SDG 11 (Sustainable Cities and Communities), SDG 12 (Responsible Consumption and Production), SDG 13 (Climate Action), SDG 14 (Life Below Water), SDG 15 (Life on Land).
4. Monitoring Mechanism in India: NITI Aayog SDG India Index and Dashboard (tracks all States and UTs on 115 indicators; classification: Front Runner, Performer, Aspirant, Achiever).
`
    },
    {
      title: 'Renewable Energy Transition in India & Andhra Pradesh: Solar, Wind, Green Hydrogen & Storage',
      count: 5,
      scope: `
1. India\'s Renewable Energy Trajectory: 4th globally in installed renewable power capacity, 4th in wind power, 5th in solar power; Target of non-fossil energy capacity.
2. Flagship National Clean Energy Missions:
   - National Solar Mission & Ultra Mega Solar Parks: Kurnool Ultra Mega Solar Park (1,000 MW in AP), Ananthapuramu Solar Park (1,500 MW), Bhadla (Rajasthan), Pavagada (Karnataka); PM-KUSUM (Kisan Urja Suraksha evam Utthaan Mahabhiyan - solarising agriculture pumpsets); PM Surya Ghar Muft Bijli Yojana (subsidised rooftop solar for 1 crore households, up to 300 units free solar power monthly).
   - National Green Hydrogen Mission (launched 2023): Target of at least 5 Million Metric Tonnes (MMT) per annum green hydrogen production by 2030; SIGHT (Strategic Interventions for Green Hydrogen Transition) incentive programme for electrolyser manufacturing and green hydrogen production; Green Hydrogen Hubs.
3. Energy Storage & Andhra Pradesh Initiatives:
   - Pinnapuram Integrated Renewable Energy Project (IREP - Kurnool/Nandyal district, AP): World\'s first gigawatt-scale multi-technology renewable energy project with 5,230 MW combined capacity (solar + wind + pumped storage hydro); Gandikota and Chitravati pumped storage projects; AP Renewable Energy Export Policy.
   - Energy Conservation (Amendment) Act 2022: Authorising Central Government to specify a Carbon Credit Trading Scheme (CCTS) and mandating non-fossil fuel consumption minimum thresholds for designated consumers.
`
    },
    {
      title: 'Constitutional Environmental Mandates, Landmark Acts & Green Jurisprudence in India',
      count: 5,
      scope: `
1. Constitutional Environmental Architecture: Article 48A (DPSP inserted by 42nd CAA 1976 - State shall endeavor to protect and improve the environment and safeguard forests and wildlife); Article 51A(g) (Fundamental Duty of every citizen to protect and improve natural environment); Article 21 (Right to life expansively interpreted by Supreme Court to encompass the Right to a Wholesome/Pollution-free Environment - Subhash Kumar v. State of Bihar 1991, M.C. Mehta cases on Ganga pollution and vehicular emissions).
2. Core Environmental Statutes & Key Amendments:
   - Wildlife (Protection) Act 1972: Wildlife Crime Control Bureau (WCCB), National Tiger Conservation Authority (NTCA); 2022 Amendment rationalized schedules to 4 (Schedule I: animals with highest protection, Schedule II: animals with lesser protection, Schedule III: protected plants, Schedule IV: specimens listed in CITES appendices).
   - Environment (Protection) Act 1986 (EPA): Umbrella legislation enacted under Article 253 to implement Stockholm 1972 decisions post-Bhopal gas tragedy; Powers of Central Government to set ambient standards, regulate industrial siting, and issue directions; Environmental Impact Assessment (EIA) Notification 2006 (Screening, Scoping, Public Consultation, Appraisal).
   - Biological Diversity Act 2002: Three-tier decentralized institutional structure: National Biodiversity Authority (NBA, Chennai), State Biodiversity Boards (APSBB), Biodiversity Management Committees (BMCs) at Panchayat/Municipality level; Peoples Biodiversity Registers (PBR); Access and Benefit Sharing (ABS) mechanisms.
   - Forest (Conservation) Act 1980 & 2023 Amendment (Van Sanrakshan Evam Samvardhan Adhiniyam): Regulating diversion of forest land for non-forest purposes; 2023 amendments exempting land within 100 km of international borders for linear strategic defence projects.
   - Forest Rights Act (FRA) 2006: Recognizing Individual and Community Forest Rights of traditional forest dwellers; Gram Sabha as final statutory approving authority.
3. National Green Tribunal (NGT) Act 2010: Established under Article 21; Specialized judicial body for effective and expeditious disposal of environmental cases within 6 months; Guided by principles of natural justice and principles of Sustainable Development, Precautionary Principle, and Polluter Pays Principle (Vellore Citizens Welfare Forum case).
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 7.4 SDGs, Renewable Energy & Environmental Laws ===`);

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

generateExam7_4()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
