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

Generate high-yield, authentic, modern APPSC-standard multiple-choice questions (MCQs) on the Indian Financial System: Banking, RBI, Monetary Policy, Fiscal Policy & Taxation (GST).
Follow the modern APPSC pattern strictly:
1. Multi-Statement Evaluation ("Consider the following statements... Which of the statements given above is/are correct?"). Must format statement lists using:
   <ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
     <li style="margin-bottom: 6px; display: list-item;">Statement text...</li>
   </ol>
2. Match the Following: Use clean, structured HTML tables with List-I and List-II:
   <table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
     <thead>
       <tr style="background-color: #f1f5f9;">
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Financial Term / Tool / Deficit)</th>
         <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Definition / Formula / Mechanism)</th>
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
4. Monetary/Fiscal Policy instruments, RBI mechanisms or Tax laws.

Every question MUST:
- Include 4 options labeled 'a', 'b', 'c', 'd'. Exactly ONE option must have is_correct: true.
- Include a comprehensive HTML explanation detailing why the correct answer is right and why the other options are wrong/misleading, citing relevant RBI circulars, FRBM rules and GST provisions.
- Return output strictly as a valid JSON object matching the requested schema.`;

async function callDeepSeekBatch(batchTitle, batchScope, count = 5) {
  console.log(`Calling DeepSeek for Batch: "${batchTitle}" (${count} questions)...`);

  const userPrompt = `Generate exactly ${count} high-quality MCQs for the APPSC Paper-1 exam topic:
Sub-topic: "${batchTitle}"
Scope & Monetary/Fiscal/Banking Concepts:
${batchScope}

Archetypes to include in these ${count} questions:
- Multi-Statement Evaluation: 2 questions
- Match the Following (with styled HTML table): 1 question
- Assertion & Reason: 1 question
- Conceptual / Formula / Mechanism: 1 question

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

async function generateExam6_2() {
  const EXAM_ID = 4924;

  const BATCHES = [
    {
      title: 'Reserve Bank of India, Monetary Policy Framework & Banking Sector Reforms',
      count: 5,
      scope: `
1. Reserve Bank of India (RBI): Established on 1 April 1935 under RBI Act 1934 (Hilton Young Commission recommendations); Nationalized on 1 Jan 1949; Note issuance under Minimum Reserve System (maintaining minimum Rs 200 crore assets: Rs 115 crore in gold, Rs 85 crore in foreign securities).
2. Liquidity Management & Policy Rates: Policy Repo Rate (rate at which RBI lends short-term against government securities to commercial banks); Standing Deposit Facility (SDF - uncollateralized liquidity absorption rate introduced in 2022, acts as the floor of the LAF corridor); Marginal Standing Facility (MSF - emergency penal lending rate acting as the ceiling of LAF corridor); Cash Reserve Ratio (CRR - cash balance with RBI, no interest earned); Statutory Liquidity Ratio (SLR - liquid assets like gold/G-secs maintained by banks); Open Market Operations (OMO).
3. Monetary Policy Committee (MPC): Constituted under Section 45ZB of RBI Act 1934; 6 members (RBI Governor as ex-officio Chairperson with casting vote, Deputy Governor in charge of monetary policy, one RBI officer, and 3 external members appointed by Central Government); Flexible Inflation Targeting (FIT) target: 4% CPI headline inflation with tolerance band of +/- 2% (2% to 6%).
4. Banking Asset Quality & Resolution: Non-Performing Assets (NPAs - gross vs net NPA, Substandard, Doubtful, Loss assets); Prompt Corrective Action (PCA) framework based on capital, asset quality, and leverage; Insolvency and Bankruptcy Code (IBC) 2016 and National Company Law Tribunal (NCLT); National Asset Reconstruction Company Limited (NARCL / "Bad Bank").
`
    },
    {
      title: 'Money Market, Capital Market & Balance of Payments (External Sector)',
      count: 5,
      scope: `
1. Money Market Instruments: Call Money (overnight), Notice Money (2-14 days), Term Money (>14 days); Treasury Bills (issued by GoI at discount: 91-day, 182-day, 364-day); Commercial Bills; Commercial Paper (CP - unsecured short-term promissory note by top corporates); Certificates of Deposit (CD - issued by commercial banks).
2. Capital Market & Regulations: Primary Market (IPO, FPO, Rights Issue) vs Secondary Market (stock exchanges); SEBI Act 1992 (Securities and Exchange Board of India); Mutual funds, Foreign Portfolio Investors (FPIs), Qualified Institutional Buyers (QIBs); Bull vs Bear market terminology.
3. Balance of Payments (BOP): Current Account (merchandise trade balance of exports minus imports of goods, invisibles balance comprising services, remittances, income) vs Capital Account (Foreign Direct Investment FDI, Foreign Portfolio Investment FPI, External Commercial Borrowings ECB, NRI deposits, external assistance); Current Account Deficit (CAD) sustainable thresholds; Capital Account Convertibility (Tarapore Committees 1997 & 2006).
4. Foreign Exchange Reserves & Exchange Rate: Components of India's Forex Reserves (Foreign Currency Assets FCA, Gold reserves, Special Drawing Rights SDR with IMF, Reserve Tranche Position RTP in IMF); Nominal Effective Exchange Rate (NEER) vs Real Effective Exchange Rate (REER - adjusting for relative inflation differentials).
`
    },
    {
      title: 'Fiscal Policy, Government Budgeting, FRBM Act & Goods and Services Tax (GST)',
      count: 5,
      scope: `
1. Government Budgeting Concepts (Art 112 - Annual Financial Statement):
   - Revenue Account: Revenue Receipts (Tax Revenue: direct and indirect; Non-Tax Revenue: interest, dividends, user charges) vs Revenue Expenditure (maintenance, interest payments, subsidies, defence salaries).
   - Capital Account: Capital Receipts (Debt-creating like market borrowings vs Non-debt creating like recovery of loans and disinvestment) vs Capital Expenditure (creation of productive physical assets, roads, bridges, capital infusion).
   - Budgetary Deficits: Revenue Deficit (RD = Rev Exp - Rev Rec); Fiscal Deficit (FD = Total Exp - Non-debt receipts = Total Borrowings); Primary Deficit (PD = Fiscal Deficit - Interest Payments).
2. FRBM Act 2003 & Fiscal Consolidation: Fiscal Responsibility and Budget Management Act; Fiscal discipline roadmap; N.K. Singh Review Committee on FRBM (recommended Debt-to-GDP ratio target of 60%: 40% for Centre, 20% for States; Fiscal Deficit target of 3% of GDP); Escape clause conditions (national security, war, calamity, structural reforms).
3. Taxation Reforms & GST Architecture:
   - Direct Taxes (CBDT): Progressive nature; Personal income tax slabs, Corporate tax rate cuts; Vivad se Vishwas scheme.
   - Indirect Taxes (CBIC) & GST: 101st Constitutional Amendment Act 2016; Destination-based consumption tax on supply of goods and services; Subsumed Central Excise, Service Tax, State VAT, Central Sales Tax, Entry Tax, Luxury Tax; Dual GST model: CGST, SGST/UTGST, IGST (inter-state supply under Art 269A).
   - GST Council (Art 279A): Chaired by Union Finance Minister; Members: Union MoS Finance and Finance Ministers of all States/UTs with assemblies; Voting weightage: Central Govt has 1/3rd voting weight, all States combined have 2/3rd voting weight; 3/4th weighted majority required to pass resolutions; GST Compensation Cess and 5-year transition mechanism.
4. 15th Finance Commission Recommendations (N.K. Singh): Vertical devolution share of 41% to States (1% retained for new UTs of J&K and Ladakh); Horizontal formula criteria (Income distance 45%, Population 2011 15%, Area 15%, Forest & Ecology 10%, Demographic Performance 12.5%, Tax effort 2.5%).
`
    }
  ];

  console.log(`=== Starting Generation for Exam ${EXAM_ID}: 6.2 Indian Financial System, Banking, RBI & GST ===`);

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

generateExam6_2()
  .catch((e) => {
    console.error('Error during generation:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
