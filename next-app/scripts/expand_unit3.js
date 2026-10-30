const { saveUnitContent, prisma } = require('./save_unit_helper');

const comprehensiveUnit3 = {
    title: "Unit 3: History of India & Indian National Movement (Focus on AP) — Comprehensive eNotes",
    subject: "APPSC General Studies & Mental Ability",
    version: "2026.2 (Comprehensive Edition)",
    headings: [
        {
            id: "u3-topic-1",
            heading: "1. Ancient & Medieval Indian History Highlights (Indus Valley to Vijayanagara Empire)",
            tag: "Ancient & Medieval • Foundation",
            readTime: "22 mins",
            keyTakeaways: [
                "Indus Valley Civilisation (IVC): Harappa (Ravi), Mohenjo-daro (Indus - Great Bath), Lothal (Dockyard), Dholavira (3-tier planning, water harvesting - UNESCO Site).",
                "Mauryan Empire: Chandragupta Maurya founded; Ashoka's Edicts in AP found at Erragudi & Rajula Mandagiri (Kurnool); Dhanyakataka (Amaravati) flourished under Mauryas & Satavahanas.",
                "Satavahana Dynasty: Simuka founded; Gautamiputra Satakarni ('Ekabrahmana', 'Trisamudratoyapitavahana'); Hala composed Gathasaptasati in Prakrit; capital at Kotilingala/Pratishthana/Dhanyakataka.",
                "Delhi Sultanate & Mughals: 5 Sultanate dynasties (Slave, Khalji, Tughlaq, Sayyid, Lodi); Akbar's Mansabdari & Sulh-i-Kul; Aurangzeb annexed Golconda in 1687.",
                "Vijayanagara Empire (1336-1646): Sangama, Saluva, Tuluva, Aravidu; Sri Krishnadevaraya (1509-1529) - 'Andhra Bhoja', authored Amuktamalyada; Battle of Talikota (Rakshasi Tangadi) in 1565."
            ],
            summary: "Comprehensive timeline covering prehistoric archaeology, Vedic society, Buddhist-Jain philosophies, imperial dynasties, and Deccan kingdoms with explicit AP linkages.",
            content: `## 1. Ancient & Medieval India with Andhra Historical Foundations

The cultural and political trajectory of India showcases an unbroken evolution of political philosophy, urban planning, administrative institutions, and artistic traditions.

### 1.1 Indus Valley Civilisation (Bronze Age: 2500 - 1750 BCE)
- **Urban Characteristics**: Grid layout (town planning with streets cutting at right angles), burnt brick architecture, sophisticated underground drainage networks, granaries, and standardized weights and measures based on multiples of 16.
- **Key Archaeological Sites & Findings**:
  - **Mohenjo-daro** (Sindh, Pakistan): The Great Bath, Great Granary, Bronze Dancing Girl, Pashupati Seal, Steatite Bearded Priest.
  - **Harappa** (Punjab, Pakistan): 6 Granaries in two rows, red sandstone male torso, cemetry R-37.
  - **Lothal** (Gujarat): Artificial dockyard connected to Bhogavo River, double burial, rice husk, bead-making factory.
  - **Dholavira** (Kutch, Gujarat): Unique tripartite division (Citadel, Middle Town, Lower Town), gigantic water reservoirs, massive inscription signboard with 10 large Indus signs.

### 1.2 Mauryas, Ashoka's Inscriptions & Andhra Connections
- **Ashoka's Inscriptions in Andhra Pradesh**:
  - **Erragudi (Jonagiri)** and **Rajula Mandagiri** in Kurnool District contain Major and Minor Rock Edicts of Ashoka, inscribed in Prakrit language using Brahmi script.
  - **Amaravati (Dhanyakataka)**: Flourished as a major Buddhist Mahachaitya site under Ashoka's reign, later enriched with magnificent limestone marble carvings under the Satavahanas.
- **Satavahanas (Andhrabhrityas)**:
  - Ruled Deccan from ~1st century BCE to 3rd century CE.
  - **Gautamiputra Satakarni** (106 - 130 CE): Nashik prashasti describes him as *Trisamudratoyapitavahana* (one whose horses drank the water of three oceans) and *Kshatriyadarpamana-mardana*.
  - **Trade & Maritime Expansion**: Issued ship-type lead and potin coins reflecting brisk maritime commerce with the Roman Empire through ports like Motupalli, Machilipatnam, and Ghantasala.

### 1.3 The Golden Age of Vijayanagara Empire (1336 - 1646 CE)
Founded by **Harihara I and Bukka Raya I** of the Sangama dynasty on the banks of Tungabhadra River in 1336 under the spiritual guidance of **Saint Vidyaranya**.

| Dynasty | Period | Key Monarchs | Major Contributions |
|---|---|---|---|
| **Sangama** | 1336 - 1485 | Harihara I, Bukka I, Deva Raya II | Consolidated Deccan control; constructed dams across Tungabhadra; extensive Persian embassies (Abdur Razzaq visited). |
| **Saluva** | 1485 - 1505 | Saluva Narasimha | Restored order, recovered coastal regions. |
| **Tuluva** | 1505 - 1570 | Vira Narasimha, **Sri Krishnadevaraya**, Achyuta Deva Raya | Peak of territorial, military, and literary zenith; Domingo Paes and Duarte Barbosa visited Hampi. |
| **Aravidu** | 1570 - 1646 | Tirumala, Venkata II | Post-Talikota revival from Penukonda (Anantapur) and Chandragiri (Tirupati). |

#### Reign of Sri Krishnadevaraya (1509 - 1529 CE)
- **Military Conquests**: Captured Udayagiri Fort (Nellore), Kondavidi (Guntur), Kondapalli (Krishna), and Simhadri (Visakhapatnam), erecting victory pillars (Jayastambhas) at Potnur.
- **Literary Splendour**:
  - Authored **Amuktamalyada** in Telugu (depicting the story of Goda Devi / Andal and Vishnuchitta) containing masterly treatises on Rajaneeti (statecraft).
  - Authored *Jambavati Kalyanam* and *Usha Parinayam* in Sanskrit.
  - Patronised **Ashtadiggajas** (Eight Literary Giants): Allasani Peddana (*Andhra Kavita Pitamaha* - *Manucharitra*), Nandi Timmana (*Parijatapaharanam*), Tenali Ramakrishna (*Panduranga Mahatmyam*), Dhurjati, Madayyagari Mallana, Ayyalaraju Ramabhadrudu, Pingali Surana, and Ramarajabhushanudu.
- **Battle of Talikota (Rakshasi Tangadi) - 1565**:
  - Combined coalition of 4 Deccan Sultanates (Bijapur, Golconda, Ahmadnagar, Bidar) defeated Aliya Rama Raya, leading to the sacking of the imperial capital Hampi.`
        },
        {
            id: "u3-topic-2",
            heading: "2. Socio-Religious Reform Movements & The 1857 Great Revolt",
            tag: "Modern History • High-Yield",
            readTime: "20 mins",
            keyTakeaways: [
                "Brahmo Samaj (1828): Founded by Raja Ram Mohan Roy ('Father of Modern Indian Renaissance'); championed Abolition of Sati Act (Regulation XVII of 1829 by Lord William Bentinck).",
                "Kandukuri Veeresalingam Pantulu (1848-1919): 'Father of Renaissance in Andhra'; organised first widow remarriage in AP on Dec 11, 1881 in Rajahmundry; authored Rajasekhara Charitra (first Telugu novel).",
                "Arya Samaj (1875): Swami Dayanand Saraswati ('Go back to Vedas', Satyarth Prakash); Shuddhi movement; opposed idol worship and rigid caste hierarchies.",
                "Jyotirao Phule (1873): Founded Satyashodhak Samaj; author of Gulamgiri; championed education of women and lower castes with wife Savitribai Phule.",
                "Revolt of 1857: Sparked at Meerut (May 10, 1857); Bahadur Shah Zafar declared Emperor; Mangal Pandey (34th NI Barrackpore); Government of India Act 1858 transferred power to British Crown."
            ],
            summary: "Comprehensive breakdown of 19th-century intellectual renaissance, social reform initiatives in India and Andhra, and the strategic contours of the 1857 uprising.",
            content: `## 2. Socio-Religious Renaissance & Anti-Colonial Awakening

The 19th-century socio-religious reform movements laid the ideological foundations of Indian nationalism by challenging orthodox rituals, untouchability, child marriage, and gender oppression.

### 2.1 Major Socio-Religious Reform Movements in India
| Organisation | Founder & Year | Headquarters / Region | Core Reforms & Radical Agendas |
|---|---|---|---|
| **Brahmo Samaj** | Raja Ram Mohan Roy (1828) | Calcutta, Bengal | Monotheism; eradication of Sati (Regulation XVII, 1829), caste rigidity, and child marriage; synthesis of Eastern and Western thought. |
| **Prarthana Samaj** | Dr. Atmaram Pandurang & M.G. Ranade (1867) | Bombay, Maharashtra | Inter-caste dining, inter-caste marriage, widow remarriage, upliftment of depressed classes. |
| **Arya Samaj** | Swami Dayanand Saraswati (1875) | Bombay / Lahore | "Go back to the Vedas"; rejected idol worship and priestly intermediaries; initiated **Shuddhi** movement; established DAV educational institutions. |
| **Ramakrishna Mission** | Swami Vivekananda (1897) | Belur Math, Bengal | "Service to man is service to God" (Jiva is Shiva); synthesized Vedanta with practical social service; represented India at Chicago Parliament of Religions (1893). |
| **Satyashodhak Samaj** | Jyotirao Govindrao Phule (1873) | Pune, Maharashtra | Liberation of Shudras and Ati-Shudras; authored *Gulamgiri*; started first schools for girls with Savitribai Phule. |

### 2.2 Renaissance in Andhra Pradesh: Pioneer Reformers
- **Kandukuri Veeresalingam Pantulu (1848 - 1919)**:
  - Regarded as the **Father of Modern Andhra Renaissance** (Gadyatikkana).
  - Established the **Rajahmundry Social Reform Association** (1878).
  - Celebrated the **first historic Hindu widow remarriage** in South India on **December 11, 1881** at Rajahmundry (Gogulapati Sreeramulu to Sitamma).
  - Founded *Vivekavardhani* monthly journal (1874) to expose administrative corruption and superstitious rituals.
  - Authored **Rajasekhara Charitra** (1878), the first original social novel in Telugu literature.
  - Constructed the **Hitakarini Samaj** (1907) in Rajahmundry, deeding his entire life's earnings and property for charitable and educational institutions.
- **Raghupathi Venkataratnam Naidu (1862 - 1939)**:
  - Knighted scholar known as *Brahmarshi*; spearhead of the Brahmo movement in Coastal Andhra.
  - Championed the abolition of the **Devadasi / Nautch system** through the Social Purity Movement.
  - Principal of PR Government College, Kakinada, opening doors to Dalit students and destitute orphans.
- **Gurajada Venkata Apparao (1862 - 1915)**:
  - Renowned playwright who championed spoken spoken colloquial Telugu (*Vyavaharika Bhasha*).
  - Authored the immortal social drama **Kanyasulkam** (1892), fiercely satirizing child marriage and bride-price.
  - Wrote the nationalistic poem *Desamunu Preminchumanna* ("Desamante matti kadoi, desamante manushuloi").

### 2.3 The Revolt of 1857: Spark, Causes & Military Dimensions
- **Trigger**: Introduction of the Enfield rifle requiring biting greased cartridges suspected of containing cow and pig tallow. On **March 29, 1857**, Sepoy **Mangal Pandey** of the 34th Bengal Native Infantry revolted at Barrackpore.
- **Outbreak**: **May 10, 1857** at Meerut; soldiers marched to Delhi and proclaimed Mughal Emperor **Bahadur Shah II (Zafar)** as *Shahenshah-e-Hindustan*.
- **Major Battlefronts & Leadership**:
  - **Delhi**: General Bakht Khan / Bahadur Shah Zafar.
  - **Kanpur**: Nana Saheb (Dhondu Pant) and Tatya Tope.
  - **Lucknow**: Begum Hazrat Mahal and Birjis Qadr.
  - **Jhansi**: Rani Lakshmibai ("Khoob ladi mardani woh toh Jhansi wali rani thi").
  - **Bihar (Arrah)**: Kunwar Singh (80-year-old Zamindar of Jagdishpur).
  - **Faizabad**: Maulvi Ahmadullah.
- **Administrative Aftermath**: **Government of India Act 1858** abolished East India Company rule; power transferred directly to the British Crown, creating the office of the Secretary of State for India and designating the Governor-General as **Viceroy** (Lord Canning became 1st Viceroy).`
        },
        {
            id: "u3-topic-3",
            heading: "3. Indian National Movement: Moderate, Extremist & Gandhian Eras (1885-1947)",
            tag: "Freedom Struggle • Core",
            readTime: "22 mins",
            keyTakeaways: [
                "Indian National Congress (INC): Founded Dec 28, 1885 at Bombay by A.O. Hume; W.C. Bonnerjee was 1st President (72 delegates).",
                "Moderates (1885-1905) vs Extremists (1905-1919): Dadabhai Naoroji ('Drain of Wealth', Poverty and Un-British Rule in India); Lal-Bal-Pal and Aurobindo Ghosh championed Swaraj, Swadeshi, Boycott, National Education.",
                "Surat Split (1907) & Lucknow Pact (1916): Surat session split INC; Lucknow session (A.C. Majumdar) united Moderates and Extremists, and INC signed joint pact with Muslim League.",
                "Gandhian Mass Movements: Non-Cooperation Movement (1920-1922, halted after Chauri Chaura), Civil Disobedience Movement (1930 - Dandi March), Quit India Movement (August 1942 - 'Do or Die').",
                "Constitutional Evolution: Morley-Minto 1909 (Separate Electorates), Montagu-Chelmsford 1919 (Diarchy in Provinces), Government of India Act 1935 (Provincial Autonomy & All-India Federation)."
            ],
            summary: "Comprehensive timeline of the national freedom struggle detailing ideological phases, Gandhian satyagraha strategies, revolutionary groups, and milestone constitutional enactments.",
            content: `## 3. The Indian National Movement (1885 - 1947)

The struggle for Indian independence developed across three distinct, interconnected phases: the Moderate Phase of constitutional prayer, the Extremist / Militant Nationalist Phase of assertive resistance, and the Gandhian Era of mass nationwide satyagraha.

### 3.1 Three Phases of National Movement
| Phase | Duration | Key Leaders | Ideology & Action Strategies |
|---|---|---|---|
| **Moderate Era** | 1885 - 1905 | Dadabhai Naoroji, Gopal Krishna Gokhale, Pherozeshah Mehta, Surendranath Banerjee | Constitutional agitation, petitions, resolutions, speeches; firm faith in British sense of justice; exposed economic drain. |
| **Extremist / Assertive Era** | 1905 - 1919 | Bal Gangadhar Tilak, Bipin Chandra Pal, Lala Lajpat Rai (Lal-Bal-Pal), Aurobindo Ghosh | Swaraj as a birthright; Swadeshi, Boycott of foreign goods, National Education, and Passive Resistance; mass mobilisation. |
| **Gandhian Era** | 1919 - 1947 | Mahatma Gandhi, Jawaharlal Nehru, Sardar Patel, Subhas Chandra Bose, Maulana Azad | Satyagraha (Truth-force), Ahimsa (Non-violence), mass non-cooperation, breaking unjust colonial laws, complete civil disobedience. |

### 3.2 Partition of Bengal (1905) & Swadeshi Movement
- **Decision**: Partition announced by Viceroy **Lord Curzon** on July 20, 1905 and took effect on **October 16, 1905**, dividing Bengal into Hindu-majority West Bengal and Muslim-majority East Bengal & Assam.
- **National Response**: October 16 observed as a Day of Mourning, fasts, and *Raksha Bandhan* (tying rakhis as symbol of brotherhood). Rabindranath Tagore composed *Amar Shonar Bangla*.
- **The Four-Fold Strategy**: Swadeshi (indigenous industry), Boycott of foreign textiles and goods, National Education (National Council of Education established 1906), and Swaraj.

### 3.3 Major Gandhian Mass Movements
1. **Non-Cooperation Movement (1920 - 1922)**:
   - Approved at the Special Calcutta Session (Sept 1920) and ratified at Nagpur Session (Dec 1920) under C. Vijayaraghavachariar.
   - Surrender of titles (Gandhi returned *Kaisar-i-Hind* medal), boycott of government schools, law courts, foreign cloth, and legislative councils.
   - **Abrupt Withdrawal**: Withdrawn by Gandhi following the violent **Chauri Chaura incident** (Gorakhpur, UP) on **February 4, 1922**, where an agitated crowd burnt a police station killing 22 policemen.
2. **Civil Disobedience Movement (1930 - 1934)**:
   - Initiated after the declaration of *Purna Swaraj* (Complete Independence) at the Lahore Congress (1929) under Jawaharlal Nehru.
   - **Salt Satyagraha (Dandi March)**: Gandhi marched with 78 chosen satyagrahis from Sabarmati Ashram to Dandi ($386\\text{ km}$) from **March 12 to April 6, 1930**, breaking the salt tax laws by picking up a fistful of natural salt.
   - **Gandhi-Irwin Pact (March 5, 1931)**: Suspended CDM; Gandhi agreed to attend the Second Round Table Conference in London.
3. **Quit India Movement (August 1942)**:
   - Launched on **August 8, 1942** at the Gowalia Tank Maidan (August Kranti Maidan), Bombay.
   - Gandhi gave the clarion call: **"Do or Die" (Karo ya Maro)**.
   - Top leaders arrested on the morning of August 9 under *Operation Zero Hour*; spontaneous underground movement led by Aruna Asaf Ali, Ram Manohar Lohia, Jayaprakash Narayan, and Usha Mehta (Congress Secret Radio).`
        },
        {
            id: "u3-topic-4",
            heading: "4. Freedom Struggle in Andhra Pradesh (Alluri, Rampa, Chirala-Perala, Palnadu)",
            tag: "AP Special • High-Yield",
            readTime: "22 mins",
            keyTakeaways: [
                "Vandemataram Movement in AP: Bipin Chandra Pal toured Coastal Andhra in April 1907; Rajahmundry College incident involving Principal Mark Hunter and student leader Gadicherla Harisarvottama Rao.",
                "Alluri Sitarama Raju (1897-1924): Led the historic Rampa Rebellion (1922-1924) against Madras Forest Act 1882; raided Chintapalli, Krishnadevipeta, Rampachodavaram police stations; captured and martyred on May 7, 1924.",
                "Chirala-Perala Struggle (1921): Led by Duggirala Gopalakrishnayya ('Andhra Ratna'); 15,000 residents evacuated town to establish Ramnagar rather than pay municipal taxes.",
                "Palnadu Forest Satyagraha (1921): Defiance of grazing taxes (Pullari); hero Kanneganti Hanumanthu attained martyrdom in police firing at Minchalapadu.",
                "Pedanandipadu No-Tax Campaign (1922): Organised by Parvataneni Veerayya Chowdary; non-payment of land revenue so absolute that colonial revenue machinery ground to a complete standstill."
            ],
            summary: "Comprehensive and exhaustive chronicle of patriotic uprisings in Andhra, tribal resistance against oppressive forestry laws, and innovative municipal no-tax campaigns.",
            content: `## 4. The Freedom Struggle in Andhra Pradesh

Andhra Pradesh stood at the forefront of the national struggle, creating indigenous satyagraha strategies such as total municipal evacuation and tribal guerrilla warfare.

### 4.1 Vandemataram & Swadeshi Movement in Andhra (1905 - 1911)
- **Bipin Chandra Pal's Tour (April 1907)**:
  - Toured Vizag, Kakinada, Rajahmundry, Vijayawada, and Machilipatnam, delivering fiery nationalist lectures on Swadeshi and Swaraj.
  - Organised by **Mutnuri Krishna Rao** (Editor of *Krishna Patrika*, founded 1902).
- **Rajahmundry College Incident**:
  - Principal **Mark Hunter** barred students from wearing Vandemataram badges and shouting slogans.
  - **Gadicherla Harisarvottama Rao** and fellow students defied the diktat; expelled from college and debarred from government jobs. Harisarvottama Rao authored the seditious article *Vipareeta Buddhi* in *Telugu Swarajya*, leading to imprisonment.
- **National Educational Institutions**:
  - **Andhra Jateeya Kalasala** founded at Machilipatnam in 1910 by Kopalle Hanumantha Rao and Bhogaraju Pattabhi Sitaramayya to impart vocational education.

### 4.2 Alluri Sitarama Raju & The Historic Rampa Rebellion (1922 - 1924)
- **Root Causes**:
  - The draconian **Madras Forest Act, 1882** severely restricted the customary rights of Koya and Konda Dora tribals in the Agency tracts of Visakhapatnam and Godavari districts.
  - Ban on traditional **Podu** (shifting) cultivation.
  - Exploitation and forced unpaid labor (*Vetti*) for road construction by British Tahsildar **Sebastian**.
- **The Guerrilla Campaign**:
  - **Alluri Sitarama Raju** unified the tribes and launched armed guerrilla warfare in August 1922 alongside tribal lieutenants **Gam Mallu Dora** and **Gam Gantam Dora**.
  - **Police Station Raids**: Attacked Chintapalli (Aug 22, 1922), Krishnadevipeta, Rajavommangi, Addateegala, Rampachodavaram, and Annavaram, capturing arms and ammunition while signing registers with advance notices.
  - Defeated British forces commanded by British officers Scott-Coward and Hailey at Onjeri ghats.
- **Martyrdom**:
  - The British deployed the Malabar Special Police and Assam Rifles under **Major Goodall** and Rutherford.
  - Raju was apprehended near Mampa and shot dead on **May 7, 1924** at Koyyuru. His tomb is located at **Krishnadevipeta** (K.D. Peta). Known reverently as *Manyam Veerudu* (Hero of the Jungles).

### 4.3 Unique Civil Disobedience & No-Tax Campaigns in AP
| Movement / Campaign | Year & Location | Key Leaders | Distinct Strategy & Outcome |
|---|---|---|---|
| **Chirala-Perala Struggle** | 1921 (Guntur district) | **Duggirala Gopalakrishnayya** (*Andhra Ratna*) | Resisted conversion of union into municipality incurring heavy taxes; orchestrated mass exodus of entire town population (15,000 citizens) to settlement called **Ramnagar** for 11 months; volunteer force called *Ramadandu*. |
| **Palnadu Forest Satyagraha** | 1921 (Palnadu, Guntur) | **Kanneganti Hanumanthu**, Unnava Lakshminarayana | Defied oppressive forest grazing taxes (*Pullari*); sent cattle into reserve forests without permits; Kanneganti Hanumanthu martyred in police firing at Minchalapadu. |
| **Pedanandipadu No-Tax Campaign** | 1922 (Bapatla taluk) | **Parvataneni Veerayya Chowdary** | Total non-payment of agricultural land revenue; village officers (Karnams and Reddys) resigned *en masse*; colonial administration described it as "verging on complete parallel government". |

### 4.4 Prominent Freedom Fighters of Andhra
- **Pingali Venkayya**: Designed the initial layout of the **Indian National Tricolour** (with red and green bands representing Hindus and Muslims; Gandhi later added white band and spinning charkha), presented to Mahatma Gandhi at the historic **Bezwada (Vijayawada) AICC Session in March 1921**.
- **Tanguturi Prakasam Pantulu**: Known as **Andhra Kesari** (Lion of Andhra); dared British police to shoot him by baring his chest during anti-Simon Commission demonstrations in Madras in 1928; first Chief Minister of Andhra State in 1953.
- **Bhogaraju Pattabhi Sitaramayya**: Founder of **Andhra Bank** (1923, Machilipatnam); official historian of the Indian National Congress; contested for INC Presidency in 1939 against Netaji Subhas Chandra Bose.`
        },
        {
            id: "u3-topic-5",
            heading: "5. Formation of Andhra State & Linguistic Reorganisation (1953 & 1956)",
            tag: "Post-Independence AP • Core",
            readTime: "20 mins",
            keyTakeaways: [
                "Andhra Mahasabha: First session held at Bapatla in 1913 under Bayya Narasimheswara Sarma, demanding separate Andhra province for Telugu speakers.",
                "Potti Sreeramulu's Supreme Sacrifice: Undertook fast-unto-death in Madras beginning Oct 19, 1952; attained martyrdom on Dec 15, 1952 (after 58 days of fasting), forcing PM Nehru to announce Andhra State.",
                "Formation of Andhra State (Oct 1, 1953): First linguistic state carved out of Madras Presidency; Capital at Kurnool, High Court at Guntur; Tanguturi Prakasam Pantulu was 1st CM, C.M. Trivedi 1st Governor.",
                "Gentlemen's Agreement (Feb 20, 1956): Signed at Hyderabad House, Delhi between Andhra and Telangana leaders containing 14 safeguards to facilitate merger.",
                "States Reorganisation Commission (Fazal Ali Commission): Appointed Dec 1953 (Fazal Ali, K.M. Panikkar, H.N. Kunzru); led to Andhra Pradesh creation on Nov 1, 1956 with Hyderabad as capital."
            ],
            summary: "Comprehensive study of the Andhra movement, the martyrdom of Amarajeevi Potti Sreeramulu, the Gentlemen's Agreement safeguards, and the statutory formation of Andhra Pradesh.",
            content: `## 5. The Andhra Movement & Emergence of Andhra Pradesh

The quest of Telugu-speaking people for political self-determination pioneered the principle of linguistic state reorganization across the Indian Union.

### 5.1 The Andhra Movement & Early Commissions
- **First Andhra Conference (Bapatla, 1913)**: Chaired by **Bayya Narasimheswara Sarma**, resolved that Telugu-speaking districts of Madras Presidency should be constituted into a distinct administrative unit.
- **Dhar Commission (June 1948)**:
  - Appointed by Constituent Assembly President Dr. Rajendra Prasad, headed by **Justice S.K. Dhar**.
  - Recommended reorganization on administrative convenience, financial viability, and geographical contiguity, advising against language as the sole criterion.
- **JVP Committee (December 1948)**:
  - Members: **J**awaharlal Nehru, **V**allabhbhai Patel, and **P**attabhi Sitaramayya.
  - Formally recognized the legitimacy of the Andhra demand for a separate state, provided the Telugu leaders relinquished claims over **Madras City** (Chennai).

### 5.2 Martyrdom of Amarajeevi Potti Sreeramulu
- **The Fast**: To protest central indecision and ensure the implementation of the Andhra state demand, **Potti Sreeramulu** commenced an indefinite fast-unto-death on **October 19, 1952** at the residence of Bulusu Sambamurti in Madras.
- **Martyrdom**: After **58 days** of continuous fasting without food or medical intervention, Sreeramulu breathed his last on **December 15, 1952**.
- **Aftermath**: Widespread public agitation and civil defiance erupted across Coastal Andhra and Rayalaseema. Prime Minister Jawaharlal Nehru announced in the Lok Sabha on **December 19, 1952** that an Andhra State would be formed immediately.
- **Justice Wanchoo Committee**: Appointed to resolve financial, capital, and administrative boundaries.

### 5.3 Formation of Andhra State (October 1, 1953)
- Carved out of 11 Telugu-speaking districts of composite Madras State.
- **Inauguration**: Formally inaugurated on **October 1, 1953** by Prime Minister Jawaharlal Nehru.
- **Administrative Setup**:
  - **Capital**: **Kurnool** (under the terms of the historic **Sri Bagh Pact of 1937** between Coastal Andhra and Rayalaseema leaders).
  - **High Court**: Established at **Guntur** (inaugurated in 1954).
  - **First Chief Minister**: **Tanguturi Prakasam Pantulu**.
  - **First Governor**: **Chandulal Madhavlal Trivedi**.
  - **First Speaker**: Nallapati Venkataramaiah.

### 5.4 Gentlemen's Agreement & Unified Andhra Pradesh (1956)
- **States Reorganisation Commission (SRC - Fazal Ali Commission)**:
  - Appointed in December 1953; submitted report in 1955. Members: **Fazal Ali** (Chairman), **K.M. Panikkar**, and **H.N. Kunzru**.
- **Gentlemen's Agreement (February 20, 1956)**:
  - Signed at Hyderabad House, New Delhi between 4 Andhra leaders (B. Gopala Reddy, N. Sanjiva Reddy, G. Latchanna, A. Satyanarayana Raju) and 4 Telangana leaders (B. Ramakrishna Rao, K.V. Ranga Reddy, M. Channa Reddy, J.V. Narsing Rao).
  - Included 14 key safeguards: Telangana Regional Committee, proportional expenditure, educational and employment reservations (Mulki rules), and convention that if Chief Minister was from Andhra, Deputy CM would be from Telangana (or vice-versa).
- **Creation of Andhra Pradesh (November 1, 1956)**:
  - Merged Andhra State with the 9 Telugu-speaking districts of the erstwhile Hyderabad State.
  - **Capital**: **Hyderabad**.
  - **First Chief Minister**: **Neelam Sanjiva Reddy**.
  - **First Governor**: **C.M. Trivedi**.`
        }
    ]
};

async function run() {
    await saveUnitContent(2110, comprehensiveUnit3, "Comprehensive textbook-quality study eNotes covering Ancient, Medieval, Modern Indian History, Andhra Freedom Struggle, Alluri Sitarama Raju, and Formation of Andhra Pradesh.");
}

run()
    .then(() => {
        console.log("Unit 3 expansion complete!");
        process.exit(0);
    })
    .catch(err => {
        console.error("Error expanding Unit 3:", err);
        process.exit(1);
    });
