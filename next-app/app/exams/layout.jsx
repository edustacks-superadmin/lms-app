'use client';

import React from 'react';
import ExamsSidebar from '../../components/ExamsSidebar';
import { usePathname } from 'next/navigation';

export default function ExamsLayout({ children }) {
    const pathname = usePathname();
    const isPrintPage = pathname?.endsWith('/print');

    if (isPrintPage) {
        return <div className="bg-white min-h-screen">{children}</div>;
    }

    return (
        <div className="flex flex-col lg:flex-row min-h-[calc(100vh-var(--header-height,64px))] bg-white items-start w-full">
            <ExamsSidebar />
            <div className="flex-1 min-w-0 w-full p-3 sm:p-5 lg:p-8">
                {children}
            </div>
        </div>
    );
}
