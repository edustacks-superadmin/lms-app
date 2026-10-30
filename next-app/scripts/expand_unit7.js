const { saveUnitContent, prisma } = require('./save_unit_helper');

const comprehensiveUnit7 = {
    title: "Unit 7: Sustainable Development and Environmental Protection — Comprehensive eNotes",
    subject: "APPSC General Studies & Mental Ability",
    version: "2026.2 (Comprehensive Edition)",
    headings: [
        {
            id: "u7-topic-1",
            heading: "1. Sustainable Development Goals (SDGs 1-17) & Global Conventions",
            tag: "Sustainable Dev • Core",
            readTime: "22 mins",
            keyTakeaways: [
                "Brundtland Report (1987): 'Our Common Future' defined Sustainable Development: 'Development that meets the needs of the present without compromising the ability of future generations to meet their own needs.'",
                "Rio Earth Summit (1992): United Nations Conference on Environment and Development (UNCED); produced Agenda 21, Rio Declaration, CBD, UNFCCC, and UNCCD.",
                "SDGs (2015-2030): 17 Sustainable Development Goals, 169 targets, and 232 indicators adopted by UN General Assembly in September 2015 under Resolution 70/1 (Transforming our world).",
                "NITI Aayog SDG India Index: Classifies States/UTs into 4 categories: Achiever (100), Front Runner (65-99), Performer (50-64), Aspirant (0-49).",
                "Andhra Pradesh in SDG Index: Consistently ranked in the 'Front Runner' category with high performance in Clean Water (SDG 6), Affordable Energy (SDG 7), and Life Below Water (SDG 14)."
            ],
            summary: "Exhaustive exploration of sustainable development paradigms, international environmental summits, the 17 UN SDGs, and India's monitoring mechanisms.",
            content: `## 1. Sustainable Development Concepts, Global Summits & UN SDGs

Sustainable development seeks a harmonious integration of three core pillars: economic growth, social inclusion, and environmental sustainability.

### 1.1 Historic Milestones in Global Environmental Architecture
- **Stockholm Conference (1972)**: United Nations Conference on the Human Environment; established the **United Nations Environment Programme (UNEP)** headquartered in Nairobi, Kenya. Proclaimed June 5 as **World Environment Day**.
- **Brundtland Commission Report (1987)**:
  - Formally titled *Our Common Future*, chaired by Norwegian PM Gro Harlem Brundtland.
  - Formulated the seminal definition: *"Development that meets the needs of the present without compromising the ability of future generations to meet their own needs."*
- **Rio Earth Summit (1992 - UNCED)**:
  - Held in Rio de Janeiro, Brazil; produced landmark binding treaties and declarations:
    1. **Convention on Biological Diversity (CBD)**.
    2. **United Nations Framework Convention on Climate Change (UNFCCC)**.
    3. **United Nations Convention to Combat Desertification (UNCCD)**.
    4. **Agenda 21**: Non-binding, action-oriented global blueprint for 21st-century sustainability.
    5. **Forest Principles** and Rio Declaration on Environment and Development.
- **Rio+20 Conference (2012)**: *The Future We Want* document, which initiated the transition from Millennium Development Goals (MDGs 2000-2015) to Sustainable Development Goals (SDGs 2015-2030).

### 1.2 The 17 Sustainable Development Goals (Agenda 2030)
| Goal Number | Title & Primary Target | Key Focus Area & Exam Indicator |
|---|---|---|
| **SDG 1** | **No Poverty** | Eradicate extreme poverty (<$2.15/day) everywhere by 2030. |
| **SDG 2** | **Zero Hunger** | End hunger, achieve food security, end all forms of malnutrition. |
| **SDG 3** | **Good Health and Well-being** | Reduce Maternal Mortality Ratio (MMR) <70 per 100k; Under-5 mortality <25 per 1,000. |
| **SDG 4** | **Quality Education** | Ensure inclusive and equitable quality education and lifelong learning. |
| **SDG 5** | **Gender Equality** | Eliminate all discrimination, violence, and harmful practices (child marriage). |
| **SDG 6** | **Clean Water and Sanitation** | Universal safe drinking water and open defecation free (ODF) communities. |
| **SDG 7** | **Affordable and Clean Energy** | Substantially increase share of renewable energy in global energy mix. |
| **SDG 8** | **Decent Work and Economic Growth** | Sustain per capita economic growth; eradicate forced labour. |
| **SDG 9** | **Industry, Innovation & Infrastructure** | Resilient infrastructure, sustainable industrialization, foster innovation. |
| **SDG 10** | **Reduced Inequalities** | Progressively achieve income growth of the bottom 40% of population. |
| **SDG 11** | **Sustainable Cities & Communities** | Safe, resilient human settlements; green public spaces. |
| **SDG 12** | **Responsible Consumption & Production** | Halve per capita food waste; environmentally sound chemical management. |
| **SDG 13** | **Climate Action** | Urgent action to combat climate change and its global impacts. |
| **SDG 14** | **Life Below Water** | Conserve marine resources, prevent marine plastic pollution, end overfishing. |
| **SDG 15** | **Life on Land** | Combat desertification, halt land degradation and biodiversity loss. |
| **SDG 16** | **Peace, Justice & Strong Institutions** | Rule of law, transparent institutions, access to justice for all. |
| **SDG 17** | **Partnerships for the Goals** | Mobilise domestic resources, technology transfer, global data capacity. |

### 1.3 NITI Aayog SDG India Index
- NITI Aayog measures state-level progress using a composite scoring mechanism from 0 to 100:
  - **Aspirant**: Score $0 - 49$
  - **Performer**: Score $50 - 64$
  - **Front Runner**: Score $65 - 99$
  - **Achiever**: Score $100$
- **Top Performing States**: Kerala and Uttarakhand consistently lead the national index.
- **Andhra Pradesh Performance**: Firmly positioned in the **Front Runner** category, leading national scores in SDG 6 (Clean Water), SDG 7 (Clean Energy), and SDG 14 (Life Below Water due to extensive coastal conservation).`
        },
        {
            id: "u7-topic-2",
            heading: "2. Biodiversity Conservation, Protected Area Networks & Ramsar Sites",
            tag: "Biodiversity & Ecology • Core",
            readTime: "22 mins",
            keyTakeaways: [
                "Biodiversity Levels: Genetic, Species, and Ecosystem diversity; Biodiversity Hotspots (Norman Myers): Western Ghats, Eastern Himalayas, Indo-Burma, and Sundaland (Nicobar).",
                "Conservation Modes: In-situ (National Parks, Wildlife Sanctuaries, Biosphere Reserves, Sacred Groves) vs Ex-situ (Botanical Gardens, Zoological Parks, Seed Banks, Cryopreservation).",
                "Biosphere Reserves: 18 in India (12 included in UNESCO MAB World Network); Seshachalam Hills Biosphere Reserve is located in Tirupati/Kadapa districts of AP.",
                "Ramsar Convention (1971): Intergovernmental treaty for wetland conservation; India has 85 Ramsar sites; Kolleru Lake is the primary Ramsar wetland site in Andhra Pradesh.",
                "Biological Diversity Act, 2002: 3-tier statutory system: National Biodiversity Authority (NBA - Chennai), State Biodiversity Boards (SBB), and Biodiversity Management Committees (BMC)."
            ],
            summary: "Comprehensive guide to biodiversity hotspots, protected conservation mechanisms, biosphere reserves, wetland ecology, and the Biological Diversity Act.",
            content: `## 2. Biodiversity Conservation, Protected Area Networks & Wetlands

Biodiversity encompasses the variety of all living organisms, ecosystems, and ecological processes that sustain life on Earth.

### 2.1 Biodiversity Hotspots & Criteria
To qualify as a **Global Biodiversity Hotspot** under the framework developed by British ecologist **Norman Myers**, a region must meet two strict criteria:
1. It must contain at least **1,500 species of vascular plants** as endemics ($>0.5\\%$ of the world's total).
2. It must have lost at least **$70\\%$ of its original primary habitat** (high degree of threat).

#### The 4 Biodiversity Hotspots Covering India
- **The Western Ghats and Sri Lanka**: Extremely rich in endemic amphibians, reptiles, and evergreen trees.
- **The Himalayas**: Covers the entire Indian Himalayan region (Jammu & Kashmir, Himachal, Uttarakhand, Sikkim, Arunachal Pradesh).
- **Indo-Burma**: Encompasses parts of North-East India (excluding Assam plains) and the Andaman Islands.
- **Sundaland**: Includes the **Nicobar Islands** (sharing ecological affinities with the Sunda shelf of Indonesia and Malaysia).

### 2.2 In-situ vs. Ex-situ Conservation Strategies
| Conservation Mode | Definition & Operational Mechanism | Prominent Examples | Key Operational Feature |
|---|---|---|---|
| **In-situ Conservation** (On-site) | Conserving species within their natural ecosystems and habitats. | **National Parks, Wildlife Sanctuaries, Biosphere Reserves, Conservation Reserves, Sacred Groves**. | Protects entire ecosystems and natural evolutionary processes. |
| **Ex-situ Conservation** (Off-site) | Conserving endangered components of biological diversity outside their natural habitats. | **Botanical Gardens, Zoological Parks, Gene Banks, Seed Banks (NBPGR, New Delhi), Tissue Culture, Cryopreservation** (liquid nitrogen at $-196^\\circ\\text{C}$). | Rescue mechanism for critically endangered species on the brink of extinction. |

### 2.3 Biosphere Reserves and Seshachalam in Andhra Pradesh
- **Biosphere Reserves Architecture (UNESCO MAB Programme)**:
  - **Core Area**: Strictly protected, undisturbed ecosystem dedicated to non-destructive research.
  - **Buffer Area**: Surrounds core; managed for activities compatible with conservation (education, ecotourism).
  - **Transition Area**: Outer zone where sustainable economic and human community activities take place.
- **Seshachalam Biosphere Reserve (Andhra Pradesh)**:
  - Designated by MoEFCC in **2010** across Tirupati and YSR Kadapa districts.
  - Spans the sacred Tirumala hills ($4,755\\text{ sq km}$).
  - Endemic flora: **Red Sanders (*Pterocarpus santalinus*)** - prized timber endemic to the southern Eastern Ghats of AP; *Cycas beddomei* (endemic cycad).
  - Endemic and threatened fauna: **Slender Loris**, Golden Gecko (*Calodactylodes aureus*), Mouse Deer, Four-horned Antelope.

### 2.4 Ramsar Wetlands & Kolleru Lake in AP
- **The Ramsar Convention (1971)**: Signed in Ramsar, Iran; entered into force 1975. February 2 celebrated as **World Wetlands Day**.
- **Kolleru Lake (Andhra Pradesh)**:
  - Designated as a **Ramsar Site in 2002** (Spread across Eluru and West Godavari districts).
  - One of India's largest shallow freshwater lakes, acting as a natural flood-balancing reservoir between the Godavari and Krishna delta systems.
  - Important wintering foraging ground for migratory waterbirds flying along the Central Asian Flyway, particularly the **Spot-billed Pelican (*Pelecanus philippensis*)** and Painted Stork.
  - Threatened by illegal aquaculture encroachments (*Operation Kolleru* was undertaken to demolish unauthorized fish tanks).`
        },
        {
            id: "u7-topic-3",
            heading: "3. Environmental Pollution, Waste Management & Regulatory Framework",
            tag: "Pollution & Law • High-Yield",
            readTime: "22 mins",
            keyTakeaways: [
                "Water (Prevention & Control of Pollution) Act, 1974: India's first major pollution statute; established Central Pollution Control Board (CPCB) and State Pollution Control Boards (SPCB).",
                "Air (Prevention & Control of Pollution) Act, 1981: Mandates air pollution control areas; amended in 1987 to include 'noise' as an air pollutant.",
                "Environment (Protection) Act, 1986 (EPA): Umbrella legislation enacted under Article 253 in the wake of the Bhopal Gas Tragedy (Dec 2-3, 1984 - Methyl Isocyanate leak).",
                "National Green Tribunal (NGT) Act, 2010: Specialized judicial body under Article 21; mandates disposal of environmental cases within 6 months.",
                "Solid Waste Management Rules, 2016: Mandates source segregation into wet, dry, and domestic hazardous waste; introduces Extended Producer Responsibility (EPR) for plastic packaging."
            ],
            summary: "Comprehensive legal and technical breakdown of air, water, and plastic pollution, statutory control acts, NGT jurisprudence, and waste management mandates.",
            content: `## 3. Environmental Pollution, Waste Management & Environmental Law

Environmental governance in India is anchored in constitutional obligations (**Article 48A** in DPSPs and **Article 51A(g)** in Fundamental Duties) and rigorous statutory enactments.

### 3.1 Umbrella Legislation: Environment (Protection) Act, 1986
- **Genesis**: Enacted under **Article 253** of the Constitution (empowering Parliament to legislate to implement international decisions) in the immediate aftermath of the **Bhopal Gas Tragedy (December 2-3, 1984)** caused by the lethal release of **Methyl Isocyanate (MIC)** from the Union Carbide pesticide plant.
- **Umbrella Character**: Coordinates activities of various regulatory agencies under previous statutes (Water Act 1974, Air Act 1981).
- **Key Regulatory Powers**:
  - Sets national standards for emission or discharge of environmental pollutants.
  - Notifies Eco-Sensitive Zones (ESZs) and Coastal Regulation Zones (CRZ).
  - Empowers Central Government to close down violating industrial units or cut off electricity and water supply directly.

### 3.2 Statutory Framework for Pollution Control
| Statute / Legislation | Enactment Year | Core Mandate & Enforcement Mechanisms |
|---|---|---|
| **Water Act** | 1974 (Amended 1988) | Established CPCB and SPCBs; requires industrial units to obtain **Consent to Establish (CTE)** and **Consent to Operate (CTO)** before discharging trade effluents. |
| **Air Act** | 1981 (Amended 1987) | Prevents, controls, and abates air pollution; **1987 amendment added 'Noise' as an air pollutant** under Section 2(a). |
| **Public Liability Insurance Act** | 1991 | Mandates compulsory insurance for owners handling hazardous substances to provide immediate relief to victims of industrial accidents (*Strict Liability*). |
| **National Green Tribunal Act** | 2010 | Established NGT under Article 21 (Right to a healthy environment); Principal Bench at New Delhi; 4 zonal benches (Pune, Kolkata, Bhopal, Chennai). Mandated to dispose of cases within **6 months**; guided by principles of Natural Justice and Sustainable Development. |

### 3.3 National Air Quality Framework (NAQI & NCAP)
- **National Air Quality Index (AQI)**:
  - Launched in 2014 with the slogan *One Number, One Colour, One Description*.
  - Monitors **8 pollutants**: $PM_{10}$, $PM_{2.5}$, Nitrogen Dioxide ($NO_2$), Sulphur Dioxide ($SO_2$), Carbon Monoxide ($CO$), Ozone ($O_3$), Ammonia ($NH_3$), and Lead ($Pb$).
  - Six categories: Good ($0-50$), Satisfactory ($51-100$), Moderate ($101-200$), Poor ($201-300$), Very Poor ($301-400$), and Severe ($401-500$).
- **National Clean Air Programme (NCAP)**:
  - Launched in 2019 to target $20-30\\%$ reduction in $PM_{10}$ and $PM_{2.5}$ concentrations across 131 non-attainment cities (updated to $40\\%$ reduction target by 2026).

### 3.4 Waste Management Rules Ecosystem
- **Solid Waste Management Rules, 2016**:
  - Mandates segregation at source into 3 categories: **Wet (Biodegradable)**, **Dry (Recyclable)**, and **Domestic Hazardous**.
  - Prohibits burning of solid waste; mandates waste processing through composting or waste-to-energy before landfilling.
- **Plastic Waste Management Rules (Amended)**:
  - Complete nationwide ban on identified **Single-Use Plastics (SUP)** with low utility and high littering potential effective **July 1, 2022**.
  - Enforced **Extended Producer Responsibility (EPR)** guidelines holding producers, importers, and brand owners (PIBOs) legally accountable for collecting and recycling post-consumer plastic.`
        },
        {
            id: "u7-topic-4",
            heading: "4. Climate Change Science, COP Summits & India's Climate Action",
            tag: "Climate Change • High-Yield",
            readTime: "22 mins",
            keyTakeaways: [
                "Greenhouse Effect & GHGs: Water vapour (largest natural contributor), Carbon Dioxide ($CO_2$), Methane ($CH_4$), Nitrous Oxide ($N_2O$), Fluorinated gases (HFCs, PFCs, $SF_6$, $NF_3$).",
                "IPCC (Intergovernmental Panel on Climate Change): Established 1988 by WMO and UNEP; Sixth Assessment Report (AR6) warned that limiting warming to 1.5°C requires emissions to peak before 2025.",
                "Paris Agreement (COP21 - 2015): Legally binding treaty aiming to limit global warming to well below 2°C, preferably to 1.5°C above pre-industrial levels; relies on Nationally Determined Contributions (NDCs).",
                "India's Panchamrit Pledges (COP26 Glasgow): 500 GW non-fossil capacity by 2030; 50% energy from renewables; reduce emissions intensity by 45%; reduce 1 billion tonnes carbon emissions; Net-Zero emissions by 2070.",
                "Mission LiFE (Lifestyle for Environment): Global citizen movement introduced by India at COP26 and launched in Kevadia, Gujarat with UN Secretary-General António Guterres."
            ],
            summary: "Comprehensive analysis of climate dynamics, global warming mechanisms, COP negotiations, India's updated NDCs, carbon trading, and renewable integration.",
            content: `## 4. Climate Change Science, International Treaties & India's Leadership

Anthropogenic emissions of greenhouse gases have escalated atmospheric $CO_2$ concentrations beyond $420\\text{ ppm}$, driving global temperature rise, sea-level rise, and extreme weather events.

### 4.1 Atmospheric Science & Global Warming Potentials
The **Global Warming Potential (GWP)** measures how much energy the emissions of 1 ton of a gas will absorb over a 100-year timescale relative to 1 ton of $CO_2$:

| Greenhouse Gas (GHG) | Atmospheric Lifetime | 100-Year GWP (IPCC AR6) | Primary Anthropogenic Sources |
|---|---|---|---|
| **Carbon Dioxide ($CO_2$)** | Hundreds to thousands of years | **$1$** (Baseline) | Fossil fuel combustion, cement production, deforestation. |
| **Methane ($CH_4$)** | $\\approx 11.8\\text{ years}$ | **$28$** | Enteric fermentation (cattle), paddy fields, landfills, natural gas leakage. |
| **Nitrous Oxide ($N_2O$)** | $\\approx 109\\text{ years}$ | **$273$** | Synthetic nitrogenous fertilizers, sewage treatment, industrial processes. |
| **Hydrofluorocarbons (HFCs)** | Up to $270\\text{ years}$ | **$1,000 - 14,000$** | Air conditioning, commercial refrigeration, foam agents (targeted by Kigali Amendment). |
| **Sulphur Hexafluoride ($SF_6$)** | $\\approx 3,200\\text{ years}$ | **$25,200$** | High-voltage electrical switchgear, circuit breakers. |

### 4.2 International Climate Treaties: Evolution
- **UNFCCC (1992)**: Framework convention classifying countries into Annex I (industrialized developed) and Non-Annex I (developing).
- **Kyoto Protocol (1997 - COP3)**: Adopted legally binding emission reduction targets for developed nations; introduced Clean Development Mechanism (CDM) and Carbon Credit Trading.
- **Paris Agreement (2015 - COP21)**:
  - Replaced top-down Kyoto mandates with bottom-up **Nationally Determined Contributions (NDCs)** updated every 5 years.
  - Global temperature goals: Keep global average temperature increase **well below $2^\\circ\\text{C}$** above pre-industrial levels, pursuing efforts to limit the increase to **$1.5^\\circ\\text{C}$**.
- **Kigali Amendment to the Montreal Protocol (2016)**: Legally binding commitment to phase down production and consumption of climate-warming **HFCs by $>80\\%$** over 30 years.
- **COP28 (Dubai, 2023)**: Concluded the first **Global Stocktake (GST)**; included historic language calling on parties to "transition away from fossil fuels in energy systems in a just, orderly and equitable manner". Operationalised the **Loss and Damage Fund**.

### 4.3 India's Panchamrit Pledges & Updated NDCs (2030)
Announced by Prime Minister Narendra Modi at COP26 in Glasgow and formally submitted as India's updated NDCs to UNFCCC:
1. Reach **$500\\text{ GW}$ of non-fossil energy capacity** by 2030.
2. Meet **$50\\%$ of its electricity requirements from renewable energy** by 2030.
3. Reduce total projected carbon emissions by **$1\\text{ billion tonnes}$** between 2021 and 2030.
4. Reduce the **carbon emission intensity of its GDP by $45\\%$** by 2030 (from 2005 levels).
5. Achieve the long-term target of **Net-Zero Greenhouse Gas Emissions by 2070**.`
        },
        {
            id: "u7-topic-5",
            heading: "5. Wildlife Protection, Forest Governance & Project Tiger at 50",
            tag: "Wildlife Conservation • Core",
            readTime: "20 mins",
            keyTakeaways: [
                "Wildlife (Protection) Act, 1972: Primary statutory framework; significantly amended in 2022 to implement CITES; rationalized schedules from 6 down to 4.",
                "Project Tiger (1973): Completed 50 glorious years in 2023; launched from Corbett National Park; India hosts 75% of global wild tigers (3,682 tigers as per 2023 census); Nagarjunsagar-Srisailam Tiger Reserve (NSTR in AP) is India's largest tiger reserve.",
                "Project Elephant (1992): Centrally sponsored scheme; 33 Elephant Reserves; MIKE (Monitoring the Illegal Killing of Elephants); Elephant declared 'National Heritage Animal' in 2010.",
                "Forest (Conservation) Amendment Act, 2023: Redefined scope of forest lands; exempts linear strategic border infrastructure within 100 km of international borders.",
                "Community Conservation: Sacred Groves; Bishnoi community (Khejri tree sacrifice); Chipko Movement (Sundarlal Bahuguna & Gaura Devi 1973); Silent Valley Movement (Kerala)."
            ],
            summary: "Comprehensive coverage of statutory wildlife protections, mega-fauna preservation projects, tiger census methodologies, and community-led conservation movements.",
            content: `## 5. Wildlife Conservation, Protected Species & Community Forestry

India's rich faunal biodiversity is protected through specialized species recovery programmes, stringent legal schedules, and dedicated conservation reserves.

### 5.1 Wildlife (Protection) Act, 1972 & The 2022 Amendment
- **Statutory Foundation**: Enacted to protect wild animals, birds, and plants. Created the **National Board for Wildlife (NBWL)** chaired by the Prime Minister.
- **Wildlife (Protection) Amendment Act, 2022**:
  - Brought Indian law into direct compliance with **CITES** (Convention on International Trade in Endangered Species of Wild Fauna and Flora).
  - Rationalized and condensed the schedules from **6 down to 4**:
    - **Schedule I**: Animal species accorded highest level of absolute protection (Tiger, Lion, Elephant, Snow Leopard, Great Indian Bustard, Dugong, Blackbuck); maximum penalties for poaching.
    - **Schedule II**: Animal species with lesser protection.
    - **Schedule III**: Protected plant species (Red Sanders, Ladies Slipper Orchid, Beddome's Cycad).
    - **Schedule IV**: Specimens of fauna and flora listed under the Appendices of CITES.
  - Eliminated the previous "Vermin" schedule; Central Government may declare any animal to be vermin for specified areas and periods by notification.

### 5.2 Project Tiger at 50 & Nagarjunsagar-Srisailam in AP
- **Historic Milestone**:
  - Launched on **April 1, 1973** by Prime Minister Indira Gandhi from Corbett National Park, Uttarakhand.
  - Administered by the **National Tiger Conservation Authority (NTCA)**, a statutory body constituted under the 2006 amendment of WPA 1972.
  - **All-India Tiger Estimation (2022-2023)**: India's wild tiger population reached **$3,682$** (up from $1,411$ in 2006). India is now home to approximately **$75\\%$ of the world's wild tigers**.
  - **International Big Cat Alliance (IBCA)**: Launched by India in 2023 to conserve 7 major big cats: Tiger, Lion, Leopard, Snow Leopard, Cheetah, Jaguar, and Puma.
- **Nagarjunsagar-Srisailam Tiger Reserve (NSTR - Andhra Pradesh)**:
  - Spans the Nallamala forest tract across Palnadu, Nandyal, and Prakasam districts.
  - **Largest Tiger Reserve in India** by geographical area ($3,296\\text{ sq km}$).
  - Habitated by the Chenchu primitive vulnerable tribal group (PVTG) who act as traditional protectors of the forest ecosystem.

### 5.3 Flagship Conservation Programmes
| Project Name | Launch Year | Target Species & Ecological Strategy | Status & Key Sanctuaries / Reserves |
|---|---|---|---|
| **Project Tiger** | 1973 | Bengal Tiger (*Panthera tigris*) | 55+ Tiger Reserves; core-buffer management; camera-trap monitoring (M-STrIPES). |
| **Project Elephant** | 1992 | Asian Elephant (*Elephas maximus*) | 33 Elephant Reserves; addresses Human-Elephant Conflict (HEC); Elephant corridors; Rayala Elephant Reserve in Chittoor/Tirupati. |
| **Project Cheetah** | 2022 | African Cheetah (*Acinonyx jubatus jubatus*) | World's first inter-continental large carnivore translocation; translocated from Namibia & South Africa to **Kuno National Park**, Madhya Pradesh. |
| **Project Snow Leopard** | 2009 | Snow Leopard (*Panthera uncia*) | High-altitude Himalayan cold deserts (Ladakh, HP, Uttarakhand, Sikkim, Arunachal); designated state animal of Ladakh. |
| **Project Dolphin** | 2020 | Gangetic River Dolphin (*Platanista gangetica*) | National Aquatic Animal; blind mammal echolocating in freshwaters of Ganga-Brahmaputra; Vikramshila Dolphin Sanctuary (Bihar). |`
        }
    ]
};

async function run() {
    await saveUnitContent(2114, comprehensiveUnit7, "Comprehensive textbook-quality study eNotes covering Sustainable Development Goals (SDGs), Rio Earth Summit, Biodiversity Hotspots, Ramsar Wetlands, Kolleru Lake, Pollution Acts, NGT, Paris Agreement, and Project Tiger at 50.");
}

run()
    .then(() => {
        console.log("Unit 7 expansion complete!");
        process.exit(0);
    })
    .catch(err => {
        console.error("Error expanding Unit 7:", err);
        process.exit(1);
    });
