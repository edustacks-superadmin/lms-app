import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://xalbtjoykovnlbjeddtv.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const DEFAULT_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'VbHg1p6oW8vTsM2tHWgIAX7G';

export default async function handler(req, res) {
    // CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
        const razorpay_order_id = body.razorpay_order_id || body.orderId || body.order_id;
        const razorpay_payment_id = body.razorpay_payment_id || body.paymentId || body.payment_id;
        const razorpay_signature = body.razorpay_signature || body.signature;
        const instituteId = body.instituteId || body.institute_id || 10;
        const dbOrderId = body.dbOrderId;

        if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
            return res.status(400).json({
                success: false,
                verified: false,
                error: 'Missing required payment verification fields (order_id, payment_id, signature)'
            });
        }

        const candidateSecrets = [DEFAULT_KEY_SECRET];

        if (instituteId) {
            try {
                const { data } = await supabase
                    .from('institute_settings')
                    .select('razorpay_key_secret')
                    .eq('id', instituteId)
                    .maybeSingle();

                if (data?.razorpay_key_secret && !candidateSecrets.includes(data.razorpay_key_secret)) {
                    candidateSecrets.unshift(data.razorpay_key_secret);
                }
            } catch (err) {
                console.warn('[verify-payment] Error fetching institute secret:', err.message);
            }
        }

        const data = `${razorpay_order_id}|${razorpay_payment_id}`;
        let isMatch = false;

        for (const secret of candidateSecrets) {
            if (!secret) continue;
            const generatedSignature = crypto
                .createHmac('sha256', secret)
                .update(data)
                .digest('hex');

            if (generatedSignature === razorpay_signature) {
                isMatch = true;
                break;
            }
        }

        if (!isMatch) {
            console.error('[verify-payment] Signature mismatch for order:', razorpay_order_id);
            return res.status(400).json({
                success: false,
                verified: false,
                error: 'Payment verification failed: Signature mismatch'
            });
        }

        // Signature verified! Now complete order and enroll student in Supabase
        try {
            // Find order
            let orderQuery = supabase.from('orders').select('*');
            if (razorpay_order_id) {
                orderQuery = orderQuery.eq('razorpay_order_id', razorpay_order_id);
            } else if (dbOrderId) {
                orderQuery = orderQuery.eq('id', dbOrderId);
            }
            const { data: order } = await orderQuery.maybeSingle();

            if (order) {
                // Update order to completed
                await supabase
                    .from('orders')
                    .update({
                        status: 'completed',
                        razorpay_payment_id: razorpay_payment_id,
                        razorpay_signature: razorpay_signature,
                        payment_verified_at: new Date().toISOString()
                    })
                    .eq('id', order.id);

                // Auto-enroll student into linked courses
                const userEmail = order.user_email;
                let productIdsToEnroll = [];

                // Check payment_notes for multiple cart product IDs
                try {
                    if (order.payment_notes) {
                        const notesData = typeof order.payment_notes === 'string'
                            ? JSON.parse(order.payment_notes)
                            : order.payment_notes;
                        if (Array.isArray(notesData?.product_ids) && notesData.product_ids.length > 0) {
                            productIdsToEnroll = notesData.product_ids.map(Number);
                        }
                    }
                } catch (notesErr) {
                    console.warn('[verify-payment] Error parsing payment_notes:', notesErr.message);
                }

                if (productIdsToEnroll.length === 0 && order.product_id) {
                    productIdsToEnroll = [Number(order.product_id)];
                }

                if (productIdsToEnroll.length > 0 && userEmail) {
                    const { data: member } = await supabase
                        .from('members')
                        .select('id, institute_id, first_name, last_name, display_name, phone_number, username')
                        .ilike('email', userEmail)
                        .maybeSingle();

                    // Fetch product validity & title details
                    const { data: productsData } = await supabase
                        .from('products')
                        .select('id, title, validity_type, validity')
                        .in('id', productIdsToEnroll);

                    if (member) {
                        const { data: courses } = await supabase
                            .from('courses')
                            .select('id, title, allowed_products');

                        const matchedCourses = (courses || []).filter(c =>
                            c.allowed_products &&
                            Array.isArray(c.allowed_products) &&
                            productIdsToEnroll.some(pid => c.allowed_products.includes(pid))
                        );

                        for (const c of matchedCourses) {
                            const matchingProduct = (productsData || []).find(p => c.allowed_products.includes(p.id));
                            let expiresAt = null;
                            if (matchingProduct?.validity_type === 'Fixed (calendar date)' && matchingProduct.validity) {
                                expiresAt = new Date(`${matchingProduct.validity}T23:59:59.999Z`).toISOString();
                            } else if (matchingProduct?.validity_type === 'Relative (in days)' && matchingProduct.validity) {
                                const days = parseInt(matchingProduct.validity, 10);
                                if (!isNaN(days) && days > 0) {
                                    expiresAt = new Date(Date.now() + days * 86400000).toISOString();
                                }
                            }

                            const { data: existing } = await supabase
                                .from('enrollments')
                                .select('id, cycle_number')
                                .eq('member_id', member.id)
                                .eq('course_id', c.id)
                                .maybeSingle();

                            if (!existing) {
                                await supabase
                                    .from('enrollments')
                                    .insert({
                                        member_id: member.id,
                                        course_id: c.id,
                                        institute_id: member.institute_id || instituteId || 10,
                                        status: 'active',
                                        progress: 0,
                                        enrolled_at: new Date().toISOString(),
                                        expires_at: expiresAt,
                                        cycle_number: 1
                                    });
                                console.log(`[verify-payment] Enrolled member ${member.id} in course ${c.id}`);
                            } else {
                                // Repurchase / renewal: Reactivate and increment cycle
                                await supabase
                                    .from('enrollments')
                                    .update({
                                        status: 'active',
                                        enrolled_at: new Date().toISOString(),
                                        expires_at: expiresAt,
                                        cycle_number: (existing.cycle_number || 1) + 1
                                    })
                                    .eq('id', existing.id);
                                console.log(`[verify-payment] Renewed enrollment (cycle ${(existing.cycle_number || 1) + 1}) for member ${member.id} in course ${c.id}`);
                            }
                        }

                        // Clear cart for this member
                        await supabase
                            .from('cart_items')
                            .delete()
                            .eq('member_id', member.id);
                        console.log(`[verify-payment] Cleared cart for member ${member.id}`);
                    }

                    // Send Admin Telegram Order Alert (runs reliably regardless of member record)
                    try {
                        const { data: dbAdmins } = await supabase
                            .from('admin_preferences')
                            .select('chat_id');
                        const envIds = (process.env.TELEGRAM_ADMIN_CHAT_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
                        const chatIds = [...new Set([...(dbAdmins || []).map(a => String(a.chat_id)), ...envIds])];
                        const botToken = process.env.TELEGRAM_BOT_TOKEN;

                        if (botToken && chatIds.length > 0) {
                            const prodTitle = (productsData || []).map(p => p.title || `Product #${p.id}`).join(', ') || 'Course';
                            const memberName = member
                                ? ([member.first_name, member.last_name].filter(Boolean).join(' ') || member.display_name || member.username || 'Student')
                                : 'Student';
                            const studentPhone = member?.phone_number || order?.phone || '';
                            const formattedAmount = Number(order.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                            const dateStr = new Date().toLocaleString('en-IN', {
                                timeZone: 'Asia/Kolkata',
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: true
                            });

                            const messageLines = [
                                `🎉 <b>New Order Received!</b>`,
                                `━━━━━━━━━━━━━━━━━━━`,
                                `📦 <b>Product:</b> ${prodTitle}`,
                                `💰 <b>Amount:</b> <b>₹${formattedAmount}</b>`,
                                `💳 <b>Payment:</b> Razorpay`,
                                `🆔 <b>Order ID:</b> <code>MAHESH${order.id}</code>`,
                                ``,
                                `👤 <b>Student Details:</b>`,
                                `• <b>Name:</b> ${memberName}`,
                                `• <b>Email:</b> <code>${userEmail}</code>`,
                                studentPhone ? `• <b>Phone:</b> <code>${studentPhone}</code>` : null,
                                ``,
                                `📅 <b>Date:</b> ${dateStr}`,
                                `🏛 <b>Institute:</b> <i>Mahesh IES Academy</i>`
                            ].filter(Boolean);

                            const msgText = messageLines.join('\n');
                            await Promise.all(
                                chatIds.map(cid =>
                                    fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ chat_id: cid, text: msgText, parse_mode: 'HTML' })
                                    }).catch(err => console.warn('[verify-payment] Telegram send failed:', err.message))
                                )
                            );
                            console.log(`[verify-payment] Sent Telegram order alert for MAHESH${order.id} to ${chatIds.length} chat(s)`);
                        }
                    } catch (tgErr) {
                        console.warn('[verify-payment] Telegram alert warning:', tgErr.message);
                    }
                }
            }
        } catch (dbErr) {
            console.error('[verify-payment] Database update error:', dbErr.message);
        }

        return res.status(200).json({
            success: true,
            verified: true,
            message: 'Payment signature verified successfully',
            paymentId: razorpay_payment_id,
            orderId: razorpay_order_id
        });
    } catch (error) {
        console.error('[verify-payment] Verification error:', error);
        return res.status(500).json({
            success: false,
            verified: false,
            error: error.message || 'Internal server error during verification'
        });
    }
}
