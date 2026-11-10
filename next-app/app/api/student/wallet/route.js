import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getWalletSummary } from '@/lib/server/walletService';

export const dynamic = 'force-dynamic';

async function resolveMemberId(request) {
    const { searchParams } = new URL(request.url);
    const mParam = searchParams.get('memberId');
    if (mParam) {
        const id = parseInt(mParam, 10);
        if (!isNaN(id) && id > 0) return id;
    }

    const email = searchParams.get('email');
    if (email) {
        const member = await prisma.members.findFirst({
            where: { email: { equals: email.trim(), mode: 'insensitive' } },
            select: { id: true }
        });
        if (member) return member.id;
    }

    const authId = searchParams.get('userId');
    if (authId) {
        const member = await prisma.members.findFirst({
            where: { auth_user_id: authId },
            select: { id: true }
        });
        if (member) return member.id;
    }

    return null;
}

export async function GET(request) {
    try {
        const memberId = await resolveMemberId(request);
        if (!memberId) {
            return NextResponse.json({ error: 'Valid member identifier required' }, { status: 400 });
        }

        const summary = await getWalletSummary(memberId);
        return NextResponse.json({
            success: true,
            wallet: summary,
            rechargeOffers: [
                { amount: 500, bonusPercentage: 5, bonusAmount: 25, label: '+₹25 Bonus' },
                { amount: 1000, bonusPercentage: 10, bonusAmount: 100, label: '+₹100 Bonus', popular: true },
                { amount: 2000, bonusPercentage: 15, bonusAmount: 300, label: '+₹300 Bonus' }
            ]
        });
    } catch (err) {
        console.error('Error fetching wallet:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
