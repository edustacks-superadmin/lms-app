import prisma from '../prisma.js';
import { creditWallet } from './walletService.js';

const MIN_QUALIFYING_AMOUNT = 199; // Minimum order value to unlock referral cash reward
const FLAT_REFERRAL_REWARD = 100;  // ₹100 reward in wallet per successful referral

/**
 * Generate a clean, brand-aligned referral code
 * e.g., MAHESH248 or IES912
 */
async function generateUniqueCode(member) {
    let base = 'IES';
    if (member?.first_name) {
        base = member.first_name.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 6);
    } else if (member?.email) {
        base = member.email.split('@')[0].replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 6);
    }
    if (base.length < 3) base = 'IES';

    for (let attempts = 0; attempts < 10; attempts++) {
        const randomNum = Math.floor(100 + Math.random() * 900); // 3-digit number
        const candidate = `${base}${randomNum}`;

        const existing = await prisma.referral_profiles.findUnique({
            where: { referral_code: candidate }
        });

        if (!existing) return candidate;
    }

    return `IES${Date.now().toString().slice(-6)}`;
}

/**
 * Determine referral tier based on successful referrals
 */
function calculateTier(successfulCount) {
    if (successfulCount >= 25) return 'AMBASSADOR';
    if (successfulCount >= 10) return 'GOLD';
    if (successfulCount >= 5) return 'SILVER';
    return 'BRONZE';
}

/**
 * Get or automatically create a student's referral profile
 */
export async function getOrCreateReferralProfile(memberId) {
    const mId = Number(memberId);
    if (isNaN(mId) || !mId) {
        throw new Error('Valid memberId is required');
    }

    let profile = await prisma.referral_profiles.findUnique({
        where: { member_id: mId }
    });

    if (!profile) {
        const member = await prisma.members.findUnique({
            where: { id: mId },
            select: { first_name: true, email: true }
        });

        const code = await generateUniqueCode(member);

        profile = await prisma.referral_profiles.create({
            data: {
                member_id: mId,
                referral_code: code,
                total_invites: 0,
                successful_referrals: 0,
                total_earned: 0.00,
                current_tier: 'BRONZE'
            }
        });
    }

    return profile;
}

/**
 * Get full referral dashboard stats for a student
 */
export async function getReferralDashboard(memberId, baseUrl = 'https://maheshiesacademy.edustacks.co.in') {
    const profile = await getOrCreateReferralProfile(memberId);

    const logs = await prisma.referral_logs.findMany({
        where: { referrer_member_id: Number(memberId) },
        include: {
            referee: {
                select: {
                    id: true,
                    first_name: true,
                    display_name: true,
                    email: true,
                    created_at: true
                }
            }
        },
        orderBy: { created_at: 'desc' },
        take: 30
    });

    const effectiveBaseUrl = (baseUrl && !baseUrl.includes('localhost') && !baseUrl.includes('127.0.0.1'))
        ? baseUrl.replace(/\/$/, '')
        : (process.env.NEXT_PUBLIC_APP_URL || 'https://maheshiesacademy.edustacks.co.in').replace(/\/$/, '');

    const shareUrl = `${effectiveBaseUrl}/join?ref=${profile.referral_code}`;
    const shareMessage = `🎯 Join Mahesh IES Academy with my invite code *${profile.referral_code}* and get special discounts on Civil Engineering / APPSC / TSPSC test series and courses!\n\nRegister here: ${shareUrl}`;

    return {
        referralCode: profile.referral_code,
        shareUrl,
        shareMessage,
        whatsappShareUrl: `https://api.whatsapp.com/send?text=${encodeURIComponent(shareMessage)}`,
        telegramShareUrl: `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareMessage)}`,
        stats: {
            totalInvites: profile.total_invites,
            successfulReferrals: profile.successful_referrals,
            totalEarned: Number(profile.total_earned),
            currentTier: profile.current_tier,
            nextTier: profile.current_tier === 'BRONZE' ? 'SILVER (5 invites)'
                : profile.current_tier === 'SILVER' ? 'GOLD (10 invites)'
                : profile.current_tier === 'GOLD' ? 'AMBASSADOR (25 invites)'
                : 'MAX TIER'
        },
        referrals: logs.map(l => ({
            id: l.id,
            status: l.status,
            rewardAmount: Number(l.reward_amount),
            createdAt: l.created_at,
            rewardedAt: l.rewarded_at,
            refereeName: l.referee?.first_name || l.referee?.display_name || 'Aspirant',
            refereeEmailMasked: l.referee?.email ? l.referee.email.replace(/(.{2})(.*)(?=@)/, (_, a, b) => a + '*'.repeat(b.length)) : ''
        }))
    };
}

/**
 * Apply a referral code during or after registration
 */
export async function applyReferralCode({ refereeMemberId, referralCode }) {
    const refCode = (referralCode || '').trim().toUpperCase();
    if (!refCode) {
        throw new Error('Please enter a valid referral code');
    }

    const rId = Number(refereeMemberId);
    if (isNaN(rId) || !rId) {
        throw new Error('Valid referee member ID required');
    }

    // Check if referee already applied a referral code
    const existingLog = await prisma.referral_logs.findUnique({
        where: { referee_member_id: rId }
    });

    if (existingLog) {
        throw new Error('You have already applied a referral code previously.');
    }

    // Find referrer profile
    const referrerProfile = await prisma.referral_profiles.findUnique({
        where: { referral_code: refCode }
    });

    if (!referrerProfile) {
        throw new Error('Invalid or expired referral code.');
    }

    if (referrerProfile.member_id === rId) {
        throw new Error('You cannot use your own referral code.');
    }

    // Atomic log creation and counter increment
    await prisma.$transaction([
        prisma.referral_logs.create({
            data: {
                id: `REF_${Date.now()}_${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
                referrer_member_id: referrerProfile.member_id,
                referee_member_id: rId,
                referral_code: refCode,
                status: 'REGISTERED',
                reward_amount: 0.00
            }
        }),
        prisma.referral_profiles.update({
            where: { id: referrerProfile.id },
            data: { total_invites: { increment: 1 } }
        })
    ]);

    return {
        success: true,
        message: 'Referral code applied successfully! Special benefits unlocked.'
    };
}

/**
 * Reward referrer when referee completes a qualifying purchase
 */
export async function rewardReferralOnPurchase({ refereeMemberId, orderId, orderAmount }) {
    const numAmount = Number(orderAmount);
    if (isNaN(numAmount) || numAmount < MIN_QUALIFYING_AMOUNT) {
        return { rewarded: false, reason: `Order below minimum qualifying amount of ₹${MIN_QUALIFYING_AMOUNT}` };
    }

    const referralLog = await prisma.referral_logs.findUnique({
        where: { referee_member_id: Number(refereeMemberId) }
    });

    // Only reward once per referee
    if (!referralLog || referralLog.status !== 'REGISTERED') {
        return { rewarded: false, reason: 'No pending referral eligible for reward' };
    }

    const reward = FLAT_REFERRAL_REWARD;

    // Credit referrer's wallet
    await creditWallet({
        memberId: referralLog.referrer_member_id,
        amount: reward,
        balanceType: 'REWARD',
        source: 'REFERRAL_REWARD',
        referenceId: String(orderId),
        description: `Referral Reward: Friend enrolled with code ${referralLog.referral_code}`
    });

    // Update referral log
    await prisma.referral_logs.update({
        where: { id: referralLog.id },
        data: {
            status: 'REWARDED',
            qualifying_order_id: String(orderId),
            reward_amount: reward,
            rewarded_at: new Date()
        }
    });

    // Update referrer profile counters & tier
    const profile = await prisma.referral_profiles.findUnique({
        where: { member_id: referralLog.referrer_member_id }
    });

    if (profile) {
        const newSuccessCount = profile.successful_referrals + 1;
        const newTier = calculateTier(newSuccessCount);

        await prisma.referral_profiles.update({
            where: { id: profile.id },
            data: {
                successful_referrals: newSuccessCount,
                total_earned: Number(profile.total_earned) + reward,
                current_tier: newTier
            }
        });
    }

    return {
        rewarded: true,
        referrerMemberId: referralLog.referrer_member_id,
        rewardAmount: reward
    };
}
