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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Disaster Concepts, Classification & Vulnerability Profile of India and Andhra Pradesh (Cyclones, Floods, Droughts, Earthquakes, Tsunami, Chemical disasters).
Follow the modern APPSC pattern strictly:
1. Multi-Statement Evaluation ("Consider the following statements... Which of the statements given above is/are correct?"). Must format statement lists using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following: Use clean, structured HTML tables with List-I and List-II:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Disaster / Parameter / Seismic Zone)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Causative Mechanism / Region / Scale)</th>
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
4. Disaster Terminology, Cyclone mechanics, or Seismic/Meteorological criteria.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading, citing relevant NDMA guidelines, IMD classification standards, and AP disaster events.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Disaster Management / Vulnerability Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Conceptual / Criteria / Scale: 1 question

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

async function generateExam8_1() {
  const EXAM_ID = 4931;

  const BATCHES = [
    {
      title: 'Disaster Concepts, Risk Equation & Disaster Management Cycle',
      count: 5,
      scope: `
1. Key Terminology & Definitions (UNISDR / UNDRR): Hazard (potentially damaging physical event, natural or human-induced); Vulnerability (characteristics determining susceptibility to damaging effects: physical, socio-economic, environmental); Capacity (combination of all strengths, attributes, resources); Disaster Risk Formula: Risk = (Hazard x Vulnerability) / Capacity. Definition of Disaster: Serious disruption of the functioning of a community or society involving widespread human, material, economic or environmental losses exceeding ability to cope using own resources.
2. Disaster Management Continuum / Cycle:
   - Pre-Disaster Phase: Prevention (outright avoidance of adverse impacts), Mitigation (structural e.g. seawalls and non-structural measures e.g. zoning laws, building codes to reduce severity), Preparedness (action plans, early warning, mock drills, stockpiling).
   - During Disaster Phase: Response, evacuation, search and rescue.
   - Post-Disaster Phase: Immediate Relief, Recovery, Rehabilitation (restoring psychological/economic life), Reconstruction (rebuilding physical infrastructure according to "Build Back Better" principle).
3. Disaster Typology: Natural hazards (Geophysical e.g. earthquakes, tsunamis, volcanic eruptions; Hydrological e.g. floods, mudflows; Meteorological e.g. cyclones, heatwaves; Climatological e.g. droughts, forest fires; Biological e.g. epidemics, locust swarms) vs Anthropogenic / Man-Made hazards (Industrial, CBRN - Chemical, Biological, Radiological, Nuclear, Dam failure).
`
    },
    {
      title: 'Geological Hazards (Earthquakes & Tsunamis) & Tropical Cyclones in Andhra Pradesh',
      count: 5,
      scope: `
1. Earthquakes: Hypocentre / Focus (origin point of rupture within earth) vs Epicentre (point on earth\'s surface vertically above focus); Seismic Waves: Body waves (P-waves: longitudinal compressional, fastest, travel through solids, liquids, gases; S-waves: transverse shear, cannot travel through liquids); Surface waves (Love and Rayleigh waves: travel along crust, cause maximum ground shaking and destruction); Measurement: Richter Scale (magnitude, logarithmic scale of energy released where each whole number represents ~31.6 times increase in energy) vs Modified Mercalli Intensity Scale (MMI: intensity of visual damage and observed shaking, scale I to XII); Seismic Zonation Map of India: BIS IS 1893 classifies India into 4 seismic zones (Zone II: low damage, Zone III: moderate damage, Zone IV: high damage, Zone V: very high damage - Himalayas, Kutch, A&N); Andhra Pradesh falls largely in Zone II and Zone III (Godavari valley and parts of Nellore/Chittoor fall in Zone III).
2. Tsunamis: Generated by sudden vertical displacement of water column due to undersea megathrust earthquakes; Characteristics: In open ocean, wave height is tiny (<1 m) but wavelength is immense (>100-200 km) and speed exceeds 700-800 km/h; Shoaling effect: As waves approach shallow coastal water, speed decreases, wavelength compresses, and wave height surges dramatically; Indian Tsunami Early Warning Centre (ITEWC) established in 2007 at INCOIS (Indian National Centre for Ocean Information Services), Hyderabad.
3. Tropical Cyclones & Coastal Vulnerability of AP: Formed over warm ocean waters (SST > 27°C) with significant Coriolis force (absent at equator 0°-5°); Low vertical wind shear; Structure: Eye (calm, descending warm air, lowest central pressure), Eyewall (ring of towering cumulonimbus clouds with highest wind speeds and heaviest torrential rain), Spiral rainbands; Storm Surge: Abnormal rise in sea level above astronomical tide driven by cyclonic winds and low atmospheric pressure, acts as primary cause of fatalities; Bay of Bengal vulnerability: Generates intense cyclones due to shallow bathymetry, concave coastline, and high freshwater discharge; Coastal AP has 974 km vulnerable coastline; Landmark cyclones in AP history: 1977 Diviseema Cyclone (deadly 5-6 m storm surge killing >10,000), 1990 Machilipatnam, 2014 Cyclone Hudhud (devastating Visakhapatnam), Cyclone Titli (Srikakulam 2018), Cyclone Michuang (2023).
`
    },
    {
      title: 'Hydro-Meteorological Disasters (Floods & Droughts) & Industrial Disasters in India and AP',
      count: 5,
      scope: `
1. Floods & Urban Flooding: Riverine floods (Godavari and Krishna river basins in AP with high discharge during monsoons); Flash floods (sudden intense runoff, cloudbursts); Urban Flooding: Triggered by high impervious surfaces, concretization, destruction of natural lakes and encroachment of storm water drains (e.g., Chennai 2015, Hyderabad 2020, Vijayawada Budameru drain flood in 2024 inundating Singh Nagar); Flood plain zoning.
2. Drought Classification & Rayalaseema Vulnerability:
   - Meteorological Drought: Significant deficit in seasonal precipitation across an area (IMD criteria: Moderate drought if rainfall deficit is 26-50%, Severe drought if deficit >50%).
   - Hydrological Drought: Prolonged meteorological drought leading to depletion of surface reservoirs, tanks, and ground water table.
   - Agricultural Drought: Deficit in soil moisture during critical crop growth stages leading to crop wilting.
   - Socio-Economic Drought: Water shortage impacting socio-economic goods and livelihood security.
   - Rayalaseema Region (Anantapur, Sri Sathya Sai, YSR Kadapa, Kurnool) chronic drought vulnerability: Located in rain-shadow of Western Ghats receiving low erratic rainfall, high evapo-transpiration, ground water over-exploitation.
3. Heatwaves & Landslides: IMD criteria for Heatwave in plains (maximum temperature reaches >=40°C and departure from normal is >=4.5°C; or absolute temperature reaches >=45°C; Severe heatwave if departure >=6.4°C or temp >=47°C); Landslides: Mass movement of rock and debris down a slope triggered by heavy rains, deforestation, slope destabilization (Western Ghats e.g. Wayanad 2024, Himalayas).
4. Major Industrial & Chemical Disasters: Bhopal Gas Tragedy (2-3 Dec 1984 - Union Carbide pesticide plant, leak of highly toxic Methyl Isocyanate MIC gas, world's worst industrial disaster, leading directly to Environment Protection Act 1986); LG Polymers Vizag Gas Leak (7 May 2020 at RR Venkatapuram, Visakhapatnam - leak of Styrene monomer vapour causing chemical asphyxiation and casualties).
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 8.1 Disaster Concepts & Vulnerability Profile ===`);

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

generateExam8_1()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
