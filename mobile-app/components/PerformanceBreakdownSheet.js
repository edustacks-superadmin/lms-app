import React, { useEffect, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, Pressable } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { supabase } from '../lib/supabase';

function polarToCartesian(cx, cy, r, deg) {
    const rad = (deg * Math.PI) / 180;
    return {
        x: cx + r * Math.cos(rad),
        y: cy + r * Math.sin(rad),
    };
}

function describeArc(cx, cy, r, startDeg, endDeg) {
    const start = polarToCartesian(cx, cy, r, startDeg);
    const end = polarToCartesian(cx, cy, r, endDeg);
    const largeArcFlag = endDeg - startDeg <= 180 ? '0' : '1';
    return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export default function PerformanceBreakdownSheet({
    visible,
    onClose,
    totalQuestions = 0,
    correct = 0,
    incorrect = 0,
    unattempted = 0,
    score = 0,
    totalMarks = 0,
    activeFilter = 'all',
    onSelectFilter,
    courseId = null,
    weakSubjects = [],
}) {
    const router = useRouter();
    const [upgradeProduct, setUpgradeProduct] = useState(null);
    const [isAlreadyEnrolled, setIsAlreadyEnrolled] = useState(false);

    useEffect(() => {
        if (!visible || !courseId) return;
        let cancelled = false;
        (async () => {
            try {
                const [{ data: course }, { data: sessionData }] = await Promise.all([
                    supabase.from('courses').select('allowed_products, is_public').eq('id', courseId).maybeSingle(),
                    supabase.auth.getSession(),
                ]);

                const user = sessionData?.session?.user;
                let enrolled = false;
                if (user?.email) {
                    const { data: member } = await supabase
                        .from('members')
                        .select('id')
                        .ilike('email', user.email)
                        .maybeSingle();
                    if (member?.id) {
                        const { data: enr } = await supabase
                            .from('enrollments')
                            .select('id')
                            .eq('member_id', member.id)
                            .eq('course_id', courseId)
                            .in('status', ['active', 'completed'])
                            .limit(1);
                        if (enr && enr.length > 0) enrolled = true;
                    }
                }
                if (!cancelled) setIsAlreadyEnrolled(enrolled);

                const pids = Array.isArray(course?.allowed_products) ? course.allowed_products : [];
                if (!enrolled && pids.length > 0) {
                    const { data: prod } = await supabase
                        .from('products')
                        .select('id, title, price')
                        .in('id', pids)
                        .eq('is_active', true)
                        .order('price', { ascending: true })
                        .limit(1)
                        .maybeSingle();
                    if (!cancelled && prod) setUpgradeProduct(prod);
                }
            } catch {}
        })();
        return () => { cancelled = true; };
    }, [visible, courseId]);
    const total = Math.max(0, Number(totalQuestions) || 0);
    const c = Math.max(0, Number(correct) || 0);
    const w = Math.max(0, Number(incorrect) || 0);
    const u = Math.max(0, Number(unattempted) || Math.max(0, total - c - w));
    const attempted = c + w;
    const accuracyPct = attempted > 0 ? ((c / attempted) * 100).toFixed(1) : '0.0';
    const scorePct = Number(totalMarks) > 0
        ? `${((Number(score) / Number(totalMarks)) * 100).toFixed(2)}%`
        : '0%';

    const rawSegments = [
        { key: 'correct', label: 'Correct', value: c, color: '#3b82f6', bg: '#eff6ff', border: '#bfdbfe', text: '#1d4ed8' },
        { key: 'incorrect', label: 'Incorrect', value: w, color: '#ec4899', bg: '#fdf2f8', border: '#fbcfe8', text: '#be185d' },
        { key: 'unattempted', label: 'Skipped', value: u, color: '#cbd5e1', bg: '#f8fafc', border: '#e2e8f0', text: '#475569' },
    ];

    const activeSegments = rawSegments.filter((s) => s.value > 0);
    const GAP_DEG = activeSegments.length > 1 ? 8 : 0;
    const usableDeg = Math.max(20, 180 - GAP_DEG * Math.max(0, activeSegments.length - 1));

    const cx = 140;
    const cy = 140;
    const r = 108;

    let cursorDeg = -180;
    const arcs = activeSegments.map((seg, idx) => {
        const proportion = total > 0 ? seg.value / total : 1 / activeSegments.length;
        const sweep = Math.max(3, proportion * usableDeg);
        const startDeg = cursorDeg;
        const endDeg = idx === activeSegments.length - 1 ? 0 : Math.min(0, startDeg + sweep);
        cursorDeg = endDeg + GAP_DEG;
        return { ...seg, path: describeArc(cx, cy, r, startDeg, endDeg) };
    });

    const handlePillPress = (key) => {
        if (onSelectFilter) {
            onSelectFilter(activeFilter === key ? 'all' : key);
        }
        onClose();
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="slide"
            onRequestClose={onClose}
        >
            <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
                <Pressable style={{ flex: 1 }} onPress={onClose} />
                <View
                    style={{
                        backgroundColor: '#ffffff',
                        borderTopLeftRadius: 24,
                        borderTopRightRadius: 24,
                        paddingHorizontal: 20,
                        paddingTop: 18,
                        paddingBottom: 28,
                    }}
                >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                        <View>
                            <Text style={{ fontSize: 16, fontWeight: '800', color: '#0f172a' }}>
                                Performance Breakdown
                            </Text>
                            <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                                Tap any category below to filter questions
                            </Text>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <View style={{ backgroundColor: '#f1f5f9', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                                <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#475569' }}>
                                    Accuracy: {accuracyPct}%
                                </Text>
                            </View>
                            <TouchableOpacity onPress={onClose} style={{ padding: 4 }}>
                                <Ionicons name="close" size={22} color="#64748b" />
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Segmented Semi-Circular Gauge */}
                    <View style={{ alignItems: 'center', marginVertical: 8, position: 'relative' }}>
                        <Svg width={270} height={156} viewBox="0 0 280 162">
                            <Path
                                d={describeArc(cx, cy, r, -180, 0)}
                                fill="none"
                                stroke="#f1f5f9"
                                strokeWidth={11}
                                strokeLinecap="round"
                            />
                            {arcs.map((arc) => (
                                <Path
                                    key={arc.key}
                                    d={arc.path}
                                    fill="none"
                                    stroke={arc.color}
                                    strokeWidth={11}
                                    strokeLinecap="round"
                                />
                            ))}
                        </Svg>

                        <View style={{ position: 'absolute', bottom: 8, alignItems: 'center' }}>
                            <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#94a3b8', letterSpacing: 0.8 }}>
                                TOTAL SCORE
                            </Text>
                            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 3, marginTop: 2 }}>
                                <Text style={{ fontSize: 24, fontWeight: '900', color: '#0f172a' }}>
                                    {parseFloat(Number(score || 0).toFixed(2))}
                                </Text>
                                {totalMarks ? (
                                    <Text style={{ fontSize: 13, fontWeight: '600', color: '#64748b' }}>
                                        / {totalMarks}
                                    </Text>
                                ) : null}
                            </View>
                            <View style={{ marginTop: 4, backgroundColor: '#eff6ff', borderColor: '#bfdbfe', borderWidth: 1, paddingHorizontal: 10, paddingVertical: 2, borderRadius: 999 }}>
                                <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#1d4ed8' }}>
                                    {scorePct}
                                </Text>
                            </View>
                        </View>
                    </View>

                    {/* 3 Stat Filter Pills */}
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                        {rawSegments.map((seg) => {
                            const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
                            const isSelected = activeFilter === seg.key;
                            return (
                                <TouchableOpacity
                                    key={seg.key}
                                    onPress={() => handlePillPress(seg.key)}
                                    style={{
                                        flex: 1,
                                        backgroundColor: seg.bg,
                                        borderColor: isSelected ? '#4f46e5' : seg.border,
                                        borderWidth: isSelected ? 2 : 1,
                                        borderRadius: 14,
                                        padding: 10,
                                    }}
                                >
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                                        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: seg.color }} />
                                        <Text style={{ fontSize: 11, fontWeight: '700', color: seg.text }}>
                                            {seg.label}
                                        </Text>
                                    </View>
                                    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 4 }}>
                                        <Text style={{ fontSize: 16, fontWeight: '900', color: seg.text }}>
                                            {seg.value}
                                        </Text>
                                        <Text style={{ fontSize: 10.5, fontWeight: '600', color: seg.text, opacity: 0.8 }}>
                                            {pct}%
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    {/* Weak-Area Upgrade Hook (#1) — hidden for already-enrolled students */}
                    {!isAlreadyEnrolled && (weakSubjects.length > 0 || Number(accuracyPct) < 75) && (
                        <View
                            style={{
                                marginTop: 14,
                                backgroundColor: '#eef2ff',
                                borderWidth: 1,
                                borderColor: '#c7d2fe',
                                borderRadius: 16,
                                padding: 12,
                            }}
                        >
                            <Text style={{ fontSize: 11, fontWeight: '800', color: '#4338ca', textTransform: 'uppercase' }}>
                                🎯 Needs Focus
                            </Text>
                            <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#1e1b4b', marginTop: 3 }}>
                                {weakSubjects.length > 0
                                    ? weakSubjects.map(w => `${w.name}: ${w.accuracy}% accuracy`).join(' • ')
                                    : `Your overall accuracy is ${accuracyPct}% — practice targeted PYQs to boost your score.`}
                            </Text>
                            <TouchableOpacity
                                onPress={() => {
                                    onClose();
                                    if (upgradeProduct?.id) {
                                        router.push(`/product/${upgradeProduct.id}`);
                                    } else {
                                        router.push({ pathname: '/(drawer)/home', params: { screen: 'Store' } });
                                    }
                                }}
                                activeOpacity={0.85}
                                style={{
                                    marginTop: 10,
                                    backgroundColor: '#4f46e5',
                                    paddingVertical: 10,
                                    borderRadius: 12,
                                    alignItems: 'center',
                                    flexDirection: 'row',
                                    justifyContent: 'center',
                                    gap: 6,
                                }}
                            >
                                <Ionicons name="lock-open-outline" size={14} color="#ffffff" />
                                <Text style={{ color: '#ffffff', fontSize: 12.5, fontWeight: '800' }}>
                                    {upgradeProduct
                                        ? `Fix Weak Units — Unlock Course (₹${upgradeProduct.price})`
                                        : 'Fix Weak Units — Explore Full Course'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    )}
                </View>
            </View>
        </Modal>
    );
}
