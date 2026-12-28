import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { getApiUrl } from '../config/organization';

const STORAGE_KEY = '@home_promo_banner_state_v1';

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
    if (days > 0) return `${days}d ${pad(hrs)}h ${pad(mins)}m`;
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

    return (
        <View className="mx-4 mt-3 mb-1 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5">
            <View className="flex-row items-center justify-between">
                <TouchableOpacity
                    onPress={() => {
                        recordClick(offer.code);
                        router.push({ pathname: '/(drawer)/home', params: { screen: 'Store' } });
                    }}
                    className="flex-row items-center gap-1.5 flex-1 mr-2"
                >
                    <Ionicons name={isExpired ? 'alert-circle-outline' : 'flash'} size={15} color={isExpired ? '#64748b' : '#d97706'} />
                    <Text className={`text-xs font-extrabold ${isExpired ? 'text-slate-600' : 'text-amber-900'}`} numberOfLines={1}>
                        {isExpired ? `Offer ${offer.code} Expired` : `${formatDiscount(offer)} • Code: ${offer.code}`}
                    </Text>
                </TouchableOpacity>

                <View className="flex-row items-center gap-2">
                    {!isExpired ? (
                        <View className="bg-white px-2 py-0.5 rounded-md border border-amber-200">
                            <Text className="text-[11px] font-bold text-amber-900">{formatCountdown(remainingMs)}</Text>
                        </View>
                    ) : (
                        <View className="bg-slate-200 px-2 py-0.5 rounded-full">
                            <Text className="text-[10px] font-extrabold text-slate-700 uppercase">Expired</Text>
                        </View>
                    )}

                    {!isExpired && (
                        <TouchableOpacity
                            onPress={handleCopy}
                            className="bg-amber-600 px-2.5 py-1 rounded-lg"
                        >
                            <Text className="text-[11px] font-extrabold text-white">{copied ? 'Copied' : 'Copy'}</Text>
                        </TouchableOpacity>
                    )}

                    <TouchableOpacity onPress={handleDismiss} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                        <Ionicons name="close" size={16} color="#92400e" />
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );
}
