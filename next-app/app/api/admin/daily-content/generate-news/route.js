import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { autoGenerateAndSaveDailyNews } from '@/lib/dailyNewsService';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

function getTodayIST() {
    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });
    return formatter.format(new Date());
}

export async function POST(req) {
    try {
        const body = await req.json().catch(() => ({}));
        const targetDate = body.publish_date || getTodayIST();
        const instituteId = parseInt(body.institute_id || '10', 10);

        console.log(`[Generate-News API] Generating Current Affairs for ${targetDate}...`);
        const item = await autoGenerateAndSaveDailyNews(targetDate, instituteId, supabaseAdmin);

        return NextResponse.json({
            success: true,
            message: `Current Affairs generated and scheduled for ${targetDate}`,
            item
        });
    } catch (err) {
        console.error('[Generate-News API] Error:', err);
        return NextResponse.json({
            success: false,
            error: err.message
        }, { status: 500 });
    }
}
