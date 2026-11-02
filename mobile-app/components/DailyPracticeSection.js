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
    
    // MCQ interaction state
    const [selectedOption, setSelectedOption] = useState(null); // label string e.g. 'B'
    const [showExplanation, setShowExplanation] = useState(false);
    const [isAnswered, setIsAnswered] = useState(false);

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

    const fetchTodayContent = async () => {
        try {
            setLoading(true);
            const todayStr = getTodayIST();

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

                // Check saved answer
                if (todayMcq?.id) {
                    const storageKey = `@daily_mcq_ans_${todayMcq.id}_${todayMcq.publish_date}`;
                    const savedAns = await AsyncStorage.getItem(storageKey);
                    if (savedAns) {
                        setSelectedOption(savedAns);
                        setIsAnswered(true);
                        setShowExplanation(true);
                    }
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

        if (dailyData.daily_mcq?.id) {
            const storageKey = `@daily_mcq_ans_${dailyData.daily_mcq.id}_${dailyData.daily_mcq.publish_date}`;
            await AsyncStorage.setItem(storageKey, optionLabel);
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
                                        className={`flex-row items-center p-3 rounded-xl border ${optBg}`}
                                    >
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

                        {/* Answer Feedback Banner */}
                        {isAnswered && (
                            <View className="mt-3">
                                {selectedOption === correctLabel ? (
                                    <View className="flex-row items-center bg-emerald-100/70 p-2.5 rounded-xl gap-2">
                                        <Ionicons name="sparkles" size={16} color="#047857" />
                                        <Text className="text-xs font-bold text-emerald-900 flex-1">
                                            🎉 Correct! Great job preparing today.
                                        </Text>
                                    </View>
                                ) : (
                                    <View className="flex-row items-center bg-amber-50 p-2.5 rounded-xl gap-2 border border-amber-200">
                                        <Ionicons name="alert-circle" size={16} color="#b45309" />
                                        <Text className="text-xs font-medium text-amber-900 flex-1">
                                            Correct answer is option <Text className="font-bold">{correctLabel}</Text>. Review the solution below!
                                        </Text>
                                    </View>
                                )}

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
