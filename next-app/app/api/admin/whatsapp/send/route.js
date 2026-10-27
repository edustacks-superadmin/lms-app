import { NextResponse } from 'next/server';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { getAuthenticatedUser } from '@/lib/server/auth';

export async function POST(request) {
    try {
        const { isAdmin } = await getAuthenticatedUser();
        if (!isAdmin) {
            return NextResponse.json({ success: false, error: 'Unauthorized: Admin access required' }, { status: 403 });
        }

        const body = await request.json();
        const { to, message, sessionId } = body;

        if (!to || !message) {
            return NextResponse.json({ success: false, error: 'Recipient "to" and "message" are required' }, { status: 400 });
        }

        const result = await sendWhatsAppMessage({
            to,
            message,
            sessionId
        });

        if (!result.success) {
            return NextResponse.json(result, { status: 400 });
        }

        return NextResponse.json(result);
    } catch (err) {
        console.error('[API WhatsApp Send] Error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
