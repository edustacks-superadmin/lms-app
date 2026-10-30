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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on GIS (Geographic Information Systems), GPS/NavIC & Disaster Management Applications (Vector/Raster models, Overlays, Buffers, NDVI, Flood mapping, Cyclone tracking).
Follow the modern APPSC pattern strictly:
1. Multi-Statement Evaluation ("Consider the following statements... Which of the statements given above is/are correct?"). Must format statement lists using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following: Use clean, structured HTML tables with List-I and List-II:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (GIS Tool / Index / System)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Function / Formula / Application)</th>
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
4. Vector/Raster distinctions, NavIC satellite orbits, or NDVI/NDWI formulas.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading, citing relevant GIS spatial data principles, ISRO NavIC architecture, and operational disaster management methodologies.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & GIS / GPS / Disaster Application Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Conceptual / Formula / Spatial Operation: 1 question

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

async function generateExam8_4() {
  const EXAM_ID = 4934;

  const BATCHES = [
    {
      title: 'GIS Architecture, Spatial vs Attribute Data & Vector vs Raster Data Models',
      count: 5,
      scope: `
1. Definition & Core Components of GIS: Hardware, Software, Spatial & Non-Spatial (Attribute) Data, People/Trained Personnel, and Analysis Methods; Functionality: Data input/ingestion, storage, manipulation, querying, spatial analysis, and visualization/cartographic output.
2. Spatial Data vs Attribute Data: Spatial Data represents geographic location and geometry in a spatial reference system; Attribute Data represents qualitative or quantitative descriptions (e.g., owner name, road width, hospital capacity, soil pH) linked via unique Feature IDs in Relational Database Management Systems (RDBMS).
3. Data Models:
   - Vector Data Model: Represents real-world features with discrete boundaries using coordinate geometry; Three primary geometric primitives: Points (0D - vertex x,y e.g. tube well, cyclone shelter), Lines/Arcs (1D - ordered string of vertices e.g. river network, evacuation road, power line), and Polygons (2D - closed loop of coordinates enclosing area e.g. flood inundation zone, district boundary); Concept of Topology (spatial relationships between features: connectivity of networks, adjacency/contiguity of polygons, containment).
   - Raster Data Model: Represents continuous geographical surfaces using a matrix of square grid cells (pixels) organized into rows and columns; each cell has a specific attribute value (e.g., Digital Elevation Models DEM, rainfall grids, satellite images, temperature surfaces); Advantages: Simple data structure, efficient for continuous surfaces and spatial modeling; Disadvantages: High storage requirement, loss of fine geometric precision (pixelation), complex topological relationships.
4. Coordinate Systems & Projections: Geographic Coordinate System (GCS - latitude/longitude angles, reference spheroids e.g. WGS 84, Everest datum) vs Projected Coordinate System (PCS - planar 2D Cartesian coordinates x,y in meters, Universal Transverse Mercator UTM 60 zones).
`
    },
    {
      title: 'GIS Spatial Analysis Operations & GNSS Technologies (GPS & NavIC / GAGAN)',
      count: 5,
      scope: `
1. Fundamental GIS Spatial Analysis Techniques:
   - Overlay Analysis: Integrates multiple spatial layers sharing the same geographic area to create new spatial relationships and attributes (e.g., Point-in-polygon, Line-in-polygon, Union - keeps all features from both layers, Intersect - preserves only overlapping common areas, Identity, Erase).
   - Proximity Analysis (Buffering): Generates a polygon bounding an area within a specified distance around input point, line, or polygon features (e.g. 500-meter CRZ buffer from High Tide Line, 1 km hazardous chemical plant evacuation buffer).
   - Network Analysis: Evaluates linear networks with impedance/costs for finding the shortest evacuation route, emergency vehicle routing, and closest relief center dispatch.
   - Terrain Surface Analysis: Digital Elevation Models (DEM) used to calculate Slope, Aspect (compass direction a slope faces), Hillshade, Flow Direction, Flow Accumulation, and Watershed Basin Delineation.
2. Global Navigation Satellite Systems (GNSS) & GPS:
   - GPS (USA Navstar): Operational constellation of minimum 24 satellites in Medium Earth Orbit (MEO, ~20,200 km altitude, 12-hour period in 6 orbital planes inclined at 55°); Trilateration Principle (determining position by measuring travel time of radio signals from at least 3 satellites for 2D position, 4 satellites for 3D position [lat, long, elevation] and receiver clock bias correction).
   - NavIC (Navigation with Indian Constellation / IRNSS): ISRO's indigenous independent regional satellite navigation system; 7 operational satellites: 3 in Geostationary Earth Orbit (GEO) over Indian Ocean and 4 in inclined Geosynchronous Orbit (GSO); Primary coverage: Entire Indian landmass and extending up to 1,500 km beyond its borders; Dual-frequency operation: L5 band (1176.45 MHz) and S-band (2492.028 MHz) ensuring higher accuracy than single-frequency GPS.
   - GAGAN (GPS Aided GEO Augmented Navigation): Satellite-Based Augmentation System (SBAS) jointly developed by ISRO and Airports Authority of India (AAI) over Indian airspace; provides precision approach navigation for civil aviation.
`
    },
    {
      title: 'Disaster Management Applications: Flood Mapping, Cyclone Tracking & Drought/Fire Monitoring',
      count: 5,
      scope: `
1. Remote Sensing & GIS in Disaster Lifecycle:
   - Flood Inundation & Hazard Mapping: Optical sensors fail during heavy monsoon rain due to dense cloud cover; Microwave Synthetic Aperture Radar (SAR from RISAT, Sentinel-1) penetrates clouds, rain, and operates day and night; Smooth water surfaces cause specular reflection away from radar antenna, appearing dark black on SAR images, making automated water extent extraction and flood damage assessment highly accurate (e.g. Godavari/Krishna floods, Budameru drain flood at Vijayawada 2024).
   - Tropical Cyclone Tracking & Early Warning: Geostationary meteorological satellites (INSAT-3D, INSAT-3DR) equipped with multi-spectral imagers and sounders monitor Sea Surface Temperature (SST), cloud top temperatures (detecting intense convective eyewall updrafts), and wind vectors every 15-30 minutes; Doppler Weather Radars (DWR) track cyclone eye and spiral rain bands within 400-500 km of coast (e.g. Visakhapatnam, Machilipatnam DWRs).
   - Drought Assessment & Vegetation Indices: Normalized Difference Vegetation Index (NDVI = (NIR - Red) / (NIR + Red); ranges from -1 to +1; healthy vegetation has high values ~0.6 to 0.9; water has negative values); Normalized Difference Water Index (NDWI = (Green - NIR) / (Green + NIR) or (NIR - SWIR) / (NIR + SWIR)); Standardized Precipitation Index (SPI) integrated into National Agricultural Drought Assessment and Monitoring System (NADAMS) by NRSC.
   - Forest Fire Detection: Near real-time satellite fire alerts by Forest Survey of India (FSI) using thermal infrared sensors (MODIS on Terra/Aqua and VIIRS on Suomi NPP); rapid SMS broadcast to beat forest officers.
   - Andhra Pradesh RTGS Integration: Real Time Governance Society (RTGS) Amaravati GIS dashboard integrating satellite imagery, Automated Weather Stations (AWS), reservoir water levels, and GIS road networks for real-time decision support during natural disasters.
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 8.4 GIS, GPS & Disaster Management Applications ===`);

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

generateExam8_4()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
