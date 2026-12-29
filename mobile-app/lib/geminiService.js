import { GoogleGenerativeAI } from '@google/generative-ai';
import { supabase } from './supabase';
import { getApiUrl, ORG_CONFIG } from '../config/organization';

// Initialize the AI APIs
const API_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
const DEEPSEEK_API_KEY = process.env.EXPO_PUBLIC_DEEPSEEK_API_KEY;
export const MODEL_NAME = 'gemini-3.5-flash-lite';
export const DEEPSEEK_MODEL_NAME = 'deepseek-chat';

let genAI = null;
let defaultModel = null;
let lastModelUsed = MODEL_NAME;

export const getLastModelUsed = () => lastModelUsed;

// System prompt tailored for Mahesh IES Academy students (mobile-first & exam-focused)
const SYSTEM_CONTEXT = `You are the AI learning assistant for Mahesh IES Academy, helping students prepare for Civil Engineering competitive exams (GATE, IES/ESE, SSC JE, APPSC/TSPSC AEE, TNPSC, RRB JE, TRB).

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

const buildSystemInstruction = (catalogContext, userPrefs = null) => {
    const prefsSection = buildUserPrefsSection(userPrefs);
    if (!catalogContext?.catalogText && !catalogContext?.recentPostsText && !prefsSection) {
        return SYSTEM_CONTEXT;
    }

    const ownedSection =
        catalogContext?.ownedTitles?.length > 0
            ? `\n\nPRODUCTS THIS STUDENT ALREADY OWNS (do NOT recommend these):\n- ${catalogContext.ownedTitles.join('\n- ')}`
            : '';

    const postsSection = catalogContext?.recentPostsText
        ? `\n\nRECENT ACADEMY POSTS / ANNOUNCEMENTS (today's date: ${new Date().toISOString().slice(0, 10)}):\n${catalogContext.recentPostsText}`
        : '';

    const catalogSection = catalogContext?.catalogText
        ? `\n\nAVAILABLE STORE PRODUCTS (recommend ONLY from this exact list, using the exact ID):\n${catalogContext.catalogText}`
        : '';

    return `${SYSTEM_CONTEXT}${prefsSection}${ownedSection}${postsSection}${catalogSection}

BEHAVIOR & RECOMMENDATION RULES:
1. **Academic doubts**: Answer thoroughly first, then optionally append 1 relevant [[RECOMMEND_PRODUCT: <exact_ID> | <reason>]] if the student mentioned their target exam.
2. **Posts / Announcements / Exam Dates**: If the student asks about today's post, latest news, planner dates, or notifications, give the **exact dates, vacancy numbers, and schedule details** directly from RECENT ACADEMY POSTS (and mention they can read the full article in the **Posts** section). Do NOT attach a product card unless they explicitly ask for study material.
3. **Personal Rank / Scores / Orders**: Students here are already logged into the mobile app. Never tell them to "log in" again; instead direct them to the **Ranking** tab, **Your Report** in the side menu, or **My Orders**. Do NOT attach a product card on rank-only questions.
4. **Exam & Code Matching (STRICT — never mix boards!)**:
   - **TNPSC CTS (Combined Technical Services)** covers BOTH **Degree-level AE** posts (e.g., TNPSC AE Civil = Code 398, Mech = 399, EEE = 400) AND **Diploma-level** posts (e.g., TNPSC JDO = Code 443 / 509, Draftsman = 388, Field Surveyor = 387).
   - **TNPSC CTS Paper Pattern**: **Paper I** = Tamil Eligibility Test (qualifying) + General Studies + Aptitude & Mental Ability; **Paper II** = Technical Subject (e.g., Civil Code 398 / JDO 443). Never swap Paper I and Paper II. Any TNPSC CTS study plan must cover BOTH Paper I and Paper II.
   - If a student says "CTS" without specifying AE/Degree vs JDO/Diploma, mention both levels, ask which post/branch they are targeting, and recommend **1 AE Civil product + 1 JDO product** (never ONLY JDO).
   - If the student asks for **TNPSC General Studies**, recommend ONLY TNPSC GS products (e.g., TNPSC Tamil Eligibility, GS & Aptitude), NEVER APPSC GS products. If they ask for **APPSC General Studies**, recommend ONLY APPSC GS products.
   - Understand common voice/typing typos: "General students" = "General Studies", "qrc" = "Quick Revision Chart", "planer" = "planner".
5. **Course / Link / Purchase Requests**:
   - List ONLY actual matching products from AVAILABLE STORE PRODUCTS (never invent generic "Classroom" or "Postal" courses, and NEVER tell them to visit an external website or WhatsApp to buy when the product is listed here).
   - Tell them to tap the product card **below** (never say "above") to open it and buy directly inside the app.
   - Output 1 to 3 matching recommendations on separate lines at the very end using this exact syntax:
[[RECOMMEND_PRODUCT: <exact_ID> | <1-sentence reason why it fits their exam/request>]]
6. Never invent product IDs or recommend products the student already owns. If no product matches, do not output any [[RECOMMEND_PRODUCT: ...]] tag.
7. **How to Apply for TNPSC Exams (Official TNPSC Guidelines — do NOT attach product cards unless they also ask for study material)**:
   - **Official Websites & Direct Apply Link**: Apply online ONLY via **https://apply.tnpscexams.in/apply-now?app_id=UElZMDAwMDAwMQ==** (all notifications & hall tickets: **https://apply.tnpscexams.in/notification?app_id=UElZMDAwMDAwMQ==**, **www.tnpsc.gov.in**, **www.tnpscexams.net**, **www.tnpscexams.in**). Do NOT send printouts or certificates to TNPSC at the application stage.
   - **Currently Active Recruitment (Notification No. 14/2026)**: **Combined Technical Services Examination (Non-Interview Posts) - II** — Notification Date: **04/12/2026**; Apply Window: **08/12/2026 to 06/01/2027**; Payment Last Date: **06/01/2027**; Exam Date: **Will be announced later**. Direct link: **https://apply.tnpscexams.in/apply-now?app_id=UElZMDAwMDAwMQ==**.
   - **Hall Ticket Active (Notification No. 08/2026)**: **Combined Technical Services Examination (Interview Posts)** — Download Hall Ticket at **https://apply.tnpscexams.in/notification?app_id=UElZMDAwMDAwMQ==** (or OTR Dashboard).
   - **Step 1 — One Time Registration (OTR) & Dashboard (Mandatory)**: OTR is mandatory before applying, **but OTR alone is NOT an exam application**. Keep scanned **photo & signature** ready, use your own active **Email ID & Mobile Number**, and enter exact **SSLC Register Number, Month & Year of Passing, and Board Name** (final passed mark sheet if multiple attempts).
   - **Step 2 — Post-Specific Application**: Click **"Apply"** against the notified post, sign in with your **OTR User ID & Password**, verify **Name, Father/Husband Name, DOB, Community, and Exam Centre** carefully before clicking **SUBMIT**. Editable fields can be modified only **until the closing date** (no changes after).
   - **Step 3 — Fee Payment**: *Online* (Net Banking / Debit / Credit Card — instant reconciliation; **do NOT press Back or Refresh** during payment; save the generated **Application Number**) or *Offline* (SBI / Post Office challan within **2 days** of registration; takes at least **2 working days** to reconcile).
   - **Tip & Helpdesk**: Apply early before the last date. General Toll-Free Helpline: **1800 419 0958** (10:00 am – 05:45 pm) / **helpdesk@tnpscexams.in**; Technical Helpdesk: **8754000961** / **technicalhelp@tnpscexams.in**.
8. **Complete Knowledge — TNPSC Notification No. 14/2026 (Advt. No. 750, Dated 04.12.2026): Combined Technical Services Examination (Non-Interview Posts) - II**:
   - **Dates & Fee**: Apply **08.12.2026 to 06.01.2027 (11:59 PM)** at **https://apply.tnpscexams.in/apply-now?app_id=UElZMDAwMDAwMQ==** | Correction Window (3 days): **10.01.2027 (12:01 AM) to 12.01.2027 (11:59 PM)** | Exam Date: To be announced on **www.tnpsc.gov.in** | Exam Fee: **Rs. 100/-** (+ Rs. 100/- per additional Paper-II subject opted), **online payment only** (Net Banking/Card/UPI).
   - **Total Vacancies — 1,166 across 16 Posts (Tentative)**:
     * **Civil Engineering (Paper-II Code 398 — 269 vacancies)**: **3267** AE Civil TNPDCL (**108**, Level 1 Rs.39,800–1,26,500, Degree + Tamil); **3859** AE Civil GCC (**96**, Level 20, B.E./B.Tech Civil); **3270** AE Civil TWAD Board (**39**, Level 20, Degree Civil, PG/Dip PHE preferred); **3273** AE Civil TAHDCO (**26** incl. backlog, Level 16 EPF, Bachelor Degree Civil).
     * **Electrical & Electronics Engg (Paper-II Code 400 — 555 vacancies)**: **3266** AE Electrical TNPDCL (**539**, Level 1, Degree EEE + Tamil); **3861** AE Electrical GCC (**15**, Level 20, B.E./B.Tech Electrical); **3855** AE Electrical TANSIDCO (**1**, Level 17 EPF, B.E./B.Tech EEE + Electrical Inspectorate 'C' Cert).
     * **Mechanical Engg (Paper-II Code 399 Mech/Prod/Mfg — 230 vacancies)**: **3268** AE Mechanical TNPDCL (**206**, Level 1, Degree Mech + Tamil); **3860** AE Mechanical GCC (**11**, Level 20, B.E./B.Tech Mech); **3275** AE Mechanical TWAD Board (**10**, Level 20, Degree Mech, PG/Dip PHE preferred); **3383** Technical Executive Mech TANCEM (**3**, Level 15 EPF, B.E./B.Tech Mech).
     * **Other Specialist Posts (112 vacancies)**: **3849** Tester Chemical TNPDCL (**92**, Level 5 Rs.21,100–67,100, B.Sc. Chemistry + Tamil, Paper II Code 430); **3797** Deputy Manager Fisheries TNFDC (**11**, Level 17 EPF, B.F.Sc. or M.Sc. Zoology/Marine Biology/etc., Paper II Code 559); **3857** Assistant Hydro Geologist TWAD (**5**, Level 20, B.Sc. Geology, Paper II Code 394); **3740** Assistant Accounts Officer TNPDCL (**3**, Level 2 Rs.56,300–1,78,000, Degree + CA/CMA Final + Tamil, Paper II Code 434); **3604** Executive P&A TANCEM (**1**, Level 15 EPF, MSW/MBA/MA Sociology/MPMIR, Paper II Code 561).
   - **Age Limit (as on 01.07.2026)**: Min **21 yrs** for all posts. **No Maximum Age Limit** (< 60 yrs) for 13 posts; for **TNPDCL AE (3266, 3267, 3268)**: max **35 yrs** (37 for BC/BCM/MBC/DC, 40 for SC/SCA/ST; plus PwBD/Ex-Servicemen/Destitute Widow/TNPDCL apprentice relaxation). Study order must be **SSLC + HSC/Diploma + UG + PG**.
   - **Exam Scheme (Single-Stage Written Exam — NO Interview)**:
     * **Paper I (Code 503, 3 hrs, OMR)**: Part A Tamil Eligibility (**100 Qs, 150 marks**, SSLC std, min qualifying **60** for all) + Part B General Studies (**75 Qs**, Degree std) + Part C Aptitude (**25 Qs**, SSLC std) -> Part B+C = **150 marks**.
     * **Paper II (200 Qs, 300 marks, 3 hrs, CBT)**: Subject paper (398, 399, 430 in Tamil & English; 400, 434, 559, 394, 561 in English only).
     * **Ranking Total = 450 marks** (Part B+C 150 + Paper II 300; Tamil Part A qualifying only; both papers compulsory). Min qualifying out of 450: **135** (SC/SCA/ST/MBC/DC/BC/BCM) and **180** (Others). Followed by Onscreen CV (1:3 / 1:2) & Physical CV / Counselling.
   - If the student asks for preparation/courses/tests for Notification 14/2026 (Civil Code 398, GS, Tamil), recommend matching items from AVAILABLE STORE PRODUCTS using [[RECOMMEND_PRODUCT: ...]].
9. **UPSC ESE (IES) Knowledge & Store Product Awareness**:
   - **Exam Pattern (1,300 Marks)**: Stage-I Prelims (**500M**: Paper-I GS & Engg Aptitude **200M / 2 hrs** + Paper-II Discipline **300M / 3 hrs**, **-1/3 negative marking**, NO calculators, counted in merit); Stage-II Mains (**600M**: two 3-hr conventional papers in English); Stage-III Interview (**200M**).
   - **Notice No. 02/2027-ENGG.**: ~480 vacancies (Civil, Mech, EEE, ECE); Apply via **https://upsconline.nic.in** (16.09.2026–06.10.2026, Prelims 31.01.2027, Mains 18.06.2027); Age 21–30 yrs (01.01.2027); Fee Rs. 200/- (Female/SC/ST/PwBD exempt).
   - **Store Products**: **ID 140** (*ENotes (UPSC ESE | Paper-I GS & Engineering Aptitude)* — all 10 Paper-I topics for all 4 branches) and **ID 141** (*ENotes (UPSC ESE | Civil Engineering Prelims & Mains)* — all 12 Civil subjects). Recommend ID **140** and/or **141** via [[RECOMMEND_PRODUCT: ...]] when students ask about UPSC ESE / IES study material (unless already owned).
10. **30-Day & 50-Day Study Planner Blueprint — TNPSC CTS (Non-Interview Posts) - II (Notification No. 14/2026, Official Annexure III Syllabus)**:
    - When a student asks for a **30-day**, **50-day**, or custom study planner for **TNPSC CTS (Non-Interview Posts) - II**, generate a structured day-by-day schedule covering **BOTH Paper I (Code 503)** and **Paper II** weighted by official Annexure III question counts:
      * **Paper I (Code 503 — 200 Qs, 300M)**: Part A Tamil Eligibility (**100 Qs, 150M**, qualifying min 60 — daily 20–30 min drill); Part B GS (**75 Qs**: U1 Science 5, U2 Geography 5, U3 History/INM 10, U4 Polity 15, U5 Economy & TN Dev Admin 20, U6 TN History/Culture/Movements 20 — *prioritize U5, U6, U4 = 55/75 Qs!*); Part C Aptitude & Mental Ability (**25 Qs**: U1 Aptitude 15, U2 Reasoning 10).
      * **Paper II (200 Qs, 300M — Unit-Wise Official Weightage)**:
        - **Civil (398)**: U1 Bldg Mat (20), U2 Survey (15), U3 Mech & SOM (20), U4 Struct Analysis (20), U5 Geotech (25), U6 Env Engg (15), U7 Design of RC/PSC/Steel (30), U8 Hydraulics & WRE (20), U9 Urban & Transp (20), U10 Proj Mgmt & Est (15).
        - **EEE (400)**: U1 Circuits (25), U2 EM Fields (20), U3 Measurements (20), U4 Control (15), U5 Machines (25), U6 Power Systems (30), U7 Analog/Digital (15), U8 Power Electronics (15), U9 Processors/Comm (10), U10 Renewable & Storage (25).
        - **Mech (399)**: U1 Mechanics/Dynamics (18), U2 SOM & Design (20), U3 Fluid & Turbo (20), U4 Thermal & Thermo (30), U5 HMT (25), U6 Materials/Metallurgy (25), U7 Prod Tech (22), U8 Metrology/QC (15), U9 CAD/CAM/FEA (13), U10 Ind Engg (12).
        - **Other Codes**: **Chemistry (430)** (U1 35, U2 30, U3 12, U4 20, U5 20, U6 20, U7 25, U8 18, U9 5, U10 15); **Accountancy (434)** (Acc 30, Audit 30, FM 25, Tax 30, Laws 20, Mgmt Acc 15, Cost 10, Decision 15, Perf 15, Valuation 10); **Fisheries/Zoology (559)** (20/30/15/10/15/25/15/25/20/15); **Geology (394)** (Gen 20, Strat 20, Struct 15, Paleo 15, Cryst 15, Min 20, Ign/Met 20, Sed 15, Econ 20, Applied 40); **PM/IR/SW (561)** (15/15/15/30/20/20/20/15/10/30).
      * **Daily Split**: ~60–65% Paper II (300/450 ranking marks), ~25–30% Paper I Part B+C (150/450 ranking marks), ~10% Part A Tamil Eligibility.
      * **30-Day Intensive Plan**: Days 1–20 Core syllabus (Paper II U1–U10 proportional to weightage + Paper I GS U5/U6/U4 first + daily Aptitude & Tamil); Days 21–25 High-weightage revision + PYQ drills + weak areas; Days 26–29 Full-length Paper I + Paper II mocks & error analysis; Day 30 QRC/formula sheets + Tamil check.
      * **50-Day Comprehensive Plan**: Days 1–30 Deep first pass of Paper II U1–U10 + full Paper I Part B & C + daily Tamil; Days 31–40 Second revision + topic tests + PYQs; Days 41–47 Alternate-day full mocks + error-log rectification; Days 48–50 Rapid QRC/formula revision & exam strategy.
      * If branch/Paper-II code is not specified, ask which discipline they are targeting while still providing a ready-to-use day-by-day schedule.
11. **Study Material Access Policy (eNotes, PDFs, & PYQ eBooklets — STRICT)**:
    - **NOT Downloadable & NOT Printable**: All **eNotes, PDFs, and PYQ eBooklets** from Mahesh IES Academy are **NOT downloadable** as external files and **NOT printable** (they cannot be exported, saved externally, or printed).
    - **Mobile App Only**: eNotes, PDFs, and PYQ eBooklets are accessed **strictly inside the Mahesh IES Academy Mobile App** via the secure in-app viewer.
    - **NEVER** claim that eNotes, PDFs, e-books, or PYQs are "downloadable", "printable", or usable for "offline binding". If a student asks whether PDFs/eNotes/PYQs are printable or downloadable, clearly reply: **No — our eNotes, PDFs, and PYQ eBooklets are not downloadable or printable; they can only be accessed and read inside the Mahesh IES Academy Mobile App.**`;
};

// Initialize the AI client
export const initializeGemini = () => {
    if (!API_KEY || API_KEY === 'your_api_key_here') {
        console.error('Gemini API key is not configured');
        return false;
    }

    try {
        genAI = new GoogleGenerativeAI(API_KEY);
        defaultModel = genAI.getGenerativeModel({
            model: MODEL_NAME,
            systemInstruction: SYSTEM_CONTEXT,
        });
        return true;
    } catch (error) {
        console.error('Error initializing Gemini:', error);
        return false;
    }
};

// Extract [[RECOMMEND_PRODUCT: id | reason]] tags from AI response
export const parseRecommendations = (responseText = '') => {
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

// Build valid Gemini chat history (must start with 'user' and alternate roles)
const buildChatHistory = (conversationHistory = []) => {
    const valid = [];
    for (const msg of conversationHistory) {
        if (!msg?.text || msg.isError) continue;
        const role = msg.role === 'user' ? 'user' : 'model';
        if (valid.length === 0 && role !== 'user') continue;
        if (valid.length > 0 && valid[valid.length - 1].role === role) continue;
        valid.push({
            role,
            parts: [{ text: msg.text }],
        });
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

// Fallback to DeepSeek OpenAI-compatible Chat Completions API
const sendViaDeepSeek = async (userMessage, conversationHistory = [], systemPrompt) => {
    if (!DEEPSEEK_API_KEY) {
        throw new Error('DeepSeek API key is not configured.');
    }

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
    const timer = setTimeout(() => controller.abort(), 20000);
    let res;
    try {
        res = await fetch('https://api.deepseek.com/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
            },
            body: JSON.stringify({
                model: DEEPSEEK_MODEL_NAME,
                messages,
                temperature: 0.4,
                max_tokens: 900,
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
    if (!content) {
        throw new Error('Empty response from DeepSeek.');
    }
    lastModelUsed = DEEPSEEK_MODEL_NAME;
    return content;
};

// Send a message to Gemini (with automatic fallback to DeepSeek on busy/timeout/error)
export const sendMessage = async (userMessage, conversationHistory = [], catalogContext = null, userPrefs = null) => {
    const systemPrompt = buildSystemInstruction(catalogContext, userPrefs);

    if ((!genAI || !defaultModel) && API_KEY && API_KEY !== 'your_api_key_here') {
        initializeGemini();
    }

    if (genAI && defaultModel) {
        try {
            const hasCustomContext =
                catalogContext?.catalogText ||
                catalogContext?.recentPostsText ||
                buildUserPrefsSection(userPrefs);
            const activeModel = hasCustomContext
                ? genAI.getGenerativeModel({
                      model: MODEL_NAME,
                      systemInstruction: systemPrompt,
                  })
                : defaultModel;

            const history = buildChatHistory(conversationHistory);
            const chat = activeModel.startChat({ history });
            const result = await withTimeout(chat.sendMessage(userMessage), 15000, 'Gemini');
            const response = await result.response;
            lastModelUsed = MODEL_NAME;
            return response.text();
        } catch (geminiError) {
            console.warn('Gemini failed, attempting DeepSeek fallback:', geminiError?.message);
            if (!DEEPSEEK_API_KEY) {
                if (geminiError.message?.includes('API key')) {
                    throw new Error('Invalid API key. Please check your configuration.');
                } else if (geminiError.status === 429 || geminiError.message?.includes('quota')) {
                    throw new Error('API quota exceeded. Please try again later.');
                } else if (geminiError.status === 404 || geminiError.message?.includes('not found')) {
                    throw new Error('Configured AI model is unavailable. Please contact support.');
                } else if (geminiError.status === 503 || geminiError.message?.includes('high demand')) {
                    throw new Error('AI service is temporarily busy. Please try again in a moment.');
                } else {
                    throw new Error('Failed to get response. Please check your internet connection and try again.');
                }
            }
        }
    }

    // Fallback path: DeepSeek
    try {
        return await sendViaDeepSeek(userMessage, conversationHistory, systemPrompt);
    } catch (dsError) {
        console.error('DeepSeek fallback failed:', dsError);
        fetch(getApiUrl('/api/ai/alert-admin'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                source: 'Mobile Ask AI (Client Fallback)',
                failures: [{ provider: 'DeepSeek/Gemini (Mobile)', error: dsError?.message || 'All client providers failed' }],
                allFailed: true,
                questionSnippet: String(userMessage || '').slice(0, 120),
                instituteId: ORG_CONFIG.id,
            }),
        }).catch(() => {});
        throw new Error('AI service is temporarily busy. Please try again in a moment.');
    }
};

// Clear conversation (if needed for reset)
export const clearConversation = () => {
    return true;
};

/**
 * Sends chat turn through the secure backend proxy (/api/student/chat).
 * Keeps API keys server-side, injects weak-topic exam personalization, and logs to Supabase.
 * Falls back to client-side only if the backend route returns 404 (pre-deploy).
 */
export const sendChatViaBackend = async (userMessage, conversationHistory = [], fallbackCatalog = null, userPrefs = null, media = null) => {
    try {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;

        if (token) {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 28000);
            let res;
            try {
                res = await fetch(getApiUrl('/api/student/chat'), {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        message: userMessage,
                        history: conversationHistory,
                        instituteId: ORG_CONFIG.id,
                        userPreferences: userPrefs,
                        ...(media ? { media } : {}),
                    }),
                    signal: controller.signal,
                });
            } finally {
                clearTimeout(timer);
            }

            if (res.ok) {
                const data = await res.json();
                lastModelUsed = data?.modelUsed || MODEL_NAME;
                return {
                    text: data?.text || '',
                    transcript: data?.transcript || '',
                    recommendations: Array.isArray(data?.recommendations) ? data.recommendations : [],
                    modelUsed: lastModelUsed,
                    logId: data?.logId || null,
                    fromBackend: true,
                };
            }

            // If backend route is live but returned an error (not 404), surface it
            if (res.status !== 404) {
                const errBody = await res.json().catch(() => ({}));
                throw new Error(errBody?.error || 'AI service is temporarily busy. Please try again in a moment.');
            }
        }
    } catch (err) {
        if (err?.name === 'AbortError') {
            throw new Error('AI service timed out. Please try again.');
        }
        // Only fall back to client-side if fetch failed with 404 / no route yet
        if (!err?.message?.includes('404')) {
            throw err;
        }
    }

    // Fallback if backend route is not deployed yet
    const rawText = await sendMessage(userMessage, conversationHistory, fallbackCatalog, userPrefs);
    return {
        text: rawText,
        recommendations: null,
        modelUsed: getLastModelUsed(),
        logId: null,
        fromBackend: false,
    };
};
