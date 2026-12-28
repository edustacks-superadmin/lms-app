import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { supabaseAdmin } from '@/lib/supabase';
import { debitWallet, getWalletSummary } from '@/lib/server/walletService';
import { rewardReferralOnPurchase } from '@/lib/server/referralService';

export const dynamic = 'force-dynamic';

export async function POST(request) {
    try {
        const body = await request.json();
        const { productIds, productId, userId, userEmail, couponCode, applyUpgradeCredit } = body;

        const idsToProcess = productIds && Array.isArray(productIds) ? productIds : (productId ? [productId] : []);

        if (idsToProcess.length === 0) {
            return NextResponse.json({ success: false, error: 'No products provided' }, { status: 400 });
        }

        // 1. Fetch Product Details
        const products = await prisma.products.findMany({
            where: { id: { in: idsToProcess.map(id => parseInt(id)) } }
        });

        if (products.length === 0) {
            return NextResponse.json({ success: false, error: 'Products not found' }, { status: 404 });
        }

        // 2. Resolve Member
        let member = null;
        if (userEmail) {
            member = await prisma.members.findFirst({
                where: { email: { equals: userEmail.trim(), mode: 'insensitive' } }
            });
        }
        if (!member && userId) {
            member = await prisma.members.findFirst({
                where: { auth_user_id: userId }
            });
        }

        if (!member) {
            return NextResponse.json({ success: false, error: 'Member not found. Please log in.' }, { status: 401 });
        }

        // 3. Calculate Cart Total (including coupon if any)
        let subtotal = products.reduce((sum, p) => sum + Number(p.price || 0), 0);
        let discount = 0;
        let offerId = null;

        if (couponCode) {
            const coupon = await prisma.offers.findFirst({
                where: {
                    code: { equals: couponCode.trim(), mode: 'insensitive' },
                    is_active: true
                }
            });

            if (coupon) {
                offerId = coupon.id;
                if (coupon.discount_type === 'percentage') {
                    discount = (subtotal * Number(coupon.discount_value)) / 100;
                    if (coupon.max_discount) {
                        discount = Math.min(discount, Number(coupon.max_discount));
                    }
                } else {
                    discount = Number(coupon.discount_value);
                }
            }
        }

        // 3b. Apply Course Upgrade Credit (server-verified, single-product purchase)
        let upgradeCreditApplied = 0;
        if (applyUpgradeCredit !== false && products.length === 1) {
            try {
                const { getUpgradeOptionsForMember } = await import('@/lib/server/upgradeCreditService');
                const { bestUpgrade } = await getUpgradeOptionsForMember({
                    memberId: member.id,
                    targetProductId: products[0].id,
                });
                if (bestUpgrade?.creditAmount > 0 && bestUpgrade.creditAmount > discount) {
                    upgradeCreditApplied = bestUpgrade.creditAmount;
                    discount = upgradeCreditApplied;
                    offerId = null;
                }
            } catch (upgErr) {
                console.warn('Wallet upgrade credit check failed (non-fatal):', upgErr?.message);
            }
        }

        const finalTotal = Math.max(0, subtotal - discount);

        // 4. Verify Wallet Balance
        const wallet = await getWalletSummary(member.id);
        if (wallet.totalBalance < finalTotal) {
            return NextResponse.json({
                success: false,
                error: `Insufficient wallet balance. Available: ₹${wallet.totalBalance.toFixed(2)}, Required: ₹${finalTotal.toFixed(2)}`,
                availableBalance: wallet.totalBalance,
                requiredAmount: finalTotal
            }, { status: 400 });
        }

        const walletOrderId = `WLT_ORD_${Date.now()}`;

        // 5. Debit Wallet Atomically
        if (finalTotal > 0) {
            await debitWallet({
                memberId: member.id,
                amount: finalTotal,
                source: 'PURCHASE',
                referenceId: walletOrderId,
                description: `Payment for ${products.map(p => p.title).join(', ')}`
            });
        }

        // 6. Create Orders and Enroll Student
        const createdOrders = [];
        for (const product of products) {
            const productPrice = Number(product.price || 0);
            const itemDiscount = subtotal > 0 ? (productPrice / subtotal) * discount : 0;
            const itemFinal = Math.max(0, productPrice - itemDiscount);

            const { data: dbOrder, error: orderErr } = await supabaseAdmin
                .from('orders')
                .insert({
                    member_id: member.id,
                    user_id: member.id,
                    user_email: member.email,
                    product_id: product.id,
                    amount: itemFinal,
                    total_amount: itemFinal,
                    original_price: productPrice,
                    discount_amount: itemDiscount,
                    offer_id: offerId || null,
                    status: 'completed',
                    payment_method: 'wallet',
                    payment_notes: upgradeCreditApplied > 0
                        ? `Paid via Wallet (₹${itemFinal.toFixed(2)}) + Course Upgrade Credit (₹${upgradeCreditApplied})`
                        : `Paid 100% via Mahesh IES Wallet (₹${itemFinal.toFixed(2)})`,
                    razorpay_order_id: walletOrderId,
                    razorpay_payment_id: `WLT_PAY_${walletOrderId}`,
                    payment_verified_at: new Date().toISOString(),
                    institute_id: 10
                })
                .select()
                .single();

            if (!orderErr && dbOrder) {
                createdOrders.push(dbOrder);
            }

            // Enroll member in linked courses
            const { data: linkedCourses } = await supabaseAdmin
                .from('courses')
                .select('id')
                .contains('allowed_products', [product.id]);

            let expiresAt = null;
            if (product.validity_type === 'Fixed (calendar date)' && product.validity) {
                expiresAt = new Date(`${product.validity}T23:59:59.999Z`).toISOString();
            } else if (product.validity_type === 'Relative (in days)' && product.validity) {
                const days = parseInt(product.validity, 10);
                if (!isNaN(days) && days > 0) {
                    expiresAt = new Date(Date.now() + days * 86400000).toISOString();
                }
            }

            if (linkedCourses && linkedCourses.length > 0) {
                for (const course of linkedCourses) {
                    const { data: existing } = await supabaseAdmin
                        .from('enrollments')
                        .select('id, cycle_number')
                        .eq('member_id', member.id)
                        .eq('course_id', course.id)
                        .maybeSingle();

                    if (!existing) {
                        await supabaseAdmin.from('enrollments').insert({
                            member_id: member.id,
                            course_id: course.id,
                            status: 'active',
                            progress: 0,
                            enrolled_at: new Date().toISOString(),
                            expires_at: expiresAt,
                            cycle_number: 1
                        });
                    } else {
                        await supabaseAdmin.from('enrollments').update({
                            status: 'active',
                            enrolled_at: new Date().toISOString(),
                            expires_at: expiresAt,
                            cycle_number: (existing.cycle_number || 1) + 1
                        }).eq('id', existing.id);
                    }
                }
            }
        }

        // 7. Check & Trigger Referral Reward for Referrer if qualifying purchase
        if (finalTotal >= 199) {
            await rewardReferralOnPurchase({
                refereeMemberId: member.id,
                orderId: walletOrderId,
                orderAmount: finalTotal
            }).catch(e => console.error('Referral reward failed on wallet order:', e));
        }

        // 8. Send Telegram Admin Order Alert
        try {
            const { notifyTelegramNewOrder } = await import('@/lib/telegram-admin');
            const productNames = products.map(p => p.title).join(', ');
            const memberName = [member.first_name, member.last_name].filter(Boolean).join(' ') || member.display_name || 'Student';
            const displayOrderId = createdOrders[0]?.id || walletOrderId;

            await notifyTelegramNewOrder({
                orderId: displayOrderId,
                amount: finalTotal,
                productName: productNames,
                userEmail: member.email,
                userName: memberName,
                userPhone: member.phone_number || '',
                paymentMethod: 'Wallet',
                instituteId: 10
            });
        } catch (tgErr) {
            console.error('Telegram admin order alert failed:', tgErr);
        }

        const updatedWallet = await getWalletSummary(member.id);

        return NextResponse.json({
            success: true,
            orderId: walletOrderId,
            amountPaid: finalTotal,
            remainingBalance: updatedWallet.totalBalance,
            message: 'Order placed successfully using wallet balance! Access granted.'
        });
    } catch (err) {
        console.error('Wallet payment error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
