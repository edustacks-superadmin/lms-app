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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Climate Change, Global Warming, Ozone Depletion & International Environmental Conventions (UNFCCC, Paris Agreement, Montreal/Kigali, Ramsar, CBD, CITES).
Follow the modern APPSC pattern strictly:
1. Multi-Statement Evaluation ("Consider the following statements... Which of the statements given above is/are correct?"). Must format statement lists using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following: Use clean, structured HTML tables with List-I and List-II:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Convention / Protocol / Mechanism)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Mandate / Target / Key Agreement)</th>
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
4. GWP values, Ozone mechanisms, or Treaty commitment frameworks.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading, citing relevant IPCC Assessment Reports, treaty articles, and India's official NDC submissions.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Climate Change / Treaties Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Conceptual / Metric / Treaty Target: 1 question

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

async function generateExam7_3() {
  const EXAM_ID = 4929;

  const BATCHES = [
    {
      title: 'Greenhouse Gases (GWP), Global Warming Mechanisms & Stratospheric Ozone Depletion',
      count: 5,
      scope: `
1. Greenhouse Effect & Radiative Forcing: Atmospheric window; Global Warming Potential (GWP 100-year timescale relative to CO2 = 1): Carbon Dioxide CO2 (GWP = 1, largest contributor due to sheer volume), Methane CH4 (GWP ~28-36, 12-year lifetime, sources: livestock enteric fermentation, wet paddy, landfills, gas leaks), Nitrous Oxide N2O (GWP ~273, nitrogen fertilizers), Fluorinated gases: HFCs (GWP thousands), SF6 (Sulfur Hexafluoride - highest known GWP of ~23,500, dielectric insulator in electrical switchgear), NF3.
2. Ocean Acidification & Cryosphere Impact: Ocean absorbing ~25-30% of anthropogenic CO2; Carbon dioxide reacts with water forming carbonic acid (CO2 + H2O <-> H2CO3 <-> H+ + HCO3-), freeing H+ ions that reduce pH and carbonate ion (CO3^2-) availability needed for calcifying organisms (pteropods, coral reefs calcification decline); Coral bleaching due to thermal stress expelling symbiotic zooxanthellae algae; Albedo reduction from melting Arctic ice caps and Himalayan glaciers ("Third Pole").
3. Stratospheric Ozone Depletion Chemistry: Stratospheric "good" ozone absorbing harmful UV-B and UV-C radiation; Measurement in Dobson Units (DU; 1 DU = 0.01 mm pure O3 layer thickness at standard temperature and pressure; normal level ~300 DU; "Ozone Hole" defined when levels fall below 220 DU); Catalytic breakdown by Chlorine (Cl) and Bromine (Br) free radicals released by UV photolysis of CFCs and Halons; Polar Stratospheric Clouds (PSCs - Type I nitric acid trihydrate and Type II water ice) formed during Antarctic winter providing solid surface for heterogeneous reactions; Spring vortex breakdown accelerating ozone destruction.
`
    },
    {
      title: 'UNFCCC Framework, Kyoto Protocol, Paris Agreement & India\'s Panchamrit Climate Pledges',
      count: 5,
      scope: `
1. Climate Institutional Framework: Intergovernmental Panel on Climate Change (IPCC - established 1988 by WMO and UNEP; Nobel Peace Prize 2007; Sixth Assessment Report AR6); United Nations Framework Convention on Climate Change (UNFCCC - Rio 1992 Earth Summit; principle of Common But Differentiated Responsibilities and Respective Capabilities - CBDR-RC).
2. Kyoto Protocol (1997 / 2005): Legally binding emissions reduction targets for Annex I developed countries; First commitment period (2008-2012) and Second period (Doha Amendment 2013-2020); Three flexible market mechanisms: Clean Development Mechanism (CDM - projects in developing nations generating Certified Emission Reductions CERs), Joint Implementation (JI), and International Emissions Trading (carbon credits).
3. Paris Agreement (COP 21, 2015): Goal to limit global average temperature increase to well below 2.0°C above pre-industrial levels and pursue efforts to limit to 1.5°C; Nationally Determined Contributions (NDCs - 5-year ratcheting cycle); Global Stocktake (GST - first completed at COP28 Dubai 2023 with consensus on "transitioning away from fossil fuels"); Loss and Damage Fund operationalized at COP28.
4. India\'s Enhanced Climate Pledges (Panchamrit at COP26 Glasgow / Updated NDCs 2022):
   - 1. Reach 500 GW non-fossil energy capacity by 2030.
   - 2. Meet 50% of its cumulative electric power installed capacity from non-fossil fuel sources by 2030.
   - 3. Reduce emissions intensity of GDP by 45% by 2030 from 2005 level.
   - 4. Create an additional carbon sink of 2.5 to 3 billion tonnes of CO2 equivalent through additional forest and tree cover by 2030.
   - 5. Achieve Net-Zero greenhouse gas emissions target by the year 2070.
   - Mission LiFE (Lifestyle for Environment) promoting circular, sustainable individual consumption.
`
    },
    {
      title: 'Global Environmental Conventions: Montreal/Kigali, Ramsar, CBD & Hazardous Treaties',
      count: 5,
      scope: `
1. Ozone Protection Treaties: Vienna Convention 1985 (framework convention) and Montreal Protocol 1987 (universally ratified treaty successfully phasing out Chlorofluorocarbons CFCs and HCFCs); Kigali Amendment 2016 (legally binding phase-down of Hydrofluorocarbons HFCs by >80% over 30 years; HFCs do not deplete ozone but are potent greenhouse gases; India falls in Group 2 phase-down starting 2028).
2. Biodiversity & Migratory Species Conventions:
   - Convention on Biological Diversity (CBD 1992): 3 core objectives; Cartagena Protocol on Biosafety 2000 (regulating transboundary movement of Living Modified Organisms LMOs, Advance Informed Agreement AIA); Nagoya Protocol 2010 (Access to Genetic Resources and the Fair and Equitable Sharing of Benefits Arising from their Utilization ABS); Kunming-Montreal Global Biodiversity Framework (GBF 2022 - "30x30" target to protect 30% of degraded terrestrial, inland water, and coastal ecosystems by 2030).
   - CITES (Washington Convention 1973): Appendices I (commercial trade banned), II (trade strictly regulated), III (species protected in at least one country).
   - Convention on Migratory Species (CMS / Bonn Convention 1979 - Central Asian Flyway).
3. Wetlands & Chemical Treaties:
   - Ramsar Convention on Wetlands 1971: Wise use concept; Montreux Record (register of wetland sites on List of Ramsar wetlands where adverse ecological changes have occurred or are likely; In India: Loktak Lake in Manipur and Keoladeo National Park in Rajasthan are currently listed; Chilika Lake in Odisha was once listed but removed after successful restoration; AP Ramsar site: Kolleru Lake).
   - Basel Convention 1989 (Transboundary Movements of Hazardous Wastes); Rotterdam Convention 1998 (Prior Informed Consent PIC procedure for certain hazardous pesticides and chemicals in international trade); Stockholm Convention 2001 (Persistent Organic Pollutants POPs - eliminating toxic, bioaccumulative organic chemicals including aldrin, chlordane, DDT, dioxins); Minamata Convention 2013 (comprehensive phase-out of Mercury emissions and products).
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 7.3 Climate Change & International Conventions ===`);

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

generateExam7_3()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
