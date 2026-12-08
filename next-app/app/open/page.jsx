'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Smartphone, Download, Globe, Sparkles } from 'lucide-react';

function OpenBridgeContent() {
    const searchParams = useSearchParams();
    const router = useRouter();

    const productId = searchParams.get('product') || (searchParams.get('type') === 'product' ? searchParams.get('id') : null);
    const courseId = searchParams.get('course') || (searchParams.get('type') === 'course' ? searchParams.get('id') : null);
    const screen = searchParams.get('screen') || searchParams.get('type');
    const qParam = searchParams.get('q');
    const isChat = screen === 'chat';

    const type = courseId ? 'course' : 'product';
    const targetId = courseId || productId;

    const [isAndroid, setIsAndroid] = useState(false);

    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://maheshiesacademy.com';
    const chatQuery = qParam ? `?q=${encodeURIComponent(qParam)}` : '';
    const webFallbackUrl = isChat
        ? `${origin}/student/chat${chatQuery}`
        : courseId
        ? `${origin}/courses/${courseId}`
        : productId
        ? `${origin}/store/product/${productId}`
        : `${origin}/store`;

    const playStoreUrl = 'https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile';
    
    // Direct custom scheme for mobile app
    const directSchemeUrl = isChat
        ? `maheshiesacademy://chat${chatQuery}`
        : targetId
        ? `maheshiesacademy://${type}/${targetId}`
        : `maheshiesacademy://`;

    // Android Intent URL (NO browser_fallback_url so Chrome doesn't bounce away on load)
    const intentUrl = isChat
        ? `intent://chat${chatQuery}#Intent;scheme=maheshiesacademy;package=com.maheshiesacademy.mobile;end`
        : targetId
        ? `intent://${type}/${targetId}#Intent;scheme=maheshiesacademy;package=com.maheshiesacademy.mobile;end`
        : `intent://#Intent;scheme=maheshiesacademy;package=com.maheshiesacademy.mobile;end`;

    useEffect(() => {
        if (typeof window === 'undefined') return;

        const ua = navigator.userAgent || '';
        const android = /Android/i.test(ua);
        setIsAndroid(android);

        if (!android) {
            // Non-Android (desktop or iOS): directly navigate to web version
            router.replace(webFallbackUrl);
            return;
        }

        // On Android: attempt background launch without navigating away from page
        try {
            const iframe = document.createElement('iframe');
            iframe.style.display = 'none';
            iframe.src = directSchemeUrl;
            document.body.appendChild(iframe);
            setTimeout(() => {
                try {
                    if (iframe.parentNode) {
                        document.body.removeChild(iframe);
                    }
                } catch (e) {}
            }, 1500);
        } catch (e) {
            // Silently ignore
        }
    }, [directSchemeUrl, webFallbackUrl, router]);

    const handleOpenApp = (e) => {
        if (typeof window === 'undefined') return;
        const ua = navigator.userAgent || '';
        const isChrome = /Chrome/i.test(ua) && !/Firefox|OPR/i.test(ua);

        if (isChrome) {
            window.location.href = intentUrl;
        } else {
            window.location.href = directSchemeUrl;
            setTimeout(() => {
                window.location.href = intentUrl;
            }, 400);
        }
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 text-white flex items-center justify-center p-4">
            <div className="bg-slate-900/90 border border-slate-700/80 rounded-3xl p-8 max-w-md w-full text-center shadow-2xl backdrop-blur-md animate-in fade-in zoom-in-95 duration-200">
                {/* App Icon */}
                <div className="relative w-20 h-20 rounded-3xl bg-gradient-to-br from-blue-500 to-indigo-600 border-2 border-blue-400/40 shadow-xl shadow-blue-500/20 mx-auto flex items-center justify-center mb-5">
                    <Smartphone size={38} className="text-white" />
                    <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500"></span>
                    </span>
                </div>

                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-400/20 text-blue-300 text-xs font-medium mb-3">
                    <Sparkles size={13} className="text-blue-400" />
                    <span>Official Mobile Learning App</span>
                </div>

                <h1 className="text-xl font-bold text-white mb-2">
                    Mahesh IES Academy
                </h1>
                <p className="text-xs text-slate-300 mb-6 leading-relaxed">
                    Open in our mobile app for interactive video lectures, mock tests, and instant access to your study materials.
                </p>

                {/* Primary Action: Open in App */}
                <div className="space-y-3">
                    <a
                        href={intentUrl}
                        onClick={handleOpenApp}
                        className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 active:from-blue-700 active:to-indigo-700 text-white font-bold py-4 px-4 rounded-2xl shadow-lg shadow-blue-600/30 transition-all flex items-center justify-center gap-2.5 text-base cursor-pointer"
                    >
                        <Smartphone size={20} />
                        <span>Open in Mobile App</span>
                    </a>

                    <a
                        href={webFallbackUrl}
                        className="w-full bg-slate-800/80 hover:bg-slate-800 active:bg-slate-900 text-slate-300 hover:text-white font-medium py-3 px-4 rounded-2xl border border-slate-700/80 transition-all flex items-center justify-center gap-2 text-xs"
                    >
                        <Globe size={15} />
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
            <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-400"></div>
            </div>
        }>
            <OpenBridgeContent />
        </Suspense>
    );
}
