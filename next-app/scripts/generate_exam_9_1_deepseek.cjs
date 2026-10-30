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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Verbal Reasoning: Number & Letter Series, Coding-Decoding, Blood Relations, Analogy, Classification, Syllogisms & Mathematical Operations.
Follow the modern APPSC pattern strictly:
1. Multi-Statement / Coded Evaluation: Format statements or coded conditions using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following / Table format: Use clean, structured HTML tables where appropriate:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Word / Code / Expression)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Pattern / Meaning / Relation)</th>
       </tr>
     </thead>
     <tbody>
       <tr><td style="padding: 8px 12px; border: 1px solid #cbd5e1;">A. Item 1</td><td style="padding: 8px 12px; border: 1px solid #cbd5e1;">1. Match 1</td></tr>
     </tbody>
   </table>
3. Assertion (A) & Reason (R) or Multi-Conclusion Syllogisms:
   Conclusions format:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Conclusion I...</li>
     <li style="margin-bottom: 6px; display: list-item;">Conclusion II...</li>
   </ol>
4. Every question MUST:
   - Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
   - Include a concise, crisp HTML explanation (under 150 words) with the core logical derivation or mathematical steps.
   - Use single quotes '...' for words/codes inside strings. NEVER use unescaped double quotes inside strings.
   - Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5, attempt = 1) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions) - Attempt ${attempt}...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 Mental Ability exam topic:
Sub-topic: "${batchTitle}"
Scope & Verbal Reasoning Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Step Pattern / Coded Relation: 2 questions
- Match the Following or Fictitious Language Decoding (with styled table): 1 question
- Multi-Conclusion / Conditional Reasoning: 1 question
- Direct Complex Puzzle / Series: 1 question

CRITICAL: Return strictly valid JSON. Keep each explanation crisp and concise (under 120 words). Inside JSON strings, use single quotes instead of double quotes for words or codes.
Return your response strictly as a JSON object:
{
  "questions": [
    {
      "archetype": "Multi-Step" | "Match the Following" | "Syllogism" | "Series",
      "question_text": "<p>...question text with HTML formatting...</p>",
      "explanation": "<p><strong>Correct Answer: (...)</strong></p><p>...step-by-step derivation...</p>",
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

async function generateExam9_1() {
  const EXAM_ID = 4935;

  const BATCHES = [
    {
      title: 'Number Series, Alpha-Numeric Sequences & Complex Coding-Decoding',
      count: 5,
      scope: `
1. Advanced Number Series: Differences of differences, geometric multiplier plus constant (e.g. *2 + 3), alternate interleaving series, cubes and squares plus/minus n, prime number intervals, triangular numbers.
2. Alphabet & Alpha-Numeric Series: Positional values (A=1 to Z=26, reverse Z=1 to A=26); Letter-number combinations; Missing term identification.
3. Complex Coding-Decoding:
   - Letter Shifting: Mixed shifts with forward/reverse alternating additions.
   - Opposite Letter Coding: Pairs summing to 27 (A-Z, B-Y, C-X, D-W, E-V, F-U, G-T, H-S, I-R, J-Q, K-P, L-O, M-N).
   - Word / Fictitious Language Decoding: Deciphering common words and codes across multiple statements (e.g. "tin min kin" means "books are great", "kin ro din" means "read great stories", find code for "great" and "read").
   - Matrix or substitution coding.
`
    },
    {
      title: 'Analogy, Classification (Odd One Out) & Coded Blood Relations',
      count: 5,
      scope: `
1. Analogy: Semantic / Word Analogy (Worker and Tool, Instrument and Measurement, Quantity and Unit, Country-Capital-Currency, Anatomy and Pathology); Number Analogy (operations on digits, powers, composite properties); Letter Analogy.
2. Classification / Odd One Out: Group of 4 items where 3 share an underlying mathematical, grammatical, or scientific principle and 1 does not fit.
3. Blood Relations:
   - Direct Family Tree Puzzles: Generation gaps, maternal vs paternal relations (nephew, niece, brother-in-law, sister-in-law, maternal uncle, father-in-law).
   - Pointing / Indicating Type: "Pointing to a photograph, a woman says: 'He is the only son of the father-in-law of my only brother's wife'..."
   - Coded Blood Relations: Deciphering expressions using symbols like +, -, *, /, %, e.g., "P + Q means P is the father of Q; P - Q means P is the mother of Q; P * Q means P is the brother of Q; P / Q means P is the sister of Q. Which of the following expressions shows that M is the maternal grandmother of T?"
`
    },
    {
      title: 'Syllogisms (Venn Deductions), Mathematical Operations & Ranking Tests',
      count: 5,
      scope: `
1. Categorical Syllogisms: Statements containing "All", "Some", "No", "Some... not"; Multi-statement (2 or 3 statements) and 2 or 3 conclusions; Venn diagram deduction method; Either-or complementary pairs (Some A are B and No A is B); Definite conclusions vs possibility cases.
2. Mathematical Operations & Symbol Substitution: Interchanging operational symbols (+ becomes *, - becomes /, etc.) or interchanging digits/numbers; Evaluating expressions strictly adhering to BODMAS / PEMDAS rule; Finding correct equation among options.
3. Ranking & Order: Total number of persons in a row when one person's rank from left and right is given (Total = Left + Right - 1); Interchanging positions between two persons in a row; Relative comparison of heights, weights, or ages of 5-6 individuals with multi-statement clues.
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 9.1 Verbal Reasoning ===`);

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

generateExam9_1()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
