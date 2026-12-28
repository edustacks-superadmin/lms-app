import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { supabase } from '../lib/supabase';

export default function FreePreviewUpgradeCard({ courseId, onBeforeNavigate, compact = false }) {
    const router = useRouter();
    const [targetProduct, setTargetProduct] = useState(null);

    useEffect(() => {
        if (!courseId) return;
        let cancelled = false;
        (async () => {
            try {
                const { data: course } = await supabase
                    .from('courses')
                    .select('id, title, allowed_products')
                    .eq('id', courseId)
                    .maybeSingle();

                const pids = Array.isArray(course?.allowed_products) ? course.allowed_products : [];
                if (pids.length > 0) {
                    const { data: prod } = await supabase
                        .from('products')
                        .select('id, title, price, strikethrough_price')
                        .in('id', pids)
                        .eq('is_active', true)
                        .order('price', { ascending: true })
                        .limit(1)
                        .maybeSingle();
                    if (!cancelled && prod) setTargetProduct(prod);
                }
            } catch {}
        })();
        return () => { cancelled = true; };
    }, [courseId]);

    const handleUnlock = () => {
        if (onBeforeNavigate) onBeforeNavigate();
        if (targetProduct?.id) {
            router.push(`/product/${targetProduct.id}`);
        } else {
            router.push({ pathname: '/(drawer)/home', params: { screen: 'Store' } });
        }
    };

    if (compact) {
        return (
            <View className="mx-3 mb-2 rounded-2xl bg-indigo-950 px-3.5 py-2.5 flex-row items-center justify-between border border-indigo-700">
                <View className="flex-1 mr-2">
                    <Text className="text-xs font-extrabold text-amber-300">
                        🔓 Enjoyed the Free Preview?
                    </Text>
                    <Text className="text-[11px] text-indigo-100 font-medium" numberOfLines={1}>
                        {targetProduct
                            ? `Unlock full course at ₹${targetProduct.price}`
                            : 'Unlock all remaining units & full test series'}
                    </Text>
                </View>
                <TouchableOpacity
                    onPress={handleUnlock}
                    activeOpacity={0.85}
                    className="bg-amber-400 px-3 py-1.5 rounded-xl flex-row items-center gap-1"
                >
                    <Text className="text-xs font-extrabold text-slate-950">Unlock</Text>
                    <Ionicons name="arrow-forward" size={13} color="#020617" />
                </TouchableOpacity>
            </View>
        );
    }

    return (
        <View className="rounded-2xl bg-indigo-950 p-4 border border-indigo-700 mt-2">
            <Text className="text-xs font-extrabold text-amber-300 uppercase tracking-wide mb-1">
                🔓 Free Preview Complete
            </Text>
            <Text className="text-sm font-bold text-white leading-snug">
                Ready to master all remaining units &amp; full-length tests?
            </Text>
            {targetProduct ? (
                <Text className="text-xs text-indigo-200 mt-1">
                    {targetProduct.title} • Starts at ₹{targetProduct.price}
                </Text>
            ) : null}
            <TouchableOpacity
                onPress={handleUnlock}
                activeOpacity={0.85}
                className="mt-3 bg-amber-400 py-2.5 rounded-xl items-center justify-center flex-row gap-1.5"
            >
                <Text className="text-xs font-extrabold text-slate-950">Unlock Full Course</Text>
                <Ionicons name="arrow-forward" size={14} color="#020617" />
            </TouchableOpacity>
        </View>
    );
}
