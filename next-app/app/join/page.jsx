'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Gift, Smartphone, Sparkles, CheckCircle2, ArrowRight, Copy, Check, Download, ExternalLink } from 'lucide-react';

function JoinContent() {
    const searchParams = useSearchParams();
    const router = useRouter();

    const referralCode = (searchParams.get('ref') || searchParams.get('code') || '').trim().toUpperCase();

    const [copied, setCopied] = useState(false);
    const [isAndroid, setIsAndroid] = useState(false);

    const playStoreUrl = 'https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile';
    const directSchemeUrl = referralCode
        ? `maheshiesacademy://join?ref=${referralCode}`
        : `maheshiesacademy://`;

    useEffect(() => {
        if (typeof window === 'undefined') return;

        if (referralCode) {
            try {
                localStorage.setItem('pending_referral_code', referralCode);
                document.cookie = `pending_referral_code=${referralCode}; path=/; max-age=2592000; SameSite=Lax`;
            } catch (e) {}
        }

        const ua = navigator.userAgent || '';
        const android = /Android/i.test(ua);
        setIsAndroid(android);

        // On mobile Android devices, attempt to open app automatically
        if (android && referralCode) {
            try {
                const iframe = document.createElement('iframe');
                iframe.style.display = 'none';
                iframe.src = directSchemeUrl;
                document.body.appendChild(iframe);
                setTimeout(() => {
                    try {
                        if (iframe.parentNode) document.body.removeChild(iframe);
                    } catch (e) {}
                }, 1500);
            } catch (e) {}
        }
    }, [referralCode, directSchemeUrl]);

    const handleCopy = () => {
        if (!referralCode) return;
        navigator.clipboard.writeText(referralCode);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <div className="min-h-screen bg-gradient-to-b from-slate-900 via-indigo-950 to-slate-900 flex flex-col justify-center items-center px-4 py-12 text-white relative overflow-hidden">
            {/* Background Glows */}
            <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-purple-600/20 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute bottom-10 right-10 w-72 h-72 bg-amber-500/15 rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10 w-full max-w-lg mx-auto bg-slate-900/90 border border-slate-700/80 backdrop-blur-xl rounded-3xl p-6 sm:p-8 shadow-2xl shadow-indigo-950/50 text-center">
                {/* Institute Badge */}
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-400/15 border border-amber-400/30 text-amber-300 text-xs font-bold tracking-wide mb-6">
                    <Sparkles size={14} />
                    <span>STUDENT REFERRAL INVITATION</span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                    You're Invited to Join <br />
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-yellow-200 to-amber-400">
                        Mahesh IES Academy
                    </span>
                </h1>

                <p className="text-sm text-slate-300 mt-3 leading-relaxed">
                    A fellow student has shared their exclusive discount invite with you. Join thousands preparing for TNPSC AE/JDO, APPSC AEE & GATE Civil.
                </p>

                {/* Referral Code Box */}
                <div className="mt-6 p-4 rounded-2xl bg-indigo-950/80 border border-indigo-700/50 flex items-center justify-between">
                    <div className="text-left">
                        <span className="text-[10px] font-extrabold uppercase tracking-widest text-indigo-300">Invite Code</span>
                        <div className="text-2xl font-black text-amber-300 tracking-wider">
                            {referralCode || 'IESWELCOME'}
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handleCopy}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all cursor-pointer"
                    >
                        {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                </div>

                {/* Benefits List */}
                <div className="mt-6 space-y-2.5 text-left text-xs sm:text-sm text-slate-200">
                    <div className="flex items-center gap-2.5">
                        <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                        <span><strong>₹50 Instant Discount</strong> on your first test series or course</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                        <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                        <span>Daily Free MCQs with Bilingual Solutions</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                        <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                        <span>In-app Student Self-Wallet for instant 1-click enrollments</span>
                    </div>
                </div>

                {/* CTA Buttons */}
                <div className="mt-8 space-y-3">
                    {isAndroid && (
                        <a
                            href={directSchemeUrl}
                            className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm shadow-lg shadow-emerald-900/30 transition-all cursor-pointer"
                        >
                            <Smartphone size={18} />
                            <span>Open in Android App</span>
                        </a>
                    )}

                    <Link
                        href={`/student/signup?ref=${encodeURIComponent(referralCode)}`}
                        className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-sm shadow-lg shadow-indigo-900/40 transition-all cursor-pointer"
                    >
                        <span>Create Student Account & Claim ₹50</span>
                        <ArrowRight size={18} />
                    </Link>

                    <div className="pt-2 flex items-center justify-center gap-4 text-xs text-slate-400">
                        <Link href="/login" className="hover:text-white underline">
                            Already have an account? Log In
                        </Link>
                        <span>•</span>
                        <a href={playStoreUrl} target="_blank" rel="noopener noreferrer" className="hover:text-amber-300 flex items-center gap-1">
                            <Download size={12} />
                            <span>Play Store</span>
                        </a>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function JoinPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white">
                <span className="text-sm font-semibold text-slate-400">Loading Invitation...</span>
            </div>
        }>
            <JoinContent />
        </Suspense>
    );
}
