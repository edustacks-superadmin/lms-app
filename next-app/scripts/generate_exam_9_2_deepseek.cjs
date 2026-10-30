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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Analytical Ability: Direction Sense, Clocks & Calendars, Seating Arrangements & Venn Diagrams.
Follow the modern APPSC pattern strictly:
1. Multi-Condition / Arrangement Evaluation: Format conditions or statement clues using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Condition text...</li>
   </ol>
2. Match the Following / Table format: Use clean, structured HTML tables where appropriate:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Time / Date / Person)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Angle / Day / Facing Direction)</th>
       </tr>
     </thead>
     <tbody>
       <tr><td style="padding: 8px 12px; border: 1px solid #cbd5e1;">A. Item 1</td><td style="padding: 8px 12px; border: 1px solid #cbd5e1;">1. Match 1</td></tr>
     </tbody>
   </table>
3. Assertion (A) & Reason (R) or Multi-Statement Conclusion: Format with standard 4-option matrix.
4. Every question MUST:
   - Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
   - Include a concise, crisp HTML explanation (under 150 words) detailing the mathematical formula or step-by-step layout.
   - Use single quotes '...' for words/codes inside strings. NEVER use unescaped double quotes inside strings.
   - Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5, attempt = 1) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions) - Attempt ${attempt}...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 Mental Ability exam topic:
Sub-topic: "${batchTitle}"
Scope & Analytical Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Step Analytical Puzzle: 2 questions
- Match the Following or Tabular Problem (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Conceptual / Formula / Direct Calculation: 1 question

CRITICAL: Return strictly valid JSON. Keep each explanation crisp and concise (under 120 words). Inside JSON strings, use single quotes instead of double quotes for labels or names.
Return your response strictly as a JSON object:
{
  "questions": [
    {
      "archetype": "Multi-Step" | "Match the Following" | "Assertion & Reason" | "Conceptual",
      "question_text": "<p>...question text with HTML formatting...</p>",
      "explanation": "<p><strong>Correct Answer: (...)</strong></p><p>...step-by-step mathematical deduction...</p>",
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

async function generateExam9_2() {
  const EXAM_ID = 4936;

  const BATCHES = [
    {
      title: 'Direction Sense, Pythagoras Distance & Shadow Geometry',
      count: 5,
      scope: `
1. Cardinal & Inter-Cardinal Movements: North, South, East, West, NE, NW, SE, SW; Angular turns (clockwise and anti-clockwise turns: 45°, 90°, 135°, 180°, 270°).
2. Shortest Distance Calculations: Applying the Pythagorean Theorem (Hypotenuse^2 = Base^2 + Perpendicular^2) for finding final displacement from initial starting point across multi-segment journeys.
3. Shadow Problems based on Sun\'s Position:
   - At Sunrise / Morning: Sun is in the East, shadows fall to the West. If a person faces North, shadow is to his left; if facing South, shadow is to his right; if facing East, shadow is behind; if facing West, shadow is in front.
   - At Sunset / Evening: Sun is in the West, shadows fall to the East.
   - At 12:00 Noon: Sun is vertically overhead, no shadow.
4. Coded Direction Sense: Deciphering symbolic navigational expressions.
`
    },
    {
      title: 'Clock Mechanics, Angular Displacements & Calendar Mathematics',
      count: 5,
      scope: `
1. Clock Angular Properties & Formula:
   - Minute hand moves at 6°/minute; Hour hand moves at 0.5°/minute; Relative speed between hands is 5.5° (or 11/2°) per minute.
   - Formula for angle theta between hands at H hours and M minutes: theta = |30*H - (11/2)*M| or 360° - theta for reflex angle.
   - Coincide (0°): exactly 11 times in 12 hours, 22 times in 24 hours (formula: M = (H * 60) / 11).
   - Opposite (180°): 22 times in 24 hours.
   - Right angles (90°): 44 times in 24 hours.
   - Faulty clocks: Gaining or losing minutes over time; finding correct time.
2. Calendar Mathematics:
   - Ordinary year (365 days = 52 weeks + 1 odd day); Leap year (366 days = 52 weeks + 2 odd days).
   - Century Leap Year rule: Century year is leap year only if divisible by 400 (e.g. 1600, 2000 are leap years; 1700, 1800, 1900 are ordinary years).
   - Odd days in centuries: 100 years = 5 odd days, 200 years = 3 odd days, 300 years = 1 odd day, 400 years = 0 odd days.
   - Determining the day of week for historic dates (e.g., 15 August 1947, 26 January 1950) by calculating cumulative odd days from epoch; Calendar repetition rules (add 6, 11, or 28 years).
`
    },
    {
      title: 'Seating Arrangements (Linear & Circular) & Venn Diagram Set Puzzles',
      count: 5,
      scope: `
1. Seating Arrangements:
   - Linear Arrangements: Single row of 6-8 persons facing North (Left is to viewer's left, Right is to viewer's right) or facing South (Left is to viewer's right, Right is to viewer's left); Dual parallel rows facing each other.
   - Circular Arrangements: 6-8 persons seated around a circular table facing the centre (clockwise is to the left, anti-clockwise is to the right) or facing outward; Rectangular table arrangements; Multi-condition clues with immediate neighbours, second to the left, diagonally opposite.
2. Analytical Venn Diagrams & Set Intersections:
   - Three-set Venn diagrams with quantitative populations: Total = n(A) + n(B) + n(C) - [n(A n B) + n(B n C) + n(C n A)] + n(A n B n C) + Neither.
   - Geometric intersecting shapes (e.g. Triangle represents teachers, Circle represents singers, Rectangle represents dancers; finding numbers matching specific compound criteria like "singers who are teachers but not dancers").
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 9.2 Analytical Ability ===`);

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

generateExam9_2()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
