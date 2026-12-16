import { GoogleGenerativeAI } from '@google/generative-ai';
import { supabaseAdmin } from '@/lib/supabase';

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
   - TOPIC DIVERSITY & TOPIC LOCK: If the student explicitly asks to practice specific subject(s) or exam code (e.g., "only construction materials and survey", "TNPSC AE Code 398"), STRICTLY stick to those subject(s) until they say stop or switch. Otherwise, vary questions across their target branch & syllabus (Civil: Surveying, RCC IS 456, Steel IS 800, Geotech/Soil, Fluid Mechanics, Environmental, Highway/IRC, Estimating, CPM/PERT, SOM; Mechanical 399: Thermodynamics, Fluid Machinery, TOM, Production, SOM; EEE 400: Circuits, Machines, Power Systems, Control Systems, Measurements; GS: Polity, Geography, Economy, Aptitude). NEVER repeat a question already asked in the recent chat history.
   - NEVER reveal or spoil the answer (never write "Answer: ..." or explain which option is right) in the same message where you ask the MCQ! Wait for the student to answer first.
   - When creating an MCQ, NEVER include two mathematically equivalent or rounded/unrounded versions of the same value as separate options (e.g., never put both "1.33" and "4/3", or "0.48" and "0.482"). Give 4 distinct short options on separate lines formatted exactly as:
     A) ...
     B) ...
     C) ...
     D) ...
   - Do NOT append a store/course promotion on every single answer. Only recommend 1–2 matching courses from the catalog below (with exact https://maheshiesacademy.edustacks.co.in/store/product/... URL) naturally once every 4–5 MCQs when no store link was recently shared.
4. CATALOG & EXAM CODE ACCURACY:
   - NEVER invent or guess exam codes (e.g., never say "Code 18, 19, 24") and NEVER claim we only offer Civil courses. Check the Store Catalog below for exact titles, ₹prices, and full URLs across Civil, Mechanical (Code 399), EEE (Code 400), and GS.
   - STRICT EXAM MATCHING: Match the student's target exam code strictly. For example, if they are preparing for TNPSC AE Civil (Code 398), ONLY recommend Code 398 / AE Civil products (ENotes Code 398, Test Series Code 398, Chapterwise PYQs E-Booklet TNPSC AE Civil) — NEVER recommend Code 387 (Field Surveyor) or Code 388 (Draughtsman) to a Code 398 student.
   - When recommending a course, ALWAYS include its full clickable URL from the catalog (never omit the link). For TNPSC Code 443 syllabus queries, you can also share https://maheshiesacademy.edustacks.co.in/posts/tnpsc-civil-engineering-diploma-code-443-syllabus-jdo-overseer.
5. LANGUAGE & RESPECT:
   - Match the user's exact language & script: English -> English; Tanglish (Latin letters) -> Tanglish (Latin letters, never Tamil script); Tamil script -> Tamil script.
   - ALWAYS use respectful "neenga", "sollunga", "kelunga", "panreenga". NEVER use "da", "di", "machan", and NEVER use "bro" unless the student used "bro" first.
   - If the student sends a standalone "S", "Yes", "Ok", "Next", or "Continue" after a question/explanation, treat it as "Yes, continue with the next question in the current subject" (never interpret "S" as Surveying).
6. SPECIFIC SITUATIONS:
   - PDF / Purchased Material Access ("Pdf sende", "Send me", "Pdf anuppunga"): Our eNotes, Quick Revision Charts, and PYQ E-Booklets are strictly view-only inside the Web Portal (https://maheshiesacademy.edustacks.co.in/student/courses) and Android/Desktop App (no downloadable PDFs). Explain this politely in 1–2 short lines and tell them to log in with their registered email to view it immediately.
   - Web link not opening on mobile: tell them to open https://maheshiesacademy.edustacks.co.in/student/courses in Chrome/Safari or use the Android app (https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile).
   - Free PYQs: Share https://maheshiesacademy.edustacks.co.in/questions-bank (150,000+ free solved PYQs).
7. NEVER use LaTeX ($...$, $$...$$, \\frac, \\sum, \\sigma). Use plain Unicode math (ΔL = PL/(AE), ΣDF = 1, σ, τ, ε, μ, π, √, ², ³, ≤, ≥).`;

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

let cachedCatalogText = '';
let cachedCatalogAt = 0;

export async function getCompactStoreCatalog() {
    const now = Date.now();
    if (cachedCatalogText && now - cachedCatalogAt < 10 * 60 * 1000) {
        return cachedCatalogText;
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
            cachedCatalogText = data
                .map((p) => `- ID ${p.id}: ${p.title} (₹${p.price}) -> https://maheshiesacademy.edustacks.co.in/store/product/${p.slug || p.id}`)
                .join('\n');
            cachedCatalogAt = now;
        }
    } catch (err) {
        console.warn('[AI Study Mentor] Failed to load catalog:', err?.message);
    }
    return cachedCatalogText;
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

export async function saveMentorChatTurn({ chatId, phone = null, role, message, waMessageId = null }) {
    try {
        await supabaseAdmin.from('openwa_chat_messages').insert({
            chat_id: chatId,
            phone: phone || null,
            role,
            message: String(message || '').slice(0, 4000),
            wa_message_id: waMessageId || null,
        });
    } catch (err) {
        console.warn('[AI Study Mentor] Failed to save chat turn:', err?.message);
    }
}

export async function generateAiTextReply(systemPrompt, userText, history = [], maxTokens = 450) {
    const geminiKey = process.env.GEMINI_API_KEY;
    if (geminiKey) {
        const geminiHistory = history.map((h) => ({
            role: h.role,
            parts: [{ text: h.text }],
        }));
        for (const modelName of ['gemini-2.5-flash', 'gemini-2.5-flash-lite']) {
            try {
                const genAI = new GoogleGenerativeAI(geminiKey);
                const model = genAI.getGenerativeModel({
                    model: modelName,
                    systemInstruction: systemPrompt,
                    generationConfig: {
                        temperature: 0.3,
                        maxOutputTokens: maxTokens,
                        thinkingConfig: { thinkingBudget: 0 },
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
                console.warn(`[AI Study Mentor] ${modelName} failed:`, err?.message);
            }
        }
    }

    const deepseekKey = process.env.DEEPSEEK_API_KEY;
    if (deepseekKey) {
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
            }
        } catch (err) {
            console.warn('[AI Study Mentor] DeepSeek failed:', err?.message);
        }
    }

    return null;
}

export async function generateStudyMentorReply(userText, history = [], { platform = 'whatsapp' } = {}) {
    const catalog = await getCompactStoreCatalog();
    const recentMcqs = countRecentMcqs(history);
    const recentPromo = hasRecentStorePromo(history);
    const pivotRule = recentMcqs >= 2 && !recentPromo
        ? `\n\nIMPORTANT FOR THIS TURN ONLY: You have already asked ${recentMcqs} MCQs without sharing a course link — DO NOT ask another MCQ in this message! Instead: (1) give crisp feedback on their answer, (2) naturally recommend 1–2 matching Mahesh IES Academy Test Series / ENotes / PYQ E-Booklet from the catalog below (with exact title, ₹price, and link) so they can practice full topic-wise PYQs & timed mock tests, and (3) ask if they want to check it out or continue practicing.`
        : '';
    const platformHint = platform === 'telegram'
        ? `\n\nPLATFORM NOTE: You are chatting on Telegram. Keep replies clean plain text (no Markdown asterisks/backticks needed). When asking an MCQ, format options as A) ... B) ... C) ... D) ... on separate lines so inline A/B/C/D tap buttons work automatically.`
        : `\n\nPLATFORM NOTE: You are chatting on WhatsApp (no inline tap buttons). If the student just answered an MCQ in an active practice flow and you are NOT doing a course recommendation turn, give crisp 1-line feedback AND immediately ask the next non-repeated MCQ on separate lines (A) ... B) ... C) ... D) ...).`;
    const catalogSection = catalog
        ? `\n\nMAHESH IES ACADEMY STORE CATALOG (use exact ID, price & link when recommending):\n${catalog}`
        : '';
    const systemPrompt = `${STUDY_MENTOR_PROMPT}${platformHint}${catalogSection}${pivotRule}`;
    return generateAiTextReply(systemPrompt, userText, history, 450);
}
