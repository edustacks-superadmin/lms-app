'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '../../../supabaseClient';
import { useInstitute } from '../../../context/InstituteContext';
import { recordWebSession } from '../../../lib/sessionService';
import { Loader2 } from 'lucide-react';

function AuthCallbackContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { institute } = useInstitute();
    const [status, setStatus] = useState('Completing sign-in...');
    const startedRef = useRef(false);

    useEffect(() => {
        if (!institute?.id || startedRef.current) return;
        startedRef.current = true;

        const finishOAuth = async () => {
            try {
                const errDesc = searchParams.get('error_description') || searchParams.get('error');
                if (errDesc) {
                    router.replace(`/login?error=${encodeURIComponent(errDesc)}`);
                    return;
                }

                // @supabase/ssr createBrowserClient may already exchange ?code= automatically
                let { data: { session }, error: sessionError } = await supabase.auth.getSession();

                const code = searchParams.get('code');
                if (!session && code) {
                    const { data: exData, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
                    if (exchangeError) {
                        // Re-check session in case a parallel auto-exchange just completed
                        const recheck = await supabase.auth.getSession();
                        session = recheck.data?.session;
                        if (!session) {
                            router.replace(`/login?error=${encodeURIComponent(exchangeError.message)}`);
                            return;
                        }
                    } else {
                        session = exData?.session;
                    }
                }

                if (sessionError || !session?.user) {
                    router.replace('/login?error=Could+not+complete+Google+sign-in');
                    return;
                }

                const userEmail = session.user.email;
                const { data: memberData, error: memberError } = await supabase
                    .from('members')
                    .select('id, role, display_name, first_name, last_name, photo_url')
                    .eq('email', userEmail)
                    .eq('institute_id', institute.id)
                    .single();

                if (memberError || !memberData) {
                    await supabase.auth.signOut();
                    router.replace('/login?error=not_registered');
                    return;
                }

                // Sync Google OAuth full_name & avatar_url if member display_name defaulted to email
                const meta = session.user.user_metadata || {};
                const googleName = (meta.full_name || meta.name || '').trim();
                const googleAvatar = meta.avatar_url || meta.picture || null;
                const needsNameSync = (!memberData.display_name || memberData.display_name === userEmail) && googleName;
                const needsPhotoSync = !memberData.photo_url && googleAvatar;
                if (needsNameSync || needsPhotoSync) {
                    const memberPatch = {};
                    if (needsNameSync) {
                        memberPatch.display_name = googleName;
                        const parts = googleName.split(/\s+/);
                        if (!memberData.first_name && parts[0]) memberPatch.first_name = parts[0];
                        if (!memberData.last_name && parts.length > 1) memberPatch.last_name = parts.slice(1).join(' ');
                    }
                    if (needsPhotoSync) {
                        memberPatch.photo_url = googleAvatar;
                    }
                    await supabase.from('members').update(memberPatch).eq('id', memberData.id);
                }

                await recordWebSession(session.user.id);
                setStatus('Redirecting...');

                const next = searchParams.get('next');
                if (memberData.role === 'student') {
                    router.replace(next ? decodeURIComponent(next) : '/student/dashboard');
                } else {
                    router.replace('/admin');
                }
            } catch (err) {
                router.replace(`/login?error=${encodeURIComponent(err?.message || 'Sign-in failed')}`);
            }
        };

        finishOAuth();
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
