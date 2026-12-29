'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
    Sparkles,
    CheckCircle2,
    MessageCircle,
    ArrowRight,
    ShieldCheck,
    Loader2,
    Gift,
    ShoppingBag,
} from 'lucide-react';

const EXAM_OPTIONS = [
    'TNPSC AE Civil (Code 398)',
    'TNPSC JDO / Diploma (Code 443)',
    'TNPSC Mechanical (Code 399)',
    'TNPSC EEE (Code 400)',
    'GATE Civil / Engineering',
    'SSC JE / RRB JE',
    'APPSC / TSPSC AEE',
    'General Studies & Aptitude',
];

export default function SeoLeadAndOfferWidget({
    subjectName = '',
    questionId = null,
    matchedProducts = [],
    instituteId = 10,
    totalQuestions = null,
    showStickyBar = true,
}) {
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [targetExam, setTargetExam] = useState(EXAM_OPTIONS[0]);
    const [otp, setOtp] = useState('');
    const [step, setStep] = useState('form'); // 'form' | 'otp' | 'verified'
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    const topicLabel = subjectName || 'Engineering & GS';

    const handleSendOtp = async (e) => {
        e.preventDefault();
        setErrorMsg('');
        setSuccessMsg('');
        if (!name.trim()) {
            setErrorMsg('Please enter your name');
            return;
        }
        const digits = phone.replace(/\D/g, '');
        if (digits.length < 10) {
            setErrorMsg('Enter a valid 10-digit WhatsApp mobile number');
            return;
        }

        setLoading(true);
        try {
            const res = await fetch('/api/public/seo-lead', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'send_otp',
                    name: name.trim(),
                    phone: digits,
                    targetExam,
                    subjectName,
                    questionId,
                    sourceUrl: typeof window !== 'undefined' ? window.location.pathname : '',
                    instituteId,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Could not send OTP');
            }
            setStep('otp');
            setSuccessMsg('6-digit OTP sent to your WhatsApp! Check your messages.');
        } catch (err) {
            setErrorMsg(err.message || 'Failed to send OTP');
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyOtp = async (e) => {
        e.preventDefault();
        setErrorMsg('');
        setSuccessMsg('');
        if (!/^\d{6}$/.test(otp.trim())) {
            setErrorMsg('Enter the 6-digit OTP sent to your WhatsApp');
            return;
        }

        setLoading(true);
        try {
            const res = await fetch('/api/public/seo-lead', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'verify_otp',
                    name: name.trim(),
                    phone: phone.replace(/\D/g, ''),
                    otp: otp.trim(),
                    targetExam,
                    subjectName,
                    questionId,
                    sourceUrl: typeof window !== 'undefined' ? window.location.pathname : '',
                    instituteId,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Invalid OTP');
            }
            setStep('verified');
            setSuccessMsg(data.message || 'Verified! Check your WhatsApp for the free study pack.');
        } catch (err) {
            setErrorMsg(err.message || 'Verification failed');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6 pb-16 sm:pb-0">
            {/* 1. Subject-Matched Paid Courses / Test Series */}
            {matchedProducts.length > 0 && (
                <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                        <div>
                            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full">
                                <ShoppingBag className="w-3.5 h-3.5" />
                                <span>Recommended for {topicLabel}</span>
                            </div>
                            <h2 className="text-lg font-extrabold text-slate-900 mt-1.5">
                                Master {topicLabel} with Full PYQs &amp; Timed Tests
                            </h2>
                        </div>
                        <Link
                            href="/store"
                            className="text-xs font-bold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 shrink-0"
                        >
                            <span>View All Courses</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {matchedProducts.map((p) => {
                            const price = Number(p.price || 0);
                            const mrp = Number(p.strikethrough_price || 0);
                            const pctOff = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
                            return (
                                <Link
                                    key={p.id}
                                    href={`/student/checkout?productId=${p.id}`}
                                    className="group rounded-xl border border-slate-200 hover:border-blue-400 bg-slate-50/50 hover:bg-white p-4 flex flex-col justify-between transition-all shadow-xs hover:shadow-md"
                                >
                                    <div>
                                        {pctOff > 0 && (
                                            <span className="inline-block text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 mb-2">
                                                {pctOff}% OFF
                                            </span>
                                        )}
                                        <h3 className="text-sm font-bold text-slate-900 group-hover:text-blue-700 line-clamp-2">
                                            {p.title}
                                        </h3>
                                    </div>
                                    <div className="mt-4 pt-3 border-t border-slate-200/80 flex items-center justify-between">
                                        <div className="flex items-baseline gap-1.5">
                                            <span className="text-lg font-black text-slate-900">₹{price}</span>
                                            {mrp > price && (
                                                <span className="text-xs text-slate-400 line-through">₹{mrp}</span>
                                            )}
                                        </div>
                                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 group-hover:bg-blue-700 text-white text-xs font-bold transition-colors">
                                            Unlock <ArrowRight className="w-3.5 h-3.5" />
                                        </span>
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                </section>
            )}

            {/* 2. WhatsApp OTP Verified Lead Magnet */}
            <section
                id="free-whatsapp-pack"
                className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-teal-50/60 to-white p-5 sm:p-6 shadow-sm"
            >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                    <div className="lg:col-span-6 space-y-2">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold uppercase tracking-wider">
                            <Gift className="w-3.5 h-3.5" />
                            <span>Free Study Pack on WhatsApp</span>
                        </div>
                        <h3 className="text-xl font-extrabold text-slate-900">
                            Get {totalQuestions ? `All ${totalQuestions}+ ` : 'Top 50 '}{topicLabel} Solved PYQs &amp; Formula Sheet
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                            Verify your WhatsApp number via 1-time OTP to receive free practice links, weekly All-TN Scholarship Test alerts, and instant AI doubt support.
                        </p>
                        <div className="flex items-center gap-2 text-xs text-emerald-800 font-semibold pt-1">
                            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>Instant delivery • Zero spam • Verified WhatsApp only</span>
                        </div>
                    </div>

                    <div className="lg:col-span-6 bg-white rounded-xl border border-emerald-200/80 p-4 sm:p-5 shadow-xs">
                        {step === 'verified' ? (
                            <div className="text-center py-4 space-y-3">
                                <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                                    <CheckCircle2 className="w-7 h-7" />
                                </div>
                                <h4 className="text-base font-extrabold text-slate-900">
                                    WhatsApp Verified!
                                </h4>
                                <p className="text-xs text-slate-600">
                                    {successMsg}
                                </p>
                                <div className="pt-2 flex flex-wrap justify-center gap-2">
                                    <Link
                                        href="/student/exams"
                                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                                    >
                                        Attempt Free Mock Test
                                    </Link>
                                    <Link
                                        href="/store"
                                        className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
                                    >
                                        Explore Full Courses
                                    </Link>
                                </div>
                            </div>
                        ) : step === 'otp' ? (
                            <form onSubmit={handleVerifyOtp} className="space-y-3">
                                <div className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                                    OTP sent to WhatsApp (+91 {phone.replace(/\D/g, '').slice(-10)})
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                                        Enter 6-Digit WhatsApp OTP
                                    </label>
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        maxLength={6}
                                        value={otp}
                                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                                        placeholder="123456"
                                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-center text-lg font-extrabold tracking-[0.3em] text-slate-900 focus:outline-none focus:border-emerald-500"
                                    />
                                </div>
                                {errorMsg && <p className="text-xs font-bold text-red-600">{errorMsg}</p>}
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => { setStep('form'); setOtp(''); setErrorMsg(''); }}
                                        className="px-3 py-2.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                                    >
                                        Change Number
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={loading}
                                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
                                    >
                                        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                                        <span>Verify &amp; Get Free Pack</span>
                                    </button>
                                </div>
                            </form>
                        ) : (
                            <form onSubmit={handleSendOtp} className="space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <input
                                        type="text"
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        placeholder="Your Full Name"
                                        className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-emerald-500"
                                    />
                                    <input
                                        type="tel"
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value)}
                                        placeholder="10-digit WhatsApp No."
                                        className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-emerald-500"
                                    />
                                </div>
                                <select
                                    value={targetExam}
                                    onChange={(e) => setTargetExam(e.target.value)}
                                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 bg-slate-50 focus:outline-none focus:border-emerald-500"
                                >
                                    {EXAM_OPTIONS.map((ex) => (
                                        <option key={ex} value={ex}>{ex}</option>
                                    ))}
                                </select>
                                {errorMsg && <p className="text-xs font-bold text-red-600">{errorMsg}</p>}
                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm disabled:opacity-60 cursor-pointer transition-colors"
                                >
                                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageCircle className="w-4 h-4" />}
                                    <span>Send WhatsApp OTP &amp; Unlock Free PDF</span>
                                </button>
                            </form>
                        )}
                    </div>
                </div>
            </section>

            {/* 3. Mobile Sticky Bottom Conversion Bar */}
            {showStickyBar && step !== 'verified' && (
                <div className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-900/95 backdrop-blur-md text-white px-4 py-2.5 border-t border-slate-700 flex items-center justify-between gap-3 shadow-2xl">
                    <div className="min-w-0">
                        <div className="flex items-center gap-1 text-[10px] font-bold text-amber-300 uppercase">
                            <Sparkles className="w-3 h-3" />
                            <span>Free {topicLabel} Pack</span>
                        </div>
                        <p className="text-xs font-semibold text-slate-200 truncate">
                            Get solved PYQs + Mock Tests
                        </p>
                    </div>
                    <a
                        href="#free-whatsapp-pack"
                        className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold shrink-0"
                    >
                        Get Free PDF
                    </a>
                </div>
            )}
        </div>
    );
}
