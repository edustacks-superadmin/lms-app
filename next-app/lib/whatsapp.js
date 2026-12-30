import { supabaseAdmin } from './supabase.js';

/**
 * OpenWA WhatsApp Gateway Service
 * Integrates self-hosted OpenWA server with the LMS application.
 */

export const DEFAULT_WHATSAPP_TEMPLATES = {
    welcome: {
        title: 'New Student Welcome',
        trigger: 'Sent immediately when a student signs up',
        enabled: true,
        template: `👋 *Welcome to {{academy_name}}!*

Dear *{{student_name}}*,

We are thrilled to welcome you to our official learning platform! 🎓

Here is what you can do right now:
✅ Access high-yield video lectures & study materials
✅ Practice unit-wise & full-length mock test series
✅ Track your test scores and performance analytics

🔑 *Your Student Portal:*
{{dashboard_url}}

Need assistance? Reply directly to this WhatsApp message.

We wish you the very best in your preparation journey! 🚀`,
        variables: ['{{student_name}}', '{{academy_name}}', '{{dashboard_url}}', '{{email}}']
    },
    order_confirmation: {
        title: 'Order & Enrollment Confirmed',
        trigger: 'Sent immediately upon successful payment verification',
        enabled: true,
        template: `🎉 *Enrollment Confirmed!*

Dear *{{student_name}}*,
Thank you for purchasing *{{product_name}}*.

• Order ID: #{{order_id}}
• Amount Paid: ₹{{amount}}
• Access: Active

Start learning now:
{{dashboard_url}}

Happy Learning! 🚀`,
        variables: ['{{student_name}}', '{{product_name}}', '{{order_id}}', '{{amount}}', '{{dashboard_url}}']
    },
    abandoned_checkout: {
        title: 'Abandoned Checkout Recovery',
        trigger: 'Sent every 15-30m to students with pending unpaid checkouts',
        enabled: true,
        template: `🛒 *Incomplete Order Notice - {{academy_name}}*

Dear *{{student_name}}*,

We noticed that your checkout for *{{product_name}}* was not completed.

📋 *Order Details:*
• *Order ID:* #{{order_id}}
• *Product:* {{product_name}}
• *Pending Amount:* ₹{{amount}}
• *Status:* Pending Completion

Your reserved access is waiting for you! Click the link below to review details and complete your enrollment:

👉 *Resume Order Directly:*
{{product_url}}

💡 *Need Payment Assistance?*
If you faced a transaction failure or prefer direct GPay / PhonePe UPI transfer, reply to this message and our admin team will verify and activate your access manually.

We wish you all the best in your exam preparation! 🚀`,
        variables: ['{{student_name}}', '{{academy_name}}', '{{product_name}}', '{{order_id}}', '{{amount}}', '{{product_url}}']
    },
    exam_result: {
        title: 'Exam Result Report',
        trigger: 'Sent when an exam attempt is submitted and evaluated',
        enabled: true,
        template: `📊 *Exam Attempt Report - {{academy_name}}*

Dear *{{student_name}}*,

Here is the summary of your latest exam attempt:

📝 *Exam:* {{exam_title}}
🎯 *Your Score:* {{score}} / {{total_marks}}
📌 *Passing Marks:* {{passing_marks}}
⏱️ *Submitted On:* {{submitted_at}}
📈 *Status:* {{status}}

💡 *Review Solutions & Analytics:*
Check your detailed solutions and question analysis directly on your student portal:
{{dashboard_url}}

Keep up the regular practice and revisions! 🚀`,
        variables: ['{{student_name}}', '{{academy_name}}', '{{exam_title}}', '{{score}}', '{{total_marks}}', '{{passing_marks}}', '{{submitted_at}}', '{{status}}', '{{dashboard_url}}']
    }
};

/**
 * Replaces {{placeholder}} tokens with provided variable values
 */
export function renderWhatsAppTemplate(templateString, variables = {}) {
    if (!templateString) return '';
    let rendered = templateString;
    for (const [key, val] of Object.entries(variables)) {
        const cleanKey = key.replace(/[{}]/g, '').trim();
        const regex = new RegExp(`{{\\s*${cleanKey}\\s*}}`, 'gi');
        rendered = rendered.replace(regex, val !== undefined && val !== null ? String(val) : '');
    }
    return rendered;
}

/**
 * Retrieve active template (from DB feature_flags or default)
 */
export async function getActiveWhatsAppTemplate(templateKey) {
    const defaultObj = DEFAULT_WHATSAPP_TEMPLATES[templateKey];
    if (!defaultObj) return null;

    try {
        const { data: inst } = await supabaseAdmin
            .from('institute_settings')
            .select('feature_flags')
            .limit(1)
            .single();

        const customTemplates = inst?.feature_flags?.whatsapp_templates;
        if (customTemplates && customTemplates[templateKey]) {
            return {
                ...defaultObj,
                ...customTemplates[templateKey]
            };
        }
    } catch (err) {
        console.warn(`[WhatsApp Template] Error fetching template for ${templateKey}:`, err.message);
    }

    return defaultObj;
}

export function normalizeWhatsAppNumber(rawPhone) {
    if (!rawPhone) return null;
    const rawStr = rawPhone.toString().trim();
    if (rawStr.endsWith('@lid') || rawStr.endsWith('@c.us') || rawStr.endsWith('@g.us') || rawStr.endsWith('@newsletter')) {
        return rawStr;
    }
    const clean = rawStr.replace(/[^0-9]/g, '');
    if (!clean) return null;

    // If 10 digits, prepend India country code 91
    const withCountryCode = clean.length === 10 ? `91${clean}` : clean;
    return `${withCountryCode}@c.us`;
}

export function getOpenWAConfig() {
    return {
        gatewayUrl: process.env.OPENWA_GATEWAY_URL || 'http://43.204.110.87:3000',
        apiKey: process.env.OPENWA_API_KEY || 'owa_k1_d5c8a47d332844740fac710daf714c311b11edfd464de0b33905ad74ab7b0b4d',
        sessionId: process.env.OPENWA_SESSION_ID || '345a5440-f70b-4a67-a75d-bd22c036a2cd',
    };
}

/**
 * Fetch all available OpenWA sessions and their status
 */
export async function getWhatsAppSessions() {
    const { gatewayUrl, apiKey } = getOpenWAConfig();
    try {
        const res = await fetch(`${gatewayUrl}/api/sessions`, {
            method: 'GET',
            headers: {
                'X-Api-Key': apiKey,
            },
            cache: 'no-store',
            signal: AbortSignal.timeout(15000)
        });

        if (!res.ok) {
            return { success: false, error: `Gateway returned HTTP ${res.status}` };
        }

        const data = await res.json();
        return { success: true, sessions: Array.isArray(data) ? data : [] };
    } catch (err) {
        console.error('[OpenWA] Failed to fetch sessions:', err.message);
        return { success: false, error: err.message };
    }
}

/**
 * Send a WhatsApp text message to a student/user
 * @param {Object} params
 * @param {string} params.to - Recipient phone number (e.g. "9876543210" or "919876543210")
 * @param {string} params.message - Text content to send
 * @param {string} [params.sessionId] - Optional override session ID
 */
let cachedActiveSessionId = null;
let cachedSessionAt = 0;

export async function resolveActiveWhatsAppSessionId(forceRefresh = false) {
    const config = getOpenWAConfig();
    const now = Date.now();
    if (!forceRefresh && cachedActiveSessionId && now - cachedSessionAt < 5 * 60 * 1000) {
        return cachedActiveSessionId;
    }
    let activeSessionId = config.sessionId;
    try {
        const sessionsRes = await getWhatsAppSessions();
        if (sessionsRes.success && sessionsRes.sessions && sessionsRes.sessions.length > 0) {
            const matched = sessionsRes.sessions.find(s =>
                s.id === activeSessionId ||
                s.id.startsWith(activeSessionId) ||
                activeSessionId.startsWith(s.id) ||
                s.name === activeSessionId ||
                s.name === 'default'
            ) || sessionsRes.sessions.find(s => s.status === 'ready' || s.status === 'connected') || sessionsRes.sessions[0];

            if (matched && matched.id) {
                activeSessionId = matched.id;
                cachedActiveSessionId = activeSessionId;
                cachedSessionAt = now;

                if (matched.status === 'failed' || matched.status === 'stopped' || matched.status === 'disconnected') {
                    console.log(`[OpenWA] Session ${matched.id} is ${matched.status}. Attempting auto-start...`);
                    await fetch(`${config.gatewayUrl}/api/sessions/${matched.id}/start`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'X-Api-Key': config.apiKey,
                        },
                        body: JSON.stringify({ name: matched.name || 'default' }),
                    }).catch(e => console.warn('[OpenWA] Auto-start attempt failed:', e.message));
                }
            }
        }
    } catch (e) {
        console.warn('[OpenWA] Failed to auto-resolve session, falling back to configured ID:', e.message);
    }
    return activeSessionId;
}

export async function sendWhatsAppMessage({ to, message, sessionId }) {
    const config = getOpenWAConfig();
    let activeSessionId = sessionId || await resolveActiveWhatsAppSessionId(false);

    if (!to || !message) {
        return { success: false, error: 'Recipient phone number and message are required' };
    }

    const chatId = normalizeWhatsAppNumber(to);
    if (!chatId) {
        return { success: false, error: `Invalid phone number format: ${to}` };
    }

    const url = `${config.gatewayUrl}/api/sessions/${activeSessionId}/messages/send-text`;

    try {
        let res = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Api-Key': config.apiKey,
            },
            body: JSON.stringify({
                chatId: chatId,
                text: message,
            }),
            signal: AbortSignal.timeout(15000),
        });

        let data = await res.json();

        // If gateway says session is not active, attempt an auto-start and retry once
        if (!res.ok && (data.message?.includes('not active') || data.message?.includes('Start the session first'))) {
            console.log(`[OpenWA] Session ${activeSessionId} not active. Attempting start & retry...`);
            try {
                await fetch(`${config.gatewayUrl}/api/sessions/${activeSessionId}/start`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Api-Key': config.apiKey,
                    },
                    body: JSON.stringify({ name: 'default' }),
                    signal: AbortSignal.timeout(5000),
                });

                // Wait 2s for session to spin up
                await new Promise(r => setTimeout(r, 2000));

                res = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Api-Key': config.apiKey,
                    },
                    body: JSON.stringify({
                        chatId: chatId,
                        text: message,
                    }),
                    signal: AbortSignal.timeout(6000),
                });
                data = await res.json();
            } catch (retryErr) {
                console.warn('[OpenWA] Retry after start failed:', retryErr.message);
            }
        }

        if (res.ok || res.status === 201) {
            return {
                success: true,
                messageId: data.id || data.messageId,
                status: 'sent',
                data,
            };
        } else {
            console.error('[OpenWA] Send message error:', data);
            return {
                success: false,
                status: res.status,
                error: data.message || data.error || 'Failed to send WhatsApp message',
                data,
            };
        }
    } catch (err) {
        console.error('[OpenWA] Connection error sending message:', err.message);
        return {
            success: false,
            error: err.message,
        };
    }
}
