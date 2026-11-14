'use client';

import { useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';

function CheckoutRedirectContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { user, loading } = useAuth();

    useEffect(() => {
        if (loading) return;

        const query = searchParams ? searchParams.toString() : '';
        const queryString = query ? `?${query}` : '';

        if (user) {
            router.replace(`/student/checkout${queryString}`);
        } else {
            router.replace(`/login?redirect=${encodeURIComponent(`/student/checkout${queryString}`)}`);
        }
    }, [user, loading, router, searchParams]);

    return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-600"></div>
        </div>
    );
}

export default function CheckoutPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-slate-50 flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-600"></div>
            </div>
        }>
            <CheckoutRedirectContent />
        </Suspense>
    );
}
