import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { INSTITUTES } from '../config';
import { sendMessage } from '../client';

export async function handleRevenue(chatId, instId) {
    const instName = INSTITUTES[instId]?.name || 'Institute';

    // 1. Calculate today's start in Indian Standard Time (IST, UTC+05:30)
    const now = new Date();
    const istOffsetMs = 5.5 * 60 * 60 * 1000;
    const istNow = new Date(now.getTime() + istOffsetMs);
    const istMidnight = new Date(Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate()));
    const todayStart = new Date(istMidnight.getTime() - istOffsetMs);

    // 2. 7 Days ago from today's midnight in IST
    const weekStart = new Date(todayStart.getTime() - 7 * 24 * 60 * 60 * 1000);

    const validStatuses = ['completed', 'COMPLETED', 'success', 'SUCCESS', 'paid', 'PAID'];

    const { data: todayOrders, error: err1 } = await supabaseAdmin
        .from('orders')
        .select('id, amount, status')
        .eq('institute_id', instId)
        .in('status', validStatuses)
        .gte('created_at', todayStart.toISOString());

    const { data: weekOrders, error: err2 } = await supabaseAdmin
        .from('orders')
        .select('id, amount, status')
        .eq('institute_id', instId)
        .in('status', validStatuses)
        .gte('created_at', weekStart.toISOString());

    if (err1 || err2) {
        return sendMessage(chatId, `⚠️ Error fetching revenue: ${(err1 || err2).message}`);
    }

    const todayTotal = (todayOrders || []).reduce((sum, o) => sum + (Number(o.amount) || 0), 0);
    const weekTotal = (weekOrders || []).reduce((sum, o) => sum + (Number(o.amount) || 0), 0);

    const text = `
💰 <b>Revenue Summary</b> — <i>${instName}</i>
━━━━━━━━━━━━━━━━━━━
📅 <b>Today:</b>
• Total Collections: <b>₹${todayTotal.toLocaleString('en-IN')}</b>
• Successful Admissions: <b>${todayOrders?.length || 0}</b>

📈 <b>Last 7 Days:</b>
• Total Collections: <b>₹${weekTotal.toLocaleString('en-IN')}</b>
• Successful Admissions: <b>${weekOrders?.length || 0}</b>

<i>Data synchronized in real-time with Razorpay & Supabase.</i>
    `.trim();

    return sendMessage(chatId, text, {
        inline_keyboard: [
            [{ text: '🔄 Refresh Revenue', callback_data: `refresh_revenue_${instId}` }]
        ]
    });
}
