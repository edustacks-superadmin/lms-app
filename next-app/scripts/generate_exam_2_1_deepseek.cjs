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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Everyday Physics & Chemistry.
Follow the modern APPSC pattern strictly:
1. Multi-Statement Evaluation ("Consider the following statements... Which of the statements given above is/are correct?"). Must format statement lists using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following: Use clean, structured HTML tables with List-I and List-II:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (...)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (...)</th>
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
4. Chronological or Scientific Law / Conceptual Application.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Everyday Scientific Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Conceptual Application / Everyday Phenomenon: 1 question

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

async function generateExam2_1() {
  const EXAM_ID = 4907;

  const BATCHES = [
    {
      title: 'Mechanics, Laws of Motion, Gravity, Work & Pressure in Everyday Life',
      count: 5,
      scope: `
1. Newton's Laws of Motion: Inertia in moving vehicles, recoil of a gun, seat belts, impulse during catching a cricket ball.
2. Gravitation & Motion: Acceleration due to gravity (variation with altitude, depth, latitude), weightlessness in satellites, escape velocity.
3. Fluid Statics & Dynamics: Archimedes' principle, buoyant force, ships floating vs needles sinking, Pascal's principle in hydraulic brakes/lifts, Bernoulli's principle in aircraft lift, atomizers, and spinning balls (Magnus effect).
4. Surface Tension & Viscosity: Capillary action in plant roots and kerosene lamps, spherical shape of raindrops, action of detergents in reducing surface tension.
`
    },
    {
      title: 'Light, Optics, Sound Waves & Everyday Electromagnetic Phenomena',
      count: 5,
      scope: `
1. Reflection & Refraction: Total internal reflection (optical fibres in endoscopes and telecommunications, mirages in deserts, sparkling of diamonds).
2. Dispersion & Scattering of Light: Rayleigh scattering (blue color of clear sky, reddish sky at sunrise/sunset), Tyndall effect, rainbow formation (dispersion + internal reflection + refraction).
3. Human Eye & Vision Defects: Myopia (nearsightedness, concave lens correction), Hypermetropia (farsightedness, convex lens correction), Presbyopia, Astigmatism.
4. Sound & Acoustics: Speed of sound across mediums (solids > liquids > gases, independent of pressure), Pitch vs Loudness vs Quality, Ultrasonic waves (SONAR, bats navigation, medical ultrasound imaging), Doppler effect in sirens and astronomical redshift.
`
    },
    {
      title: 'Everyday Chemistry: Acids, Bases, Salts, Everyday Chemicals & Polymers',
      count: 5,
      scope: `
1. Acids, Bases & pH: Natural acids (vinegar/acetic acid, citrus/citric, curd/lactic, ant sting/formic acid/methanoic acid), pH of human blood (7.35-7.45), acid rain (pH < 5.6), antacids (milk of magnesia / magnesium hydroxide).
2. Common Salts & Daily Chemical Compounds: Baking soda (sodium hydrogen carbonate), Washing soda (sodium carbonate decahydrate), Bleaching powder (calcium oxychloride), Plaster of Paris (calcium sulphate hemihydrate) vs Gypsum (dihydrate), caustic soda.
3. Metals, Non-metals & Alloys: Corrosion prevention (galvanization with zinc), Brass (copper + zinc), Bronze (copper + tin), Stainless steel (iron + chromium + nickel + carbon), Solder (tin + lead), amalgam (alloy with mercury).
4. Soaps, Detergents & Polymers: Saponification, hydrophilic and hydrophobic ends of micelles, hard water vs soft water scum, vulcanization of rubber (sulfur addition), Teflon (polytetrafluoroethylene), Bakelite (thermosetting plastic).
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 2.1 Everyday Physics & Chemistry ===`);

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

generateExam2_1()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(() => prisma.$disconnect());
