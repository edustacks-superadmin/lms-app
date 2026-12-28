import { supabaseAdmin } from '@/lib/supabase';

const OPT_OUT_RE = /\b(stop|unsubscribe|not interested|don't message|dont message|leave me alone|no more messages)\b/i;
const PROFILE_CLUE_RE = /\b(my name|i am|i'm|preparing for|civil|mech|mechanical|eee|electrical|tnpsc|gate|ssc|rrb|appsc|tgpsc|jdo|ae|cese|ctse|pyq|ebooklet|e-booklet|enotes|e-notes|test series|combo|revision|chart|diploma|b\.?e\.?|b\.?tech|working)\b/i;

function getGeminiKey() {
    const list = (process.env.GEMINI_API_KEYS || '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s && !s.endsWith('2ZXA'));
    if (list.length > 0) return list[Math.floor(Math.random() * list.length)];
    const single = (process.env.GEMINI_API_KEY || '').trim();
    return single && !single.endsWith('2ZXA') ? single : null;
}

export async function getBotUserProfile(chatId) {
    if (!chatId) return null;
    try {
        const { data } = await supabaseAdmin
            .from('bot_user_profiles')
            .select('*')
            .eq('chat_id', String(chatId))
            .maybeSingle();
        return data || null;
    } catch {
        return null;
    }
}

export function formatProfileContext(profile) {
    if (!profile) return '';
    const parts = [];
    if (profile.name) parts.push(`Name: ${profile.name}`);
    if (profile.preparing_for) parts.push(`Preparing for: ${profile.preparing_for}`);
    if (Array.isArray(profile.interests) && profile.interests.length > 0) {
        parts.push(`Interested in: ${profile.interests.join(', ')}`);
    }
    if (profile.lead_stage === 'enrolled') parts.push('Status: Already enrolled student (do NOT pitch sales; focus on study help)');
    if (profile.summary) parts.push(`Brief: ${profile.summary}`);
    if (parts.length === 0) return '';
    return `\n\nSTUDENT MEMORY PROFILE (use naturally without saying "according to my database"):\n- ${parts.join('\n- ')}`;
}

async function extractProfilePatch(existingProfile, recentMessages) {
    const prompt = `Extract a brief student/lead profile from this chat. Return ONLY raw JSON:
{"name": string|null, "preparing_for": string|null, "interests": string[], "summary": string, "lead_stage": "new"|"engaged"|"hot_lead"}

Rules:
- Keep existing known values if not contradicted.
- "preparing_for" should be concise (e.g., "TNPSC AE Civil (Code 398)", "TNPSC EEE (Code 400)", "TNPSC Mech (Code 399)", "SSC JE", "GATE Civil").
- "interests" should list products/topics they asked about (e.g., "PYQs E-Booklet", "Online Test Series", "ENotes", "Complete Combo", "Geotechnical Engineering").
- "summary" must be 1–2 crisp sentences summarizing who they are and what they need.
- Set "lead_stage" to "hot_lead" if they asked about price, combo, payment, discount, or buying.

Existing Profile: ${JSON.stringify({
        name: existingProfile?.name || null,
        preparing_for: existingProfile?.preparing_for || null,
        interests: existingProfile?.interests || [],
        summary: existingProfile?.summary || null,
    })}

Recent Messages:
${recentMessages.map((m) => `${m.role}: ${String(m.message || '').slice(0, 260)}`).join('\n')}`;

    const key = getGeminiKey();
    if (key) {
        try {
            const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(12000),
                body: JSON.stringify({
                    contents: [{ parts: [{ text: prompt }] }],
                    generationConfig: { temperature: 0.1, maxOutputTokens: 400, responseMimeType: 'application/json' },
                }),
            });
            if (res.ok) {
                const j = await res.json();
                const raw = j?.candidates?.[0]?.content?.parts?.[0]?.text;
                if (raw) return JSON.parse(raw);
            }
        } catch {}
    }
    const freeKey = (process.env.FREEAI_API_KEY || '').trim();
    const freeBase = (process.env.FREEAI_BASE_URL || 'https://www.freeai.com/api/v1').replace(/\/+$/, '');
    if (freeKey) {
        try {
            const res = await fetch(`${freeBase}/chat/completions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${freeKey}` },
                signal: AbortSignal.timeout(15000),
                body: JSON.stringify({
                    model: 'cheaperinference/beam-contributor',
                    messages: [
                        { role: 'system', content: 'Return ONLY valid JSON.' },
                        { role: 'user', content: prompt },
                    ],
                    max_tokens: 400,
                    temperature: 0.1,
                }),
            });
            if (res.ok) {
                const j = await res.json();
                const raw = (j?.choices?.[0]?.message?.content || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
                if (raw) return JSON.parse(raw);
            }
        } catch {}
    }
    return null;
}

export async function syncBotUserProfileTurn({ chatId, phone = null, role, message, botSlug = 'main-student' }) {
    if (!chatId || String(chatId).includes('@g.us')) return;
    try {
        const cid = String(chatId);
        const channel = cid.startsWith('tg_') ? 'telegram' : 'whatsapp';
        const nowIso = new Date().toISOString();
        const digits = String(phone || (channel === 'whatsapp' ? cid.replace(/@.*/, '') : '')).replace(/\D/g, '');
        const existing = await getBotUserProfile(cid);

        const basePatch = {
            chat_id: cid,
            channel,
            bot_slug: botSlug || existing?.bot_slug || 'main-student',
            phone: digits || existing?.phone || null,
            updated_at: nowIso,
        };
        if (role === 'user') {
            basePatch.last_user_message_at = nowIso;
            if (OPT_OUT_RE.test(String(message || ''))) {
                basePatch.lead_stage = 'opted_out';
            }
        } else {
            basePatch.last_bot_message_at = nowIso;
        }

        // Link to members table by last-10 digits if not already linked
        if (!existing?.member_id && digits.length >= 10) {
            const p10 = digits.slice(-10);
            const { data: mem } = await supabaseAdmin
                .from('members')
                .select('id, name')
                .ilike('phone', `%${p10}`)
                .limit(1)
                .maybeSingle();
            if (mem) {
                basePatch.member_id = mem.id;
                if (!existing?.name && mem.name) basePatch.name = mem.name;
                const { count } = await supabaseAdmin
                    .from('enrollments')
                    .select('id', { count: 'exact', head: true })
                    .eq('member_id', mem.id);
                if (count > 0 && basePatch.lead_stage !== 'opted_out') {
                    basePatch.lead_stage = 'enrolled';
                }
            }
        }

        await supabaseAdmin.from('bot_user_profiles').upsert(basePatch, { onConflict: 'chat_id' });

        // Run lightweight AI profile extraction on user messages with clues or missing summary
        const shouldExtract = role === 'user' && (
            !existing?.summary ||
            !existing?.preparing_for ||
            PROFILE_CLUE_RE.test(String(message || ''))
        );
        if (!shouldExtract) return;

        const { data: recent } = await supabaseAdmin
            .from('openwa_chat_messages')
            .select('role, message')
            .eq('chat_id', cid)
            .order('created_at', { ascending: false })
            .limit(10);
        const chrono = [...(recent || [])].reverse();
        const extracted = await extractProfilePatch(existing || basePatch, chrono);
        if (!extracted) return;

        const aiPatch = { updated_at: new Date().toISOString() };
        if (extracted.name && !existing?.name) aiPatch.name = String(extracted.name).slice(0, 80);
        if (extracted.preparing_for) aiPatch.preparing_for = String(extracted.preparing_for).slice(0, 120);
        if (Array.isArray(extracted.interests) && extracted.interests.length > 0) {
            const merged = [...new Set([...(existing?.interests || []), ...extracted.interests.map((x) => String(x).slice(0, 80))])].slice(0, 10);
            aiPatch.interests = merged;
        }
        if (extracted.summary) aiPatch.summary = String(extracted.summary).slice(0, 500);
        if (
            extracted.lead_stage &&
            existing?.lead_stage !== 'enrolled' &&
            existing?.lead_stage !== 'opted_out' &&
            basePatch.lead_stage !== 'enrolled' &&
            basePatch.lead_stage !== 'opted_out'
        ) {
            aiPatch.lead_stage = ['new', 'engaged', 'hot_lead'].includes(extracted.lead_stage) ? extracted.lead_stage : 'engaged';
        }
        await supabaseAdmin.from('bot_user_profiles').update(aiPatch).eq('chat_id', cid);
    } catch (err) {
        console.warn('[botUserProfiles] sync skipped:', err?.message);
    }
}
