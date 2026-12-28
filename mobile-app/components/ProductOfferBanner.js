import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { getApiUrl } from '../config/organization';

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
        fetch(getApiUrl(`/api/store/products/${encodeURIComponent(productId)}/offers`))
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

    const handleCopy = async (code) => {
        try {
            await Clipboard.setStringAsync(code);
            setCopiedCode(code);
            setTimeout(() => setCopiedCode(''), 2000);
        } catch {}
    };

    if (!timedOffer && !evergreenOffer) return null;

    const isExpired = timedOffer ? remainingMs <= 0 : false;

    if (timedOffer && !isExpired) {
        return (
            <View className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5">
                <View className="flex-row items-center justify-between mb-1.5">
                    <View className="flex-row items-center gap-1.5">
                        <Ionicons name="time-outline" size={15} color="#b45309" />
                        <Text className="text-xs font-extrabold text-amber-800 uppercase">
                            Limited Offer • {formatBadge(timedOffer)}
                        </Text>
                    </View>
                    <View className="bg-white px-2 py-0.5 rounded-md border border-amber-200">
                        <Text className="text-xs font-bold text-amber-900">{formatCountdown(remainingMs)}</Text>
                    </View>
                </View>
                <View className="flex-row items-center justify-between mt-1.5">
                    <Text className="text-xs text-slate-700 font-medium">
                        Use code <Text className="font-extrabold text-slate-900">{timedOffer.code}</Text> at checkout
                    </Text>
                    <TouchableOpacity
                        onPress={() => handleCopy(timedOffer.code)}
                        className="flex-row items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-amber-300"
                    >
                        <Ionicons name={copiedCode === timedOffer.code ? 'checkmark' : 'copy-outline'} size={13} color="#b45309" />
                        <Text className="text-xs font-bold text-amber-800">
                            {copiedCode === timedOffer.code ? 'Copied' : 'Copy'}
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    if (timedOffer && isExpired) {
        return (
            <View className="mb-5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                <View className="flex-row items-center justify-between">
                    <Text className="text-xs font-bold text-slate-500">
                        Flash code <Text className="line-through">{timedOffer.code}</Text>
                    </Text>
                    <View className="px-2 py-0.5 rounded-full bg-slate-200">
                        <Text className="text-[11px] font-extrabold text-slate-700 uppercase">Offer Expired</Text>
                    </View>
                </View>
                {evergreenOffer ? (
                    <View className="flex-row items-center justify-between mt-2.5 pt-2.5 border-t border-slate-200">
                        <Text className="text-xs text-slate-700 font-medium flex-1 mr-2">
                            Still available: <Text className="font-extrabold text-blue-700">{evergreenOffer.code}</Text> ({formatBadge(evergreenOffer)})
                        </Text>
                        <TouchableOpacity
                            onPress={() => handleCopy(evergreenOffer.code)}
                            className="flex-row items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300"
                        >
                            <Ionicons name={copiedCode === evergreenOffer.code ? 'checkmark' : 'copy-outline'} size={13} color="#1e293b" />
                            <Text className="text-xs font-bold text-slate-800">
                                {copiedCode === evergreenOffer.code ? 'Copied' : 'Copy'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    <Text className="text-[11.5px] text-slate-500 font-medium mt-1.5">
                        Standard Store pricing applies — enroll anytime for instant access.
                    </Text>
                )}
            </View>
        );
    }

    return (
        <View className="mb-5 rounded-2xl border border-blue-200 bg-blue-50 p-3.5 flex-row items-center justify-between">
            <View className="flex-row items-center gap-2 flex-1 mr-2">
                <Ionicons name="pricetag-outline" size={15} color="#2563eb" />
                <Text className="text-xs text-blue-900 font-semibold">
                    Use <Text className="font-extrabold">{evergreenOffer.code}</Text> for {formatBadge(evergreenOffer)}
                </Text>
            </View>
            <TouchableOpacity
                onPress={() => handleCopy(evergreenOffer.code)}
                className="flex-row items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-blue-200"
            >
                <Ionicons name={copiedCode === evergreenOffer.code ? 'checkmark' : 'copy-outline'} size={13} color="#1d4ed8" />
                <Text className="text-xs font-bold text-blue-700">
                    {copiedCode === evergreenOffer.code ? 'Copied' : 'Copy'}
                </Text>
            </TouchableOpacity>
        </View>
    );
}
