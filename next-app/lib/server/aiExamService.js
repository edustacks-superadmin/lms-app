import prisma from '../prisma.js';
import { formatQuestionHtml } from '../formatQuestionHtml.js';

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;
const NVIDIA_API_KEY = process.env.NVIDIA_API_KEY;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

// Active provider model defaults (overridable via environment variables)
const GROQ_MODELS = [process.env.GROQ_MODEL, 'openai/gpt-oss-120b', 'qwen/qwen3.8-27b'].filter(Boolean);
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-chat';
const NVIDIA_MODELS = [process.env.NVIDIA_MODEL, 'nvidia/llama-3.1-nemotron-70b-instruct', 'deepseek-ai/deepseek-v4.1-flash'].filter(Boolean);
const GEMINI_MODELS = [process.env.GEMINI_MODEL, 'gemini-3-flash-preview', 'gemini-3.5-flash', 'gemini-3.8-flash'].filter(Boolean);
const ANTHROPIC_VISION_MODEL = process.env.ANTHROPIC_VISION_MODEL || 'claude-haiku-4-5-20251001';

/**
 * Extract unique image URLs / data URIs from HTML fragments such as question_text.
 */
export function extractImageUrlsFromHtml(html, maxImages = 5) {
    if (!html || typeof html !== 'string') return [];
    const seen = new Set();
    const urls = [];
    const imgRegex = /<img[^>]+src\s*=\s*["']([^"']+)["']/gi;
    let match;
    while ((match = imgRegex.exec(html)) !== null) {
        const src = (match[1] || '').trim();
        if (!src || seen.has(src)) continue;
        if (/^https?:\/\//i.test(src) || /^data:image\/(png|jpeg|jpg|gif|webp);base64,/i.test(src)) {
            seen.add(src);
            urls.push(src);
            if (urls.length >= maxImages) break;
        }
    }
    return urls;
}

/**
 * Detect refusal/placeholder responses produced when a text-only LLM fails to read an image.
 */
export function looksLikeMissingImageRefusal(text) {
    if (!text || typeof text !== 'string') return false;
    return (
        /could not be transcribed/i.test(text) ||
        /(?:original )?question text is missing/i.test(text) ||
        /(?:cannot|unable to) (?:read|view|see|transcribe|access) (?:the )?(?:question )?image/i.test(text) ||
        /please provide the text of/i.test(text) ||
        /provided only as an image that cannot be read/i.test(text) ||
        /image with no readable text/i.test(text)
    );
}

export function cleanExplanationOptionAgnostic(text) {
    if (!text || typeof text !== 'string') return text || '';
    let res = text;

    // 1. "Option X (value) is/uses/forgets..." -> "value is/uses/forgets..."
    res = res.replace(/\bOptions?\s+([A-Da-d])\s*\(([^)]+)\)/g, (match, label, innerVal) => innerVal);

    // 2. "Option X: '...'" or "Option X: ..." at start of sentence or line
    res = res.replace(/(?:^|[.;\n]\s*)Options?\s+[A-Da-d]\s*:\s*/g, (match) => {
        return match.startsWith('.') ? '. ' : match.startsWith(';') ? '; ' : match.startsWith('\n') ? '\n' : '';
    });

    // 3. "Options B, C, and D are incorrect..." or "Options B, C and D are incorrect"
    res = res.replace(/\bOptions?\s+[A-Da-d](?:\s*,\s*[A-Da-d])*(?:\s*,?\s*(?:and|or)\s+[A-Da-d])?\s+(?:is|are)\s+incorrect/gi, 'The remaining alternatives are incorrect');

    // 4. "Option X is the inverse ratio / incorrect / false"
    res = res.replace(/\bOptions?\s+[A-Da-d]\s+(?:is|are)\s+(the\s+inverse[a-zA-Z\s]*|incorrect|false|wrong|a\s+miscalculation)/gi, 'This alternative is $1');

    // 5. "Hence/Therefore/Thus Option X is correct / the correct answer"
    res = res.replace(/(?:Hence|Therefore|Thus),?\s*options?\s*[A-Da-d]\s+is\s+(?:the\s+)?correct(?:\s+answer|\s+choice|\s+statement)?/gi, 'Therefore, this is the correct answer');

    // 6. "Option X is the correct answer / choice / statement"
    res = res.replace(/\bOptions?\s+[A-Da-d]\s+is\s+(?:the\s+)?correct(?:\s+answer|\s+choice|\s+statement)?/gi, 'This is the correct answer');

    return res.trim();
}

function normalizeTimeoutMs(timeoutMs) {
    const parsed = Number(timeoutMs);
    if (!Number.isFinite(parsed) || parsed <= 0) return 15000;
    return Math.min(Math.max(parsed, 1000), 120000);
}

async function buildGeminiUserParts(prompt, normalizedImages, timeoutMs) {
    const parts = [{ text: prompt }];
    for (const img of normalizedImages) {
        if (img.label) {
            parts.push({ text: img.label });
        }
        const dataMatch = img.url.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/i);
        if (dataMatch) {
            parts.push({
                inlineData: {
                    mimeType: dataMatch[1],
                    data: dataMatch[2]
                }
            });
            continue;
        }
        if (/^https?:\/\//i.test(img.url)) {
            try {
                const imgRes = await fetch(img.url, { signal: AbortSignal.timeout(Math.min(timeoutMs, 8000)) });
                if (imgRes.ok) {
                    const mimeType = imgRes.headers.get('content-type')?.split(';')[0]?.trim() || 'image/jpeg';
                    const buf = Buffer.from(await imgRes.arrayBuffer());
                    parts.push({
                        inlineData: {
                            mimeType,
                            data: buf.toString('base64')
                        }
                    });
                }
            } catch {
                // Skip unreachable remote image URL instead of aborting generation
            }
        }
    }
    return parts;
}

/**
 * Universal LLM caller with JSON extraction, vision support (via Gemini / Anthropic), and multi-provider fallback
 */
export async function callAI({ prompt, systemPrompt, provider = 'groq', jsonMode = true, imageUrls = [], requireVision = false, timeoutMs = 15000 }) {
    const effectiveTimeoutMs = normalizeTimeoutMs(timeoutMs);
    const normalizedImages = (Array.isArray(imageUrls) ? imageUrls : [])
        .map((item) => (typeof item === 'string' ? { url: item } : item))
        .filter((item) => item?.url && (/^https?:\/\//i.test(item.url) || /^data:image\//i.test(item.url)));

    const tryAnthropic = async () => {
        const apiKey = ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY;
        if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not configured in server environment');

        const contentBlocks = [{ type: 'text', text: prompt }];
        for (const img of normalizedImages) {
            if (img.label) {
                contentBlocks.push({ type: 'text', text: img.label });
            }
            const dataMatch = img.url.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/i);
            if (dataMatch) {
                contentBlocks.push({
                    type: 'image',
                    source: {
                        type: 'base64',
                        media_type: dataMatch[1],
                        data: dataMatch[2]
                    }
                });
            } else {
                contentBlocks.push({
                    type: 'image',
                    source: {
                        type: 'url',
                        url: img.url
                    }
                });
            }
        }

        const res = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            signal: AbortSignal.timeout(effectiveTimeoutMs),
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01'
            },
            body: JSON.stringify({
                model: ANTHROPIC_VISION_MODEL,
                max_tokens: 4096,
                temperature: 0.2,
                system: (systemPrompt || 'You are an expert exam question setter.') +
                    (jsonMode ? '\n\nIMPORTANT: Respond with ONLY a valid JSON object matching the requested schema. Do not include markdown codeblocks or conversational text.' : ''),
                messages: [
                    { role: 'user', content: contentBlocks }
                ]
            })
        });

        if (!res.ok) {
            const errText = await res.text();
            throw new Error(`Anthropic API Error (${res.status}): ${errText}`);
        }

        const data = await res.json();
        const content = (data.content || [])
            .filter((block) => block.type === 'text' && block.text)
            .map((block) => block.text)
            .join('\n')
            .trim();
        if (!content) throw new Error('Anthropic returned empty completion');
        return content;
    };
    const callOpenAICompatible = async ({
        url,
        apiKey,
        providerLabel,
        models,
        sendResponseFormat = true,
        temperature = 0.25,
    }) => {
        if (!apiKey) throw new Error(`${providerLabel}_API_KEY is not configured in server environment`);
        const systemText = (systemPrompt || 'You are an expert exam question setter.') +
            (jsonMode && !sendResponseFormat
                ? '\n\nIMPORTANT: Respond with ONLY a valid JSON object matching the requested schema. Do not include markdown codeblocks or conversational text.'
                : '');

        let lastError = null;
        for (const model of models) {
            const res = await fetch(url, {
                method: 'POST',
                signal: AbortSignal.timeout(effectiveTimeoutMs),
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    model,
                    temperature,
                    max_tokens: 4096,
                    ...(jsonMode && sendResponseFormat ? { response_format: { type: 'json_object' } } : {}),
                    messages: [
                        { role: 'system', content: systemText },
                        { role: 'user', content: prompt }
                    ]
                })
            });

            if (!res.ok) {
                const errText = await res.text();
                lastError = new Error(`${providerLabel} API Error (${res.status}): ${errText}`);
                // Retry next model in provider only for retired/unavailable model errors
                if (res.status === 404 || res.status === 410 || res.status === 503) continue;
                throw lastError;
            }

            const data = await res.json();
            const content = data.choices?.[0]?.message?.content;
            if (!content) {
                lastError = new Error(`${providerLabel} (${model}) returned empty completion`);
                continue;
            }
            return content;
        }
        throw lastError || new Error(`${providerLabel} failed with all configured models`);
    };

    const tryNvidia = () => callOpenAICompatible({
        url: 'https://integrate.api.nvidia.com/v1/chat/completions',
        apiKey: NVIDIA_API_KEY || process.env.NVIDIA_API_KEY,
        providerLabel: 'NVIDIA',
        models: NVIDIA_MODELS,
        sendResponseFormat: false, // NVIDIA NIM rejects response_format with 422
        temperature: 0.2,
    });

    const tryDeepSeek = () => callOpenAICompatible({
        url: 'https://api.deepseek.com/chat/completions',
        apiKey: DEEPSEEK_API_KEY || process.env.DEEPSEEK_API_KEY,
        providerLabel: 'DeepSeek',
        models: [DEEPSEEK_MODEL],
        sendResponseFormat: true,
        temperature: 0.25,
    });

    const tryGroq = () => callOpenAICompatible({
        url: 'https://api.groq.com/openai/v1/chat/completions',
        apiKey: GROQ_API_KEY || process.env.GROQ_API_KEY,
        providerLabel: 'Groq',
        models: GROQ_MODELS,
        sendResponseFormat: true,
        temperature: 0.25,
    });

    const tryGemini = async () => {
        const apiKey = GEMINI_API_KEY || process.env.GEMINI_API_KEY;
        if (!apiKey) throw new Error('GEMINI_API_KEY is not configured in server environment');

        const userParts = await buildGeminiUserParts(prompt, normalizedImages, effectiveTimeoutMs);

        let lastError = null;
        for (const model of GEMINI_MODELS) {
            const res = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
                {
                    method: 'POST',
                    signal: AbortSignal.timeout(effectiveTimeoutMs),
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        systemInstruction: {
                            parts: [{
                                text: (systemPrompt || 'You are an expert exam question setter.') +
                                    (jsonMode ? '\n\nIMPORTANT: Output strictly valid JSON matching the requested schema.' : '')
                            }]
                        },
                        contents: [{ role: 'user', parts: userParts }],
                        generationConfig: {
                            temperature: 0.2,
                            maxOutputTokens: 4096,
                            ...(jsonMode ? { responseMimeType: 'application/json' } : {})
                        }
                    })
                }
            );

            if (!res.ok) {
                const errText = await res.text();
                lastError = new Error(`Gemini API Error (${res.status}): ${errText}`);
                if (res.status === 404 || res.status === 410 || res.status === 429 || res.status === 503) continue;
                throw lastError;
            }

            const data = await res.json();
            const content = (data.candidates?.[0]?.content?.parts || [])
                .map((p) => p.text || '')
                .join('\n')
                .trim();
            if (!content) {
                lastError = new Error(`Gemini (${model}) returned empty completion`);
                continue;
            }
            return content;
        }
        throw lastError || new Error('Gemini failed with all configured models');
    };

    const tryOllama = async () => {
        const ollamaHost = process.env.OLLAMA_HOST || 'http://127.0.0.1:11434';
        const ollamaModel = process.env.OLLAMA_MODEL || 'qwen2.5:7b';

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 120000); // 120s timeout for local CPU

        try {
            const res = await fetch(`${ollamaHost}/api/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal,
                body: JSON.stringify({
                    model: ollamaModel,
                    messages: [
                        {
                            role: 'system',
                            content: (systemPrompt || 'You are an expert exam question setter.') +
                                (jsonMode ? '\n\nIMPORTANT: Respond with ONLY a valid JSON object matching the requested schema. Do not include markdown codeblocks or conversational text.' : '')
                        },
                        { role: 'user', content: prompt }
                    ],
                    format: jsonMode ? 'json' : undefined,
                    stream: false,
                    options: {
                        temperature: 0.25,
                        num_predict: 4096
                    }
                })
            });

            if (!res.ok) {
                const errText = await res.text();
                throw new Error(`Ollama API Error (${res.status}): ${errText}`);
            }

            const data = await res.json();
            const content = data.message?.content;
            if (!content) throw new Error('Ollama returned empty completion');
            return content;
        } finally {
            clearTimeout(timeout);
        }
    };


    let rawContent = null;
    let chosenProvider = normalizedImages.length > 0 ? (provider === 'anthropic' ? 'anthropic' : 'gemini') : provider;

    const providerFns = {
        anthropic: tryAnthropic,
        nvidia: tryNvidia,
        groq: tryGroq,
        gemini: tryGemini,
        deepseek: tryDeepSeek,
        ollama: tryOllama,
    };

    const preferredOrder = normalizedImages.length > 0
        ? (requireVision
            ? [
                provider === 'anthropic' ? 'anthropic' : 'gemini',
                'gemini',
                'anthropic',
              ]
            : [
                provider === 'anthropic' ? 'anthropic' : 'gemini',
                'gemini',
                'anthropic',
                'groq',
                'nvidia',
                'deepseek'
              ])
        : [
            provider,
            'groq',
            'gemini',
            'nvidia',
            'anthropic',
            'deepseek',
            ...(process.env.OLLAMA_HOST ? ['ollama'] : []),
          ];

    const providersChain = Array.from(new Set(preferredOrder))
        .filter((name) => Boolean(providerFns[name]))
        .map((name) => ({ name, fn: providerFns[name] }));

    const errors = [];
    for (const p of providersChain) {
        try {
            rawContent = await p.fn();
            chosenProvider = p.name === provider ? p.name : `${p.name} (fallback)`;
            break;
        } catch (err) {
            console.warn(`[AI Failover] ${p.name} failed:`, err.message);
            errors.push(`${p.name}: ${err.message}`);
        }
    }

    if (!rawContent) {
        throw new Error(`All AI providers failed:\n${errors.join('\n')}`);
    }

    if (jsonMode) {
        try {
            const parsed = safeParseAIJson(rawContent);
            return { parsed, provider: chosenProvider };
        } catch (e) {
            throw new Error(`Failed to parse AI response as JSON: ${e.message}\nRaw: ${rawContent.substring(0, 300)}...`);
        }
    }

    return { content: rawContent, provider: chosenProvider };
}

/**
 * Robust JSON Parser for AI Outputs
 * Handles markdown fences, outermost object/array isolation,
 * unescaped LaTeX math backslashes (\frac, \sqrt, \theta), and control characters.
 */
export function safeParseAIJson(rawContent) {
    if (!rawContent || typeof rawContent !== 'string') {
        throw new Error('Empty AI response');
    }

    let clean = rawContent.trim();
    clean = clean.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

    // 1. Direct standard parse attempt
    try {
        return JSON.parse(clean);
    } catch (e1) {
        // Fall through
    }

    // 2. Locate outermost JSON structure (Array [ ... ] or Object { ... })
    const firstBrace = clean.indexOf('{');
    const firstBracket = clean.indexOf('[');

    let candidate = clean;

    if (firstBracket !== -1 && (firstBrace === -1 || firstBracket < firstBrace)) {
        // Array comes first
        const lastBracket = clean.lastIndexOf(']');
        if (lastBracket !== -1 && lastBracket > firstBracket) {
            candidate = clean.substring(firstBracket, lastBracket + 1);
        }
    } else if (firstBrace !== -1) {
        // Object comes first
        const lastBrace = clean.lastIndexOf('}');
        if (lastBrace !== -1 && lastBrace > firstBrace) {
            candidate = clean.substring(firstBrace, lastBrace + 1);
        }
    }

    // Try isolated candidate
    try {
        return JSON.parse(candidate);
    } catch (e2) {
        // Fall through
    }

    // 3. Single-pass String Sanitizer:
    // - Escapes unescaped control characters (\n, \r, \t) ONLY inside JSON string literals
    // - Doubles single backslashes before LaTeX letters (e.g. \frac, \sqrt, \theta, \alpha, \text)
    try {
        let inString = false;
        let escaped = false;
        let out = '';
        for (let i = 0; i < candidate.length; i++) {
            const c = candidate[i];
            if (escaped) {
                const nextChar = (i + 1 < candidate.length) ? candidate[i + 1] : '';
                const isAlreadyEscapedQuoteOrSlash = (c === '"' || c === '\\' || c === '/');
                const isPureNewline = (c === 'n' && !/[a-zA-Z]/.test(nextChar));
                const isPureReturn = (c === 'r' && !/[a-zA-Z]/.test(nextChar));
                const isUnicodeHex = (c === 'u' && /^[0-9a-fA-F]{4}/.test(candidate.substring(i + 1, i + 5)));

                if (isAlreadyEscapedQuoteOrSlash || isPureNewline || isPureReturn || isUnicodeHex) {
                    out += c;
                } else {
                    // Unescaped LaTeX backslash: \(, \), \[, \], \{, \}, \frac, \sqrt, \text, \theta, \, etc.
                    // Double the backslash so JSON receives \\c which parses to \c
                    out += '\\' + c;
                }
                escaped = false;
                continue;
            }
            if (c === '\\') {
                out += c;
                escaped = true;
                continue;
            }
            if (c === '"') {
                inString = !inString;
                out += c;
                continue;
            }
            if (inString) {
                if (c === '\n') {
                    out += '\\n';
                    continue;
                }
                if (c === '\r') {
                    out += '\\r';
                    continue;
                }
                if (c === '\t') {
                    out += '\\t';
                    continue;
                }
                if (c.charCodeAt(0) < 32) {
                    continue; // Skip raw unprintable ASCII control codes
                }
            }
            out += c;
        }
        return JSON.parse(out);
    } catch (e3) {
        throw new Error(`Failed to parse AI response as JSON: ${e3.message}`);
    }
}

/**
 * Step 1: Analyze topic and suggest Title, Subject, and Scope
 */
export async function analyzeTopic({ topic, referenceText, subjects = [], courses = [], provider = 'nvidia' }) {
    const subjectsList = subjects.map(s => `ID: ${s.id}, Name: "${s.name}"`).slice(0, 80).join('\n');
    const coursesList = courses.map(c => `ID: ${c.id}, Title: "${c.title}"`).slice(0, 50).join('\n');

    const systemPrompt = `You are an AI Curriculum Specialist for competitive engineering & civil exams (TNPSC, APPSC, SSC-JE, AE, IES).
Analyze the given topic and suggest an official Exam Title, match it to the best Subject ID from the database, and match to the best Course ID if applicable.
Output strictly JSON matching this structure:
{
  "suggestedTitle": "Clean concise exam title (e.g., 'Surveying – Planimeter, Pantograph and Area Computation')",
  "suggestedSubjectId": number or null,
  "suggestedSubjectName": "Matched subject name",
  "suggestedCourseId": number or null,
  "scopeSummary": "2-3 sentences summarizing the key concepts to test",
  "recommendedQuestionsCount": 15,
  "recommendedDurationMinutes": 20
}`;

    const prompt = `Topic: "${topic}"
${referenceText ? `Reference Notes/Syllabus: "${referenceText.substring(0, 1500)}"` : ''}

Available Subjects in Database:
${subjectsList || 'None provided'}

Available Courses in Database:
${coursesList || 'None provided'}`;

    const { parsed, provider: usedProvider } = await callAI({
        prompt,
        systemPrompt,
        provider,
        jsonMode: true
    });

    return {
        ...parsed,
        usedProvider
    };
}

/**
 * Step 2: Generate Full MCQs with HTML and KaTeX Math formatting
 * Supports intelligent parallel batching for >= 10 questions to guarantee exact count and strict topic depth
 */
export async function generateExamQuestions({
    topic,
    count = 15,
    toughness = 'Competitive Exam Mix',
    examStandard = 'TNPSC / APPSC / SSC-JE',
    referenceText = '',
    subjectName = '',
    provider = 'nvidia'
}) {
    const targetCount = Math.min(Math.max(Number(count) || 10, 1), 50);

    let toughnessInstruction = '';
    if (toughness === 'Easy') {
        toughnessInstruction = 'All questions should be foundational, definitions, direct formula recall, and simple concept verification.';
    } else if (toughness === 'Hard') {
        toughnessInstruction = 'All questions should be tricky, analytical, multi-statement evaluations, numericals, and assertion-reason.';
    } else if (toughness === 'Medium') {
        toughnessInstruction = 'Standard conceptual and application-based questions.';
    } else {
        toughnessInstruction = 'Create a realistic competitive examination mix: ~30% Easy (foundational), ~50% Medium (conceptual/application), ~20% Hard (multi-statement/assertion-reason/tricky).';
    }

    const systemPromptBase = `You are an elite question paper setter for Indian Competitive Examinations (${examStandard}) adhering strictly to standard engineering reference textbooks.
Generate authentic, high-quality Multiple-Choice Questions (MCQs) strictly focused on the requested topic.

🚨 CRITICAL TOPIC PURITY MANDATE:
- 100% of the questions MUST be strictly, specifically, and exclusively about the exact topic: "${topic}".
- DO NOT drift into broad generalities of the parent subject (${subjectName || 'Engineering'}), generic formulas, or neighboring topics unless they are direct, integral parts of "${topic}".
- Every question must directly test concepts, methods, procedures, formulas, comparisons, or errors specific to "${topic}".
- Zero tolerance for generic filler questions from neighboring topics (e.g., if topic is "Methods of Contouring", every single question must directly involve contours/contouring such as Direct method, Indirect method of squares, Indirect method of cross-sections, Tacheometric contouring, or Interpolation of contours. DO NOT ask general leveling or trigonometric formulas).

Formatting Rules:
1. "question_text": Clean HTML (<p>, <ol>, <table>).
   - Multi-statement questions: format statements inside <div class="q-stmt-list"> with each statement in <p class="q-stmt-item"><strong class="q-stmt-marker">(i)</strong> Statement text</p> (or <ol> with decimal/roman numbering matching the options), then ask: "Which of the statements given above is/are correct?" in <p class="q-trailing-prompt"><strong>...</strong></p>.
   - Assertion & Reason questions: format with <p class="q-ar-item q-ar-assertion"><strong>Assertion [A]:</strong> ...</p><p class="q-ar-item q-ar-reason"><strong>Reason [R]:</strong> ...</p>.
   - Match the following questions: format as a clean comparison table:
     <table class="q-match-table">
       <thead><tr><th>List - I</th><th>List - II</th></tr></thead>
       <tbody>...</tbody>
     </table>
   - Use KaTeX / LaTeX math notation for formulas: \\( formula \\) or $ formula $.
2. "options": Array of EXACTLY 4 options with "label" ("A", "B", "C", "D"), "text" (string), and "is_correct" (boolean).
   - EXACTLY ONE option must have is_correct: true.
3. "answer": "A" | "B" | "C" | "D".
4. "explanation": Comprehensive, crystal-clear explanation of the concept, formula, and step-by-step mathematical derivation.
   🚨 STRICT EXPLANATION RULE:
   - NEVER refer to option letters ("Option A", "Option B", "Option C", "Option D", "Hence (B) is correct", "Options B, C, and D are incorrect").
   - Explanations MUST be completely position-independent so options can be shuffled, randomized, or rebalanced without creating contradictions.
   - State the correct answer and value directly (e.g. "The correct area is 84 cm² because...").
   - If explaining why distractor values are wrong, refer directly to their values or conceptual reasons (e.g. "A value of 100 cm² results from forgetting the 1/2 factor...", "40 cm² considers only one side..."), NEVER option letters.
5. "difficulty_level": "Easy" | "Medium" | "Hard".

Strict Output Schema:
{
  "questions": [
    {
      "question_text": "<p>...</p>",
      "options": [
        { "label": "A", "text": "...", "is_correct": false },
        { "label": "B", "text": "...", "is_correct": true },
        { "label": "C", "text": "...", "is_correct": false },
        { "label": "D", "text": "...", "is_correct": false }
      ],
      "answer": "B",
      "explanation": "...",
      "difficulty_level": "Medium"
    }
  ]
}`;

    // Single batch helper
    const fetchBatch = async (batchCount, focusArea = '') => {
        const prompt = `Generate EXACTLY ${batchCount} authentic competitive exam MCQs exclusively on the specific topic:
Topic: "${topic}"
Subject Context: "${subjectName || 'Civil Engineering'}"
Target Exam Standard: "${examStandard}"
Difficulty Requirement: ${toughnessInstruction}
${focusArea ? `Focus Areas for this Batch: ${focusArea}` : ''}
${referenceText ? `Reference Notes / Source Syllabus (Prioritize concepts from this text):\n${referenceText.substring(0, 3000)}` : ''}

Remember: Output EXACTLY ${batchCount} unique, high-yield questions strictly on "${topic}" following the JSON schema.`;

        const { parsed, provider: usedProvider } = await callAI({
            prompt,
            systemPrompt: systemPromptBase,
            provider,
            jsonMode: true
        });

        const questions = parsed.questions || parsed.mcqs || parsed.data || [];
        return { questions, usedProvider };
    };

    let allQuestions = [];
    let activeProvider = provider;

    if (targetCount <= 10) {
        // Small count: single request
        const res = await fetchBatch(targetCount);
        allQuestions = res.questions;
        activeProvider = res.usedProvider;
    } else {
        // Larger count (e.g. 15, 20, 30): Split into 2 parallel batches for speed, depth, and 100% reliability
        const half1 = Math.ceil(targetCount / 2);
        const half2 = targetCount - half1;

        const [res1, res2] = await Promise.all([
            fetchBatch(half1, 'Core fundamental concepts, classifications, direct and indirect field procedures and techniques'),
            fetchBatch(half2, 'Analytical problems, formulas, interpolation methods, comparative terrain suitability, and tricky exam traps')
        ]);

        allQuestions = [...(res1.questions || []), ...(res2.questions || [])];
        activeProvider = res1.usedProvider || res2.usedProvider;
    }

    // Top-up if AI returned fewer than targetCount
    if (allQuestions.length < targetCount) {
        const missing = targetCount - allQuestions.length;
        try {
            const topUp = await fetchBatch(missing, 'Additional unique questions on advanced aspects and edge cases');
            allQuestions = [...allQuestions, ...(topUp.questions || [])];
        } catch (e) {
            console.warn('Top-up batch failed:', e.message);
        }
    }

    // Limit to exact targetCount
    allQuestions = allQuestions.slice(0, targetCount);

    // Sanitize and validate options
    const sanitized = allQuestions.map((q, idx) => {
        let options = q.options || [];
        if (!Array.isArray(options) || options.length !== 4) {
            if (options && typeof options === 'object' && !Array.isArray(options)) {
                options = ['A', 'B', 'C', 'D'].map(l => ({
                    label: l,
                    text: options[l] || '',
                    is_correct: (q.answer || '').toUpperCase() === l
                }));
            }
        }

        // Determine strictly ONE correct option
        let targetCorrect = (q.answer || '').toUpperCase().trim();
        if (!['A', 'B', 'C', 'D'].includes(targetCorrect)) {
            const foundIdx = options.findIndex(o => o.is_correct === true);
            targetCorrect = foundIdx !== -1 ? String.fromCharCode(65 + foundIdx) : 'A';
        }

        options = options.map((opt, oIdx) => {
            const label = String.fromCharCode(65 + oIdx);
            return {
                label,
                text: opt.text || '',
                is_correct: label === targetCorrect
            };
        });

        if (!options.some(o => o.is_correct)) {
            options[0].is_correct = true;
        }

        let explanation = cleanExplanationOptionAgnostic(q.explanation || '');
        if (!explanation || explanation.length < 15) {
            const correctOpt = options.find(o => o.is_correct);
            explanation = `"${correctOpt?.text || ''}" is the correct statement according to standard engineering principles for this topic.`;
        }

        return {
            id: `temp_${idx + 1}_${Date.now()}`,
            question_text: formatQuestionHtml(q.question_text || `<p>${q.question || 'Question'}</p>`),
            options,
            answer: targetCorrect,
            explanation,
            difficulty_level: q.difficulty_level || 'Medium'
        };
    });

    return {
        questions: sanitized,
        usedProvider: activeProvider
    };
}

/**
 * Step 3: Regenerate a single question with fresh context
 */
export async function regenerateSingleQuestion({
    topic,
    existingQuestion,
    reason = 'Provide a different concept or better application question',
    toughness = 'Medium',
    examStandard = 'TNPSC / APPSC / SSC-JE',
    provider = 'nvidia'
}) {
    const systemPrompt = `You are an expert exam question setter. Generate EXACTLY ONE high-quality MCQ on the topic to replace an existing question.
Explanations must be 100% option-agnostic: NEVER mention option letters ("Option A", "Option B", "Hence (a) is correct"). Explain formulas, concepts, and values directly.
Output strictly JSON matching this structure:
{
  "question": {
    "question_text": "<p>...</p>",
    "options": [
      { "label": "A", "text": "...", "is_correct": false },
      { "label": "B", "text": "...", "is_correct": true },
      { "label": "C", "text": "...", "is_correct": false },
      { "label": "D", "text": "...", "is_correct": false }
    ],
    "answer": "B",
    "explanation": "...",
    "difficulty_level": "Medium"
  }
}`;

    const prompt = `Topic: "${topic}"
Exam Standard: "${examStandard}"
Difficulty: "${toughness}"
User Reason for Regeneration: "${reason}"
Existing Question to Replace (DO NOT DUPLICATE THIS):
"${existingQuestion?.question_text || ''}"

Generate a fresh, distinct, high-yield question following the JSON schema.`;

    const { parsed, provider: usedProvider } = await callAI({
        prompt,
        systemPrompt,
        provider,
        jsonMode: true
    });

    const q = parsed.question || parsed;
    let options = q.options || [];
    let targetCorrect = (q.answer || '').toUpperCase().trim();
    if (!['A', 'B', 'C', 'D'].includes(targetCorrect)) {
        const foundIdx = options.findIndex(o => o.is_correct === true);
        targetCorrect = foundIdx !== -1 ? String.fromCharCode(65 + foundIdx) : 'A';
    }

    options = options.map((opt, oIdx) => {
        const label = String.fromCharCode(65 + oIdx);
        return {
            label,
            text: opt.text || '',
            is_correct: label === targetCorrect
        };
    });

    let explanation = cleanExplanationOptionAgnostic(q.explanation || '');
    if (!explanation || explanation.length < 15) {
        const correctOpt = options.find(o => o.is_correct);
        explanation = `"${correctOpt?.text || ''}" is the correct statement according to standard engineering principles for this topic.`;
    }

    return {
        question: {
            id: `temp_regen_${Date.now()}`,
            question_text: q.question_text || `<p>${q.question || 'Question'}</p>`,
            options,
            answer: targetCorrect,
            explanation,
            difficulty_level: q.difficulty_level || toughness
        },
        usedProvider
    };
}

/**
 * Step 4: Transactional Save to Database (Exams, Questions, Course Links, Curriculum)
 */
export async function saveExamToDatabase({
    title,
    description = '',
    durationMinutes = 20,
    marksPerQuestion = 1,
    negativeMarks = 0.33,
    subjectId = 5,
    questions = [],
    courseId = null,
    chapterId = null,
    subChapterName = '',
    createSubChapter = false,
    instituteId = 10n
}) {
    if (!questions || questions.length === 0) {
        throw new Error('Cannot save an exam with 0 questions');
    }

    const totalMarks = questions.length * marksPerQuestion;
    const passingMarks = Math.round(totalMarks * 0.4);
    const slugBase = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').substring(0, 60);
    const slug = `${slugBase}-${Date.now()}`;

    // Resolve courseId if not explicitly provided but chapterId exists
    let finalCourseId = courseId ? Number(courseId) : null;
    if (!finalCourseId && chapterId) {
        try {
            const ch = await prisma.chapters.findUnique({
                where: { id: Number(chapterId) },
                select: { course_id: true }
            });
            if (ch?.course_id) finalCourseId = ch.course_id;
        } catch (e) {
            console.warn('Failed to resolve courseId from chapterId:', e.message);
        }
    }

    // Perform atomic creation
    return await prisma.$transaction(async (tx) => {
        // 1. Create the Exam
        const exam = await tx.exams.create({
            data: {
                title,
                description: description || `AI Generated practice exam for ${title}. Total ${questions.length} Questions.`,
                slug,
                course_id: finalCourseId,
                duration_minutes: Number(durationMinutes) || 20,
                total_marks: totalMarks,
                passing_marks: passingMarks,
                marks_per_question: marksPerQuestion,
                number_of_questions: questions.length,
                start_date: new Date(),
                is_active: true,
                randomize_questions: true,
                randomize_options: false,
                auto_submit_on_timeout: true,
                negative_marking_enabled: Boolean(negativeMarks > 0),
                negative_marks_per_question: negativeMarks || 0,
                variable_marks: false,
                show_answers: true,
                show_score: true,
                show_pass_or_fail: true,
                institute_id: BigInt(instituteId),
                allow_mistake_practice: true
            }
        });

        // 2. Insert questions, options, and link to exam_questions
        for (let i = 0; i < questions.length; i++) {
            const item = questions[i];
            const qRecord = await tx.questions.create({
                data: {
                    question_text: item.question_text,
                    answer: item.answer || 'A',
                    explanation: item.explanation || '',
                    subject_id: subjectId ? Number(subjectId) : 5,
                    difficulty_level: item.difficulty_level || 'Medium',
                    institute_id: BigInt(instituteId),
                    question_type: 'MCQ'
                }
            });

            // Insert options
            for (let j = 0; j < (item.options || []).length; j++) {
                const opt = item.options[j];
                await tx.question_options.create({
                    data: {
                        question_id: qRecord.id,
                        option_label: opt.label || String.fromCharCode(65 + j),
                        option_text: opt.text || '',
                        is_correct: Boolean(opt.is_correct),
                        option_order: j + 1,
                        institute_id: BigInt(instituteId)
                    }
                });
            }

            // Link to exam_questions
            await tx.exam_questions.create({
                data: {
                    exam_id: exam.id,
                    question_id: qRecord.id,
                    marks: marksPerQuestion,
                    order: i + 1,
                    is_mandatory: true,
                    institute_id: BigInt(instituteId)
                }
            });
        }

        // 3. Link to course_exams if finalCourseId is specified
        if (finalCourseId) {
            await tx.course_exams.create({
                data: {
                    course_id: Number(finalCourseId),
                    exam_id: exam.id,
                    institute_id: BigInt(instituteId)
                }
            });
        }

        // 4. Handle Chapter & Sub-Chapter Curriculum Placement
        let targetChapterId = chapterId ? Number(chapterId) : null;

        if (createSubChapter && subChapterName && subChapterName.trim()) {
            // Find max order
            const lastChapter = await tx.chapters.findFirst({
                where: {
                    course_id: finalCourseId || undefined,
                    parent_id: targetChapterId
                },
                orderBy: { order: 'desc' }
            });
            const newOrder = (lastChapter?.order || 0) + 1;

            const newSubChapter = await tx.chapters.create({
                data: {
                    name: subChapterName.trim(),
                    course_id: finalCourseId,
                    parent_id: targetChapterId,
                    order: newOrder,
                    institute_id: BigInt(instituteId)
                }
            });
            targetChapterId = newSubChapter.id;
        }

        // If targetChapterId exists, create chapter_contents record
        if (targetChapterId) {
            const lastContent = await tx.chapter_contents.findFirst({
                where: { chapter_id: targetChapterId },
                orderBy: { order: 'desc' }
            });
            const contentOrder = (lastContent?.order || 0) + 1;

            await tx.chapter_contents.create({
                data: {
                    title: exam.title,
                    type: 'exam',
                    chapter_id: targetChapterId,
                    exam_id: exam.id,
                    order: contentOrder,
                    is_locked: false,
                    free_preview: false,
                    institute_id: BigInt(instituteId)
                }
            });
        }

        return {
            examId: exam.id,
            title: exam.title,
            slug: exam.slug,
            courseId: finalCourseId,
            questionsCount: questions.length,
            targetChapterId
        };
    });
}
