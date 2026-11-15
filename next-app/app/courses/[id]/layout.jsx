'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import CourseManageSidebar from '../../../components/CourseManageSidebar';

export default function CourseLayout({ children, params }) {
    const routeParams = useParams();
    let id = routeParams?.id;
    if (!id && params) {
        try {
            const resolvedParams = params.then ? React.use(params) : params;
            id = resolvedParams?.id;
        } catch (e) {
            // fallback
        }
    }

    return (
        <div className="min-h-[calc(100vh-64px)] bg-white">
            <CourseManageSidebar courseId={id} />
            <main className="lg:ml-64 p-0 sm:p-6 lg:p-8">
                {children}
            </main>
        </div>
    );
}
