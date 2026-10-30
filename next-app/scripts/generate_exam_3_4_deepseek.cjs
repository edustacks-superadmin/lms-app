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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on the Socio-Cultural History of Andhra Pradesh & the Andhra Movement.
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
4. Chronological Sequence: Landmark leaders, struggles, pacts, or sessions ordered from earliest to latest.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Andhra History Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Chronological or Conceptual: 1 question

Return your response strictly as a JSON object:
{
  "questions": [
    {
      "archetype": "Multi-Statement" | "Match the Following" | "Assertion & Reason" | "Chronological",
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

async function generateExam3_4() {
  const EXAM_ID = 4914;

  const BATCHES = [
    {
      title: 'Ancient & Medieval Andhra Dynasties (Satavahanas, Ikshvakus, Chalukyas & Kakatiyas)',
      count: 5,
      scope: `
1. Satavahanas: Simuka, Satakarni I (Nanaghat inscription of Naganika), Gautamiputra Satakarni (Nasik prashasti of Gautami Balasri, "Ekabrahmana", "Kshatriya Dapa Mana Mardana"), Yajna Sri Satakarni (ship-marked coins symbolizing maritime power), Hala (Gatha Saptasati in Maharashtri Prakrit), Gunadhya (Brihatkatha in Paisachi Prakrit), Acharya Nagarjuna (Madhyamika philosophy, patronized at Sriparvata/Nagarjunakonda).
2. Ikshvakus & Vishnukundinas: Sri Chamtamula (founder, performer of Asvamedha), Virapurushadatta (Buddhist patrons at Nagarjunakonda, Mahachaitya, Ayaka pillars), Vishnukundina dynasty (Madhavavarma II, Janasraya Chhando Vichiti, Undavalli cave temples).
3. Eastern Chalukyas of Vengi: Kubja Vishnuvardhana (624 AD), Rajaraja Narendra (patronized Adikavi Nannaya Bhattu who commenced Telugu Mahabharata translation from Sanskrit), evolution of Telugu script and literature.
4. Kakatiyas of Warangal: Prola II, Rudradeva (Thousand Pillar Temple at Hanamkonda), Ganapatideva (Motupalli Abhaya Shasana charter protecting foreign seaborne trade), Rani Rudrama Devi (defended against Yadavas, visited by Venetian traveler Marco Polo), Prataparudra (Vidyanatha's Prataparudriya, fall to Delhi Sultanate in 1323), Ramappa Temple (Palampet, floating bricks, UNESCO World Heritage site).
`
    },
    {
      title: 'Qutb Shahis, Ceded Districts & Early Anti-Colonial Resistance in Andhra',
      count: 5,
      scope: `
1. Qutb Shahis of Golconda: Sultan Quli Qutb-ul-Mulk, Ibrahim Qutb Shah (celebrated as Malkibharama by Telugu poets, Addanki Gangadhara Kavi), Abul Hasan Tana Shah and Madanna-Akkanna administration, Kancherla Gopanna (Bhakta Ramadasu, builder of Bhadrachalam Rama Temple, author of Dasharathi Shatakam).
2. Ceded Districts & Thomas Munro: Handover of Rayalaseema districts (Bellary, Anantapur, Cuddapah, Kurnool) to the British by the Nizam in 1800; Sir Thomas Munro's introduction of the Ryotwari land revenue system, Munro's benevolent administration and his visit to Mantralayam Sri Raghavendra Swamy Mutt.
3. Early Rebellions Against British in Andhra: Uyyalawada Narasimha Reddy (Polygar revolt of 1846 in Koilkuntla against the East India Company, martyred in 1847), Rampa Rebellion of 1879 led by tribal leaders in Godavari agency against the Madras Forest Act and Abkari taxes.
`
    },
    {
      title: 'National Freedom Struggle in AP, Alluri Sitarama Raju & Andhra State Formation (1953/1956)',
      count: 5,
      scope: `
1. Freedom Movements in Andhra: Vandemataram movement (Bipin Chandra Pal's Rajahmundry tour 1907, Mutnuri Krishna Rao's Krishna Patrika); Chirala-Perala struggle (1921, Duggirala Gopalakrishnayya, Ramadandu volunteer corps, evacuation to Ramnagar to protest municipal taxes); Palnadu Forest Satyagraha (1921, Pullari grazing tax boycott, Kanneganti Hanumanthu martyred); Pedanandipadu no-tax campaign (1922, Parvataneni Veeraiah Chowdary).
2. Manyam Rampa Rebellion (1922-1924): Alluri Sitarama Raju (mobilized Koya and Konda Dora tribes against British oppression and Madras Forest Act 1882, daring attacks on police stations at Chintapalli, Krishnadevipeta, Rajavommangi, Addateegala, Rampachodavaram; captured and executed at Koyyuru on 7 May 1924).
3. Andhra Movement & State Formation: First Andhra Conference at Bapatla (1913, presided by B.N. Sarma, Konda Venkatappaiah); Sri Bagh Pact (1937, historic agreement between Coastal Andhra and Rayalaseema leaders regarding capital, High Court, and university location); JVP Committee (1949, Jawaharlal Nehru, Vallabhbhai Patel, Pattabhi Sitaramayya); Amarajeevi Potti Sreeramulu's supreme sacrifice (58-day fast unto death from 19 Oct to 15 Dec 1952 in Madras).
4. Creation of Andhra State & Andhra Pradesh: Andhra State inaugurated on 1 October 1953 with Kurnool as capital (Tanguturi Prakasam Pantulu as first Chief Minister, C.M. Trivedi as Governor); Fazal Ali States Reorganisation Commission (1955 recommendation for Visalandhra); Gentlemen's Agreement signed at Delhi on 20 February 1956; Formation of Andhra Pradesh on 1 November 1956 with Hyderabad as capital (Neelam Sanjiva Reddy as first Chief Minister).
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 3.4 Socio-Cultural History of AP & Andhra Movement ===`);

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

generateExam3_4()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(() => prisma.$disconnect());
