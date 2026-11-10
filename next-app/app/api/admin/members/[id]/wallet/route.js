import { NextResponse } from 'next/server';
import { getWalletSummary, creditWallet, debitWallet } from '@/lib/server/walletService';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

/**
 * GET: Fetch a member's wallet balance and transaction ledger
 */
export async function GET(request, { params }) {
    try {
        const resolvedParams = await params;
        const memberId = parseInt(resolvedParams.id, 10);

        if (isNaN(memberId) || !memberId) {
            return NextResponse.json({ success: false, error: 'Invalid member ID' }, { status: 400 });
        }

        const member = await prisma.members.findUnique({
            where: { id: memberId },
            select: { id: true, email: true, first_name: true, display_name: true }
        });

        if (!member) {
            return NextResponse.json({ success: false, error: 'Member not found' }, { status: 404 });
        }

        const walletSummary = await getWalletSummary(memberId);

        return NextResponse.json({
            success: true,
            wallet: walletSummary,
            member
        });
    } catch (err) {
        console.error('Admin fetch wallet error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

/**
 * POST: Admin credits cash or rewards to a member's wallet
 * (e.g. Test Topper Prize, Admin Grant, Scholarship)
 */
export async function POST(request, { params }) {
    try {
        const resolvedParams = await params;
        const memberId = parseInt(resolvedParams.id, 10);

        if (isNaN(memberId) || !memberId) {
            return NextResponse.json({ success: false, error: 'Invalid member ID' }, { status: 400 });
        }

        const body = await request.json();
        const {
            amount,
            balanceType = 'REWARD', // 'REWARD' | 'DEPOSIT'
            source = 'TEST_TOPPER_REWARD', // 'TEST_TOPPER_REWARD' | 'ADMIN_ADJUSTMENT' | 'SCHOLARSHIP'
            referenceId = null,
            description = 'Test Topper Award'
        } = body;

        const numAmount = parseFloat(amount);
        if (isNaN(numAmount) || numAmount <= 0) {
            return NextResponse.json({ success: false, error: 'Amount must be greater than zero' }, { status: 400 });
        }

        // Verify member exists
        const member = await prisma.members.findUnique({
            where: { id: memberId },
            select: { id: true, email: true, first_name: true, display_name: true }
        });

        if (!member) {
            return NextResponse.json({ success: false, error: 'Member not found' }, { status: 404 });
        }

        const result = await creditWallet({
            memberId,
            amount: numAmount,
            balanceType,
            source,
            referenceId: referenceId ? String(referenceId) : `ADM_${Date.now()}`,
            description: description || `Award from Administrator (${source})`
        });

        const updatedWallet = await getWalletSummary(memberId);

        return NextResponse.json({
            success: true,
            message: `Successfully credited ₹${numAmount.toFixed(2)} to ${member.display_name || member.first_name || member.email}'s wallet!`,
            wallet: updatedWallet,
            transaction: result.transaction
        });
    } catch (err) {
        console.error('Admin credit wallet error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
