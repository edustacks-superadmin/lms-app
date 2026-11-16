import { NextResponse } from 'next/server';
import crypto from 'crypto';
import prisma from '@/lib/prisma';
import Razorpay from 'razorpay';
import { supabaseAdmin } from '@/lib/supabase';
import { verifyAndCreditRecharge } from '@/lib/server/walletService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
    try {
        const body = await request.json();
        const { orderId, paymentLinkId, memberId, rechargeAmount, isWalletRecharge = false } = body;

        if (!orderId && !paymentLinkId) {
            return NextResponse.json({ success: false, error: 'Order ID or Payment Link ID required' }, { status: 400 });
        }

        const instituteSettings = await prisma.institute_settings.findUnique({
            where: { id: 10 },
            select: { razorpay_key_id: true, razorpay_key_secret: true }
        });

        if (!instituteSettings?.razorpay_key_id || !instituteSettings?.razorpay_key_secret) {
            return NextResponse.json({ success: false, error: 'Razorpay configuration missing' }, { status: 500 });
        }

        const razorpay = new Razorpay({
            key_id: instituteSettings.razorpay_key_id,
            key_secret: instituteSettings.razorpay_key_secret
        });

        let capturedPayment = null;
        let actualOrderId = orderId;

        // 1. If orderId is provided, check its payments
        if (orderId) {
            try {
                const payments = await razorpay.orders.fetchPayments(orderId);
                if (payments && payments.items && payments.items.length > 0) {
                    capturedPayment = payments.items.find(p => p.status === 'captured' || p.status === 'authorized');
                }
            } catch (err) {
                console.warn('Error fetching order payments:', err.message);
            }
        }

        // 2. If paymentLinkId is provided and not yet found, check payment link
        if (!capturedPayment && paymentLinkId) {
            try {
                const plink = await razorpay.paymentLink.fetch(paymentLinkId);
                if (plink.status === 'paid' && plink.order_id) {
                    actualOrderId = plink.order_id;
                    const plinkPayments = await razorpay.orders.fetchPayments(plink.order_id);
                    if (plinkPayments && plinkPayments.items && plinkPayments.items.length > 0) {
                        capturedPayment = plinkPayments.items.find(p => p.status === 'captured' || p.status === 'authorized');
                    }
                }
            } catch (err) {
                console.warn('Error fetching payment link:', err.message);
            }
        }

        if (!capturedPayment) {
            return NextResponse.json({
                success: true,
                paid: false,
                status: 'pending'
            });
        }

        // Payment was captured!
        const paymentId = capturedPayment.id;
        const signature = crypto
            .createHmac('sha256', instituteSettings.razorpay_key_secret)
            .update(actualOrderId + '|' + paymentId)
            .digest('hex');

        // Handle Wallet Recharge vs Course Order
        if (isWalletRecharge) {
            if (memberId && rechargeAmount) {
                try {
                    await verifyAndCreditRecharge({
                        memberId: parseInt(memberId, 10),
                        razorpayOrderId: actualOrderId,
                        razorpayPaymentId: paymentId,
                        razorpaySignature: signature,
                        rechargeAmount: Number(rechargeAmount),
                        instituteId: 10
                    });
                } catch (walletErr) {
                    console.error('Wallet auto-credit error:', walletErr);
                }
            }
        } else {
            // Course purchase fulfillment
            try {
                const { data: updatedOrders } = await supabaseAdmin
                    .from('orders')
                    .update({
                        status: 'completed',
                        razorpay_payment_id: paymentId,
                        razorpay_signature: signature,
                        payment_verified_at: new Date().toISOString()
                    })
                    .eq('razorpay_order_id', actualOrderId)
                    .select('*, products(*)');

                if (updatedOrders && updatedOrders.length > 0) {
                    const userEmail = updatedOrders[0].user_email;
                    const { data: member } = await supabaseAdmin
                        .from('members')
                        .select('*')
                        .ilike('email', userEmail)
                        .maybeSingle();

                    const productNames = updatedOrders.map(o => o.products?.title || 'Course').join(', ');
                    const totalAmount = updatedOrders.reduce((sum, o) => sum + parseFloat(o.amount || o.total_amount || 0), 0);
                    const memberName = member
                        ? ([member.first_name, member.last_name].filter(Boolean).join(' ') || member.display_name || member.username || 'Student')
                        : (updatedOrders[0]?.billing_name || updatedOrders[0]?.name || userEmail?.split('@')[0] || 'Student');
                    const studentPhone = member?.phone_number || updatedOrders[0]?.phone || updatedOrders[0]?.billing_phone || '';
                    const displayOrderId = updatedOrders[0]?.id || actualOrderId;

                    if (member) {
                        // Referral reward
                        try {
                            const { rewardReferralOnPurchase } = await import('@/lib/server/referralService');
                            const totalSpent = updatedOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
                            await rewardReferralOnPurchase({
                                refereeMemberId: member.id,
                                orderId: actualOrderId,
                                orderAmount: totalSpent
                            });
                        } catch (refErr) {
                            console.error('Referral reward check error:', refErr);
                        }

                        // Enroll courses
                        for (const order of updatedOrders) {
                            const { data: linkedCourses } = await supabaseAdmin
                                .from('courses')
                                .select('id')
                                .contains('allowed_products', [order.product_id]);

                            if (linkedCourses && linkedCourses.length > 0) {
                                for (const c of linkedCourses) {
                                    const { data: existing } = await supabaseAdmin
                                        .from('enrollments')
                                        .select('id')
                                        .eq('member_id', member.id)
                                        .eq('course_id', c.id)
                                        .maybeSingle();

                                    if (!existing) {
                                        await supabaseAdmin.from('enrollments').insert({
                                            member_id: member.id,
                                            course_id: c.id,
                                            status: 'active',
                                            enrolled_at: new Date().toISOString(),
                                            progress: 0,
                                            cycle_number: 1
                                        });
                                    }
                                }
                            }
                        }
                    }

                    // --- Send Admin Telegram Order Alert ---
                    try {
                        const { notifyTelegramNewOrder } = await import('@/lib/telegram-admin');
                        await notifyTelegramNewOrder({
                            orderId: displayOrderId,
                            amount: totalAmount,
                            productName: productNames,
                            userEmail: member?.email || userEmail || 'N/A',
                            userName: memberName,
                            userPhone: studentPhone,
                            paymentMethod: 'Razorpay',
                            instituteId: updatedOrders[0]?.institute_id || 10
                        });
                    } catch (tgErr) {
                        console.error('Telegram admin order alert failed:', tgErr);
                    }
                }
            } catch (fulfillErr) {
                console.error('Order fulfillment error:', fulfillErr);
            }
        }

        return NextResponse.json({
            success: true,
            paid: true,
            paymentId,
            orderId: actualOrderId,
            signature
        });
    } catch (error) {
        console.error('Error checking payment status:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
