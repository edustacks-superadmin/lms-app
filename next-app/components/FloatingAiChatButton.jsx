'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Sparkles } from 'lucide-react';

export default function FloatingAiChatButton() {
    const pathname = usePathname() || '';

    // Hide on AI Chat itself, exam-taking screens, and standalone readers
    if (
        pathname.startsWith('/student/chat') ||
        pathname.includes('/take') ||
        pathname.startsWith('/ebooklet') ||
        pathname.startsWith('/enotes')
    ) {
        return null;
    }

    return (
        <Link
            href="/student/chat"
            aria-label="Ask AI Learning Assistant"
            title="Ask AI Learning Assistant"
            className="hidden md:inline-flex fixed bottom-6 right-6 z-40 items-center gap-2 px-4 py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-lg hover:shadow-xl transition-all"
        >
            <Sparkles className="w-4 h-4" />
            <span>Ask AI</span>
        </Link>
    );
}
