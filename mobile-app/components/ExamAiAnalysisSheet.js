import React, { useEffect, useState } from 'react';
import {
    Modal,
    View,
    Text,
    TouchableOpacity,
    ScrollView,
    ActivityIndicator,
    Platform,
    StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { getApiUrl } from '../config/organization';

export default function ExamAiAnalysisSheet({ visible, onClose, attemptId, examId, examTitle }) {
    const insets = useSafeAreaInsets();
    const topInset = Platform.OS === 'android' ? Math.max(insets.top, StatusBar.currentHeight || 24) : 0;
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [analysis, setAnalysis] = useState(null);
    const [isCached, setIsCached] = useState(false);

    const runAnalysis = async (forceRefresh = false) => {
        if (!attemptId && !examId) return;
        setLoading(true);
        setError('');
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const headers = { 'Content-Type': 'application/json' };
            if (session?.access_token) {
                headers.Authorization = `Bearer ${session.access_token}`;
            }

            const res = await fetch(getApiUrl('/api/student/exam/analyze'), {
                method: 'POST',
                headers,
                body: JSON.stringify({ attemptId, examId, forceRefresh }),
            });
            const data = await res.json();
            if (!res.ok || !data?.success) {
                throw new Error(data?.error || 'Could not generate AI analysis');
            }
            setAnalysis(data.analysis);
            setIsCached(Boolean(data.cached));
        } catch (err) {
            setError(err?.message || 'Something went wrong while analyzing your exam.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (visible) {
            runAnalysis(false);
        }
    }, [visible, attemptId, examId]);

    const getSeverityColors = (sev) => {
        if (sev === 'high') return { bg: 'bg-red-50', border: 'border-red-200', text: 'text-red-700' };
        if (sev === 'medium') return { bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700' };
        return { bg: 'bg-sky-50', border: 'border-sky-200', text: 'text-sky-700' };
    };

    return (
        <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
            <View className="flex-1 bg-slate-50" style={{ paddingBottom: insets.bottom }}>
                {/* Header */}
                <View
                    className="bg-indigo-600 px-4 pb-3.5 flex-row items-center justify-between"
                    style={{ paddingTop: topInset + 14 }}
                >
                    <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                        <View className="bg-white/20 p-2 rounded-xl">
                            <Ionicons name="sparkles" size={18} color="#fff" />
                        </View>
                        <View className="flex-1">
                            <Text className="text-white font-bold text-base" numberOfLines={1}>
                                AI Exam Diagnostic
                            </Text>
                            <Text className="text-indigo-100 text-xs" numberOfLines={1}>
                                {examTitle || 'Exam Analysis'}
                            </Text>
                        </View>
                    </View>

                    <View className="flex-row items-center gap-2">
                        {analysis && !loading && (
                            <TouchableOpacity
                                onPress={() => runAnalysis(true)}
                                className="bg-white/20 px-2.5 py-1.5 rounded-lg flex-row items-center gap-1"
                            >
                                <Ionicons name="refresh" size={14} color="#fff" />
                                <Text className="text-white text-xs font-semibold">
                                    {isCached ? 'Refresh' : 'Re-run'}
                                </Text>
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity onPress={onClose} className="bg-white/20 p-1.5 rounded-lg">
                            <Ionicons name="close" size={20} color="#fff" />
                        </TouchableOpacity>
                    </View>
                </View>

                <ScrollView className="flex-1 p-4" contentContainerStyle={{ paddingBottom: 32, gap: 14 }}>
                    {loading && (
                        <View className="py-16 items-center justify-center gap-3">
                            <ActivityIndicator size="large" color="#4f46e5" />
                            <Text className="text-slate-800 font-bold text-base text-center">
                                Analyzing your answers &amp; mistake patterns...
                            </Text>
                            <Text className="text-slate-500 text-xs text-center px-6">
                                Checking topic accuracy, negative-marking impact, and recurring conceptual traps.
                            </Text>
                        </View>
                    )}

                    {!loading && error ? (
                        <View className="bg-red-50 border border-red-200 rounded-2xl p-4 gap-2.5">
                            <View className="flex-row items-center gap-2">
                                <Ionicons name="warning" size={18} color="#b91c1c" />
                                <Text className="text-red-800 font-bold text-sm">Analysis Failed</Text>
                            </View>
                            <Text className="text-red-700 text-xs">{error}</Text>
                            <TouchableOpacity
                                onPress={() => runAnalysis(true)}
                                className="self-start bg-red-600 px-3.5 py-2 rounded-lg"
                            >
                                <Text className="text-white text-xs font-bold">Try Again</Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}

                    {!loading && !error && analysis && (
                        <>
                            {/* Persona & Headline */}
                            <View className="bg-white rounded-2xl p-4 border border-slate-200 gap-2.5">
                                <View className="flex-row items-center justify-between flex-wrap gap-2">
                                    <View className="bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-full">
                                        <Text className="text-indigo-700 text-xs font-bold">
                                            {analysis.personaLabel}
                                        </Text>
                                    </View>
                                    {analysis.stats && (
                                        <Text className="text-slate-500 text-xs font-semibold">
                                            {analysis.stats.correct}✓ • {analysis.stats.wrong}✕ • {analysis.stats.accuracy}% Acc
                                        </Text>
                                    )}
                                </View>
                                <Text className="text-slate-900 text-base font-extrabold leading-snug">
                                    {analysis.headline}
                                </Text>
                                <Text className="text-slate-600 text-xs leading-5">
                                    {analysis.summary}
                                </Text>
                            </View>

                            {/* Score Boost Potential */}
                            {analysis.scoreBoost && (
                                <View className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex-row items-center justify-between gap-3">
                                    <View className="flex-1 gap-1">
                                        <Text className="text-emerald-700 text-[11px] font-bold uppercase">
                                            Score Recovery Potential
                                        </Text>
                                        <Text className="text-slate-800 text-xs font-semibold">
                                            {analysis.scoreBoost.message}
                                        </Text>
                                    </View>
                                    <View className="items-end">
                                        <Text className="text-slate-400 text-xs line-through">
                                            {analysis.scoreBoost.currentScore}
                                        </Text>
                                        <Text className="text-emerald-700 text-xl font-black">
                                            {analysis.scoreBoost.potentialScore}
                                            <Text className="text-xs font-normal text-slate-500">/{analysis.stats?.totalMarks}</Text>
                                        </Text>
                                    </View>
                                </View>
                            )}

                            {/* Top Pain Points */}
                            {Array.isArray(analysis.painPoints) && analysis.painPoints.length > 0 && (
                                <View className="gap-2.5">
                                    <Text className="text-slate-700 text-xs font-extrabold uppercase tracking-wider">
                                        Top Pain Points &amp; Recurring Traps
                                    </Text>
                                    {analysis.painPoints.map((p, idx) => {
                                        const sev = getSeverityColors(p.severity);
                                        return (
                                            <View key={idx} className="bg-white rounded-xl p-3.5 border border-slate-200 gap-2">
                                                <View className="flex-row items-center justify-between gap-2">
                                                    <Text className="text-slate-900 font-bold text-sm flex-1">{p.title}</Text>
                                                    <View className={`${sev.bg} ${sev.border} border px-2 py-0.5 rounded-full`}>
                                                        <Text className={`${sev.text} text-[10px] font-bold uppercase`}>
                                                            {p.wrongCount} Qs
                                                        </Text>
                                                    </View>
                                                </View>
                                                <Text className="text-slate-600 text-xs">{p.whyItHappened}</Text>
                                                <View className="bg-indigo-50 rounded-lg px-2.5 py-2">
                                                    <Text className="text-indigo-800 text-xs font-semibold">
                                                        Fix: {p.fixAction}
                                                    </Text>
                                                </View>
                                                {Array.isArray(p.questionNumbers) && p.questionNumbers.length > 0 && (
                                                    <View className="flex-row flex-wrap gap-1.5 pt-0.5">
                                                        {p.questionNumbers.map((qNum) => (
                                                            <View key={qNum} className="bg-slate-100 px-2 py-0.5 rounded">
                                                                <Text className="text-slate-700 text-[11px] font-bold">Q#{qNum}</Text>
                                                            </View>
                                                        ))}
                                                    </View>
                                                )}
                                            </View>
                                        );
                                    })}
                                </View>
                            )}

                            {/* 3-Step Action Plan */}
                            {Array.isArray(analysis.actionPlan) && analysis.actionPlan.length > 0 && (
                                <View className="gap-2.5">
                                    <Text className="text-slate-700 text-xs font-extrabold uppercase tracking-wider">
                                        Your Recovery Plan
                                    </Text>
                                    {analysis.actionPlan.map((stepObj, i) => (
                                        <View key={i} className="bg-white rounded-xl p-3.5 border border-slate-200 gap-1">
                                            <Text className="text-blue-600 text-xs font-extrabold">
                                                Step {stepObj.step || i + 1} • {stepObj.title}
                                            </Text>
                                            <Text className="text-slate-600 text-xs leading-4">{stepObj.detail}</Text>
                                        </View>
                                    ))}
                                </View>
                            )}

                            {/* Study Tip */}
                            {analysis.studyTip ? (
                                <View className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex-row gap-2.5">
                                    <Ionicons name="bulb" size={18} color="#d97706" />
                                    <Text className="text-amber-900 text-xs flex-1 leading-4">
                                        <Text className="font-bold">Exam-Hall Tip: </Text>
                                        {analysis.studyTip}
                                    </Text>
                                </View>
                            ) : null}
                        </>
                    )}
                </ScrollView>
            </View>
        </Modal>
    );
}
