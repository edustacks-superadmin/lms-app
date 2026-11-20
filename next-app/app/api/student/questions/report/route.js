import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { autoResolveQuestionReport } from '@/lib/server/autoResolveReportService';

export const dynamic = 'force-dynamic';

/**
 * Robustly resolve the reporting student's member_id from body, tokens, cookies, or database
 */
async function resolveReportingMemberId(body, request) {
  const { memberId, studentId, userId, email, userEmail } = body || {};

  // 1. Direct Integer Member ID (if a valid number is supplied)
  const rawMid = memberId || studentId;
  if (rawMid !== undefined && rawMid !== null && rawMid !== '') {
    const num = parseInt(rawMid, 10);
    if (!isNaN(num) && num > 0 && String(num) === String(rawMid).trim()) {
      try {
        const mem = await prisma.members.findUnique({
          where: { id: num },
          select: { id: true }
        });
        if (mem?.id) return mem.id;
      } catch (_) {}
    }
  }

  // 2. Auth User ID (UUID string like 'b5df5e41-ffd9-45da-a3f7-919df4f09282')
  const rawAuthId = userId || (typeof rawMid === 'string' && rawMid.includes('-') ? rawMid : null);
  if (rawAuthId && typeof rawAuthId === 'string' && rawAuthId.length >= 24) {
    try {
      const mem = await prisma.members.findFirst({
        where: { auth_user_id: rawAuthId.trim() },
        select: { id: true }
      });
      if (mem?.id) return mem.id;
    } catch (_) {}
  }

  // 3. Email from payload
  const directEmail = email || userEmail;
  if (directEmail && typeof directEmail === 'string' && directEmail.includes('@')) {
    try {
      const mem = await prisma.members.findFirst({
        where: { email: { equals: directEmail.trim(), mode: 'insensitive' } },
        select: { id: true }
      });
      if (mem?.id) return mem.id;
    } catch (_) {}
  }

  // 4. Supabase Authorization Header (Bearer JWT)
  try {
    const authHeader = request.headers.get('authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.replace('Bearer ', '').trim();
      if (token.includes('.')) {
        const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString('utf8'));
        if (payload?.sub) {
          const mem = await prisma.members.findFirst({
            where: { auth_user_id: payload.sub },
            select: { id: true }
          });
          if (mem?.id) return mem.id;
        }
        if (payload?.email) {
          const mem = await prisma.members.findFirst({
            where: { email: { equals: payload.email.trim(), mode: 'insensitive' } },
            select: { id: true }
          });
          if (mem?.id) return mem.id;
        }
      }
    }
  } catch (_) {}

  // 5. Supabase Session Cookies
  try {
    const allCookies = request.cookies?.getAll ? request.cookies.getAll() : [];
    for (const c of allCookies) {
      if (c.name.includes('auth-token') || c.name.includes('supabase')) {
        let val = c.value;
        if (val.startsWith('base64-')) {
          val = Buffer.from(val.slice(7), 'base64').toString('utf8');
        }
        let parsed;
        try { parsed = JSON.parse(val); } catch (_) { parsed = val; }
        const token = Array.isArray(parsed) ? parsed[0] : (parsed?.access_token || parsed);
        if (typeof token === 'string' && token.includes('.')) {
          const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString('utf8'));
          if (payload?.sub) {
            const mem = await prisma.members.findFirst({
              where: { auth_user_id: payload.sub },
              select: { id: true }
            });
            if (mem?.id) return mem.id;
          }
          if (payload?.email) {
            const mem = await prisma.members.findFirst({
              where: { email: { equals: payload.email.trim(), mode: 'insensitive' } },
              select: { id: true }
            });
            if (mem?.id) return mem.id;
          }
        }
      }
    }
  } catch (_) {}

  // 6. Referer URL query params
  try {
    const referer = request.headers.get('referer');
    if (referer) {
      const refUrl = new URL(referer);
      const refMid = refUrl.searchParams.get('memberId') || refUrl.searchParams.get('member_id');
      if (refMid) {
        const num = parseInt(refMid, 10);
        if (!isNaN(num) && num > 0) {
          const mem = await prisma.members.findUnique({
            where: { id: num },
            select: { id: true }
          });
          if (mem?.id) return mem.id;
        }
      }
    }
  } catch (_) {}

  return 0;
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { questionId, reportType, comment } = body || {};

    const qId = parseInt(questionId, 10);
    if (isNaN(qId) || qId <= 0) {
      return NextResponse.json({ error: 'Valid questionId is required' }, { status: 400 });
    }

    const resolvedMemberId = await resolveReportingMemberId(body, request);

    const report = await prisma.question_reports.create({
      data: {
        question_id: qId,
        user_id: resolvedMemberId || 0,
        report_type: reportType || 'Question Mistake / Typo',
        comment: (comment || '').trim(),
        status: 'open',
        institute_id: 10n
      }
    });

    // Launch instant automated AI resolution in background without blocking response
    autoResolveQuestionReport(report.id).catch(err => {
      console.warn(`[AutoResolve Background Warning] Report #${report.id}:`, err.message);
    });

    return NextResponse.json({
      success: true,
      reportId: report.id,
      resolvedMemberId,
      autoResolving: true
    });
  } catch (error) {
    console.error('Error submitting question report:', error);
    return NextResponse.json({ error: error.message || 'Failed to submit report' }, { status: 500 });
  }
}
