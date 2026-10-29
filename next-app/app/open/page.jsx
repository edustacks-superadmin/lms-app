'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Smartphone, Download, Globe, ArrowRight, Loader2 } from 'lucide-react';

function OpenBridgeContent() {
    const searchParams = useSearchParams();
    const router = useRouter();

    const productId = searchParams.get('product') || (searchParams.get('type') === 'product' ? searchParams.get('id') : null);
    const courseId = searchParams.get('course') || (searchParams.get('type') === 'course' ? searchParams.get('id') : null);

    const type = courseId ? 'course' : 'product';
    const targetId = courseId || productId;

    const [isAndroid, setIsAndroid] = useState(false);
    const [attempted, setAttempted] = useState(false);

    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://maheshiesacademy.com';
    const webFallbackUrl = courseId
        ? `${origin}/courses/${courseId}`
        : productId
        ? `${origin}/store/product/${productId}`
        : `${origin}/store`;

    const playStoreUrl = 'https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile';
    const intentUrl = targetId
        ? `intent://${type}/${targetId}#Intent;scheme=maheshiesacademy;package=com.maheshiesacademy.mobile;S.browser_fallback_url=${encodeURIComponent(webFallbackUrl)};end`
        : `intent://#Intent;scheme=maheshiesacademy;package=com.maheshiesacademy.mobile;S.browser_fallback_url=${encodeURIComponent(webFallbackUrl)};end`;

    useEffect(() => {
        if (typeof window === 'undefined') return;

        const ua = navigator.userAgent || '';
        const android = /Android/i.test(ua);
        setIsAndroid(android);

        if (android) {
            // Immediate Intent launch on Android
            setAttempted(true);
            window.location.href = intentUrl;

            // Optional fallback to web page if still on page after 3.5s
            const fallbackTimer = setTimeout(() => {
                // If user didn't leave Chrome, they might not have the app
            }, 3500);

            return () => clearTimeout(fallbackTimer);
        } else {
            // Non-Android (desktop or iOS): directly forward to web version
            router.replace(webFallbackUrl);
        }
    }, [intentUrl, webFallbackUrl, router]);

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white flex items-center justify-center p-4">
            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-8 max-w-md w-full text-center shadow-2xl backdrop-blur-md animate-in fade-in zoom-in-95 duration-200">
                {/* App Icon */}
                <div className="w-20 h-20 rounded-3xl bg-blue-600 border-2 border-blue-400/40 shadow-lg mx-auto flex items-center justify-center mb-6">
                    <Smartphone size={38} className="text-white" />
                </div>

                <h1 className="text-xl font-bold text-white mb-2">
                    Opening in Mobile App...
                </h1>
                <p className="text-xs text-blue-200/80 mb-6 leading-relaxed">
                    Redirecting to the <strong>Mahesh IES Academy</strong> Android App for the best learning and test experience.
                </p>

                {/* Progress Spinner */}
                <div className="flex items-center justify-center gap-2 text-xs text-blue-300 font-medium mb-8">
                    <Loader2 size={16} className="animate-spin text-blue-400" />
                    <span>Launching Android App</span>
                </div>

                {/* Manual Action Buttons */}
                <div className="space-y-3">
                    <a
                        href={intentUrl}
                        className="w-full bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-bold py-3.5 px-4 rounded-2xl shadow-md transition-all flex items-center justify-center gap-2 text-sm"
                    >
                        <Smartphone size={18} />
                        <span>Tap here to Open App</span>
                    </a>

                    <a
                        href={webFallbackUrl}
                        className="w-full bg-slate-700/60 hover:bg-slate-700 text-slate-200 font-semibold py-3 px-4 rounded-2xl border border-slate-600/60 transition-all flex items-center justify-center gap-2 text-xs"
                    >
                        <Globe size={16} />
                        <span>Continue in Chrome Web Browser</span>
                    </a>

                    <a
                        href={playStoreUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full text-blue-300 hover:text-white font-medium py-2 text-xs transition-colors flex items-center justify-center gap-1.5 pt-2"
                    >
                        <Download size={14} />
                        <span>Don't have the app? Download on Google Play</span>
                    </a>
                </div>
            </div>
        </div>
    );
}

export default function OpenBridgePage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white">
                <Loader2 size={24} className="animate-spin text-blue-400" />
            </div>
        }>
            <OpenBridgeContent />
        </Suspense>
    );
}
