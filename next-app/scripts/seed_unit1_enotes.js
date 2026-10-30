const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const unit1ENotes = {
    title: "Unit 1: Major Current Events (AP, National & International) — Comprehensive eNotes",
    subject: "APPSC General Studies & Mental Ability",
    version: "2026.1",
    headings: [
        {
            id: "u1-topic-1",
            heading: "1. Andhra Pradesh State Affairs & Flagship Projects",
            tag: "AP Special",
            readTime: "6 mins",
            keyTakeaways: [
                "Polavaram Multipurpose Irrigation Project: National project status under AP Reorganisation Act 2014; dam height 45.72m on Godavari River.",
                "Amaravati Capital Master Plan: Revitalisation of 29 capital region villages under CRDA; Seed Capital area spanning 16.9 sq km.",
                "AP Green Energy Corridor: Target of 25 GW renewable generation including Kurnool Ultra Solar Park and Pinnapuram Integrated Renewable Energy Project."
            ],
            summary: "Critical high-yield coverage of Andhra Pradesh state initiatives, infrastructure milestones, capital development, and socioeconomic welfare schemes.",
            content: `### 1. Polavaram Irrigation Project (Indira Sagar)
The Polavaram Project is a major multi-purpose irrigation project on the **Godavari River** in Eluru and Alluri Sitharama Raju districts of Andhra Pradesh.
- **National Project Status**: Accorded status under Section 90 of the *Andhra Pradesh Reorganisation Act, 2014*.
- **Full Reservoir Level (FRL)**: $45.72\\text{ metres}$ ($150\\text{ feet}$).
- **Gross Storage Capacity**: $194.6\\text{ TMC}$ (Live capacity: $75.2\\text{ TMC}$).
- **Command Area Benefit**: Irrigates $7.2\\text{ lakh acres}$ across Godavari, Krishna, and Visakhapatnam districts.
- **Inter-basin Transfer**: Diverts $80\\text{ TMC}$ of Godavari floodwater into the Krishna River basin via the Right Main Canal (Pattiseema Lift Scheme integration).

### 2. Amaravati Capital City Development
- **Statutory Framework**: Governed by the *Andhra Pradesh Capital Region Development Authority (APCRDA) Act*.
- **Land Pooling Scheme (LPS)**: Over $33,000\\text{ acres}$ pooled voluntarily by farmers across 29 villages in Guntur district — recognized as one of India's largest voluntary land assembly mechanisms.
- **Government Core City**: Concentrated in Rayapudi and Velagapudi (Interim Government Complex housing the AP State Secretariat and Legislature).

### 3. Key State Socioeconomic Indicators (High-Yield Exam Table)
| Parameter | Andhra Pradesh Metric | National Average | Exam Significance |
|---|---|---|---|
| **Coastline Length** | $974\\text{ km}$ | 2nd longest in India (after Gujarat) | Maritime trade & blue economy hubs |
| **Major Ports** | Visakhapatnam (Major Port) + Krishnapatnam, Gangavaram, Ramayapatnam, Bhavanapadu | — | Port-led industrialisation corridors (VCIC & CBIC) |
| **Forest Cover** | $\\approx 29.78\\%$ of geographical area | $21.71\\%$ | Sustainable Development Goals (SDG 15) |`
        },
        {
            id: "u1-topic-2",
            heading: "2. Major National Schemes, Missions & Economic Policies",
            tag: "National Affairs",
            readTime: "7 mins",
            keyTakeaways: [
                "PM Surya Ghar Muft Bijli Yojana: Outlay ₹75,021 Cr, providing up to 300 units free power to 1 crore households via rooftop solar.",
                "National Green Hydrogen Mission: Target 5 MMT Green H2 per annum by 2030; SIGHT incentive program for electrolysers.",
                "PM GatiShakti National Master Plan: Unified digital platform integrating 16 ministries for multi-modal logistics coordination."
            ],
            summary: "Comprehensive synthesis of transformative central government initiatives, renewable energy targets, and national infrastructure corridors.",
            content: `### 1. PM Surya Ghar: Muft Bijli Yojana
Launched in February 2024 to illuminate 1 crore households by providing up to 300 units of free electricity every month.
- **Total Financial Outlay**: $\\text{\\rupee}75,021\\text{ Crore}$.
- **Subsidy Structure**:
  - $1\\text{ kW system}$: $\\text{\\rupee}30,000$ direct financial assistance.
  - $2\\text{ kW system}$: $\\text{\\rupee}60,000$.
  - $3\\text{ kW and above}$: $\\text{\\rupee}78,000$ maximum central subsidy.
- **Expected Impact**: Addition of $30\\text{ GW}$ of solar rooftop capacity in the residential sector, reducing $\\approx 720\\text{ million tonnes}$ of $\\text{CO}_2$ equivalent emissions over 25 years.

### 2. National Green Hydrogen Mission
- **Target**: Production of at least $5\\text{ MMT}$ (Million Metric Tonnes) of green hydrogen per annum by 2030.
- **Renewable Energy Integration**: Addition of $\\approx 125\\text{ GW}$ renewable generation capacity.
- **Key Sub-Schemes**:
  - **SIGHT (Strategic Interventions for Green Hydrogen Transition)**: Financial incentives for domestic manufacturing of electrolysers and production of Green Hydrogen.
  - **Green Hydrogen Hubs**: Designated coastal clusters and port regions (including Visakhapatnam and Mangalore).

### 3. High-Yield Policy Comparison Matrix
| Mission Name | Nodal Ministry | Primary Target | Milestone Year |
|---|---|---|---|
| **PM GatiShakti** | Ministry of Commerce & Industry (DPIIT) | Multi-modal logistics connectivity | 2024–2025 |
| **Jal Jeevan Mission** | Ministry of Jal Shakti | Functional Household Tap Connection (FHTC) to every rural home | 2024 |
| **Viksit Bharat @2047** | NITI Aayog | Transforming India into a developed economy ($>\\$30\\text{ Trillion}$) | Centenary Year 2047 |`
        },
        {
            id: "u1-topic-3",
            heading: "3. Science, Defense & Space Technology Milestones",
            tag: "S&T / Defense",
            readTime: "6 mins",
            keyTakeaways: [
                "Chandrayaan-3: Soft landing at Lunar South Pole ('Shiv Shakti Point') on August 23, celebrated as National Space Day.",
                "Aditya-L1: India's first solar observatory stationed at Sun-Earth Lagrange Point 1 (L1), 1.5 million km from Earth.",
                "Agni-5 with MIRV: Successful test under 'Mission Divyastra' enabling multiple warheads against independent targets."
            ],
            summary: "ISRO planetary missions, DRDO strategic deterrent advancements, and deep-space observation milestones for APPSC general science.",
            content: `### 1. Chandrayaan-3 Lunar Mission
- **Launch Vehicle**: LVM3-M4 (Fat Boy / Bahubali) from Satish Dhawan Space Centre (SDSC-SHAR), Sriharikota, Andhra Pradesh.
- **Touchdown Date**: **23 August 2023** at Lunar South Pole latitude $\\approx 69.37^\\circ\\text{ S}$.
- **Designated Names**:
  - Landing Site: **Shiv Shakti Point**.
  - Chandrayaan-2 Crash Site: **Tiranga Point**.
  - National Space Day: **August 23** declared by the Government of India.
- **Payloads on Vikram Lander**:
  - **RAMBHA-LP**: Measures lunar surface plasma density.
  - **ChaSTE**: Measures thermal conductivity and temperature gradient up to $10\\text{ cm}$ depth.
  - **ILSA**: Detects lunar seismic activity.

### 2. Aditya-L1 Solar Observatory
- **Orbit Placement**: Halo orbit around **Lagrange Point 1 (L1)** of the Sun-Earth system, approximately $1.5\\text{ million km}$ from Earth.
- **Key Scientific Advantage**: Uninterrupted view of the Sun without eclipses or occultation.
- **Primary Payloads**:
  - **VELC (Visible Emission Line Coronagraph)**: Solar corona imaging and spectroscopy.
  - **SUIT (Solar Ultraviolet Imaging Telescope)**: Photosphere and chromosphere ultraviolet imaging.

### 3. Mission Divyastra (Agni-5 MIRV)
- **Technology**: **MIRV (Multiple Independently Targetable Re-entry Vehicle)**.
- **Significance**: Places India among an elite group of nations (US, Russia, China, France, UK) possessing intercontinental multi-warhead capability.
- **Operational Range**: Exceeds $5,000\\text{ km}$ with road-mobile canister launch capability.`
        },
        {
            id: "u1-topic-4",
            heading: "4. International Summits, Treaties & Geopolitics",
            tag: "International",
            readTime: "5 mins",
            keyTakeaways: [
                "G20 New Delhi Leaders' Declaration: Historic consensus; African Union admitted as 21st permanent member of G20 under Indian Presidency.",
                "India-Middle East-Europe Economic Corridor (IMEC): Rail-ship multimodal corridor linking India, Arabian Gulf, and Europe.",
                "COP28 UAE Consensus: Historic commitment to 'transition away from fossil fuels in energy systems' to reach net-zero by 2050."
            ],
            summary: "Analysis of major multilateral forums, India's diplomatic leadership, global economic corridors, and international climate treaties.",
            content: `### 1. 18th G20 Summit (New Delhi, India)
- **Theme**: *"Vasudhaiva Kutumbakam"* — *"One Earth, One Family, One Future"*.
- **Major Diplomatic Breakthroughs**:
  - **African Union (AU)** inducted as a full permanent member of the G20.
  - **Global Biofuels Alliance (GBA)** launched with India, USA, and Brazil as founding members.
  - **New Delhi Declaration**: Unanimous consensus adopted on day 1 covering sustainable finance, multilateral development bank (MDB) reforms, and digital public infrastructure (DPI).

### 2. India-Middle East-Europe Economic Corridor (IMEC)
- **Framework**: Unveiled on the sidelines of the G20 Summit under the *Partnership for Global Infrastructure and Investment (PGII)*.
- **Two Distinct Corridors**:
  - **Eastern Corridor**: Connecting ports in Western India (Mundra, Kandla, JNPT) to the Arabian Gulf (UAE, Saudi Arabia).
  - **Northern Corridor**: Connecting Arabian Gulf overland via rail to Mediterranean ports (Haifa, Greece) and onwards to Europe.

### 3. COP28 Climate Summit (Dubai, UAE)
- **Loss and Damage Fund**: Formally operationalised with World Bank as interim trustee for 4 years.
- **Global Renewable Energy Target**: Tripling world renewable energy capacity to $11,000\\text{ GW}$ and doubling energy efficiency rate by 2030.
- **Transitioning Away from Fossil Fuels**: First-ever explicit mention in 28 years of UN climate negotiations.`
        },
        {
            id: "u1-topic-5",
            heading: "5. National Honours, Key Indices & High-Yield Appointments",
            tag: "Exam Facts",
            readTime: "4 mins",
            keyTakeaways: [
                "Bharat Ratna 2024: Awarded to Karpoori Thakur, L.K. Advani, P.V. Narasimha Rao, Chaudhary Charan Singh, and M.S. Swaminathan.",
                "Global Innovation Index 2024: India ranked 39th out of 133 economies (top among Central and Southern Asian economies).",
                "Chief Election Commissioner & EC Act 2023: Search committee headed by Law Minister; Selection Committee comprising PM, Union Minister, and Leader of Opposition/Single Largest Party."
            ],
            summary: "Quick-reference compendium of civilian honors, global indices, and constitutional appointments frequently tested in APPSC exams.",
            content: `### 1. Bharat Ratna Recipients (2024)
Highest civilian honor of the Republic of India awarded to 5 distinguished nation-builders:
1. **P. V. Narasimha Rao** (Posthumous): 9th Prime Minister of India; architect of 1991 economic liberalisation and Look East policy; former Chief Minister of undivided Andhra Pradesh.
2. **Dr. M. S. Swaminathan** (Posthumous): Father of the Indian Green Revolution; pioneer of high-yielding semi-dwarf wheat and rice varieties.
3. **Chaudhary Charan Singh** (Posthumous): 5th Prime Minister of India; champion of agrarian reforms and peasant welfare.
4. **Karpoori Thakur** (Posthumous): Former Chief Minister of Bihar known as *"Jan Nayak"*; pioneer of affirmative social reservation policies.
5. **Lal Krishna Advani**: Former Deputy Prime Minister and long-serving parliamentarian.

### 2. India's Ranking in Prominent Global & National Indices
| Index Name | Publishing Organisation | India's Rank | Key Takeaway |
|---|---|---|---|
| **Global Innovation Index (GII)** | WIPO (World Intellectual Property Org) | **39th** | Up from 81st in 2015; leads Lower-Middle-Income economies |
| **Human Development Index (HDI)** | UNDP | **134th** | Value: $0.644$ (Medium Human Development category) |
| **World Press Freedom Index** | Reporters Without Borders (RSF) | **159th** | Evaluates 180 countries across legislative and security parameters |
| **NITI Aayog SDG India Index** | NITI Aayog | Uttarakhand & Kerala (Front Runners) | Composite score evaluates 16 SDGs across states/UTs |

### 3. Key Constitutional & Regulatory Statutory Appointments
- **16th Finance Commission**: Chaired by **Dr. Arvind Panagariya** (former Vice Chairman, NITI Aayog); recommendations cover the 5-year period 2026–2031 under Article 280.
- **Law Commission of India**: Chaired by Justice Ritu Raj Awasthi (retired Chief Justice of Karnataka High Court).`
        }
    ]
};

async function seed() {
    const chapterId = 2108; // Unit 1 of Course 259

    // Check if eNotes content already exists
    const existing = await prisma.chapter_contents.findFirst({
        where: {
            chapter_id: chapterId,
            type: 'enotes'
        }
    });

    if (existing) {
        console.log('Updating existing eNotes content for Chapter 2108 (ID:', existing.id, ')');
        await prisma.chapter_contents.update({
            where: { id: existing.id },
            data: {
                title: unit1ENotes.title,
                url: JSON.stringify(unit1ENotes),
                description: "Interactive digital study eNotes covering all 5 core syllabus headings with key takeaways, data tables, and fast revision summaries."
            }
        });
    } else {
        console.log('Inserting new eNotes content into Chapter 2108');
        const created = await prisma.chapter_contents.create({
            data: {
                chapter_id: chapterId,
                title: unit1ENotes.title,
                type: 'enotes',
                url: JSON.stringify(unit1ENotes),
                description: "Interactive digital study eNotes covering all 5 core syllabus headings with key takeaways, data tables, and fast revision summaries.",
                order: 1
            }
        });
        console.log('Created eNotes with ID:', created.id);
    }

    console.log('Successfully seeded Unit 1 eNotes for Course 259!');
    process.exit(0);
}

seed().catch(err => {
    console.error('Seed failed:', err);
    process.exit(1);
});
