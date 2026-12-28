import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function POST(request) {
    try {
        const body = await request.json();
        const { productId, productIds, userId, userEmail, userName, userPhone, couponCode, applyUpgradeCredit } = body;

        // Normalize to array of product IDs
        const idsToProcess = productIds && Array.isArray(productIds) ? productIds : (productId ? [productId] : []);

        if (idsToProcess.length === 0) {
            return NextResponse.json({ success: false, error: 'No products provided' }, { status: 400 });
        }

        // Use Prisma for easier data fetching
        const { default: prisma } = await import('../../../../lib/prisma');
        const { supabaseAdmin } = await import('../../../../lib/supabase');

        // 1. Fetch Product Details
        const products = await prisma.products.findMany({
            where: { id: { in: idsToProcess.map(id => parseInt(id)) } }
        });

        if (products.length === 0) {
            return NextResponse.json({ success: false, error: 'Products not found' }, { status: 404 });
        }

        // Fetch member_id early for validation and order creation
        let { data: member } = await supabaseAdmin
            .from('members')
            .select('id')
            .ilike('email', userEmail || '')
            .maybeSingle();

        if (!member && userId) {
            const { data: memberByAuth } = await supabaseAdmin
                .from('members')
                .select('id')
                .eq('auth_user_id', userId)
                .maybeSingle();
            member = memberByAuth;
        }

        if (!member && !userEmail) {
            return NextResponse.json({ success: false, error: 'Email address is required' }, { status: 400 });
        }

        let totalOriginalAmount = 0;
        products.forEach(p => {
            totalOriginalAmount += parseFloat(p.price || 0);
        });

        let finalTotalAmount = totalOriginalAmount;
        let totalDiscountAmount = 0;
        let offerId = null;
        let appliedCouponCode = couponCode || null;
        let upgradeCreditApplied = 0;

        // 2. Apply Coupon if present
        if (couponCode) {
            const coupon = await prisma.offers.findFirst({
                where: {
                    code: { equals: couponCode, mode: 'insensitive' },
                    status: 'active'
                }
            });

            if (coupon) {
                const now = new Date();
                let isValid = true;
                let errorMsg = '';

                if (coupon.start_date && new Date(coupon.start_date) > now) { isValid = false; errorMsg = 'Coupon not active'; }
                if (coupon.end_date && new Date(coupon.end_date) < now) { isValid = false; errorMsg = 'Coupon expired'; }
                if (coupon.max_uses && (coupon.usage_count || 0) >= coupon.max_uses) { isValid = false; errorMsg = 'Usage limit reached'; }
                if (coupon.min_order_value && totalOriginalAmount < parseFloat(coupon.min_order_value)) { isValid = false; errorMsg = 'Min order value not met'; }

                // Check if coupon is applicable to ANY of the products in the cart
                if (coupon.applicable_products && Array.isArray(coupon.applicable_products) && coupon.applicable_products.length > 0) {
                    const hasApplicableProduct = products.some(p => coupon.applicable_products.includes(p.id));
                    if (!hasApplicableProduct) { isValid = false; errorMsg = 'Coupon not valid for items in cart'; }
                }

                if (isValid && /^SCHOLAR(40|25|15)$/i.test(couponCode.trim())) {
                    if (!member?.id) {
                        isValid = false;
                        errorMsg = 'Please login to use a Scholarship Test reward coupon';
                    } else {
                        const { data: rewardRows } = await supabaseAdmin
                            .from('scholarship_rewards')
                            .select('id')
                            .eq('member_id', member.id)
                            .eq('coupon_code', couponCode.trim().toUpperCase())
                            .limit(1);
                        if (!rewardRows || rewardRows.length === 0) {
                            isValid = false;
                            errorMsg = 'This scholarship coupon is reserved for eligible Scholarship Test rankers only';
                        }
                    }
                }

                if (isValid && member?.id) {
                    const userOrdersCount = await prisma.orders.count({
                        where: { member_id: member.id, coupon_code: { equals: couponCode, mode: 'insensitive' }, status: 'completed' }
                    });
                    if (coupon.per_user_limit && userOrdersCount >= coupon.per_user_limit) { isValid = false; errorMsg = 'Usage limit exceeded for this user'; }
                }

                if (isValid) {
                    if (coupon.discount_type === 'percent' || coupon.discount_type === 'percentage') {
                        totalDiscountAmount = (totalOriginalAmount * parseFloat(coupon.discount_value)) / 100;
                        if (coupon.max_discount_amount && totalDiscountAmount > parseFloat(coupon.max_discount_amount)) {
                            totalDiscountAmount = parseFloat(coupon.max_discount_amount);
                        }
                    } else {
                        totalDiscountAmount = parseFloat(coupon.discount_value);
                    }
                    totalDiscountAmount = Math.round(totalDiscountAmount);
                    if (totalDiscountAmount > totalOriginalAmount) totalDiscountAmount = totalOriginalAmount;

                    finalTotalAmount = Math.max(0, totalOriginalAmount - totalDiscountAmount);
                    offerId = coupon.id;
                } else {
                    return NextResponse.json({ success: false, error: errorMsg }, { status: 400 });
                }
            } else {
                return NextResponse.json({ success: false, error: 'Invalid coupon code' }, { status: 400 });
            }
        }

        // 2b. Apply Course Upgrade Credit (server-verified, single-product purchase)
        if (applyUpgradeCredit !== false && products.length === 1 && member?.id) {
            try {
                const { getUpgradeOptionsForMember } = await import('@/lib/server/upgradeCreditService');
                const { bestUpgrade } = await getUpgradeOptionsForMember({
                    memberId: member.id,
                    targetProductId: products[0].id,
                });
                if (bestUpgrade?.creditAmount > 0 && bestUpgrade.creditAmount > totalDiscountAmount) {
                    upgradeCreditApplied = bestUpgrade.creditAmount;
                    totalDiscountAmount = upgradeCreditApplied;
                    finalTotalAmount = Math.max(0, totalOriginalAmount - totalDiscountAmount);
                    offerId = null;
                    appliedCouponCode = null;
                }
            } catch (upgErr) {
                console.warn('Upgrade credit check failed (non-fatal):', upgErr?.message);
            }
        }

        // Razorpay Setup
        const instituteSettings = await prisma.institute_settings.findUnique({
            where: { id: 10 },
            select: { razorpay_key_id: true, razorpay_key_secret: true }
        });

        if (!instituteSettings?.razorpay_key_id || !instituteSettings?.razorpay_key_secret) {
            return NextResponse.json({ success: false, error: 'Razorpay configuration missing' }, { status: 500 });
        }

        const Razorpay = (await import('razorpay')).default;
        const razorpay = new Razorpay({
            key_id: instituteSettings.razorpay_key_id,
            key_secret: instituteSettings.razorpay_key_secret
        });

        const options = {
            amount: Math.round(finalTotalAmount * 100), // Convert to paise
            currency: 'INR',
            receipt: `order_${Date.now()}`
        };

        const razorpayOrder = await razorpay.orders.create(options);

        const notesObj = {};
        if (!member && (userName || userPhone)) {
            notesObj.guest_name = userName || '';
            notesObj.guest_phone = userPhone || '';
        }
        if (upgradeCreditApplied > 0) {
            notesObj.upgrade_credit = upgradeCreditApplied;
        }
        const guestNotes = Object.keys(notesObj).length > 0 ? JSON.stringify(notesObj) : null;

        // Create Database Orders (one per product)
        // We'll calculate proportional discount if multiple items
        const orderPromises = products.map(product => {
            const productPrice = parseFloat(product.price || 0);
            const proportion = totalOriginalAmount > 0 ? productPrice / totalOriginalAmount : 0;
            const itemDiscount = totalDiscountAmount * proportion;
            const itemFinalAmount = productPrice - itemDiscount;

            return supabaseAdmin
                .from('orders')
                .insert({
                    member_id: member?.id || null,
                    user_id: member?.id || null,
                    user_email: userEmail,
                    product_id: product.id,
                    amount: itemFinalAmount,
                    original_price: productPrice,
                    discount_amount: itemDiscount,
                    coupon_code: appliedCouponCode || null,
                    offer_id: offerId || null,
                    status: 'pending',
                    payment_method: 'razorpay',
                    razorpay_order_id: razorpayOrder.id,
                    payment_notes: guestNotes,
                    institute_id: 10
                })
                .select()
                .single();
        });

        const dbOrderResults = await Promise.all(orderPromises);
        const firstDbOrder = dbOrderResults[0].data;

        return NextResponse.json({
            success: true,
            orderId: razorpayOrder.id,
            amount: razorpayOrder.amount,
            currency: razorpayOrder.currency,
            dbOrderId: firstDbOrder?.id, // Return the first one for backward compatibility
            keyId: instituteSettings.razorpay_key_id
        });

    } catch (error) {
        console.error('Create order error:', error);
        return NextResponse.json({ success: false, error: 'Internal Server Error: ' + error.message }, { status: 500 });
    }
}
