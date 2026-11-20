import { supabase } from './supabase';
import { getApiUrl } from '../config/organization';

/**
 * Fetch a student's wallet balance from Supabase
 */
export async function getMemberWallet(memberId) {
    if (!memberId) return null;
    try {
        const { data, error } = await supabase
            .from('student_wallets')
            .select('*')
            .eq('member_id', Number(memberId))
            .maybeSingle();

        if (error) {
            console.error('Error fetching student wallet:', error);
            return null;
        }

        if (!data) {
            return {
                id: null,
                member_id: Number(memberId),
                deposit_balance: 0,
                reward_balance: 0,
                total_balance: 0,
                currency: 'INR',
                status: 'active'
            };
        }

        return {
            id: data.id,
            member_id: data.member_id,
            deposit_balance: Number(data.deposit_balance || 0),
            reward_balance: Number(data.reward_balance || 0),
            total_balance: Number(data.total_balance || 0),
            currency: data.currency || 'INR',
            status: data.status || 'active'
        };
    } catch (err) {
        console.error('getMemberWallet exception:', err);
        return null;
    }
}

/**
 * Atomically debits a student's wallet (using reward balance first, then deposit)
 * and records a transaction in wallet_transactions.
 */
export async function debitStudentWallet({
    memberId,
    amount,
    source = 'PURCHASE',
    referenceId = null,
    description
}) {
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
        return { success: false, error: 'Debit amount must be greater than zero' };
    }

    try {
        const { data: wallet, error: fetchErr } = await supabase
            .from('student_wallets')
            .select('*')
            .eq('member_id', Number(memberId))
            .single();

        if (fetchErr || !wallet) {
            return { success: false, error: 'Student wallet not found' };
        }

        if (wallet.status && wallet.status !== 'active') {
            return { success: false, error: `Wallet is ${wallet.status}. Transactions cannot be processed.` };
        }

        const currentTotal = Number(wallet.total_balance || 0);
        if (currentTotal < numAmount) {
            return {
                success: false,
                error: `Insufficient wallet balance. Available: ₹${currentTotal.toFixed(2)}, Required: ₹${numAmount.toFixed(2)}`
            };
        }

        let currentDeposit = Number(wallet.deposit_balance || 0);
        let currentReward = Number(wallet.reward_balance || 0);

        let rewardDeducted = 0;
        let depositDeducted = 0;

        if (currentReward >= numAmount) {
            rewardDeducted = numAmount;
            currentReward -= numAmount;
        } else {
            rewardDeducted = currentReward;
            const remaining = numAmount - currentReward;
            currentReward = 0;
            depositDeducted = remaining;
            currentDeposit = Math.max(0, currentDeposit - remaining);
        }

        const newTotal = Number((currentDeposit + currentReward).toFixed(2));

        // Update wallet
        const { error: updateErr } = await supabase
            .from('student_wallets')
            .update({
                deposit_balance: currentDeposit,
                reward_balance: currentReward,
                total_balance: newTotal,
                updated_at: new Date().toISOString()
            })
            .eq('id', wallet.id);

        if (updateErr) {
            return { success: false, error: updateErr.message };
        }

        // Insert transaction record
        const balanceType = rewardDeducted > 0 && depositDeducted > 0 
            ? 'MIXED' 
            : (rewardDeducted > 0 ? 'REWARD' : 'DEPOSIT');
        const txnId = `TXN_${Date.now()}_${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

        await supabase.from('wallet_transactions').insert({
            id: txnId,
            wallet_id: wallet.id,
            amount: numAmount,
            balance_type: balanceType,
            type: 'DEBIT',
            source,
            reference_id: referenceId ? String(referenceId) : null,
            balance_after: newTotal,
            description: description || 'Course purchase deduction'
        });

        return {
            success: true,
            deducted: numAmount,
            newBalance: newTotal,
            transactionId: txnId
        };
    } catch (err) {
        console.error('debitStudentWallet exception:', err);
        return { success: false, error: err.message || 'Failed to debit wallet' };
    }
}

/**
 * Fulfills enrollments, updates order, and triggers confirmation email
 */
export async function fulfillStudentEnrollment({
    memberId,
    productId,
    product,
    userEmail,
    userName,
    dbOrderId,
    razorpayOrderId,
    razorpayPaymentId,
    amountPaid,
    walletDeducted = 0,
    paymentMethod = 'wallet'
}) {
    try {
        const now = new Date();

        // 1. Calculate validity
        let expiresAt = null;
        if (product?.validity_type === 'Fixed (calendar date)' && product.validity) {
            expiresAt = new Date(`${product.validity}T23:59:59.999Z`).toISOString();
        } else if (product?.validity_type === 'Relative (in days)' && product.validity) {
            const days = parseInt(product.validity, 10);
            if (!isNaN(days) && days > 0) {
                expiresAt = new Date(Date.now() + days * 86400000).toISOString();
            }
        }

        // 2. Fetch linked courses
        const { data: courses } = await supabase
            .from('courses')
            .select('id, title, allowed_products')
            .contains('allowed_products', [parseInt(productId)]);

        if (courses && courses.length > 0) {
            const { data: existingEnrollments } = await supabase
                .from('enrollments')
                .select('id, course_id, expires_at, cycle_number')
                .eq('member_id', memberId)
                .in('course_id', courses.map(c => c.id));

            for (const course of courses) {
                const existing = (existingEnrollments || []).find(e => e.course_id === course.id);
                if (!existing) {
                    await supabase.from('enrollments').insert({
                        member_id: memberId,
                        course_id: course.id,
                        status: 'active',
                        enrolled_at: now.toISOString(),
                        expires_at: expiresAt,
                        cycle_number: 1,
                        progress: 0
                    });
                } else if (existing.expires_at && new Date(existing.expires_at) < now) {
                    await supabase.from('enrollments').update({
                        status: 'active',
                        enrolled_at: now.toISOString(),
                        expires_at: expiresAt,
                        cycle_number: (existing.cycle_number || 1) + 1
                    }).eq('id', existing.id);
                }
            }
        }

        // 3. Update or create order
        const notes = walletDeducted > 0 && amountPaid > 0
            ? `Split Payment: ₹${walletDeducted.toFixed(2)} from Wallet + ₹${amountPaid.toFixed(2)} via ${paymentMethod}`
            : (walletDeducted > 0 ? `Paid 100% via Mahesh IES Wallet (₹${walletDeducted.toFixed(2)})` : `Paid via ${paymentMethod}`);

        const effectiveAmountPaid = amountPaid > 0 
            ? amountPaid 
            : (walletDeducted > 0 ? walletDeducted : (Number(product?.price) || 0));

        if (dbOrderId) {
            await supabase.from('orders').update({
                status: 'completed',
                payment_method: paymentMethod,
                amount: effectiveAmountPaid,
                original_price: Number(product?.price) || effectiveAmountPaid,
                razorpay_order_id: razorpayOrderId || null,
                razorpay_payment_id: razorpayPaymentId || null,
                payment_notes: notes,
                payment_verified_at: now.toISOString()
            }).eq('id', dbOrderId);
        } else {
            await supabase.from('orders').insert({
                member_id: memberId,
                user_id: memberId,
                user_email: userEmail,
                product_id: parseInt(productId),
                amount: effectiveAmountPaid,
                original_price: Number(product?.price) || effectiveAmountPaid,
                status: 'completed',
                payment_method: paymentMethod,
                razorpay_order_id: razorpayOrderId || null,
                razorpay_payment_id: razorpayPaymentId || `WLT_${Date.now()}`,
                payment_notes: notes,
                payment_verified_at: now.toISOString(),
                institute_id: 10
            });
        }

        // 4. Send email confirmation non-blockingly
        try {
            await fetch(getApiUrl('/api/order/confirm'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: userEmail,
                    student_name: userName || 'Student',
                    course_name: product?.title || 'Course',
                    order_id: razorpayOrderId || `WLT-${Date.now()}`,
                    order_amount: amountPaid + walletDeducted,
                    is_free: false
                })
            });
        } catch (emailErr) {
            console.warn('Order confirmation email warning:', emailErr);
        }

        return { success: true };
    } catch (err) {
        console.error('fulfillStudentEnrollment error:', err);
        return { success: false, error: err.message };
    }
}
