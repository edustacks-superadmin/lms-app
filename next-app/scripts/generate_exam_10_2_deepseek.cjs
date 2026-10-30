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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Visual Representation of Data: Bar Diagrams, Pie Charts (Degree angles & Percentages), Histograms, Frequency Polygons & Ogives.
Follow the modern APPSC pattern strictly:
1. Multi-Statement / Diagrammatic Evaluation: Format statements or numbered items using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Data Tables / Visual Data: Render clean, structured HTML tables representing the underlying data of the chart:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">Category / Sector</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: center;">Central Angle / Percentage / Value</th>
       </tr>
     </thead>
     <tbody>
       <tr><td style="padding: 8px 12px; border: 1px solid #cbd5e1;">Item A</td><td style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: center;">108° (30%)</td></tr>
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
Scope & Visual Representation / Chart Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement / Diagrammatic Property: 1 question
- Chart-based Computational Problem (with styled HTML data table): 2 questions
- Match the Following or Geometric Deduction: 1 question
- Direct Degree / Ratio / Percentage Calculation: 1 question

CRITICAL: Return strictly valid JSON. Keep each explanation crisp and concise (under 120 words). Inside JSON strings, use single quotes instead of double quotes for labels or names.
Return your response strictly as a JSON object:
{
  "questions": [
    {
      "archetype": "Chart Problem" | "Multi-Statement" | "Match the Following" | "Calculation",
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

async function generateExam10_2() {
  const EXAM_ID = 4939;

  const BATCHES = [
    {
      title: 'Bar Diagrams (Simple, Multiple, Sub-divided) & Time-Series Line Graphs',
      count: 5,
      scope: `
1. Bar Diagram Types:
   - Simple Bar Chart (one-dimensional representation of discrete categories).
   - Multiple / Grouped Bar Chart (direct side-by-side comparison of related variables across time/category e.g. Production vs Sales).
   - Component / Subdivided Bar Chart (total height represents aggregate, internal segments represent components).
   - Percentage Subdivided Bar Chart (bars of equal 100% height comparing relative proportions of components).
2. Line Graphs (Historigrams): Continuous plotting of time-series data; Multiple line graphs; Reading slopes, identifying peak expansion/contraction periods; Use of false base line when values do not start near zero.
`
    },
    {
      title: 'Pie Charts (Sector Diagrams): Angle Calculations & Percentage Conversions',
      count: 5,
      scope: `
1. Geometry of Pie Charts: Circular area representing 100% total (360° total angle).
2. Fundamental Conversion Formulas:
   - Central Sector Angle = (Component Value / Total Aggregate Value) * 360°.
   - Percentage to Angle: Angle (in degrees) = Percentage * 3.6°.
   - Angle to Percentage: Percentage = (Angle in degrees / 360°) * 100% = Angle * (5/18)%.
3. Multi-sector Data Problems: Calculating total budget or expenditure when one sector\'s value and angle are given; Calculating difference between two sectors; Calculating expenditure on a new category when proportions shift.
`
    },
    {
      title: 'Histograms, Frequency Polygons & Ogives (Cumulative Frequency Curves)',
      count: 5,
      scope: `
1. Histograms: Two-dimensional continuous bar representation where area represents frequency; No gaps between adjacent rectangles; Adjustment for unequal class widths using Frequency Density: Frequency Density = (Class Frequency) / (Class Width); Graphic determination of Mode (Mode is located under the peak rectangle where diagonal intersections meet the horizontal baseline).
2. Frequency Polygons & Curves: Constructed by joining the mid-points of the top of each histogram bar with straight line segments; starts and terminates at the horizontal axis at mid-points of fictitious preceding and succeeding classes of zero frequency so the total area of the polygon equals the area of the histogram.
3. Ogives:
   - "Less than" Ogive (cumulative curve rising from lower left to upper right).
   - "More than" Ogive (cumulative curve descending from upper left to lower right).
   - Graphic Determination of Median: The x-value of the intersection point of "Less than" and "More than" ogives gives the exact Median. Graphic determination of Quartiles (Q1 at N/4, Q3 at 3N/4).
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 10.2 Visual Representation of Data ===`);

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

generateExam10_2()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
