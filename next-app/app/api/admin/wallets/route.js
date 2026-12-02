import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/server/auth';
import { getInstituteIdFromRequest } from '@/lib/server/getInstituteFromRequest';
import { creditWallet, debitWallet, getWalletSummary, getOrCreateWallet } from '@/lib/server/walletService';

export const dynamic = 'force-dynamic';

function serialize(obj) {
    return JSON.parse(
        JSON.stringify(obj, (key, value) => (typeof value === 'bigint' ? value.toString() : value))
    );
}

/**
 * GET: Admin Wallet Hub metrics, student wallet list, and global audit ledger
 */
export async function GET(request) {
    try {
        const { isAuthenticated, isAdmin } = await getAuthenticatedUser();
        if (!isAuthenticated || !isAdmin) {
            return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
        }

        const instituteId = await getInstituteIdFromRequest(request);
        const { searchParams } = new URL(request.url);
        const search = (searchParams.get('search') || '').trim().toLowerCase();
        const filter = (searchParams.get('filter') || 'all').trim(); // 'all' | 'has_balance' | 'reward_only' | 'deposit_only'
        const memberIdParam = searchParams.get('memberId');

        // If specific member ledger requested
        if (memberIdParam) {
            const mId = parseInt(memberIdParam, 10);
            if (!isNaN(mId) && mId > 0) {
                const member = await prisma.members.findFirst({
                    where: { id: mId, institute_id: instituteId },
                    select: {
                        id: true,
                        display_name: true,
                        first_name: true,
                        last_name: true,
                        email: true,
                        phone_number: true,
                        photo_url: true
                    }
                });
                if (!member) {
                    return NextResponse.json({ success: false, error: 'Member not found' }, { status: 404 });
                }
                const summary = await getWalletSummary(mId);
                return NextResponse.json(serialize({ success: true, wallet: summary, member }));
            }
        }

        // 1. Aggregate Overall Metrics (scoped to current institute)
        const allWallets = await prisma.student_wallets.findMany({
            where: {
                member: { institute_id: instituteId }
            },
            include: {
                member: {
                    select: {
                        id: true,
                        first_name: true,
                        last_name: true,
                        display_name: true,
                        email: true,
                        phone_number: true,
                        photo_url: true,
                        created_at: true
                    }
                },
                _count: {
                    select: { transactions: true }
                }
            },
            orderBy: {
                total_balance: 'desc'
            }
        });

        let totalOutstandingBalance = 0;
        let totalRewardBalance = 0;
        let totalDepositBalance = 0;
        let activeBalanceWalletsCount = 0;

        allWallets.forEach(w => {
            const tot = Number(w.total_balance || 0);
            const rew = Number(w.reward_balance || 0);
            const dep = Number(w.deposit_balance || 0);

            totalOutstandingBalance += tot;
            totalRewardBalance += rew;
            totalDepositBalance += dep;

            if (tot > 0) {
                activeBalanceWalletsCount += 1;
            }
        });

        // 2. Aggregate Transactions Metrics (scoped to current institute)
        const txScope = { wallet: { member: { institute_id: instituteId } } };
        const totalTransactionsCount = await prisma.wallet_transactions.count({
            where: txScope
        });

        // Sum of all credits and debits
        const txStats = await prisma.wallet_transactions.groupBy({
            by: ['type'],
            where: txScope,
            _sum: {
                amount: true
            }
        });

        let totalCreditsVolume = 0;
        let totalDebitsVolume = 0;
        txStats.forEach(stat => {
            const sum = Number(stat._sum.amount || 0);
            if (stat.type === 'CREDIT') totalCreditsVolume = sum;
            if (stat.type === 'DEBIT') totalDebitsVolume = sum;
        });

        // 3. Filter and Search Wallets
        let filteredWallets = allWallets;

        if (filter === 'has_balance') {
            filteredWallets = filteredWallets.filter(w => Number(w.total_balance || 0) > 0);
        } else if (filter === 'reward_only') {
            filteredWallets = filteredWallets.filter(w => Number(w.reward_balance || 0) > 0);
        } else if (filter === 'deposit_only') {
            filteredWallets = filteredWallets.filter(w => Number(w.deposit_balance || 0) > 0);
        }

        if (search) {
            filteredWallets = filteredWallets.filter(w => {
                const name = (w.member?.display_name || `${w.member?.first_name || ''} ${w.member?.last_name || ''}`).toLowerCase();
                const email = (w.member?.email || '').toLowerCase();
                const phone = (w.member?.phone_number || '').toLowerCase();
                return name.includes(search) || email.includes(search) || phone.includes(search);
            });
        }

        // 4. Fetch Global Recent Transactions (Audit Ledger)
        const recentTransactions = await prisma.wallet_transactions.findMany({
            where: txScope,
            take: 40,
            orderBy: {
                created_at: 'desc'
            },
            include: {
                wallet: {
                    select: {
                        id: true,
                        member_id: true,
                        member: {
                            select: {
                                id: true,
                                display_name: true,
                                first_name: true,
                                last_name: true,
                                email: true,
                                phone_number: true
                            }
                        }
                    }
                }
            }
        });

        const responsePayload = {
            success: true,
            summary: {
                totalWalletsCount: allWallets.length,
                activeBalanceWalletsCount,
                totalOutstandingBalance: Math.round(totalOutstandingBalance * 100) / 100,
                totalRewardBalance: Math.round(totalRewardBalance * 100) / 100,
                totalDepositBalance: Math.round(totalDepositBalance * 100) / 100,
                totalTransactionsCount,
                totalCreditsVolume: Math.round(totalCreditsVolume * 100) / 100,
                totalDebitsVolume: Math.round(totalDebitsVolume * 100) / 100
            },
            wallets: filteredWallets.map(w => ({
                id: w.id,
                memberId: w.member_id,
                depositBalance: Number(w.deposit_balance || 0),
                rewardBalance: Number(w.reward_balance || 0),
                totalBalance: Number(w.total_balance || 0),
                currency: w.currency,
                status: w.status,
                updatedAt: w.updated_at,
                createdAt: w.created_at,
                transactionCount: w._count?.transactions || 0,
                member: w.member ? {
                    id: w.member.id,
                    name: w.member.display_name || `${w.member.first_name || ''} ${w.member.last_name || ''}`.trim() || 'Student',
                    email: w.member.email,
                    phone: w.member.phone_number,
                    photoUrl: w.member.photo_url,
                    joinedAt: w.member.created_at
                } : null
            })),
            recentTransactions: recentTransactions.map(tx => ({
                id: tx.id,
                walletId: tx.wallet_id,
                amount: Number(tx.amount || 0),
                type: tx.type, // 'CREDIT' | 'DEBIT'
                balanceType: tx.balance_type, // 'REWARD' | 'DEPOSIT'
                source: tx.source,
                referenceId: tx.reference_id,
                balanceAfter: Number(tx.balance_after || 0),
                description: tx.description,
                createdAt: tx.created_at,
                student: tx.wallet?.member ? {
                    id: tx.wallet.member.id,
                    name: tx.wallet.member.display_name || `${tx.wallet.member.first_name || ''} ${tx.wallet.member.last_name || ''}`.trim() || 'Student',
                    email: tx.wallet.member.email,
                    phone: tx.wallet.member.phone_number
                } : null
            }))
        };

        return NextResponse.json(serialize(responsePayload));
    } catch (err) {
        console.error('Admin wallets GET error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

/**
 * POST: Admin credits cash or awards prize directly to a student's wallet
 */
export async function POST(request) {
    try {
        const { isAuthenticated, isAdmin } = await getAuthenticatedUser();
        if (!isAuthenticated || !isAdmin) {
            return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
        }

        const body = await request.json();
        const {
            memberId,
            action = 'CREDIT', // 'CREDIT' | 'DEBIT'
            amount,
            balanceType = 'REWARD', // 'REWARD' | 'DEPOSIT'
            source = 'TEST_TOPPER_REWARD',
            referenceId = null,
            description = 'Test Topper Award'
        } = body;

        const mId = parseInt(memberId, 10);
        if (isNaN(mId) || !mId) {
            return NextResponse.json({ success: false, error: 'Valid memberId is required' }, { status: 400 });
        }

        const numAmount = parseFloat(amount);
        if (isNaN(numAmount) || numAmount <= 0) {
            return NextResponse.json({ success: false, error: 'Amount must be greater than zero' }, { status: 400 });
        }

        const instituteId = await getInstituteIdFromRequest(request);
        const member = await prisma.members.findFirst({
            where: { id: mId, institute_id: instituteId },
            select: { id: true, display_name: true, first_name: true, last_name: true, email: true }
        });

        if (!member) {
            return NextResponse.json({ success: false, error: 'Member not found' }, { status: 404 });
        }

        const studentName = member.display_name || member.first_name || member.email;

        if (action === 'DEBIT') {
            const debitResult = await debitWallet({
                memberId: mId,
                amount: numAmount,
                source: source || 'ADMIN_ADJUSTMENT',
                referenceId: referenceId ? String(referenceId) : `ADM_DEB_${Date.now()}`,
                description: description || `Debit Adjustment by Administrator`
            });

            const updatedSummary = await getWalletSummary(mId);
            return NextResponse.json(serialize({
                success: true,
                message: `Successfully debited ₹${numAmount.toFixed(2)} from ${studentName}'s wallet!`,
                wallet: updatedSummary,
                transaction: debitResult.transaction
            }));
        }

        // Action CREDIT (default)
        const creditResult = await creditWallet({
            memberId: mId,
            amount: numAmount,
            balanceType,
            source,
            referenceId: referenceId ? String(referenceId) : `ADM_CR_${Date.now()}`,
            description: description || `Award from Administrator (${source})`
        });

        const updatedSummary = await getWalletSummary(mId);

        return NextResponse.json(serialize({
            success: true,
            message: `Successfully credited ₹${numAmount.toFixed(2)} to ${studentName}'s wallet!`,
            wallet: updatedSummary,
            transaction: creditResult.transaction
        }));
    } catch (err) {
        console.error('Admin wallet action error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
