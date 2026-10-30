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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Environmental Pollution (Air, Water, Soil, Noise) & Solid, Plastic, Bio-Medical & E-Waste Management Rules.
Follow the modern APPSC pattern strictly:
1. Multi-Statement Evaluation ("Consider the following statements... Which of the statements given above is/are correct?"). Must format statement lists using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following: Use clean, structured HTML tables with List-I and List-II:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Pollutant / Disease / Waste Stream)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Causative Agent / Standard / Category)</th>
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
4. AQI parameters, BOD/COD water metrics, or Waste Management statutory rules.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading, citing relevant CPCB norms, environmental chemistry, and statutory notifications.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Environmental Pollution / Waste Management Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Conceptual / Metric / Statutory Rule: 1 question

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

async function generateExam7_2() {
  const EXAM_ID = 4928;

  const BATCHES = [
    {
      title: 'Air Pollution, Smog Mechanisms, Acid Rain & National AQI Standards',
      count: 5,
      scope: `
1. Classification of Air Pollutants: Primary Pollutants (emitted directly from source: CO, SO2, NO, PM2.5, PM10, Hydrocarbons) vs Secondary Pollutants (formed in atmosphere via chemical reactions: Ground-level Ozone O3, Peroxyacetyl Nitrate PAN, Photochemical Smog, Sulfuric acid H2SO4 mist).
2. Smog Chemistry & Types: Photochemical Smog (Los Angeles type - warm sunny conditions, vehicular NOx + Volatile Organic Compounds VOCs + solar UV radiation forming ozone and PAN; brown haze, oxidising smog) vs Classical Smog (London type - cold humid conditions, coal smoke + SO2; reducing smog). Temperature Inversion phenomenon trapping pollutants.
3. Acid Rain & Atmospheric Effects: Formation when SO2 and NOx react with water vapor, oxygen and oxidants forming dilute H2SO4 and HNO3; Defined as precipitation with pH < 5.6; "Marble cancer" (corrosion of calcium carbonate structures like Taj Mahal: CaCO3 + H2SO4 -> CaSO4 + H2O + CO2); Soil acidification and leaching of toxic aluminium ions into water bodies.
4. National Air Quality Index (AQI): Launched under Swachh Bharat; 8 monitored criteria pollutants (PM10, PM2.5, NO2, SO2, CO, O3, NH3, and Lead Pb); 6 index categories: Good (0-50), Satisfactory (51-100), Moderate (101-200), Poor (201-300), Very Poor (301-400), Severe (401-500); National Clean Air Programme (NCAP) targeting 40% reduction in PM concentrations by 2026.
`
    },
    {
      title: 'Water Pollution, Marine Pollution, Eutrophication & Bio-Indicators',
      count: 5,
      scope: `
1. Water Pollution Indicators & Metrics: Dissolved Oxygen (DO - clean surface water typically contains 8-10 mg/L; below 4 mg/L aquatic life suffocates); Biochemical Oxygen Demand (BOD - amount of oxygen consumed by aerobic microorganisms to decompose organic matter over 5 days at 20°C; indicator of organic waste pollution); Chemical Oxygen Demand (COD - oxygen required to chemically oxidize both biodegradable and non-biodegradable organic substances; COD is always higher than BOD).
2. Eutrophication & Algal Blooms: Cultural eutrophication triggered by excess nitrogen and phosphorus from agricultural fertilizers and domestic detergents; causes massive algal blooms, blocks sunlight penetration, microbial decomposition consumes dissolved oxygen, creating hypoxia / "dead zones".
3. Heavy Metal Poisoning & Water-borne Pathology:
   - Minamata Disease: Methylmercury poisoning from industrial discharges (neurological damage).
   - Itai-Itai Disease: Cadmium poisoning causing severe osteomalacia and renal failure.
   - Arsenicosis ("Black Foot Disease"): Chronic consumption of groundwater contaminated with Arsenic (prevalent in Bengal-Assam-Bihar delta).
   - Fluorosis: Skeletal and dental fluorosis due to excessive fluoride (>1.5 mg/L) in groundwater (widespread in Prakasam, Nalgonda, Anantapur).
   - Blue Baby Syndrome (Methemoglobinemia): High nitrate concentration in drinking water converting hemoglobin into methemoglobin.
4. Ecological Bio-Indicators: Lichens (sensitive to sulfur dioxide SO2, disappear in polluted urban air); Tubifex worms and Chironomus larvae (thrive in highly polluted, low-oxygen water); Escherichia coli (coliform bacteria indicating fecal contamination).
`
    },
    {
      title: 'Solid Waste, Plastic Waste (EPR), Bio-Medical & E-Waste Management Rules',
      count: 5,
      scope: `
1. Solid Waste Management (SWM) Rules 2016: Source segregation into three streams: Wet (biodegradable), Dry (recyclable plastics, paper, metal), and Domestic Hazardous waste; Prohibition of burning of solid waste; Decentralized composting and biomethanation; Refuse Derived Fuel (RDF) and waste-to-energy plant criteria.
2. Plastic Waste Management Rules 2016 & Amendments: Nationwide ban on identified Single-Use Plastics (SUPs) with low utility and high littering potential; Minimum thickness norms for plastic carry bags; Extended Producer Responsibility (EPR) regime mandating Producers, Importers, and Brand Owners (PIBOs) to meet recycling, collection and end-of-life disposal targets.
3. Bio-Medical Waste Management Rules 2016: Categorization into 4 color-coded bins:
   - Yellow bin: Human anatomical waste, animal waste, soiled cotton/dressings, expired medicines (disposed by high-temperature Incineration or plasma pyrolysis).
   - Red bin: Contaminated recyclable plastic waste like IV tubes, catheters, syringes without needles (disposed by Autoclaving/Microwaving followed by shredding).
   - White translucent puncture-proof container: Sharps including needles, scalpels, blades (disposed by autoclaving and dry heat sterilization).
   - Blue box: Broken glass ampoules, glassware, metallic body implants (disposed by disinfection and sodium hypochlorite treatment).
4. E-Waste (Management) Rules 2022: Covers electrical, electronic equipment and solar photovoltaic modules; Extended Producer Responsibility (EPR) certificate trading framework; Restriction of Hazardous Substances (RoHS) limiting lead, mercury, cadmium, hexavalent chromium, PBB, PBDE in electronic hardware. Basel Convention on Transboundary Movements of Hazardous Wastes.
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 7.2 Environmental Pollution & Waste Management ===`);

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

generateExam7_2()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
