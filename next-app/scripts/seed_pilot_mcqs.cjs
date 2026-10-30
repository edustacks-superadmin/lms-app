const path = require('path');
const { PrismaClient } = require(path.resolve(__dirname, '../next-app/node_modules/@prisma/client'));
const prisma = new PrismaClient();

const INSTITUTE_ID = BigInt(10);
const TARGET_EXAM_ID = 4903; // 1.1: International Affairs, Global Summits & International Organizations

const PILOT_QUESTIONS = [
  {
    type: 'Multi-Statement',
    text: `<p><strong>Consider the following statements regarding the expansion and membership of the BRICS grouping:</strong></p>
<ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
  <li style="margin-bottom: 6px; display: list-item;">At the 15th BRICS Summit held in Johannesburg, South Africa (2023), six new nations were officially invited to join as full members.</li>
  <li style="margin-bottom: 6px; display: list-item;">Egypt, Ethiopia, Iran, and the United Arab Emirates officially joined BRICS as full member states on 1st January 2024.</li>
  <li style="margin-bottom: 6px; display: list-item;">Argentina accepted the formal invitation and officially joined the grouping under President Javier Milei.</li>
</ol>
<p>Which of the statements given above is/are <strong>correct</strong>?</p>`,
    options: [
      { label: 'a', text: '1 only', isCorrect: false },
      { label: 'b', text: '1 and 2 only', isCorrect: true },
      { label: 'c', text: '2 and 3 only', isCorrect: false },
      { label: 'd', text: '1, 2 and 3', isCorrect: false }
    ],
    explanation: `<p><strong>Correct Answer: (b) 1 and 2 only</strong></p>
<p><strong>Detailed Analysis:</strong></p>
<ul style="list-style-type: disc; margin-left: 24px; padding-left: 6px; margin-top: 6px;">
  <li style="margin-bottom: 4px; display: list-item;"><strong>Statement 1 is correct:</strong> At the 15th BRICS Summit in Johannesburg (August 2023), six nations were invited: Argentina, Egypt, Ethiopia, Iran, Saudi Arabia, and the United Arab Emirates.</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>Statement 2 is correct:</strong> On 1st January 2024, Egypt, Ethiopia, Iran, and the UAE formally became full members of BRICS.</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>Statement 3 is incorrect:</strong> Following the election of President Javier Milei in late 2023, Argentina formally withdrew its application and declined to join BRICS, reversing the previous administration's foreign policy decision.</li>
</ul>`
  },
  {
    type: 'Match the Following',
    text: `<p><strong>Match List-I (International Organization / Specialized Agency) with List-II (Headquarters Location) and select the correct answer using the codes given below:</strong></p>
<table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
  <thead>
    <tr style="background-color: #f1f5f9;">
      <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Agency)</th>
      <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Headquarters)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">A. International Maritime Organization (IMO)</td>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">1. Vienna, Austria</td>
    </tr>
    <tr>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">B. International Atomic Energy Agency (IAEA)</td>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">2. London, United Kingdom</td>
    </tr>
    <tr>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">C. UN Tourism (formerly UNWTO)</td>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">3. Montreal, Canada</td>
    </tr>
    <tr>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">D. International Civil Aviation Organization (ICAO)</td>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">4. Madrid, Spain</td>
    </tr>
  </tbody>
</table>
<p><strong>Codes:</strong></p>`,
    options: [
      { label: 'a', text: 'A-2, B-1, C-4, D-3', isCorrect: true },
      { label: 'b', text: 'A-1, B-2, C-3, D-4', isCorrect: false },
      { label: 'c', text: 'A-2, B-4, C-1, D-3', isCorrect: false },
      { label: 'd', text: 'A-3, B-1, C-4, D-2', isCorrect: false }
    ],
    explanation: `<p><strong>Correct Answer: (a) A-2, B-1, C-4, D-3</strong></p>
<p><strong>Key Facts & Headquarters:</strong></p>
<ul style="list-style-type: disc; margin-left: 24px; padding-left: 6px; margin-top: 6px;">
  <li style="margin-bottom: 4px; display: list-item;"><strong>IMO (International Maritime Organization):</strong> London, UK (Established 1948).</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>IAEA (International Atomic Energy Agency):</strong> Vienna International Centre, Vienna, Austria (Established 1957, "Atoms for Peace").</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>UN Tourism (UNWTO):</strong> Madrid, Spain (Specialized agency promoting responsible and sustainable tourism).</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>ICAO (International Civil Aviation Organization):</strong> Montreal, Quebec, Canada (Created under the Chicago Convention of 1944).</li>
</ul>`
  },
  {
    type: 'Assertion & Reason',
    text: `<p><strong>Given below are two statements, one is labelled as Assertion (A) and the other as Reason (R):</strong></p>
<p style="margin-left: 15px;"><strong>Assertion (A):</strong> Under Article 27 of the United Nations Charter, decisions of the UN Security Council on non-procedural matters require the concurring votes of the five permanent members (P5).</p>
<p style="margin-left: 15px;"><strong>Reason (R):</strong> In established UN practice and legal precedent, an abstention or absence by a permanent member is treated as a negative veto that prevents the resolution from being adopted.</p>
<p>In the context of the above statements, which one of the following is correct?</p>`,
    options: [
      { label: 'a', text: 'Both (A) and (R) are true, and (R) is the correct explanation of (A).', isCorrect: false },
      { label: 'b', text: 'Both (A) and (R) are true, but (R) is not the correct explanation of (A).', isCorrect: false },
      { label: 'c', text: '(A) is true, but (R) is false.', isCorrect: true },
      { label: 'd', text: '(A) is false, but (R) is true.', isCorrect: false }
    ],
    explanation: `<p><strong>Correct Answer: (c) (A) is true, but (R) is false.</strong></p>
<p><strong>Detailed Explanation:</strong></p>
<ul style="list-style-type: disc; margin-left: 24px; padding-left: 6px; margin-top: 6px;">
  <li style="margin-bottom: 4px; display: list-item;"><strong>Assertion (A) is true:</strong> Article 27(3) of the UN Charter stipulates that decisions on all substantive (non-procedural) matters require an affirmative vote of nine members including the concurring votes of the permanent members (the "veto power").</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>Reason (R) is false:</strong> Under continuous legal precedent dating back to the 1946–1950 period (reaffirmed by the International Court of Justice in the 1971 Namibia Advisory Opinion), a permanent member's <em>abstention or voluntary absence</em> is <strong>NOT</strong> treated as a veto. A resolution passes if it secures 9 affirmative votes and no permanent member casts an explicit negative vote.</li>
</ul>`
  },
  {
    type: 'Multi-Statement',
    text: `<p><strong>With reference to the 18th G20 Leaders' Summit held in New Delhi under India's Presidency in September 2023, consider the following statements:</strong></p>
<ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
  <li style="margin-bottom: 6px; display: list-item;">The African Union (AU) was admitted as a permanent member of the G20, making it the second regional bloc after the European Union.</li>
  <li style="margin-bottom: 6px; display: list-item;">The Global Biofuels Alliance (GBA) was officially launched on the sidelines of the summit, with India, the USA, and Brazil as founding members.</li>
  <li style="margin-bottom: 6px; display: list-item;">The New Delhi Leaders' Declaration failed to achieve consensus and concluded without an agreed joint communique.</li>
</ol>
<p>Which of the statements given above is/are <strong>correct</strong>?</p>`,
    options: [
      { label: 'a', text: '1 only', isCorrect: false },
      { label: 'b', text: '1 and 2 only', isCorrect: true },
      { label: 'c', text: '2 and 3 only', isCorrect: false },
      { label: 'd', text: '1, 2 and 3', isCorrect: false }
    ],
    explanation: `<p><strong>Correct Answer: (b) 1 and 2 only</strong></p>
<p><strong>Key Highlights of India's G20 Presidency:</strong></p>
<ul style="list-style-type: disc; margin-left: 24px; padding-left: 6px; margin-top: 6px;">
  <li style="margin-bottom: 4px; display: list-item;"><strong>Statement 1 is correct:</strong> Under India’s historic initiative, the 55-nation African Union was inducted as a permanent member of the G20.</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>Statement 2 is correct:</strong> Prime Minister Narendra Modi, alongside US President Joe Biden and Brazilian President Lula da Silva, launched the Global Biofuels Alliance (GBA) to advance sustainable biofuel production.</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>Statement 3 is incorrect:</strong> The New Delhi Summit achieved a historic <strong>100% consensus</strong> across all 83 paragraphs of the G20 New Delhi Leaders' Declaration without any dissenting footnotes or Chair summaries.</li>
</ul>`
  },
  {
    type: 'Match the Following',
    text: `<p><strong>Match List-I (Global Report / Index) with List-II (Publishing Body / Organization) and select the correct answer:</strong></p>
<table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
  <thead>
    <tr style="background-color: #f1f5f9;">
      <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Report / Index)</th>
      <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Publishing Body)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">A. Global Gender Gap Report</td>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">1. International Monetary Fund (IMF)</td>
    </tr>
    <tr>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">B. World Economic Outlook</td>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">2. World Economic Forum (WEF)</td>
    </tr>
    <tr>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">C. Human Development Report (HDI)</td>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">3. Welthungerhilfe and Concern Worldwide</td>
    </tr>
    <tr>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">D. Global Hunger Index</td>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">4. United Nations Development Programme (UNDP)</td>
    </tr>
  </tbody>
</table>
<p><strong>Codes:</strong></p>`,
    options: [
      { label: 'a', text: 'A-2, B-1, C-4, D-3', isCorrect: true },
      { label: 'b', text: 'A-1, B-2, C-3, D-4', isCorrect: false },
      { label: 'c', text: 'A-4, B-1, C-2, D-3', isCorrect: false },
      { label: 'd', text: 'A-2, B-4, C-1, D-3', isCorrect: false }
    ],
    explanation: `<p><strong>Correct Answer: (a) A-2, B-1, C-4, D-3</strong></p>
<p><strong>Institutional Sources:</strong></p>
<ul style="list-style-type: disc; margin-left: 24px; padding-left: 6px; margin-top: 6px;">
  <li style="margin-bottom: 4px; display: list-item;"><strong>Global Gender Gap Report:</strong> World Economic Forum (WEF) (measures economic participation, educational attainment, health/survival, and political empowerment).</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>World Economic Outlook (WEO):</strong> International Monetary Fund (IMF) (published biannually analyzing global GDP growth trajectories).</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>Human Development Report / HDI:</strong> United Nations Development Programme (UNDP) (formulated by Mahbub ul Haq and Amartya Sen).</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>Global Hunger Index (GHI):</strong> Welthungerhilfe (Germany) and Concern Worldwide (Ireland).</li>
</ul>`
  },
  {
    type: 'Chronological Ordering',
    text: `<p><strong>Arrange the following landmark international environmental and diplomatic milestones in correct chronological order (from earliest to latest):</strong></p>
<ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
  <li style="margin-bottom: 6px; display: list-item;">Ramsar Convention on Wetlands of International Importance</li>
  <li style="margin-bottom: 6px; display: list-item;">United Nations Conference on the Human Environment (Stockholm Conference)</li>
  <li style="margin-bottom: 6px; display: list-item;">Montreal Protocol on Substances that Deplete the Ozone Layer</li>
  <li style="margin-bottom: 6px; display: list-item;">United Nations Conference on Environment and Development (Rio Earth Summit)</li>
</ol>
<p>Select the correct code:</p>`,
    options: [
      { label: 'a', text: '1 — 2 — 3 — 4', isCorrect: true },
      { label: 'b', text: '2 — 1 — 3 — 4', isCorrect: false },
      { label: 'c', text: '1 — 3 — 2 — 4', isCorrect: false },
      { label: 'd', text: '2 — 4 — 1 — 3', isCorrect: false }
    ],
    explanation: `<p><strong>Correct Answer: (a) 1 — 2 — 3 — 4</strong></p>
<p><strong>Chronology & Historical Milestones:</strong></p>
<ul style="list-style-type: disc; margin-left: 24px; padding-left: 6px; margin-top: 6px;">
  <li style="margin-bottom: 4px; display: list-item;"><strong>1. Ramsar Convention:</strong> Adopted on <strong>2nd February 1971</strong> in Ramsar, Iran (came into force 1975). World Wetlands Day commemorates this date.</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>2. Stockholm Conference:</strong> Held in <strong>June 1972</strong> in Stockholm, Sweden; led directly to the creation of UNEP (United Nations Environment Programme).</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>3. Montreal Protocol:</strong> Agreed on <strong>16th September 1987</strong> (entered into force 1989) to phase out CFCs and ozone-depleting halons.</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>4. Rio Earth Summit:</strong> Held in <strong>June 1992</strong> in Rio de Janeiro, Brazil; produced Agenda 21, UNFCCC, CBD, and UNCCD.</li>
</ul>`
  },
  {
    type: 'Assertion & Reason',
    text: `<p><strong>Given below are two statements, one is labelled as Assertion (A) and the other as Reason (R):</strong></p>
<p style="margin-left: 15px;"><strong>Assertion (A):</strong> The International Court of Justice (ICJ) in The Hague adjudicates legal disputes only between sovereign States and has no jurisdiction to try individuals accused of war crimes.</p>
<p style="margin-left: 15px;"><strong>Reason (R):</strong> Criminal prosecutions against individuals for genocide, crimes against humanity, and war crimes fall under the jurisdiction of the International Criminal Court (ICC), established under the Rome Statute.</p>
<p>In the context of the above statements, which one of the following is correct?</p>`,
    options: [
      { label: 'a', text: 'Both (A) and (R) are true, and (R) is the correct explanation of (A).', isCorrect: false },
      { label: 'b', text: 'Both (A) and (R) are true, but (R) is not the correct explanation of (A).', isCorrect: true },
      { label: 'c', text: '(A) is true, but (R) is false.', isCorrect: false },
      { label: 'd', text: '(A) is false, but (R) is true.', isCorrect: false }
    ],
    explanation: `<p><strong>Correct Answer: (b) Both (A) and (R) are true, but (R) is not the correct explanation of (A).</strong></p>
<p><strong>Legal Differentiation:</strong></p>
<ul style="list-style-type: disc; margin-left: 24px; padding-left: 6px; margin-top: 6px;">
  <li style="margin-bottom: 4px; display: list-item;"><strong>Assertion (A) is true:</strong> Under Article 34(1) of the ICJ Statute, <em>"Only states may be parties in cases before the Court."</em> The ICJ is the principal judicial organ of the UN and decides state-to-state disputes and gives advisory opinions.</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>Reason (R) is true:</strong> The ICC is a distinct, treaty-based international criminal tribunal established by the Rome Statute (1998) to prosecute individuals with individual criminal liability.</li>
  <li style="margin-bottom: 4px; display: list-item;">While both statements are independently true, (R) provides the mandate of a separate court (the ICC) rather than explaining the constitutional limitation found in the ICJ Statute itself. Hence, (b) is the correct answer.</li>
</ul>`
  },
  {
    type: 'Multi-Statement',
    text: `<p><strong>Consider the following statements regarding the Shanghai Cooperation Organisation (SCO):</strong></p>
<ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
  <li style="margin-bottom: 6px; display: list-item;">India and Pakistan were admitted as full members of the SCO simultaneously at the Astana Summit in 2017.</li>
  <li style="margin-bottom: 6px; display: list-item;">The Regional Anti-Terrorist Structure (RATS) is a permanent organ of the SCO headquartered in Tashkent, Uzbekistan.</li>
  <li style="margin-bottom: 6px; display: list-item;">Belarus became the 10th full member of the SCO at the Astana Summit in July 2024.</li>
</ol>
<p>Which of the statements given above are <strong>correct</strong>?</p>`,
    options: [
      { label: 'a', text: '1 and 2 only', isCorrect: false },
      { label: 'b', text: '2 and 3 only', isCorrect: false },
      { label: 'c', text: '1 and 3 only', isCorrect: false },
      { label: 'd', text: '1, 2 and 3', isCorrect: true }
    ],
    explanation: `<p><strong>Correct Answer: (d) 1, 2 and 3</strong></p>
<p><strong>SCO Strategic Facts:</strong></p>
<ul style="list-style-type: disc; margin-left: 24px; padding-left: 6px; margin-top: 6px;">
  <li style="margin-bottom: 4px; display: list-item;"><strong>Statement 1 is correct:</strong> India and Pakistan officially transitioned from observer status to full members at the Astana Summit in June 2017.</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>Statement 2 is correct:</strong> RATS (Regional Anti-Terrorist Structure) operates continuously out of Tashkent, Uzbekistan, coordinating intelligence sharing on terrorism, separatism, and extremism.</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>Statement 3 is correct:</strong> Following Iran's induction in 2023, Belarus was formally inducted as the 10th full member state at the SCO Summit in Astana in July 2024.</li>
</ul>`
  },
  {
    type: 'Match the Following',
    text: `<p><strong>Match List-I (Strategic Maritime Chokepoint) with List-II (Connecting Waters / Geographical Boundaries) and select the correct answer:</strong></p>
<table style="width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid #cbd5e1;">
  <thead>
    <tr style="background-color: #f1f5f9;">
      <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-I (Chokepoint)</th>
      <th style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: left;">List-II (Geographical Location)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">A. Strait of Hormuz</td>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">1. Connects the Red Sea with the Gulf of Aden</td>
    </tr>
    <tr>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">B. Bab-el-Mandeb Strait</td>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">2. Connects the Persian Gulf with the Gulf of Oman</td>
    </tr>
    <tr>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">C. Strait of Malacca</td>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">3. Connects the Black Sea with the Sea of Marmara</td>
    </tr>
    <tr>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">D. Bosporus Strait</td>
      <td style="padding: 8px 12px; border: 1px solid #cbd5e1;">4. Connects the Andaman Sea (Indian Ocean) with the South China Sea</td>
    </tr>
  </tbody>
</table>
<p><strong>Codes:</strong></p>`,
    options: [
      { label: 'a', text: 'A-2, B-1, C-4, D-3', isCorrect: true },
      { label: 'b', text: 'A-1, B-2, C-4, D-3', isCorrect: false },
      { label: 'c', text: 'A-2, B-1, C-3, D-4', isCorrect: false },
      { label: 'd', text: 'A-4, B-3, C-2, D-1', isCorrect: false }
    ],
    explanation: `<p><strong>Correct Answer: (a) A-2, B-1, C-4, D-3</strong></p>
<p><strong>Strategic Importance:</strong></p>
<ul style="list-style-type: disc; margin-left: 24px; padding-left: 6px; margin-top: 6px;">
  <li style="margin-bottom: 4px; display: list-item;"><strong>Strait of Hormuz:</strong> Lies between Oman/UAE and Iran; channels approximately 20-25% of global petroleum transit from the Persian Gulf to the Gulf of Oman / Arabian Sea.</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>Bab-el-Mandeb ("Gate of Tears"):</strong> Situated between Djibouti/Eritrea (Horn of Africa) and Yemen (Arabian Peninsula); critical southern entrance to the Red Sea leading to the Suez Canal.</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>Strait of Malacca:</strong> Between the Malay Peninsula and the Indonesian island of Sumatra; connects the Indian Ocean with the Pacific (South China Sea).</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>Bosporus Strait:</strong> Located in Istanbul, Turkey; unites the Black Sea with the Sea of Marmara.</li>
</ul>`
  },
  {
    type: 'Multi-Statement',
    text: `<p><strong>With reference to modern minilateral groupings in which India is a core partner, consider the following statements:</strong></p>
<ol style="list-style-type: decimal; margin-left: 26px; padding-left: 6px; margin-top: 8px; margin-bottom: 8px;">
  <li style="margin-bottom: 6px; display: list-item;">The Quad (Quadrilateral Security Dialogue) comprises India, the United States, Japan, and Australia.</li>
  <li style="margin-bottom: 6px; display: list-item;">The I2U2 initiative is comprised of India, Israel, the United Arab Emirates, and the United States, focusing on joint investments in water, energy, transportation, space, health, and food security.</li>
  <li style="margin-bottom: 6px; display: list-item;">The Quad was originally established as a military alliance with a mutual defence pact similar to NATO Article 5.</li>
</ol>
<p>Which of the statements given above is/are <strong>correct</strong>?</p>`,
    options: [
      { label: 'a', text: '1 only', isCorrect: false },
      { label: 'b', text: '1 and 2 only', isCorrect: true },
      { label: 'c', text: '2 and 3 only', isCorrect: false },
      { label: 'd', text: '1, 2 and 3', isCorrect: false }
    ],
    explanation: `<p><strong>Correct Answer: (b) 1 and 2 only</strong></p>
<p><strong>Analysis of Minilateral Formats:</strong></p>
<ul style="list-style-type: disc; margin-left: 24px; padding-left: 6px; margin-top: 6px;">
  <li style="margin-bottom: 4px; display: list-item;"><strong>Statement 1 is correct:</strong> The Quad consists of India, Japan, Australia, and the USA. It focuses on a free, open, and inclusive Indo-Pacific.</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>Statement 2 is correct:</strong> The I2U2 group ("West Asian Quad") brings together India, Israel, UAE, and USA, targeting collaborative investments across six key pillars (water, energy, transport, space, health, food security).</li>
  <li style="margin-bottom: 4px; display: list-item;"><strong>Statement 3 is incorrect:</strong> The Quad is <strong>NOT</strong> a military alliance and possesses no mutual defence treaties. It is a diplomatic consultative forum collaborating on maritime domain awareness, HADR (humanitarian assistance/disaster relief), critical technologies, vaccine initiatives, and green shipping corridors.</li>
</ul>`
  }
];

async function main() {
  console.log(`=== Re-seeding 10 Pilot MCQs into Exam ${TARGET_EXAM_ID} with Explicit List Styling ===`);

  const currentExamQuestions = await prisma.exam_questions.findMany({
    where: { exam_id: TARGET_EXAM_ID },
    orderBy: { order: 'asc' }
  });

  for (let i = 0; i < currentExamQuestions.length; i++) {
    const eq = currentExamQuestions[i];
    const qData = PILOT_QUESTIONS[i];
    if (qData) {
      await prisma.questions.update({
        where: { id: eq.question_id },
        data: {
          question_text: qData.text,
          explanation: qData.explanation
        }
      });
      console.log(`Updated Question ID ${eq.question_id} with explicit decimal list styles`);
    }
  }

  console.log('=== All pilot questions successfully updated! ===');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
