import { NextResponse } from 'next/server';
import { getUpgradeOptionsForMember } from '@/lib/server/upgradeCreditService';

export const dynamic = 'force-dynamic';

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const memberId = searchParams.get('memberId');
        const email = searchParams.get('email');
        const userId = searchParams.get('userId');
        const courseId = searchParams.get('courseId');
        const productId = searchParams.get('productId');

        if (!memberId && !email && !userId) {
            return NextResponse.json({ success: true, memberId: null, bestUpgrade: null, upgrades: [] });
        }

        const result = await getUpgradeOptionsForMember({
            memberId,
            email,
            userId,
            courseId,
            targetProductId: productId,
        });

        return NextResponse.json({
            success: true,
            ...result,
        });
    } catch (error) {
        console.error('Error fetching upgrade options:', error);
        return NextResponse.json(
            { success: false, error: error.message || 'Failed to compute upgrade options' },
            { status: 500 }
        );
    }
}
