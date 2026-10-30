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

const SYSTEM_PROMPT = `You are a premier statistical and quantitative aptitude question paper setter for the Andhra Pradesh Public Service Commission (APPSC) General Studies & Mental Ability (Paper-I) examination.

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Tabulation & Classification of Data: Frequency Tables, Class Intervals, Cumulative Frequencies & Tabular Data Interpretation.
Follow the modern APPSC pattern strictly:
1. Multi-Statement / Tabular Evaluation: Format statements or numbered items using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Data Tables: Render clean, structured HTML tables for tabular data interpretation:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">Class Interval / Category</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: center;">Frequency</th>
       </tr>
     </thead>
     <tbody>
       <tr><td style="padding: 8px 12px; border: 1px solid #cbd5e1;">0 - 10</td><td style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: center;">5</td></tr>
     </tbody>
   </table>
3. Match the Following / Table format: Use clean, structured HTML tables with List-I and List-II where applicable.
4. Every question MUST:
   - Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
   - Include a concise, crisp HTML explanation (under 150 words) with complete mathematical formulas and arithmetic steps.
   - Use single quotes '...' for words/codes inside strings. NEVER use unescaped double quotes inside strings.
   - Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5, attempt = 1) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions) - Attempt ${attempt}...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 Mental Ability exam topic:
Sub-topic: "${batchTitle}"
Scope & Tabulation / Statistics Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement / Statistical Theory: 1 question
- Tabular Data Problem (with styled HTML table): 2 questions
- Match the Following or Cumulative Calculation: 1 question
- Direct Computational / Percentage Ratio Question: 1 question

CRITICAL: Return strictly valid JSON. Keep each explanation crisp and concise (under 120 words). Inside JSON strings, use single quotes instead of double quotes for labels or names.
Return your response strictly as a JSON object:
{
  "questions": [
    {
      "archetype": "Tabular Problem" | "Multi-Statement" | "Match the Following" | "Calculation",
      "question_text": "<p>...question text with HTML formatting and tables...</p>",
      "explanation": "<p><strong>Correct Answer: (...)</strong></p><p>...step-by-step arithmetic deduction...</p>",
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

async function generateExam10_1() {
  const EXAM_ID = 4938;

  const BATCHES = [
    {
      title: 'Classification of Data, Table Anatomy & Frequency Distributions',
      count: 5,
      scope: `
1. Classification of Statistical Data: Qualitative (attributes), Quantitative (numerical magnitudes), Chronological (time-series), Geographical (spatial). Primary data vs Secondary data.
2. Anatomy of a Formal Statistical Table: Table number, Title, Stub (row headings and descriptions), Caption (column headings and sub-headings), Body (numerical data cells), Unit of measurement, Headnote, Footnote, Source note.
3. Frequency Distribution Mechanics: Discrete vs Continuous frequency distribution; Exclusive method (overlapping class intervals e.g. 10-20, 20-30; upper limit excluded) vs Inclusive method (non-overlapping e.g. 10-19, 20-29; converted to continuous by adjusting class boundaries with +/- 0.5); Class Mark / Mid-value = (Lower Limit + Upper Limit) / 2; Class width / magnitude = Upper Boundary - Lower Boundary; Sturges\' Rule for number of classes: k = 1 + 3.322 * log10(N).
`
    },
    {
      title: 'Cumulative Frequencies (Less-than / More-than) & Bivariate Cross-Tabulation',
      count: 5,
      scope: `
1. Cumulative Frequency Distribution:
   - "Less than" cumulative frequency (accumulated starting from the lowest class to highest, plotted against upper class boundaries).
   - "More than" cumulative frequency (accumulated starting from highest class to lowest, plotted against lower class boundaries).
   - Median determination: The x-coordinate of the point of intersection of the "Less than" ogive and "More than" ogive corresponds exactly to the Median of the distribution.
2. Relative & Percentage Frequencies: Relative frequency = (Class frequency f_i) / (Total frequency N); Percentage frequency = Relative frequency * 100%; Cumulative percentage frequency.
3. Two-Way Tables (Cross-Tabulations): Bivariate frequency distributions analyzing joint distributions of two qualitative or quantitative variables; Marginal totals, cell frequencies, conditional percentages.
`
    },
    {
      title: 'Tabular Data Interpretation (DI): Ratios, Percentages & Growth Rates',
      count: 5,
      scope: `
1. Tabular Data Interpretation Scenarios: Multi-column statistical tables displaying annual financial, demographic, agricultural, or educational parameters across different categories or years.
2. Core Analytical Calculations:
   - Percentage change / Growth rate: [(Final Value - Initial Value) / Initial Value] * 100%.
   - Percentage share / Composition: (Individual Category Value / Total Aggregate Value) * 100%.
   - Ratio comparisons: Simplifying ratios of values between different years or categories.
   - Weighted averages across categories based on tabular frequencies.
   - Identifying years of maximum percentage growth vs maximum absolute growth.
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 10.1 Tabulation & Classification of Data ===`);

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

generateExam10_1()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
