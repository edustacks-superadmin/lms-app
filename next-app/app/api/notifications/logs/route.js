import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/server/auth';
import { getInstituteIdFromRequest } from '@/lib/server/getInstituteFromRequest';

export const dynamic = 'force-dynamic';

function serialize(obj) {
    return JSON.parse(
        JSON.stringify(obj, (_, value) => (typeof value === 'bigint' ? value.toString() : value))
    );
}

export async function GET(request) {
    try {
        const { isAuthenticated, isAdmin } = await getAuthenticatedUser();
        if (!isAuthenticated || !isAdmin) {
            return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
        }

        const instituteId = await getInstituteIdFromRequest(request);

        const logs = await prisma.notification_logs.findMany({
            where: {
                OR: [
                    { courses: { institute_id: instituteId } },
                    { members: { institute_id: instituteId } },
                    { chapter_contents: { institute_id: instituteId } }
                ]
            },
            orderBy: { created_at: 'desc' },
            take: 50
        });

        return NextResponse.json({ success: true, logs: serialize(logs) });
    } catch (error) {
        console.error('Notification logs GET error:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
