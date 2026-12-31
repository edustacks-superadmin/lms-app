'use client';

import React, { useMemo, useState, useEffect } from 'react';
import {
    FileText,
    Lock,
    Download,
    Search,
    CheckCircle2,
    X,
    Loader2,
    ShieldCheck,
    MessageCircle,
    Sparkles,
} from 'lucide-react';

const EXAM_OPTIONS = [
    'TNPSC AE / JDO',
    'GATE Civil',
    'SSC-JE / RRB JE',
    'TNPSC Group 4 / GS',
    'EEE / Mechanical',
];

export default function FreeStudyMaterialClient({ materials = [], instituteId = 10, utmSource = 'direct' }) {
    const [search, setSearch] = useState('');
    const [selectedCat, setSelectedCat] = useState('All');

    // Modal & OTP verification state
    const [activeItem, setActiveItem] = useState(null);
    const [step, setStep] = useState(1); // 1 = details, 2 = otp, 3 = unlocked
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [targetExam, setTargetExam] = useState('TNPSC AE / JDO');
    const [otp, setOtp] = useState('');
    const [otpToken, setOtpToken] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [unlockedUrl, setUnlockedUrl] = useState('');
    const [verifiedSession, setVerifiedSession] = useState(false);

    useEffect(() => {
        try {
            const saved = sessionStorage.getItem('fma_verified');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (parsed?.name && parsed?.phone && parsed?.otpToken && parsed?.otp) {
                    setName(parsed.name);
                    setPhone(parsed.phone);
                    setTargetExam(parsed.targetExam || 'TNPSC AE / JDO');
                    setOtpToken(parsed.otpToken);
                    setOtp(parsed.otp);
                    setVerifiedSession(true);
                }
            }
        } catch {
            // ignore storage errors
        }
    }, []);

    const categories = useMemo(() => {
        const set = new Set(['All']);
        materials.forEach((m) => {
            if (m.category) set.add(m.category);
        });
        return Array.from(set);
    }, [materials]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return materials.filter((m) => {
            const catOk = selectedCat === 'All' || m.category === selectedCat;
            const searchOk =
                !q ||
                (m.title || '').toLowerCase().includes(q) ||
                (m.description || '').toLowerCase().includes(q) ||
                (m.exam_name || '').toLowerCase().includes(q);
            return catOk && searchOk;
        });
    }, [materials, selectedCat, search]);

    const openModal = async (item) => {
        setActiveItem(item);
        setError('');
        setUnlockedUrl('');
        if (verifiedSession && otpToken && otp && phone && name) {
            setStep(2);
            setLoading(true);
            try {
                const res = await fetch('/api/free-study-material', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'verify_otp',
                        instituteId,
                        name,
                        phone,
                        targetExam,
                        materialId: item.id,
                        otp,
                        otpToken,
                        utmSource,
                    }),
                });
                const data = await res.json();
                if (res.ok && data.success) {
                    setUnlockedUrl(data.downloadUrl);
                    setStep(3);
                    setLoading(false);
                    return;
                }
            } catch {
                // fall back to step 1 if token expired
            }
            setLoading(false);
            setVerifiedSession(false);
        }
        setStep(1);
    };

    const closeModal = () => {
        setActiveItem(null);
        setError('');
        setLoading(false);
    };

    const handleSendOtp = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const res = await fetch('/api/free-study-material', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'send_otp',
                    instituteId,
                    name,
                    phone,
                    targetExam,
                    materialId: activeItem.id,
                    utmSource,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                setError(data.error || 'Could not send OTP');
                return;
            }
            setOtpToken(data.otpToken);
            setOtp('');
            setStep(2);
        } catch {
            setError('Network error. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyOtp = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const res = await fetch('/api/free-study-material', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'verify_otp',
                    instituteId,
                    name,
                    phone,
                    targetExam,
                    materialId: activeItem.id,
                    otp,
                    otpToken,
                    utmSource,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                setError(data.error || 'Invalid OTP');
                return;
            }
            setUnlockedUrl(data.downloadUrl);
            setStep(3);
            setVerifiedSession(true);
            try {
                sessionStorage.setItem(
                    'fma_verified',
                    JSON.stringify({ name, phone, targetExam, otpToken, otp })
                );
            } catch {
                // ignore
            }
            window.open(data.downloadUrl, '_blank', 'noopener,noreferrer');
        } catch {
            setError('Network error. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div>
            {/* Search & Category Filter */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 mb-6 flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
                <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search formula sheets, syllabus, PYQs, notes..."
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                </div>
                <div className="flex flex-wrap gap-2">
                    {categories.map((cat) => (
                        <button
                            key={cat}
                            type="button"
                            onClick={() => setSelectedCat(cat)}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                                selectedCat === cat
                                    ? 'bg-blue-600 text-white shadow-sm'
                                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                        >
                            {cat}
                        </button>
                    ))}
                </div>
            </div>

            {/* Materials Grid */}
            {filtered.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
                    No study materials match your filter. Try clearing the search box.
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {filtered.map((item) => (
                        <div
                            key={item.id}
                            className="bg-white rounded-2xl border border-slate-200 hover:border-blue-400 hover:shadow-md transition p-5 flex flex-col justify-between gap-4"
                        >
                            <div>
                                <div className="flex items-center justify-between gap-2 mb-3">
                                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold">
                                        {item.category || 'Study Material'}
                                    </span>
                                    {item.exam_name && (
                                        <span className="text-xs font-semibold text-slate-500 truncate max-w-[140px]">
                                            {item.exam_name}
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-start gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                                        <FileText className="w-5 h-5" />
                                    </div>
                                    <h2 className="text-base font-extrabold text-slate-900 leading-snug">
                                        {item.title}
                                    </h2>
                                </div>
                                {item.description && (
                                    <p className="text-sm text-slate-600 mt-3 line-clamp-2">
                                        {item.description}
                                    </p>
                                )}
                            </div>

                            <button
                                type="button"
                                onClick={() => openModal(item)}
                                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-blue-700 text-white text-sm font-bold flex items-center justify-center gap-2 transition"
                            >
                                {verifiedSession ? (
                                    <>
                                        <Download className="w-4 h-4 text-emerald-400" />
                                        Download Free PDF
                                    </>
                                ) : (
                                    <>
                                        <Lock className="w-4 h-4 text-amber-400" />
                                        Verify WhatsApp &amp; Download Free
                                    </>
                                )}
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {/* WhatsApp OTP Lead Capture Modal */}
            {activeItem && (
                <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 relative">
                        <button
                            type="button"
                            onClick={closeModal}
                            className="absolute right-4 top-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                        >
                            <X className="w-5 h-5" />
                        </button>

                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold mb-3">
                            <ShieldCheck className="w-4 h-4" />
                            Free Verified Download
                        </div>

                        <h3 className="text-lg font-black text-slate-900 pr-6 leading-snug">
                            {activeItem.title}
                        </h3>

                        {error && (
                            <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                                {error}
                            </div>
                        )}

                        {step === 1 && (
                            <form onSubmit={handleSendOtp} className="mt-4 space-y-3.5">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
                                    <input
                                        type="text"
                                        required
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        placeholder="Enter your name"
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">
                                        WhatsApp Mobile Number
                                    </label>
                                    <input
                                        type="tel"
                                        required
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value)}
                                        placeholder="10-digit WhatsApp number"
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Target Exam</label>
                                    <select
                                        value={targetExam}
                                        onChange={(e) => setTargetExam(e.target.value)}
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    >
                                        {EXAM_OPTIONS.map((ex) => (
                                            <option key={ex} value={ex}>{ex}</option>
                                        ))}
                                    </select>
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
                                >
                                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageCircle className="w-4 h-4" />}
                                    {loading ? 'Sending WhatsApp OTP...' : 'Send 6-Digit WhatsApp OTP'}
                                </button>
                                <p className="text-[11px] text-slate-500 text-center">
                                    We&apos;ll send the OTP &amp; PDF link directly to your WhatsApp.
                                    {verifiedSession ? ' (Re-verify if needed)' : ''}
                                </p>
                            </form>
                        )}

                        {step === 2 && (
                            <form onSubmit={handleVerifyOtp} className="mt-4 space-y-4">
                                <p className="text-sm text-slate-600">
                                    Enter the 6-digit OTP sent to WhatsApp <strong>{phone}</strong>:
                                </p>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    required
                                    value={otp}
                                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                                    placeholder="6-digit OTP"
                                    className="w-full text-center tracking-[0.4em] text-xl font-black px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                                <button
                                    type="submit"
                                    disabled={loading || otp.length !== 6}
                                    className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
                                >
                                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                                    {loading ? 'Verifying...' : 'Verify OTP & Unlock PDF'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setStep(1)}
                                    className="w-full text-xs font-semibold text-slate-500 hover:text-slate-800"
                                >
                                    Change WhatsApp Number
                                </button>
                            </form>
                        )}

                        {step === 3 && (
                            <div className="mt-4 text-center space-y-4">
                                <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                                    <CheckCircle2 className="w-7 h-7" />
                                </div>
                                <div>
                                    <h4 className="font-black text-slate-900 text-base">WhatsApp Verified!</h4>
                                    <p className="text-xs text-slate-600 mt-1">
                                        We also sent the download link to your WhatsApp.
                                    </p>
                                </div>
                                <a
                                    href={unlockedUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 transition"
                                >
                                    <Download className="w-4 h-4" />
                                    Download PDF Now
                                </a>
                                <a
                                    href="/store"
                                    className="w-full py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-amber-100"
                                >
                                    <Sparkles className="w-3.5 h-3.5" />
                                    Explore 4,400+ Solved PYQs &amp; Mock Tests
                                </a>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
