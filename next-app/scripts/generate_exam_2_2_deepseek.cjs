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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Life Sciences, Human Physiology, Nutrition & Diseases.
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
4. Conceptual Application: Clinical or biological physiological mechanisms.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Biological Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Conceptual or Clinical Application: 1 question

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

async function generateExam2_2() {
  const EXAM_ID = 4908;

  const BATCHES = [
    {
      title: 'Human Physiology & Organ Systems: Circulation, Digestion, Endocrine & Nervous',
      count: 5,
      scope: `
1. Circulatory System & Blood: ABO blood group system & Rh factor, Rh incompatibility (Erythroblastosis fetalis), Universal donor (O negative) vs Universal recipient (AB positive), Hemoglobin function, White blood cells (leukocytes) immunity roles, Platelets & blood clotting cascade (Vitamin K, Calcium, Fibrinogen).
2. Digestive System & Enzymes: Chemical digestion stages, Salivary amylase, Gastric pepsin & hydrochloric acid, Pancreatic juice (trypsin, lipase), Liver functions & bile salts emulsification.
3. Endocrine Glands & Hormones: Pancreatic islets (Insulin & Glucagon, Diabetes mellitus), Thyroid gland (Thyroxine, Iodine deficiency goitre), Pituitary gland (Master gland, Growth hormone, Oxytocin, ADH/Vasopressin), Adrenal glands (Adrenaline/Epinephrine, fight-or-flight response).
4. Nervous & Excretory System: Nephron structure & urine formation, dialysis principle, Neuron structure & neurotransmitters (synapse).
`
    },
    {
      title: 'Nutrition, Vitamins, Minerals & Deficiency Diseases',
      count: 5,
      scope: `
1. Vitamins Classification: Fat-soluble (A, D, E, K) vs Water-soluble (B-complex, C).
2. Specific Vitamin Deficiencies:
   - Vitamin A (Retinol) -> Night blindness, Xerophthalmia.
   - Vitamin B1 (Thiamine) -> Beriberi; Vitamin B3 (Niacin) -> Pellagra; Vitamin B12 (Cyanocobalamin) -> Pernicious anaemia.
   - Vitamin C (Ascorbic acid) -> Scurvy, impaired wound healing.
   - Vitamin D (Calciferol) -> Rickets in children, Osteomalacia in adults.
   - Vitamin K (Phylloquinone) -> Delayed blood clotting / haemorrhage.
3. Essential Minerals: Iron deficiency anaemia, Iodine deficiency, Calcium & Phosphorus in bone matrix, Potassium & Sodium electrolyte balance in muscle and nerve contraction.
4. Macronutrients & Energy: Proteins (Kwashiorkor, Marasmus in children), Carbohydrates vs Fats calorie density (fats yield 9 kcal/g vs carbs/protein 4 kcal/g).
`
    },
    {
      title: 'Infectious & Non-Infectious Diseases, Immunology & Public Health Missions',
      count: 5,
      scope: `
1. Viral Diseases & Pathogens: Polio (Enterovirus), Rabies, Dengue & Yellow fever (Aedes aegypti mosquito vector), Chikungunya, Hepatitis A/B/C, Influenza, Human Papillomavirus (HPV) & cervical cancer prevention.
2. Bacterial & Protozoan Diseases: Tuberculosis (Mycobacterium tuberculosis, BCG vaccine), Typhoid (Salmonella typhi, Widal test), Cholera (Vibrio cholerae), Malaria (Plasmodium vivax/falciparum, female Anopheles vector, artemisinin/quinine), Kala-azar (Leishmania donovani, Sandfly vector).
3. Vaccines & Immunization Types: Active vs Passive immunity, Live-attenuated vaccines, Inactivated/Killed vaccines, Toxoid vaccines (Tetanus), mRNA vaccines, Mission Indradhanush immunization schedule.
4. National Health Programs: National TB Elimination Programme (target 2025), Sickle Cell Anaemia Elimination Mission 2047, National Vector Borne Disease Control Programme.
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 2.2 Life Sciences, Nutrition & Diseases ===`);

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

generateExam2_2()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(() => prisma.$disconnect());
