import { supabaseAdmin } from '@/lib/supabaseAdmin';

const OWN_ACADEMY_GROUP_JIDS = new Set([
    '120363319041451345@g.us',
    '120363323250085997@g.us',
    '120363304699939867@g.us',
    '120363405693640658@g.us',
]);

const QUESTION_RX = /(\?|doubt|anyone|how\s+to|which\s+book|cut-?off|cutoff|syllabus|formula|notes|pdf|answer|explain|suggest|help|previous\s+year|pyq)/i;
const EXAM_RX = /\b(tnpsc|gate|ssc|rrb|ae|jdo|civil|eee|electrical|mech|mechanical|group\s*4|isro|ies|ese|surveyor|draftsman)\b/i;
const CASUAL_RX = /^(ok|okay|k|kk|yes|no|hmm+|tq|tx|thx|thanks|thank\s*you|gm|gn|good\s*(morning|night)|nice|super|great|cool)[.!\s]*$/i;

export function detectExamFromText(text = '', groupName = '') {
    const t = `${groupName} ${text}`.toLowerCase();
    if (/gate/.test(t)) return 'GATE Civil';
    if (/ssc|rrb|je\b/.test(t)) return 'SSC-JE / RRB JE';
    if (/group\s*4|group\s*2|group\s*1|gs\b|polity|history/.test(t)) return 'TNPSC Group 4 / GS';
    if (/eee|electrical|mech|399|400/.test(t)) return 'EEE / Mechanical';
    if (/tnpsc|ae\b|jdo|civil|surveyor|draftsman/.test(t)) return 'TNPSC AE / JDO';
    return 'General Competitive';
}

export function scoreGroupMessage(text = '') {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (clean.length < 12 || CASUAL_RX.test(clean)) return { delta: 0, isQuestion: false };
    if (/^https?:\/\/\S+$/i.test(clean)) return { delta: 0, isQuestion: false };

    let delta = 0;
    const isQuestion = QUESTION_RX.test(clean);
    if (isQuestion) delta += 3;
    if (EXAM_RX.test(clean)) delta += 2;
    if (clean.length >= 25) delta += 1;

    return { delta, isQuestion };
}

export async function recordExternalGroupActivity({
    instituteId = 10,
    platform = 'whatsapp',
    groupId = '',
    groupName = '',
    senderId = '',
    senderName = '',
    phone = '',
    username = '',
    messageText = '',
}) {
    if (groupId && OWN_ACADEMY_GROUP_JIDS.has(groupId)) return null;

    const { delta, isQuestion } = scoreGroupMessage(messageText);
    if (delta <= 0) return null;

    const key = `${platform}:${phone || username || senderId}`;
    if (!key || key.endsWith(':')) return null;

    try {
        const { data } = await supabaseAdmin
            .from('institute_settings')
            .select('admin_dashboard_config')
            .eq('institute_id', instituteId)
            .maybeSingle();

        const dash = data?.admin_dashboard_config || {};
        const leads = Array.isArray(dash.prime_group_leads) ? dash.prime_group_leads : [];
        const nowIso = new Date().toISOString();
        const detectedExam = detectExamFromText(messageText, groupName);

        const idx = leads.findIndex((l) => l.key === key);
        if (idx >= 0) {
            const cur = leads[idx];
            cur.score = Number(cur.score || 0) + delta;
            cur.msg_count = Number(cur.msg_count || 0) + 1;
            if (isQuestion) cur.question_count = Number(cur.question_count || 0) + 1;
            if (senderName && (!cur.name || cur.name === 'Aspirant')) cur.name = senderName;
            if (phone) cur.phone = phone;
            if (username) cur.username = username;
            if (groupName) cur.group_name = groupName;
            if (detectedExam !== 'General Competitive') cur.detected_exam = detectedExam;
            if (isQuestion || !cur.sample_question) cur.sample_question = messageText.slice(0, 180);
            cur.is_prime = cur.score >= 5 && cur.question_count >= 1;
            cur.last_active_at = nowIso;
        } else {
            const qCount = isQuestion ? 1 : 0;
            leads.push({
                key,
                platform,
                name: senderName || 'Aspirant',
                phone: phone || '',
                username: username || '',
                group_name: groupName || groupId || 'External Group',
                detected_exam: detectedExam,
                score: delta,
                msg_count: 1,
                question_count: qCount,
                sample_question: messageText.slice(0, 180),
                is_prime: delta >= 5 && qCount >= 1,
                first_seen_at: nowIso,
                last_active_at: nowIso,
            });
        }

        leads.sort((a, b) => Number(b.score || 0) - Number(a.score || 0));
        dash.prime_group_leads = leads.slice(0, 500);

        await supabaseAdmin
            .from('institute_settings')
            .update({ admin_dashboard_config: dash })
            .eq('institute_id', instituteId);

        return true;
    } catch (e) {
        console.warn('[PrimeLeadRadar Warn]:', e.message);
        return null;
    }
}

export async function recordNewGroupJoiner({
    instituteId = 10,
    platform = 'whatsapp',
    groupId = '',
    groupName = '',
    senderId = '',
    senderName = '',
    phone = '',
    username = '',
}) {
    if (groupId && OWN_ACADEMY_GROUP_JIDS.has(groupId)) return null;
    const key = `${platform}:${phone || username || senderId}`;
    if (!key || key.endsWith(':')) return null;

    try {
        const { data } = await supabaseAdmin
            .from('institute_settings')
            .select('admin_dashboard_config')
            .eq('institute_id', instituteId)
            .maybeSingle();

        const dash = data?.admin_dashboard_config || {};
        const leads = Array.isArray(dash.prime_group_leads) ? dash.prime_group_leads : [];
        const nowIso = new Date().toISOString();
        const detectedExam = detectExamFromText('', groupName);
        const label = `New Joiner in ${groupName || 'External Group'}`;

        const idx = leads.findIndex((l) => l.key === key);
        if (idx >= 0) {
            const cur = leads[idx];
            if (!cur.lead_type) cur.lead_type = 'new_joiner';
            if (Number(cur.score || 0) < 6) cur.score = 6;
            cur.is_prime = true;
            cur.last_active_at = nowIso;
        } else {
            leads.push({
                key,
                platform,
                lead_type: 'new_joiner',
                name: senderName || 'Aspirant',
                phone: phone || '',
                username: username || '',
                group_name: groupName || groupId || 'External Group',
                detected_exam: detectedExam,
                score: 6,
                msg_count: 0,
                question_count: 0,
                sample_question: label.slice(0, 180),
                is_prime: true,
                first_seen_at: nowIso,
                last_active_at: nowIso,
            });
        }

        leads.sort((a, b) => Number(b.score || 0) - Number(a.score || 0));
        dash.prime_group_leads = leads.slice(0, 500);

        await supabaseAdmin
            .from('institute_settings')
            .update({ admin_dashboard_config: dash })
            .eq('institute_id', instituteId);

        return true;
    } catch (e) {
        console.warn('[PrimeLeadRadar Joiner Warn]:', e.message);
        return null;
    }
}
