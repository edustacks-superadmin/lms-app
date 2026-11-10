import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getReferralDashboard, applyReferralCode } from '@/lib/server/referralService';

export const dynamic = 'force-dynamic';

async function resolveMemberId(request, body = null) {
    const { searchParams } = new URL(request.url);
    const mParam = searchParams.get('memberId') || body?.memberId;
    if (mParam) {
        const id = parseInt(mParam, 10);
        if (!isNaN(id) && id > 0) return id;
    }

    const email = searchParams.get('email') || body?.email || body?.userEmail;
    if (email) {
        const member = await prisma.members.findFirst({
            where: { email: { equals: email.trim(), mode: 'insensitive' } },
            select: { id: true }
        });
        if (member) return member.id;
    }

    const authId = searchParams.get('userId') || body?.userId;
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

        const url = new URL(request.url);
        let baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://maheshiesacademy.edustacks.co.in';
        if (url.host && !url.host.includes('localhost') && !url.host.includes('127.0.0.1')) {
            baseUrl = `${url.protocol}//${url.host}`;
        }
        const dashboard = await getReferralDashboard(memberId, baseUrl);

        return NextResponse.json({
            success: true,
            ...dashboard
        });
    } catch (err) {
        console.error('Error fetching referral dashboard:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const body = await request.json();
        const { referralCode } = body;

        const memberId = await resolveMemberId(request, body);
        if (!memberId) {
            return NextResponse.json({ success: false, error: 'Valid member identifier required' }, { status: 400 });
        }

        const result = await applyReferralCode({
            refereeMemberId: memberId,
            referralCode
        });

        return NextResponse.json(result);
    } catch (err) {
        console.error('Error applying referral code:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
}
