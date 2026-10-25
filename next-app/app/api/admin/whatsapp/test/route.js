import { NextResponse } from 'next/server';
import { sendWhatsAppMessage } from '@/lib/whatsapp';

export async function POST(request) {
    try {
        const body = await request.json();
        const { phone, sessionId, customMessage } = body;

        if (!phone) {
            return NextResponse.json({ success: false, error: 'Phone number is required' }, { status: 400 });
        }

        const message = customMessage || 
            `🎉 *OpenWA Gateway Test*\n\nYour LMS WhatsApp integration is working successfully!\n• Sent from: LMS Admin Console\n• Gateway: OpenWA Self-Hosted\n• Timestamp: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`;

        const result = await sendWhatsAppMessage({
            to: phone,
            message,
            sessionId
        });

        if (!result.success) {
            return NextResponse.json(result, { status: 400 });
        }

        return NextResponse.json({
            success: true,
            message: 'Test message sent successfully!',
            details: result
        });
    } catch (err) {
        console.error('[API WhatsApp Test] Error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
