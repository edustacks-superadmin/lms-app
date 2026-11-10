import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { verifyAndCreditRecharge } from '@/lib/server/walletService';

export const dynamic = 'force-dynamic';

async function resolveMemberIdFromBody(body) {
    if (body.memberId) {
        const id = parseInt(body.memberId, 10);
        if (!isNaN(id) && id > 0) return id;
    }

    if (body.email || body.userEmail) {
        const email = (body.email || body.userEmail).trim();
        const member = await prisma.members.findFirst({
            where: { email: { equals: email, mode: 'insensitive' } },
            select: { id: true }
        });
        if (member) return member.id;
    }

    if (body.userId) {
        const member = await prisma.members.findFirst({
            where: { auth_user_id: body.userId },
            select: { id: true }
        });
        if (member) return member.id;
    }

    return null;
}

export async function POST(request) {
    try {
        const body = await request.json();
        const {
            razorpayOrderId,
            razorpayPaymentId,
            razorpaySignature,
            rechargeAmount,
            instituteId = 10
        } = body;

        if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
            return NextResponse.json({ success: false, error: 'Incomplete Razorpay payment verification payload' }, { status: 400 });
        }

        const memberId = await resolveMemberIdFromBody(body);
        if (!memberId) {
            return NextResponse.json({ success: false, error: 'Student member ID required for wallet credit' }, { status: 400 });
        }

        const result = await verifyAndCreditRecharge({
            memberId,
            razorpayOrderId,
            razorpayPaymentId,
            razorpaySignature,
            rechargeAmount: Number(rechargeAmount),
            instituteId
        });

        return NextResponse.json(result);
    } catch (err) {
        console.error('Error verifying wallet recharge payment:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
