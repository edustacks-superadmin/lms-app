const { saveUnitContent, prisma } = require('./save_unit_helper');

const comprehensiveUnit6 = {
    title: "Unit 6: Indian Economy and Planning — Comprehensive eNotes",
    subject: "APPSC General Studies & Mental Ability",
    version: "2026.2 (Comprehensive Edition)",
    headings: [
        {
            id: "u6-topic-1",
            heading: "1. Structure of Indian Economy & National Income Accounting (GDP, GVA, Sectors)",
            tag: "Macroeconomics • Core",
            readTime: "22 mins",
            keyTakeaways: [
                "National Income Concepts: GDP (Gross Domestic Product), GNP = GDP + NFIA, NNP at Factor Cost = National Income (NI).",
                "Real vs Nominal GDP: Real GDP is calculated at constant base year prices (Base Year: 2011-12) adjusting for inflation; Nominal GDP is at current market prices.",
                "Structural Shift: Agriculture contributes ~18% of GVA but employs ~45% of workforce (reflecting disguised unemployment); Services sector contributes ~54% of GVA.",
                "Gross Value Added (GVA): $\\text{GDP at Market Prices} = \\text{GVA at Basic Prices} + \\text{Product Taxes} - \\text{Product Subsidies}$.",
                "Economic Status: India is the 5th largest economy in the world by nominal GDP (~$3.75-4.0 Trillion) and 3rd largest in Purchasing Power Parity (PPP)."
            ],
            summary: "Comprehensive breakdown of national income aggregates, base year revisions, sectoral contributions, structural transformations, and economic growth metrics.",
            content: `## 1. Structure of the Indian Economy & National Income Aggregates

National income accounting measures the aggregate monetary value of all final goods and services produced within a country's economic territory over a financial year (April 1 to March 31).

### 1.1 Core National Income Aggregates & Mathematical Formulations
- **Gross Domestic Product (GDP)**: The total monetary value of all final goods and services produced within the domestic territory of a country during a year.
- **Gross National Product (GNP)**:
  $$\\text{GNP} = \\text{GDP} + \\text{NFIA (Net Factor Income from Abroad)}$$
- **Net Domestic Product (NDP)** and **Net National Product (NNP)**:
  $$\\text{NDP} = \\text{GDP} - \\text{Depreciation (Consumption of Fixed Capital)}$$
  $$\\text{NNP} = \\text{GNP} - \\text{Depreciation}$$
- **National Income (NI)**: Defined internationally and in India as **NNP at Factor Cost ($\ ext{NNP}_{\\text{FC}}$)**:
  $$\\text{NNP}_{\\text{FC}} = \\text{NNP}_{\\text{MP}} - \\text{Net Indirect Taxes (Indirect Taxes} - \\text{Subsidies)}$$
- **Real vs. Nominal GDP & GDP Deflator**:
  - **Nominal GDP**: Valued at current prevailing market prices (includes inflationary price increases).
  - **Real GDP**: Valued at constant **Base Year prices (2011-12)**, isolating genuine physical volume growth.
  - **GDP Deflator**: Measures overall price inflation across the entire economy:
    $$\\text{GDP Deflator} = \\left( \\frac{\\text{Nominal GDP}}{\\text{Real GDP}} \\right) \\times 100$$

### 1.2 Sectoral Composition and Structural Transformation
| Sector | Sub-Sectors & Activities | Share of Total GVA | Employment Share | Structural Characteristic |
|---|---|---|---|---|
| **Primary Sector** | Agriculture, Forestry, Fishing, Mining & Quarrying | $\\approx 18\\%$ | $\\approx 45\\%$ | Displays significant **Disguised Unemployment** (marginal productivity of labour near zero). |
| **Secondary Sector** | Manufacturing, Construction, Electricity, Gas & Water Supply | $\\approx 28\\%$ | $\\approx 25\\%$ | Target of Make in India and PLI schemes to absorb excess rural farm labour. |
| **Tertiary (Services) Sector** | Trade, Hotels, Transport, Financial Services, Real Estate, IT, Public Admin | $\\approx 54\\%$ | $\\approx 30\\%$ | Growth engine of Indian GDP; major driver of foreign exchange via software exports. |

### 1.3 Key Economic Trends & Indicators
- **Growth Milestone**: India has grown at an average annual rate of $6.5\\% - 7.5\\%$, remaining the fastest-growing major economy globally.
- **Per Capita Income**: Net National Income (NNI) per capita at current prices is approximately **₹1,85,000 - ₹2,00,000** per annum.
- **Gross Fixed Capital Formation (GFCF)**: An indicator of capital investment in plants, machinery, and roads; stands at $\\approx 30 - 32\\%$ of GDP.`
        },
        {
            id: "u6-topic-2",
            heading: "2. Economic Planning in India: Five-Year Plans to NITI Aayog & 1991 Reforms",
            tag: "Economic Planning • Core",
            readTime: "22 mins",
            keyTakeaways: [
                "Planning Commission: Set up March 15, 1950 by executive resolution under PM Jawaharlal Nehru; National Development Council (NDC) set up 1952.",
                "First Five-Year Plan (1951-56): Based on Harrod-Domar growth model; focused on agriculture, irrigation (Bhakra-Nangal, Damodar Valley, Hirakud dams).",
                "Second Five-Year Plan (1956-61): Nehru-Mahalanobis Strategy; rapid industrialisation with priority on heavy, capital goods industries (Rourkela, Bhilai, Durgapur steel plants).",
                "LPG Reforms 1991: Liberalisation, Privatisation, Globalisation triggered by Balance of Payments crisis (foreign reserves down to 2 weeks of imports); New Economic Policy announced by PM P.V. Narasimha Rao and Finance Minister Dr. Manmohan Singh.",
                "NITI Aayog (Jan 1, 2015): Replaced top-down Planning Commission with cooperative federalism think-tank; 3-tier action framework: 3-Year Action Agenda, 7-Year Strategy, 15-Year Vision Document."
            ],
            summary: "Comprehensive study of India's planning history, landmark five-year models, balance-of-payments crisis, 1991 structural reforms, and the operational architecture of NITI Aayog.",
            content: `## 2. Planning History, Economic Reforms & Institutional Reorientation

India transitioned from a state-directed socialist "mixed economy" into a market-friendly liberalized economy, evolving its central planning into strategic policy catalysis.

### 2.1 The Landmark Five-Year Plans of India
| Five-Year Plan | Period | Economic Model / Focus Area | Notable Achievements & Historic Events |
|---|---|---|---|
| **1st Plan** | 1951 - 1956 | **Harrod-Domar Model**; Agriculture & Irrigation | Target: $2.1\\%$, Achieved: **$3.6\\%$**; constructed Bhakra, Hirakud, DVC dams; established 5 IITs and UGC. |
| **2nd Plan** | 1956 - 1961 | **PC Mahalanobis Model**; Heavy Industry | Industrial Policy Resolution (IPR) 1956; established Bhilai (USSR), Rourkela (Germany), and Durgapur (UK) steel plants; Atomic Energy Commission. |
| **3rd Plan** | 1961 - 1966 | Gadgil Yojana; Self-reliance in Food & Industry | Severely crippled by **Sino-Indian War (1962)**, **Indo-Pak War (1965)**, and severe drought; Plan failed to meet targets. |
| **Plan Holidays** | 1966 - 1969 | Three Annual Plans | Launch of the **Green Revolution** (HYV Mexican wheat seeds pioneered by Dr. M.S. Swaminathan & Norman Borlaug). |
| **4th Plan** | 1969 - 1974 | Growth with Stability & Self-Reliance | **Nationalisation of 14 major commercial banks (July 19, 1969)**; Indo-Pak War & Liberation of Bangladesh (1971); Pokhran-I Nuclear Test (1974). |
| **5th Plan** | 1974 - 1979 | D.D. Dhar Model; *Garibi Hatao* (Poverty Alleviation) | 20-Point Programme; terminated prematurely by Janata Party govt in 1978, introducing **Rolling Plan** (1978-80). |
| **7th Plan** | 1985 - 1990 | Technology & Food-Work-Productivity | Achieved $6.01\\%$; introduction of computerisation; Jawahar Rozgar Yojana (JRY) launched. |
| **8th Plan** | 1992 - 1997 | **John W. Miller Model**; Post-LPG Restructuring | Target: $5.6\\%$, Achieved: **$6.68\\%$**; rapid growth post-economic liberalisation; India joined WTO (1995). |
| **12th Plan** | 2012 - 2017 | "Faster, Sustainable and More Inclusive Growth" | Target: $8.0\\%$; last official Five-Year Plan before dissolution of Planning Commission. |

### 2.2 The Historic 1991 LPG Economic Reforms
- **The Balance of Payments (BoP) Crisis**:
  - Foreign exchange reserves depleted to $\\approx \\$1.2\\text{ billion}$ (barely sufficient for 2 weeks of essential imports).
  - Double-digit inflation ($>13\\%$), fiscal deficit $>8\\%$, Gulf War oil price shock.
  - India pledged 67 tonnes of gold reserves with the Bank of England and Union Bank of Switzerland to obtain emergency IMF loans.
- **The New Economic Policy (July 1991)**:
  - Spearheaded by Prime Minister **P.V. Narasimha Rao** and Finance Minister **Dr. Manmohan Singh**.
  - **Liberalisation**: Abolition of industrial licensing (*License Raj*) for all except 6 strategic industries; MRTP Act de-fanged; automatic approval of Foreign Direct Investment (FDI) up to $51\\%$.
  - **Privatisation**: De-reservation of public sector monopolies (reduced from 17 to just 2: Atomic Energy and Railway Operations); phased disinvestment of PSU shares.
  - **Globalisation**: Rupee devalued by $\\approx 19\\%$ in two steps; transitioned to market-determined exchange rate (LERMS); peak customs tariffs slashed from over $300\\%$ to $50\\%$.

### 2.3 NITI Aayog: Structure and Strategic Mandate
- Established by Union Cabinet resolution on **January 1, 2015**, replacing the 65-year-old Planning Commission.
- **Core Pillars**:
  - Elimination of top-down financial fund allocation (transferred to the Ministry of Finance).
  - Promotes **Cooperative Federalism** through the Governing Council (all CMs as equal partners).
  - Acts as a state-of-the-art Think Tank fostering evidence-based policy formulation.
- **Key Composite Performance Indices**:
  - **SDG India Index**: Evaluates States/UTs on 16 Sustainable Development Goals.
  - **Export Preparedness Index (EPI)**: Evaluates coastal vs landlocked export competitiveness.
  - **State Energy and Climate Index (SECI)**.
  - **Aspirational Districts Programme (ADP)**: Real-time tracking of 112 most backward districts.`
        },
        {
            id: "u6-topic-3",
            heading: "3. Fiscal Policy, Taxation Framework & The Union Budget",
            tag: "Fiscal Policy & Taxes • High-Yield",
            readTime: "22 mins",
            keyTakeaways: [
                "Budget Constitutional Framework: Article 112 refers to the Union Budget as the 'Annual Financial Statement'; Article 202 for States.",
                "Fiscal Deficit: $\\text{Fiscal Deficit} = \\text{Total Expenditure} - (\\text{Revenue Receipts} + \\text{Non-debt Capital Receipts})$; financed by public borrowing.",
                "FRBM Act, 2003: Fiscal Responsibility and Budget Management Act; targets fiscal deficit of 3% of GDP; N.K. Singh Committee recommended debt-to-GDP ratio of 60% (40% Centre, 20% States).",
                "Goods and Services Tax (GST): 101st Constitutional Amendment Act 2016; unified destination-based consumption tax; GST Council established under Article 279A chaired by Union Finance Minister.",
                "16th Finance Commission: Constituted under Article 280 headed by Dr. Arvind Panagariya; recommendations will cover the 5-year period 2026-2031."
            ],
            summary: "Comprehensive analysis of fiscal deficits, FRBM statutory rules, tax structure (Direct Taxes vs GST), and the constitutional role of the Finance Commission.",
            content: `## 3. Fiscal Policy, Taxation & Constitutional Budgetary Architecture

Fiscal policy represents the government's strategic use of taxation, public expenditure, and borrowing to achieve economic stabilization, capital creation, and equitable redistribution.

### 3.1 Constitutional Budgetary Architecture (Article 112)
Under **Article 112**, the President causes to be laid before both Houses of Parliament an **"Annual Financial Statement"** showing estimated receipts and expenditure for the financial year.
- **Consolidated Fund of India (Article 266(1))**: All revenues, loans raised, and loan repayments flow into this fund; no money can be withdrawn without parliamentary appropriation (**Appropriation Act under Article 114**).
- **Public Account of India (Article 266(2))**: Covers provident funds, small savings, judicial deposits; executive operated.
- **Contingency Fund of India (Article 267)**: An imprest of **₹30,000 Crore** held at the disposal of the President for unforeseen emergencies, recouped by subsequent parliamentary sanction.

### 3.2 Types of Budgetary Deficits & Calculations
| Deficit Concept | Mathematical Formula | Economic Interpretation |
|---|---|---|
| **Revenue Deficit (RD)** | $\\text{Revenue Expenditure} - \\text{Revenue Receipts}$ | Indicates that the government is borrowing simply to fund day-to-day administrative consumption rather than creating capital assets. |
| **Effective Revenue Deficit (ERD)** | $\\text{Revenue Deficit} - \\text{Grants for Creation of Capital Assets}$ | Excludes capital-creating grants given to States (e.g., under PMGSY). |
| **Fiscal Deficit (FD)** | $\\text{Total Expenditure} - (\\text{Revenue Receipts} + \\text{Non-debt Capital Receipts})$ | The total borrowing requirement of the government from all domestic and external sources. |
| **Primary Deficit (PD)** | $\\text{Fiscal Deficit} - \\text{Interest Payments}$ | Reflects the current year's fiscal stance, isolating the burden of past accumulated debts. |

### 3.3 The Goods and Services Tax (GST) Architecture
- **Constitutional Basis**: Enacted via the **101st Constitutional Amendment Act, 2016**; took effect on **July 1, 2017** (*One Nation, One Tax, One Market*).
- **Type**: Destination-based, comprehensive multi-stage consumption tax with complete input tax credit (ITC).
- **Structure**:
  - **CGST** (Central GST) and **SGST** (State GST) levied concurrently on intra-state supply of goods/services.
  - **IGST** (Integrated GST) levied on inter-state supplies and imports, apportioned between Centre and consuming State.
- **The GST Council (Article 279A)**:
  - Federal apex body chaired by the **Union Finance Minister**.
  - Members: Union Minister of State for Finance and Finance Ministers of all States and UTs.
  - **Voting Weightage**: Central Government has **$1/3\\text{rd}$** of total votes cast; all State Governments combined have **$2/3\\text{rds}$**. Decisions require a **$75\\%\\text{ super-majority}$**.
- **Excluded Items**: Crude petroleum, high-speed diesel, petrol (motor spirit), natural gas, aviation turbine fuel (ATF), and alcohol for human consumption (remains under State excise).

### 3.4 Finance Commission of India (Article 280)
- **15th Finance Commission**: Chaired by **N.K. Singh** (period 2021-2026).
  - Retained vertical tax devolution to States at **$41\\%$** (adjusted by $1\\%$ from 14th FC's $42\\%$ due to J&K reorganization).
  - Horizontal devolution criteria: Income Distance ($45\\%$), Population (2011 Census - $15\\%$), Area ($15\\%$), Forest & Ecology ($10\\%$), Demographic Performance ($12.5\\%$), Tax Effort ($2.5\\%$).
- **16th Finance Commission**: Constituted in December 2023 under the chairmanship of **Dr. Arvind Panagariya** (former Vice-Chairman of NITI Aayog); recommendations will govern the period **2026 to 2031**.`
        },
        {
            id: "u6-topic-4",
            heading: "4. Monetary Policy, Banking Structure & Financial Sector Reforms",
            tag: "Banking & Monetary Policy • Core",
            readTime: "22 mins",
            keyTakeaways: [
                "Reserve Bank of India (RBI): Established April 1, 1935 under RBI Act 1934; nationalised Jan 1, 1949; Sir Osborne Smith was 1st Governor, C.D. Deshmukh was 1st Indian Governor.",
                "Monetary Policy Framework Agreement (2016): Flexible Inflation Targeting (FIT); targets Headline Consumer Price Index (CPI) inflation at 4% with a tolerance band of +/- 2% (2% to 6%).",
                "Monetary Policy Committee (MPC): 6 members (3 RBI including Governor with casting vote, 3 appointed by Central Government); meets at least 4 times a year.",
                "Policy Instruments: Repo Rate (rate at which RBI lends short-term to banks against collateral), Reverse Repo / SDF (Standing Deposit Facility - uncollateralised absorption), CRR, SLR.",
                "Banking Reforms: Insolvency and Bankruptcy Code (IBC) 2016; National Asset Reconstruction Company Limited (NARCL - Bad Bank); Prompt Corrective Action (PCA) framework."
            ],
            summary: "Comprehensive guide to central banking, monetary policy tools, liquidity transmission, non-performing asset resolution, and banking reforms in India.",
            content: `## 4. Monetary Policy, Banking Architecture & Financial Stability

The Reserve Bank of India acts as the apex monetary authority, banker to the government, custodian of foreign exchange reserves, and regulator of the commercial banking system.

### 4.1 The Monetary Policy Committee (MPC) & Flexible Inflation Targeting
- **Statutory Foundation**: Section 45ZB of the Reserve Bank of India Act, 1934 (amended in 2016).
- **Inflation Target**: Mandated to maintain Consumer Price Index (CPI) headline inflation at **$4\\% \\pm 2\\%$** (tolerable range of $2\\%$ to $6\\%$). Failure occurs if inflation exceeds $6\\%$ or falls below $2\\%$ for three consecutive quarters.
- **Composition (6 Members)**:
  1. Governor of the RBI — Chairperson, *ex officio*.
  2. Deputy Governor of the RBI in charge of Monetary Policy — Member, *ex officio*.
  3. One officer of the RBI nominated by the Central Board — Member, *ex officio*.
  4. Three external experts appointed by the Central Government for a 4-year term (non-reeligible).
  - Each member has one vote; the Governor exercises a **casting vote** in case of a tie.

### 4.2 Quantitative & Qualitative Monetary Policy Instruments
| Policy Instrument | Mechanism & Regulatory Definition | Impact of Rate Hike on Economy |
|---|---|---|
| **Repo Rate** | Interest rate at which RBI lends short-term funds to commercial banks against eligible government securities. | Banks raise lending rates; credit slows; consumption cools; **curbs inflation**. |
| **Standing Deposit Facility (SDF)** | Introduced in 2022; tool to absorb liquidity without requiring collateral from RBI. Floor of LAF corridor ($25\\text{ bps}$ below repo). | Absorbs excess bank liquidity safely. |
| **Marginal Standing Facility (MSF)** | Penal rate at which banks borrow overnight emergency funds from RBI dipping into their SLR quota ($25\\text{ bps}$ above repo). | Ceiling of the Policy Corridor. |
| **Cash Reserve Ratio (CRR)** | Specified percentage of Net Demand and Time Liabilities (NDTL) that banks must deposit with RBI as cash (currently $\\approx 4.5\\%$). No interest paid by RBI. | Sucks liquidity directly out of the banking system. |
| **Statutory Liquidity Ratio (SLR)** | Specified percentage of NDTL that commercial banks must maintain in liquid assets (cash, gold, approved G-Secs - currently $18\\%$). | Ensures bank solvency and channels funds into government debt. |

### 4.3 Non-Performing Assets (NPAs) & Resolution Architecture
- **Classification of Loans**:
  - **Standard Asset**: Regular servicing without default.
  - **Special Mention Accounts (SMA)**: SMA-0 ($1 - 30\\text{ days}$ overdue), SMA-1 ($31 - 60\\text{ days}$ overdue), SMA-2 ($61 - 90\\text{ days}$ overdue).
  - **NPA**: Principal or interest overdue for **more than 90 days**. Sub-classified into Sub-standard ($<12\\text{ months}$ as NPA), Doubtful ($>12\\text{ months}$), and Loss Assets.
- **Resolution Mechanisms**:
  - **Insolvency and Bankruptcy Code (IBC), 2016**:
    - Shifted balance of power from *Debtor-in-Possession* to *Creditor-in-Control*.
    - Corporate Insolvency Resolution Process (CIRP) must be concluded within **$180\\text{ days}$** (extendable to $330\\text{ days}$).
    - Adjudicating Authorities: **NCLT** (National Company Law Tribunal) for companies and LLPs; **DRT** (Debt Recovery Tribunal) for individuals.
  - **NARCL (Bad Bank)**: Asset Reconstruction Company established to acquire stressed loans ($>\\text{₹500 Crore}$) from banks, backed by government guarantees.`
        },
        {
            id: "u6-topic-5",
            heading: "5. Andhra Pradesh State Economy (GSDP, Agriculture, Ports & Socio-Economic Survey)",
            tag: "AP Economy • High-Yield",
            readTime: "22 mins",
            keyTakeaways: [
                "GSDP Growth: Andhra Pradesh consistently registers higher GSDP growth rates than the all-India GDP average; GSDP size ~₹14-15 Lakh Crore at current prices.",
                "Sectoral Contribution to AP GSDP: Agriculture & Allied contributes ~36% (significantly higher than national 18%), Industry ~23%, Services ~41%.",
                "Aqua Capital of India: AP contributes over 70% of India's cultured shrimp production and 35% of total marine exports (MPEDA).",
                "Horticulture Leadership: AP ranks 1st nationally in productivity of Oil Palm, Papaya, Lime, Cocoa, Tomato, and Chillies; ranks 2nd in total Silk production.",
                "Maritime Hub & Export Status: AP handles ~15% of national cargo traffic via Visakhapatnam Port (Major Port) and non-major ports (Gangavaram, Krishnapatnam, Kakinada)."
            ],
            summary: "Comprehensive socio-economic analysis of Andhra Pradesh covering GSDP growth rates, sectoral composition, aquaculture exports, industrial policies, and fiscal health.",
            content: `## 5. The Economy of Andhra Pradesh: Structural Realities & Growth Drivers

The economy of Andhra Pradesh is distinguished by a robust agricultural and aquaculture export base, expanding port infrastructure, and strong service-sector integration.

### 5.1 GSDP Growth Trends and Sectoral Trajectory
- **Gross State Domestic Product (GSDP)**:
  - At current prices, AP's GSDP has surpassed **₹14.5 Lakh Crore**.
  - Real GSDP growth rate has averaged between **$7.0\\%\\text{ and } 8.5\\%$**, consistently outpacing the national economic growth rate.
- **Unique Sectoral Structure of AP Economy**:
  Unlike the national economy where agriculture contributes only $18\\%$ of GVA, in Andhra Pradesh:
  1. **Agriculture and Allied Sectors**: Contributes approximately **$36\\%$** of the Gross State Value Added (GSVA).
  2. **Industries Sector**: Contributes approximately **$23\\%$** of GSVA.
  3. **Services Sector**: Contributes approximately **$41\\%$** of GSVA.

### 5.2 Agriculture, Horticulture & The "Aqua Capital of India"
| Economic Sector | State Standing & Production Highlights | National & Global Export Role |
|---|---|---|
| **Aquaculture / Fisheries** | Contributes nearly **$9\\%$** of the entire state GSVA; major hubs in Krishna, West Godavari, Bapatla, Nellore. | AP produces over **$70\\%$** of India's farmed shrimp (*Litopenaeus vannamei*); accounts for $\\approx 35 - 40\\%$ of India's marine export earnings. |
| **Horticulture** | Area under horticulture: $>18\\text{ lakh hectares}$; leading producer of Mango (Banganapalle GI tag), Banana, Papaya, Sweet Orange (Batavian), and Chillies (Guntur Mirchi). | Known as the "Fruit Bowl of South India"; ranks 1st nationally in Oil Palm, Papaya, and Lime production. |
| **Commercial Crops** | Heavy production of Tobacco (CTRI in Rajahmundry handles FCV tobacco), Cotton (Guntur, Kurnool), and Sugarcane. | Major supplier of raw cotton and tobacco to international auction platforms. |
| **Sericulture** | 2nd largest producer of Raw Silk in India after Karnataka (concentrated in Anantapur and Chittoor). | Major production center of Bivoltine Mulberry silk. |

### 5.3 Port-Led Development & Industrial Corridors
- **Major and Non-Major Ports**:
  - **Visakhapatnam Port Authority (Major Port)**: Consistently ranked among the top 3 ports in India by cargo volume; handles iron ore, petroleum, fertilizers, and containerized goods.
  - **Non-Major (State/Private) Ports**: **Krishnapatnam Port** (deep-water all-weather port in Nellore), **Gangavaram Port** (deepest draft in India - $21\\text{ m}$), and **Kakinada Deep Water Port**.
  - **Greenfield Ports under development**: **Ramayapatnam** (Prakasam/Nellore), **Mulapeta / Bhavanapadu** (Srikakulam), and **Machilipatnam Port** (Krishna).
- **Mega Industrial Corridors**:
  - **Visakhapatnam-Chennai Industrial Corridor (VCIC)**: India's first coastal industrial corridor, funded by the Asian Development Bank (ADB); primary nodes: Visakhapatnam and Srikalahasti-Yerpedu.
  - **Chennai-Bengaluru Industrial Corridor (CBIC)**: Major node at **Krishnapatnam**.`
        }
    ]
};

async function run() {
    await saveUnitContent(2113, comprehensiveUnit6, "Comprehensive textbook-quality study eNotes covering National Income, GDP/GVA, Planning Commission, 1991 LPG Reforms, NITI Aayog, Budget, GST, Fiscal Policy, Monetary Policy, and AP State Economy.");
}

run()
    .then(() => {
        console.log("Unit 6 expansion complete!");
        process.exit(0);
    })
    .catch(err => {
        console.error("Error expanding Unit 6:", err);
        process.exit(1);
    });
