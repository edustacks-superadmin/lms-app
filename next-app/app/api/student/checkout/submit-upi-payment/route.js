import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { supabaseAdmin } from '@/lib/supabase';
import { sendEmail } from '@/lib/emailHelper';
import { rewardReferralOnPurchase } from '@/lib/server/referralService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
    try {
        const body = await request.json();
        const {
            orderId,
            dbOrderId,
            memberId,
            userEmail,
            amount,
            utr,
            productId,
            isWalletRecharge = false,
            numAmount
        } = body;

        const cleanUtr = (utr || '').trim();
        if (!cleanUtr || cleanUtr.length < 6) {
            return NextResponse.json({
                success: false,
                error: 'Please enter a valid 12-digit UPI Transaction / UTR ID'
            }, { status: 400 });
        }

        const resolvedMemberId = parseInt(memberId, 10);
        if (isNaN(resolvedMemberId)) {
            return NextResponse.json({
                success: false,
                error: 'Member ID is required'
            }, { status: 400 });
        }

        const now = new Date();

        // 1. Handle Wallet Recharge
        if (isWalletRecharge) {
            const rechargeVal = parseFloat(numAmount || amount);
            if (isNaN(rechargeVal) || rechargeVal <= 0) {
                return NextResponse.json({ success: false, error: 'Invalid recharge amount' }, { status: 400 });
            }

            // Calculate bonus if applicable
            let bonusVal = 0;
            if (rechargeVal >= 500) bonusVal = Math.round(rechargeVal * 0.1);
            else if (rechargeVal >= 200) bonusVal = 20;

            const totalCredit = rechargeVal + bonusVal;

            // Fetch current wallet
            const currentWallet = await prisma.wallets.findUnique({
                where: { member_id: resolvedMemberId }
            });

            const currentBalance = Number(currentWallet?.balance || 0);
            const newBalance = currentBalance + totalCredit;

            // Upsert wallet
            await prisma.wallets.upsert({
                where: { member_id: resolvedMemberId },
                update: { balance: newBalance, updated_at: now },
                create: {
                    member_id: resolvedMemberId,
                    balance: newBalance,
                    created_at: now,
                    updated_at: now
                }
            });

            // Record transaction
            await prisma.wallet_transactions.create({
                data: {
                    wallet_id: currentWallet?.id || resolvedMemberId,
                    type: 'credit',
                    amount: totalCredit,
                    balance_after: newBalance,
                    description: `UPI QR Recharge: ₹${rechargeVal}${bonusVal > 0 ? ` (+₹${bonusVal} Bonus)` : ''} (UTR: ${cleanUtr})`,
                    created_at: now
                }
            });

            return NextResponse.json({
                success: true,
                message: `₹${totalCredit} added to your wallet successfully!`,
                newBalance
            });
        }

        // 2. Handle Course Purchase
        let targetOrder = null;

        // Try finding order by dbOrderId or orderId
        if (dbOrderId) {
            const { data } = await supabaseAdmin
                .from('orders')
                .select('*')
                .eq('id', dbOrderId)
                .maybeSingle();
            targetOrder = data;
        }

        if (!targetOrder && orderId) {
            const { data } = await supabaseAdmin
                .from('orders')
                .select('*')
                .eq('razorpay_order_id', orderId)
                .maybeSingle();
            targetOrder = data;
        }

        const resolvedProductId = targetOrder?.product_id || parseInt(productId, 10);
        const resolvedAmount = parseFloat(targetOrder?.amount || amount || 0);

        // Update or create order
        if (targetOrder) {
            await supabaseAdmin
                .from('orders')
                .update({
                    status: 'completed',
                    payment_method: 'upi_qr',
                    payment_notes: `Paid via Dynamic UPI QR - UTR: ${cleanUtr}`,
                    payment_verified_at: now.toISOString()
                })
                .eq('id', targetOrder.id);
        } else if (resolvedProductId) {
            const { data: newOrder } = await supabaseAdmin
                .from('orders')
                .insert({
                    member_id: resolvedMemberId,
                    product_id: resolvedProductId,
                    amount: resolvedAmount,
                    status: 'completed',
                    payment_method: 'upi_qr',
                    payment_notes: `Paid via Dynamic UPI QR - UTR: ${cleanUtr}`,
                    payment_verified_at: now.toISOString(),
                    user_email: userEmail || '',
                    institute_id: 10
                })
                .select()
                .single();
            targetOrder = newOrder;
        }

        // Fetch courses linked to product
        if (resolvedProductId) {
            const { data: linkedCourses } = await supabaseAdmin
                .from('courses')
                .select('id, title')
                .contains('allowed_products', [resolvedProductId]);

            // Fetch product validity
            const { data: product } = await supabaseAdmin
                .from('products')
                .select('validity_type, validity, title')
                .eq('id', resolvedProductId)
                .maybeSingle();

            let expiresAt = null;
            if (product?.validity_type === 'Fixed (calendar date)' && product.validity) {
                expiresAt = new Date(`${product.validity}T23:59:59.999Z`).toISOString();
            } else if (product?.validity_type === 'Relative (in days)' && product.validity) {
                const days = parseInt(product.validity, 10);
                if (!isNaN(days) && days > 0) {
                    expiresAt = new Date(Date.now() + days * 86400000).toISOString();
                }
            }

            if (linkedCourses && linkedCourses.length > 0) {
                for (const course of linkedCourses) {
                    const { data: existing } = await supabaseAdmin
                        .from('enrollments')
                        .select('id, expires_at, cycle_number')
                        .eq('member_id', resolvedMemberId)
                        .eq('course_id', course.id)
                        .maybeSingle();

                    if (!existing) {
                        await supabaseAdmin.from('enrollments').insert({
                            member_id: resolvedMemberId,
                            course_id: course.id,
                            status: 'active',
                            enrolled_at: now.toISOString(),
                            expires_at: expiresAt,
                            progress: 0,
                            cycle_number: 1
                        });
                    } else if (existing.expires_at && new Date(existing.expires_at) < now) {
                        await supabaseAdmin.from('enrollments').update({
                            status: 'active',
                            enrolled_at: now.toISOString(),
                            expires_at: expiresAt,
                            cycle_number: (existing.cycle_number || 1) + 1
                        }).eq('id', existing.id);
                    }
                }
            }

            // Trigger referral reward
            try {
                await rewardReferralOnPurchase({
                    refereeMemberId: resolvedMemberId,
                    orderId: targetOrder?.id || orderId || `UPI-${cleanUtr}`,
                    orderAmount: resolvedAmount
                });
            } catch (refErr) {
                console.error('Referral reward check error:', refErr);
            }

            // Send confirmation email
            if (userEmail) {
                try {
                    await sendEmail({
                        to: userEmail,
                        subject: `Course Access Activated — ${product?.title || 'Mahesh IES Academy'}`,
                        html: `
                            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
                                <h2 style="color: #059669;">🎉 Payment & Enrollment Confirmed!</h2>
                                <p>Hi Student,</p>
                                <p>Your payment of <strong>₹${resolvedAmount.toFixed(2)}</strong> via UPI (UTR: <code>${cleanUtr}</code>) has been confirmed.</p>
                                <p>Course: <strong>${product?.title || 'Your Course'}</strong></p>
                                <p>You can now open the Mahesh IES Academy mobile app and start learning immediately in <strong>My Courses</strong>.</p>
                                <br/>
                                <p>Best regards,<br/><strong>Mahesh IES Academy</strong></p>
                            </div>
                        `
                    });
                } catch (emailErr) {
                    console.error('Failed to send confirmation email:', emailErr);
                }
            }

            // Send Admin Telegram Order Alert
            try {
                const { notifyTelegramNewOrder } = await import('@/lib/telegram-admin');
                await notifyTelegramNewOrder({
                    orderId: targetOrder?.id || `UPI-${cleanUtr}`,
                    amount: resolvedAmount,
                    productName: product?.title || 'Course',
                    userEmail: userEmail || '',
                    paymentMethod: `UPI QR (UTR: ${cleanUtr})`,
                    instituteId: 10
                });
            } catch (tgErr) {
                console.error('Telegram admin order alert failed:', tgErr);
            }
        }

        return NextResponse.json({
            success: true,
            message: 'Payment verified and enrolled successfully!',
            orderId: targetOrder?.id
        });
    } catch (error) {
        console.error('Error in submit-upi-payment:', error);
        return NextResponse.json({ success: false, error: error.message || 'Payment submission failed' }, { status: 500 });
    }
}
