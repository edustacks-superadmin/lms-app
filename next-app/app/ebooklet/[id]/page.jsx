'use client';

import React, { Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import PYQEbookletViewer from '@/components/PYQEbookletViewer';

function EbookletView() {
  const params = useParams();
  const searchParams = useSearchParams();
  const contentId = params?.id;
  const memberId = searchParams.get('memberId') || searchParams.get('member_id');

  if (!contentId) return null;

  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900" style={{ colorScheme: 'light' }}>
      <head>
        <meta name="color-scheme" content="light" />
      </head>
      <PYQEbookletViewer contentId={contentId} memberId={memberId} />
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
