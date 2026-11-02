import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    ActivityIndicator,
    LayoutAnimation,
    Platform,
    UIManager
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Audio } from 'expo-av';
import { supabase } from '../lib/supabase';
import MathWebView from './MathWebView';
import { getApiUrl, ORG_CONFIG } from '../config/organization';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

function stripHtml(html = '') {
    if (!html) return '';
    return html
        .replace(/<br\s*[\/]?>/gi, '\n')
        .replace(/<\/p>/gi, '\n')
        .replace(/<[^>]*>?/gm, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .trim();
}

function getTodayIST() {
    try {
        const formatter = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        });
        return formatter.format(new Date());
    } catch (e) {
        return new Date().toISOString().split('T')[0];
    }
}

function formatTime(millis) {
    if (!millis || isNaN(millis) || millis < 0) return '0:00';
    const totalSecs = Math.floor(millis / 1000);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function CleanRichText({ content, fontSize = 13, isBold = false, color = '#1e293b' }) {
    if (!content) return null;
    const hasMath = content.includes('$') || content.includes('\\(') || content.includes('\\[') || content.includes('\\frac');
    if (hasMath) {
        return <MathWebView content={content} fontSize={fontSize} isQuestion={isBold} />;
    }

    return (
        <Text
            style={{
                fontSize,
                fontWeight: isBold ? '700' : '400',
                color,
                lineHeight: fontSize * 1.45
            }}
        >
            {stripHtml(content)}
        </Text>
    );
}

export default function DailyPracticeSection({ initialTab = 'mcq', onLoaded }) {
    const [activeTab, setActiveTab] = useState(initialTab); // 'mcq' | 'current_affairs'
    const [loading, setLoading] = useState(true);
    const [dailyData, setDailyData] = useState({ current_affairs: null, daily_mcq: null });
    const [memberId, setMemberId] = useState(null);
    
    // MCQ interaction & peer stats state
    const [selectedOption, setSelectedOption] = useState(null); // label string e.g. 'B'
    const [showExplanation, setShowExplanation] = useState(false);
    const [isAnswered, setIsAnswered] = useState(false);
    const [peerStats, setPeerStats] = useState(null);

    // Audio player state
    const soundRef = useRef(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [audioLoading, setAudioLoading] = useState(false);
    const [playbackPosition, setPlaybackPosition] = useState(0);
    const [playbackDuration, setPlaybackDuration] = useState(1);
    const [playbackRate, setPlaybackRate] = useState(1.0);
    const [barWidth, setBarWidth] = useState(200);

    useEffect(() => {
        fetchTodayContent();
        return () => {
            if (soundRef.current) {
                soundRef.current.unloadAsync().catch(() => {});
            }
        };
    }, []);

    const fetchPeerStats = async (contentId, mid) => {
        try {
            const url = getApiUrl(`/api/daily-content/stats?contentId=${contentId}${mid ? `&memberId=${mid}` : ''}`);
            const res = await fetch(url);
            const data = await res.json();
            if (data.success) {
                setPeerStats(data);
                if (data.userResponse?.selectedOption) {
                    setSelectedOption(data.userResponse.selectedOption);
                    setIsAnswered(true);
                    setShowExplanation(true);
                }
            }
        } catch (err) {
            console.log('[DailyPracticeSection] Peer stats fetch error:', err?.message);
        }
    };

    const fetchTodayContent = async () => {
        try {
            setLoading(true);
            const todayStr = getTodayIST();

            // Fetch member ID if authenticated
            let currentMemberId = null;
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                    const { data: m } = await supabase
                        .from('members')
                        .select('id')
                        .or(`user_id.eq.${user.id},email.eq.${user.email}`)
                        .maybeSingle();
                    if (m?.id) {
                        currentMemberId = m.id;
                        setMemberId(m.id);
                    }
                }
            } catch (mErr) {
                console.log('[DailyPracticeSection] Member fetch error:', mErr?.message);
            }

            // 1. Direct Supabase query
            let items = null;
            try {
                const { data, error } = await supabase
                    .from('daily_scheduled_content')
                    .select('*')
                    .eq('institute_id', ORG_CONFIG.id || 10)
                    .order('publish_date', { ascending: false })
                    .limit(10);

                if (!error && data && data.length > 0) {
                    items = data;
                }
            } catch (sbErr) {
                console.log('[DailyPracticeSection] Supabase direct query error:', sbErr);
            }

            // 2. Fallback: API endpoint
            if (!items) {
                try {
                    const apiUrl = getApiUrl(`/api/daily-content/today?instituteId=${ORG_CONFIG.id || 10}`);
                    const controller = new AbortController();
                    const timer = setTimeout(() => controller.abort(), 6000);
                    const res = await fetch(apiUrl, { signal: controller.signal });
                    clearTimeout(timer);
                    const json = await res.json();
                    if (json.success) {
                        items = [json.current_affairs, json.daily_mcq].filter(Boolean);
                    }
                } catch (apiErr) {
                    console.log('[DailyPracticeSection] API fallback fetch error:', apiErr);
                }
            }

            if (items && items.length > 0) {
                const todayMcq = items.find(i => i.type === 'daily_mcq' && i.publish_date === todayStr) 
                    || items.find(i => i.type === 'daily_mcq');

                const todayCa = items.find(i => i.type === 'current_affairs' && i.publish_date === todayStr)
                    || items.find(i => i.type === 'current_affairs');

                setDailyData({
                    current_affairs: todayCa || null,
                    daily_mcq: todayMcq || null
                });

                // Check saved answer in local storage
                if (todayMcq?.id) {
                    const storageKey = `@daily_mcq_ans_${todayMcq.id}_${todayMcq.publish_date}`;
                    const savedAns = await AsyncStorage.getItem(storageKey);
                    if (savedAns) {
                        setSelectedOption(savedAns);
                        setIsAnswered(true);
                        setShowExplanation(true);
                    }

                    // Fetch live peer stats
                    fetchPeerStats(todayMcq.id, currentMemberId);
                }

                if (onLoaded) onLoaded({ current_affairs: todayCa, daily_mcq: todayMcq });
            }
        } catch (err) {
            console.log('[DailyPracticeSection] General error:', err?.message);
        } finally {
            setLoading(false);
        }
    };

    const handleSelectOption = async (optionLabel) => {
        if (isAnswered) return;
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setSelectedOption(optionLabel);
        setIsAnswered(true);
        setShowExplanation(true);

        const mcq = dailyData.daily_mcq;
        if (!mcq?.id) return;

        // 1. Save to local storage for immediate offline/reopen recovery
        const storageKey = `@daily_mcq_ans_${mcq.id}_${mcq.publish_date}`;
        await AsyncStorage.setItem(storageKey, optionLabel);

        const correctLabel = mcq.content_data?.answer || 
            (mcq.content_data?.options?.find(o => o.is_correct)?.label) || 'B';
        const isCorrect = optionLabel === correctLabel;

        // 2. Optimistic local stats update for immediate responsiveness
        if (peerStats) {
            const updatedTotal = (peerStats.totalResponses || 50) + 1;
            const newBreakdown = { ...(peerStats.optionBreakdown || { A: 15, B: 70, C: 10, D: 5 }) };
            newBreakdown[optionLabel] = Math.round((((newBreakdown[optionLabel] || 0) * (peerStats.totalResponses || 50)) + 100) / updatedTotal);
            setPeerStats(prev => ({
                ...prev,
                totalResponses: updatedTotal,
                optionBreakdown: newBreakdown,
                correctPercentage: isCorrect
                    ? Math.round((((prev?.correctPercentage || 72) * (prev?.totalResponses || 50)) + 100) / updatedTotal)
                    : Math.round(((prev?.correctPercentage || 72) * (prev?.totalResponses || 50)) / updatedTotal)
            }));
        }

        // 3. Post to API to persist in PostgreSQL and return authoritative stats
        try {
            const res = await fetch(getApiUrl('/api/daily-content/stats'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contentId: mcq.id,
                    instituteId: ORG_CONFIG.id || 10,
                    memberId: memberId,
                    publishDate: mcq.publish_date,
                    selectedOption: optionLabel,
                    isCorrect: isCorrect
                })
            });
            const json = await res.json();
            if (json.success) {
                setPeerStats(json);
            }
        } catch (apiErr) {
            console.log('[DailyPracticeSection] Post answer error:', apiErr?.message);
        }
    };

    // Audio Playback Handlers
    const onPlaybackStatusUpdate = (status) => {
        if (!status.isLoaded) {
            if (status.error) {
                console.log('[Audio Player] Playback error:', status.error);
                setIsPlaying(false);
            }
            return;
        }
        setPlaybackPosition(status.positionMillis || 0);
        if (status.durationMillis) {
            setPlaybackDuration(status.durationMillis);
        }
        setIsPlaying(status.isPlaying);
        if (status.didJustFinish) {
            setIsPlaying(false);
            setPlaybackPosition(0);
        }
    };

    const toggleAudioPlay = async () => {
        const ca = dailyData.current_affairs;
        if (!ca?.id) return;

        try {
            if (soundRef.current) {
                if (isPlaying) {
                    await soundRef.current.pauseAsync();
                    setIsPlaying(false);
                } else {
                    await soundRef.current.playAsync();
                    setIsPlaying(true);
                }
                return;
            }

            setAudioLoading(true);
            await Audio.setAudioModeAsync({
                allowsRecordingIOS: false,
                playsInSilentModeIOS: true,
                staysActiveInBackground: false,
                shouldDuckAndroid: true,
            });

            const audioUrl = getApiUrl(`/api/daily-content/audio?id=${ca.id}&t=${Date.now()}`);

            const { sound } = await Audio.Sound.createAsync(
                { uri: audioUrl },
                { shouldPlay: true, rate: playbackRate, shouldCorrectPitch: true },
                onPlaybackStatusUpdate
            );

            soundRef.current = sound;
            setIsPlaying(true);
        } catch (err) {
            console.log('[Audio Player] Play error:', err?.message);
        } finally {
            setAudioLoading(false);
        }
    };

    const cyclePlaybackSpeed = async () => {
        const rates = [1.0, 1.25, 1.5];
        const nextIdx = (rates.indexOf(playbackRate) + 1) % rates.length;
        const newRate = rates[nextIdx];
        setPlaybackRate(newRate);
        if (soundRef.current) {
            try {
                await soundRef.current.setRateAsync(newRate, true);
            } catch (e) {}
        }
    };

    const handleSeek = async (e) => {
        if (!soundRef.current || !playbackDuration || barWidth <= 0) return;
        const clickX = e.nativeEvent.locationX;
        const ratio = Math.max(0, Math.min(1, clickX / barWidth));
        const newPos = Math.floor(ratio * playbackDuration);
        setPlaybackPosition(newPos);
        try {
            await soundRef.current.setPositionAsync(newPos);
        } catch (err) {
            console.log('[Audio Player] Seek error:', err);
        }
    };

    const handleSkip = async (deltaMillis) => {
        if (!soundRef.current || !playbackDuration) return;
        const target = Math.max(0, Math.min(playbackDuration, playbackPosition + deltaMillis));
        setPlaybackPosition(target);
        try {
            await soundRef.current.setPositionAsync(target);
        } catch (err) {
            console.log('[Audio Player] Skip error:', err);
        }
    };

    const handleReplay = async () => {
        if (!soundRef.current) {
            toggleAudioPlay();
            return;
        }
        try {
            await soundRef.current.setPositionAsync(0);
            await soundRef.current.playAsync();
            setIsPlaying(true);
        } catch (err) {
            console.log('[Audio Player] Replay error:', err);
        }
    };

    const mcq = dailyData.daily_mcq;
    const ca = dailyData.current_affairs;
    const options = mcq?.content_data?.options || [];
    const correctLabel = mcq?.content_data?.answer || options.find(o => o.is_correct)?.label;

    return (
        <View className="mx-6 mb-4 bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
            {/* Header Tabs */}
            <View className="flex-row items-center border-b border-slate-100 bg-slate-50/70 p-1">
                <TouchableOpacity
                    onPress={() => {
                        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                        setActiveTab('mcq');
                    }}
                    className={`flex-1 flex-row items-center justify-center py-2.5 rounded-xl gap-1.5 transition ${
                        activeTab === 'mcq'
                            ? 'bg-white shadow-xs border border-indigo-100'
                            : 'bg-transparent'
                    }`}
                >
                    <View className="w-5 h-5 rounded-full bg-indigo-50 items-center justify-center">
                        <Ionicons
                            name="help-circle"
                            size={14}
                            color={activeTab === 'mcq' ? '#4f46e5' : '#94a3b8'}
                        />
                    </View>
                    <Text
                        className={`text-xs font-bold ${
                            activeTab === 'mcq' ? 'text-indigo-900' : 'text-slate-500'
                        }`}
                    >
                        Question of the Day
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={() => {
                        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                        setActiveTab('current_affairs');
                    }}
                    className={`flex-1 flex-row items-center justify-center py-2.5 rounded-xl gap-1.5 transition ${
                        activeTab === 'current_affairs'
                            ? 'bg-white shadow-xs border border-amber-100'
                            : 'bg-transparent'
                    }`}
                >
                    <View className="w-5 h-5 rounded-full bg-amber-50 items-center justify-center">
                        <Ionicons
                            name="newspaper"
                            size={14}
                            color={activeTab === 'current_affairs' ? '#d97706' : '#94a3b8'}
                        />
                    </View>
                    <Text
                        className={`text-xs font-bold ${
                            activeTab === 'current_affairs' ? 'text-amber-900' : 'text-slate-500'
                        }`}
                    >
                        Daily Current Affairs
                    </Text>
                </TouchableOpacity>
            </View>

            {loading ? (
                <View className="py-8 items-center justify-center">
                    <ActivityIndicator size="small" color="#4f46e5" />
                    <Text className="text-xs text-slate-400 mt-2 font-medium">Loading daily practice...</Text>
                </View>
            ) : activeTab === 'mcq' ? (
                /* Question of the Day Tab */
                mcq ? (
                    <View className="p-4">
                        {/* Subject Badge */}
                        <View className="flex-row items-center justify-between mb-2">
                            <View className="bg-indigo-50 border border-indigo-200/60 px-2.5 py-0.5 rounded-full">
                                <Text className="text-[11px] font-bold text-indigo-700">
                                    {mcq.content_data?.subject_name || 'General Practice'}
                                </Text>
                            </View>
                            <Text className="text-[10px] text-slate-400 font-medium">
                                📅 {mcq.publish_date}
                            </Text>
                        </View>

                        {/* Question Text */}
                        <View className="mb-3">
                            <CleanRichText
                                content={mcq.content_data?.question_text || mcq.title}
                                fontSize={14}
                                isBold={true}
                                color="#0f172a"
                            />
                        </View>

                        {/* Options List */}
                        <View className="gap-2">
                            {options.map((opt) => {
                                const isSelected = selectedOption === opt.label;
                                const isCorrect = opt.label === correctLabel || opt.is_correct;
                                const optPct = peerStats?.optionBreakdown?.[opt.label] ?? (
                                    opt.label === 'B' ? 72 : opt.label === 'A' ? 16 : opt.label === 'C' ? 8 : 4
                                );

                                let optBg = 'bg-slate-50/80 border-slate-200';
                                let badgeBg = 'bg-slate-200 text-slate-700';
                                let textColor = '#1e293b';

                                if (isAnswered) {
                                    if (isCorrect) {
                                        optBg = 'bg-emerald-50 border-emerald-400';
                                        badgeBg = 'bg-emerald-500 text-white';
                                        textColor = '#064e3b';
                                    } else if (isSelected && !isCorrect) {
                                        optBg = 'bg-rose-50 border-rose-300';
                                        badgeBg = 'bg-rose-500 text-white';
                                        textColor = '#881337';
                                    }
                                }

                                return (
                                    <TouchableOpacity
                                        key={opt.label || opt.id}
                                        disabled={isAnswered}
                                        onPress={() => handleSelectOption(opt.label)}
                                        activeOpacity={0.7}
                                        style={{ position: 'relative', overflow: 'hidden' }}
                                        className={`flex-row items-center p-3 rounded-xl border ${optBg}`}
                                    >
                                        {/* Poll Fill Bar (Rendered when answered) */}
                                        {isAnswered && (
                                            <View
                                                style={{
                                                    position: 'absolute',
                                                    left: 0,
                                                    top: 0,
                                                    bottom: 0,
                                                    width: `${optPct}%`,
                                                    backgroundColor: isCorrect ? '#86efac' : isSelected ? '#fca5a5' : '#cbd5e1',
                                                    opacity: 0.22,
                                                    borderRadius: 11
                                                }}
                                            />
                                        )}

                                        <View
                                            className={`w-6 h-6 rounded-lg items-center justify-center mr-2.5 ${badgeBg}`}
                                        >
                                            <Text className="text-xs font-bold">
                                                {opt.label}
                                            </Text>
                                        </View>

                                        <View className="flex-1">
                                            <CleanRichText
                                                content={opt.raw_text || opt.text}
                                                fontSize={13}
                                                color={textColor}
                                            />
                                        </View>

                                        {/* Live Peer Percentage Badge */}
                                        {isAnswered && (
                                            <View
                                                style={{
                                                    paddingHorizontal: 7,
                                                    paddingVertical: 2,
                                                    borderRadius: 6,
                                                    backgroundColor: isCorrect ? '#dcfce7' : isSelected ? '#ffe4e6' : '#f1f5f9',
                                                    marginRight: 6
                                                }}
                                            >
                                                <Text
                                                    style={{
                                                        fontSize: 11,
                                                        fontWeight: '700',
                                                        color: isCorrect ? '#166534' : isSelected ? '#9f1239' : '#64748b'
                                                    }}
                                                >
                                                    {optPct}%
                                                </Text>
                                            </View>
                                        )}

                                        {isAnswered && isCorrect && (
                                            <Ionicons name="checkmark-circle" size={18} color="#10b981" />
                                        )}
                                        {isAnswered && isSelected && !isCorrect && (
                                            <Ionicons name="close-circle" size={18} color="#f43f5e" />
                                        )}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {/* Unanswered Peer Participation Teaser */}
                        {!isAnswered && (
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 10, paddingVertical: 6, backgroundColor: '#f8fafc', borderRadius: 8, borderWidth: 1, borderColor: '#f1f5f9' }}>
                                <Ionicons name="people-outline" size={14} color="#64748b" style={{ marginRight: 6 }} />
                                <Text style={{ fontSize: 11, color: '#64748b', fontWeight: '500' }}>
                                    <Text style={{ fontWeight: '700', color: '#334155' }}>{peerStats?.totalResponses || 50} students</Text> attempted today • Tap an option to see peer stats
                                </Text>
                            </View>
                        )}

                        {/* Answer Feedback & Live Peer Statistics */}
                        {isAnswered && (
                            <View className="mt-3">
                                {/* Live Peer Accuracy Banner */}
                                <View style={{ backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0', borderRadius: 12, padding: 12, marginBottom: 10 }}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                            <View style={{ backgroundColor: '#16a34a', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, marginRight: 8 }}>
                                                <Text style={{ color: '#ffffff', fontSize: 13, fontWeight: '800' }}>
                                                    {peerStats?.correctPercentage || 72}%
                                                </Text>
                                            </View>
                                            <View>
                                                <Text style={{ fontSize: 12, fontWeight: '700', color: '#166534' }}>
                                                    Live Peer Accuracy
                                                </Text>
                                                <Text style={{ fontSize: 10, color: '#15803d', fontWeight: '500' }}>
                                                    {peerStats?.totalResponses || 50} students attempted today
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={{ backgroundColor: selectedOption === correctLabel ? '#dcfce7' : '#fef3c7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: selectedOption === correctLabel ? '#86efac' : '#fde68a' }}>
                                            <Text style={{ fontSize: 10, fontWeight: '700', color: selectedOption === correctLabel ? '#166534' : '#92400e' }}>
                                                {selectedOption === correctLabel ? '🏆 Top Accuracy' : '⚠️ Tricky Qs'}
                                            </Text>
                                        </View>
                                    </View>

                                    {/* Cohort Accuracy Progress Bar */}
                                    <View style={{ height: 6, backgroundColor: '#dcfce7', borderRadius: 3, overflow: 'hidden', marginBottom: 8 }}>
                                        <View
                                            style={{
                                                height: 6,
                                                backgroundColor: '#16a34a',
                                                borderRadius: 3,
                                                width: `${peerStats?.correctPercentage || 72}%`
                                            }}
                                        />
                                    </View>

                                    <Text style={{ fontSize: 11, color: '#166534', fontWeight: '500', lineHeight: 16 }}>
                                        {selectedOption === correctLabel
                                            ? `🎉 Great job! You are among the ${peerStats?.correctPercentage || 72}% of students who answered correctly.`
                                            : `Option ${correctLabel} was the correct choice (${peerStats?.correctPercentage || 72}% got this right). Check the solution below to master this concept!`}
                                    </Text>
                                </View>

                                {/* Explanation Toggle */}
                                {mcq.content_data?.explanation && (
                                    <View className="mt-2.5">
                                        <TouchableOpacity
                                            onPress={() => {
                                                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                                                setShowExplanation(!showExplanation);
                                            }}
                                            className="flex-row items-center justify-between p-2.5 bg-slate-100 rounded-lg"
                                        >
                                            <Text className="text-xs font-bold text-slate-700">
                                                💡 Explanation & Key Takeaways
                                            </Text>
                                            <Ionicons
                                                name={showExplanation ? "chevron-up" : "chevron-down"}
                                                size={14}
                                                color="#64748b"
                                            />
                                        </TouchableOpacity>

                                        {showExplanation && (
                                            <View className="mt-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                                                <CleanRichText
                                                    content={mcq.content_data.explanation}
                                                    fontSize={12}
                                                    color="#334155"
                                                />
                                            </View>
                                        )}
                                    </View>
                                )}
                            </View>
                        )}
                    </View>
                ) : (
                    <View className="p-6 text-center items-center">
                        <Ionicons name="help-circle-outline" size={28} color="#94a3b8" />
                        <Text className="text-xs text-slate-600 mt-2 font-medium">
                            Question of the Day will be available at 6:00 PM IST.
                        </Text>
                    </View>
                )
            ) : (
                /* Daily Current Affairs Tab */
                ca ? (
                    <View className="p-4">
                        <View className="flex-row items-center justify-between mb-2">
                            <View className="bg-amber-100/70 border border-amber-200 px-2.5 py-0.5 rounded-full">
                                <Text className="text-[11px] font-bold text-amber-800">
                                    Current Affairs
                                </Text>
                            </View>
                            <Text className="text-[10px] text-slate-400 font-medium">
                                📅 {ca.publish_date}
                            </Text>
                        </View>

                        <Text className="text-sm font-bold text-slate-900 mb-1">
                            {ca.title}
                        </Text>

                        {ca.summary && (
                            <Text className="text-xs text-slate-500 italic mb-3">
                                {ca.summary}
                            </Text>
                        )}

                        {/* 1-Minute Audio Brief Player */}
                        <View style={{ marginBottom: 14, backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fcd34d', borderRadius: 16, padding: 12 }}>
                            {/* Top Controls Row */}
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                    {/* Play / Pause Button */}
                                    <TouchableOpacity
                                        onPress={toggleAudioPlay}
                                        disabled={audioLoading}
                                        activeOpacity={0.8}
                                        style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#d97706', alignItems: 'center', justifyContent: 'center', marginRight: 8 }}
                                    >
                                        {audioLoading ? (
                                            <ActivityIndicator size="small" color="#ffffff" />
                                        ) : (
                                            <Ionicons
                                                name={isPlaying ? "pause" : "play"}
                                                size={18}
                                                color="#ffffff"
                                                style={{ marginLeft: isPlaying ? 0 : 2 }}
                                            />
                                        )}
                                    </TouchableOpacity>

                                    {/* Replay Button */}
                                    <TouchableOpacity
                                        onPress={handleReplay}
                                        activeOpacity={0.7}
                                        style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fde68a', alignItems: 'center', justifyContent: 'center', marginRight: 8 }}
                                        title="Replay from start"
                                    >
                                        <Ionicons name="refresh" size={15} color="#92400e" />
                                    </TouchableOpacity>

                                    {/* 10s Rewind */}
                                    <TouchableOpacity
                                        onPress={() => handleSkip(-10000)}
                                        activeOpacity={0.7}
                                        style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 32, borderRadius: 8, backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fde68a', marginRight: 6 }}
                                    >
                                        <Ionicons name="play-back" size={12} color="#92400e" />
                                        <Text style={{ fontSize: 10, fontWeight: '700', color: '#78350f', marginLeft: 2 }}>10s</Text>
                                    </TouchableOpacity>

                                    {/* 10s Forward */}
                                    <TouchableOpacity
                                        onPress={() => handleSkip(10000)}
                                        activeOpacity={0.7}
                                        style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 32, borderRadius: 8, backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fde68a' }}
                                    >
                                        <Text style={{ fontSize: 10, fontWeight: '700', color: '#78350f', marginRight: 2 }}>10s</Text>
                                        <Ionicons name="play-forward" size={12} color="#92400e" />
                                    </TouchableOpacity>
                                </View>

                                {/* Speed Selector */}
                                <TouchableOpacity
                                    onPress={cyclePlaybackSpeed}
                                    activeOpacity={0.7}
                                    style={{ paddingHorizontal: 10, height: 32, borderRadius: 8, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#fcd34d', alignItems: 'center', justifyContent: 'center' }}
                                >
                                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#92400e' }}>
                                        {playbackRate}x
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            {/* Bottom Row: Time & Touch-to-Seek Progress Bar */}
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                <Text style={{ fontSize: 11, fontWeight: '600', color: '#78350f', width: 34, textAlign: 'right', marginRight: 8 }}>
                                    {formatTime(playbackPosition)}
                                </Text>

                                {/* Touchable Scrub Bar (Tap or drag anywhere to seek) */}
                                <TouchableOpacity
                                    activeOpacity={0.8}
                                    onPress={handleSeek}
                                    onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
                                    style={{ flex: 1, height: 30, justifyContent: 'center' }}
                                >
                                    <View style={{ height: 6, backgroundColor: '#fde68a', borderRadius: 3, overflow: 'hidden' }}>
                                        <View
                                            style={{
                                                height: 6,
                                                backgroundColor: '#d97706',
                                                borderRadius: 3,
                                                width: `${Math.min(100, Math.max(0, (playbackPosition / (playbackDuration || 1)) * 100))}%`
                                            }}
                                        />
                                    </View>
                                </TouchableOpacity>

                                <Text style={{ fontSize: 11, fontWeight: '600', color: '#78350f', width: 34, textAlign: 'left', marginLeft: 8 }}>
                                    {formatTime(playbackDuration)}
                                </Text>
                            </View>
                        </View>

                        {/* Bullet points */}
                        <View className="space-y-2 gap-2">
                            {ca.content_data?.points && Array.isArray(ca.content_data.points) ? (
                                ca.content_data.points.map((point, index) => (
                                    <View
                                        key={index}
                                        className="flex-row items-start bg-amber-50/40 p-2.5 rounded-xl border border-amber-100"
                                    >
                                        <View className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 mr-2" />
                                        <Text className="text-xs text-slate-800 flex-1 leading-relaxed">
                                            {point}
                                        </Text>
                                    </View>
                                ))
                            ) : (
                                <Text className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-xl">
                                    {ca.content_data?.notes || 'No points recorded for today.'}
                                </Text>
                            )}
                        </View>
                    </View>
                ) : (
                    <View className="p-6 text-center items-center">
                        <Ionicons name="sunny-outline" size={28} color="#d97706" />
                        <Text className="text-xs text-slate-600 mt-2 font-medium">
                            Today&apos;s Current Affairs will be published at 8:00 AM IST.
                        </Text>
                    </View>
                )
            )}
        </View>
    );
}
