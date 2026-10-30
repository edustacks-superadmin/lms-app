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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Fundamentals of Remote Sensing & Aerial Photography (Electromagnetic Spectrum, Scattering, Resolutions, Orbits, Sensors, ISRO IRS/Cartosat/NISAR satellites).
Follow the modern APPSC pattern strictly:
1. Multi-Statement Evaluation ("Consider the following statements... Which of the statements given above is/are correct?"). Must format statement lists using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following: Use clean, structured HTML tables with List-I and List-II:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Satellite / Sensor / Resolution Type)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Feature / Definition / Payload)</th>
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
4. Spectral Signatures, Atmospheric Windows, or Resolution parameters.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading, citing relevant physical laws of remote sensing, electromagnetic theory, and ISRO satellite specifications.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Remote Sensing / Aerial Photography Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Conceptual / Physical Law / Spectral Characteristic: 1 question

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

async function generateExam8_3() {
  const EXAM_ID = 4933;

  const BATCHES = [
    {
      title: 'Electromagnetic Radiation, Atmospheric Scattering & Spectral Signatures',
      count: 5,
      scope: `
1. Electromagnetic Spectrum (EMS) & Radiation Laws: Visible (0.4-0.7 um: blue 0.4-0.5, green 0.5-0.6, red 0.6-0.7), Near Infrared (NIR 0.7-1.3 um), Shortwave Infrared (SWIR 1.3-3.0 um), Thermal Infrared (TIR 3-14 um), Microwave (1 mm - 1 m); Stefan-Boltzmann Law (E = sigma * T^4); Wien\'s Displacement Law (lambda_max = 2898 / T um.K, sun peaks in visible ~0.5 um, earth ambient emitted radiation peaks in thermal infrared ~9.7 um).
2. Atmospheric Interactions: Atmospheric Windows (wavelength intervals where atmosphere is largely transparent and transmission is high: visible/NIR 0.4-1.3 um, SWIR 1.5-1.8 and 2.0-2.4 um, TIR 8-14 um, Microwave >1 mm); Atmospheric Scattering types: Rayleigh scattering (particles much smaller than wavelength e.g. air molecules; scattering intensity inversely proportional to 4th power of wavelength lambda^4; causes blue color of sky), Mie scattering (particles comparable in size to wavelength e.g. dust, smoke, pollen), Non-selective scattering (particles much larger than wavelength e.g. cloud water droplets; scatters all visible wavelengths equally, making clouds appear white).
3. Spectral Reflectance Curves (Signatures):
   - Healthy Vegetation: High absorption in blue and red bands by chlorophyll pigments for photosynthesis; slight green reflectance peak (~0.55 um); steep "Red Edge" rise between 0.68 and 0.75 um; extremely high reflectance in NIR (0.7-1.3 um) caused by internal multiple scattering in spongy mesophyll leaf structure; water absorption dips in SWIR (at 1.4 um and 1.9 um).
   - Clear Water: Absorbs nearly all radiation in NIR and SWIR; reflects mainly in blue-green visible spectrum; Turbid / sediment-rich water shows elevated reflectance in visible red spectrum.
   - Soil: Generally monotonic increase in reflectance from visible to SWIR; dry soil reflects more than moist soil (moisture darkens soil by absorbing light).
`
    },
    {
      title: 'Sensors (Active vs Passive), Satellite Orbits & The Four Resolutions',
      count: 5,
      scope: `
1. Sensor Classification:
   - Passive Sensors: Detect natural electromagnetic radiation reflected from sunlight or thermally emitted by earth objects (e.g. optical cameras, multispectral scanners, radiometers, thermal imagers).
   - Active Sensors: Generate and transmit their own electromagnetic pulses and measure backscattered signal returning to antenna (e.g. Synthetic Aperture Radar - SAR, Lidar, Radar Altimeters, Scatterometers). Advantage: Day-and-night imaging capability, ability to penetrate clouds, haze, and rain.
2. Satellite Orbits:
   - Sun-Synchronous Polar Orbits (SSO): Low Earth Orbit (LEO, altitude 600-900 km, inclination ~98° retrograde); Orbit plane precesses at exactly the same rate as earth\'s revolution around sun, ensuring satellite passes over any given latitude at the same local solar time, providing constant sun illumination angle for multi-temporal change detection (e.g., Landsat, Sentinel-2, Cartosat, Resourcesat).
   - Geostationary Earth Orbit (GEO): Circular orbit at altitude of ~35,786 km above equator, inclination 0°; Orbital period exactly matches Earth\'s rotational period (23 hrs 56 min 4 sec); Satellite remains stationary relative to a point on earth\'s surface; Wide continuous view of an entire hemisphere, ideal for meteorological observation and storm tracking (e.g., INSAT-3D, INSAT-3DR, GOES).
3. The Four Resolutions in Remote Sensing:
   - Spatial Resolution: Size of the smallest area on ground recorded as a single pixel (e.g. Cartosat-3 sub-meter ~0.28 m, Sentinel-2 10 m, MODIS 250 m - 1 km).
   - Spectral Resolution: Number and bandwidth of spectral bands captured (Panchromatic: single wide band; Multispectral: 3 to 10 relatively broad bands; Hyperspectral: hundreds of narrow, continuous, contiguous spectral bands capable of identifying specific minerals and crop diseases).
   - Radiometric Resolution: Sensitivity to fine differences in incoming electromagnetic intensity, expressed in bit depth (8-bit = 256 digital numbers/grey levels, 10-bit = 1024, 12-bit = 4096 levels).
   - Temporal Resolution: Revisit interval; time taken by satellite to image the exact same geographic location under the same viewing geometry (e.g., Landsat 16 days, Sentinel-2 5 days with constellation, geostationary 15-30 minutes).
`
    },
    {
      title: 'Aerial Photography Principles & Indian Earth Observation Program (ISRO Satellites)',
      count: 5,
      scope: `
1. Fundamentals of Aerial Photography: Nadir (vertical photograph, optical axis tilted <3° from vertical) vs Oblique photographs (Low oblique shows ground without horizon; High oblique includes apparent horizon); Photogrammetry (science of extracting reliable 3D measurements from photos); Stereoscopy: Overlapping pairs of vertical aerial photographs (Stereopair) viewed stereoscopically produce 3D depth perception; Standard overlap required: 60% forward longitudinal lap (end lap) and 20-30% lateral side lap; Photographic Scale formula: Scale = Focal Length (f) / Flying Height above ground (H).
2. Elements of Image Interpretation: Tone/Hue (relative brightness), Texture (smoothness vs roughness), Pattern (spatial arrangement), Shape, Size, Shadow (reveals profile and height), Association / Site context.
3. Indian Remote Sensing (IRS) Satellites (ISRO):
   - Institutional Architecture: National Remote Sensing Centre (NRSC - Shadnagar ground station and Balanagar, Hyderabad HQ under ISRO/DoS for satellite data reception and disaster mapping); Indian Institute of Remote Sensing (IIRS, Dehradun); Space Applications Centre (SAC, Ahmedabad).
   - Flagship Satellite Series:
     - Cartosat Series: High-resolution cartographic imaging (Cartosat-1 with along-track stereoscopic cameras for Digital Elevation Models DEM; Cartosat-2/3 sub-meter high-resolution urban mapping).
     - Resourcesat Series: Natural resource monitoring with LISS-IV (5.8m multispectral), LISS-III (23.5m), and AWiFS (56m wide-swath) sensors for agriculture and forest mapping.
     - Oceansat Series: Ocean Colour Monitor (OCM) for chlorophyll estimation, ocean surface winds, and Potential Fishing Zone (PFZ) advisories to fishermen.
     - Radar Satellites: RISAT-1, RISAT-2B (Synthetic Aperture Radar - SAR in C-band and X-band for all-weather flood inundation and agriculture monitoring).
     - NISAR (NASA-ISRO SAR): Joint dual-frequency L-band (NASA) and S-band (ISRO) polarimetric radar mission tracking ecosystem disturbances, ice sheet collapse, and earthquakes.
     - Bhuvan Geo-Platform: ISRO\'s Indian web-based 3D Earth observation portal.
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 8.3 Fundamentals of Remote Sensing & Aerial Photography ===`);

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

generateExam8_3()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
