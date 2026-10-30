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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Measures of Central Tendency: Arithmetic Mean (properties, combined mean), Median (formula for grouped data, quartiles), Mode (formula, empirical relation Mode = 3Median - 2Mean), Geometric & Harmonic Mean.
Follow the modern APPSC pattern strictly:
1. Multi-Statement / Mathematical Properties: Format statements or numbered items using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Data Tables: Render clean, structured HTML tables for continuous frequency distributions:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">Class Interval (Marks / Wages)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: center;">Frequency</th>
       </tr>
     </thead>
     <tbody>
       <tr><td style="padding: 8px 12px; border: 1px solid #cbd5e1;">10 - 20</td><td style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: center;">8</td></tr>
     </tbody>
   </table>
3. Match the Following / Table format: Use clean, structured HTML tables with List-I and List-II where applicable.
4. Every question MUST:
   - Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
   - Include a concise, crisp HTML explanation (under 150 words) detailing the exact algebraic formula, substitution, and arithmetic answer.
   - Use single quotes '...' for words/codes inside strings. NEVER use unescaped double quotes inside strings.
   - Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5, attempt = 1) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions) - Attempt ${attempt}...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 Mental Ability exam topic:
Sub-topic: "${batchTitle}"
Scope & Central Tendency Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement / Mathematical Properties: 1 question
- Grouped Table Calculation Problem (with styled HTML table): 2 questions
- Match the Following or Skewness Relationship: 1 question
- Direct Computational / Combined Mean / Empirical Formula: 1 question

CRITICAL: Return strictly valid JSON. Keep each explanation crisp and concise (under 120 words). Inside JSON strings, use single quotes instead of double quotes for labels or names.
Return your response strictly as a JSON object:
{
  "questions": [
    {
      "archetype": "Calculation" | "Grouped Problem" | "Multi-Statement" | "Match the Following",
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

async function generateExam10_3() {
  const EXAM_ID = 4940;

  const BATCHES = [
    {
      title: 'Arithmetic Mean (AM), Weighted Mean, Combined Mean & Mathematical Theorems',
      count: 5,
      scope: `
1. Arithmetic Mean Formulas:
   - Direct: x_bar = sum(x) / N (ungrouped) or sum(f*x) / sum(f) (grouped).
   - Step-Deviation: x_bar = A + [sum(f*u) / N] * h, where u = (x - A) / h.
   - Weighted Mean: x_bar_w = sum(w*x) / sum(w).
   - Combined Mean: x_bar_12 = (N1*x_bar_1 + N2*x_bar_2) / (N1 + N2).
2. Four Invariable Mathematical Theorems of Arithmetic Mean:
   - Theorem 1: The algebraic sum of the deviations of a set of values from their arithmetic mean is zero: sum(x_i - x_bar) = 0.
   - Theorem 2: The sum of the squares of the deviations of observations is minimum when taken from the arithmetic mean: sum(x_i - A)^2 is minimum when A = x_bar.
   - Theorem 3: If each observation is shifted by adding/subtracting constant 'c', new mean = old mean +/- c.
   - Theorem 4: If each observation is scaled by multiplying/dividing by constant 'c', new mean = old mean * c (or / c).
`
    },
    {
      title: 'Median, Quartiles, Deciles & Grouped Frequency Interpolation',
      count: 5,
      scope: `
1. Median (Positional Average): Value of the middle item when observations are arranged in ascending/descending order.
   - Ungrouped data: N odd -> ((N+1)/2)-th term; N even -> average of (N/2)-th and ((N/2)+1)-th terms.
   - Grouped continuous frequency distribution: Median Class has CF >= N/2; Formula: Median = L + [(N/2 - CF) / f] * h, where L = lower boundary of median class, CF = cumulative frequency of preceding class, f = simple frequency of median class, h = class width.
2. Partition Values:
   - Lower Quartile (Q1) = L + [(N/4 - CF) / f] * h.
   - Upper Quartile (Q3) = L + [(3N/4 - CF) / f] * h.
   - Interquartile Range = Q3 - Q1; Semi-Interquartile Range (Quartile Deviation) = (Q3 - Q1) / 2.
3. Merits: Unaffected by extreme outlier values; only average suitable for open-ended classes; preferred for measuring qualitative attributes (intelligence, poverty).
`
    },
    {
      title: 'Mode, Skewness, Empirical Relationship & Geometric / Harmonic Means',
      count: 5,
      scope: `
1. Mode (Value of Maximum Frequency):
   - Grouped continuous data: Modal Class has maximum frequency f1; Formula: Mode = L + [(f1 - f0) / (2*f1 - f0 - f2)] * h, where f0 = frequency of preceding class, f2 = frequency of succeeding class.
   - Merits: Best measure for commercial goods, ready-made clothing, shoe sizing.
2. Empirical Relationship & Distribution Skewness:
   - Karl Pearson\'s Empirical Formula: Mode = 3*Median - 2*Mean, or Mean - Mode = 3*(Mean - Median).
   - Symmetrical Distribution: Mean = Median = Mode.
   - Positively Skewed (Right-skewed, long tail on right): Mean > Median > Mode.
   - Negatively Skewed (Left-skewed, long tail on left): Mode > Median > Mean.
3. Geometric Mean (GM) & Harmonic Mean (HM):
   - GM = (x1 * x2 * ... * xn)^(1/n); best for ratios, rates of change, compound growth rates.
   - HM = n / [sum(1/x_i)]; best for average speed across equal distances and average prices.
   - Relationship: For positive unequal observations: AM > GM > HM; For two numbers: AM * HM = GM^2.
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 10.3 Basic Statistics: Central Tendency ===`);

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

generateExam10_3()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
