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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Federalism, Centre-State Relations, Local Governance (73rd & 74th CAAs, Panchayati Raj in AP) & Constitutional / Statutory Bodies.
Follow the modern APPSC pattern strictly:
1. Multi-Statement Evaluation ("Consider the following statements... Which of the statements given above is/are correct?"). Must format statement lists using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following: Use clean, structured HTML tables with List-I and List-II:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Bodies / Commissions / Articles)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Constitutional Roles / Key Provisions)</th>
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
4. Constitutional Articles, Committees/Commissions or Statutory Powers.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading, citing relevant Articles, Amendments, Acts and Landmark Judgments.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Constitutional/Institutional Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Conceptual / Article / Statutory: 1 question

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

async function generateExam5_3() {
  const EXAM_ID = 4921;

  const BATCHES = [
    {
      title: 'Indian Federalism, Centre-State Relations & Emergency Provisions',
      count: 5,
      scope: `
1. Nature of Indian Federal System: "Quasi-federal" (K.C. Wheare), "Federation with a centralising tendency" (Ivor Jennings), "Cooperative federalism" (Granville Austin). Article 1: "India, that is Bharat, shall be a Union of States".
2. Legislative Relations (Articles 245-255): 7th Schedule (Union List 100 subjects, State List 61 subjects, Concurrent List 52 subjects per 42nd CAA); Residuary powers with Parliament (Art 248); Extraordinary circumstances where Parliament legislates on State List: Art 249 (Rajya Sabha resolution by 2/3rd members present and voting in national interest), Art 250 (during National Emergency), Art 252 (with consent of two or more States), Art 253 (to implement international agreements).
3. Administrative & Financial Relations: Articles 256-263; Inter-State Council (Art 263 established on Sarkaria Commission recommendation in 1990); Inter-State River Water Disputes Act 1956 (Art 262 - jurisdiction of SC excluded); Finance Commission (Art 280); Statutory grants (Art 275) vs Discretionary grants (Art 282); GST Council (Art 279A).
4. Emergency Provisions (Part XVIII): National Emergency (Art 352 - war, external aggression, or armed rebellion substituted for internal disturbance by 44th CAA; approval within 1 month by special majority; periodic 6-month extension; effect on FRs under Art 358 and Art 359 where Art 20 & 21 cannot be suspended); President's Rule (Art 356 - failure of constitutional machinery, S.R. Bommai case 1994 declaring secularism basic structure and subjecting President's proclamation to judicial review); Financial Emergency (Art 360 - never imposed so far).
5. Inter-State Commissions: Sarkaria Commission (1983-88) & Punchhi Commission (2007-10) recommendations on Art 356 as measure of last resort and consensual Governor appointments.
`
    },
    {
      title: 'Local Governance: 73rd & 74th CAAs, PESA Act 1996 & Panchayati Raj in AP',
      count: 5,
      scope: `
1. Evolution of Local Self-Government: Lord Ripon's Resolution 1882 ("Father of Local Self-Government in India"); Balwant Rai Mehta Committee 1957 (3-tier Panchayati Raj - Rajasthan first state in Nagaur 1959, followed by Andhra Pradesh in Shadnagar 1959); Ashok Mehta Committee 1977 (2-tier system - Mandal Panchayat & Zilla Parishad); L.M. Singhvi Committee 1986 (recommended constitutional recognition).
2. 73rd Constitutional Amendment Act 1992 (Part IX, Articles 243 to 243O, 11th Schedule 29 functional subjects): Gram Sabha (Art 243A - foundation of Panchayati Raj); 3-tier structure (Art 243B - Gram, Intermediate/Mandal, District); Reservation of seats (Art 243D - SC/ST in proportion to population, minimum 1/3rd for women, AP provides 50% reservation for women in local bodies); Fixed 5-year tenure (Art 243E, fresh elections within 6 months of dissolution); State Finance Commission (Art 243I); State Election Commission (Art 243K - removal like HC judge).
3. PESA Act 1996 (Panchayats Extension to Scheduled Areas Act): Extends Part IX to Fifth Schedule areas across 10 States including Andhra Pradesh (Visakhapatnam, ASR, Manyam agency tracts); Gram Sabha empowered with ownership of minor forest produce, approval of development plans, prevention of tribal land alienation, and mandatory consultation before land acquisition.
4. 74th Constitutional Amendment Act 1992 (Part IXA, Articles 243P to 243ZG, 12th Schedule 18 functional subjects): Three types of urban local bodies - Nagar Panchayat (transitional area), Municipal Council (smaller urban area), Municipal Corporation (larger urban area); Wards Committees (Art 243S); District Planning Committee (Art 243ZD) and Metropolitan Planning Committee (Art 243ZE).
5. Panchayati Raj in Andhra Pradesh: AP Panchayati Raj Act 1994; Gram Panchayat, Mandal Praja Parishad (MPP), and Zilla Praja Parishad (ZPP); Devolution of 3 Fs (Funds, Functions, Functionaries).
`
    },
    {
      title: 'Constitutional, Statutory & Non-Constitutional Regulatory Bodies',
      count: 5,
      scope: `
1. Constitutional Bodies:
   - Election Commission of India (Art 324): Multi-member body since 1993 (CEC + 2 ECs); Equal powers, salary equal to SC judge; CEC removed by Parliament impeachment like SC judge, other ECs removed by President on recommendation of CEC; Anoop Baranwal judgment 2023 on appointment committee; Model Code of Conduct (MCC - non-statutory moral guidelines enforceable via RPA provisions).
   - Comptroller & Auditor General of India (CAG - Art 148-151): Appointed by President under warrant; removal like SC judge; Ineligible for further government office; Audits Consolidated Fund of India, States, and UTs; Submits 3 audit reports (appropriation accounts, finance accounts, public undertakings); "Friend, philosopher, and guide" of Public Accounts Committee (PAC).
   - Finance Commission (Art 280): Constituted every 5 years by President; Chairman + 4 members; Recommends vertical devolution (tax sharing between Union and States) and horizontal distribution formula (income distance, population, area, forest/ecology, demographic performance, tax effort); 15th Finance Commission chaired by N.K. Singh.
   - Union & State Public Service Commissions (Art 315-323): UPSC and APPSC; Members appointed for 6 years / 65 years age (UPSC) or 62 years age (APPSC); Removal by President on grounds of misbehavior after Supreme Court inquiry under Art 317; Advisory functions (Art 320).
   - National Commission for Scheduled Castes (NCSC - Art 338), National Commission for Scheduled Tribes (NCST - Art 338A, created by 89th CAA 2003), National Commission for Backward Classes (NCBC - Art 338B, given constitutional status by 102nd CAA 2018).
2. Statutory & Extra-Constitutional Bodies:
   - NITI Aayog: Established 1 Jan 2015 by Union Cabinet executive resolution replacing Planning Commission; Chairperson is PM; Governing Council includes all Chief Ministers and Lt Governors; Think tank driving cooperative federalism, SDG India Index, Aspirational Districts/Blocks Programme.
   - Central Vigilance Commission (CVC): Established 1964 on Santhanam Committee report; Statutory status via CVC Act 2003; Central Information Commission (CIC - RTI Act 2005); Lokpal & Lokayuktas Act 2013 (AP Lokayukta Act 1983).
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 5.3 Federalism, Local Governance & Bodies ===`);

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

generateExam5_3()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
