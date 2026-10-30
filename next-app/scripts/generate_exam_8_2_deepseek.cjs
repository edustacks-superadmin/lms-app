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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Disaster Prevention, Mitigation Strategies, Preparedness & Institutional Framework (DM Act 2005, NDMA, SDMA/APSDMA, DDMA, NDRF, Sendai Framework, Early Warning Systems).
Follow the modern APPSC pattern strictly:
1. Multi-Statement Evaluation ("Consider the following statements... Which of the statements given above is/are correct?"). Must format statement lists using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following: Use clean, structured HTML tables with List-I and List-II:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Institution / Framework / Alert Code)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Chairperson / Mandate / Timeline)</th>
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
4. DM Act Sections, Sendai Framework targets, or Institutional structures.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading, citing relevant Sections of the Disaster Management Act 2005, NDMA guidelines, and international frameworks.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Disaster Governance / Mitigation Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Conceptual / Statutory Section / Framework Target: 1 question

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

async function generateExam8_2() {
  const EXAM_ID = 4932;

  const BATCHES = [
    {
      title: 'Disaster Management Act 2005 & Three-Tier Institutional Machinery',
      count: 5,
      scope: `
1. Genesis & Philosophy of Disaster Management Act 2005 (Act No. 53 of 2005): Enacted by Parliament under Entry 23 of Concurrent List in the aftermath of 2004 Indian Ocean Tsunami; Paradigm shift from post-disaster reactive relief distribution to proactive, holistic multi-hazard risk reduction and preparedness.
2. National Level Architecture:
   - National Disaster Management Authority (NDMA - Section 3): Apex statutory body; Prime Minister as ex-officio Chairperson; Nominated Vice-Chairperson + maximum 9 members; Lays down national policies, plans and guidelines for disaster management.
   - National Executive Committee (NEC - Section 8): Chaired by Union Home Secretary; Coordinates and monitors implementation of national policy.
   - National Institute of Disaster Management (NIDM - Section 42): Premier institute for capacity building, training, research, and documentation.
3. State & District Level Architecture:
   - State Disaster Management Authority (SDMA - Section 14): Chief Minister as Chairperson; State Executive Committee (SEC - Section 20) headed by State Chief Secretary; Andhra Pradesh State Disaster Management Authority (APSDMA - headquartered at Kunchanapalli, Guntur district, operating 24x7 State Emergency Operations Centre).
   - District Disaster Management Authority (DDMA - Section 25): District Collector / District Magistrate as ex-officio Chairperson; Co-Chairperson is the elected head of local government (Zilla Parishad Chairperson).
`
    },
    {
      title: 'Specialized Response Forces, Disaster Financing & Community-Based Preparedness',
      count: 5,
      scope: `
1. National Disaster Response Force (NDRF - Section 44 of DM Act 2005): Specialized, multi-disciplinary force dedicated to disaster response; Commanded by Director General (DG NDRF); Personnel drawn on deputation from Central Armed Police Forces (CRPF, BSF, CISF, ITBP, SSB, Assam Rifles); Trained in collapsed structure search and rescue (CSSR), chemical/biological/radiological/nuclear (CBRN) emergencies, flood rescue; 10th Battalion NDRF stationed at Mangalagiri (near Vijayawada) serving Andhra Pradesh. State Disaster Response Force (SDRF) established in AP.
2. Disaster Financing Architecture (Sections 46, 47, 48 & 15th Finance Commission):
   - National Disaster Response Fund (NDRF) & National Disaster Mitigation Fund (NDMF).
   - State Disaster Response Fund (SDRF) & State Disaster Mitigation Fund (SDMF).
   - 15th Finance Commission reforms: Established integrated Disaster Risk Management Fund (DRMF) at Centre and State level; Funding ratio: 80% for Response (split into Response 70%, Recovery & Reconstruction 30%) and 20% for Mitigation (100% dedicated to preventative structural/non-structural risk reduction); Centre-State sharing pattern (75:25 for general states, 90:10 for Himalayan/NE states).
3. Community-Based Disaster Management (CBDM) & Aapda Mitra: Community as the first and immediate responder before institutional forces arrive; Village Disaster Management Plans (VDMP); Aapda Mitra Scheme (flagship central scheme training 100,000 community volunteers in 350 flood/cyclone-prone districts across India with emergency kits and insurance coverage).
`
    },
    {
      title: 'Sendai Framework (2015-2030), Early Warning Protocols & Coastal Mitigation Strategies',
      count: 5,
      scope: `
1. Global Frameworks on Disaster Risk Reduction:
   - Yokohama Strategy (1994) -> Hyogo Framework for Action (HFA 2005-2015: Building the Resilience of Nations and Communities).
   - Sendai Framework for Disaster Risk Reduction (SFDRR 2015-2030): Adopted at 3rd UN World Conference in Sendai, Japan; Non-binding international agreement with 15-year voluntary commitments; 4 Priorities for Action: (1. Understanding disaster risk, 2. Strengthening disaster risk governance to manage risk, 3. Investing in disaster risk reduction for resilience, 4. Enhancing disaster preparedness for effective response and to "Build Back Better" in recovery, rehabilitation, and reconstruction); 7 Global Targets (substantially reduce global disaster mortality, number of affected people, direct economic loss, damage to critical infrastructure; increase national/local DRR strategies, international cooperation, and multi-hazard early warning systems).
   - Prime Minister\'s 10-Point Agenda on DRR (announced at Asian Ministerial Conference on DRR, New Delhi 2016).
2. Early Warning Protocols & Technology:
   - IMD 4-Stage Cyclone Warning System: Stage 1 - Pre-Cyclone Watch (issued 72 hrs in advance); Stage 2 - Cyclone Alert (issued 48 hrs in advance, "Orange message"); Stage 3 - Cyclone Warning (issued 24 hrs in advance, "Red message" pinpointing landfall location); Stage 4 - Post-Landfall Outlook (issued 12 hrs in advance).
   - IMD 4-Color Coded Weather Warning: Green (No warning - all clear), Yellow (Be updated - watch), Orange (Be prepared - alert), Red (Take action - warning).
   - Common Alerting Protocol (CAP) and Sachet mobile app / portal by NDMA for geo-targeted broadcast alerts via SMS, television, radio.
3. Coastal Mitigation & Climate Resilience: Multi-Purpose Cyclone Shelters (MPCS) along AP coast under National Cyclone Risk Mitigation Project (NCRMP - World Bank funded); Bio-shields: Conservation of Mangroves (Coringa) and shelterbelt casuarina plantations to dissipate storm surge wave energy; Coastal dykes; Under-ground cabling in coastal cities (e.g. Visakhapatnam post-Hudhud).
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 8.2 Disaster Prevention, Mitigation & Institutions ===`);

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

generateExam8_2()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
