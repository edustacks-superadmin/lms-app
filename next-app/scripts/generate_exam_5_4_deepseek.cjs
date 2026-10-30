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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Public Policy, Good Governance, Accountability (RTI, Lokpal, Citizen's Charters) & e-Governance Initiatives (Digital India, e-Seva, MeeSeva, AP Grama/Ward Sachivalayams, RTGS).
Follow the modern APPSC pattern strictly:
1. Multi-Statement Evaluation ("Consider the following statements... Which of the statements given above is/are correct?"). Must format statement lists using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following: Use clean, structured HTML tables with List-I and List-II:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Initiative / Policy / Model)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Salient Feature / Core Mechanism)</th>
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
4. Governance Architecture, Portal/Act or Public Policy conceptual questions.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading, citing relevant Sections, Acts, Reports (2nd ARC) and AP administrative portals.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Good Governance / e-Governance Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Conceptual / Portal / Framework: 1 question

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

async function generateExam5_4() {
  const EXAM_ID = 4922;

  const BATCHES = [
    {
      title: 'Public Policy Formulation, Good Governance Principles & Accountability Mechanisms',
      count: 5,
      scope: `
1. Public Policy Cycle & Concepts: Stages of public policy (Problem identification & agenda setting, Policy formulation, Decision-making/adoption, Implementation, Monitoring & Evaluation); Institutional actors (Executive, Legislature, Judiciary, Civil Society, Media, Think tanks); Evidence-based policymaking.
2. Good Governance Dimensions: United Nations / World Bank pillars (Accountability, Transparency, Responsiveness, Rule of Law, Equity & Inclusiveness, Participation, Efficiency & Effectiveness, Consensus orientation); Minimum Government, Maximum Governance; Ease of Living and Ease of Doing Business indices.
3. Right to Information (RTI) Act 2005: Definition of Public Authority (Sec 2(h)); Suo motu disclosure obligations (Sec 4(1)(b)); Central & State Information Commissions (CIC & SIC); Timelines: 30 days for general info, 48 hours for information concerning life or liberty of a person, 35 days if submitted to APIO; Exemptions under Section 8(1) (sovereignty, strategic interests, commercial confidence, cabinet papers before decision is taken); Section 8(2) public interest override; RTI Amendment Act 2019 (tenure, salaries and allowances of Chief Information Commissioner and Information Commissioners prescribed by Central Govt).
4. Citizen\'s Charters & Sevottam Model: Citizen\'s Charter movement (started in UK 1991 by John Major, adopted in India 1997); 6 core principles (Quality, Choice, Standards, Value, Accountability, Transparency); Non-justiciable nature; Sevottam Framework (developed by DARPG, Indian Standard IS 15700:2005 - 3 modules: Citizen\'s Charter, Public Grievance Redress mechanism, Service Delivery Capability).
5. Social Audit: Participatory audit by beneficiaries; Mandatory provision under Section 17 of MGNREGA; Society for Social Audit, Accountability and Transparency (SSAAT) in Andhra Pradesh.
`
    },
    {
      title: 'Anti-Corruption Framework, Administrative Reforms & DBT / JAM Trinity',
      count: 5,
      scope: `
1. Central Vigilance Commission (CVC): Established 1964 following Santhanam Committee recommendations; Statutory status granted by CVC Act 2003; CVC consists of Central Vigilance Commissioner + max 2 Vigilance Commissioners appointed by President on recommendation of committee (PM, Home Minister, LOP in Lok Sabha); Whistle Blowers Protection Act 2014; Central Bureau of Investigation (CBI) superintendence in corruption cases under PC Act.
2. Lokpal & Lokayuktas Act 2013: Statutory anti-corruption ombudsman; Selection committee (PM, Speaker of LS, LOP in LS, CJI or nominee, eminent jurist); Composition (Chairperson + max 8 members, 50% judicial members, 50% SC/ST/OBC/Minorities/Women); Jurisdiction: Covers Prime Minister (with in-camera hearing and 2/3rd bench approval for foreign affairs/atomic/space), Ministers, MPs, Group A/B/C/D officers. Andhra Pradesh Lokayukta Act (Lokayukta and Upa-Lokayukta inquiring into allegations of corruption against public servants and political executives in AP).
3. Administrative Reforms Commissions: First ARC (1966 chaired by Morarji Desai / K. Hanumanthaiah); Second ARC (2005 chaired by M. Veerappa Moily) - 15 reports including: Report 1 ("Right to Information: Master Key to Good Governance"), Report 4 ("Ethics in Governance"), Report 6 ("Local Governance"), Report 11 ("Promoting e-Governance: The SMART Way Forward" - Simple, Moral, Accountable, Responsive, Transparent).
4. Direct Benefit Transfer (DBT) & JAM Trinity: Pradhan Mantri Jan Dhan Yojana (PMJDY - universal banking access, overdraft, RuPay card), Aadhaar (biometric digital identity, Section 7 of Aadhaar Act for subsidies), Mobile connectivity; Aadhaar-Enabled Payment System (AePS), Public Financial Management System (PFMS - end-to-end fund tracking, just-in-time releases), elimination of ghost beneficiaries in PDS and welfare pensions.
`
    },
    {
      title: 'e-Governance Initiatives: Digital India, Open Data & Andhra Pradesh Model (Sachivalayams & RTGS)',
      count: 5,
      scope: `
1. Digital India & National e-Governance Architectures: 9 pillars of Digital India; National e-Governance Plan (NeGP 2.0 / e-Kranti); Digital Public Infrastructure (DPI / "India Stack": Aadhaar identity layer, UPI payment layer, DigiLocker data verification layer); BharatNet (broadband to Gram Panchayats); Common Services Centres (CSCs); Open Government Data (OGD) platform; UMANG (Unified Mobile App for New-Age Governance); BHASHINI (AI-led Indian language translation mission).
2. Andhra Pradesh e-Governance Evolution & Landmark Systems:
   - Early Pioneering: e-Seva (2001 - one-stop G2C utility payments and service delivery); MeeSeva (2011 - "At your service", digitally signed caste, income, residence certificates delivered across kiosks).
   - e-Pragati (Andhra Pradesh State Enterprise Architecture - APSEA, aligned with TOGAF, integrating over 33 government departments and hundreds of services into a single unified citizen view).
3. Decentralized Grassroots Governance in AP:
   - AP Grama Sachivalayam and Ward Sachivalayam System: Established across rural and urban AP, creating dedicated village/ward secretariats with permanent functional functionaries (Panchayat Secretary, Village Revenue Officer, Digital Assistant, Welfare Assistant, Agriculture/Horticulture Assistant, Mahila Police); delivering over 500 government services at the doorstep within guaranteed citizen service timelines (SLA).
   - Public Grievance Redress: Spandana / Meekosam portal (tracking petitions with unique tracking ID, mandated weekly grievance meetings at Collectorates and Secretariats).
   - Real Time Governance Society (RTGS): Located at Amaravati; state-of-the-art data analytics centre integrating satellite imagery, IoT sensors, weather forecasting, automated call centres, CCTV feeds and CM Dashboards for real-time disaster management and welfare delivery monitoring. AP Drone Policy 2024 and Amaravati Drone City for public utility, agriculture spraying, and disaster surveillance.
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 5.4 Public Policy, Good Governance & e-Governance ===`);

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

generateExam5_4()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
