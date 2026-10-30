const { saveUnitContent, prisma } = require('./save_unit_helper');

const comprehensiveUnit2 = {
    title: "Unit 2: General Science, S&T and IT Applications — Comprehensive eNotes",
    subject: "APPSC General Studies & Mental Ability",
    version: "2026.2 (Comprehensive Edition)",
    headings: [
        {
            id: "u2-topic-1",
            heading: "1. Space Technology & ISRO Missions (Chandrayaan, Aditya-L1, Gaganyaan, SSLV)",
            tag: "Space S&T • High-Yield",
            readTime: "20 mins",
            keyTakeaways: [
                "Chandrayaan-3: Soft-landing on Lunar South Pole on August 23, 2023 (National Space Day). Landing site named 'Shiv Shakti Point'; Chandrayaan-2 crash site named 'Tiranga Point'.",
                "Aditya-L1: India's first solar observatory placed in a halo orbit around Sun-Earth Lagrange Point 1 (L1), ~1.5 million km from Earth.",
                "Gaganyaan: India's human spaceflight mission aiming to send 3 crew members to 400 km Low Earth Orbit (LEO) for a 3-day mission using human-rated LVM3 (HLVM3).",
                "SSLV (Small Satellite Launch Vehicle): 3-stage all-solid vehicle designed for quick turnaround (<72 hours) and payloads up to 500 kg to 500 km planar orbit.",
                "NISAR (NASA-ISRO SAR): Dual-frequency L-band and S-band radar satellite for high-resolution planetary and climate surface deformation mapping."
            ],
            summary: "Comprehensive breakdown of ISRO launch vehicles, deep-space exploration missions, solar physics observatories, human spaceflight architecture, and international space collaborations.",
            content: `## 1. Space Science & India's Space Odyssey

The **Indian Space Research Organisation (ISRO)**, established on August 15, 1969 under the Department of Space (DoS), has transformed India into a global tier-one spacefaring nation.

### 1.1 ISRO Launch Vehicle Fleet: Comparative Technical Analysis
| Launch Vehicle | Stages & Propulsion | Payload Capacity (LEO / GTO) | Operational Role & Historic Milestones |
|---|---|---|---|
| **PSLV** (Polar Satellite Launch Vehicle) | 4 Stages: Solid (S) - Liquid (L) - Solid (S) - Liquid (L) | $1,750\\text{ kg}$ to SSO ($600\\text{ km}$); $1,425\\text{ kg}$ to Sub-GTO | Known as ISRO's "Workhorse"; launched Chandrayaan-1 (2008), Mars Orbiter Mission (2013), and Aditya-L1 (2023). |
| **GSLV Mk II** | 3 Stages: Solid (S139) - Liquid (Vikas) - Cryogenic Upper Stage (CUS - CE-7.5) | $5,000\\text{ kg}$ to LEO; $2,500\\text{ kg}$ to GTO | Utilises indigenous Cryogenic Upper Stage burning liquid hydrogen ($-253^\\circ\\text{C}$) and liquid oxygen ($-183^\\circ\\text{C}$). |
| **LVM3 (GSLV Mk III)** | 3 Stages: 2x Solid Strapons (S200) - Liquid Core (L110 Vikas) - Cryogenic (C25 / CE-20) | $8,000\\text{ kg}$ to LEO; $4,000\\text{ kg}$ to GTO | India's heaviest rocket; launched Chandrayaan-2, Chandrayaan-3, OneWeb constellation; human-rated for Gaganyaan. |
| **SSLV** (Small Satellite Launch Vehicle) | 3 Solid Stages + Velocity Trimming Module (VTM - liquid) | $500\\text{ kg}$ to $500\\text{ km}$ Planar Orbit; $300\\text{ kg}$ to SSO | Rapid launch cycle; integration time of just 72 hours; dedicated to commercial small/cube-sat constellations. |

### 1.2 Chandrayaan-3: Historic South Polar Soft-Landing
- **Launch Date & Vehicle**: July 14, 2023 aboard **LVM3-M4** from SDSC SHAR, Sriharikota, AP.
- **Landing Date**: **August 23, 2023** at 18:04 IST. India became:
  - The **1st country** to soft-land near the Lunar South Pole (~$69.37^\\circ\\text{S}, 32.35^\\circ\\text{E}$).
  - The **4th country** in the world to achieve a soft-landing on the Moon (after USSR, USA, China).
- **Designation of Sites**:
  - Landing site: **Shiv Shakti Point**.
  - Chandrayaan-2 impact spot: **Tiranga Point**.
  - August 23 proclaimed as **National Space Day**.
- **Module Architecture**:
  - **Propulsion Module (PM)**: Carried lander from injection orbit to $100\\text{ km}$ lunar orbit; carried **SHAPE** (Spectro-polarimetry of Habitable Planet Earth) payload.
  - **Vikram Lander**: Four throttleable liquid engines (800 N each); carried **ChaSTE** (surface thermal probe showing steep temperature gradients from $+50^\\circ\\text{C}$ to $-10^\\circ\\text{C}$), **RAMBHA-LP** (langmuir plasma probe), and **ILSA** (seismometer measuring moonquakes).
  - **Pragyan Rover**: 6-wheeled robotic rover ($26\\text{ kg}$); payloads **APXS** and **LIBS** unambiguously confirmed the presence of **Sulphur (S)** in the lunar south polar regolith alongside Al, Ca, Fe, Ti, Cr, and O.

### 1.3 Aditya-L1: India's Pioneer Solar Observatory
- **Launch**: September 2, 2023 on PSLV-C57.
- **Orbit Destination**: Halo orbit around **Lagrangian Point 1 (L1)** of the Sun-Earth system, situated approximately **1.5 million km** from Earth.
- **Scientific Significance of L1**: Provides an uninterrupted, 24x7 view of the Sun without eclipses or occultation, minimizing orbital fuel consumption.
- **Key Payloads & Functions**:
  1. **VELC** (Visible Emission Line Coronagraph): Solar corona dynamics and Coronal Mass Ejections (CMEs).
  2. **SUIT** (Solar Ultraviolet Imaging Telescope): Full-disk UV imaging of the photosphere and chromosphere.
  3. **ASPEX & PAPA**: Solar wind and energetic particle analyzers.
  4. **SoLEXS & HEL1OS**: Solar X-ray spectrometers studying solar flares.
  5. **MAG**: Digital magnetometer measuring interplanetary magnetic fields.

### 1.4 Gaganyaan: Human Spaceflight Architecture
- **Objective**: Demonstrate human spaceflight capability to Low Earth Orbit ($400\\text{ km}$) for 3 days and return safely to Indian waters.
- **Human-Rated LVM3 (HLVM3)**: Equipped with Crew Escape System (CES), Low Impact Docking System, and High Safety Margins.
- **Key Subsystems**:
  - **Crew Module (CM)**: Double-walled pressurized habitat for 3 vyomanauts with Environmental Control & Life Support System (ECLSS).
  - **Service Module (SM)**: Unpressurized module with propulsion, power, and thermal management.
  - **Vyommitra**: Female-looking humanoid robot developed for uncrewed test missions (G1, G2).
- **Astronaut Designates**: Group Captains Prasanth Balakrishnan Nair, Ajit Krishnan, Angad Prathap, and Wing Commander Shubhanshu Shukla.`
        },
        {
            id: "u2-topic-2",
            heading: "2. Nuclear Energy & Defence Technologies (3-Stage Programme, Missiles, Submarines)",
            tag: "Defence & Nuclear • Core",
            readTime: "18 mins",
            keyTakeaways: [
                "Dr. Homi Bhabha's 3-Stage Nuclear Programme: Stage 1 (PHWR with natural Uranium) → Stage 2 (Fast Breeder Reactor with Plutonium) → Stage 3 (Advanced Heavy Water Reactor using Thorium-232).",
                "PFBR (Prototype Fast Breeder Reactor): 500 MWe reactor at Kalpakkam using MOX (Mixed Oxide) fuel, breeding more fissile fuel than it consumes.",
                "Integrated Guided Missile Development Programme (IGMDP - 1983): PATNA — Prithvi (Surface-to-Surface), Agni (Ballistic), Trishul (Short-range SAM), Nag (Anti-tank), Akash (Medium SAM).",
                "Agni-V: Intercontinental Ballistic Missile (ICBM) with 5,000+ km range, equipped with MIRV (Multiple Independently Targetable Re-entry Vehicles) tested under Mission Divyastra (2024).",
                "Nuclear Triad: Successfully completed with INS Arihant and INS Arighat (SSBNs - Nuclear-powered ballistic missile submarines)."
            ],
            summary: "Comprehensive guide to India's nuclear doctrine, 3-stage thorium-based nuclear programme, strategic missile developments, air defence shields, and naval submarine platforms.",
            content: `## 2. Nuclear Science & Strategic Defence Systems

India's strategic capabilities are anchored in self-reliant scientific innovation spearheaded by the **Department of Atomic Energy (DAE)** and the **Defence Research and Development Organisation (DRDO)**.

### 2.1 India's Three-Stage Nuclear Power Programme
Formulated by **Dr. Homi J. Bhabha** to capitalize on India's vast **Thorium reserves** (monazite sands of Kerala and Andhra Pradesh coasts) despite limited indigenous Uranium:

| Stage | Reactor Type | Primary Fuel | Moderator & Coolant | By-Product / Next Stage Link |
|---|---|---|---|---|
| **Stage 1** | Pressurised Heavy Water Reactor (PHWR) | Natural Uranium ($0.7\\%\\text{ U-235} + 99.3\\%\\text{ U-238}$) | Heavy Water ($D_2O$) | Produces **Plutonium-239** ($^{239}\\text{Pu}$) via neutron capture by U-238. |
| **Stage 2** | Fast Breeder Reactor (FBR) | Plutonium-239 + Uranium-238 (MOX Fuel) | No moderator; Liquid Sodium coolant | "Breeds" more fissile material; Thorium-232 blanket converts into **Uranium-233**. |
| **Stage 3** | Advanced Heavy Water Reactor (AHWR) | Thorium-232 + Uranium-233 | Heavy water / Light water | Sustained, limitless energy utilising India's vast **Thorium** reserves. |

### 2.2 Prototype Fast Breeder Reactor (PFBR - Kalpakkam)
- **Capacity**: $500\\text{ MWe}$ located at Kalpakkam, Tamil Nadu, operated by **BHAVINI** (Bharatiya Nabhikiya Vidyut Nigam Limited).
- **Core Loading (2024)**: Marks entry into the vital **Second Stage** of the nuclear power programme.
- **Significance**: Fast neutrons breed fissile Plutonium and Uranium-233, ensuring long-term national energy security without external fuel dependence.

### 2.3 DRDO Missile Arsenal: The IGMDP Legacy & Beyond
Initiated in 1983 under the leadership of **Dr. A.P.J. Abdul Kalam**, the **IGMDP** produced the historic **PATNA** family:

| Missile System | Type & Platform | Effective Range | Key Characteristics & Propulsion |
|---|---|---|---|
| **Prithvi-II** | Surface-to-Surface Short Range Ballistic (SRBM) | $350\\text{ km}$ | Liquid propulsion; high-accuracy terminal guidance; tactical nuclear capable. |
| **Agni-I to Agni-IV** | Medium & Intermediate Range Ballistic (MRBM/IRBM) | $700\\text{ km}$ to $4,000\\text{ km}$ | Solid propellant, road-mobile canister launch capability. |
| **Agni-V** | Intercontinental Ballistic Missile (ICBM) | $5,000 - 5,500\\text{ km}+$ | 3-stage solid rocket; canisterised; equipped with **MIRV** (Mission Divyastra). |
| **Agni-Prime (Agni-P)** | New-generation Canisterised Ballistic Missile | $1,000 - 2,000\\text{ km}$ | Composite rocket motor, dual redundant navigation, high mobility. |
| **BrahMos** | Supersonic Cruise Missile (Indo-Russian JV) | Extended $450 - 500\\text{ km}$ | Speed: Mach 2.8 - 3.0; "Fire and Forget"; Land, Sea, Sub-sea, Air (Su-30MKI). |
| **Akash-Prime / Akash-NG** | Medium-Range Surface-to-Air Missile (SAM) | $25 - 30\\text{ km}$ (Akash); $70\\text{ km}$ (NG) | Multi-target engagement with Rajendra radar / Active RF seeker. |
| **Nag & Helina (Dhruvastra)** | 3rd Gen Anti-Tank Guided Missile (ATGM) | $4\\text{ km}$ (Ground); $7\\text{ km}$ (Helicopter) | Infrared Imaging seeker (IIR); top-attack capability destroys advanced armor. |

### 2.4 India's Nuclear Triad & Submarine Fleet
The nuclear triad allows retaliation against first-strike aggression from land, air, and sea:
1. **Air Vector**: Rafale, Mirage-2000, and Su-30MKI aircraft equipped with nuclear gravity bombs and stand-off missiles.
2. **Land Vector**: Agni ballistic missiles operated by the Strategic Forces Command (SFC).
3. **Sea Vector (SSBNs)**:
   - **INS Arihant**: Commissioned 2016 ($6,000\\text{ tonnes}$); armed with K-15 Sagarika ($750\\text{ km}$) and K-4 ($3,500\\text{ km}$) SLBMs.
   - **INS Arighat**: Commissioned August 2024, expanding continuous at-sea deterrence.`
        },
        {
            id: "u2-topic-3",
            heading: "3. Information Technology, AI, Cybersecurity & Semiconductor Mission",
            tag: "IT & Emerging Tech • High-Yield",
            readTime: "18 mins",
            keyTakeaways: [
                "IndiaAI Mission: Approved with ₹10,372 Crore outlay to create 10,000+ GPU computing capacity, IndiaAI Datasets Platform, and AI Innovation Centers.",
                "Digital Personal Data Protection (DPDP) Act, 2023: Establishes Data Protection Board of India; mandates explicit consent; penalises breaches up to ₹250 Crore per incident.",
                "Semicon India Programme: ₹76,000 Crore incentive scheme; Micron ATMP plant in Sanand, Tata Electronics mega semiconductor fab in Dholera.",
                "National Quantum Mission (NQM): ₹6,003 Crore mission (2023-2031) targeting 50-1000 qubit quantum computers and quantum-secure communications.",
                "Cybersecurity Framework: CERT-In (Computer Emergency Response Team - Section 70B of IT Act 2000), National Critical Information Infrastructure Protection Centre (NCIIPC)."
            ],
            summary: "Comprehensive coverage of generative AI policies, national semiconductor fabrication initiatives, cybersecurity legislation, and quantum computing infrastructure.",
            content: `## 3. Information Technology, Artificial Intelligence & Cybersecurity

The digital revolution in India has evolved from IT services into cutting-edge frontier technologies including Sovereign AI, domestic semiconductor fabrication, and cryptographic security.

### 3.1 National Initiatives in Artificial Intelligence
- **IndiaAI Mission (2024)**:
  - Total Financial Outlay: **₹10,372 Crore** over 5 years.
  - **Compute Capacity**: Public-private partnership to build **10,000+ GPUs** accessible to startups, researchers, and academia.
  - **Key Pillars**: IndiaAI Compute Capacity, IndiaAI Innovation Centre, IndiaAI Datasets Platform, IndiaAI Application Development Initiative, and FutureSkills.
- **National Strategy for Artificial Intelligence (#AIforAll)**: Formulated by NITI Aayog focusing on Healthcare, Agriculture, Education, Smart Cities, and Smart Mobility.
- **Bhashini (National Language Translation Mission)**: AI-driven multilingual translation platform enabling seamless digital delivery across all 22 Eighth Schedule Indian languages.

### 3.2 Digital Personal Data Protection (DPDP) Act, 2023
- **Legislative Milestones**: Arising from the landmark *Justice K.S. Puttaswamy v. Union of India (2017)* Supreme Court verdict affirming Privacy as a Fundamental Right under **Article 21**.
- **Core Provisions**:
  - **Data Principal**: The individual to whom the personal data relates.
  - **Data Fiduciary**: Entity determining the purpose and means of data processing.
  - **Significant Data Fiduciaries (SDF)**: Designated based on volume and sensitivity; must appoint a resident Data Protection Officer (DPO) and conduct Data Protection Impact Assessments (DPIA).
  - **Data Protection Board of India**: Adjudicatory body empowered to investigate breaches and impose statutory penalties up to **₹250 Crore** for major non-compliance.
  - **Cross-Border Transfers**: Permitted to countries unless specifically blacklisted by the Central Government ("negative list" approach).

### 3.3 India Semiconductor Mission (ISM) & Fab Ecosystem
- **Programme Outlay**: **₹76,000 Crore** ($10\\text{ billion}$) production-linked incentives offering $50\\%$ fiscal support across project costs.
- **Major Approved Semiconductor Projects**:
  1. **Tata Electronics Commercial Fab**: Joint venture with Powerchip Semiconductor Manufacturing Corp (PSMC - Taiwan) in **Dholera, Gujarat** (Capacity: 50,000 wafer starts/month).
  2. **Micron Technology ATMP**: Assembly, Testing, Marking, and Packaging facility in **Sanand, Gujarat**.
  3. **Tata Semiconductor Assembly and Test (TSAT)**: OSAT facility in **Morigaon, Assam**.
  4. **CG Semi & Renesas Facility**: OSAT unit in Sanand.

### 3.4 National Quantum Mission (NQM)
- **Approved Budget**: **₹6,003 Crore** for the period 2023-2031 under the Department of Science and Technology (DST).
- **Milestone Goals**:
  - Developing intermediate-scale quantum computers with **50 to 1,000 physical qubits** in 8 years.
  - Ground-to-satellite secure quantum communication over a distance of $2,000\\text{ km}$.
  - Inter-city quantum key distribution (QKD) over $2,000\\text{ km}$.
  - Quantum memory devices and high-sensitivity quantum magnetometers.

### 3.5 National Cybersecurity Architecture
- **CERT-In (Indian Computer Emergency Response Team)**: Operationalised under **Section 70B** of the Information Technology Act, 2000 as the national agency for cyber incident response.
- **NCIIPC**: Mandated under **Section 70A** of the IT Act for protecting Critical Information Infrastructure (Power, Telecom, Defence, BFSI, Transportation).
- **Cyber Swachhta Kendra**: Botnet Cleaning and Malware Analysis Centre operated by CERT-In.`
        },
        {
            id: "u2-topic-4",
            heading: "4. Biotechnology, Health, Vaccines & Emerging Diseases",
            tag: "Biotech & Healthcare • Core",
            readTime: "18 mins",
            keyTakeaways: [
                "CRISPR-Cas9 Gene Editing: Molecular scissors utilising guide RNA (gRNA) to make precise double-strand DNA cuts; Sickle Cell gene therapy (Casgevy) approved globally.",
                "National Sickle Cell Anaemia Elimination Mission: Aims to eliminate sickle cell disease by 2047, targeting universal screening of 7 crore tribal individuals aged 0-40.",
                "Vaccine Platforms: Inactivated virus (Covaxin), Viral vector (Covishield/AstraZeneca), mRNA (Gemcovac-19, Comirnaty), and DNA plasmid (ZyCoV-D).",
                "Neglected Tropical Diseases (NTDs): India certified Guinea worm and Yaws free; targeting elimination of Lymphatic Filariasis (Elephantiasis) and Visceral Leishmaniasis (Kala-Azar).",
                "Antimicrobial Resistance (AMR): National Action Plan on AMR (NAP-AMR); Red Line Campaign to curb over-the-counter antibiotic abuse."
            ],
            summary: "Exhaustive coverage of gene-editing technologies, recombinant DNA applications, vaccine platforms, public health elimination missions, and antimicrobial resistance.",
            content: `## 4. Biotechnology & Public Health Innovations

Biotechnology is a key engine of the bio-economy, with India targeting a **$300 billion** bio-economy by 2030 through the Department of Biotechnology (DBT) and BIRAC.

### 4.1 Gene Editing & Recombinant DNA Technology
- **CRISPR-Cas9 Mechanism**:
  - Discovered by **Emmanuelle Charpentier** and **Jennifer Doudna** (Nobel Prize in Chemistry 2020).
  - Uses a synthetic **single guide RNA (sgRNA)** matched to a target DNA sequence.
  - The **Cas9 endonuclease** protein cuts both strands of DNA at the exact targeted locus, enabling targeted gene knocking-out, replacement, or insertion.
- **Therapeutic Applications**:
  - **Casgevy** (Exagamglogene autotemcel): First CRISPR-based therapy approved for **Sickle Cell Disease** and **Transfusion-Dependent Beta-Thalassemia**.
  - **Genome Edited Crops Guidelines (India)**: SDN-1 and SDN-2 categories exempted from biosafety regulations applicable to transgenic Genetically Modified (GM) crops (SDN-3) under the Environment Protection Act, 1986.

### 4.2 Vaccine Platforms & Technologies
| Vaccine Technology | Platform Mechanism | Prominent Examples | Key Manufacturing / Storage Features |
|---|---|---|---|
| **Inactivated / Killed** | Whole pathogen killed with chemicals/heat | **Covaxin** (Bharat Biotech), Polio IPV | High safety; triggers humoral immunity; standard cold chain ($2 - 8^\\circ\\text{C}$). |
| **Viral Vector** | Harmless adenovirus delivers antigen gene | **Covishield** (Serum Institute / Oxford-AstraZeneca) | ChAdOx1 chimpanzee adenovirus vector; robust T-cell and B-cell response. |
| **mRNA Vaccine** | Synthetic lipid-nanoparticle-encapsulated mRNA | **GEMCOVAC-19** (Gennova), Pfizer-BioNTech | GEMCOVAC-19 is lyophilized (freeze-dried), stable at standard $2 - 8^\\circ\\text{C}$ refrigerator temperatures. |
| **DNA Plasmid** | Recombinant DNA plasmid encoding spike protein | **ZyCoV-D** (Zydus Cadila) | World's first DNA vaccine for humans; administered needle-free via Tropis applicator. |
| **Subunit / Protein** | Purified harmless viral protein fragments | **Corbevax** (Biological E), Novavax | Subunit RBD protein vaccine; cost-effective with proven safety profile. |

### 4.3 National Health Missions & Disease Elimination
- **National Sickle Cell Anaemia Elimination Mission (2023)**:
  - Launched from Shahdol, Madhya Pradesh.
  - Target: Total elimination of Sickle Cell Disease transmission by **2047**.
  - Strategy: Universal screening of **7 Crore** tribal individuals aged 0 to 40 years across 17 high-prevalence states, issuing colour-coded Sickle Cell Status Cards.
- **Kala-Azar (Visceral Leishmaniasis)**:
  - Transmitted by the bite of infected female phlebotomine **sandflies**.
  - India has achieved the WHO elimination target (<1 case per 10,000 population at the block level across all endemic states: Bihar, Jharkhand, WB, UP).
- **Lymphatic Filariasis (Hathipaon)**:
  - Caused by filarial worms (*Wuchereria bancrofti*) transmitted by *Culex* mosquitoes.
  - National target: Elimination by **2027** (3 years ahead of global SDG target 2030) via Mass Drug Administration (MDA) of Triple Drug Therapy (IDA: Ivermectin, Diethylcarbamazine, Albendazole).`
        },
        {
            id: "u2-topic-5",
            heading: "5. Nanotechnology, Renewable Technologies & Green Hydrogen",
            tag: "Clean Tech & Nanotech • High-Yield",
            readTime: "18 mins",
            keyTakeaways: [
                "National Green Hydrogen Mission: ₹19,744 Crore outlay targeting 5 MMT annual production by 2030, saving ₹1 Lakh Crore in fossil fuel imports.",
                "Green Hydrogen Classification: Produced by water electrolysis using renewable electricity (zero emissions), unlike Grey (methane reformation) or Blue (with carbon capture).",
                "Nano Urea & Nano DAP: Developed by IFFCO; increases nutrient use efficiency from 30% to over 80%, reducing soil acidification and fertilizer subsidies.",
                "Next-Gen Energy Storage: Lithium Iron Phosphate (LFP), Solid-State Batteries, and Sodium-ion (Na-ion) chemistries reducing dependence on imported Lithium and Cobalt.",
                "India's Non-Fossil Capacity: Surpassed 190 GW; committed under COP26 Panchamrit to achieve 500 GW non-fossil electricity capacity by 2030."
            ],
            summary: "Comprehensive analysis of green hydrogen production pathways, nanotechnology applications in Indian agriculture, next-gen battery chemistry, and renewable energy targets.",
            content: `## 5. Nanotechnology & Clean Energy Transition

India is pursuing an aggressive clean energy transformation to decouple economic expansion from carbon emissions, targeting **Net-Zero by 2070**.

### 5.1 The Hydrogen Spectrum & National Green Hydrogen Mission
Hydrogen is categorized by color based on the environmental footprint of its extraction process:

| Hydrogen Color Code | Production Method & Feedstock | By-Products & Carbon Footprint |
|---|---|---|
| **Black / Brown** | Gasification of Bituminous Coal or Lignite | Heavy $CO_2$ and $CO$ emissions; most polluting. |
| **Grey** | Steam Methane Reforming (SMR) of Natural Gas | Releases $8 - 10\\text{ kg } CO_2$ per kg of $H_2$. |
| **Blue** | Steam Methane Reforming + Carbon Capture & Storage (CCS) | Low emissions; captures $85 - 95\\%$ of emitted carbon. |
| **Green** | **Electrolysis of Water** powered entirely by **Renewable Energy** | **Zero carbon emissions**; by-product is pure Oxygen ($O_2$). |
| **Pink / Purple** | Electrolysis of water powered by Nuclear Power | Zero direct carbon emissions; high thermal efficiency. |

#### National Green Hydrogen Mission (NGHM) Architecture
- **Financial Outlay**: **₹19,744 Crore** approved by the Union Cabinet.
- **Targets by 2030**:
  - Green Hydrogen production capacity: At least **5 MMT (Million Metric Tonnes)** per annum.
  - Renewable Energy capacity addition: $\\approx 125\\text{ GW}$.
  - Abatement of nearly **50 MMT** of annual greenhouse gas emissions.
  - Cumulative reduction in fossil fuel imports: Over **₹1 Lakh Crore**.
- **SIGHT Programme (Strategic Interventions for Green Hydrogen Transition)**:
  - Sub-programme 1: Financial incentives for domestic manufacturing of **Electrolysers** (PEM, Alkaline, SOEC).
  - Sub-programme 2: Direct production incentives for Green Hydrogen delivery.

### 5.2 Nanotechnology in Agriculture: Nano Urea & Nano DAP
- **Scale**: Operates at dimensions between **$1\\text{ and } 100\\text{ nanometres}$**, where materials display quantum confinement and vastly elevated surface-area-to-volume ratios.
- **Nano Urea Liquid**:
  - Commercialised indigenously by **IFFCO** (Indian Farmers Fertiliser Cooperative) through its Nano Biotechnology Research Centre (NBRC), Kalol, Gujarat.
  - Particle size: $20 - 50\\text{ nm}$.
  - Efficiency comparison: Conventional urea has a nitrogen use efficiency (NUE) of only $30 - 40\\%$, with the rest leaching into groundwater or volatilising as nitrous oxide. Nano Urea provides an NUE exceeding **$80\\%$**.
  - One $500\\text{ ml}$ bottle of Nano Urea effectively replaces one $45\\text{ kg}$ bag of conventional urea.

### 5.3 Advanced Energy Storage: Battery Chemistries
- **Lithium-Ion Chemistries**:
  - **NMC (Nickel-Manganese-Cobalt)**: High energy density, used in premium EVs.
  - **LFP (Lithium Iron Phosphate - $LiFePO_4$)**: Superior thermal stability, longer cycle life (>3,000 cycles), safer for tropical climates; dominant in Indian EV 2-wheelers and buses.
- **Sodium-Ion (Na-Ion) Batteries**:
  - Sodium is $\\approx 1,000$ times more abundant than Lithium.
  - Lower raw material cost; uses readily available Aluminium current collectors instead of expensive Copper.
  - Excellent low-temperature discharge performance and zero-volt storage capability.`
        }
    ]
};

async function run() {
    await saveUnitContent(2109, comprehensiveUnit2, "Comprehensive textbook-quality study eNotes covering General Science, Space Technology, Defence Missiles, AI, Semiconductors, Biotechnology, and Green Hydrogen.");
}

run()
    .then(() => {
        console.log("Unit 2 expansion complete!");
        process.exit(0);
    })
    .catch(err => {
        console.error("Error expanding Unit 2:", err);
        process.exit(1);
    });
