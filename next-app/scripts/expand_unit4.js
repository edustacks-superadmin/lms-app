const { saveUnitContent, prisma } = require('./save_unit_helper');

const comprehensiveUnit4 = {
    title: "Unit 4: Geography of India with Focus on Andhra Pradesh — Comprehensive eNotes",
    subject: "APPSC General Studies & Mental Ability",
    version: "2026.2 (Comprehensive Edition)",
    headings: [
        {
            id: "u4-topic-1",
            heading: "1. Physiography & Drainage Systems of India (Himalayas, Plains, Peninsular Rivers)",
            tag: "Indian Geography • Core",
            readTime: "22 mins",
            keyTakeaways: [
                "Physiographic Divisions: The Northern Mountains (Himalayas), Northern Plains, Peninsular Plateau, Indian Desert (Thar), Coastal Plains, and Islands (Andaman & Nicobar, Lakshadweep).",
                "Himalayan Ranges: Trans-Himalayas (Karakoram, Ladakh, Zaskar), Greater Himalayas (Himadri - average height 6,000m), Lesser Himalayas (Himachal), and Outer Himalayas (Shiwalik).",
                "Himalayan vs Peninsular Rivers: Himalayan rivers are perennial, antecedent/consequent, youthful with deep V-shaped valleys and gorges; Peninsular rivers are senile, rain-fed (seasonal), grading toward base levels.",
                "Major River Systems: Indus (Jhelum, Chenab, Ravi, Beas, Satluj), Ganga (Yamuna, Son, Ghaghara, Gandak, Kosi - 'Sorrow of Bihar'), Brahmaputra (Tsangpo, Dihang, Dibang, Lohit, Subansiri).",
                "Peninsular Drainage: East-flowing (Godavari, Krishna, Mahanadi, Cauvery) emptying into Bay of Bengal forming deltas; West-flowing (Narmada, Tapi, Sharavati) emptying into Arabian Sea forming estuaries in rift valleys."
            ],
            summary: "Exhaustive geomorphological classification of India's landforms, plate tectonics, structural zones, and comparative drainage basins.",
            content: `## 1. Physiography and Drainage Systems of India

India's geographical landmass ($3.287\\text{ million sq km}$) spans diverse geological eras, from the ancient Archean crystalline rocks of the Peninsular Shield to the recently folded young tertiary Himalayas.

### 1.1 The Great Physiographic Divisions of India
1. **The Northern & North-Eastern Mountains (Himalayas)**:
   - Formed by the collision of the **Indo-Australian Plate** with the **Eurasian Plate** during the Cretaceous-Tertiary periods.
   - **Himadri (Greater Himalayas)**: Highest and most continuous range ($6,000\\text{ m}$ average elevation). Contains Mount Everest ($8,848.86\\text{ m}$), Kanchenjunga ($8,586\\text{ m}$), Nanda Devi ($7,816\\text{ m}$).
   - **Himachal (Lesser / Middle Himalayas)**: Elevation $3,700 - 4,500\\text{ m}$. Famous for hill stations (Shimla, Mussoorie, Nainital) and longitudinal valleys called *Duns* (Dehradun).
   - **Shiwaliks (Outer Himalayas)**: Youngest range ($900 - 1,100\\text{ m}$) composed of unconsolidated river sediments prone to landslides.
2. **The Northern Plains**:
   - Formed by the alluvial deposition of the Indus, Ganga, and Brahmaputra river systems ($7\\text{ lakh sq km}$).
   - Four distinct longitudinal geomorphic zones:
     - **Bhabhar**: Narrow belt ($8 - 10\\text{ km}$) along Shiwalik foothills composed of pebbles; streams disappear underground.
     - **Terai**: Marshy, damp, heavily forested zone south of Bhabhar where streams re-emerge; high biodiversity.
     - **Bhangar**: Older, elevated alluvium containing calcareous nodules known as *Kankar*; less fertile.
     - **Khadar**: New, fresh flood-plain alluvium deposited every year; extremely fertile for intensive agriculture.
3. **The Peninsular Plateau**:
   - Oldest, most stable landmass of Gondwanaland. Composed of Central Highlands (Malwa, Bundelkhand, Chhota Nagpur) and Deccan Plateau (bounded by Western and Eastern Ghats).

### 1.2 Comparative Analysis of Himalayan vs. Peninsular Drainage Systems
| Feature | Himalayan Drainage (Ganga, Indus, Brahmaputra) | Peninsular Drainage (Godavari, Krishna, Narmada, Tapi) |
|---|---|---|
| **Origin & Age** | Young Tertiary orogeny; glaciers and rainfall. | Ancient Gondwana cratons; rainfall dependent only. |
| **Flow Regime** | **Perennial** (fed by melting snow and monsoon rains). | **Seasonal / Ephemeral** (dependent purely on monsoons). |
| **Valley Morphology** | Youthful stage; deep **V-shaped valleys**, gorges, meanders, and braided channels. | Mature / Old stage; shallow, broad, graded valleys with low gradients. |
| **Drainage Patterns** | Antecedent and superimposed drainage. | Consequent, dendritic, trellis, and radial patterns. |
| **Delta / Estuary** | Massive bird-foot and arcuate **deltas** (Sundarbans). | East-flowing rivers form deltas; West-flowing rivers in rift valleys (Narmada, Tapi) form **estuaries** without deltas. |

### 1.3 Major River Basins of India
- **Indus System**: Originates near Bokhar Chu in Tibet near Mansarovar. Total length: $3,180\\text{ km}$ ($1,114\\text{ km}$ in India). Indus Waters Treaty (1960) allocates Western Rivers (Indus, Jhelum, Chenab) to Pakistan and Eastern Rivers (Ravi, Beas, Satluj) to India.
- **Ganga System**: Originates as Bhagirathi from Gangotri Glacier; joins Alaknanda at **Devprayag** to form Ganga. Total length: $2,525\\text{ km}$. Major right-bank tributary: Yamuna ($1,376\\text{ km}$ joining at Prayagraj Triveni Sangam); Son. Major left-bank: Ramganga, Gomti, Ghaghara, Gandak, Kosi.
- **Brahmaputra System**: Originates from Chemayungdung glacier as Yarlung Tsangpo in Tibet; enters Arunachal Pradesh through Namcha Barwa gorge as Siang/Dihang; creates Majuli (world's largest inhabited river island in Assam).`
        },
        {
            id: "u4-topic-2",
            heading: "2. Climate, Monsoons & Natural Vegetation of India",
            tag: "Climate & Forests • High-Yield",
            readTime: "20 mins",
            keyTakeaways: [
                "Indian Climate Type: Tropical Monsoon Climate characterised by seasonal reversal of wind directions (Mausim).",
                "South-West Monsoon (June-Sept): Arabian Sea branch (Western Ghats, central India) and Bay of Bengal branch (North-East, Indo-Gangetic Plains); triggered by heating of Tibetan Plateau, ITCZ shift, and Tropical Easterly Jet (TEJ).",
                "North-East (Retreating) Monsoon (Oct-Dec): Blows from land to sea; picks up moisture over Bay of Bengal and causes heavy rainfall along Coromandel Coast (Coastal Tamil Nadu and South Coastal AP).",
                "Oceanic Drivers: El Niño (warming of central/eastern Pacific suppressing monsoons), La Niña (cooling boosting monsoons), Indian Ocean Dipole (IOD - positive IOD enhances Indian monsoon).",
                "Forest Cover: As per India State of Forest Report (ISFR), total forest and tree cover is ~24.62% of geographical area; Madhya Pradesh has largest forest area, Mizoram has highest percentage (84.53%)."
            ],
            summary: "In-depth scientific coverage of the monsoon mechanism, teleconnections, Koeppen's climatic zones, and forest classifications under Champion & Seth.",
            content: `## 2. Indian Climate, Monsoon Mechanism & Forest Ecology

India exhibits a tropical monsoon climate where the agricultural economy, water tables, and hydroelectric generation are governed by the seasonal cadence of the monsoon winds.

### 2.1 The Mechanism of the Indian Monsoon
The Indian monsoon is driven by dynamic atmospheric and thermal mechanisms:
1. **Differential Heating of Land and Sea**: During summer, the vast North Indian plains heat rapidly, generating an intense thermal low-pressure trough, while surrounding seas maintain relative high pressure.
2. **Shift of the Inter-Tropical Convergence Zone (ITCZ)**: In July, the ITCZ shifts northward over the Gangetic Plain (known as the *Monsoon Trough*), drawing the South-East trade winds across the equator; Coriolis deflection turns them into the **South-West Monsoon**.
3. **Tibetan Plateau Heating & Tropical Easterly Jet (TEJ)**: Intense solar heating of the Tibetan plateau creates an ascending convective plume and a strong upper-tropospheric easterly jet stream over peninsular India.
4. **Somali Jet (Findlater Jet)**: Low-level cross-equatorial jet stream off the coast of East Africa that channels moisture directly towards the Western Ghats.

### 2.2 Global Teleconnections Influencing Indian Monsoons
| Teleconnection | Phenomenon / Oceanic Condition | Impact on Indian Monsoon Rainfall |
|---|---|---|
| **El Niño** | Periodic warming of sea surface temperatures in the Central and Eastern Tropical Pacific (ENSO warm phase). | Weakens the Walker Circulation; frequently leads to **droughts or deficit rainfall** in India. |
| **La Niña** | Abnormal cooling of sea surface temperatures in the Central and Eastern Tropical Pacific (ENSO cold phase). | Strengthens the monsoon circulation; leads to **normal or above-normal rainfall** and flooding. |
| **Positive IOD** | Western Indian Ocean is warmer than the Eastern Indian Ocean near Indonesia. | **Favourable** for Indian monsoon; offsets the negative impacts of El Niño. |
| **Negative IOD** | Eastern Indian Ocean is warmer than the Western Indian Ocean. | **Detrimental** to monsoon rainfall; exacerbates drought conditions. |
| **Madden-Julian Oscillation (MJO)** | Eastward-moving pulse of clouds and rainfall near the equator traveling every 30 - 60 days. | When active over the Indian Ocean, it triggers intense monsoon spells and active cyclone genesis. |

### 2.3 Natural Vegetation & Forest Classification of India
According to **Champion and Seth Classification**, Indian forests are grouped into five major categories:
- **Tropical Wet Evergreen & Semi-Evergreen**: Annual rainfall $>250\\text{ cm}$; Western Ghats, NE Hills, Andaman & Nicobar. Species: Rosewood, Mahogany, Ebony, Aini.
- **Tropical Moist Deciduous**: Rainfall $100 - 200\\text{ cm}$; covers the largest area in India. Species: **Teak, Sal, Shisham, Sandalwood, Mahua, Bamboo**.
- **Tropical Dry Deciduous**: Rainfall $70 - 100\\text{ cm}$; transitional to dry zones. Species: Tendu, Palas, Amaltas, Bel, Khair.
- **Tropical Thorn Forests**: Rainfall $<50\\text{ cm}$; Rajasthan, Gujarat, dry Rayalaseema pockets. Species: Babool, Kikar, Acacia, Cacti, Date Palm.
- **Mangrove (Tidal) Forests**: Coastal wetlands influenced by tides. Largest mangrove forest is the **Sundarbans** (Ganga-Brahmaputra delta), followed by Gujarat (Gulf of Kutch) and **Coringa / Krishna Mangroves** in Andhra Pradesh.`
        },
        {
            id: "u4-topic-3",
            heading: "3. Andhra Pradesh Physical Geography, Coastline & Major River Basins",
            tag: "AP Geography • High-Yield",
            readTime: "22 mins",
            keyTakeaways: [
                "Geographic Location: AP lies between 12°41' to 19°07' N latitudes and 76°45' to 84°40' E longitudes; Total Area: 162,970 sq km (7th largest state in India).",
                "Coastline: 974 km long, the 2nd longest mainland coastline in India after Gujarat (1,600 km).",
                "Eastern Ghats in AP: Discontinuous, broken ranges; highest peak is Arma Konda / Jindhagada Peak (1,680m in Visakhapatnam Agency / Alluri Sitharama Raju district).",
                "Godavari River in AP: Enters at Bhairavunipadu (near Polavaram); splits at Dowleswaram into Gautami and Vasishta (which further splits into Vainateya); forms rich delta.",
                "Krishna River in AP: Enters near Alampur/Kurnool; joins Tungabhadra at Sangameswaram; Prakasam Barrage at Vijayawada divides into delta canals.",
                "Penna River: Originates in Nandi Hills (Karnataka); enters AP in Sri Sathya Sai / Anantapur district; flows through Nellore into Bay of Bengal."
            ],
            summary: "Comprehensive physical geography of Andhra Pradesh covering regional landforms, the Eastern Ghats topography, coastal plains, and detailed hydrology of Godavari, Krishna, and Penna basins.",
            content: `## 3. Physical Geography and Hydrography of Andhra Pradesh

Andhra Pradesh occupies a strategic maritime location along the eastern seaboard of Peninsular India, featuring a rich combination of deltaic plains, rugged hill ranges, and fertile river basins.

### 3.1 Physiographic Zones of Andhra Pradesh
Andhra Pradesh is physiographically divided into three broad longitudinal zones:
1. **The Coastal Plains**:
   - Extends along the **974 km coastline** from Srikakulam in the north to Tirupati/Nellore in the south.
   - Dominated by the fertile combined delta of the **Godavari and Krishna rivers**, known as the "Rice Bowl of South India".
   - Features prominent coastal lagoons:
     - **Pulicat Lake**: Second largest brackish water lagoon in India (spread across Tirupati district of AP and Tiruvallur district of TN), separated from the sea by Sriharikota barrier island.
     - **Kolleru Lake**: One of the largest freshwater lakes in India, situated between the Godavari and Krishna deltas in Eluru and West Godavari districts (Ramsar Wetland Site).
2. **The Eastern Ghats**:
   - A fragmented chain of hills running parallel to the coast, broken by the gorges of Godavari, Krishna, and Penna.
   - **Highest Peak**: **Arma Konda (Jindhagada Peak)** with an elevation of **$1,680\\text{ metres}$** in the Paderu / Araku Agency (Alluri Sitharama Raju district).
   - Prominent local hill ranges: Erramala (Kurnool), Nallamala (Nandyal/Prakasam), Velikonda (Kadapa/Nellore), Palakonda (Kadapa), Seshachalam (Tirupati - designated India's first Biosphere Reserve in AP).
3. **The Rayalaseema Peneplain (Deccan Plateau Margin)**:
   - Covers Anantapur, Sri Sathya Sai, YSR Kadapa, and Kurnool districts.
   - Characterized by undulating plateau terrain, red gravelly soils, boulder outcroppings, and rain-shadow semi-arid climate.

### 3.2 Major River Basins of Andhra Pradesh
| River System | Origin & Total Length | Length in AP & Entry Point | Major Tributaries | Delta & Outfall |
|---|---|---|---|---|
| **Godavari** | Trimbakeshwar, Nashik, Maharashtra ($1,465\\text{ km}$) | $\\approx 570\\text{ km}$; enters AP near Kunavaram / Polavaram | Sabari, Sileru, Pranhita, Indravati, Manjira | Splits at Dowleswaram into **Gautami** and **Vasishta** (which splits into **Vainateya**); empties into Bay of Bengal near Yanam/Antarvedi. |
| **Krishna** | Mahabaleshwar, Maharashtra ($1,400\\text{ km}$) | $\\approx 485\\text{ km}$; enters near Sangameswaram (Kurnool) | Tungabhadra, Bhima, Ghataprabha, Malaprabha, Musi, Dindi | Flows through Srisailam and Nagarjuna Sagar; divides at **Prakasam Barrage** (Vijayawada) into delta network; empties near Hamsaladeevi. |
| **Penna (Pinakini)** | Nandi Hills, Chikkaballapur, Karnataka ($597\\text{ km}$) | $\\approx 530\\text{ km}$; enters at Hindupur / Lepakshi | Kundu, Papagni, Chitravati, Cheyyeru, Sagileru | Cuts a magnificent gorge at **Gandikota** (the Grand Canyon of India in Kadapa); enters Bay of Bengal near Utukuru (Nellore). |
| **Vamsadhara** | Thuamul Rampur, Kalahandi, Odisha ($254\\text{ km}$) | $\\approx 82\\text{ km}$; flows through Srikakulam | Mahendratanaya | Empties into Bay of Bengal at Kalingapatnam. |
| **Nagavali (Langulya)** | Bijapur hills, Rayagada, Odisha ($256\\text{ km}$) | $\\approx 112\\text{ km}$; Srikakulam & Vizianagaram | Jhanjavati, Suvarnamukhi, Vegavati | Empties into Bay of Bengal at Mofazbandar near Srikakulam town. |`
        },
        {
            id: "u4-topic-4",
            heading: "4. Soils, Agriculture & Major Irrigation Projects of Andhra Pradesh",
            tag: "AP Agriculture & Irrigation • Core",
            readTime: "22 mins",
            keyTakeaways: [
                "Soil Classification of AP: Red soils (65% area, dominant in Rayalaseema), Black Cotton / Regur soils (25%, Krishna/Guntur/Kurnool), Alluvial soils (5%, Godavari & Krishna deltas), Coastal Sandy soils, and Laterite soils.",
                "Cropping Seasons: Kharif (Sarva) sown June-July; Rabi (Dalwa) sown Oct-Nov; major crops: Paddy, Cotton, Groundnut, Chillies, Tobacco, Sugarcane, Bengal Gram.",
                "Sir Arthur Cotton's Legacy: Constructed the Godavari Barrage at Dowleswaram (1847-1852) and Prakasam Barrage precursor (1852-1855), transforming delta famines into agricultural prosperity.",
                "Nagarjuna Sagar Project: World's tallest masonry dam (124m height) on Krishna River; Right Canal named Jawahar Canal, Left Canal named Lal Bahadur Canal.",
                "Srisailam Dam: Massive hydroelectric powerhouse (1,670 MW combined) on Krishna River between Nandyal and Palnadu districts.",
                "Rayalaseema Drought Mitigation: Pothireddypadu Head Regulator, Telugu Ganga Project (providing drinking water to Chennai and irrigation to Rayalaseema), Handri-Neeva Sujala Sravanthi (HNSS), Galeru-Nagari Sujala Sravanthi (GNSS)."
            ],
            summary: "Comprehensive guide to soil classifications, cropping patterns, agricultural agro-climatic zones, and major multi-purpose river valley projects across Andhra Pradesh.",
            content: `## 4. Soil Classification, Agriculture & Water Resources of Andhra Pradesh

Agriculture remains the backbone of Andhra Pradesh's economy, driven by dynamic delta irrigation networks and diverse agro-climatic zones.

### 4.1 Soil Orders & Regional Distribution in AP
- **Red Soils (Alfisols / Inceptisols)**:
  - Account for approximately **$65\\%$** of the total geographical area of the state.
  - Dominant in Anantapur, Sri Sathya Sai, Chittoor, Kadapa, and upland areas of coastal districts.
  - Deficient in Nitrogen, Phosphorus, and Humus; rich in Potassium and Iron oxides (giving red hue). Suitable for groundnut, pulses, millets, and dryland farming under irrigation.
- **Black Soils (Vertisols - Regur)**:
  - Cover approximately **$25\\%$** of the state's area.
  - Found extensively in Guntur, Palnadu, Prakasam, Krishna, Kurnool, and Nandyal districts.
  - Characterized by high clay content, deep cracking during summers (*self-ploughing*), high moisture retention, and high cation exchange capacity. Ideal for **Cotton, Chillies, Tobacco, Bengal Gram, and Sugarcane**.
- **Alluvial Soils (Entisols)**:
  - Cover $\\approx 5\\%$ along river deltas of Godavari and Krishna.
  - Deep, fertile loams rich in potash and phosphoric acid; highly productive for intensive paddy and sugarcane cultivation.
- **Coastal Sands & Laterite Soils**:
  - Laterite found in pockets of Nellore, Srikakulam, and East Godavari (rich in iron and aluminum hydroxides due to intense leaching); suitable for Cashew, Casuarina, and Mango.

### 4.2 Major Irrigation Infrastructure of Andhra Pradesh
| Irrigation Project | River & Location | Dam Specifications & Storage | Beneficiary Districts & Ayacut Stabilisation |
|---|---|---|---|
| **Dowleswaram Barrage (Sir Arthur Cotton Barrage)** | Godavari River, Rajahmundry (East/West Godavari) | $3.6\\text{ km}$ long barrage across 4 arms (Dowleswaram, Ralli, Maddur, Vijjeswaram) | Stabilises **$10\\text{ lakh acres}$** of Godavari Delta ayacut; feeding Eastern, Central, and Western Delta canals. |
| **Prakasam Barrage** | Krishna River, Vijayawada (NTR / Guntur districts) | $1,225\\text{ m}$ road-cum-regulator across Krishna | Stabilises **$13.08\\text{ lakh acres}$** of Krishna Delta; feeds Buckingham Canal and Eluru Canal. |
| **Nagarjuna Sagar Dam** | Krishna River (Palnadu, AP - Nalgonda, TG border) | Tallest masonry dam ($124\\text{ m}$ height); Gross storage: $312\\text{ TMC}$ | **Right Canal (Jawahar Canal)**: $203\\text{ km}$ long, irrigating Guntur and Prakasam districts ($11.17\\text{ lakh acres}$). |
| **Srisailam Dam** | Krishna River, Nandyal / Kurnool border | Concrete gravity dam ($145\\text{ m}$ height); Gross storage: $215.8\\text{ TMC}$ | Feeds **Pothireddypadu Head Regulator**, Srisailam Right Bank Canal (SRBC), and Kurnool-Cuddapah (KC) Canal. |
| **Tungabhadra Dam (TB Dam)** | Tungabhadra River, Hosapete (Karnataka) | Storage: $100.8\\text{ TMC}$ | Joint project of Karnataka and AP; feeds TB High-Level Canal (HLC) and Low-Level Canal (LLC) serving Anantapur and Kurnool. |
| **Handri-Neeva Sujala Sravanthi (HNSS)** | Lifted from Krishna foreshore at Malyala | Total lift scheme spanning $565\\text{ km}$ canal network | Provides drinking water and irrigation across all 4 Rayalaseema districts (Kurnool, Anantapur, Chittoor, Kadapa). |
| **Galeru-Nagari Sujala Sravanthi (GNSS)** | Draws water from Gorakallu and Gandikota reservoirs | Lift irrigation project | Serves drought-prone uplands of Kadapa, Chittoor, and Nellore.`
        },
        {
            id: "u4-topic-5",
            heading: "5. Mineral Wealth, Industrial Hubs & Demographic Profile of Andhra Pradesh",
            tag: "AP Minerals & Economy • High-Yield",
            readTime: "20 mins",
            keyTakeaways: [
                "Mineral Monopoly: AP is the largest producer of Barytes in India; Mangampeta (YSR Kadapa) holds world's largest single deposit of bedded barytes.",
                "Other Key Minerals: Bauxite in Araku & Visakhapatnam hills; Limestone in Palnadu, Kurnool, and Kadapa (powering major cement clusters); Mica in Gudur (Nellore); Beach Sands (Ilmenite, Monazite, Rutile) in Srikakulam.",
                "Visakhapatnam Steel Plant (Rashtriya Ispat Nigam Limited - RINL): India's first shore-based integrated steel plant; commissioned 1992 ('Visakha Ukku - Andhrula Hakku').",
                "Automobile & Electronics Hub: Sri City (Tirupati district) Special Economic Zone (SEZ); Kia Motors plant in Erramanchi (Sri Sathya Sai district).",
                "Demographic Profile (Census 2011): Total AP population: 49.57 million (post-bifurcation); Sex Ratio: 997 females per 1,000 males (higher than national average 943); Literacy Rate: 67.4%."
            ],
            summary: "Comprehensive economic geography covering geological mineral reserves, manufacturing clusters, SEZs, ports, and demographic indicators of Andhra Pradesh.",
            content: `## 5. Mineral Wealth, Industrial Corridors & Demography of Andhra Pradesh

Andhra Pradesh is endowed with rich mineral deposits, a strategic coastline facilitating port-led industrialization, and favorable demographic parameters.

### 5.1 Mineral Wealth of Andhra Pradesh
| Mineral | Geological Occurrence & Major Mines in AP | Industrial Applications & Exam Significance |
|---|---|---|
| **Barytes ($BaSO_4$)** | **Mangampeta** (YSR Kadapa district) | Holds over **$98\\%$** of India's and $28\\%$ of world's barytes reserves; used as weighting agent in deep oil & gas drilling muds. |
| **Limestone** | Palnadu, Nandyal, Kurnool, Kadapa, and Jaggayyapet | Raw material for cement; AP is one of the top cement-producing states in India with clusters in Macherla, Tadipatri, and Yerraguntla. |
| **Bauxite** | Galikonda, Rakthakonda, Chintapalli, and Ananthagiri hills (ASR district) | High-grade Gibbsite bauxite ore; raw material for aluminium extraction; environmental concerns prevent mining in Agency tracts. |
| **Mica** | Gudur, Sydapuram, and Rapur (Nellore district) | Green and ruby mica; superior electrical insulation and thermal resistance; Nellore mica belt is one of India's three major mica belts. |
| **Beach Sand Minerals** | Srikakulam and Visakhapatnam coastal placers (Bhavanapadu, Kalingapatnam) | Heavy minerals: **Ilmenite, Rutile, Zircon, Garnet, and Monazite** (source of radioactive Thorium and Rare Earth Elements). |
| **Uranium** | **Tummalapalle** (Vemula Mandal, YSR Kadapa district) | Discovered by Atomic Minerals Directorate; estimated among the world's largest single reserves of Uranium ore. |

### 5.2 Industrial Infrastructure & Manufacturing Clusters
- **Visakhapatnam Steel Plant (RINL)**:
  - India's premier shore-based integrated steel plant located at Gajuwaka, Visakhapatnam.
  - Born out of the historic mass struggle **"Visakha Ukku, Andhrula Hakku"** led by T. Amrutha Rao in 1966.
- **Sri City (Tirupati District)**:
  - Integrated Business City and multi-product SEZ adjacent to Chennai on NH-16.
  - Hosts over 200 global companies from 28 nations (Foxconn, Isuzu, Alstom, Kellogg's, Colgate, Mondelez).
- **Automobile Hub - Sri Sathya Sai District**:
  - **Kia Motors India**: Mega manufacturing facility at Erramanchi, Penukonda Mandal ($3\\text{ lakh units}$ annual capacity).
- **Pharma & Bulk Drug Hub**:
  - **Jawaharlal Nehru Pharma City (JNPC)** at Parawada, Visakhapatnam; one of Asia's largest dedicated bulk drug manufacturing clusters.

### 5.3 Demographic Profile of Andhra Pradesh (Census 2011 & Indicators)
- **Total Population**: $4,95,77,103$ (post-bifurcation 2014), accounting for $\\approx 4.1\\%$ of India's population.
- **Population Density**: $304\\text{ persons per sq km}$ (lower than all-India density of $382$).
- **Sex Ratio**: **$997\\text{ females per 1,000 males}$** (significantly better than the national average of $943$).
- **Child Sex Ratio (0-6 years)**: $939$ (compared to national average of $919$).
- **Literacy Rate**: **$67.4\\%$** (Male literacy: $74.8\\%$, Female literacy: $60.0\\%$).
- **Urbanization**: $\\approx 29.5\\%$ of the state's population resides in urban areas.`
        }
    ]
};

async function run() {
    await saveUnitContent(2111, comprehensiveUnit4, "Comprehensive textbook-quality study eNotes covering Indian and AP Physical Geography, Monsoons, Eastern Ghats, Godavari-Krishna Basins, Irrigation Dams, Minerals, and Demography.");
}

run()
    .then(() => {
        console.log("Unit 4 expansion complete!");
        process.exit(0);
    })
    .catch(err => {
        console.error("Error expanding Unit 4:", err);
        process.exit(1);
    });
