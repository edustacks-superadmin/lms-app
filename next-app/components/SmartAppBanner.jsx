'use client';

import React, { useState, useEffect } from 'react';
import { Smartphone, X, ExternalLink } from 'lucide-react';

/**
 * SmartAppBanner
 * Automatically detects Android mobile devices and provides seamless 1-click
 * deep linking into the Mahesh IES Academy Android app.
 *
 * @param {string} type - 'product' | 'course'
 * @param {string|number} id - product ID or course ID
 * @param {string} [title] - title of the product or course
 * @param {boolean} [autoOpen=false] - whether to attempt automatic launch on load
 */
export default function SmartAppBanner({ type = 'product', id, title, autoOpen = false }) {
    const [isAndroid, setIsAndroid] = useState(false);
    const [dismissed, setDismissed] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined') return;

        // Check if dismissed in this session
        const isDismissed = sessionStorage.getItem(`dismiss_app_banner_${type}_${id}`);
        if (isDismissed) {
            setDismissed(true);
            return;
        }

        // Detect Android mobile browser
        const ua = navigator.userAgent || '';
        const isAndroidDevice = /Android/i.test(ua);
        setIsAndroid(isAndroidDevice);

        if (isAndroidDevice && autoOpen && id) {
            // Attempt auto-launch after a brief moment
            const timer = setTimeout(() => {
                triggerAppOpen();
            }, 600);
            return () => clearTimeout(timer);
        }
    }, [type, id, autoOpen]);

    if (!isAndroid || dismissed || !id) return null;

    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://maheshiesacademy.com';
    const fallbackUrl = type === 'course' ? `${origin}/courses/${id}` : `${origin}/store/product/${id}`;

    // Android Chrome Intent syntax
    // Will launch app package com.maheshiesacademy.mobile with scheme maheshiesacademy://<type>/<id>
    // If not installed, Chrome automatically redirects to Google Play Store
    const intentUrl = `intent://${type}/${id}#Intent;scheme=maheshiesacademy;package=com.maheshiesacademy.mobile;end`;
    const directSchemeUrl = `maheshiesacademy://${type}/${id}`;

    const triggerAppOpen = () => {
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

    const handleDismiss = () => {
        setDismissed(true);
        if (typeof window !== 'undefined') {
            sessionStorage.setItem(`dismiss_app_banner_${type}_${id}`, 'true');
        }
    };

    return (
        <div className="sticky top-0 z-50 bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white shadow-md border-b border-blue-500/20 px-3 py-2.5 transition-all animate-in slide-in-from-top duration-200">
            <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white shrink-0 shadow-sm border border-blue-400/30">
                        <Smartphone size={20} className="text-white" />
                    </div>
                    <div className="min-w-0">
                        <div className="text-xs font-bold text-white flex items-center gap-1.5 truncate">
                            <span>Mahesh IES Academy App</span>
                            <span className="text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-1.5 py-0.2 rounded">Installed?</span>
                        </div>
                        <p className="text-[11px] text-blue-200/90 truncate">
                            Open in mobile app for seamless learning & offline tests
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    <a
                        href={intentUrl}
                        onClick={triggerAppOpen}
                        className="bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white text-xs font-bold px-3.5 py-1.5 rounded-lg shadow-sm transition-all flex items-center gap-1 cursor-pointer"
                    >
                        <span>Open in App</span>
                        <ExternalLink size={12} />
                    </a>
                    <button
                        onClick={handleDismiss}
                        className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                        title="Dismiss"
                    >
                        <X size={16} />
                    </button>
                </div>
            </div>
        </div>
    );
}
