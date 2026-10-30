const { saveUnitContent, prisma } = require('./save_unit_helper');

const comprehensiveUnit5 = {
    title: "Unit 5: Indian Polity, Governance, Public Policy & e-Governance — Comprehensive eNotes",
    subject: "APPSC General Studies & Mental Ability",
    version: "2026.2 (Comprehensive Edition)",
    headings: [
        {
            id: "u5-topic-1",
            heading: "1. Constitutional Foundations, Preamble & Fundamental Rights/Duties",
            tag: "Constitutional Law • Core",
            readTime: "22 mins",
            keyTakeaways: [
                "Constituent Assembly: Adopted Constitution on Nov 26, 1949 (Constitution Day); came into force Jan 26, 1950; Dr. B.R. Ambedkar was Chairman of Drafting Committee.",
                "Preamble: Declares India a 'Sovereign Socialist Secular Democratic Republic'; 42nd Amendment 1976 added 'Socialist', 'Secular', and 'Integrity'; Preamble held part of Constitution in Kesavananda Bharati (1973).",
                "Fundamental Rights (Part III, Arts 12-35): Enforceable by courts (Justiciable); Magna Carta of India; 6 broad categories (Equality, Freedom, Against Exploitation, Religion, Cultural/Educational, Remedies).",
                "Writs (Arts 32 & 226): Habeas Corpus, Mandamus, Prohibition, Certiorari, Quo-Warranto; Art 32 called 'Heart and Soul of the Constitution' by Dr. Ambedkar.",
                "DPSPs (Part IV, Arts 36-51) & Fundamental Duties (Part IV-A, Art 51A): DPSPs borrowed from Ireland (non-justiciable moral obligations); 11 Fundamental Duties recommended by Swaran Singh Committee (added by 42nd & 86th Amendments)."
            ],
            summary: "Comprehensive constitutional analysis of fundamental rights, judicial enforceability, constitutional amendments, directive principles, and basic structure jurisprudence.",
            content: `## 1. Constitutional Philosophy, Fundamental Rights & Duties

The Constitution of India is the supreme law of the land, providing a robust legal framework that balances individual liberty with state sovereignty and social welfare.

### 1.1 Evolution and Salient Features of the Indian Constitution
- **Framing Timeline**: Constituent Assembly took **2 years, 11 months, and 18 days** to draft the Constitution.
- **Key Functionaries**:
  - Temporary Chairman: Dr. Sachchidananda Sinha (Dec 9, 1946).
  - Permanent President: Dr. Rajendra Prasad (Dec 11, 1946).
  - Drafting Committee Chairman: **Dr. B.R. Ambedkar** (7 members).
  - Constitutional Advisor: Sir B.N. Rau.
- **Borrowed Features Matrix**:
  - **British Constitution**: Parliamentary form, Rule of Law, Single Citizenship, Legislative procedure, Cabinet system, Prerogative Writs.
  - **US Constitution**: Fundamental Rights, Judicial Review, Independence of Judiciary, Impeachment of President, Removal of SC/HC judges.
  - **Irish Constitution**: Directive Principles of State Policy (DPSP), Nomination of Rajya Sabha members, Method of Presidential election.
  - **Australian Constitution**: Concurrent List, Freedom of Trade and Commerce, Joint sitting of both Houses of Parliament (Article 108).
  - **Government of India Act, 1935**: Federal scheme, Office of Governor, Judiciary, Public Service Commissions, Emergency provisions.

### 1.2 Fundamental Rights (Articles 12 - 35) & The Five Writs
Fundamental Rights are enforceable against the State (Article 12) and are guaranteed under Part III:
1. **Right to Equality (Articles 14 - 18)**:
   - Art 14: Equality before law and equal protection of laws.
   - Art 15: Prohibition of discrimination on grounds of religion, race, caste, sex, or place of birth.
   - Art 16: Equality of opportunity in public employment.
   - Art 17: **Abolition of Untouchability** (absolute right).
   - Art 18: Abolition of titles (except military and academic).
2. **Right to Freedom (Articles 19 - 22)**:
   - Art 19 guarantees 6 democratic freedoms: Speech & Expression, Assembly, Association, Movement, Residence, and Profession.
   - Art 21: **Protection of Life and Personal Liberty** (expanded in *Maneka Gandhi (1978)* to include right to clean environment, privacy, dignity, and livelihood).
   - Art 21A: Right to Free and Compulsory Education (6-14 years), inserted by the **86th Amendment Act, 2002**.
3. **Right against Exploitation (Articles 23 - 24)**:
   - Art 23: Prohibition of human trafficking and *begar* (forced labor).
   - Art 24: Prohibition of employment of children below 14 years in hazardous industries.
4. **Right to Freedom of Religion (Articles 25 - 28)**.
5. **Cultural and Educational Rights (Articles 29 - 30)**: Minority rights.
6. **Right to Constitutional Remedies (Article 32)**:
   - Empowers the Supreme Court to issue **Writs**:
     - **Habeas Corpus**: "To have the body of"; safeguards against illegal detention.
     - **Mandamus**: "We command"; directs public officials/bodies to perform mandatory public duties.
     - **Prohibition**: Issued by superior court to inferior court/tribunal preventing them from exceeding jurisdiction.
     - **Certiorari**: "To be certified"; quashes orders issued by lower courts without jurisdiction or violating natural justice.
     - **Quo-Warranto**: "By what warrant/authority"; challenges unauthorized usurpation of a public office.

### 1.3 The Basic Structure Doctrine
Formulated in the historic 13-judge bench ruling in **Kesavananda Bharati v. State of Kerala (1973)**:
- Parliament has extensive amending powers under **Article 368**, but it **cannot alter, destroy, or abrogate the 'Basic Structure'** of the Constitution.
- Basic Structure features include: Supremacy of the Constitution, Republican and Democratic form of government, Secular character, Separation of Powers, Federalism, Judicial Review, and Free & Fair Elections.`
        },
        {
            id: "u5-topic-2",
            heading: "2. Union & State Executive and Legislature (President, Governor, Parliament)",
            tag: "Executive & Legislature • Core",
            readTime: "22 mins",
            keyTakeaways: [
                "President of India (Arts 52-62): Head of State; elected by Electoral College (elected members of Lok Sabha, Rajya Sabha, and State Legislative Assemblies); Art 72 pardoning power.",
                "Governor (Arts 153-162): Appointed by the President; dual role as constitutional head of state and agent of the Union; Art 161 pardoning power; Art 200 bill reservation power.",
                "Ordinance-Making Power: President under Art 123; Governor under Art 213; valid for max 6 weeks from reassembly of legislature; cannot override fundamental rights.",
                "Parliament & State Legislature: Lok Sabha (max 550), Rajya Sabha (max 250); Andhra Pradesh has a bicameral legislature (Assembly: 175 seats, Legislative Council: 58 seats).",
                "Financial Legislation: Money Bill (Art 110) introduced only in Lok Sabha with prior Presidential recommendation; Rajya Sabha cannot reject or amend, can only delay for 14 days."
            ],
            summary: "Comprehensive comparative analysis of executive powers, legislative procedures, money bill workflows, gubernatorial discretion, and bicameral mechanics in AP.",
            content: `## 2. Union & State Executive and Legislative Machinery

The Indian Constitution establishes a Westminster parliamentary system at both the Union and State levels, where the nominal executive acts on the aid and advice of the council of ministers.

### 2.1 The President vs. The Governor: Comparative Constitutional Matrix
| Constitutional Parameter | The President of India (Union) | The Governor (State) |
|---|---|---|
| **Constitutional Articles** | Articles 52 to 78 (Part V) | Articles 153 to 167 (Part VI) |
| **Appointment / Election** | Indirectly elected by an **Electoral College** (elected MPs of LS/RS + elected MLAs of States and UTs of Delhi/Puducherry/J&K). | Appointed directly by the **President of India** under warrant; holds office during the *pleasure of the President*. |
| **Aid and Advice** | Bound by the aid and advice of the Union Council of Ministers headed by the Prime Minister (**Article 74** as per 42nd/44th Amendments). | Bound by Council of Ministers headed by Chief Minister (**Article 163**), but possesses **constitutional discretion** (e.g., reserving bills under Art 200). |
| **Pardoning Powers** | **Article 72**: Can pardon, reprieve, respite, or remit punishment in all cases including **Court Martial** and **Death Sentences**. | **Article 161**: Can grant pardon/commutation, but **cannot pardon death sentences** (can only commute/suspend) or intervene in Court Martial. |
| **Ordinance Power** | **Article 123**: Promulgated when either House is not in session; must be approved within 6 weeks of reassembly. | **Article 213**: Promulgated when State Legislature is not in session; ceases after 6 weeks from commencement of session. |

### 2.2 Legislative Procedure & The Anatomy of a Money Bill
- **Definition of Money Bill (Article 110)**:
  - Deals strictly with imposition, abolition, remission, alteration, or regulation of any tax; borrowing of money; custody of the Consolidated Fund of India.
  - The decision of the **Speaker of the Lok Sabha** on whether a bill is a Money Bill is final and beyond judicial question.
- **Enactment Trajectory**:
  - Introduced **only in the Lok Sabha** with the prior recommendation of the President.
  - Transmitted to the Rajya Sabha for its recommendations.
  - The Rajya Sabha **cannot amend or reject** a Money Bill; it must return it within **14 days**. If not returned, the bill is deemed passed by both Houses.
  - There is **no provision for a Joint Sitting** (Article 108) for a Money Bill or a Constitutional Amendment Bill (Article 368).

### 2.3 Andhra Pradesh State Legislature
- **Bicameral Structure**: Andhra Pradesh is one of 6 states with a bicameral legislature (along with UP, Bihar, Maharashtra, Karnataka, Telangana).
  - **Legislative Assembly (Vidhan Sabha)**: **175 elected members** ($29\\text{ SC seats}, 7\\text{ ST seats}$).
  - **Legislative Council (Vidhan Parishad)**: **58 members** (Created originally in 1958, abolished in 1985, revived in 2007 under Article 169).
  - **Composition of Council**: $1/3$ elected by MLAs, $1/3$ by local authorities, $1/12$ by graduates, $1/12$ by teachers, and $1/6$ nominated by the Governor for excellence in literature, science, art, cooperative movement, and social service.`
        },
        {
            id: "u5-topic-3",
            heading: "3. The Indian Judiciary & Constitutional / Statutory Watchdogs",
            tag: "Judiciary & Watchdogs • Core",
            readTime: "22 mins",
            keyTakeaways: [
                "Supreme Court of India (Arts 124-147): Highest judicial court; sanctioned strength 34 judges (including CJI); Collegium system handles appointments; Art 142 complete justice power.",
                "Jurisdictions: Original (Art 131 - federal disputes), Writ (Art 32), Appellate (Arts 132-136), Advisory (Art 143 - Presidential references).",
                "Election Commission of India (Art 324): 3-member body (CEC and 2 ECs); handles elections to Parliament, State Legislatures, and offices of President & Vice-President.",
                "Comptroller & Auditor General (CAG - Arts 148-151): Guardian of the public purse; audits Consolidated Fund of India and States; submits 3 audit reports to PAC (Public Accounts Committee).",
                "Finance Commission (Art 280): Quinquennial body; recommends vertical sharing of central taxes with states and horizontal distribution principles."
            ],
            summary: "Comprehensive breakdown of the integrated judicial hierarchy, collegium mechanism, judicial review standards, and constitutional oversight institutions.",
            content: `## 3. The Judicial System & Independent Constitutional Watchdogs

The Indian Constitution guarantees an integrated, independent judiciary and establishes specialized institutional watchdogs to ensure accountability, free elections, and fiscal integrity.

### 3.1 Supreme Court of India: Structure & Jurisdictions
- **Composition**: Chief Justice of India (CJI) and up to 33 other judges (Total: **34 judges**) appointed by the President under **Article 124(2)**.
- **The Collegium System**:
  - Evolved through the *Three Judges Cases* (1982, 1993, 1998).
  - CJI + 4 senior-most Supreme Court judges recommend judicial appointments and transfers.
  - The National Judicial Appointments Commission (NJAC - 99th Amendment) was struck down in 2015 as violating judicial independence.
- **Jurisdictions**:
  1. **Original Jurisdiction (Article 131)**: Exclusive jurisdiction in federal disputes: Centre vs. One or more States; Centre and State(s) vs. State(s); State vs. State.
  2. **Writ Jurisdiction (Article 32)**: Enforcing fundamental rights.
  3. **Appellate Jurisdiction (Articles 132 - 136)**: Civil, criminal, and constitutional appeals; **Article 136** provides Special Leave Petitions (SLP).
  4. **Advisory Jurisdiction (Article 143)**: President can refer legal questions of public importance to the Supreme Court.
  5. **Curative Petition & Complete Justice (Article 142)**: Empowers SC to pass any decree necessary for doing "complete justice" in any cause or matter.

### 3.2 Key Independent Constitutional Bodies
| Constitutional Body | Constitutional Article | Composition & Term | Primary Mandate & Removal Safeguards |
|---|---|---|---|
| **Election Commission of India (ECI)** | **Article 324** | Chief Election Commissioner (CEC) + 2 Election Commissioners (6 yrs or 65 yrs age). | Superintendence, direction, and control of elections to Parliament, State Legislatures, President, and VP. CEC can be removed only like an SC Judge. |
| **Comptroller & Auditor General (CAG)** | **Articles 148 - 151** | Single-member authority (6 yrs or 65 yrs age). | "Guardian of the Public Purse"; audits accounts of Union and States. Submits reports to President/Governor, examined by the **Public Accounts Committee (PAC)**. |
| **Union Public Service Commission (UPSC)** | **Articles 315 - 323** | Chairman + members appointed by President (6 yrs or 65 yrs). | Central recruiting agency; conducts civil services exams; advises on disciplinary matters. |
| **Finance Commission of India** | **Article 280** | Chairman + 4 other members appointed every 5 years by President. | Recommends tax devolution between Centre and States (Vertical Devolution) and inter-se allocation among States (Horizontal Devolution). |

### 3.3 Statutory & Executive Watchdogs
- **NITI Aayog (National Institution for Transforming India)**:
  - Formed on **January 1, 2015** replacing the Planning Commission.
  - Think-tank fostering **Cooperative Federalism** and Competitive Federalism.
  - **Governing Council**: Chaired by the Prime Minister; comprises all State Chief Ministers and Lt. Governors of UTs.
- **Lokpal and Lokayuktas Act, 2013**: Anti-corruption ombudsman established to inquire into allegations of corruption against public functionaries, including the Prime Minister (with specified safeguards) and Union Ministers.
- **Central Vigilance Commission (CVC)**: Statutory body created under CVC Act 2003 on recommendations of the Santhanam Committee (1964) for preventing governmental corruption.`
        },
        {
            id: "u5-topic-4",
            heading: "4. Federal Relations, Inter-State Disputes & Emergency Provisions",
            tag: "Federalism & Emergencies • High-Yield",
            readTime: "20 mins",
            keyTakeaways: [
                "Seventh Schedule: Three Legislative Lists — Union List (100 items), State List (61 items), Concurrent List (52 items); Residuary powers reside with the Union (Art 248).",
                "Federal Commissions: Sarkaria Commission (1983-1988 - recommended Art 356 as 'last resort', Inter-State Council setup); M.M. Punchhi Commission (2007-2010).",
                "Inter-State Council (Art 263): Chaired by PM; includes all CMs and 6 Union Cabinet ministers; promotes cooperative policy coordination.",
                "Inter-State River Water Disputes (Art 262): Parliament enacted Inter-State River Water Disputes Act 1956; bars jurisdiction of Supreme Court over tribunal awards (KWDT, GWDT).",
                "Emergency Provisions (Part XVIII): National Emergency (Art 352 - war, external aggression, armed rebellion); President's Rule (Art 356 - failure of constitutional machinery in state); Financial Emergency (Art 360)."
            ],
            summary: "Comprehensive guide to legislative, administrative, and financial federal relations, river dispute mechanisms, and the operation of Emergency powers.",
            content: `## 4. Indian Federalism & Emergency Governance

The Indian federal system is described by constitutional jurists as **"Quasi-Federal"** (K.C. Wheare) or **"Federation with a Centralising Tendency"** (Ivor Jennings), exhibiting strong unitarian features in times of national crisis.

### 4.1 Legislative & Financial Relations (Articles 245 - 293)
- **Distribution of Legislative Subjects (Seventh Schedule)**:
  - **Union List (List I)**: 100 items (Defence, Foreign Affairs, Atomic Energy, Banking, Railways, Airways, Currency, Inter-State Trade). Union Parliament has exclusive power.
  - **State List (List II)**: 61 items (Public Order, Police, Public Health, Sanitation, Agriculture, Prisons, Local Government). State Legislatures have exclusive power under normal conditions.
  - **Concurrent List (List III)**: 52 items (Criminal Law, Marriage & Divorce, Civil Procedure, Forests, Education, Economic & Social Planning). Both Parliament and States can legislate; in case of conflict, **Central law prevails** (Article 254).
- **Parliamentary Legislation in the State Field**:
  - Under **Article 249**: Rajya Sabha passes a resolution supported by $2/3$ members present and voting in national interest.
  - Under **Article 250**: During the operation of a National Emergency.
  - Under **Article 252**: When legislatures of two or more States request Parliament by resolution.
  - Under **Article 253**: To give effect to international treaties, conventions, or agreements.

### 4.2 Inter-State River Water Disputes (Article 262)
- Empowers Parliament to provide by law for the adjudication of any dispute or complaint with respect to the use, distribution, or control of the waters of any inter-state river or river valley.
- **Inter-State River Water Disputes Act, 1956**:
  - Excludes the jurisdiction of the Supreme Court and all other courts over river water tribunal proceedings and awards.
  - **Krishna Water Disputes Tribunal (KWDT)**:
    - KWDT-I (Bachawat Tribunal - 1976): Allocated 800 TMC to Andhra Pradesh, 700 TMC to Karnataka, 560 TMC to Maharashtra.
    - KWDT-II (Brijesh Kumar Tribunal - 2010): Adjudicated surplus flows; sub judice regarding allocation between AP and Telangana post-bifurcation.
  - **Godavari Water Disputes Tribunal (GWDT - 1980)**: Sanctioned the Polavaram Dam FRL and Godavari-Krishna diversion.

### 4.3 Emergency Provisions (Articles 352 - 360)
| Type of Emergency | Constitutional Article | Grounds for Proclamation | Approval & Majority Required | Effect on Federalism & Fundamental Rights |
|---|---|---|---|---|
| **National Emergency** | **Article 352** | War, External Aggression, or **Armed Rebellion** (word inserted by 44th Amendment replacing "internal disturbance"). | Approved within **1 month** by both Houses by **Special Majority** ($2/3$ present & voting + absolute majority). | Centre assumes unitary control over States; Art 19 suspended automatically under Art 358 during war/aggression; **Articles 20 and 21 can never be suspended** (44th Amendment). |
| **President's Rule (State Emergency)** | **Article 356** & **Article 365** | Failure of constitutional machinery in State (Art 356); or failure to comply with Union directions (Art 365). | Approved within **2 months** by Simple Majority. Valid for 6 months, maximum up to 3 years. | State Governor dismisses State Ministry; State Assembly dissolved or kept in suspended animation; Parliament exercises State legislative powers. *S.R. Bommai (1994)* made it subject to judicial review. |
| **Financial Emergency** | **Article 360** | Financial stability or credit of India or any part thereof is threatened. | Approved within **2 months** by Simple Majority; continues indefinitely until revoked. | Centre can direct reduction of salaries of all public servants, including Supreme Court and High Court judges. **Never declared in India.** |`
        },
        {
            id: "u5-topic-5",
            heading: "5. Local Governance (73rd/74th Amendments, Sachivalayam) & e-Governance",
            tag: "Local Governance & e-Gov • Core",
            readTime: "20 mins",
            keyTakeaways: [
                "73rd & 74th Constitutional Amendment Acts (1992): Accorded constitutional status to Panchayati Raj Institutions (PRIs - Part IX, 11th Schedule, 29 functions) and Urban Local Bodies (ULBs - Part IX-A, 12th Schedule, 18 functions).",
                "Key Committees: Balwant Rai Mehta (1957 - 3-tier PRIs); Ashok Mehta (1977 - 2-tier); L.M. Singhvi (1986 - constitutional recognition).",
                "Mandatory Provisions: 3-tier system (Gram, Mandal, Zilla); State Election Commission (Art 243K); State Finance Commission (Art 243I); minimum 1/3 reservation for women (AP provides 50%).",
                "Andhra Pradesh Grama/Ward Sachivalayam System: Established Oct 2, 2019; decentralized delivery of 500+ government services at citizen doorstep within 72 hours via Village/Ward Secretariats and Volunteers.",
                "e-Governance Pillars: Digital India, UMANG, DigiLocker, Direct Benefit Transfer (DBT) through JAM trinity (Jan Dhan, Aadhaar, Mobile); Right to Information (RTI) Act 2005."
            ],
            summary: "Comprehensive guide to democratic decentralization, the mechanics of PRIs and ULBs, AP's village secretariat administrative innovations, and national digital e-governance platforms.",
            content: `## 5. Local Self-Government & Digital e-Governance Delivery

Democratic decentralisation bridges the gap between state administration and citizens, empowering rural and urban grassroot institutions.

### 5.1 The 73rd and 74th Constitutional Amendment Acts, 1992
- **73rd Amendment Act, 1992 (Panchayati Raj)**:
  - Added **Part IX** (Articles 243 to 243-O) and the **Eleventh Schedule** containing **29 functional subjects**.
  - **Three-Tier Hierarchy**: Gram Panchayat (Village), Mandal / Block Parishad (Intermediate), and Zilla Parishad (District).
  - **Gram Sabha (Article 243A)**: Deliberative body consisting of all registered voters of a village.
  - **Reservations**: Mandatory minimum $33.3\\%$ reservation for women in seats and offices of Chairpersons (**Andhra Pradesh provides $50\\%$ statutory reservation for women**).
  - **State Election Commission (Article 243K)**: Conducts PRI and municipal elections.
  - **State Finance Commission (Article 243-I)**: Constituted every 5 years to review the financial position of PRIs and ULBs.
- **74th Amendment Act, 1992 (Municipalities)**:
  - Added **Part IX-A** (Articles 243-P to 243-ZG) and the **Twelfth Schedule** containing **18 functional subjects**.
  - Three types of ULBs: Nagar Panchayats (transitional areas), Municipal Councils (smaller urban areas), and Municipal Corporations (larger urban areas).
  - **Ward Committees**: Mandated for municipalities with population of 3 lakhs or more.

### 5.2 Andhra Pradesh Grama / Ward Sachivalayam System
- **Inauguration**: Launched on **October 2, 2019** (150th birth anniversary of Mahatma Gandhi).
- **Structure**:
  - Over **15,000 Secretariats** (Grama Sachivalayams in villages, Ward Sachivalayams in towns) established across AP.
  - Staffed by around **1.3 lakh permanent functional assistants** across 11 designated departments (Panchayat Secretary, Village Revenue Officer, ANM, Digital Assistant, Agriculture Assistant, Welfare & Education Assistant, Mahila Police).
  - Supported by **Village and Ward Volunteers** (one volunteer assigned per 50 households) providing doorstep governance.
- **Service Standards**: Delivers over **500 citizen-centric services** under transparent Citizen Charters with fixed timelines (e.g., certificates, ration cards, pensions within 72 hours).

### 5.3 National e-Governance Ecosystem
| e-Governance Initiative | Sponsoring Ministry / Agency | Key Functionality & Public Benefit |
|---|---|---|
| **Digital India Programme (2015)** | MeitY | Three core vision areas: Digital Infrastructure as a Utility, Governance and Services on Demand, and Digital Empowerment of Citizens. |
| **JAM Trinity** | Ministry of Finance | **Jan Dhan** (universal financial inclusion) + **Aadhaar** (biometric authentication) + **Mobile** phones; enables Direct Benefit Transfer (DBT) eliminating corruption and ghost beneficiaries. |
| **DigiLocker** | MeitY | Cloud platform for issuance, verification, and storage of official digital documents (Aadhaar, driving licenses, marksheets); legally valid under IT Act, 2000. |
| **UMANG** | MeitY & NeGD | Unified Mobile Application for New-age Governance; single integrated mobile app for accessing 1,200+ Central and State government services. |
| **Right to Information (RTI) Act, 2005** | DoPT | Operationalised under Article 19(1)(a); mandates disclosure of public information within **30 days** (48 hours if life and liberty involved); established Central and State Information Commissions. |`
        }
    ]
};

async function run() {
    await saveUnitContent(2112, comprehensiveUnit5, "Comprehensive textbook-quality study eNotes covering Indian Constitution, Fundamental Rights, Union/State Executive, Parliament, Judiciary, Federal Relations, PRIs, AP Sachivalayam, and e-Governance.");
}

run()
    .then(() => {
        console.log("Unit 5 expansion complete!");
        process.exit(0);
    })
    .catch(err => {
        console.error("Error expanding Unit 5:", err);
        process.exit(1);
    });
