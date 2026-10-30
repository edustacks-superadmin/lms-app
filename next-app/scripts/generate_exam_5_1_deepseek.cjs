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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Indian Polity & Constitution: Constitutional Framework, Preamble, Fundamental Rights, DPSP, Fundamental Duties & Basic Structure Doctrine.
Follow the modern APPSC pattern strictly:
1. Multi-Statement Evaluation ("Consider the following statements... Which of the statements given above is/are correct?"). Must format statement lists using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following: Use clean, structured HTML tables with List-I and List-II:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Articles / Landmark Judgments)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Constitutional Provisions / Doctrine)</th>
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
4. Constitutional Articles, Writs or Judicial Precedents.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading, citing relevant Articles, Constitutional Amendments and Supreme Court rulings.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Constitutional Law Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Constitutional Article / Case Law: 1 question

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

async function generateExam5_1() {
  const EXAM_ID = 4919;

  const BATCHES = [
    {
      title: 'Making of Constitution, Preamble & Constitutional Features',
      count: 5,
      scope: `
1. Constituent Assembly & Making: Cabinet Mission Plan 1946; First meeting 9 Dec 1946 (Dr. Sachchidananda Sinha interim President; Dr. Rajendra Prasad elected President); Objectives Resolution moved by Jawaharlal Nehru on 13 Dec 1946 (adopted 22 Jan 1947); Drafting Committee headed by Dr. B.R. Ambedkar; Adoption on 26 Nov 1949 and full commencement on 26 Jan 1950.
2. Preamble: Sovereign, Socialist, Secular, Democratic, Republic; Justice (social, economic, political), Liberty, Equality, Fraternity. Words added by 42nd Constitutional Amendment Act 1976: "Socialist", "Secular", and "Integrity". Judicial status: Berubari Union case 1960 (not part of Constitution) vs Kesavananda Bharati case 1973 (integral part of Constitution, subject to amendment under Art 368 without altering basic structure) vs LIC of India case 1995. Non-justiciable nature.
3. Major Sources & Schedules: UK (Parliamentary system, Rule of Law, single citizenship, writs), USA (Fundamental Rights, Judicial Review, impeachment of President), Ireland (DPSP, nomination of Rajya Sabha members), Canada (Federation with strong centre, advisory jurisdiction of SC), Australia (Concurrent List, joint sitting of Parliament), South Africa (procedure for amendment). Schedules: 5th Schedule (Scheduled Areas), 6th Schedule (Tribal areas in Assam, Meghalaya, Tripura, Mizoram), 7th Schedule (3 lists), 10th Schedule (Anti-Defection Law, 52nd CAA 1985 & 91st CAA 2003).
`
    },
    {
      title: 'Fundamental Rights (Articles 12-35) & Writ Jurisdiction',
      count: 5,
      scope: `
1. General Provisions & Equality (Articles 12-18): Definition of 'State' under Article 12 (includes statutory and non-statutory authorities like LIC, ONGC); Article 13 (Doctrine of Severability, Doctrine of Eclipse, laws violating FRs are void); Article 14 (Equality before law - British, and Equal protection of laws - US); Article 15 (Prohibition of discrimination on grounds only of religion, race, caste, sex, place of birth; 103rd CAA 10% EWS reservation under Art 15(6) and 16(6)); Article 16 (Equal opportunity in public employment); Article 17 (Abolition of untouchability - absolute right); Article 18 (Abolition of titles).
2. Right to Freedom & Life (Articles 19-22): Article 19 (6 freedoms with reasonable restrictions under 19(2)-19(6)); Article 20 (Protection against ex-post facto laws, double jeopardy, self-incrimination); Article 21 (Protection of Life & Personal Liberty; A.K. Gopalan vs State of Madras - procedure established by law vs Maneka Gandhi vs UOI 1978 - due process of law and just, fair and reasonable procedure; K.S. Puttaswamy judgment 2017 - Right to Privacy as fundamental right under Art 21); Article 21A (Right to Education, inserted by 86th CAA 2002); Article 22 (Protection against arrest and preventive detention safeguards).
3. Religious, Educational Rights & Writs (Articles 25-32): Article 25 (Freedom of conscience, profession, practice, propagation - subject to public order, morality, health); Article 29 & 30 (Minority rights to establish and administer educational institutions); Article 32 (Right to Constitutional Remedies - "Heart and Soul of the Constitution" per Dr. Ambedkar). 5 Writs: Habeas Corpus, Mandamus, Prohibition, Certiorari, Quo-Warranto. Difference between Article 32 (SC) and Article 226 (HC) writ jurisdiction (HC writ jurisdiction is wider as it covers legal rights too, but discretionary).
`
    },
    {
      title: 'Directive Principles (DPSP), Fundamental Duties & Basic Structure Doctrine',
      count: 5,
      scope: `
1. Directive Principles of State Policy (Part IV, Articles 36-51): Non-justiciable in court (Art 37) but fundamental in governance of the country. Classification:
   - Socialistic: Art 38 (welfare state), Art 39 (distribution of material resources, prevention of concentration of wealth), Art 39A (equal justice and free legal aid - 42nd CAA), Art 41 (right to work), Art 42, Art 43.
   - Gandhian: Art 40 (Village Panchayats), Art 43 (cottage industries), Art 43B (cooperative societies - 97th CAA), Art 46 (educational/economic interests of SC/ST/weaker sections), Art 47 (prohibition of intoxicating drinks), Art 48 (prohibition of cow slaughter).
   - Liberal-Intellectual: Art 44 (Uniform Civil Code - UCC), Art 45 (early childhood care), Art 48A (protection of forests and wildlife - 42nd CAA), Art 50 (separation of judiciary from executive), Art 51 (promotion of international peace).
2. Fundamental Rights vs DPSP Conflict & Evolution: Champakam Dorairajan 1951, Golaknath 1967, 25th CAA 1971 (Art 31C protecting 39(b) and 39(c)), Kesavananda Bharati 1973, Minerva Mills 1980 (Balance and harmony between Part III and Part IV is part of basic structure).
3. Fundamental Duties (Part IVA, Article 51A): Recommended by Swaran Singh Committee; inserted by 42nd CAA 1976 (10 duties); 11th duty added by 86th CAA 2002 (duty of parent/guardian to provide education to child aged 6-14); non-justiciable; Justice Verma Committee 1999 on legal provisions for enforcement.
4. Basic Structure Doctrine: Kesavananda Bharati (24 April 1973 - 13 judge bench, 7-6 verdict); Indira Nehru Gandhi v. Raj Narain 1975 (free and fair elections); Minerva Mills 1980 (limited amending power, judicial review); Waman Rao 1981 (cut-off date 24 April 1973 for 9th Schedule protection); I.R. Coelho 2007 (laws inserted in 9th schedule after 24 April 1973 are open to judicial review if violating basic structure).
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 5.1 Constitutional Framework, FR, DPSP & Basic Structure ===`);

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

generateExam5_1()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
