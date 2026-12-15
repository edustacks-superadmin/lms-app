'use client';

import React, { Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import PYQEbookletViewer from '@/components/PYQEbookletViewer';
import StudentHeader from '@/components/StudentHeader';

function EbookletView() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const contentId = params?.id;
  const memberId = searchParams.get('memberId') || searchParams.get('member_id');
  const isMobileEmbed =
    searchParams.get('mobile') === 'true' ||
    (typeof navigator !== 'undefined' && navigator.userAgent.includes('MaheshIESMobileApp'));

  if (!contentId) return null;

  return (
    <div className="h-screen overflow-hidden w-full bg-slate-50 text-slate-900 flex flex-col" style={{ colorScheme: 'light' }}>
      {!isMobileEmbed && <StudentHeader />}
      <div className={!isMobileEmbed ? 'pt-[72px] flex-1 min-h-0' : 'flex-1 min-h-0'}>
        <PYQEbookletViewer
          contentId={contentId}
          memberId={memberId}
          onClose={() => router.back()}
        />
      </div>
    </div>
  );
}

export default function StandaloneEbookletPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full flex flex-col items-center justify-center bg-slate-50 gap-2">
          <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs font-medium text-slate-500">Loading E-Booklet...</p>
        </div>
      }
    >
      <EbookletView />
    </Suspense>
  );
}
