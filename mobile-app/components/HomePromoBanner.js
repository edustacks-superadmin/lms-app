import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { useRouter, useNavigation } from 'expo-router';
import { getApiUrl } from '../config/organization';

const STORAGE_KEY = '@home_promo_banner_state_v2';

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

export default function HomePromoBanner({ onOpenStore }) {
    const router = useRouter();
    const navigation = useNavigation();
    const [offer, setOffer] = useState(null);
    const [visible, setVisible] = useState(false);
    const [remainingMs, setRemainingMs] = useState(0);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const today = getTodayKey();
                const rawState = await AsyncStorage.getItem(STORAGE_KEY);
                const state = rawState ? JSON.parse(rawState) : { impressions: {}, clicks: {} };
                if (state.lastDismissedDate === today) return;

                const res = await fetch(getApiUrl('/api/store/products/0/offers'));
                const data = await res.json();
                const timed = data?.timedOffer;
                if (cancelled || !timed || timed.isExpired) return;

                const rem = Math.max(0, new Date(timed.expiresAt).getTime() - Date.now());
                if (rem <= 0) return;

                state.impressions = state.impressions || {};
                state.impressions[timed.code] = (state.impressions[timed.code] || 0) + 1;
                await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));

                setOffer(timed);
                setRemainingMs(rem);
                setVisible(true);
            } catch {}
        })();
        return () => { cancelled = true; };
    }, []);

    useEffect(() => {
        if (!offer?.expiresAt || !visible) return;
        const target = new Date(offer.expiresAt).getTime();
        const timer = setInterval(() => {
            setRemainingMs(Math.max(0, target - Date.now()));
        }, 1000);
        return () => clearInterval(timer);
    }, [offer, visible]);

    const recordClick = async (code) => {
        try {
            const rawState = await AsyncStorage.getItem(STORAGE_KEY);
            const state = rawState ? JSON.parse(rawState) : { impressions: {}, clicks: {} };
            state.clicks = state.clicks || {};
            state.clicks[code] = (state.clicks[code] || 0) + 1;
            await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch {}
    };

    const handleCopy = async () => {
        if (!offer) return;
        try {
            await Clipboard.setStringAsync(offer.code);
            setCopied(true);
            await recordClick(offer.code);
            setTimeout(() => setCopied(false), 2000);
        } catch {}
    };

    const handleShopNow = () => {
        if (offer) recordClick(offer.code);
        if (onOpenStore) {
            onOpenStore();
            return;
        }
        try {
            navigation.navigate('Store');
        } catch {
            router.push({ pathname: '/(drawer)/home', params: { screen: 'Store' } });
        }
    };

    const handleDismiss = async () => {
        setVisible(false);
        try {
            const rawState = await AsyncStorage.getItem(STORAGE_KEY);
            const state = rawState ? JSON.parse(rawState) : { impressions: {}, clicks: {} };
            state.lastDismissedDate = getTodayKey();
            await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch {}
    };

    if (!visible || !offer) return null;
    const isExpired = remainingMs <= 0;

    if (isExpired) {
        return (
            <View className="mx-4 mt-3 mb-1 rounded-2xl border border-slate-200 bg-slate-100 px-4 py-3 flex-row items-center justify-between">
                <View className="flex-row items-center gap-2 flex-1 mr-2">
                    <Ionicons name="alert-circle-outline" size={16} color="#64748b" />
                    <Text className="text-xs font-bold text-slate-600">
                        Flash offer <Text className="line-through">{offer.code}</Text> has ended
                    </Text>
                </View>
                <View className="flex-row items-center gap-2">
                    <View className="bg-slate-200 px-2.5 py-0.5 rounded-full">
                        <Text className="text-[10px] font-extrabold text-slate-700 uppercase">Offer Expired</Text>
                    </View>
                    <TouchableOpacity onPress={handleDismiss} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                        <Ionicons name="close" size={16} color="#64748b" />
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    return (
        <View
            className="mx-4 mt-3 mb-1 rounded-2xl bg-slate-900 border border-amber-400/40 p-3.5"
            style={{
                shadowColor: '#0f172a',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.16,
                shadowRadius: 8,
                elevation: 4,
            }}
        >
            {/* Top Row: Discount Badge + Countdown + Dismiss */}
            <View className="flex-row items-center justify-between mb-2.5">
                <View className="flex-row items-center gap-2 flex-1 mr-2">
                    <View className="bg-amber-400 px-2 py-0.5 rounded-md flex-row items-center gap-1 shrink-0">
                        <Ionicons name="flash" size={12} color="#0f172a" />
                        <Text className="text-[11px] font-black text-slate-950 uppercase">
                            {formatDiscount(offer)}
                        </Text>
                    </View>
                    <View className="bg-slate-800 border border-slate-700 px-2 py-0.5 rounded-md flex-row items-center gap-1 shrink-0">
                        <Ionicons name="time-outline" size={11} color="#fbbf24" />
                        <Text
                            className="text-[11px] font-extrabold text-amber-300"
                            style={{ fontVariant: ['tabular-nums'] }}
                            numberOfLines={1}
                        >
                            Ends in {formatCountdown(remainingMs)}
                        </Text>
                    </View>
                </View>

                <TouchableOpacity onPress={handleDismiss} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Ionicons name="close" size={17} color="#94a3b8" />
                </TouchableOpacity>
            </View>

            {/* Bottom Row: Dashed Coupon Ticket + Copy + Shop Now */}
            <View className="flex-row items-center justify-between gap-2">
                <TouchableOpacity
                    onPress={handleCopy}
                    activeOpacity={0.85}
                    className="flex-1 flex-row items-center justify-between bg-slate-800/90 border border-dashed border-amber-400/70 rounded-xl px-3 py-2"
                >
                    <View className="flex-1 mr-2">
                        <Text className="text-[10px] font-semibold text-slate-400 uppercase">Use Code</Text>
                        <Text
                            className="text-[13.5px] font-black text-white"
                            numberOfLines={1}
                            adjustsFontSizeToFit
                        >
                            {offer.code}
                        </Text>
                    </View>
                    <View className={`px-2.5 py-1 rounded-lg flex-row items-center gap-1 shrink-0 ${copied ? 'bg-emerald-500' : 'bg-amber-400'}`}>
                        <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={12} color={copied ? '#ffffff' : '#0f172a'} />
                        <Text className={`text-[11px] font-extrabold ${copied ? 'text-white' : 'text-slate-950'}`}>
                            {copied ? 'Copied!' : 'Copy'}
                        </Text>
                    </View>
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={handleShopNow}
                    activeOpacity={0.85}
                    className="bg-blue-600 px-3.5 py-2.5 rounded-xl flex-row items-center gap-1 shrink-0"
                >
                    <Text className="text-xs font-extrabold text-white">Store</Text>
                    <Ionicons name="arrow-forward" size={13} color="#ffffff" />
                </TouchableOpacity>
            </View>
        </View>
    );
}
