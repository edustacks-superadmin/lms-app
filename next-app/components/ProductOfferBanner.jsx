'use client';

import React, { useEffect, useState } from 'react';
import { Clock, Tag, Copy, Check, AlertCircle } from 'lucide-react';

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

function formatBadge(offer) {
    if (!offer) return '';
    return offer.discount_type === 'percentage' || offer.discount_type === 'percent'
        ? `${offer.discount_value}% OFF`
        : `₹${offer.discount_value} OFF`;
}

export default function ProductOfferBanner({ productId }) {
    const [timedOffer, setTimedOffer] = useState(null);
    const [evergreenOffer, setEvergreenOffer] = useState(null);
    const [remainingMs, setRemainingMs] = useState(0);
    const [copiedCode, setCopiedCode] = useState('');

    useEffect(() => {
        if (!productId) return;
        let cancelled = false;
        fetch(`/api/store/products/${encodeURIComponent(productId)}/offers`)
            .then((r) => r.json())
            .then((d) => {
                if (cancelled || !d?.success) return;
                setTimedOffer(d.timedOffer || null);
                setEvergreenOffer(d.evergreenOffer || null);
                if (d.timedOffer?.expiresAt) {
                    setRemainingMs(Math.max(0, new Date(d.timedOffer.expiresAt).getTime() - Date.now()));
                }
            })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [productId]);

    useEffect(() => {
        if (!timedOffer?.expiresAt) return;
        const target = new Date(timedOffer.expiresAt).getTime();
        const timer = setInterval(() => {
            setRemainingMs(Math.max(0, target - Date.now()));
        }, 1000);
        return () => clearInterval(timer);
    }, [timedOffer]);

    const handleCopy = (code) => {
        navigator.clipboard?.writeText(code);
        setCopiedCode(code);
        setTimeout(() => setCopiedCode(''), 2000);
    };

    if (!timedOffer && !evergreenOffer) return null;

    const isExpired = timedOffer ? remainingMs <= 0 : false;

    if (timedOffer && !isExpired) {
        return (
            <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50/90 p-3.5">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-800 uppercase tracking-wide">
                        <Clock size={14} className="text-amber-600" />
                        Limited-Time Offer • {formatBadge(timedOffer)}
                    </span>
                    <span className="text-xs font-mono font-bold text-amber-900 bg-white px-2 py-0.5 rounded-md border border-amber-200">
                        {formatCountdown(remainingMs)}
                    </span>
                </div>
                <div className="flex items-center justify-between gap-2 mt-2">
                    <div className="text-xs text-slate-700 font-medium">
                        Use code <span className="font-extrabold text-slate-900">{timedOffer.code}</span> at checkout
                    </div>
                    <button
                        type="button"
                        onClick={() => handleCopy(timedOffer.code)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-xs font-bold text-amber-800 hover:bg-amber-100"
                    >
                        {copiedCode === timedOffer.code ? <Check size={13} /> : <Copy size={13} />}
                        <span>{copiedCode === timedOffer.code ? 'Copied' : 'Copy'}</span>
                    </button>
                </div>
            </div>
        );
    }

    if (timedOffer && isExpired) {
        return (
            <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600">
                        <AlertCircle size={14} className="text-slate-500" />
                        Flash code <span className="line-through">{timedOffer.code}</span>
                    </span>
                    <span className="text-[11px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                        Offer Expired
                    </span>
                </div>
                {evergreenOffer ? (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
                        <span className="text-xs text-slate-700 font-medium">
                            Still available: <strong className="text-blue-700">{evergreenOffer.code}</strong> ({formatBadge(evergreenOffer)})
                        </span>
                        <button
                            type="button"
                            onClick={() => handleCopy(evergreenOffer.code)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-800 hover:bg-slate-100"
                        >
                            {copiedCode === evergreenOffer.code ? <Check size={13} /> : <Copy size={13} />}
                            <span>{copiedCode === evergreenOffer.code ? 'Copied' : 'Copy'}</span>
                        </button>
                    </div>
                ) : (
                    <p className="text-[11.5px] text-slate-500 font-medium">
                        Standard Store pricing applies — enroll anytime for instant access.
                    </p>
                )}
            </div>
        );
    }

    return (
        <div className="mb-5 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-blue-900 font-semibold">
                <Tag size={14} className="text-blue-600" />
                <span>Use <strong>{evergreenOffer.code}</strong> for {formatBadge(evergreenOffer)}</span>
            </div>
            <button
                type="button"
                onClick={() => handleCopy(evergreenOffer.code)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-xs font-bold text-blue-700 hover:bg-blue-100"
            >
                {copiedCode === evergreenOffer.code ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedCode === evergreenOffer.code ? 'Copied' : 'Copy'}</span>
            </button>
        </div>
    );
}
