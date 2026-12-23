import { NextResponse } from 'next/server';
import { processTelegramUpdate } from '@/lib/telegram-admin';

export const maxDuration = 60;

export async function POST(req) {
    try {
        const update = await req.json();
        await processTelegramUpdate(update);
        return NextResponse.json({ ok: true });
    } catch (err) {
        console.error('[Telegram Webhook HTTP POST Error]:', err);
        return NextResponse.json({ ok: true }); // Always return 200 so Telegram does not loop
    }
}

export async function GET() {
    return NextResponse.json({
        status: 'online',
        service: 'Mahesh LMS Telegram Agentic Admin (Modular Architecture)',
        timestamp: new Date().toISOString()
    });
}
