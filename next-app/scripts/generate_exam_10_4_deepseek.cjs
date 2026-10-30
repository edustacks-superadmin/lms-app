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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Measures of Dispersion: Range, Quartile Deviation, Mean Deviation, Variance, Standard Deviation, Coefficient of Variation (CV) & Data Interpretation.
Follow the modern APPSC pattern strictly:
1. Multi-Statement / Mathematical Properties: Format statements or numbered items using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Data Tables: Render clean, structured HTML tables where data interpretation or frequency distributions are tested:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">Factory / Batch</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: center;">Mean (x̄)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: center;">Standard Deviation (σ)</th>
       </tr>
     </thead>
     <tbody>
       <tr><td style="padding: 8px 12px; border: 1px solid #cbd5e1;">Batch A</td><td style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: center;">50</td><td style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: center;">10</td></tr>
     </tbody>
   </table>
3. Match the Following / Table format: Use clean, structured HTML tables with List-I and List-II where applicable.
4. Every question MUST:
   - Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
   - Include a concise, crisp HTML explanation (under 150 words) detailing algebraic formulas, substitution, and exact arithmetic answers.
   - Use single quotes '...' for words/codes inside strings. NEVER use unescaped double quotes inside strings.
   - Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5, attempt = 1) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions) - Attempt ${attempt}...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 Mental Ability exam topic:
Sub-topic: "${batchTitle}"
Scope & Dispersion / Advanced DI Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement / Statistical Properties: 1 question
- Table / Dataset Computational Problem (with styled HTML table): 2 questions
- Match the Following or Consistency / CV Comparison: 1 question
- Direct Formula / Variance / Standard Deviation Calculation: 1 question

CRITICAL: Return strictly valid JSON. Keep each explanation crisp and concise (under 120 words). Inside JSON strings, use single quotes instead of double quotes for labels or names.
Return your response strictly as a JSON object:
{
  "questions": [
    {
      "archetype": "Calculation" | "Table Problem" | "Multi-Statement" | "Match the Following",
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

async function generateExam10_4() {
  const EXAM_ID = 4941;

  const BATCHES = [
    {
      title: 'Range, Quartile Deviation & Mean Deviation from Mean and Median',
      count: 5,
      scope: `
1. Absolute vs Relative Dispersion: Absolute measures have physical units (meters, rupees); Relative measures are pure unit-free ratios/coefficients used to compare two series with different units or different means.
2. Range: Range = L - S; Coefficient of Range = (L - S) / (L + S).
3. Quartile Deviation (QD / Semi-Interquartile Range): QD = (Q3 - Q1) / 2; Coefficient of QD = (Q3 - Q1) / (Q3 + Q1); covers middle 50% of the distribution; unaffected by extreme outliers.
4. Mean Deviation (MD / Average Deviation):
   - Formula: MD = [sum |x_i - A|] / N, where A can be Mean, Median, or Mode.
   - Crucial Mathematical Property: The sum of absolute deviations of observations is MINIMUM when taken from the MEDIAN. Hence, Mean Deviation is mathematically best and least when computed from the Median.
   - Coefficient of MD = (MD from Median) / Median or (MD from Mean) / Mean.
`
    },
    {
      title: 'Variance, Standard Deviation (SD) & Mathematical Properties',
      count: 5,
      scope: `
1. Standard Deviation (sigma): Root Mean Square Deviation from Arithmetic Mean, introduced by Karl Pearson (1893); Formula: sigma = sqrt[ sum(x - x_bar)^2 / N ] = sqrt[ (sum x^2)/N - (x_bar)^2 ]; Variance = sigma^2.
2. Fundamental Theorems on Standard Deviation:
   - Invariant under Change of Origin: Adding or subtracting a constant 'c' to each observation leaves SD and Variance completely unchanged.
   - Dependent on Change of Scale: Multiplying or dividing each observation by a constant 'c' multiplies/divides the new SD by |c|, and the new Variance by c^2.
   - Standard Deviation of First 'n' Natural Numbers (1, 2, ..., n): Mean = (n+1)/2; Variance = (n^2 - 1) / 12; SD = sqrt[(n^2 - 1) / 12].
   - Empirical Normal Distribution Intervals: Mean +/- 1 sigma contains ~68.27% of observations; Mean +/- 2 sigma contains ~95.45%; Mean +/- 3 sigma contains ~99.73%.
`
    },
    {
      title: 'Coefficient of Variation (CV) & Advanced Multi-Table Data Interpretation',
      count: 5,
      scope: `
1. Coefficient of Variation (CV):
   - Formula: CV = (Standard Deviation / Arithmetic Mean) * 100% = (sigma / x_bar) * 100%.
   - Consistency & Stability Rule: A distribution or group with smaller CV is described as more consistent, more uniform, more homogeneous, and more stable; A group with higher CV has greater variability, less consistency.
2. Comprehensive Mixed Data Interpretation:
   - Tabular dataset showing mean wages, number of workers, and variance across two factories or departments; Determining which factory has larger total wage bill vs which factory has greater wage inequality / variability.
   - Combined Mean and Combined Variance calculations across two subgroups: N1, N2, x_bar_1, x_bar_2, sigma_1, sigma_2.
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 10.4 Measures of Dispersion & Data Interpretation ===`);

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

generateExam10_4()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
