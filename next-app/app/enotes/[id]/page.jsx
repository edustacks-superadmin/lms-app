'use client';

import React, { Suspense, useState, useEffect } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import ENotesViewer from '@/components/ENotesViewer';

function ENotesView() {
  const params = useParams();
  const searchParams = useSearchParams();
  const contentId = params?.id;
  const isMobile = searchParams.get('mobile') === 'true';

  const [content, setContent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!contentId) return;

    let isMounted = true;
    async function loadENotes() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/student/enotes?contentId=${contentId}`);
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `Failed to load eNotes (HTTP ${res.status})`);
        }
        const data = await res.json();
        if (isMounted) setContent(data);
      } catch (err) {
        if (isMounted) setError(err.message);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadENotes();
    return () => { isMounted = false; };
  }, [contentId]);

  if (loading) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-slate-50 gap-3 p-4">
        <div className="w-9 h-9 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-xs font-semibold text-slate-600">Loading interactive eNotes...</p>
      </div>
    );
  }

  if (error || !content) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mb-3">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <h2 className="text-base font-bold text-slate-800 mb-1">Failed to Load eNotes</h2>
        <p className="text-xs text-slate-500 max-w-sm">{error || 'eNotes content not found'}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-white sm:bg-slate-50">
      <ENotesViewer
        content={content}
        chapterTitle={content.chapterTitle}
        courseTitle={content.courseTitle}
        isMobileView={isMobile}
      />
    </div>
  );
}

export default function StandaloneENotesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full flex flex-col items-center justify-center bg-slate-50 gap-2">
          <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs font-medium text-slate-500">Loading eNotes...</p>
        </div>
      }
    >
      <ENotesView />
    </Suspense>
  );
}
