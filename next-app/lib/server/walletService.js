import prisma from '../prisma.js';
import crypto from 'crypto';

/**
 * Calculate promotional recharge bonus based on deposit amount
 * - ₹500 - ₹999   -> 5% bonus reward
 * - ₹1000 - ₹1999 -> 10% bonus reward
 * - ₹2000+        -> 15% bonus reward
 */
export function calculateRechargeBonus(amount) {
    const num = Number(amount);
    if (isNaN(num) || num < 500) return 0;
    if (num < 1000) return Math.round(num * 0.05);
    if (num < 2000) return Math.round(num * 0.10);
    return Math.round(num * 0.15);
}

/**
 * Fetch or automatically initialize a student wallet
 */
export async function getOrCreateWallet(memberId) {
    const mId = Number(memberId);
    if (isNaN(mId) || !mId) {
        throw new Error('Valid memberId is required');
    }

    let wallet = await prisma.student_wallets.findUnique({
        where: { member_id: mId }
    });

    if (!wallet) {
        wallet = await prisma.student_wallets.create({
            data: {
                member_id: mId,
                deposit_balance: 0.00,
                reward_balance: 0.00,
                total_balance: 0.00,
                currency: 'INR',
                status: 'active'
            }
        });
    }

    return wallet;
}

/**
 * Get wallet summary and formatted balance for a member
 */
export async function getWalletSummary(memberId) {
    const wallet = await getOrCreateWallet(memberId);

    const transactions = await prisma.wallet_transactions.findMany({
        where: { wallet_id: wallet.id },
        orderBy: { created_at: 'desc' },
        take: 20
    });

    return {
        walletId: wallet.id,
        memberId: wallet.member_id,
        depositBalance: Number(wallet.deposit_balance),
        rewardBalance: Number(wallet.reward_balance),
        totalBalance: Number(wallet.total_balance),
        currency: wallet.currency,
        status: wallet.status,
        transactions: transactions.map(t => ({
            id: t.id,
            amount: Number(t.amount),
            balanceType: t.balance_type,
            type: t.type,
            source: t.source,
            referenceId: t.reference_id,
            balanceAfter: Number(t.balance_after),
            description: t.description,
            createdAt: t.created_at
        }))
    };
}

/**
 * Credit amount into student wallet (Atomically updates balance & ledger)
 */
export async function creditWallet({
    memberId,
    amount,
    balanceType = 'DEPOSIT', // 'DEPOSIT' | 'REWARD'
    source = 'RECHARGE',    // 'RECHARGE' | 'REFERRAL_REWARD' | 'CASHBACK' | 'REFUND' | 'ADMIN_ADJUSTMENT'
    referenceId = null,
    description
}) {
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
        throw new Error('Credit amount must be greater than zero');
    }

    return await prisma.$transaction(async (tx) => {
        let wallet = await tx.student_wallets.findUnique({
            where: { member_id: Number(memberId) }
        });

        if (!wallet) {
            wallet = await tx.student_wallets.create({
                data: {
                    member_id: Number(memberId),
                    deposit_balance: 0.00,
                    reward_balance: 0.00,
                    total_balance: 0.00,
                    currency: 'INR',
                    status: 'active'
                }
            });
        }

        if (wallet.status !== 'active') {
            throw new Error(`Wallet is ${wallet.status}. Transactions cannot be processed.`);
        }

        const newDeposit = balanceType === 'DEPOSIT'
            ? Number(wallet.deposit_balance) + numAmount
            : Number(wallet.deposit_balance);

        const newReward = balanceType === 'REWARD'
            ? Number(wallet.reward_balance) + numAmount
            : Number(wallet.reward_balance);

        const newTotal = newDeposit + newReward;

        const updatedWallet = await tx.student_wallets.update({
            where: { id: wallet.id },
            data: {
                deposit_balance: newDeposit,
                reward_balance: newReward,
                total_balance: newTotal,
                updated_at: new Date()
            }
        });

        const txRecord = await tx.wallet_transactions.create({
            data: {
                id: `TXN_${Date.now()}_${Math.random().toString(36).substring(2, 7).toUpperCase()}`,
                wallet_id: wallet.id,
                amount: numAmount,
                balance_type: balanceType,
                type: 'CREDIT',
                source,
                reference_id: referenceId,
                balance_after: newTotal,
                description: description || `Credit via ${source}`
            }
        });

        return {
            success: true,
            wallet: updatedWallet,
            transaction: txRecord
        };
    });
}

/**
 * Debit amount from student wallet (Uses reward balance first, then deposit balance)
 */
export async function debitWallet({
    memberId,
    amount,
    source = 'PURCHASE',
    referenceId = null,
    description
}) {
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
        throw new Error('Debit amount must be greater than zero');
    }

    return await prisma.$transaction(async (tx) => {
        const wallet = await tx.student_wallets.findUnique({
            where: { member_id: Number(memberId) }
        });

        if (!wallet) {
            throw new Error('Student wallet not found');
        }

        if (wallet.status !== 'active') {
            throw new Error(`Wallet is ${wallet.status}. Transactions are locked.`);
        }

        const currentTotal = Number(wallet.total_balance);
        if (currentTotal < numAmount) {
            throw new Error(`Insufficient wallet balance. Available: ₹${currentTotal}, Required: ₹${numAmount}`);
        }

        let currentDeposit = Number(wallet.deposit_balance);
        let currentReward = Number(wallet.reward_balance);

        // Deduct from reward balance first, then deposit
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
            currentDeposit -= remaining;
        }

        const newTotal = currentDeposit + currentReward;

        const updatedWallet = await tx.student_wallets.update({
            where: { id: wallet.id },
            data: {
                deposit_balance: currentDeposit,
                reward_balance: currentReward,
                total_balance: newTotal,
                updated_at: new Date()
            }
        });

        const txRecord = await tx.wallet_transactions.create({
            data: {
                id: `TXN_${Date.now()}_${Math.random().toString(36).substring(2, 7).toUpperCase()}`,
                wallet_id: wallet.id,
                amount: numAmount,
                balance_type: rewardDeducted > 0 && depositDeducted > 0 ? 'MIXED' : (rewardDeducted > 0 ? 'REWARD' : 'DEPOSIT'),
                type: 'DEBIT',
                source,
                reference_id: referenceId,
                balance_after: newTotal,
                description: description || `Payment for ${referenceId || 'Order'}`
            }
        });

        return {
            success: true,
            wallet: updatedWallet,
            transaction: txRecord,
            rewardDeducted,
            depositDeducted
        };
    });
}

/**
 * Create a Razorpay recharge order
 */
export async function createRechargeOrder({ memberId, amount, instituteId = 10 }) {
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount < 50) {
        throw new Error('Minimum wallet recharge is ₹50');
    }

    const instituteSettings = await prisma.institute_settings.findUnique({
        where: { id: Number(instituteId) },
        select: { razorpay_key_id: true, razorpay_key_secret: true }
    });

    if (!instituteSettings?.razorpay_key_id || !instituteSettings?.razorpay_key_secret) {
        throw new Error('Razorpay credentials not configured in institute settings');
    }

    const Razorpay = (await import('razorpay')).default;
    const razorpay = new Razorpay({
        key_id: instituteSettings.razorpay_key_id,
        key_secret: instituteSettings.razorpay_key_secret
    });

    const bonus = calculateRechargeBonus(numAmount);

    const options = {
        amount: Math.round(numAmount * 100), // in paise
        currency: 'INR',
        receipt: `WLT_RCH_${Date.now().toString().slice(-8)}`,
        notes: {
            type: 'WALLET_RECHARGE',
            memberId: String(memberId),
            rechargeAmount: String(numAmount),
            bonusAmount: String(bonus)
        }
    };

    const razorpayOrder = await razorpay.orders.create(options);

    return {
        orderId: razorpayOrder.id,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency,
        rechargeAmount: numAmount,
        bonusAmount: bonus,
        totalCredited: numAmount + bonus,
        keyId: instituteSettings.razorpay_key_id
    };
}

/**
 * Verify Razorpay payment signature & credit wallet
 */
export async function verifyAndCreditRecharge({
    memberId,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    rechargeAmount,
    instituteId = 10
}) {
    const instituteSettings = await prisma.institute_settings.findUnique({
        where: { id: Number(instituteId) },
        select: { razorpay_key_secret: true }
    });

    if (!instituteSettings?.razorpay_key_secret) {
        throw new Error('Payment gateway configuration missing');
    }

    // 1. Verify cryptographic signature
    const hmac = crypto.createHmac('sha256', instituteSettings.razorpay_key_secret);
    hmac.update(`${razorpayOrderId}|${razorpayPaymentId}`);
    const generatedSignature = hmac.digest('hex');

    if (generatedSignature !== razorpaySignature) {
        throw new Error('Invalid Razorpay signature. Verification failed.');
    }

    // 2. Idempotency check: Ensure payment wasn't already processed
    const existingTx = await prisma.wallet_transactions.findFirst({
        where: { reference_id: razorpayPaymentId }
    });

    if (existingTx) {
        const wallet = await getOrCreateWallet(memberId);
        return {
            success: true,
            alreadyProcessed: true,
            totalBalance: Number(wallet.total_balance),
            message: 'Payment was already processed and credited.'
        };
    }

    const numAmount = Number(rechargeAmount);
    const bonus = calculateRechargeBonus(numAmount);

    // 3. Credit Deposit Balance
    await creditWallet({
        memberId,
        amount: numAmount,
        balanceType: 'DEPOSIT',
        source: 'RECHARGE',
        referenceId: razorpayPaymentId,
        description: `Wallet self-recharge via UPI/Card (Ref: ${razorpayPaymentId.slice(-8)})`
    });

    // 4. If promotional bonus earned, credit Reward Balance
    if (bonus > 0) {
        await creditWallet({
            memberId,
            amount: bonus,
            balanceType: 'REWARD',
            source: 'CASHBACK',
            referenceId: `BONUS_${razorpayPaymentId}`,
            description: `Recharge Bonus Reward (+${bonus > 0 ? (bonus / numAmount * 100).toFixed(0) : 0}% promotion)`
        });
    }

    const summary = await getWalletSummary(memberId);
    return {
        success: true,
        rechargedAmount: numAmount,
        bonusCredited: bonus,
        totalBalance: summary.totalBalance,
        depositBalance: summary.depositBalance,
        rewardBalance: summary.rewardBalance
    };
}
