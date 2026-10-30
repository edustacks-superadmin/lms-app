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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Union & State Executive, Legislature & Judiciary.
Follow the modern APPSC pattern strictly:
1. Multi-Statement Evaluation ("Consider the following statements... Which of the statements given above is/are correct?"). Must format statement lists using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following: Use clean, structured HTML tables with List-I and List-II:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Offices / Articles / Jurisdictions)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Constitutional Provisions / Powers)</th>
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
4. Constitutional Articles, Procedural powers or Judicial Precedents.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading, citing relevant Articles, Constitutional Provisions and Commissions/Judgments.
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
- Procedural / Article / Conceptual: 1 question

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

async function generateExam5_2() {
  const EXAM_ID = 4920;

  const BATCHES = [
    {
      title: 'Union & State Executive: President, Governor, PM & Council of Ministers',
      count: 5,
      scope: `
1. President of India: Electoral College (Art 54 - elected members of LS, RS, and State Legislative Assemblies including Delhi & Puducherry; nominated members and Legislative Councils excluded); System of proportional representation by single transferable vote; Impeachment (Art 61 - quasi-judicial procedure initiated in either House with 1/4th members signing, passed by 2/3rd majority of total membership of each House); Ordinance making power (Art 123 - co-extensive with legislative power, subject to judicial review per DC Wadhwa / Krishna Kumar Singh); Pardoning power (Art 72 - covers court martial, death sentence, Union laws; Kehar Singh and Epuru Sudhakar cases on judicial review).
2. Vice President: Ex-officio Chairman of Rajya Sabha (Art 64); Electoral College (elected and nominated members of both Houses; no state representation); Removal by effective majority in RS and agreed by LS (Art 67).
3. Prime Minister & Council of Ministers: Art 74 (aid and advice binding on President after 42nd/44th CAA), Art 75 (collective responsibility to Lok Sabha); 91st CAA 2003 (total ministers cannot exceed 15% of Lok Sabha/Assembly strength; minimum 12 for States); Attorney General of India (Art 76 - right of audience in all courts, right to speak in Parliament without right to vote).
4. Governor of State: Dual role (constitutional head and Union representative); Appointed by President under warrant (Art 155), holds office during pleasure of President (B.P. Singhal case); Discretionary powers (Art 163 - Governor's decision final); Assent to bills (Art 200 - assent, withhold, return, or reserve for President under Art 201); Pardoning power (Art 161 - cannot pardon death sentence though can suspend/remit/commute, no court martial jurisdiction); Advocate General (Art 165); Sarkaria and Punchhi Commissions recommendations on Governor appointment and tenure.
`
    },
    {
      title: 'Union Parliament & State Legislature: Structure, Procedures & Committees',
      count: 5,
      scope: `
1. Composition & Organization: Lok Sabha (maximum strength, territorial constituencies, 84th CAA 2001 freezing delimitation until 2026, 104th CAA ending Anglo-Indian reservation), Rajya Sabha (permanent house, 1/3rd retire every 2 years, 12 nominated by President for literature, science, art, social service). Disqualifications under Art 102 and Representation of the People Act (RPA) 1951.
2. Presiding Officers & Powers: Speaker of Lok Sabha (elected by simple majority, decides Money Bill under Art 110 which is final and cannot be questioned in court, presides over Joint Sitting under Art 108, decides Anti-Defection 10th Schedule cases subject to judicial review per Kihoto Hollohan 1992); Deputy Speaker; Chairman of Rajya Sabha.
3. Legislative Procedure & Types of Bills: Ordinary Bills, Money Bills (Art 109 & 110 - introduced only in Lok Sabha on President recommendation; Rajya Sabha has 14 days to recommend, cannot amend or reject), Financial Bills Type I (Art 117(1)) and Type II (Art 117(3)), Constitutional Amendment Bills (Art 368 - no joint sitting). Joint Sitting (Art 108 - summoned by President, presided by Speaker, passed by simple majority of members present and voting).
4. Parliamentary Committees: Public Accounts Committee (PAC - 22 members: 15 LS + 7 RS, chairman from opposition, examines CAG audit reports); Estimates Committee (30 members, all from Lok Sabha, examines economies in expenditure); Committee on Public Undertakings (COPU - 22 members: 15 LS + 7 RS); Departmentally Related Standing Committees (24 DRSCs).
5. State Legislature & Legislative Councils: Bicameral vs Unicameral; Creation and abolition of Legislative Councils (Article 169 - State Assembly passes resolution by special majority, followed by simple majority Act of Parliament; AP Legislative Council history - created 1958, abolished 1985, revived 2007).
`
    },
    {
      title: 'Judiciary: Supreme Court, High Courts, Subordinate Courts & Judicial Review',
      count: 5,
      scope: `
1. Supreme Court of India: Establishment under Art 124; Appointment of Judges & Collegium System: First Judges Case (1981 - executive primacy), Second Judges Case (1993 - CJI + 2 senior-most judges primacy), Third Judges Case (1998 - CJI + 4 senior-most judges collegium for SC, CJI + 2 for HC), 99th CAA & NJAC struck down in Fourth Judges Case (2015); Removal of Judges under Judges Inquiry Act 1968 (special majority in each House).
2. Jurisdictions of the Supreme Court: Original Jurisdiction (Art 131 - federal disputes between Centre and States or between States, excluding water disputes and pre-constitution treaties); Appellate Jurisdiction (Art 132, 133, 134); Advisory Jurisdiction (Art 143 - President seeks opinion, SC advice not binding); Special Leave Petition (Art 136); Court of Record & Contempt power (Art 129); Inherent power to do complete justice (Article 142).
3. High Courts & Subordinate Courts: High Courts (Art 214-231, writ jurisdiction under Art 226, power of superintendence under Art 227); Andhra Pradesh High Court (established at Nelapadu, Amaravati following bifurcation); Appointment and transfer of HC judges; Subordinate Courts (District Judges appointed by Governor in consultation with High Court, Art 233).
4. Judicial Review, Activism & Legal Aid: Judicial Review as part of Basic Structure (Art 13, 32, 226, 136); Judicial Activism vs Judicial Overreach; Public Interest Litigation (PIL / Epistolary jurisdiction originated by Justices P.N. Bhagwati and V.R. Krishna Iyer); National Legal Services Authority (NALSA) Act 1987, Lok Adalats (statutory status, award is final and binding as civil court decree, no appeal), Gram Nyayalayas Act 2008.
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 5.2 Union & State Executive, Legislature & Judiciary ===`);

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

generateExam5_2()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
