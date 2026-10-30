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

const SYSTEM_PROMPT = `You are a premier reasoning and aptitude question paper setter for the Andhra Pradesh Public Service Commission (APPSC) General Studies & Mental Ability (Paper-I) examination.

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Logical Interpretation: Statements & Arguments, Statement & Assumptions, Statement & Conclusions, Courses of Action & Cause and Effect.
Follow the modern APPSC pattern strictly:
1. Multi-Statement / Argument / Assumption Evaluation: Format items using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Argument / Assumption / Course of Action text...</li>
   </ol>
2. Match the Following / Table format: Use clean, structured HTML tables where appropriate:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Scenario / Statement)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Logical Classification / Relationship)</th>
       </tr>
     </thead>
     <tbody>
       <tr><td style="padding: 8px 12px; border: 1px solid #cbd5e1;">A. Item 1</td><td style="padding: 8px 12px; border: 1px solid #cbd5e1;">1. Match 1</td></tr>
     </tbody>
   </table>
3. Assertion (A) & Reason (R) or Standard Logical Evaluation: Format options as standard APPSC/UPSC pattern:
   (a) Only I is strong / implicit / follows
   (b) Only II is strong / implicit / follows
   (c) Either I or II is strong / implicit / follows
   (d) Both I and II are strong / implicit / follow (or Neither follows)
4. Every question MUST:
   - Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
   - Include a concise, crisp HTML explanation (under 150 words) detailing why each argument, assumption or course of action is valid or invalid based on critical reasoning.
   - Use single quotes '...' for words/phrases inside strings. NEVER use unescaped double quotes inside strings.
   - Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5, attempt = 1) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions) - Attempt ${attempt}...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 Mental Ability exam topic:
Sub-topic: "${batchTitle}"
Scope & Critical Reasoning Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Statement & Arguments / Assumptions: 2 questions
- Match the Following or Logical Relationship Table (with styled HTML table): 1 question
- Assertion & Reason / Course of Action: 1 question
- Cause & Effect / Complex Deductive Scenario: 1 question

CRITICAL: Return strictly valid JSON. Keep each explanation crisp and concise (under 120 words). Inside JSON strings, use single quotes instead of double quotes for labels or phrases.
Return your response strictly as a JSON object:
{
  "questions": [
    {
      "archetype": "Statement & Arguments" | "Statement & Assumptions" | "Course of Action" | "Cause & Effect",
      "question_text": "<p>...question text with HTML formatting...</p>",
      "explanation": "<p><strong>Correct Answer: (...)</strong></p><p>...critical reasoning breakdown...</p>",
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

  try {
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
        max_tokens: 8000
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
  } catch (err) {
    if (attempt < 3) {
      console.warn(`Attempt ${attempt} failed with: ${err.message}. Retrying in 2 seconds...`);
      await new Promise(r => setTimeout(r, 2000));
      return callDeepSeekBatch(batchTitle, batchScope, count, attempt + 1);
    }
    throw err;
  }
}

async function generateExam9_3() {
  const EXAM_ID = 4937;

  const BATCHES = [
    {
      title: 'Statements and Strong vs Weak Arguments',
      count: 5,
      scope: `
1. Criteria for Strong Arguments: Must be directly relevant to the central question; based on proven empirical facts, constitutional principles, economic viability, or established human values; realistic and practical.
2. Criteria for Weak Arguments: Irrelevant to the core problem; based on personal dogma, superstitions, mere emotional sentiments, ambiguous generalisations, simple imitation without considering domestic conditions, or simple restatement of the question.
3. Realistic public policy and socio-economic governance scenarios (e.g. banning private coaching, privatizing public transport, mandatory agricultural solarization, free higher education).
`
    },
    {
      title: 'Statements & Implicit Assumptions and Statement & Direct Conclusions',
      count: 5,
      scope: `
1. Statement & Assumptions: An assumption is an unstated, implicit premise taken for granted by the speaker before uttering the statement; Must not be an absurd leap or external extraneous assumption; Notices, advertisements, warnings, appeals always assume people will read and respond; Cause-and-effect assumptions.
2. Statement & Conclusions: A conclusion must be a direct, necessary logical consequence derived strictly from the premises stated; Over-generalizations using words like "only", "all", "never", "definitely" are usually invalid unless explicitly backed by premise; Probable vs definite conclusions.
`
    },
    {
      title: 'Statements and Courses of Action & Cause and Effect Reasoning',
      count: 5,
      scope: `
1. Courses of Action: Administrative or practical measures to resolve a problem or improve a situation. Valid course of action must: (1) address the root problem directly, (2) be practically feasible to implement, (3) be proportionate and not disproportionately extreme or create a worse problem.
2. Cause and Effect: Evaluating two statements to determine:
   (a) Statement I is the cause and Statement II is its effect.
   (b) Statement II is the cause and Statement I is its effect.
   (c) Both statements are independent causes.
   (d) Both statements are effects of independent causes (or effects of a common cause).
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 9.3 Logical Interpretation ===`);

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

generateExam9_3()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
