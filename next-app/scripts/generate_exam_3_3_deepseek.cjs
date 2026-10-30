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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on Modern Indian History & the Indian National Movement (1857-1947).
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
4. Chronological Sequence: Landmark freedom movements, pacts, sessions, or acts ordered from earliest to latest.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Historical Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Chronological Sequencing: 1 question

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

async function generateExam3_3() {
  const EXAM_ID = 4913;

  const BATCHES = [
    {
      title: 'Revolt of 1857, British Policies & Socio-Religious Reform Movements',
      count: 5,
      scope: `
1. Revolt of 1857: Immediate cause (Enfield rifle cartridge issue at Barrackpore by Mangal Pandey), political causes (Dalhousie's Doctrine of Lapse - Satara, Sambalpur, Jhansi, Nagpur; annexation of Awadh on grounds of misgovernance), centres and leadership (Bahadur Shah Zafar in Delhi, Begum Hazrat Mahal in Lucknow, Nana Saheb & Tantia Tope in Kanpur, Rani Lakshmibai in Jhansi, Kunwar Singh in Arrah/Bihar), consequences (Government of India Act 1858, end of East India Company rule, Queen's Proclamation of 1858).
2. Socio-Religious Reform Movements: Raja Ram Mohan Roy (Brahmo Samaj 1828, Sambad Kaumudi, Abolition of Sati Regulation XVII of 1829 under Lord William Bentinck); Ishwar Chandra Vidyasagar (Hindu Widows' Remarriage Act XV of 1856 under Lord Dalhousie/Canning); Jyotirao Phule (Satyashodhak Samaj 1873, Gulamgiri, education for women and depressed classes).
3. Reformers Across India & Andhra: Swami Dayananda Saraswati (Arya Samaj 1875, Satyarth Prakash, Shuddhi movement); Swami Vivekananda (Ramakrishna Mission 1897, Chicago Parliament of Religions 1893); Sir Syed Ahmad Khan (Aligarh Movement, Muhammadan Anglo-Oriental College 1875); Kandukuri Veeresalingam Pantulu (Father of Modern Telugu Renaissance, First widow remarriage in Andhra 1881, Hitakarini Samaj, Vivekavardhini journal).
`
    },
    {
      title: 'Early Nationalist Movement, Swadeshi & Revolutionary Struggle',
      count: 5,
      scope: `
1. Foundation & Moderate Phase of INC: Formation of Indian National Congress (December 1885 at Bombay, Gokuldas Tejpal Sanskrit College, A.O. Hume, W.C. Bonnerjee first president), Safety Valve theory; Moderate leaders: Dadabhai Naoroji (Drain of Wealth theory, "Poverty and Un-British Rule in India"), Gopal Krishna Gokhale (Servants of India Society), R.C. Dutt (Economic History of India).
2. Partition of Bengal & Swadeshi Movement (1905-1908): Partition announced by Lord Curzon (16 October 1905 observed as Day of Mourning and Raksha Bandhan), Boycott of foreign goods, National Council of Education, leadership of Lal-Bal-Pal (Lala Lajpat Rai, Bal Gangadhar Tilak, Bipin Chandra Pal) and Aurobindo Ghosh, Vandemataram movement in Andhra (Bipin Chandra Pal's visit to Rajahmundry 1907).
3. Radical Nationalism & Splits: Surat Split of INC (1907, Rash Behari Ghosh president), Morley-Minto Reforms 1909 (Indian Councils Act 1909 introducing communal electorates for Muslims), Ghadar Party (1913, Lala Har Dayal, San Francisco, Komagata Maru incident 1914), Home Rule League Movement (1916, Tilak's league in Maharashtra and Karnataka; Annie Besant's league in Madras/rest of India), Lucknow Pact 1916 (reunion of moderates and extremists, joint charter with Muslim League).
`
    },
    {
      title: 'Gandhian Era, Mass Movements & Path to Independence (1917 - 1947)',
      count: 5,
      scope: `
1. Entry of Gandhi & Non-Cooperation Movement: Champaran Satyagraha (1917, Tinkathia system), Ahmedabad Mill Strike (1918, first hunger strike), Kheda Satyagraha (1918); Rowlatt Act 1919 ("Black Act", no Dalil, no Vakil, no Appeal), Jallianwala Bagh Massacre (13 April 1919, General Dyer, Hunter Commission, Tagore renouncing knighthood); Non-Cooperation & Khilafat Movement (1920-1922, special session at Calcutta, annual session at Nagpur), Chauri Chaura incident (February 1922) leading to withdrawal.
2. Inter-War Developments: Swaraj Party (1923, C.R. Das and Motilal Nehru), Simon Commission boycott (1927-1928, "Simon Go Back"), Nehru Report (1928, dominion status, fundamental rights), Lahore Session 1929 (Jawaharlal Nehru president, Purna Swaraj resolution, tricolour unfurled on Ravi banks on 31 Dec 1929, 26 Jan 1930 declared Independence Day).
3. Civil Disobedience & Round Table Conferences: Dandi Salt March (12 March to 6 April 1930 from Sabarmati to Dandi, breaking salt law), Dharasana Salt Satyagraha (Sarojini Naidu), Gandhi-Irwin Pact (March 1931), Second Round Table Conference (1931, attended by Gandhi), Communal Award (1932 by Ramsay MacDonald), Poona Pact (September 1932, Gandhi and Dr. B.R. Ambedkar agreeing on reserved seats for Depressed Classes within general electorate).
4. Quit India & Partition: Government of India Act 1935 (Provincial Autonomy, bicameralism, Federal Court); August Offer (1940), Cripps Mission (1942); Quit India Movement (8 August 1942, Gowalia Tank Maidan Bombay, "Do or Die", underground radio of Usha Mehta); Subhas Chandra Bose and Indian National Army (INA / Azad Hind Fauj, Rani of Jhansi Regiment under Captain Lakshmi Sahgal, "Dilli Chalo"); Cabinet Mission Plan 1946; Mountbatten Plan (3 June 1947) & Indian Independence Act 1947.
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 3.3 Modern India & National Movement ===`);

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

generateExam3_3()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(() => prisma.$disconnect());
