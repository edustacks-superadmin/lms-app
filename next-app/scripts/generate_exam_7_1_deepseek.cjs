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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Ecology, Ecosystems, Natural Resources & Biodiversity Conservation (with Andhra Pradesh specific protected areas & species).
Follow the modern APPSC pattern strictly:
1. Multi-Statement Evaluation ("Consider the following statements... Which of the statements given above is/are correct?"). Must format statement lists using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following: Use clean, structured HTML tables with List-I and List-II:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Protected Area / Species / Ecological Concept)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Location / Status / Characteristic)</th>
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
4. Ecological Pyramids, Biodiversity Hotspots, or Protected Areas in India & AP.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading, citing relevant biological principles, IUCN criteria, and official MoEFCC/AP Forest Department facts.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Ecological / Biodiversity Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Conceptual / Pyramidal / Protected Area: 1 question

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

async function generateExam7_1() {
  const EXAM_ID = 4927;

  const BATCHES = [
    {
      title: 'Ecology Fundamentals, Trophic Dynamics, Pyramids & Nutrient Cycles',
      count: 5,
      scope: `
1. Levels of Ecological Organization: Organism, Population, Biological Community, Ecosystem, Biome, Biosphere. Habitat vs Ecological Niche (Eltonian niche, Fundamental vs Realized niche per G.E. Hutchinson).
2. Ecosystem Energy Dynamics: Primary Productivity (Gross Primary Productivity GPP vs Net Primary Productivity NPP = GPP - Respiration); Food Chain (Grazing food chain vs Detritus food chain - in terrestrial ecosystems, a major fraction of energy flows through detritus chain); 10% Law of Energy Transfer (Raymond Lindeman); Bioaccumulation and Biomagnification of persistent organic pollutants (e.g., DDT, mercury) along trophic levels.
3. Ecological Pyramids (Eltonian Pyramids): Pyramid of Numbers (upright in grassland, inverted in single-tree parasite system, spindle-shaped in forest); Pyramid of Biomass (upright in terrestrial grassland/forest, inverted in aquatic/ocean ecosystem where phytoplankton turnover is rapid); Pyramid of Energy (always upright, obeys Second Law of Thermodynamics).
4. Ecological Succession & Biogeochemical Cycles: Primary succession (on bare rock / newly cooled lava, pioneer species like lichens/mosses) vs Secondary succession (faster, on burnt forest/abandoned farmland); Seral stages to Climax community. Biogeochemical cycles: Gaseous (Nitrogen cycle: Nitrogen fixation by Rhizobium, Frankia, Nostoc; Nitrification by Nitrosomonas & Nitrobacter; Denitrification by Pseudomonas; Carbon cycle) vs Sedimentary (Phosphorus cycle - natural reservoir is phosphate rocks; Sulphur cycle).
`
    },
    {
      title: 'Biodiversity Concepts, Global Hotspots, Threats & IUCN Red List',
      count: 5,
      scope: `
1. Dimensions of Biodiversity: Genetic diversity, Species diversity, Ecological diversity; Alpha diversity (within a community/habitat), Beta diversity (between communities along an environmental gradient), Gamma diversity (overall regional landscape diversity).
2. Biodiversity Hotspots: Concept introduced by Norman Myers (1988); Two strict criteria: Must have at least 1,500 endemic vascular plant species (>0.5% of world total) AND must have lost at least 70% of its original primary habitat. 4 Hotspots covering India: 1. Western Ghats (and Sri Lanka), 2. Eastern Himalayas, 3. Indo-Burma (North-East India south of Brahmaputra), 4. Sundaland (includes Nicobar group of islands).
3. Threats to Biodiversity - "The Evil Quartet": 1. Habitat loss and fragmentation (most primary driver of extinction), 2. Over-exploitation (e.g. Steller's sea cow, passenger pigeon), 3. Alien invasive species (e.g., Eichhornia crassipes/water hyacinth "terror of Bengal", Lantana camara, Parthenium hysterophorus, Prosopis juliflora, African catfish Clarias gariepinus), 4. Co-extinctions (obligate mutualisms).
4. IUCN Red List Classifications & Threatened Species: Extinct (EX), Extinct in the Wild (EW), Critically Endangered (CR - facing extremely high risk of extinction; criteria: >80% population decline over 10 years, e.g. Great Indian Bustard, Jerdon's Courser, Gharial), Endangered (EN - e.g. Lion-tailed macaque, Red Panda, Indian Wild Water Buffalo), Vulnerable (VU - e.g. Olive Ridley turtle, Dugong/Sea cow).
`
    },
    {
      title: 'In-Situ & Ex-Situ Conservation: National Parks, Sanctuaries & Biosphere Reserves in AP and India',
      count: 5,
      scope: `
1. In-Situ vs Ex-Situ Conservation Modes:
   - In-Situ (on-site conservation in natural habitat): National Parks, Wildlife Sanctuaries, Biosphere Reserves, Conservation Reserves, Community Reserves, Sacred Groves (e.g. Khasi & Jaintia hills of Meghalaya).
   - Ex-Situ (off-site conservation): Botanical gardens, Zoological parks, Wildlife safari parks, Gene banks, Seed banks, Cryopreservation (storing gametes in liquid nitrogen at -196°C), Tissue culture.
2. Protected Area Network Categories in India (under Wildlife Protection Act 1972):
   - National Park: Highest degree of protection; No human activity, settlements, forestry, or cattle grazing permitted; Boundaries fixed by legislation.
   - Wildlife Sanctuary: Certain traditional user rights and controlled cattle grazing may be permitted by Chief Wildlife Warden if not damaging wildlife.
   - Biosphere Reserve (MAB Programme UNESCO): Three functional zonation: Core zone (strictly protected), Buffer zone (limited research and education), Transition zone (sustainable human settlement and agriculture). 18 Biosphere Reserves in India; Seshachalam Biosphere Reserve (notified in 2010 in AP - habitat of endemic Red Sanders and Slender Loris).
3. Protected Areas of Andhra Pradesh:
   - Nagarjunasagar-Srisailam Tiger Reserve (NSTR): India's largest tiger reserve, situated in Nallamala hills across Krishna basin, home to Chenchu tribes.
   - Coringa Wildlife Sanctuary (Kakinada): Second largest mangrove formation in India, habitat for vulnerable Fishing Cat and Smooth-coated Otter.
   - Kolleru Wildlife Sanctuary: Pelicanry and breeding haven for Grey Pelican and Painted Stork.
   - Rollapadu Wildlife Sanctuary (Kurnool): Grassland sanctuary for Critically Endangered Great Indian Bustard (GIB), Lesser Florican, and Blackbuck.
   - Sri Venkateswara National Park (Tirupati): Seshachalam ranges; Papikonda National Park (Alluri Sitharama Raju/Eluru districts along Godavari gorge); Sri Lankamalleswara Wildlife Sanctuary (Kadapa - only known habitat of elusive Jerdon's Courser).
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 7.1 Ecology, Ecosystems & Biodiversity Conservation ===`);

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

generateExam7_1()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
