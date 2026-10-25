/**
 * OpenWA WhatsApp Gateway Service
 * Integrates self-hosted OpenWA server with the LMS application.
 */

export function normalizeWhatsAppNumber(rawPhone) {
    if (!rawPhone) return null;
    const clean = rawPhone.toString().replace(/[^0-9]/g, '');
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
            cache: 'no-store'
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
export async function sendWhatsAppMessage({ to, message, sessionId }) {
    const config = getOpenWAConfig();
    const activeSessionId = sessionId || config.sessionId;

    if (!to || !message) {
        return { success: false, error: 'Recipient phone number and message are required' };
    }

    const chatId = normalizeWhatsAppNumber(to);
    if (!chatId) {
        return { success: false, error: `Invalid phone number format: ${to}` };
    }

    const url = `${config.gatewayUrl}/api/sessions/${activeSessionId}/messages/send-text`;

    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Api-Key': config.apiKey,
            },
            body: JSON.stringify({
                chatId: chatId,
                text: message,
            }),
        });

        const data = await res.json();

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
