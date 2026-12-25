import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { sendWhatsAppMessage, getActiveWhatsAppTemplate, renderWhatsAppTemplate } from '@/lib/whatsapp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function processAbandonedCheckouts(req) {
    try {
        const { searchParams } = new URL(req.url);
        const cronSecret = req.headers.get('x-cron-secret') || searchParams.get('secret');
        const expectedSecret = process.env.CRON_SECRET;

        if (expectedSecret && cronSecret !== expectedSecret) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const now = new Date();

        // Check if abandoned checkout template is enabled
        const tplConfig = await getActiveWhatsAppTemplate('abandoned_checkout');
        if (tplConfig?.enabled === false) {
            return NextResponse.json({
                success: true,
                message: 'Abandoned checkout WhatsApp notifications are disabled in settings',
                checked_at: now.toISOString(),
                processed: 0
            });
        }

        const force = searchParams.get('force') === 'true';
        const limit = parseInt(searchParams.get('limit') || '3', 10);
        const minutesAgoParam = parseInt(searchParams.get('minutesAgo') || '20', 10);

        const minCutoff = new Date(now.getTime() - minutesAgoParam * 60 * 1000).toISOString();
        const maxCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();

        // 1. Query pending orders that have not received a recovery message yet
        let query = supabaseAdmin
            .from('orders')
            .select('id, user_email, user_id, member_id, amount, created_at, product_id, status, recovery_sent, products(id, title, slug, price)')
            .eq('status', 'pending')
            .eq('recovery_sent', false);

        if (!force) {
            query = query
                .lte('created_at', minCutoff)
                .gte('created_at', maxCutoff);
        }

        const { data: abandonedOrders, error: fetchError } = await query
            .order('created_at', { ascending: false })
            .limit(limit);

        if (fetchError) {
            console.error('[Abandoned Checkout Cron] Fetch error:', fetchError);
            return NextResponse.json({ error: fetchError.message }, { status: 500 });
        }

        if (!abandonedOrders || abandonedOrders.length === 0) {
            return NextResponse.json({
                success: true,
                message: 'No abandoned checkouts to recover at this time',
                checked_at: now.toISOString(),
                processed: 0
            });
        }

        console.log(`[Abandoned Checkout Cron] Found ${abandonedOrders.length} pending orders to process`);

        const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://maheshiesacademy.edustacks.co.in';
        let sentCount = 0;
        const results = [];

        for (const order of abandonedOrders) {
            try {
                // Skip test accounts
                if (String(order.user_email || '').toLowerCase() === 'reviewer@test.com') {
                    await supabaseAdmin.from('orders').update({ status: 'cancelled', recovery_sent: true }).eq('id', order.id);
                    results.push({ orderId: order.id, status: 'skipped_test_account' });
                    continue;
                }

                // Skip if the student already completed an order for the same product
                if (order.product_id && (order.user_email || order.member_id || order.user_id)) {
                    let compQ = supabaseAdmin
                        .from('orders')
                        .select('id')
                        .eq('status', 'completed')
                        .eq('product_id', order.product_id)
                        .limit(1);
                    if (order.user_email) compQ = compQ.ilike('user_email', order.user_email);
                    else compQ = compQ.eq('member_id', order.member_id || order.user_id);
                    const { data: alreadyPaid } = await compQ;
                    if (alreadyPaid && alreadyPaid.length > 0) {
                        await supabaseAdmin
                            .from('orders')
                            .update({
                                status: 'cancelled',
                                recovery_sent: true,
                                payment_notes: `Superseded by completed order #${alreadyPaid[0].id}`,
                            })
                            .eq('id', order.id);
                        results.push({ orderId: order.id, status: 'superseded_already_completed', completedOrderId: alreadyPaid[0].id });
                        continue;
                    }
                }

                // Find member by user_email or user_id to get phone number
                let member = null;
                if (order.user_email) {
                    const { data: memberData } = await supabaseAdmin
                        .from('members')
                        .select('id, display_name, first_name, phone_number, custom_data')
                        .eq('email', order.user_email)
                        .maybeSingle();
                    member = memberData;
                }

                if (!member && (order.user_id || order.member_id)) {
                    const { data: memberData } = await supabaseAdmin
                        .from('members')
                        .select('id, display_name, first_name, phone_number, custom_data')
                        .eq('id', order.user_id || order.member_id)
                        .maybeSingle();
                    member = memberData;
                }

                // Resolve phone number
                let studentPhone = member?.phone_number || member?.custom_data?.phone_number;
                const studentName = member?.display_name || member?.first_name || 'Student';
                const productTitle = order.products?.title || 'Selected Course Package';
                const productId = order.product_id || order.products?.id;
                const productUrl = productId ? `${appUrl}/student/store/product/${productId}` : `${appUrl}/store`;

                // Clean and validate Indian phone number
                const cleanPhone = (studentPhone || '').toString().replace(/\D/g, '');
                const isValidPhone = cleanPhone.length >= 10 && /^[6-9]\d{9}$/.test(cleanPhone.slice(-10));

                if (!studentPhone || !isValidPhone) {
                    console.log(`[Abandoned Checkout Cron] Skipping order #${order.id} - invalid or missing phone: "${studentPhone}"`);
                    // Mark recovery_sent to true so we don't query it continuously
                    await supabaseAdmin.from('orders').update({ recovery_sent: true }).eq('id', order.id);
                    results.push({ orderId: order.id, status: 'skipped_invalid_phone', phone: studentPhone });
                    continue;
                }

                const validRecipient = cleanPhone.slice(-10);

                const recoveryMessage = renderWhatsAppTemplate(tplConfig.template, {
                    student_name: studentName,
                    academy_name: 'Mahesh IES Academy',
                    product_name: productTitle,
                    order_id: `MAHESH${order.id}`,
                    amount: String(order.amount),
                    product_url: productUrl
                });

                const sendResult = await sendWhatsAppMessage({
                    to: validRecipient,
                    message: recoveryMessage
                });

                // Mark order recovery_sent = true so it is not processed repeatedly
                await supabaseAdmin
                    .from('orders')
                    .update({ recovery_sent: true })
                    .eq('id', order.id);

                if (sendResult.success) {
                    sentCount++;
                    results.push({
                        orderId: order.id,
                        phone: validRecipient,
                        status: 'sent',
                        messageId: sendResult.messageId
                    });
                } else {
                    results.push({
                        orderId: order.id,
                        phone: validRecipient,
                        status: 'failed',
                        error: sendResult.error
                    });
                }

                // Throttle 1 second between messages
                await sleep(1000);

            } catch (orderErr) {
                console.error(`[Abandoned Checkout Cron] Error processing order #${order.id}:`, orderErr);
                results.push({ orderId: order.id, status: 'error', error: orderErr.message });
            }
        }

        return NextResponse.json({
            success: true,
            checked_at: now.toISOString(),
            total_found: abandonedOrders.length,
            sent_count: sentCount,
            results
        });

    } catch (err) {
        console.error('[Abandoned Checkout Cron] Fatal error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function GET(req) {
    return processAbandonedCheckouts(req);
}

export async function POST(req) {
    return processAbandonedCheckouts(req);
}
