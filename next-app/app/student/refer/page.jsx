'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
    Gift,
    Share2,
    Copy,
    Check,
    Users,
    Trophy,
    Award,
    Sparkles,
    Coins,
    CheckCircle2,
    Clock,
    ChevronRight,
    ArrowRight,
    MessageCircle,
    Send,
    HelpCircle
} from 'lucide-react';
import Link from 'next/link';

export default function ReferAndEarnPage() {
    const { user } = useAuth();
    const { showToast } = useToast();

    const [referralData, setReferralData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [copiedCode, setCopiedCode] = useState(false);
    const [copiedLink, setCopiedLink] = useState(false);

    // Apply friend's code state
    const [friendCode, setFriendCode] = useState('');
    const [applyingCode, setApplyingCode] = useState(false);

    const fetchReferral = async () => {
        if (!user?.email && !user?.id) return;
        setLoading(true);
        try {
            const res = await fetch(`/api/student/referral?email=${encodeURIComponent(user.email || '')}&userId=${user.id || ''}`);
            const data = await res.json();
            if (data.success) {
                setReferralData(data);
            } else {
                showToast(data.error || 'Failed to load referral details', 'error');
            }
        } catch (err) {
            console.error('Error fetching referral:', err);
            showToast('Unable to load referral system', 'error');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchReferral();
    }, [user?.email, user?.id]);

    const handleCopyCode = () => {
        if (!referralData?.referralCode) return;
        navigator.clipboard.writeText(referralData.referralCode);
        setCopiedCode(true);
        showToast('Referral code copied to clipboard!', 'success');
        setTimeout(() => setCopiedCode(false), 2500);
    };

    const handleCopyLink = () => {
        if (!referralData?.shareUrl) return;
        navigator.clipboard.writeText(referralData.shareUrl);
        setCopiedLink(true);
        showToast('Referral invite link copied!', 'success');
        setTimeout(() => setCopiedLink(false), 2500);
    };

    const handleApplyFriendCode = async (e) => {
        e.preventDefault();
        if (!friendCode.trim()) {
            showToast('Please enter a referral code', 'error');
            return;
        }

        setApplyingCode(true);
        try {
            const res = await fetch('/api/student/referral', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    referralCode: friendCode.trim().toUpperCase(),
                    email: user?.email,
                    userId: user?.id
                })
            });

            const data = await res.json();
            if (data.success) {
                showToast(data.message || 'Referral code applied successfully!', 'success');
                setFriendCode('');
                fetchReferral();
            } else {
                showToast(data.error || 'Failed to apply code', 'error');
            }
        } catch (err) {
            console.error('Error applying referral code:', err);
            showToast('Network error while applying code', 'error');
        } finally {
            setApplyingCode(false);
        }
    };

    const stats = referralData?.stats || {
        totalInvites: 0,
        successfulReferrals: 0,
        totalEarned: 0,
        currentTier: 'BRONZE'
    };

    // Calculate tier progress
    const tierTargets = { BRONZE: 5, SILVER: 10, GOLD: 25, AMBASSADOR: 50 };
    const currentTarget = tierTargets[stats.currentTier] || 5;
    const progressPercent = Math.min(Math.round((stats.successfulReferrals / currentTarget) * 100), 100);

    return (
        <div className="w-full max-w-5xl mx-auto px-4 py-8 space-y-8">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 flex items-center gap-2.5">
                        <Gift className="text-purple-600" size={30} />
                        Refer & Earn
                    </h1>
                    <p className="text-sm text-slate-500 mt-1">
                        Promote Mahesh IES Academy. Earn ₹100 directly in your wallet for every friend who joins!
                    </p>
                </div>

                <Link
                    href="/student/wallet"
                    className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-all shadow-xs self-start sm:self-auto"
                >
                    <Coins size={15} className="text-amber-500" />
                    View Wallet Balance
                </Link>
            </div>

            {/* Hero Share Banner Card */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-900 via-purple-900 to-slate-900 text-white p-7 sm:p-10 shadow-xl shadow-purple-900/10">
                {/* Background decorative circles */}
                <div className="absolute -right-12 -top-12 w-64 h-64 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />
                <div className="absolute right-1/4 -bottom-16 w-56 h-56 bg-amber-500/15 rounded-full blur-3xl pointer-events-none" />

                <div className="relative z-10 max-w-2xl">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-400/20 text-amber-300 border border-amber-400/30">
                        <Sparkles size={14} />
                        Unlimited Student Referral Program
                    </span>

                    <h2 className="text-2xl sm:text-4xl font-black text-white mt-4 tracking-tight leading-tight">
                        Give ₹50 Discount, <br />
                        <span className="bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 bg-clip-text text-transparent">
                            Get ₹100 Wallet Cash
                        </span>
                    </h2>

                    <p className="text-sm text-purple-200 mt-3 leading-relaxed">
                        When your friend signs up with your invite code and enrolls in any test series or course (≥ ₹199), they get special welcome discounts, and you receive ₹100 instant wallet cash to spend on any test!
                    </p>

                    {/* Referral Code Box */}
                    <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                        <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl px-5 py-3.5 flex items-center justify-between gap-4">
                            <div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-purple-300 block">
                                    Your Exclusive Invite Code
                                </span>
                                <span className="text-xl sm:text-2xl font-black tracking-widest text-white font-mono">
                                    {loading ? '...' : (referralData?.referralCode || 'IES---')}
                                </span>
                            </div>

                            <button
                                type="button"
                                onClick={handleCopyCode}
                                className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-all cursor-pointer"
                                title="Copy Code"
                            >
                                {copiedCode ? <Check size={18} className="text-emerald-400" /> : <Copy size={18} />}
                            </button>
                        </div>

                        {/* Social Share Buttons */}
                        <div className="flex items-center gap-2">
                            <a
                                href={referralData?.whatsappShareUrl || '#'}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all cursor-pointer"
                            >
                                <MessageCircle size={18} />
                                <span>WhatsApp</span>
                            </a>

                            <a
                                href={referralData?.telegramShareUrl || '#'}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-4 rounded-2xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-xs shadow-md transition-all cursor-pointer"
                            >
                                <Send size={18} />
                                <span>Telegram</span>
                            </a>

                            <button
                                type="button"
                                onClick={handleCopyLink}
                                className="p-4 rounded-2xl bg-white text-slate-900 hover:bg-slate-100 font-bold transition-all cursor-pointer"
                                title="Copy Share Link"
                            >
                                {copiedLink ? <Check size={18} className="text-emerald-600" /> : <Share2 size={18} />}
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* 3 Stats Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                        <Users size={24} />
                    </div>
                    <div>
                        <span className="text-xs font-semibold text-slate-500">Total Friends Invited</span>
                        <div className="text-2xl font-black text-slate-900 mt-0.5">{stats.totalInvites}</div>
                    </div>
                </div>

                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                        <CheckCircle2 size={24} />
                    </div>
                    <div>
                        <span className="text-xs font-semibold text-slate-500">Enrolled & Qualified</span>
                        <div className="text-2xl font-black text-emerald-600 mt-0.5">{stats.successfulReferrals}</div>
                    </div>
                </div>

                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                        <Coins size={24} />
                    </div>
                    <div>
                        <span className="text-xs font-semibold text-slate-500">Total Wallet Cash Earned</span>
                        <div className="text-2xl font-black text-amber-600 mt-0.5">₹{stats.totalEarned.toFixed(2)}</div>
                    </div>
                </div>
            </div>

            {/* Ambassador Tier Status & Enter Friend Code Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Ambassador Tier Status (Left 7 cols) */}
                <div className="lg:col-span-7 bg-white p-6 sm:p-7 rounded-3xl border border-slate-200 shadow-xs space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                                <Trophy size={18} className="text-amber-500" />
                                Referral Tier: <span className="text-purple-600 uppercase font-black">{stats.currentTier}</span>
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Reach higher tiers to unlock exclusive milestone rewards and bonus test series.
                            </p>
                        </div>
                        <span className="px-3 py-1 bg-purple-50 text-purple-700 text-xs font-bold rounded-full border border-purple-200">
                            {stats.successfulReferrals} / {currentTarget} Refers
                        </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                        <div
                            className="h-full bg-gradient-to-r from-purple-500 to-indigo-600 transition-all duration-500 rounded-full"
                            style={{ width: `${progressPercent}%` }}
                        />
                    </div>

                    {/* Tier Roadmap Cards */}
                    <div className="grid grid-cols-4 gap-2 pt-2">
                        <div className={`p-2.5 rounded-xl border text-center ${stats.currentTier === 'BRONZE' ? 'border-purple-600 bg-purple-50/50' : 'border-slate-100 bg-slate-50/50'}`}>
                            <div className="text-[10px] font-bold text-slate-400 uppercase">Tier 1</div>
                            <div className="text-xs font-bold text-slate-800 mt-0.5">Bronze</div>
                            <div className="text-[10px] text-slate-500 mt-1">1–4 Refers</div>
                        </div>

                        <div className={`p-2.5 rounded-xl border text-center ${stats.currentTier === 'SILVER' ? 'border-purple-600 bg-purple-50/50' : 'border-slate-100 bg-slate-50/50'}`}>
                            <div className="text-[10px] font-bold text-slate-400 uppercase">Tier 2</div>
                            <div className="text-xs font-bold text-slate-800 mt-0.5">Silver</div>
                            <div className="text-[10px] text-emerald-600 font-semibold mt-1">Free Grand Test</div>
                        </div>

                        <div className={`p-2.5 rounded-xl border text-center ${stats.currentTier === 'GOLD' ? 'border-purple-600 bg-purple-50/50' : 'border-slate-100 bg-slate-50/50'}`}>
                            <div className="text-[10px] font-bold text-slate-400 uppercase">Tier 3</div>
                            <div className="text-xs font-bold text-slate-800 mt-0.5">Gold</div>
                            <div className="text-[10px] text-emerald-600 font-semibold mt-1">Full Mock Series</div>
                        </div>

                        <div className={`p-2.5 rounded-xl border text-center ${stats.currentTier === 'AMBASSADOR' ? 'border-purple-600 bg-purple-50/50' : 'border-slate-100 bg-slate-50/50'}`}>
                            <div className="text-[10px] font-bold text-slate-400 uppercase">Tier 4</div>
                            <div className="text-xs font-bold text-slate-800 mt-0.5">Ambassador</div>
                            <div className="text-[10px] text-purple-700 font-bold mt-1">VIP Academy Merch</div>
                        </div>
                    </div>
                </div>

                {/* Have a Friend's Code? (Right 5 cols) */}
                <div className="lg:col-span-5 bg-gradient-to-br from-slate-50 to-white p-6 sm:p-7 rounded-3xl border border-slate-200 shadow-xs flex flex-col justify-between">
                    <div>
                        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                            <Sparkles size={18} className="text-purple-600" />
                            Have a Friend's Invite Code?
                        </h3>
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                            If a classmate or mentor invited you, enter their referral code below to claim your welcome benefits.
                        </p>

                        <form onSubmit={handleApplyFriendCode} className="mt-5 space-y-3">
                            <input
                                type="text"
                                placeholder="Enter Referral Code (e.g. MAHESH10)"
                                value={friendCode}
                                onChange={(e) => setFriendCode(e.target.value)}
                                className="w-full px-4 py-3 rounded-2xl border border-slate-300 text-sm font-bold text-slate-800 uppercase tracking-wider focus:outline-hidden focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-all"
                            />

                            <button
                                type="submit"
                                disabled={applyingCode || !friendCode.trim()}
                                className="w-full py-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {applyingCode ? 'Validating Code...' : 'Apply Invite Code'}
                            </button>
                        </form>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-200 text-[11px] text-slate-400 flex items-center gap-1.5">
                        <HelpCircle size={14} />
                        <span>Can only be applied once per student account</span>
                    </div>
                </div>
            </div>

            {/* Referrals List Table */}
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-xs">
                <div className="pb-4 border-b border-slate-200">
                    <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                        <Users size={20} className="text-slate-500" />
                        Invited Friends & Rewards Tracker
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                        Track the status of students who joined with your invite link.
                    </p>
                </div>

                <div className="mt-4 divide-y divide-slate-100">
                    {(!referralData?.referrals || referralData.referrals.length === 0) ? (
                        <div className="py-12 text-center text-slate-400">
                            <Share2 size={36} className="mx-auto mb-2 opacity-40 text-purple-400" />
                            <p className="text-sm font-semibold">No referrals yet</p>
                            <p className="text-xs mt-0.5">Share your link on WhatsApp and Telegram groups to start earning!</p>
                        </div>
                    ) : (
                        referralData.referrals.map((ref) => {
                            const isRewarded = ref.status === 'REWARDED';
                            return (
                                <div key={ref.id} className="py-3.5 flex items-center justify-between gap-4">
                                    <div className="flex items-center gap-3">
                                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-bold text-xs ${
                                            isRewarded ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                                        }`}>
                                            {ref.refereeName?.charAt(0) || 'A'}
                                        </div>
                                        <div>
                                            <div className="text-sm font-bold text-slate-900">{ref.refereeName}</div>
                                            <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                                                <span>Joined {new Date(ref.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                                                {ref.refereeEmailMasked && (
                                                    <>
                                                        <span>•</span>
                                                        <span>{ref.refereeEmailMasked}</span>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="text-right">
                                        <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold ${
                                            isRewarded
                                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                                        }`}>
                                            {isRewarded ? '₹100 Rewarded' : 'Signed Up (Pending Purchase)'}
                                        </span>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
}
