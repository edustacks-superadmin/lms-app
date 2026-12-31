'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Zap, Clock, Copy, Check, X, ArrowRight, AlertCircle, Tag } from 'lucide-react';

const STORAGE_KEY = 'home_promo_banner_state_v2';

function getTodayKey() {
    return new Date().toISOString().slice(0, 10);
}

function formatCountdown(ms) {
    if (ms <= 0) return '00:00:00';
    const totalSec = Math.floor(ms / 1000);
    const days = Math.floor(totalSec / 86400);
    const hrs = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    if (days > 0) return `${days}d ${pad(hrs)}h ${pad(mins)}m ${pad(secs)}s`;
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

function formatDiscount(offer) {
    if (!offer) return '';
    return offer.discount_type === 'percentage' || offer.discount_type === 'percent'
        ? `${offer.discount_value}% OFF`
        : `₹${offer.discount_value} OFF`;
}

export default function HomePromoBanner() {
    const router = useRouter();
    const [offer, setOffer] = useState(null);
    const [visible, setVisible] = useState(false);
    const [remainingMs, setRemainingMs] = useState(0);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const today = getTodayKey();
                let state = { impressions: {}, clicks: {} };
                try {
                    const rawState = localStorage.getItem(STORAGE_KEY);
                    if (rawState) state = JSON.parse(rawState);
                } catch {}
                if (state.lastDismissedDate === today) return;

                const res = await fetch('/api/store/products/0/offers', { cache: 'no-store' });
                const data = await res.json();
                const timed = data?.timedOffer;
                const evergreen = data?.evergreenOffer;

                let chosen = null;
                let rem = 0;

                if (timed && !timed.isExpired && timed.expiresAt) {
                    rem = Math.max(0, new Date(timed.expiresAt).getTime() - Date.now());
                    if (rem > 0) {
                        chosen = timed;
                    }
                }

                if (!chosen && evergreen) {
                    chosen = evergreen;
                }

                if (cancelled || !chosen) return;

                try {
                    state.impressions = state.impressions || {};
                    state.impressions[chosen.code] = (state.impressions[chosen.code] || 0) + 1;
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
                } catch {}

                setOffer(chosen);
                setRemainingMs(rem);
                setVisible(true);
            } catch {}
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        if (!offer?.expiresAt || !visible) return;
        const target = new Date(offer.expiresAt).getTime();
        const timer = setInterval(() => {
            setRemainingMs(Math.max(0, target - Date.now()));
        }, 1000);
        return () => clearInterval(timer);
    }, [offer, visible]);

    const recordClick = (code) => {
        try {
            const rawState = localStorage.getItem(STORAGE_KEY);
            const state = rawState ? JSON.parse(rawState) : { impressions: {}, clicks: {} };
            state.clicks = state.clicks || {};
            state.clicks[code] = (state.clicks[code] || 0) + 1;
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch {}
    };

    const handleCopy = async () => {
        if (!offer) return;
        try {
            if (navigator?.clipboard?.writeText) {
                await navigator.clipboard.writeText(offer.code);
            }
            setCopied(true);
            recordClick(offer.code);
            setTimeout(() => setCopied(false), 2000);
        } catch {}
    };

    const handleShopNow = () => {
        if (offer) recordClick(offer.code);
        router.push('/student/store');
    };

    const handleDismiss = () => {
        setVisible(false);
        try {
            const rawState = localStorage.getItem(STORAGE_KEY);
            const state = rawState ? JSON.parse(rawState) : { impressions: {}, clicks: {} };
            state.lastDismissedDate = getTodayKey();
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch {}
    };

    if (!visible || !offer) return null;

    const isTimed = Boolean(offer.expiresAt);
    const isExpired = isTimed && remainingMs <= 0;

    if (isExpired) {
        return (
            <div className="rounded-2xl border border-slate-200 bg-slate-100 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                    <AlertCircle size={16} className="text-slate-500 flex-shrink-0" />
                    <p className="text-xs font-bold text-slate-600 truncate">
                        Flash offer <span className="line-through">{offer.code}</span> has ended
                    </p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="bg-slate-200 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold text-slate-700 uppercase">
                        Offer Expired
                    </span>
                    <button
                        type="button"
                        onClick={handleDismiss}
                        className="p-1 text-slate-500 hover:text-slate-700 rounded-lg hover:bg-slate-200/60 transition-colors"
                        aria-label="Dismiss banner"
                    >
                        <X size={16} />
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="rounded-2xl bg-slate-900 border border-amber-400/40 p-3.5 md:p-4 shadow-md">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                {/* Left: Discount Badge + Countdown / Tag */}
                <div className="flex items-center justify-between md:justify-start gap-2.5">
                    <div className="flex items-center flex-wrap gap-2">
                        <span className="bg-amber-400 px-2.5 py-1 rounded-md inline-flex items-center gap-1 text-[11px] font-black text-slate-950 uppercase">
                            <Zap size={12} className="fill-slate-950 text-slate-950" />
                            {formatDiscount(offer)}
                        </span>

                        {isTimed ? (
                            <span className="bg-slate-800 border border-slate-700 px-2.5 py-1 rounded-md inline-flex items-center gap-1.5 text-[11px] font-extrabold text-amber-300 tabular-nums">
                                <Clock size={12} className="text-amber-400" />
                                Ends in {formatCountdown(remainingMs)}
                            </span>
                        ) : (
                            <span className="bg-slate-800 border border-slate-700 px-2.5 py-1 rounded-md inline-flex items-center gap-1.5 text-[11px] font-extrabold text-amber-300">
                                <Tag size={12} className="text-amber-400" />
                                Special Store Offer
                            </span>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={handleDismiss}
                        className="md:hidden p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                        aria-label="Dismiss promo banner"
                    >
                        <X size={17} />
                    </button>
                </div>

                {/* Right: Coupon Ticket + Copy + Store CTA + Desktop Dismiss */}
                <div className="flex items-center gap-2.5">
                    <button
                        type="button"
                        onClick={handleCopy}
                        className="flex-1 md:flex-initial flex items-center justify-between gap-3 bg-slate-800/90 hover:bg-slate-800 border border-dashed border-amber-400/70 rounded-xl px-3.5 py-2 transition-colors text-left"
                    >
                        <div className="min-w-0">
                            <span className="block text-[10px] font-semibold text-slate-400 uppercase leading-none mb-0.5">
                                Use Code
                            </span>
                            <span className="block text-sm font-black text-white tracking-wide truncate">
                                {offer.code}
                            </span>
                        </div>
                        <span
                            className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 text-[11px] font-extrabold flex-shrink-0 transition-colors ${
                                copied ? 'bg-emerald-500 text-white' : 'bg-amber-400 text-slate-950'
                            }`}
                        >
                            {copied ? <Check size={12} /> : <Copy size={12} />}
                            {copied ? 'Copied!' : 'Copy'}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={handleShopNow}
                        className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-extrabold transition-colors flex-shrink-0 shadow-sm"
                    >
                        Store
                        <ArrowRight size={14} />
                    </button>

                    <button
                        type="button"
                        onClick={handleDismiss}
                        className="hidden md:inline-flex p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                        aria-label="Dismiss promo banner"
                    >
                        <X size={17} />
                    </button>
                </div>
            </div>
        </div>
    );
}
