import { NextResponse } from 'next/server';
import { getWhatsAppSessions, getOpenWAConfig } from '@/lib/whatsapp';

export async function GET() {
    try {
        const config = getOpenWAConfig();
        const result = await getWhatsAppSessions();

        if (!result.success) {
            return NextResponse.json({
                success: false,
                connected: false,
                error: result.error,
                gatewayUrl: config.gatewayUrl,
                configuredSessionId: config.sessionId,
                sessions: []
            }, { status: 200 }); // return 200 so UI can display friendly offline card
        }

        const activeSession = result.sessions.find(s => s.id === config.sessionId) || result.sessions[0];

        return NextResponse.json({
            success: true,
            gatewayUrl: config.gatewayUrl,
            configuredSessionId: config.sessionId,
            activeSession: activeSession || null,
            connected: activeSession ? (activeSession.status === 'ready' || activeSession.status === 'authenticated') : false,
            sessions: result.sessions
        });
    } catch (err) {
        console.error('[API WhatsApp Status] Error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
