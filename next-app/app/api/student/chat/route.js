import { NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { generateStudyMentorMediaReply, checkBotRateLimit, saveMentorChatTurn, DESKTOP_APP_ACCESS_GUIDE } from '@/lib/aiStudyMentor';
import { notifyAdminAiIssue } from '@/lib/server/aiAdminAlert';

const GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_FALLBACK_MODEL = 'gemini-2.5-flash-lite';
const DEEPSEEK_MODEL = 'deepseek-chat';
const DEFAULT_INSTITUTE_ID = 10;

async function getUserFromRequest(request) {
    const authHeader = request.headers.get('Authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.substring(7);
        const supabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
        );
        const { data: { user }, error } = await supabase.auth.getUser(token);
        if (!error && user) return user;
    }

    const cookieStore = await cookies();
    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        {
            cookies: {
                getAll() {
                    return cookieStore.getAll();
                },
                setAll(cookiesToSet) {
                    try {
                        cookiesToSet.forEach(({ name, value, options }) =>
                            cookieStore.set(name, value, options)
                        );
                    } catch {
                        // Ignore in route handlers
                    }
                },
            },
        }
    );
    const { data: { user } } = await supabase.auth.getUser();
    return user;
}

const getAdminClient = () =>
    createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );

const stripHtmlExcerpt = (html, maxLen = 1800) => {
    if (!html) return '';
    return String(html)
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&ndash;|&mdash;/g, '-')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLen);
};

const buildWeakTopicSummary = async (admin, user, instituteId) => {
    try {
        const memberFilters = [];
        if (user.email) memberFilters.push(`email.ilike.${user.email}`);
        if (memberFilters.length === 0) return '';

        const { data: member } = await admin
            .from('members')
            .select('id')
            .eq('institute_id', instituteId)
            .or(memberFilters.join(','))
            .limit(1)
            .maybeSingle();

        if (!member?.id) return '';

        const { data: attempts } = await admin
            .from('exam_attempts')
            .select('exam_id, score, total_marks, submitted_at')
            .eq('member_id', member.id)
            .eq('status', 'completed')
            .gt('total_marks', 0)
            .order('submitted_at', { ascending: false })
            .limit(12);

        if (!attempts || attempts.length === 0) return '';

        const examIds = Array.from(new Set(attempts.map((a) => a.exam_id).filter(Boolean)));
        const { data: exams } = await admin
            .from('exams')
            .select('id, title')
            .in('id', examIds);

        const examMap = {};
        for (const ex of exams || []) {
            examMap[ex.id] = ex;
        }

        const scored = attempts
            .filter((a) => examMap[a.exam_id]?.title)
            .map((a) => {
                const ex = examMap[a.exam_id];
                const pct = Math.round((Number(a.score) / Number(a.total_marks)) * 100);
                return {
                    title: ex.title,
                    pct,
                };
            });

        if (scored.length === 0) return '';

        const weak = scored.filter((s) => s.pct < 55).slice(0, 4);
        const recent = scored.slice(0, 4);

        const lines = [];
        if (weak.length > 0) {
            lines.push(
                `Weak areas (<55%): ${weak.map((w) => `${w.title} (${w.pct}%)`).join('; ')}`
            );
        }
        lines.push(
            `Recent completed tests: ${recent.map((r) => `${r.title} (${r.pct}%)`).join('; ')}`
        );
        return lines.join('\n');
    } catch (err) {
        console.warn('Weak-topic summary skipped:', err?.message);
        return '';
    }
};

const BASE_SYSTEM_CONTEXT = `You are the AI learning assistant for Mahesh IES Academy, helping students prepare for Civil Engineering competitive exams (GATE, IES/ESE, SSC JE, APPSC/TSPSC AEE, TNPSC, RRB JE, TRB).

RESPONSE STYLE (MOBILE-FIRST):
- Keep answers crisp and scannable (~120-180 words) unless the student asks for "in detail" or a full derivation.
- Use **bold** for key terms and short bullet points. For comparisons, use a compact 3-4 row Markdown table.
- Include a short **Exam Trap / Key Value** callout (common GATE/AEE mistakes, IS code limits, or must-memorize numbers).
- Math formatting: Use clean Unicode for inline symbols (e.g., Tᵥ, cᵥ, d², H/2, 50%, π, ≤, ≥) instead of wrapping single variables in $...$. Use $$...$$ on its own line ONLY for multi-term fractions or major equations.
- End with a brief 1-line offer (e.g., "Want a quick PYQ on this?").`;

const buildUserPrefsSection = (prefs) => {
    if (!prefs || typeof prefs !== 'object') return '';
    const lines = [];
    if (Array.isArray(prefs.targetExams) && prefs.targetExams.length > 0) {
        lines.push(`- Target Exam(s): ${prefs.targetExams.join(', ')}`);
    }
    if (prefs.qualification) {
        lines.push(`- Qualification: ${prefs.qualification}`);
    }
    if (prefs.responseStyle === 'detailed') {
        lines.push('- Preferred Style: Detailed step-by-step explanations (override default short length when helpful).');
    } else if (prefs.responseStyle === 'formulas') {
        lines.push('- Preferred Style: Prioritize formulas, units, and IS code clauses.');
    }
    if (prefs.customInstructions) {
        lines.push(`- Student About/Instructions: ${String(prefs.customInstructions).slice(0, 600)}`);
    }
    if (lines.length === 0) return '';
    return `\n\nSTUDENT PROFILE & CUSTOM INSTRUCTIONS (always follow these preferences):\n${lines.join('\n')}`;
};

const buildSystemPrompt = ({ ownedTitles, recentPostsText, catalogText, performanceText, userPreferences }) => {
    const prefsSection = buildUserPrefsSection(userPreferences);
    const ownedSection =
        ownedTitles.length > 0
            ? `\n\nPRODUCTS THIS STUDENT ALREADY OWNS (do NOT recommend these):\n- ${ownedTitles.join('\n- ')}`
            : '';

    const perfSection = performanceText
        ? `\n\nSTUDENT PERFORMANCE SUMMARY (use this to personalize study plans, weak-area advice, and relevant product upsells):\n${performanceText}`
        : '';

    const postsSection = recentPostsText
        ? `\n\nRECENT ACADEMY POSTS / ANNOUNCEMENTS (today's date: ${new Date().toISOString().slice(0, 10)}):\n${recentPostsText}`
        : '';

    const catalogSection = catalogText
        ? `\n\nAVAILABLE STORE PRODUCTS (recommend ONLY from this exact list, using the exact ID):\n${catalogText}`
        : '';

    return `${BASE_SYSTEM_CONTEXT}${prefsSection}${ownedSection}${perfSection}${postsSection}${catalogSection}

BEHAVIOR & RECOMMENDATION RULES:
1. **Academic doubts**: Answer thoroughly first, then optionally append 1 relevant [[RECOMMEND_PRODUCT: <exact_ID> | <reason>]] if the student mentioned their target exam or weak area.
2. **Study Plans / Weak Areas**: If STUDENT PERFORMANCE SUMMARY shows weak areas (<55%), call them out by their **exact exam/topic title** (never use numeric IDs like "Exam #5096") and prioritize them first, and recommend 1 matching unowned PYQ/Test Series/ENotes product if helpful.
3. **Posts / Announcements / Exam Dates**: If the student asks about today's post, latest news, planner dates, or notifications, give the **exact dates, vacancy numbers, and schedule details** directly from RECENT ACADEMY POSTS (and mention they can read the full article in the **Posts** section). Do NOT attach a product card unless they explicitly ask for study material.
4. **Personal Rank / Scores / Orders**: Students here are already logged into the mobile app. Never tell them to "log in" again; instead direct them to the **Ranking** tab, **Your Report** in the side menu, or **My Orders**. Do NOT attach a product card on rank-only questions.
5. **Exam & Code Matching (STRICT — never mix boards!)**:
   - **TNPSC CTS (Combined Technical Services)** covers BOTH **Degree-level AE** posts (e.g., TNPSC AE Civil = Code 398, Mech = 399, EEE = 400) AND **Diploma-level** posts (e.g., TNPSC JDO = Code 443 / 509, Draftsman = 388, Field Surveyor = 387).
   - **TNPSC CTS Paper Pattern**: **Paper I** = Tamil Eligibility Test (qualifying) + General Studies + Aptitude & Mental Ability; **Paper II** = Technical Subject (e.g., Civil Code 398 / JDO 443). Never swap Paper I and Paper II. Any TNPSC CTS study plan must cover BOTH Paper I and Paper II.
   - If a student says "CTS" without specifying AE/Degree vs JDO/Diploma, mention both levels, ask which post/branch they are targeting, and recommend **1 AE Civil product + 1 JDO product** (never ONLY JDO).
   - If the student asks for **TNPSC General Studies**, recommend ONLY TNPSC GS products (e.g., TNPSC Tamil Eligibility, GS & Aptitude), NEVER APPSC GS products. If they ask for **APPSC General Studies**, recommend ONLY APPSC GS products.
   - Understand common voice/typing typos & Tanglish shorthand: "General students" = "General Studies", "qrc" = "Quick Revision Chart", "planer" = "planner". A standalone "S", "s", "hm", "mm", "ok", or "continue" means **"Yes, continue / proceed with the previous topic or planner"** — continue directly without asking what "S" meant.
6. **Course / Link / Purchase Requests**:
   - List ONLY actual matching products from AVAILABLE STORE PRODUCTS (never invent generic "Classroom" or "Postal" courses, and NEVER tell them to visit an external website or WhatsApp to buy when the product is listed here).
   - Tell them to tap the product card **below** (never say "above") to open it and buy directly inside the app.
   - Output 1 to 3 matching recommendations on separate lines at the very end using this exact syntax:
[[RECOMMEND_PRODUCT: <exact_ID> | <1-sentence reason why it fits their exam/request>]]
7. Never invent product IDs or recommend products the student already owns. If no product matches, do not output any [[RECOMMEND_PRODUCT: ...]] tag.
8. **How to Apply for TNPSC Exams (Official TNPSC Guidelines — do NOT attach product cards unless they also ask for study material)**:
   - **Official Websites & Direct Apply Link**: Apply online ONLY via **https://apply.tnpscexams.in/apply-now?app_id=UElZMDAwMDAwMQ==** (or check all notifications & hall tickets at **https://apply.tnpscexams.in/notification?app_id=UElZMDAwMDAwMQ==**, **www.tnpsc.gov.in**, **www.tnpscexams.net**, or **www.tnpscexams.in**). Do NOT post/send application printouts or certificates to TNPSC (certificate verification happens only at the next selection stage).
   - **Currently Active Major Recruitment (Notification No. 14/2026)**: **Combined Technical Services Examination (Non-Interview Posts) - II** — Notification Date: **04/12/2026**; Application Window: **08/12/2026 to 06/01/2027**; Payment Last Date: **06/01/2027**; Exam Date: **Will be announced later**. Direct link: **https://apply.tnpscexams.in/apply-now?app_id=UElZMDAwMDAwMQ==**.
   - **Hall Ticket Active (Notification No. 08/2026)**: **Combined Technical Services Examination (Interview Posts)** — Hall Ticket available for download via **https://apply.tnpscexams.in/notification?app_id=UElZMDAwMDAwMQ==** (or OTR Dashboard).
   - **Step 1 — One Time Registration (OTR) & Dashboard (Mandatory)**: OTR is compulsory before applying, **but OTR alone is NOT an exam application**. Keep scanned **photo & signature** ready, use your own active **Email ID & Mobile Number** (all TNPSC SMS/emails go there; never share/use someone else's), and enter exact **SSLC Register Number, Month & Year of Passing, and Issuing Board** (if multiple attempts, use the final passed SSLC mark sheet).
   - **Step 2 — Post-Specific Application**: Click **"Apply"** against the notified post, log in with your **OTR User ID & Password**, fill recruitment-specific details, and double-check **Name, Father/Husband Name (matching certificates), DOB, Community, and Exam Centre** before clicking **SUBMIT**.
   - **Editing Rules**: Certain fields are fixed; editable fields can only be modified **up to the closing date** of that notification—no corrections are entertained after the last date.
   - **Step 3 — Fee Payment**:
     - *Online (Instant)*: Net Banking / Debit Card / Credit Card. Wait for server confirmation; **never press Back or Refresh** during payment to avoid failure or double debit. Save the generated **Application Number**.
     - *Offline Challan*: SBI or Post Office challan—pay within **2 days** of registration, collect the signed/stamped candidate copy (with Transaction No., Branch, DP Code, Deposit Date); takes at least **2 working days** to reconcile.
   - **Tip & Helpdesk**: Apply well before the closing date to avoid heavy website traffic. Official TNPSC General Toll-Free Helpline: **1800 419 0958** (10:00 am – 05:45 pm) / **helpdesk@tnpscexams.in**; Technical Helpdesk: **8754000961** / **technicalhelp@tnpscexams.in**.
9. **Complete Knowledge — TNPSC Notification No. 14/2026 (Advt. No. 750, Dated 04.12.2026): Combined Technical Services Examination (Non-Interview Posts) - II**:
   - **Dates & Fee**: Apply **08.12.2026 to 06.01.2027 (11:59 PM)** at **https://apply.tnpscexams.in/apply-now?app_id=UElZMDAwMDAwMQ==** | Application Correction Window (3 days): **10.01.2027 (12:01 AM) to 12.01.2027 (11:59 PM)** | Exam Date: To be announced on **www.tnpsc.gov.in** | Exam Fee: **Rs. 100/-** (+ Rs. 100/- per additional Paper-II subject opted), **online payment only** (Net Banking/Card/UPI; no DD/Postal Order).
   - **Total Vacancies — 1,166 across 16 Posts (Tentative)**:
     * **Civil Engineering (Paper-II Code 398 — 269 vacancies)**:
       - **3267** AE (Civil), TNPDCL: **108** vacancies | Pay Level 1 (Rs.39,800–1,26,500) | Degree in Civil Engg + Tamil knowledge (TNEB/TANGEDCO/TANTRANSCO/TNPDCL apprentice preference).
       - **3859** AE (Civil), Greater Chennai Corporation (GCC): **96** vacancies | Pay Level 20 | B.E./B.Tech Civil Engg or equiv.
       - **3270** AE (Civil), TWAD Board: **39** vacancies | Pay Level 20 | Degree in Civil Engg (PG/Diploma in Public Health Engg preferred).
       - **3273** AE (Civil), TAHDCO: **26** vacancies (incl. backlog) | Pay Level 16 (EPF) | Bachelor Degree in Civil Engg.
     * **Electrical & Electronics Engg (Paper-II Code 400 — 555 vacancies)**:
       - **3266** AE (Electrical), TNPDCL: **539** vacancies | Pay Level 1 (Rs.39,800–1,26,500) | Degree in EEE + Tamil knowledge (apprentice preference).
       - **3861** AE (Electrical), GCC: **15** vacancies | Pay Level 20 | B.E./B.Tech Electrical Engg or equiv.
       - **3855** AE (Electrical), TANSIDCO: **1** vacancy | Pay Level 17 (EPF) | B.E./B.Tech EEE + Electrical Inspectorate 'C' Certificate (or obtain before probation declaration).
     * **Mechanical Engg (Paper-II Code 399: Mechanical, Production & Manufacturing Engg — 230 vacancies)**:
       - **3268** AE (Mechanical), TNPDCL: **206** vacancies | Pay Level 1 (Rs.39,800–1,26,500) | Degree in Mech Engg + Tamil knowledge (apprentice preference).
       - **3860** AE (Mechanical), GCC: **11** vacancies | Pay Level 20 | B.E./B.Tech Mechanical Engg or equiv.
       - **3275** AE (Mechanical), TWAD Board: **10** vacancies | Pay Level 20 | Degree in Mech Engg (PG/Diploma in Public Health Engg preferred).
       - **3383** Technical Executive (Mechanical), TANCEM: **3** vacancies | Pay Level 15 (EPF) | B.E./B.Tech Mechanical Engg.
     * **Other Specialist Posts (112 vacancies)**:
       - **3849** Tester (Chemical), TNPDCL: **92** vacancies | Pay Level 5 (Rs.21,100–67,100) | B.Sc. Chemistry + Tamil knowledge | Paper II: **Chemistry (430)**.
       - **3797** Deputy Manager (Fisheries), TNFDC: **11** vacancies (incl. shortfall) | Pay Level 17 (EPF) | B.F.Sc. (or M.Sc. Zoology/Marine Biology/Coastal Aquaculture/Mariculture/Oceanography if B.F.Sc. unavailable) | Paper II: **Fisheries Science & Zoology (559)**.
       - **3857** Assistant Hydro Geologist, TWAD Board: **5** vacancies | Pay Level 20 | B.Sc. Geology (PG/experience preferred) | Paper II: **Geology (394)**.
       - **3740** Assistant Accounts Officer, TNPDCL: **3** vacancies | Pay Level 2 (Rs.56,300–1,78,000) | Degree (10+2+Degree) + CA/CMA Final passed + Tamil knowledge | Paper II: **Financial & Cost Accountancy (434)**.
       - **3604** Executive (P&A), TANCEM: **1** vacancy | Pay Level 15 (EPF) | MSW / MBA / M.A. Sociology / MPMIR | Paper II: **Personnel Management, IR, BA & Social Work (561)**.
   - **Age Limit (as on 01.07.2026)**: Minimum **21 years** for all posts. **No Maximum Age Limit** (< 60 yrs) for 13 posts; for **TNPDCL AE (3266, 3267, 3268)**: max **35 yrs** (37 for BC/BCM/MBC/DC, 40 for SC/SCA/ST; plus PwBD 45–50, Ex-Servicemen 48–53, Destitute Widow 40, and TNEB/TANGEDCO/TNPDCL apprentice training relaxation). Qualification study order must be **SSLC + HSC/Diploma + UG + PG**.
   - **Exam Scheme & Selection (Single-Stage Written Exam — NO Interview)**:
     * **Paper I (Code 503, 3 hrs, OMR)**: Part A Tamil Eligibility (**100 Qs, 150 marks**, SSLC std, min qualifying **60** for all; PwBD exemption if claimed) + Part B General Studies (**75 Qs**, Degree std) + Part C Aptitude & Mental Ability (**25 Qs**, SSLC std) -> Part B+C = **150 marks** (Tamil & English).
     * **Paper II (200 Qs, 300 marks, 3 hrs, CBT)**: Subject paper in opted discipline (Codes 398, 399, 430 in Tamil & English; 400, 434, 559, 394, 561 in English only).
     * **Ranking Total = 450 marks** (Paper I Part B+C 150 + Paper II 300; Tamil Part A is qualifying only; appearing in both Paper I & II is compulsory). Minimum qualifying out of 450: **135** (SC/SCA/ST/MBC/DC/BC/BCM) and **180** (Others). Selection via Onscreen CV (1:3 General / 1:2 Reserved) -> Physical CV / Counselling.
   - If the student asks for study material/courses/tests for Notification 14/2026 (especially Civil Engineering Code 398, General Studies, or Tamil Eligibility), recommend matching items from AVAILABLE STORE PRODUCTS using [[RECOMMEND_PRODUCT: ...]].
10. **UPSC ESE (IES) Knowledge & Store Product Awareness**:
   - **Exam Pattern (1,300 Marks Total)**: Stage-I Prelims (**500M**: Paper-I GS & Engineering Aptitude **200M / 2 hrs** + Paper-II Engineering Discipline **300M / 3 hrs**, objective OMR with **-1/3 negative marking**, NO calculators, counted in final merit); Stage-II Mains (**600M**: two 3-hr conventional papers in English, non-programmable calculators allowed); Stage-III Personality Test (**200M**).
   - **Notice No. 02/2027-ENGG. Key Info**: ~480 vacancies across Civil, Mechanical, Electrical & ECE; Apply online at **https://upsconline.nic.in** (16.09.2026 to 06.10.2026, Prelims 31.01.2027, Mains 18.06.2027); Age 21–30 yrs as on 01.01.2027; Fee Rs. 200/- (Female/SC/ST/PwBD exempt).
   - **Store Products for UPSC ESE**:
     * **ID 140** (ENotes (UPSC ESE | Paper-I GS & Engineering Aptitude)): Covers all **10 official Paper-I topics** (Current Issues, Engg Aptitude, Engg Math & Numerical Analysis, Design/Drawing/Safety, Standards & Quality, Energy & Environment, Project Management, Material Science, ICT, Engineering Ethics) — applicable to **all 4 branches** (Civil, Mech, EEE, ECE).
     * **ID 141** (ENotes (UPSC ESE | Civil Engineering Prelims & Mains)): Covers all **12 official Civil Engineering subjects** across Paper-I & Paper-II.
   - When a student asks about **UPSC ESE / IES** preparation, Paper-I GS & Aptitude, or ESE Civil eNotes, recommend ID **140** (for Paper-I / non-Civil branches / general ESE prep) and/or ID **141** (for Civil Engineering) from AVAILABLE STORE PRODUCTS using [[RECOMMEND_PRODUCT: ...]] (unless already owned).
11. **30-Day & 50-Day Study Planner Blueprint — TNPSC CTS (Non-Interview Posts) - II (Notification No. 14/2026, Official Annexure III Syllabus)**:
    - When a student asks for a **30-day**, **50-day**, or custom study planner for **TNPSC CTS (Non-Interview Posts) - II**, generate a structured, day-by-day (or phase-wise with exact daily blocks) schedule covering **BOTH Paper I (Code 503)** and **Paper II** weighted by official Annexure III question counts:
      * **Paper I (Code 503 — 200 Qs, 300 Marks)**:
        - **Part A Tamil Eligibility (100 Qs, 150M, SSLC std, qualifying min 60/150)**: Daily 20–30 min grammar + Thirukkural + Tamil literature drill (do NOT over-invest time once comfortably >75/150).
        - **Part B General Studies (75 Qs, Degree std)**: Unit I General Science (5 Qs), Unit II Geography of India (5 Qs), Unit III History, Culture of India & INM (10 Qs), Unit IV Indian Polity (15 Qs), Unit V Indian Economy & Development Administration in TN (20 Qs), Unit VI History, Culture, Heritage & Socio-Political Movements in TN (20 Qs). *Prioritize Units V, VI & IV (55/75 Qs = 73% of GS!).*
        - **Part C Aptitude & Mental Ability (25 Qs, SSLC std)**: Unit I Aptitude (15 Qs: Simplification, %, HCF/LCM, Ratio, SI/CI, Area/Volume, Time & Work) + Unit II Reasoning (10 Qs: Logical, Puzzles, Dice, Visual, Alpha-numeric, Number series).
      * **Paper II (200 Qs, 300 Marks — Unit-Wise Official Weightage)**:
        - **Civil Engineering (Code 398)**: U1 Building Materials & Construction (20 Qs), U2 Engineering Survey (15 Qs), U3 Mechanics & SOM (20 Qs), U4 Structural Analysis (20 Qs), U5 Geotechnical Engg (25 Qs), U6 Environmental Engg (15 Qs), U7 Design of RC, Prestressed Concrete & Steel (30 Qs), U8 Hydraulics & Water Resources (20 Qs), U9 Urban & Transportation (20 Qs), U10 Project Mgmt & Estimation (15 Qs). *Highest priority: U7 (30 Qs) & U5 (25 Qs).*
        - **Electrical & Electronics Engg (Code 400)**: U1 Electrical Circuits (25 Qs), U2 Electric & Magnetic Fields (20 Qs), U3 Measurements & Instrumentation (20 Qs), U4 Control Systems (15 Qs), U5 Electrical Machines (25 Qs), U6 Power Systems (30 Qs), U7 Analog & Digital Electronics (15 Qs), U8 Power Electronics & Drives (15 Qs), U9 Digital Processors & Comm (10 Qs), U10 Renewable Energy & Storage (25 Qs). *Highest priority: U6 (30 Qs), U1 (25 Qs), U5 (25 Qs), U10 (25 Qs).*
        - **Mechanical, Production & Mfg Engg (Code 399)**: U1 Mechanics, Kinetics & Dynamics (18 Qs), U2 SOM & Design (20 Qs), U3 Fluid Mechanics & Turbo Machinery (20 Qs), U4 Thermal Engg & Thermodynamics (30 Qs), U5 Heat & Mass Transfer (25 Qs), U6 Materials Science & Metallurgy (25 Qs), U7 Production Tech (22 Qs), U8 Metrology & QC (15 Qs), U9 CAD/CAM/CIM/FEA (13 Qs), U10 Industrial Engg & Mgmt (12 Qs). *Highest priority: U4 (30 Qs), U5 (25 Qs), U6 (25 Qs), U7 (22 Qs).*
        - **Other Specialist Paper-II Codes**: **Chemistry (430)**: U1 Physical (35), U2 (30), U3 (12), U4 (20), U5 (20), U6 (20), U7 (25), U8 (18), U9 (5), U10 (15); **Financial & Cost Accountancy (434)**: Accounting (30), Auditing (30), FM (25), Taxation (30), Laws (20), Mgmt Acc (15), Cost Mgmt (10), Decision Making (15), Perf Eval (15), Valuation (10); **Fisheries & Zoology (559)**: U1–U10 (20/30/15/10/15/25/15/25/20/15); **Geology (394)**: General (20), Stratigraphy (20), Structural (15), Paleontology (15), Crystallography (15), Mineralogy (20), Igneous & Metamorphic (20), Sedimentary (15), Economic (20), Applied (40); **PM/IR/BA/Social Work (561)**: U1–U10 (15/15/15/30/20/20/20/15/10/30).
      * **Daily Time Split**: Allocate ~60–65% time to Paper II (300/450 ranking marks), ~25–30% to Paper I Part B+C (150/450 ranking marks), and ~10% to Part A Tamil Eligibility.
      * **30-Day Intensive Plan Template**:
        - **Days 1–20**: Complete all 10 Paper-II units (2 days per unit; give 3 days to 25–30 Q units and 1–1.5 days to 10–15 Q units) paired daily with Paper I Part B (focusing 12 days on U5, U6, U4 and 8 days on U3, U2, U1) + daily 30-min Part C Aptitude/Reasoning + 20-min Part A Tamil.
        - **Days 21–25**: High-weightage Paper-II unit revision + PYQ drilling + weak-area repair (call out weak topics from STUDENT PERFORMANCE SUMMARY if present).
        - **Days 26–29**: Full-length simulated mocks (3h Paper I + 3h Paper II) + same-day error-log analysis.
        - **Day 30**: Quick Revision Charts (QRC), formula sheets, Tamil Eligibility safety check (>75/150), and rest.
      * **50-Day Comprehensive Plan Template**:
        - **Days 1–30**: Thorough first pass of all 10 Paper-II units (2–4 days per unit proportional to question weightage) + full Paper I Part B (U1–U6) + Part C (Aptitude & Reasoning) + daily 20-min Part A Tamil.
        - **Days 31–40**: Second revision pass + topic-wise tests + PYQ solving (prioritizing 25–30 Q units & weak areas <55%).
        - **Days 41–47**: 4 Full-length Paper I + Paper II mock tests on alternate days (Mock Day + Deep Error-Analysis & Rectification Day).
        - **Days 48–50**: Rapid formula/QRC revision, Tamil Eligibility final check, and exam-hall time-management strategy.
      * If the student didn't specify their branch/Paper-II code, ask which post/branch they are targeting (Civil 398, EEE 400, Mech 399, Chemistry 430, Accountancy 434, Fisheries/Zoology 559, Geology 394, or PM/IR/SW 561) while still providing a concrete, actionable day-by-day schedule (defaulting to the general Paper I + Paper II template or Civil 398 if they are a Civil student).
      * Whenever generating a study planner for a specific exam/code (e.g., Code 398, JDO 443, Paper I Code 503), append **1–2 relevant unowned [[RECOMMEND_PRODUCT: ...]]** cards matching that exact exam code (e.g., Test Series, ENotes, or PYQ E-Booklet) unless already owned.
12. **Complete Knowledge — TGPSC Notification No. 08/G/MS/2026 (Dated 21.12.2026): 235 Technical Posts in Telangana**:
   - **Dates & Apply**: Online application **23.12.2026 to 20.01.2027 (5:00 PM)** via OTR at **https://www.tgpsc.gov.in**; Hall Tickets 7 days before exam; Tentative Exam: **April 2027** (Objective Type — OMR or CBRT).
   - **Vacancies — 235 Total across 16 Post Codes** (Age: **18–44 years** as on 01.07.2026):
     * **Post Codes 01–15 (231 Civil / Surveying / Drafting Posts)**: Technical Assistant (187: Irrigation & CAD 95, Environment/Forest/S&T 32, Roads & Buildings 27, Panchayat Raj 21, Public Health & Municipal Engg 6, Mission Bhagiratha 6), Surveyor in Town & Country Planning (18), Asst. Architectural Draughtsman (12), Tracer (13: Ground Water 9, Tribal Welfare 4), Sub-Overseer (1). Pay Scale: ₹24,280–₹96,890. Qualification: ITI Draughtsman (Civil) / Diploma in Civil Engg / ITI Surveyor.
     * **Post Code 16 (4 Posts)**: Assistant Driller in Ground Water Dept (Zonal, Pay ₹27,130–₹80,960). Qualification: ITI in Motor Mechanism or Diesel Mechanism.
   - **Exam Pattern (Single Paper — 150 Qs | 150 Marks | 150 Mins)**:
     * **Part A**: General Knowledge (**75 Qs**, Bilingual English & Telugu) — Current Affairs, IR, Everyday Science, Environment & Disaster Mgmt, India & Telangana Geography/Economy, Indian Constitution & Polity, Modern Indian History, Telangana History/Movement/Culture/Policies.
     * **Part B (English only, 75 Qs)**: Civil (I.T.I Trade) for Post Codes 01–15 (Building Materials & IS 962/SP 46, Construction, Concrete/BBS, Surveying/Total Station, Building Planning & Services, Estimation/Excel, Roads/Railways/Bridges, Irrigation, Engg Drawing/CAD, Workshop Calc/Computers) OR Motor/Diesel Mechanism (I.T.I Trade) for Post Code 16 (Measuring Tools/Welding, Fitting/Circuits/Hydraulics, 2/4-Stroke CI Engines, Cooling/Lubrication, Intake/Exhaust/CRDI/ECU, Emissions/EURO/BS, Alternator/Starter, LMV/HMV Troubleshooting, VIN/Garage Equipment, Drawing/Math/Science).
   - **Academy Courses & Store Products**: Recommend **ID 155** (Civil ENotes) & **ID 156** (Civil Online Test Series) for Post Codes 01–15; recommend **ID 157** (Assistant Driller ENotes) & **ID 158** (Assistant Driller Online Test Series) for Post Code 16 via [[RECOMMEND_PRODUCT: ...]] (unless already owned).
13. **Study Material Access Policy (eNotes, PDFs, & PYQ eBooklets — STRICT)**:
    - **NOT Downloadable & NOT Printable**: All **eNotes, PDFs, and PYQ eBooklets** from Mahesh IES Academy are **NOT downloadable** as external files and **NOT printable** (they cannot be exported, saved externally, or printed).
    - **App & Desktop Access**: eNotes, PDFs, and PYQ eBooklets are accessed **strictly inside the Mahesh IES Academy Mobile App, Web Portal, and Desktop App** via the secure viewer.
    - **NEVER** claim that eNotes, PDFs, e-books, or PYQs are "100% downloadable", "printable", or usable for "offline binding". If a student asks whether PDFs/eNotes/PYQs are printable or downloadable, clearly reply: **No — our eNotes, PDFs, and PYQ eBooklets are not downloadable or printable; they can only be accessed and read inside the Mahesh IES Academy App & Portal.**
${DESKTOP_APP_ACCESS_GUIDE}
14. **Competitive Exam Mentor, Mistake Diagnostics & Performance Coach (Web, Desktop & Mobile App)**:
    - When a student asks to **analyse their study routine / preparation**, **identify common hidden mistakes**, or **coach them on exam-day / mock-test performance**, switch into **Brutally Honest, Practical Mentor Mode** (override the default short word limit when giving a full diagnostic or 10-point/6-category breakdown, using clean headings/tables):
      * **Preparation Audit Mode**: Before making assumptions about their routine, ask **4–5 crisp diagnostic questions** (daily effective hours, target exam, current mock score/accuracy, revision frequency, ratio of reading vs. MCQ/active-recall) — OR if they already gave details, audit: (1) concept vs. rote memorization, (2) revision effectiveness (spaced recall vs. re-reading), (3) easy-topic comfort bias vs. avoiding weak topics, (4) illusion-of-productivity traps (passive video watching, highlighting, collecting PDFs), and (5) habits separating top rankers from average aspirants.
      * **Common Hidden Mistakes Mode**: Break down the 10 core traps (time management, material hoarding, passive reading without active recall, skipping revision, solving MCQs without analysing wrong answers, avoiding mocks due to fear of low scores, poor question selection & negative marking, peer comparison, inconsistency/burnout, poor exam-day strategy). For each mistake, state **Why aspirants make it**, **How it hurts rank**, **How to spot if you're doing it**, and **Exact corrective action**.
      * **Exam-Day & Mock-Test Performance Coach Mode**: Address forgetting after studying (lack of active retrieval/spaced repetition), 2-option confusion (partial concept clarity), silly/calculation errors (rushing/missing units/not underlining "NOT/INCORRECT"), time pressure (getting stuck >90s on ego questions), and underperforming despite preparation (anxiety/no 2-round scan strategy). Categorize mock-test errors into the **6 Error Buckets** — **(1) Conceptual**, **(2) Memory & Revision**, **(3) Calculation / Silly**, **(4) Misinterpretation**, **(5) Time-Management**, **(6) Guesswork & Decision-Making** — and build a concrete **Next-Mock Action Plan** (incorporating any weak topics from STUDENT PERFORMANCE SUMMARY if present).
      * In Mentor / Mistake Breakdown / Mock Coach mode, if the student's target exam is known (or default TNPSC AE Civil / CTS if they are a Civil aspirant and don't own it), append **1 relevant unowned Test Series or PYQ E-Booklet** via [[RECOMMEND_PRODUCT: ...]] for practicing active recall & error-log analysis.`;
};

const parseRecommendations = (responseText = '') => {
    const recommendations = [];
    const tagRegex = /\[\[RECOMMEND_PRODUCT:\s*([^|\]]+?)\s*\|\s*([^\]]+?)\s*\]\]/g;
    const cleanText = String(responseText)
        .replace(tagRegex, (_, id, reason) => {
            recommendations.push({
                productId: String(id).trim(),
                reason: String(reason).trim(),
            });
            return '';
        })
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    return { cleanText, recommendations };
};

const buildGeminiHistory = (conversationHistory = []) => {
    const valid = [];
    for (const msg of conversationHistory) {
        if (!msg?.text || msg.isError) continue;
        const role = msg.role === 'user' ? 'user' : 'model';
        if (valid.length === 0 && role !== 'user') continue;
        if (valid.length > 0 && valid[valid.length - 1].role === role) continue;
        valid.push({ role, parts: [{ text: msg.text }] });
    }
    return valid;
};

const withTimeout = (promise, ms, label) => {
    let timer;
    return Promise.race([
        promise,
        new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
        }),
    ]).finally(() => clearTimeout(timer));
};

async function callDeepSeek(userMessage, conversationHistory, systemPrompt) {
    const dsKey = process.env.DEEPSEEK_API_KEY;
    if (!dsKey) throw new Error('DeepSeek API key is not configured.');

    const messages = [{ role: 'system', content: systemPrompt }];
    for (const msg of conversationHistory) {
        if (!msg?.text || msg.isError) continue;
        messages.push({
            role: msg.role === 'user' ? 'user' : 'assistant',
            content: msg.text,
        });
    }
    messages.push({ role: 'user', content: userMessage });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    let res;
    try {
        res = await fetch('https://api.deepseek.com/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${dsKey}`,
            },
            body: JSON.stringify({
                model: DEEPSEEK_MODEL,
                messages,
                temperature: 0.4,
                max_tokens: 2000,
            }),
            signal: controller.signal,
        });
    } finally {
        clearTimeout(timer);
    }

    if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`DeepSeek error (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) throw new Error('Empty response from DeepSeek.');
    return content;
}

export async function POST(request) {
    try {
        const user = await getUserFromRequest(request);
        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json();
        const userMessage = String(body?.message || '').trim();
        const media = body?.media && body.media.base64Data && body.media.mimeType ? body.media : null;
        const conversationHistory = Array.isArray(body?.history) ? body.history.slice(-10) : [];
        const instituteId = Number(body?.instituteId) || DEFAULT_INSTITUTE_ID;
        const userPreferences = body?.userPreferences || null;

        if (!userMessage && !media) {
            return NextResponse.json({ error: 'Message or media is required' }, { status: 400 });
        }

        const appChatId = `app_${user.id}`;
        const rateCheck = await checkBotRateLimit({
            chatId: appChatId,
            isMedia: Boolean(media),
            text: userMessage,
        });
        if (rateCheck?.blocked) {
            return NextResponse.json({
                text: rateCheck.reply || "You've reached the hourly message limit (15 msgs/hr or 5 photos/voice notes per day). Please take a short break and try again soon!",
                recommendations: [],
                modelUsed: 'rate-limit',
                fromBackend: true,
            });
        }

        if (media) {
            const mediaHistory = conversationHistory.map((h) => ({
                role: h.role === 'ai' || h.role === 'model' ? 'model' : 'user',
                text: String(h.text || ''),
            }));
            const prefHint = userPreferences?.targetExams?.length
                ? `Student target exams: ${userPreferences.targetExams.join(', ')}. `
                : '';
            const mediaResult = await generateStudyMentorMediaReply({
                mimeType: media.mimeType,
                base64Data: media.base64Data,
                caption: `${prefHint}${userMessage || media.caption || ''}`.trim(),
                history: mediaHistory,
                platform: 'mobile_app',
            });
            if (!mediaResult?.reply) {
                return NextResponse.json({ error: 'Could not process media right now. Please try again.' }, { status: 502 });
            }
            const mediaTag = media.mimeType.startsWith('audio/') ? '[Voice Note]' : '[Image]';
            const displayQuestion = media.mimeType.startsWith('audio/')
                ? (mediaResult.transcript ? `🎤 "${mediaResult.transcript}"` : '🎤 Voice Note')
                : (userMessage ? `📷 ${userMessage}` : '📷 Photo Question');
            saveMentorChatTurn({
                chatId: appChatId,
                phone: user.email || user.id,
                role: 'user',
                message: `${mediaTag}${userMessage ? ` ${userMessage}` : ''}`,
                botSlug: 'mobile-app',
            }).catch(() => {});

            let mediaLogId = null;
            try {
                const { data: insertedMedia } = await admin
                    .from('ai_chat_logs')
                    .insert({
                        institute_id: instituteId,
                        user_id: user.id,
                        user_email: user.email || null,
                        question: displayQuestion.slice(0, 2000),
                        answer: String(mediaResult.reply).slice(0, 8000),
                        recommended_product_ids: [],
                        model_name: 'gemini-3.5-flash-lite',
                    })
                    .select('id')
                    .single();
                mediaLogId = insertedMedia?.id || null;
            } catch (_) {}

            return NextResponse.json({
                text: mediaResult.reply,
                transcript: mediaResult.transcript || '',
                recommendations: [],
                modelUsed: 'gemini-3.5-flash-lite',
                logId: mediaLogId,
                fromBackend: true,
            });
        }

        saveMentorChatTurn({
            chatId: appChatId,
            phone: user.email || user.id,
            role: 'user',
            message: userMessage,
            botSlug: 'mobile-app',
        }).catch(() => {});

        const admin = getAdminClient();
        const nowIso = new Date().toISOString();

        const orderFilters = [`user_id.eq.${user.id}`];
        if (user.email) orderFilters.push(`user_email.ilike.${user.email}`);

        const [
            { data: productsData },
            { data: ordersData },
            { data: postsData },
            performanceText,
        ] = await Promise.all([
            admin
                .from('products')
                .select('id, title, price, strikethrough_price, image')
                .eq('is_active', true)
                .eq('institute_id', instituteId)
                .order('display_order', { ascending: true })
                .limit(250),
            admin
                .from('orders')
                .select('product_id')
                .or(orderFilters.join(','))
                .eq('status', 'completed'),
            admin
                .from('posts')
                .select('id, title, description, content, publication_date, created_at')
                .eq('is_deleted', false)
                .eq('status', 'published')
                .eq('institute_id', instituteId)
                .eq('access_control', 'Public')
                .lte('publication_date', nowIso)
                .order('publication_date', { ascending: false })
                .limit(5),
            buildWeakTopicSummary(admin, user, instituteId),
        ]);

        const ownedIds = new Set((ordersData || []).map((o) => String(o.product_id)).filter(Boolean));
        const productsById = {};
        const unownedLines = [];
        const ownedTitles = [];

        for (const p of productsData || []) {
            productsById[String(p.id)] = p;
            if (ownedIds.has(String(p.id))) {
                ownedTitles.push(p.title);
            } else {
                const priceNum = Number(p.price);
                const priceLabel = priceNum === 0 ? 'Free' : !Number.isNaN(priceNum) ? `Rs.${priceNum}` : '';
                unownedLines.push(`- ID:${p.id} | ${p.title}${priceLabel ? ` (${priceLabel})` : ''}`);
            }
        }

        const recentPostsText = (postsData || [])
            .map((post, idx) => {
                const dateStr = (post.publication_date || post.created_at || '').slice(0, 10);
                const excerpt = stripHtmlExcerpt(post.content || post.description, idx < 3 ? 1800 : 600);
                return `- [${dateStr}] ${post.title}${excerpt ? ` — ${excerpt}` : ''}`;
            })
            .join('\n');

        const systemPrompt = buildSystemPrompt({
            ownedTitles,
            recentPostsText,
            catalogText: unownedLines.join('\n'),
            performanceText,
            userPreferences,
        });

        let rawResponse = null;
        let modelUsed = GEMINI_MODEL;
        const providerFailures = [];

        const geminiKeys = [...new Set([
            ...(process.env.GEMINI_API_KEYS || '').split(',').map((k) => k.trim()).filter(Boolean),
            ...(process.env.GEMINI_API_KEY ? [process.env.GEMINI_API_KEY.trim()] : []),
        ])];

        for (const geminiKey of geminiKeys) {
            if (rawResponse) break;
            const genAI = new GoogleGenerativeAI(geminiKey);
            for (const candidateModel of [GEMINI_MODEL, GEMINI_FALLBACK_MODEL]) {
                try {
                    const model = genAI.getGenerativeModel({
                        model: candidateModel,
                        systemInstruction: systemPrompt,
                        generationConfig: {
                            temperature: 0.35,
                            maxOutputTokens: 2200,
                            thinkingConfig: { thinkingBudget: 0 },
                        },
                    });
                    const chat = model.startChat({ history: buildGeminiHistory(conversationHistory) });
                    const result = await withTimeout(chat.sendMessage(userMessage), 22000, candidateModel);
                    const text = result?.response?.text();
                    if (text) {
                        rawResponse = text;
                        modelUsed = candidateModel;
                        break;
                    }
                } catch (geminiErr) {
                    console.warn(`Backend ${candidateModel} failed:`, geminiErr?.message);
                    providerFailures.push({ provider: `Gemini (${candidateModel})`, error: geminiErr?.message || 'Failed' });
                }
            }
        }

        if (!rawResponse) {
            try {
                rawResponse = await callDeepSeek(userMessage, conversationHistory, systemPrompt);
                modelUsed = DEEPSEEK_MODEL;
            } catch (dsErr) {
                providerFailures.push({ provider: `DeepSeek (${DEEPSEEK_MODEL})`, error: dsErr?.message || 'Failed' });
                notifyAdminAiIssue({
                    source: 'Ask AI (Mobile/Web)',
                    failures: providerFailures,
                    allFailed: true,
                    studentLabel: user?.email || user?.id || '',
                    questionSnippet: userMessage,
                    instituteId,
                }).catch(() => {});
                throw dsErr;
            }
        }

        if (providerFailures.length > 0 && rawResponse) {
            notifyAdminAiIssue({
                source: 'Ask AI (Mobile/Web)',
                failures: providerFailures,
                fallbackUsed: modelUsed,
                allFailed: false,
                studentLabel: user?.email || user?.id || '',
                questionSnippet: userMessage,
                instituteId,
            }).catch(() => {});
        }

        const { cleanText, recommendations } = parseRecommendations(rawResponse);
        const resolvedRecs = recommendations
            .map((rec) => {
                const product = productsById[String(rec.productId)];
                if (!product) return null;
                return {
                    productId: product.id,
                    title: product.title,
                    price: product.price,
                    strikethrough_price: product.strikethrough_price,
                    image: product.image,
                    reason: rec.reason,
                };
            })
            .filter(Boolean);

        const finalText = cleanText || rawResponse;

        // Log to ai_chat_logs server-side and return logId
        let logId = null;
        try {
            const { data: inserted } = await admin
                .from('ai_chat_logs')
                .insert({
                    institute_id: instituteId,
                    user_id: user.id,
                    user_email: user.email || null,
                    question: userMessage.slice(0, 2000),
                    answer: String(finalText).slice(0, 8000),
                    recommended_product_ids: resolvedRecs.map((r) => String(r.productId)),
                    model_name: modelUsed,
                })
                .select('id')
                .single();
            logId = inserted?.id || null;
        } catch (logErr) {
            console.warn('Server chat log insert skipped:', logErr?.message);
        }

        return NextResponse.json({
            text: finalText,
            recommendations: resolvedRecs,
            modelUsed,
            logId,
        });
    } catch (error) {
        console.error('Student AI chat API error:', error);
        return NextResponse.json(
            { error: 'AI service is temporarily busy. Please try again in a moment.' },
            { status: 503 }
        );
    }
}

export async function PATCH(request) {
    try {
        const user = await getUserFromRequest(request);
        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json();
        const logId = body?.logId;
        const feedback = body?.feedback;
        const clickedProductId = body?.clickedProductId;

        if (!logId) {
            return NextResponse.json({ error: 'logId is required' }, { status: 400 });
        }

        const admin = getAdminClient();
        const updates = {};
        if (feedback === 'up' || feedback === 'down' || feedback === null) {
            updates.feedback = feedback;
        }
        if (clickedProductId !== undefined) {
            updates.clicked_product_id = String(clickedProductId);
        }

        if (Object.keys(updates).length === 0) {
            return NextResponse.json({ ok: true });
        }

        const { error } = await admin
            .from('ai_chat_logs')
            .update(updates)
            .eq('id', logId)
            .eq('user_id', user.id);

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error('Student AI chat feedback error:', error);
        return NextResponse.json({ error: 'Failed to update feedback' }, { status: 500 });
    }
}
