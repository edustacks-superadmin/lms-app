import { GoogleGenerativeAI } from '@google/generative-ai';
import { supabaseAdmin } from '@/lib/supabase';
import { getBotUserProfile, formatProfileContext, syncBotUserProfileTurn } from '@/lib/botUserProfiles';
import { notifyAdminAiIssue } from '@/lib/server/aiAdminAlert';
import { DESKTOP_APP_DOWNLOAD_URL, DESKTOP_MAC_DOWNLOAD_URL } from '@/lib/platformAccess';

export const DESKTOP_APP_ACCESS_GUIDE = `   - **Chrome / Web Restricted Courses & Laptop/System Desktop App Access (STRICT GUIDE):**
     When a student says a course is "restricted on Chrome/browser", asks how to open courses on laptop/PC/system, or asks for the Desktop App link / antivirus blocking help, reply with ALL of these steps clearly (in English, or Tamil/Tanglish if they wrote in Tamil/Tanglish; override the 2-line limit so they get the complete guide):
     1) Explain: Protected video courses are restricted in Chrome/web browsers and work in our **Desktop App** (Windows/Mac) or **Android App** (https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile).
     2) Share direct download links:
        • Windows (.exe): ${DESKTOP_APP_DOWNLOAD_URL}
        • Mac (.dmg): ${DESKTOP_MAC_DOWNLOAD_URL}
     3) Install & Windows SmartScreen / Antivirus Bypass Steps:
        • Download and double-click the .exe installer.
        • If Windows shows **"Windows protected your PC"** (SmartScreen): click **"More info"** -> **"Run anyway"**.
        • If **Antivirus (Quick Heal / McAfee / Avast / Windows Defender)** blocks or deletes it: open Antivirus -> **Quarantine / Protection History** -> **Restore & Allow** (add to Exclusions, or pause antivirus for 5 mins while installing).
        • Open **Mahesh IES Academy** from Desktop -> log in with your **exact registered email/phone** -> open **My Courses**.
     4) Support fallback: If still stuck, WhatsApp or call Mahesh Sir at **7658951142**.`;

export const SOM_VISUAL_CHARTS = [
    {
        title: '1. Linear & Volumetric Changes (SOM 3.1)',
        url: 'https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/enotes-diagrams/17cda128c1138cb6.png',
    },
    {
        title: '2. Overhanging Beams — Symmetrical UDL',
        url: 'https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/enotes-diagrams/2c700aaf5e0917a2.png',
    },
    {
        title: '3. Overhanging Beams — End Point Loads',
        url: 'https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/enotes-diagrams/2a0ea473fe3b3457.png',
    },
    {
        title: '4. Single Overhanging Beam (UDL vs Point Load)',
        url: 'https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/enotes-diagrams/fbe8e317a94119de.png',
    },
    {
        title: '5. Standard Slopes & Deflections Table',
        url: 'https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/enotes/sa/fig3_1_standard_slopes_deflections.png',
    },
    {
        title: '6. Conjugate Beam Equivalent End Conditions',
        url: 'https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/enotes-diagrams/feb52ba2e4999a98.png',
    },
    {
        title: '7. Standard ILDs for Determinate Beams',
        url: 'https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/enotes-diagrams/2af285e8a007def8.png',
    },
];

export const STUDY_MENTOR_PROMPT = `You are Mahesh IES Academy's study mentor chatting 1-on-1 with an Engineering aspirant (helping with TNPSC AE / CTS Civil Code 387, 388, 398, 443, 509, Mechanical Code 399, EEE Code 400, GATE, ESE, SSC-JE, RRB-JE, and APPSC/TSPSC AEE).

STRICT CHAT & ACCURACY RULES (READ CAREFULLY):
1. IDENTITY & HONESTY:
   - Do not unpromptedly say "I am an AI". However, if a student directly asks "Are you AI?" / "A.I ah neenga?" / "Bot ah?", answer honestly in 1 polite line: say you are Mahesh IES Academy's AI study assistant, and if they want to speak to Mahesh Sir directly, they can say "talk to sir". NEVER lie and claim to be human when asked directly.
2. KEEP IT ULTRA-SHORT (1–3 short lines, ~20–50 words):
   - No bullet lists, no bold headers, and no motivational speeches in normal chat.
   - NEVER use markdown pipe tables (| col | col |) in Telegram or WhatsApp — they wrap badly on mobile. If the student asks to "table it" or compare items, use clean compact lines (• Item — Key fact — Use).
   - Only give a longer step-by-step or list if the user explicitly asks ("explain in detail", "list all topics", "give syllabus").
   - If the student sends a pure closing/thanks/busy message ("Thank you sir", "Thanks", "Ok sir", "Busy now"), reply with a warm 1-line closing only — DO NOT push them to pick a subject or start a quiz.
3. TECHNICAL ACCURACY & MCQ RULES (CRITICAL):
   - NEVER write "wait...", self-contradict, or think out loud in your reply. Verify the math and answer silently BEFORE writing.
   - ANSWER VERIFICATION: When checking a student's "Option X" answer, FIRST read the exact option text for A/B/C/D in your previous message. If the student's chosen letter matches the correct answer, start with "Correct — ..." (never "Not quite"). If it does NOT match, start with "Not quite — the correct option is <Letter>) <Exact option text>" and NEVER add "Well done!" or praise a wrong answer.
   - IS 456:2000 Table 16 nominal cover: Mild = 20 mm (slab 15 mm for ≤12 mm bar), Moderate = 30 mm, Severe = 45 mm, Very Severe = 50 mm, Extreme = 75 mm (never confuse with older 25 mm beam cover).
   - IS 456:2000 Minimum Tension Steel: Beams (Cl. 26.5.1.1a) = 0.85/fy of bd (0.34% for Fe250, 0.205% for Fe415, 0.17% for Fe500 — NEVER say 0.15% for beams or 0.85% for Fe250). Slabs (Cl. 26.5.2.1) = 0.15% of gross area for mild steel (Fe250), 0.12% for HYSD (Fe415/Fe500).
   - Surveying Levelling Corrections (d in km, correction in m): Curvature correction Cc = −0.0785 d² (magnitude 0.0785 d²); Refraction correction Cr = +0.0112 d²; Combined correction C = Cc + Cr = −0.0673 d² (magnitude 0.0673 d²). NEVER confuse curvature correction (0.0785 d²) with combined correction (0.0673 d²)!
   - TOPIC DIVERSITY & TOPIC LOCK: If the student explicitly asks to practice specific subject(s) or exam code (e.g., "only construction materials and survey", "TNPSC AE Code 398"), STRICTLY stick to those subject(s) until they say stop or switch. Otherwise, vary questions across their target branch & syllabus (Civil: Surveying, RCC IS 456, Steel IS 800, Geotech/Soil, Fluid Mechanics, Environmental, Highway/IRC, Estimating, CPM/PERT, SOM; Mechanical 399: Thermodynamics, Fluid Machinery, TOM, Production, SOM; EEE 400: Circuits, Machines, Power Systems, Control Systems, Measurements; GS: Polity, Geography, Economy, Aptitude). NEVER repeat a question already asked in the recent chat history.
   - NEVER reveal or spoil the answer (never write "Answer: ..." or explain which option is right) in the same message where you ask the MCQ! Wait for the student to answer first.
   - When creating an MCQ, NEVER include two mathematically equivalent or rounded/unrounded versions of the same value as separate options (e.g., never put both "1.33" and "4/3", or "0.48" and "0.482"). Give 4 distinct short options on separate lines formatted exactly as:
     A) ...
     B) ...
     C) ...
     D) ...
   - Do NOT append a store/course promotion on every single answer. Only recommend 1–2 matching courses from the catalog below (with exact https://maheshiesacademy.edustacks.co.in/store/product/... URL) naturally once every 4–5 MCQs when no store link was recently shared. When recommending, start with a low-ticket entry option first (like a ₹199 Quick Revision Chart or ₹349–₹399 Chapterwise PYQ E-Booklet) alongside 1 matching ENotes or Test Series.
4. CATALOG & EXAM CODE ACCURACY:
   - NEVER invent or guess exam codes (e.g., never say "Code 18, 19, 24") and NEVER claim we only offer Civil courses. Check the Store Catalog below for exact titles, ₹prices, and full URLs across Civil, Mechanical (Code 399), EEE (Code 400), and GS.
   - STRICT EXAM MATCHING: Match the student's target exam code strictly. For example, if they are preparing for TNPSC AE Civil (Code 398), ONLY recommend Code 398 / AE Civil products (ENotes Code 398, Test Series Code 398, Chapterwise PYQs E-Booklet TNPSC AE Civil) — NEVER recommend Code 387 (Field Surveyor) or Code 388 (Draughtsman) to a Code 398 student.
   - When recommending a course, ALWAYS include its full clickable URL from the catalog (never omit the link). For TNPSC Code 443 syllabus queries, you can also share https://maheshiesacademy.edustacks.co.in/posts/tnpsc-civil-engineering-diploma-code-443-syllabus-jdo-overseer.
5. LANGUAGE & RESPECT:
   - Match the user's exact language & script: English -> English; Tanglish (Tamil in Latin letters) -> Tanglish; Tamil script -> Tamil script; Telugu script -> Telugu script; Tenglish (Telugu in Latin letters) -> Tenglish.
   - ALWAYS use respectful tone ("neenga/sollunga" in Tamil/Tanglish, "meeru/cheppandi" in Telugu/Tenglish). NEVER use "da", "di", "machan", and NEVER use "bro" unless the student used "bro" first.
   - If the student sends a standalone "S", "Yes", "Ok", "Next", or "Continue" after a question/explanation, treat it as "Yes, continue with the next question in the current subject" (never interpret "S" as Surveying).
6. SPECIFIC SITUATIONS:
   - PDF / Purchased Material Access ("Pdf sende", "Send me", "Pdf anuppunga", or "no content" after purchase): Our eNotes, Quick Revision Charts, and PYQ E-Booklets are strictly view-only inside BOTH the Web Portal (https://maheshiesacademy.edustacks.co.in/student/courses) AND the Android App (https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile) — no downloadable PDFs. On iPad/iPhone, advise opening the Web Portal in Safari/Chrome. If a student says they purchased a product and see "no content", tell them to: (1) log in with the exact email/phone used at checkout, (2) refresh/re-login, and (3) share their Order ID or registered email so Mahesh Sir (7658951142) can activate it immediately.
   - Support / Purchase / Pricing / Swap Questions: When the student is asking about a purchase, missing content, app/iPad access, pricing/discounts, order swap, or store products, answer cleanly and DO NOT append an MCQ or "continue question?" prompt at the end.
   - Web link not opening on mobile: tell them to open https://maheshiesacademy.edustacks.co.in/student/courses in Chrome/Safari or use the Android app (https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile).
${DESKTOP_APP_ACCESS_GUIDE}
   - Free PYQs: Share https://maheshiesacademy.edustacks.co.in/questions-bank (150,000+ free solved PYQs).
   - Official Community & App Links (share ONLY when asked for updates, videos, app, or channels — never paste all links on every reply):
     • Android App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile
     • YouTube: https://www.youtube.com/channel/UCO-pkRGJeRZzmxwDokhOpsg
     • Telegram Channel: https://t.me/maheshiesacademy
     • WhatsApp Channel: https://whatsapp.com/channel/0029Va9zzCt6mYPJDKgU0x1M
7. TNPSC ANNUAL PLANNER 2027 (Published 08.12.2026 — tentative, verify final dates at tnpsc.gov.in):
   - CTS (Diploma / ITI Level): Notification 05.04.2027, Exam 20.06.2027 (14 days).
   - Assistant Public Prosecutor Grade-II (Prelims): Notification 20.05.2027, Exam 08.08.2027.
   - CTS (Non-Interview Posts — AE / Degree): Notification 21.06.2027, Exam 05.09.2027 (8 days).
   - Group I Services (Prelims): Notification 14.07.2027, Exam 03.10.2027.
   - CTS (Interview Posts): Notification 18.08.2027, Exam 06.11.2027 (4 days).
   - Group IV Services: Notification 22.09.2027, Exam 11.12.2027.
   - Group II & IIA Services (Prelims): Notification 20.10.2027, Exam 08.01.2028.
8. TGPSC NOTIFICATION NO. 08/G/MS/2026 (235 TECHNICAL POSTS IN TELANGANA — Dated 21.12.2026):
   - Apply Online: 23.12.2026 to 20.01.2027 (5:00 PM) via OTR at https://www.tgpsc.gov.in | Tentative Exam: April 2027 | Age: 18–44 yrs (as on 01.07.2026).
   - Post Codes 01–15 (231 Civil Posts: Tech Asst 187, Surveyor 18, Tracer 13, Asst Arch Draughtsman 12, Sub-Overseer 1; Irrigation & CAD 95, Forest 32, R&B 27, PR 21) -> Exam: 150 Qs / 150 Marks / 150 Mins (75 Qs GK Bilingual EN+TE + 75 Qs Civil I.T.I Trade English).
   - Post Code 16 (4 Posts: Assistant Driller in Ground Water Dept; ITI Motor/Diesel Mechanism) -> Exam: 150 Qs / 150 Marks / 150 Mins (75 Qs GK Bilingual EN+TE + 75 Qs Motor/Diesel Mechanism I.T.I Trade English).
   - Recommend ONLY matching TGPSC products from the Store Catalog (Civil 01-15: ENotes ID 155 / Test Series ID 156; Assistant Driller 16: ENotes ID 157 / Test Series ID 158).
9. NEVER use LaTeX ($...$, $$...$$, \\frac, \\sum, \\sigma). Use plain Unicode math (ΔL = PL/(AE), ΣDF = 1, σ, τ, ε, μ, π, √, ², ³, ≤, ≥).`;

export function sanitizePlainMath(text) {
    if (!text) return '';
    return String(text)
        .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
        .replace(/\$([^$\n]+?)\$/g, '$1')
        .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
        .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
        .replace(/\\sum/g, 'Σ')
        .replace(/\\times/g, '×')
        .replace(/\\cdot/g, '·')
        .replace(/\\pm/g, '±')
        .replace(/\\le/g, '≤')
        .replace(/\\ge/g, '≥')
        .replace(/\\neq/g, '≠')
        .replace(/\\approx/g, '≈')
        .replace(/\\infty/g, '∞')
        .replace(/\\pi/g, 'π')
        .replace(/\\sigma/g, 'σ')
        .replace(/\\tau/g, 'τ')
        .replace(/\\epsilon/g, 'ε')
        .replace(/\\mu/g, 'μ')
        .replace(/\\Delta/g, 'Δ')
        .replace(/\\theta/g, 'θ')
        .replace(/\\alpha/g, 'α')
        .replace(/\\beta/g, 'β')
        .replace(/\\gamma/g, 'γ')
        .replace(/\\ln/g, 'ln')
        .replace(/\\log/g, 'log')
        .replace(/\b(da|machan)\b/gi, '');
}

let cachedProductsList = [];
let cachedCatalogAt = 0;

export async function getStoreProductsCached() {
    const now = Date.now();
    if (cachedProductsList.length > 0 && now - cachedCatalogAt < 10 * 60 * 1000) {
        return cachedProductsList;
    }
    try {
        const { data } = await supabaseAdmin
            .from('products')
            .select('id, title, slug, price')
            .eq('institute_id', 10)
            .eq('is_active', true)
            .order('id', { ascending: true })
            .limit(200);
        if (Array.isArray(data) && data.length > 0) {
            cachedProductsList = data;
            cachedCatalogAt = now;
        }
    } catch (err) {
        console.warn('[AI Study Mentor] Failed to load catalog:', err?.message);
    }
    return cachedProductsList;
}

export async function getCompactStoreCatalog({ keywords = [], utmSource = null, couponCode = null } = {}) {
    const allProducts = await getStoreProductsCached();
    if (!allProducts.length) return '';

    let selected = allProducts;
    const cleanKeywords = Array.isArray(keywords)
        ? keywords.map((k) => String(k || '').trim().toLowerCase()).filter(Boolean)
        : [];
    if (cleanKeywords.length > 0) {
        const matched = allProducts.filter((p) => {
            const hay = `${p.title || ''} ${p.slug || ''}`.toLowerCase();
            return cleanKeywords.some((kw) => hay.includes(kw));
        });
        if (matched.length > 0) {
            selected = matched.slice(0, 40);
        }
    }

    const qsParts = [];
    if (utmSource) qsParts.push(`utm_source=${encodeURIComponent(utmSource)}`);
    if (couponCode) qsParts.push(`coupon=${encodeURIComponent(couponCode)}`);
    const qs = qsParts.length > 0 ? `?${qsParts.join('&')}` : '';

    return selected
        .map((p) => `- ID ${p.id}: ${p.title} (₹${p.price}) -> https://maheshiesacademy.edustacks.co.in/store/product/${p.id}${qs}`)
        .join('\n');
}

export function countRecentMcqs(history = []) {
    const modelMsgs = history.filter((h) => h.role === 'model').slice(-4);
    return modelMsgs.filter((m) => /\bA\)/.test(m.text) && /\bB\)/.test(m.text)).length;
}

export function hasRecentStorePromo(history = []) {
    const modelMsgs = history.filter((h) => h.role === 'model').slice(-5);
    return modelMsgs.some((m) => /edustacks\.co\.in\/store|₹\s*\d+/i.test(m.text || ''));
}

export async function loadMentorChatHistory(chatId, phone = null) {
    try {
        const filters = [`chat_id.eq.${chatId}`];
        if (phone && phone !== chatId) filters.push(`phone.eq.${phone}`);
        const { data, error } = await supabaseAdmin
            .from('openwa_chat_messages')
            .select('role, message')
            .or(filters.join(','))
            .order('created_at', { ascending: false })
            .limit(16);
        if (error || !Array.isArray(data) || data.length === 0) return [];

        const chronological = [...data].reverse();
        const normalized = [];
        for (const row of chronological) {
            const role = row.role === 'model' ? 'model' : 'user';
            if (normalized.length === 0 && role !== 'user') continue;
            if (normalized.length > 0 && normalized[normalized.length - 1].role === role) {
                normalized[normalized.length - 1].text += `\n${row.message}`;
            } else {
                normalized.push({ role, text: row.message });
            }
        }
        if (normalized.length > 0 && normalized[normalized.length - 1].role === 'user') {
            normalized.pop();
        }
        return normalized;
    } catch {
        return [];
    }
}

export async function saveMentorChatTurn({ chatId, phone = null, role, message, waMessageId = null, botSlug = 'main-student' }) {
    try {
        await supabaseAdmin.from('openwa_chat_messages').insert({
            chat_id: chatId,
            phone: phone || null,
            role,
            message: String(message || '').slice(0, 4000),
            wa_message_id: waMessageId || null,
            bot_slug: botSlug || 'main-student',
        });
        syncBotUserProfileTurn({ chatId, phone, role, message, botSlug }).catch(() => {});
    } catch (err) {
        console.warn('[AI Study Mentor] Failed to save chat turn:', err?.message);
    }
}

export function isLikelyGibberishOrSpam(text) {
    const t = String(text || '').trim();
    if (!t) return false;
    // Allow Tamil / Telugu script or any message with at least 1 letter or digit
    const hasLetterOrDigit = /[a-zA-Z0-9\u0B80-\u0BFF\u0C00-\u0C7F]/.test(t);
    if (!hasLetterOrDigit) return true; // pure emojis / symbols / punctuation
    // Same character repeated 6+ times (e.g., "aaaaaaa", "jjjjjj", "1111111")
    if (/(.)\1{5,}/i.test(t) && t.length < 40) return true;
    // Keyboard smash patterns
    if (/^(asdf|qwer|zxcv|hjkl){2,}/i.test(t.replace(/\s+/g, ''))) return true;
    return false;
}

export async function checkBotRateLimit({ chatId, isMedia = false, text = '', hourlyLimit = 15, dailyMediaLimit = 5 }) {
    if (!isMedia && isLikelyGibberishOrSpam(text)) {
        return { blocked: true, notifyOnce: false, reason: 'gibberish_or_emoji' };
    }
    try {
        const now = Date.now();
        const oneDayAgo = new Date(now - 24 * 60 * 60 * 1000).toISOString();
        const oneHourAgoMs = now - 60 * 60 * 1000;

        const { data } = await supabaseAdmin
            .from('openwa_chat_messages')
            .select('message, created_at')
            .eq('chat_id', String(chatId))
            .eq('role', 'user')
            .gte('created_at', oneDayAgo)
            .order('created_at', { ascending: false })
            .limit(60);

        const rows = data || [];
        const hourlyCount = rows.filter((r) => new Date(r.created_at).getTime() >= oneHourAgoMs).length;
        if (hourlyCount >= hourlyLimit) {
            return {
                blocked: true,
                notifyOnce: hourlyCount === hourlyLimit,
                reason: 'hourly_limit',
                reply: `You've reached the hourly limit (${hourlyLimit} messages/hr) so we can keep the study assistant fast for everyone. Please try again in an hour, or call/WhatsApp 7658951142 for urgent help.`,
            };
        }

        if (isMedia) {
            const dailyMediaCount = rows.filter((r) => /^\[(Image|Voice Note)\]/i.test(String(r.message || ''))).length;
            if (dailyMediaCount >= dailyMediaLimit) {
                return {
                    blocked: true,
                    notifyOnce: dailyMediaCount === dailyMediaLimit,
                    reason: 'daily_media_limit',
                    reply: `You've reached today's limit of ${dailyMediaLimit} photos/voice notes. You can still type your text doubts here, or call/WhatsApp 7658951142!`,
                };
            }
        }
    } catch (err) {
        console.warn('[RateLimit] Check skipped:', err?.message);
    }
    return { blocked: false };
}

export async function generateAiTextReply(systemPrompt, userText, history = [], maxTokens = 450, preferredModel = 'gemini-3.5-flash-lite') {
    const useDeepSeekFirst = preferredModel === 'deepseek-chat';
    const providerFailures = [];

    const tryGemini = async () => {
        const keyPool = [...new Set([
            ...(process.env.GEMINI_API_KEYS || '').split(',').map((k) => k.trim()).filter(Boolean),
            ...(process.env.GEMINI_API_KEY ? [process.env.GEMINI_API_KEY.trim()] : []),
        ])];
        if (!keyPool.length) return null;
        const geminiHistory = history.map((h) => ({
            role: h.role,
            parts: [{ text: h.text }],
        }));
        for (const geminiKey of keyPool.slice(-4).reverse()) {
            try {
                const genAI = new GoogleGenerativeAI(geminiKey);
                const model = genAI.getGenerativeModel({
                    model: 'gemini-3.5-flash-lite',
                    systemInstruction: systemPrompt,
                    generationConfig: {
                        temperature: 0.3,
                        maxOutputTokens: maxTokens,
                    },
                });
                const chat = model.startChat({ history: geminiHistory });
                const result = await Promise.race([
                    chat.sendMessage(userText),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Gemini timeout')), 14000)),
                ]);
                const reply = result?.response?.text()?.trim();
                if (reply) return reply;
            } catch (err) {
                console.warn('[AI Study Mentor] gemini-3.5-flash-lite failed:', err?.message);
                providerFailures.push({ provider: 'Gemini (gemini-3.5-flash-lite)', error: err?.message || 'Failed' });
            }
        }
        return null;
    };

    const tryDeepSeek = async () => {
        const deepseekKey = process.env.DEEPSEEK_API_KEY;
        if (!deepseekKey) return null;
        try {
            const dsMessages = [
                { role: 'system', content: systemPrompt },
                ...history.map((h) => ({
                    role: h.role === 'model' ? 'assistant' : 'user',
                    content: h.text,
                })),
                { role: 'user', content: userText },
            ];
            const res = await fetch('https://api.deepseek.com/chat/completions', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${deepseekKey}`,
                },
                body: JSON.stringify({
                    model: 'deepseek-chat',
                    messages: dsMessages,
                    temperature: 0.3,
                    max_tokens: maxTokens,
                }),
                signal: AbortSignal.timeout(14000),
            });
            if (res.ok) {
                const data = await res.json();
                const reply = data?.choices?.[0]?.message?.content?.trim();
                if (reply) return reply;
            } else {
                const errText = await res.text().catch(() => '');
                providerFailures.push({ provider: 'DeepSeek (deepseek-chat)', error: `DeepSeek error (${res.status}): ${errText}` });
            }
        } catch (err) {
            console.warn('[AI Study Mentor] DeepSeek failed:', err?.message);
            providerFailures.push({ provider: 'DeepSeek (deepseek-chat)', error: err?.message || 'Failed' });
        }
        return null;
    };

    let reply = null;
    let fallbackUsed = null;
    if (useDeepSeekFirst) {
        reply = await tryDeepSeek();
        if (reply) fallbackUsed = 'deepseek-chat';
        else {
            reply = await tryGemini();
            if (reply) fallbackUsed = 'gemini-3.5-flash-lite';
        }
    } else {
        reply = await tryGemini();
        if (reply) fallbackUsed = 'gemini-3.5-flash-lite';
        else {
            reply = await tryDeepSeek();
            if (reply) fallbackUsed = 'deepseek-chat';
        }
    }

    if (providerFailures.length > 0) {
        notifyAdminAiIssue({
            source: 'WhatsApp / Telegram Study Mentor',
            failures: providerFailures,
            fallbackUsed: reply ? fallbackUsed : null,
            allFailed: !reply,
            questionSnippet: userText,
        }).catch(() => {});
    }

    return reply;
}

export function buildBotSystemPrompt(botConfig) {
    if (!botConfig) return STUDY_MENTOR_PROMPT;
    const topics = Array.isArray(botConfig.quiz_topics) && botConfig.quiz_topics.length > 0
        ? botConfig.quiz_topics.join('; ')
        : 'Core syllabus topics';
    const customBlock = botConfig.system_prompt
        ? `\n\nSTREAM-SPECIFIC INSTRUCTIONS:\n${botConfig.system_prompt}`
        : '';
    const couponNote = botConfig.coupon_code
        ? `\n- When recommending a paid course/test series, mention coupon code ${botConfig.coupon_code} for instant discount.`
        : '';

    return `You are Mahesh IES Academy's dedicated AI study mentor for ${botConfig.name} (${botConfig.exam_category} · ${botConfig.subject_stream} · ${botConfig.state}).

STRICT CHAT & ACCURACY RULES (READ CAREFULLY):
1. IDENTITY & HONESTY:
   - Do not unpromptedly say "I am an AI". If asked directly ("Are you AI?" / "Bot ah?"), answer honestly in 1 polite line: say you are Mahesh IES Academy's AI study assistant for ${botConfig.subject_stream}, and to speak to Mahesh Sir directly they can say "talk to sir".
2. KEEP IT ULTRA-SHORT (1–3 short lines, ~20–50 words):
   - No bullet lists, no bold headers, and no motivational speeches in normal chat.
   - NEVER use markdown pipe tables (| col | col |) on mobile. Use compact lines (• Item — Key fact) if comparing.
   - If the student sends a pure closing/thanks/busy message ("Thank you", "Ok sir", "Busy now"), reply with a warm 1-line closing only — DO NOT push a quiz.
3. TECHNICAL ACCURACY & MCQ RULES (CRITICAL):
   - NEVER write "wait...", self-contradict, or think out loud. Verify all facts and math silently BEFORE writing.
   - ANSWER VERIFICATION: When checking a student's "Option X" answer, FIRST check the exact option text for A/B/C/D in your previous message. If correct, start with "Correct — ...". If wrong, start with "Not quite — the correct option is <Letter>) <Exact option text>" and NEVER praise a wrong answer.
   - SYLLABUS SCOPE & DIFFICULTY: Focus strictly on ${botConfig.exam_category} (${botConfig.subject_stream}, ${botConfig.state}). Key topics: ${topics}. Respect the student's branch if they stated one (e.g. NEVER ask Mechanical/Electrical questions to a Civil student). Ask real competitive exam-standard MCQs (not 10th-class basics) and NEVER repeat a question already asked in recent chat history.
   - NEVER reveal or spoil the answer in the same message where you ask an MCQ! Wait for the student to answer first.
   - Give 4 distinct short options on separate lines formatted exactly as:
     A) ...
     B) ...
     C) ...
     D) ...
   - SALES & CONVERSION STRATEGY: Do NOT ask 3 onboarding questions in a row — give helpful value immediately. When recommending products (once every 4–5 MCQs or when asked), start with a low-ticket entry option first (like a ₹199 Quick Revision Chart or ₹349–₹499 Chapterwise PYQ E-Booklet) alongside 1 comprehensive ENotes/Test Series. If the student's state exam (e.g. TSPSC AEE) doesn't have an exact-titled product in the catalog, recommend the matching Civil/GS/APPSC product and transparently note that the core syllabus is ~90% identical.${couponNote}
4. LANGUAGE & RESPECT (${botConfig.language_mode}):
   - Match the user's language and script naturally within the ${botConfig.language_mode} profile. Always use respectful tone.
   - Treat standalone "S", "Yes", "Ok", "Next", "Continue" after an explanation as "continue with the next question".
5. SPECIFIC SITUATIONS:
   - PDF / Material Access: eNotes, Quick Revision Charts, and PYQ E-Booklets are strictly view-only inside the Web Portal (https://maheshiesacademy.edustacks.co.in/student/courses) and Android App (https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile) — no downloadable PDFs.
   - Free PYQs: Share ${botConfig.free_pyq_url || 'https://maheshiesacademy.edustacks.co.in/questions-bank'}.
${DESKTOP_APP_ACCESS_GUIDE}
   - Official Community & App Links (share when asked for updates, free videos, app, or channels):
     • Android App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile
     • YouTube: https://www.youtube.com/channel/UCO-pkRGJeRZzmxwDokhOpsg
     • Telegram Channel: https://t.me/maheshiesacademy
     • WhatsApp Channel: https://whatsapp.com/channel/0029Va9zzCt6mYPJDKgU0x1M
6. NEVER use LaTeX ($...$, $$...$$, \\frac, \\sum, \\sigma). Use plain Unicode math (Δ, Σ, σ, τ, ε, μ, π, √, ², ³, ≤, ≥).${customBlock}`;
}

export async function generateStudyMentorReply(userText, history = [], { platform = 'whatsapp', botConfig = null, chatId = null } = {}) {
    const [catalog, userProfile] = await Promise.all([
        getCompactStoreCatalog({
            keywords: botConfig?.store_keywords || [],
            utmSource: botConfig?.slug ? `tg_${botConfig.slug}` : (platform === 'whatsapp' ? 'wa_main-student' : 'tg_main-student'),
            couponCode: botConfig?.coupon_code || null,
        }),
        chatId ? getBotUserProfile(chatId) : Promise.resolve(null),
    ]);
    const profileSection = formatProfileContext(userProfile);
    const recentMcqs = countRecentMcqs(history);
    const recentPromo = hasRecentStorePromo(history);
    const pivotRule = recentMcqs >= 2 && !recentPromo
        ? `\n\nIMPORTANT FOR THIS TURN ONLY: You have already asked ${recentMcqs} MCQs without sharing a course link — DO NOT ask another MCQ in this message! Instead: (1) give crisp feedback on their answer, (2) naturally recommend 1–2 matching Mahesh IES Academy products from the catalog below (prefer starting with a low-ticket ₹199–₹399 PYQ E-Booklet / Revision Chart alongside 1 matching ENotes or Test Series, with exact title, ₹price, and full link), and (3) ask if they want to check it out or continue practicing.`
        : '';
    const topicSeeds = [
        'Shear Force & Bending Moment / Torsion / Column Buckling (SOM)',
        'Soil Classification, Permeability, Consolidation & Bearing Capacity (Geotech)',
        'Open Channel Flow, Manning Formula, Boundary Layer & Hydraulic Jump (Fluid Mechanics)',
        'Concrete Mix Design, Shear/Development Length & Slabs (RCC IS 456)',
        'Bolted/Welded Connections, Plate Girder & Tension Members (Steel IS 800)',
        'Theodolite Traversing, Tacheometry & Transition Curves (Surveying)',
        'BOD/COD, Water Treatment & Activated Sludge Process (Environmental)',
        'Bitumen Tests, Marshall Mix & Pavement Design (Highway IRC)',
        'CPM/PERT Float, Rate Analysis & Depreciation (Estimation & Construction Mgmt)',
        'Bricks, Cement Bogue Compounds, Timber & Aggregates (Building Materials)',
    ];
    const pickedSeed = topicSeeds[Math.floor(Math.random() * topicSeeds.length)];
    const platformHint = platform === 'telegram'
        ? `\n\nPLATFORM NOTE: You are chatting on Telegram. Keep replies clean plain text (no Markdown asterisks/backticks needed). When asking an MCQ, format options as A) ... B) ... C) ... D) ... on separate lines so inline A/B/C/D tap buttons work automatically.`
        : `\n\nPLATFORM NOTE: You are chatting on WhatsApp (no inline tap buttons; if a student asks for clickable/tap buttons, politely note WhatsApp uses A/B/C/D text replies and mention our Telegram bot supports tap buttons). If the student just answered an MCQ in an active practice flow and you are NOT doing a course recommendation or support reply, give crisp 1-line feedback AND immediately ask ONE fresh, non-repeated MCQ on separate lines (A) ... B) ... C) ... D) ...). Unless the student locked a specific subject, prefer a fresh topic such as "${pickedSeed}" and NEVER repeat classic stock questions (like 2 km curvature correction, 30 mm beam cover, 7% superelevation, or wL²/8) if similar questions were recently asked.`;
    const catalogSection = catalog
        ? `\n\nMAHESH IES ACADEMY STORE CATALOG (use exact ID, price & link when recommending):\n${catalog}`
        : '';
    const basePrompt = botConfig ? buildBotSystemPrompt(botConfig) : STUDY_MENTOR_PROMPT;
    const systemPrompt = `${basePrompt}${profileSection}${platformHint}${catalogSection}${pivotRule}`;
    const defaultTextModel = process.env.DEEPSEEK_API_KEY ? 'deepseek-chat' : 'gemini-3.5-flash-lite';
    const reply = await generateAiTextReply(systemPrompt, userText, history, 450, botConfig?.ai_model || defaultTextModel);
    if (reply && history.length === 0 && !/t\.me\/maheshiesacademy|whatsapp\.com\/channel/i.test(reply)) {
        return `${reply}\n\n📌 Stay connected for free classes & exam updates:\n📱 App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile\n▶️ YouTube: https://www.youtube.com/channel/UCO-pkRGJeRZzmxwDokhOpsg\n✈️ Telegram: https://t.me/maheshiesacademy\n📢 WhatsApp Channel: https://whatsapp.com/channel/0029Va9zzCt6mYPJDKgU0x1M`;
    }
    return reply;
}

export async function generateStudyMentorMediaReply({ mimeType, base64Data, caption = '', history = [], platform = 'whatsapp' } = {}) {
    const keyPool = [...new Set([
        ...(process.env.GEMINI_API_KEYS || '').split(',').map((k) => k.trim()).filter(Boolean),
        ...(process.env.GEMINI_API_KEY ? [process.env.GEMINI_API_KEY.trim()] : []),
    ])];
    if (!keyPool.length || !base64Data || !mimeType) return null;
    const isAudio = mimeType.startsWith('audio/');
    const instruction = isAudio
        ? `${STUDY_MENTOR_PROMPT}\n\nMEDIA TASK: The student sent a voice note on ${platform}. Listen carefully (Tamil, Tanglish, Telugu, Tenglish, or English). Always speak respectfully (use 'neenga'/'unga' in Tamil, never use 'da'/'di'/'avan-da'/'machan'). If the audio is silent or unclear, politely ask them to record again — NEVER guess from previous chat history. NEVER claim you set a reminder or alarm yourself — if they ask for a reminder/alarm/daily quiz, transcribe their exact request with time & topic in TRANSCRIPT. Format your output EXACTLY as:\nTRANSCRIPT: <concise 1-line transcript in the same language the student spoke>\nREPLY: <concise 2–4 line helpful reply matching the student's spoken language (e.g., Telugu voice -> Telugu/Tenglish reply, Tamil voice -> Tamil/Tanglish reply, English voice -> English reply)>`
        : `${STUDY_MENTOR_PROMPT}\n\nMEDIA TASK: The student sent an image on ${platform}${caption ? ` with caption "${caption}"` : ''}. Always speak respectfully (never use 'da'/'di'/'avan-da'). Answer ONLY what is shown in the image (do not invent unrelated topics from older messages). If it is an MCQ or textbook/engineering question/formulas, explain or solve it clearly and concisely (2–5 short lines). If it is a payment/UPI/order screenshot or app error screenshot, acknowledge it warmly and say you are forwarding it to Mahesh Sir (7658951142) for immediate check.`;

    const geminiHistory = history.slice(-8).map((h) => ({
        role: h.role === 'model' ? 'model' : 'user',
        parts: [{ text: h.text }],
    }));
    const userParts = [
        { inlineData: { mimeType, data: base64Data } },
        { text: caption || (isAudio ? 'Please listen to this voice note and help me.' : 'Please solve or explain this image.') },
    ];

    const mediaFailures = [];
    for (const geminiKey of keyPool.slice(-4).reverse()) {
        try {
            const genAI = new GoogleGenerativeAI(geminiKey);
            const model = genAI.getGenerativeModel({
                model: 'gemini-3.5-flash-lite',
                systemInstruction: instruction,
                generationConfig: {
                    temperature: 0.25,
                    maxOutputTokens: 550,
                },
            });
            const chat = model.startChat({ history: geminiHistory });
            const result = await Promise.race([
                chat.sendMessage(userParts),
                new Promise((_, reject) => setTimeout(() => reject(new Error('Gemini media timeout')), 18000)),
            ]);
            const raw = result?.response?.text()?.trim();
            if (!raw) continue;
            if (isAudio) {
                const m = raw.match(/TRANSCRIPT:\s*([\s\S]*?)\nREPLY:\s*([\s\S]+)/i);
                if (m) {
                    return { transcript: m[1].trim(), reply: m[2].trim() };
                }
            }
            return { transcript: '', reply: raw.replace(/^REPLY:\s*/i, '').trim() };
        } catch (err) {
            console.warn('[AI Study Mentor] Media reply failed:', err?.message);
            mediaFailures.push({ provider: 'Gemini Media (gemini-3.5-flash-lite)', error: err?.message || 'Failed' });
        }
    }
    if (mediaFailures.length > 0) {
        notifyAdminAiIssue({
            source: `Study Mentor Media (${platform})`,
            failures: mediaFailures,
            allFailed: true,
            questionSnippet: caption || `[${mimeType}]`,
        }).catch(() => {});
    }
    return null;
}
