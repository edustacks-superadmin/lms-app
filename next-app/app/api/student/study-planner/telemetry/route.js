import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const auth = await getAuthenticatedUser();
    if (!auth.isAuthenticated || !auth.member) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const memberId = auth.member.id;
    const userEmail = auth.member.email || auth.user?.email || null;

    let body = {};
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    const { event_type, metadata = {} } = body;
    if (!event_type) {
      return NextResponse.json({ error: 'event_type is required' }, { status: 400 });
    }

    const record = await prisma.study_planner_telemetry.create({
      data: {
        member_id: memberId,
        user_email: userEmail,
        event_type,
        metadata
      }
    });

    return NextResponse.json({ success: true, id: record.id });
  } catch (error) {
    console.error('Error logging planner telemetry:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
