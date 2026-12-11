'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '../../../supabaseClient';
import { recordWebSession } from '../../../lib/sessionService';
import { useInstitute } from '../../../context/InstituteContext';
import { Loader2 } from 'lucide-react';

function AuthCallbackContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { institute } = useInstitute();
    const [status, setStatus] = useState('Completing sign-in...');

    useEffect(() => {
        if (!institute?.id) return;

        let cancelled = false;

        const finishOAuth = async () => {
            try {
                const errDesc = searchParams.get('error_description') || searchParams.get('error');
                if (errDesc) {
                    router.replace(`/login?error=${encodeURIComponent(errDesc)}`);
                    return;
                }

                const code = searchParams.get('code');
                if (code) {
                    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
                    if (exchangeError) {
                        router.replace(`/login?error=${encodeURIComponent(exchangeError.message)}`);
                        return;
                    }
                }

                const { data: { session }, error: sessionError } = await supabase.auth.getSession();
                if (sessionError || !session?.user) {
                    router.replace('/login?error=Could+not+complete+Google+sign-in');
                    return;
                }

                const userEmail = session.user.email;
                const { data: memberData, error: memberError } = await supabase
                    .from('members')
                    .select('role')
                    .eq('email', userEmail)
                    .eq('institute_id', institute.id)
                    .single();

                if (memberError || !memberData) {
                    await supabase.auth.signOut();
                    router.replace('/login?error=not_registered');
                    return;
                }

                await recordWebSession(session.user.id);

                if (cancelled) return;
                setStatus('Redirecting...');

                const next = searchParams.get('next');
                if (memberData.role === 'student') {
                    router.replace(next ? decodeURIComponent(next) : '/student/dashboard');
                } else {
                    router.replace('/admin');
                }
            } catch (err) {
                if (!cancelled) {
                    router.replace(`/login?error=${encodeURIComponent(err?.message || 'Sign-in failed')}`);
                }
            }
        };

        finishOAuth();
        return () => {
            cancelled = true;
        };
    }, [institute?.id, router, searchParams]);

    return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 px-4">
            <div className="bg-white p-8 rounded-2xl shadow-lg border border-gray-100 flex flex-col items-center gap-4 max-w-sm w-full text-center">
                <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                <p className="text-sm font-semibold text-gray-700">{status}</p>
            </div>
        </div>
    );
}

export default function AuthCallbackPage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 px-4">
                    <div className="bg-white p-8 rounded-2xl shadow-lg border border-gray-100 flex flex-col items-center gap-4 max-w-sm w-full text-center">
                        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                        <p className="text-sm font-semibold text-gray-700">Completing sign-in...</p>
                    </div>
                </div>
            }
        >
            <AuthCallbackContent />
        </Suspense>
    );
}
