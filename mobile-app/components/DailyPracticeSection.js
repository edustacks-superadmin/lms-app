import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    ActivityIndicator,
    LayoutAnimation,
    Platform,
    UIManager,
    ScrollView,
    Modal,
    Alert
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

function getPast7DaysList(todayStr) {
    const list = [];
    const baseDate = new Date(todayStr);
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    for (let i = 0; i < 7; i++) {
        const d = new Date(baseDate);
        d.setDate(baseDate.getDate() - i);
        const iso = d.toISOString().split('T')[0];
        let label = '';
        if (i === 0) label = 'Today';
        else if (i === 1) label = 'Yesterday';
        else label = `${d.getDate()} ${monthNames[d.getMonth()]}`;

        list.push({ date: iso, label });
    }
    return list;
}

function CleanRichText({ content, fontSize = 13, isBold = false, color = '#1e293b', isOption = false, align = 'left' }) {
    if (!content) return null;
    return (
        <MathWebView
            content={content}
            fontSize={fontSize}
            isQuestion={isBold}
            isOption={isOption}
            align={align}
            fontWeight={isBold ? 700 : 400}
            color={color}
        />
    );
}

/**
 * Mobile-friendly bilingual option renderer:
 * Primary English line + clean Tamil subtitle below
 */
function BilingualOptionText({ text, rawText, textColor = '#1e293b', isCorrect = false }) {
    const content = rawText || text || '';
    const plain = stripHtml(content);

    // Only split bilingual option if it is not inside LaTeX formula / math
    if (plain.includes(' / ') && !content.includes('\\') && !content.includes('$')) {
        const parts = plain.split(' / ');
        const english = parts[0].trim();
        const tamil = parts.slice(1).join(' / ').trim();

        return (
            <View style={{ flex: 1, paddingVertical: 1 }}>
                <CleanRichText content={english} fontSize={13} isBold={false} color={textColor} isOption={true} align="left" />
                <CleanRichText content={tamil} fontSize={11} color={isCorrect ? '#047857' : '#64748b'} isOption={true} align="left" />
            </View>
        );
    }

    return (
        <View style={{ flex: 1 }}>
            <CleanRichText content={content} fontSize={13} color={textColor} isOption={true} align="left" />
        </View>
    );
}

/**
 * Split English explanation and highlighted Tamil key takeaways.
 * Ensures LaTeX formulas and derivations are fully rendered via MathWebView.
 */
function ExplanationBox({ content = '' }) {
    if (!content) return null;

    const marker = content.includes('Key takeaways in Tamil:')
        ? 'Key takeaways in Tamil:'
        : content.includes('முக்கியமான குறிப்புகள்:')
            ? 'முக்கியமான குறிப்புகள்:'
            : null;

    if (marker) {
        const splitIdx = content.indexOf(marker);
        const englishPart = content.substring(0, splitIdx).trim();
        const tamilPart = content.substring(splitIdx + marker.length).trim();

        return (
            <View>
                {englishPart.length > 0 && (
                    <View style={{ marginBottom: 8 }}>
                        <MathWebView
                            content={englishPart}
                            fontSize={12.5}
                            style={{ minHeight: 24, backgroundColor: 'transparent' }}
                        />
                    </View>
                )}
                {tamilPart.length > 0 && (
                    <View style={{ backgroundColor: '#ecfdf5', borderRadius: 8, padding: 10, borderWidth: 1, borderColor: '#a7f3d0' }}>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#065f46', marginBottom: 3 }}>
                            🇮🇳 தமிழ் முக்கியக் குறிப்புகள்:
                        </Text>
                        <Text style={{ fontSize: 11.5, color: '#047857', lineHeight: 17 }}>
                            {stripHtml(tamilPart)}
                        </Text>
                    </View>
                )}
            </View>
        );
    }

    return (
        <MathWebView
            content={content}
            fontSize={12.5}
            style={{ minHeight: 24, backgroundColor: 'transparent' }}
        />
    );
}

export default function DailyPracticeSection({ initialTab = 'mcq', onLoaded }) {
    const todayStr = getTodayIST();
    const past7Days = getPast7DaysList(todayStr);

    const [activeTab, setActiveTab] = useState(initialTab); // 'mcq' | 'current_affairs'
    const [selectedDate, setSelectedDate] = useState(todayStr);
    const [loading, setLoading] = useState(true);
    const [allItems, setAllItems] = useState([]);
    const [dailyData, setDailyData] = useState({ current_affairs: null, daily_mcq: null });
    const [memberId, setMemberId] = useState(null);
    
    // MCQ interaction & peer stats state
    const [selectedOption, setSelectedOption] = useState(null);
    const [showExplanation, setShowExplanation] = useState(false);
    const [isAnswered, setIsAnswered] = useState(false);
    const [peerStats, setPeerStats] = useState(null);

    // P1: Daily Streak Counter
    const [streak, setStreak] = useState({ current: 0, activeToday: false });

    // P2: Bookmarks
    const [isBookmarked, setIsBookmarked] = useState(false);
    const [showBookmarksModal, setShowBookmarksModal] = useState(false);
    const [savedBookmarks, setSavedBookmarks] = useState([]);
    const [loadingBookmarks, setLoadingBookmarks] = useState(false);

    // P4: Auto-Collapse
    const [isCollapsed, setIsCollapsed] = useState(false);

    // Audio player state
    const soundRef = useRef(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [audioLoading, setAudioLoading] = useState(false);
    const [playbackPosition, setPlaybackPosition] = useState(0);
    const [playbackDuration, setPlaybackDuration] = useState(1);
    const [playbackRate, setPlaybackRate] = useState(1.0);
    const [barWidth, setBarWidth] = useState(200);

    useEffect(() => {
        fetchAllContent();
        return () => {
            if (soundRef.current) {
                soundRef.current.unloadAsync().catch(() => {});
            }
        };
    }, []);

    useEffect(() => {
        if (allItems.length > 0) {
            updateContentForDate(selectedDate, allItems, memberId);
        }
    }, [selectedDate, allItems, memberId]);

    const fetchPeerStats = async (contentId, mid, publishDate = null) => {
        try {
            const url = getApiUrl(`/api/daily-content/stats?contentId=${contentId}${mid ? `&memberId=${mid}` : ''}`);
            const res = await fetch(url);
            const data = await res.json();
            if (data.success) {
                setPeerStats(data);
                if (data.streak) setStreak(data.streak);
                if (data.isBookmarked !== undefined) setIsBookmarked(data.isBookmarked);
                if (data.userResponse?.selectedOption) {
                    setSelectedOption(data.userResponse.selectedOption);
                    setIsAnswered(true);
                    setShowExplanation(true);
                } else if (mid && data.userResponse === null) {
                    // Server has no recorded response (e.g. database was cleared by admin)
                    // Sync phone with database: reset question to unanswered & clear device cache
                    setSelectedOption(null);
                    setIsAnswered(false);
                    setShowExplanation(false);
                    const targetDate = publishDate || selectedDate;
                    AsyncStorage.removeItem(`@daily_mcq_ans_${contentId}_${targetDate}`).catch(() => {});
                }
            }
        } catch (err) {
            console.log('[DailyPracticeSection] Peer stats fetch error:', err?.message);
        }
    };

    const fetchAllContent = async () => {
        try {
            setLoading(true);

            let currentMemberId = null;
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                    let { data: m } = await supabase
                        .from('members')
                        .select('id')
                        .eq('auth_user_id', user.id)
                        .maybeSingle();

                    if (!m && user.email) {
                        const { data: emailMember } = await supabase
                            .from('members')
                            .select('id')
                            .ilike('email', user.email.trim())
                            .maybeSingle();
                        m = emailMember;
                    }

                    if (m?.id) {
                        currentMemberId = m.id;
                        setMemberId(m.id);
                    }
                }
            } catch (mErr) {
                console.log('[DailyPracticeSection] Member fetch error:', mErr?.message);
            }

            let items = null;
            try {
                const { data, error } = await supabase
                    .from('daily_scheduled_content')
                    .select('*')
                    .eq('institute_id', ORG_CONFIG.id || 10)
                    .lte('publish_date', todayStr)
                    .order('publish_date', { ascending: false })
                    .limit(20);

                if (!error && data && data.length > 0) {
                    items = data;
                }
            } catch (sbErr) {
                console.log('[DailyPracticeSection] Supabase query error:', sbErr);
            }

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
                    console.log('[DailyPracticeSection] API fallback error:', apiErr);
                }
            }

            if (items && items.length > 0) {
                setAllItems(items);
                updateContentForDate(todayStr, items, currentMemberId);
            }
        } catch (err) {
            console.log('[DailyPracticeSection] General error:', err?.message);
        } finally {
            setLoading(false);
        }
    };

    const updateContentForDate = async (targetDate, items, mid) => {
        const dayMcq = items.find(i => i.type === 'daily_mcq' && i.publish_date === targetDate) 
            || (targetDate === todayStr ? items.find(i => i.type === 'daily_mcq' && i.publish_date <= todayStr) : null);

        const dayCa = items.find(i => i.type === 'current_affairs' && i.publish_date === targetDate)
            || (targetDate === todayStr ? items.find(i => i.type === 'current_affairs' && i.publish_date <= todayStr) : null);

        setDailyData({
            current_affairs: dayCa || null,
            daily_mcq: dayMcq || null
        });

        setSelectedOption(null);
        setIsAnswered(false);
        setShowExplanation(false);
        setIsBookmarked(false);

        if (dayMcq?.id) {
            const storageKey = `@daily_mcq_ans_${dayMcq.id}_${dayMcq.publish_date}`;
            const savedAns = await AsyncStorage.getItem(storageKey);
            if (savedAns) {
                setSelectedOption(savedAns);
                setIsAnswered(true);
                setShowExplanation(true);
            }

            fetchPeerStats(dayMcq.id, mid, dayMcq.publish_date);
        }

        if (onLoaded && targetDate === todayStr) {
            onLoaded({ current_affairs: dayCa, daily_mcq: dayMcq });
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

        const storageKey = `@daily_mcq_ans_${mcq.id}_${mcq.publish_date}`;
        await AsyncStorage.setItem(storageKey, optionLabel);

        const correctLabel = mcq.content_data?.answer || 
            (mcq.content_data?.options?.find(o => o.is_correct)?.label) || 'B';
        const isCorrect = optionLabel === correctLabel;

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

        setStreak(prev => ({
            current: Math.max(1, (prev?.current || 0) + (prev?.activeToday ? 0 : 1)),
            activeToday: true
        }));

        try {
            let activeMemberId = memberId;
            if (!activeMemberId) {
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                    let { data: m } = await supabase
                        .from('members')
                        .select('id')
                        .eq('auth_user_id', user.id)
                        .maybeSingle();
                    if (!m && user.email) {
                        const { data: emailM } = await supabase
                            .from('members')
                            .select('id')
                            .ilike('email', user.email.trim())
                            .maybeSingle();
                        m = emailM;
                    }
                    if (m?.id) {
                        activeMemberId = m.id;
                        setMemberId(m.id);
                    }
                }
            }

            const res = await fetch(getApiUrl('/api/daily-content/stats'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contentId: mcq.id,
                    instituteId: ORG_CONFIG.id || 10,
                    memberId: activeMemberId,
                    publishDate: mcq.publish_date,
                    selectedOption: optionLabel,
                    isCorrect: isCorrect
                })
            });
            const json = await res.json();
            if (json.success) {
                setPeerStats(json);
                if (json.streak) setStreak(json.streak);
            }
        } catch (apiErr) {
            console.log('[DailyPracticeSection] Post answer error:', apiErr?.message);
        }
    };

    const handleToggleBookmark = async () => {
        const currentItem = activeTab === 'mcq' ? dailyData.daily_mcq : dailyData.current_affairs;
        if (!currentItem?.id) return;

        let activeMemberId = memberId;
        if (!activeMemberId) {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                    let { data: m } = await supabase
                        .from('members')
                        .select('id')
                        .eq('auth_user_id', user.id)
                        .maybeSingle();
                    if (!m && user.email) {
                        const { data: emailM } = await supabase
                            .from('members')
                            .select('id')
                            .ilike('email', user.email.trim())
                            .maybeSingle();
                        m = emailM;
                    }
                    if (m?.id) {
                        activeMemberId = m.id;
                        setMemberId(m.id);
                    }
                }
            } catch (err) {}
        }
        if (!activeMemberId) return;

        const nextState = !isBookmarked;
        setIsBookmarked(nextState);

        try {
            const res = await fetch(getApiUrl('/api/daily-content/bookmark'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contentId: currentItem.id,
                    memberId: activeMemberId,
                    instituteId: ORG_CONFIG.id || 10,
                    action: nextState ? 'add' : 'remove'
                })
            });
            const data = await res.json();
            if (data.success) {
                setIsBookmarked(data.isBookmarked);
            }
        } catch (err) {
            console.log('[DailyPracticeSection] Bookmark error:', err);
        }
    };

    const openBookmarksModal = async () => {
        setShowBookmarksModal(true);
        setLoadingBookmarks(true);
        try {
            const res = await fetch(getApiUrl(`/api/daily-content/bookmark?memberId=${memberId || ''}&instituteId=${ORG_CONFIG.id || 10}`));
            const data = await res.json();
            if (data.success) {
                setSavedBookmarks(data.bookmarks || []);
            }
        } catch (err) {
            console.log('[DailyPracticeSection] Fetch bookmarks error:', err);
        } finally {
            setLoadingBookmarks(false);
        }
    };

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

            const audioUrl = getApiUrl(`/api/daily-content/audio?id=${ca.id}`);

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
    const peerAccuracy = peerStats?.correctPercentage || 72;

    // P4: If answered and collapsed, show sleek mini ribbon
    if (isCollapsed && isAnswered) {
        return (
            <View style={{ maxWidth: 720, width: '100%', alignSelf: 'center', paddingHorizontal: 16, marginBottom: 12 }}>
                <View className="bg-white rounded-2xl border border-emerald-200/80 shadow-sm overflow-hidden">
                    <TouchableOpacity
                        onPress={() => {
                            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                            setIsCollapsed(false);
                        }}
                        activeOpacity={0.8}
                        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 11, backgroundColor: '#f0fdf4' }}
                    >
                        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
                            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#16a34a', alignItems: 'center', justifyContent: 'center', marginRight: 8 }}>
                                <Ionicons name="checkmark" size={14} color="#ffffff" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={{ fontSize: 12, fontWeight: '700', color: '#166534' }} numberOfLines={1}>
                                    Today's Challenge Solved!
                                </Text>
                                <Text style={{ fontSize: 10, color: '#15803d', fontWeight: '500' }}>
                                    Peer Accuracy: {peerAccuracy}% • Tap to review
                                </Text>
                            </View>
                        </View>

                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <View style={{ backgroundColor: '#fff7ed', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, borderWidth: 1, borderColor: '#fdba74' }}>
                                <Text style={{ fontSize: 10, fontWeight: '800', color: '#c2410c' }}>
                                    🔥 {streak.current > 0 ? `${streak.current}d` : '1d'}
                                </Text>
                            </View>
                            <Ionicons name="chevron-down" size={15} color="#166534" />
                        </View>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    return (
        <View style={{ maxWidth: 720, width: '100%', alignSelf: 'center', paddingHorizontal: 16, marginBottom: 14 }}>
            <View className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                {/* 1. Unified Smart Header: Segmented Toggle + Streak + Bookmark */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 10, paddingBottom: 6 }}>
                    {/* Left: Compact Segmented Switcher */}
                    <View style={{ flexDirection: 'row', backgroundColor: '#f1f5f9', borderRadius: 10, padding: 2.5, borderWidth: 1, borderColor: '#e2e8f0' }}>
                        <TouchableOpacity
                            onPress={() => {
                                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                                setActiveTab('mcq');
                            }}
                            activeOpacity={0.7}
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                paddingHorizontal: 9,
                                paddingVertical: 4.5,
                                borderRadius: 8,
                                backgroundColor: activeTab === 'mcq' ? '#ffffff' : 'transparent',
                                shadowColor: '#000',
                                shadowOpacity: activeTab === 'mcq' ? 0.05 : 0,
                                shadowRadius: 2,
                                elevation: activeTab === 'mcq' ? 1 : 0
                            }}
                        >
                            <Ionicons name="help-circle" size={12} color={activeTab === 'mcq' ? '#4f46e5' : '#64748b'} style={{ marginRight: 3 }} />
                            <Text style={{ fontSize: 11, fontWeight: '700', color: activeTab === 'mcq' ? '#312e81' : '#64748b' }}>
                                MCQ
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => {
                                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                                setActiveTab('current_affairs');
                            }}
                            activeOpacity={0.7}
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                paddingHorizontal: 9,
                                paddingVertical: 4.5,
                                borderRadius: 8,
                                backgroundColor: activeTab === 'current_affairs' ? '#ffffff' : 'transparent',
                                shadowColor: '#000',
                                shadowOpacity: activeTab === 'current_affairs' ? 0.05 : 0,
                                shadowRadius: 2,
                                elevation: activeTab === 'current_affairs' ? 1 : 0
                            }}
                        >
                            <Ionicons name="newspaper" size={12} color={activeTab === 'current_affairs' ? '#d97706' : '#64748b'} style={{ marginRight: 3 }} />
                            <Text style={{ fontSize: 11, fontWeight: '700', color: activeTab === 'current_affairs' ? '#78350f' : '#64748b' }}>
                                News
                            </Text>
                        </TouchableOpacity>
                    </View>

                    {/* Right: Streak & Bookmarks Controls */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {/* Streak Badge */}
                        <TouchableOpacity
                            onPress={() => Alert.alert(
                                '🔥 Study Streak',
                                `You're on a ${streak.current || 1}-day active streak!\n\nConsistency is the #1 secret to cracking competitive exams. Solve daily to keep your flame burning.`
                            )}
                            activeOpacity={0.7}
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                backgroundColor: streak.activeToday ? '#fff7ed' : '#f8fafc',
                                borderWidth: 1,
                                borderColor: streak.activeToday ? '#fdba74' : '#e2e8f0',
                                paddingHorizontal: 7,
                                paddingVertical: 3,
                                borderRadius: 10
                            }}
                        >
                            <Text style={{ fontSize: 10, fontWeight: '800', color: streak.activeToday ? '#c2410c' : '#64748b' }}>
                                🔥 {streak.current > 0 ? `${streak.current}d` : '0d'}
                            </Text>
                        </TouchableOpacity>

                        {/* Open Saved Notes Modal */}
                        <TouchableOpacity
                            onPress={openBookmarksModal}
                            activeOpacity={0.7}
                            style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' }}
                            title="Saved Notes"
                        >
                            <Ionicons name="folder-outline" size={13} color="#475569" />
                        </TouchableOpacity>

                        {/* Toggle Current Item Bookmark */}
                        <TouchableOpacity
                            onPress={handleToggleBookmark}
                            activeOpacity={0.7}
                            style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: isBookmarked ? '#fef3c7' : '#f1f5f9', alignItems: 'center', justifyContent: 'center' }}
                        >
                            <Ionicons
                                name={isBookmarked ? "bookmark" : "bookmark-outline"}
                                size={13}
                                color={isBookmarked ? "#d97706" : "#64748b"}
                            />
                        </TouchableOpacity>

                        {/* Collapse Chevron (visible when answered) */}
                        {isAnswered && (
                            <TouchableOpacity
                                onPress={() => {
                                    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                                    setIsCollapsed(true);
                                }}
                                activeOpacity={0.7}
                                style={{ padding: 4 }}
                            >
                                <Ionicons name="chevron-up" size={15} color="#94a3b8" />
                            </TouchableOpacity>
                        )}
                    </View>
                </View>

                {/* 2. Compact Past 7 Days Strip */}
                <View style={{ borderBottomWidth: 1, borderColor: '#f1f5f9', paddingBottom: 6 }}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 5 }}>
                        {past7Days.map((d) => {
                            const isSelected = selectedDate === d.date;
                            return (
                                <TouchableOpacity
                                    key={d.date}
                                    onPress={() => {
                                        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                                        setSelectedDate(d.date);
                                    }}
                                    activeOpacity={0.7}
                                    style={{
                                        paddingHorizontal: 9,
                                        paddingVertical: 3.5,
                                        borderRadius: 8,
                                        backgroundColor: isSelected ? '#4f46e5' : '#f8fafc',
                                        borderWidth: 1,
                                        borderColor: isSelected ? '#4338ca' : '#e2e8f0'
                                    }}
                                >
                                    <Text
                                        style={{
                                            fontSize: 10,
                                            fontWeight: isSelected ? '700' : '600',
                                            color: isSelected ? '#ffffff' : '#64748b'
                                        }}
                                    >
                                        {d.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>
                </View>

                {loading ? (
                    <View className="py-8 items-center justify-center">
                        <ActivityIndicator size="small" color="#4f46e5" />
                        <Text className="text-xs text-slate-400 mt-2 font-medium">Loading daily practice...</Text>
                    </View>
                ) : activeTab === 'mcq' ? (
                    /* Question of the Day Tab */
                    mcq ? (
                        <View className="p-3.5">
                            {/* Eyebrow Meta Tag */}
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                <Text
                                    numberOfLines={1}
                                    style={{ flex: 1, marginRight: 8, fontSize: 10, fontWeight: '800', color: '#6366f1', letterSpacing: 0.6, textTransform: 'uppercase' }}
                                >
                                    {mcq.content_data?.subject_name || 'GENERAL PRACTICE'}
                                </Text>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                    <View style={{ backgroundColor: '#f1f5f9', paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 6, borderWidth: 1, borderColor: '#e2e8f0' }}>
                                        <Text style={{ fontSize: 10, fontWeight: '700', color: '#475569' }}>
                                            ID: #{mcq.content_data?.question_id || mcq.id}
                                        </Text>
                                    </View>
                                    <Text style={{ fontSize: 10, color: '#94a3b8', fontWeight: '500' }}>
                                        📅 {mcq.publish_date}
                                    </Text>
                                </View>
                            </View>

                            {/* Question Text */}
                            <View className="mb-2.5">
                                <CleanRichText
                                    content={mcq.content_data?.question_text || mcq.title}
                                    fontSize={13}
                                    isBold={true}
                                    color="#0f172a"
                                />
                            </View>

                            {/* Options List with Stacked Bilingual Layout */}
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
                                            className={`flex-row items-center p-2.5 rounded-xl border ${optBg}`}
                                        >
                                            {/* Soft Poll Fill Bar */}
                                            {isAnswered && (
                                                <View
                                                    style={{
                                                        position: 'absolute',
                                                        left: 0,
                                                        top: 0,
                                                        bottom: 0,
                                                        width: `${optPct}%`,
                                                        backgroundColor: isCorrect ? '#86efac' : isSelected ? '#fca5a5' : '#cbd5e1',
                                                        opacity: 0.16,
                                                        borderRadius: 11
                                                    }}
                                                />
                                            )}

                                            <View
                                                className={`w-6 h-6 rounded-lg items-center justify-center mr-2.5 ${badgeBg}`}
                                            >
                                                <Text style={{ fontSize: 11, fontWeight: '700' }}>
                                                    {opt.label}
                                                </Text>
                                            </View>

                                            {/* Mobile-friendly bilingual option text */}
                                            <BilingualOptionText
                                                text={opt.text}
                                                rawText={opt.raw_text}
                                                textColor={textColor}
                                                isCorrect={isAnswered && isCorrect}
                                            />

                                            {/* Tabular Percentage Badge */}
                                            {isAnswered && (
                                                <View
                                                    style={{
                                                        width: 38,
                                                        alignItems: 'center',
                                                        paddingVertical: 2,
                                                        borderRadius: 6,
                                                        backgroundColor: isCorrect ? '#dcfce7' : isSelected ? '#ffe4e6' : '#f1f5f9',
                                                        marginLeft: 6,
                                                        marginRight: 6
                                                    }}
                                                >
                                                    <Text
                                                        style={{
                                                            fontSize: 10,
                                                            fontWeight: '800',
                                                            color: isCorrect ? '#166534' : isSelected ? '#9f1239' : '#64748b'
                                                        }}
                                                    >
                                                        {optPct}%
                                                    </Text>
                                                </View>
                                            )}

                                            {isAnswered && isCorrect && (
                                                <Ionicons name="checkmark-circle" size={17} color="#10b981" />
                                            )}
                                            {isAnswered && isSelected && !isCorrect && (
                                                <Ionicons name="close-circle" size={17} color="#f43f5e" />
                                            )}
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            {/* Unanswered Peer Participation Teaser */}
                            {!isAnswered && (
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 8, paddingVertical: 5, backgroundColor: '#f8fafc', borderRadius: 8, borderWidth: 1, borderColor: '#f1f5f9' }}>
                                    <Ionicons name="people-outline" size={13} color="#64748b" style={{ marginRight: 5 }} />
                                    <Text style={{ fontSize: 11, color: '#64748b', fontWeight: '500' }}>
                                        <Text style={{ fontWeight: '700', color: '#334155' }}>{peerStats?.totalResponses || 50} students</Text> solved today • Tap to see breakdown
                                    </Text>
                                </View>
                            )}

                            {/* Answer Feedback & Live Peer Statistics */}
                            {isAnswered && (
                                <View className="mt-2.5">
                                    {/* Consolidated Performance Card */}
                                    <View style={{ backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0', borderRadius: 12, padding: 10, marginBottom: 8 }}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                <View style={{ backgroundColor: '#16a34a', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, marginRight: 6 }}>
                                                    <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '800' }}>
                                                        {peerAccuracy}%
                                                    </Text>
                                                </View>
                                                <Text style={{ fontSize: 11, fontWeight: '700', color: '#166534' }}>
                                                    Peer Accuracy • {peerStats?.totalResponses || 50} Solved
                                                </Text>
                                            </View>

                                            <View style={{
                                                backgroundColor: peerAccuracy >= 65 ? '#dcfce7' : peerAccuracy >= 40 ? '#fef3c7' : '#fee2e2',
                                                paddingHorizontal: 7,
                                                paddingVertical: 2,
                                                borderRadius: 6,
                                                borderWidth: 1,
                                                borderColor: peerAccuracy >= 65 ? '#86efac' : peerAccuracy >= 40 ? '#fde68a' : '#fca5a5'
                                            }}>
                                                <Text style={{
                                                    fontSize: 10,
                                                    fontWeight: '700',
                                                    color: peerAccuracy >= 65 ? '#166534' : peerAccuracy >= 40 ? '#92400e' : '#991b1b'
                                                }}>
                                                    {peerAccuracy >= 65 ? '🏆 High Yield' : peerAccuracy >= 40 ? '⚖️ Moderate' : '⚠️ Tricky Qs'}
                                                </Text>
                                            </View>
                                        </View>

                                        {/* Accuracy Progress Bar */}
                                        <View style={{ height: 5, backgroundColor: '#dcfce7', borderRadius: 2.5, overflow: 'hidden', marginBottom: 6 }}>
                                            <View
                                                style={{
                                                    height: 5,
                                                    backgroundColor: '#16a34a',
                                                    borderRadius: 2.5,
                                                    width: `${peerAccuracy}%`
                                                }}
                                            />
                                        </View>

                                        <Text style={{ fontSize: 11, color: '#166534', fontWeight: '500', lineHeight: 15 }}>
                                            {selectedOption === correctLabel
                                                ? `🎉 Great job! You are in the top ${peerAccuracy}% of aspirants today.`
                                                : `Option ${correctLabel} was the correct choice (${peerAccuracy}% got this right). Review key takeaways below.`}
                                        </Text>
                                    </View>

                                    {/* Explanation Accordion */}
                                    {mcq.content_data?.explanation && (
                                        <View>
                                            <TouchableOpacity
                                                onPress={() => {
                                                    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                                                    setShowExplanation(!showExplanation);
                                                }}
                                                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 8, backgroundColor: '#f1f5f9', borderRadius: 8 }}
                                            >
                                                <Text style={{ fontSize: 11, fontWeight: '700', color: '#334155' }}>
                                                    💡 Solution & Bilingual Takeaways
                                                </Text>
                                                <Ionicons
                                                    name={showExplanation ? "chevron-up" : "chevron-down"}
                                                    size={13}
                                                    color="#64748b"
                                                />
                                            </TouchableOpacity>

                                            {showExplanation && (
                                                <View style={{ marginTop: 6, padding: 10, backgroundColor: '#f8fafc', borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0' }}>
                                                    <ExplanationBox content={mcq.content_data.explanation} />
                                                </View>
                                            )}
                                        </View>
                                    )}
                                </View>
                            )}
                        </View>
                    ) : (
                        <View className="p-6 text-center items-center">
                            <Ionicons name="help-circle-outline" size={26} color="#94a3b8" />
                            <Text className="text-xs text-slate-500 mt-2 font-medium">
                                No question scheduled for this date.
                            </Text>
                        </View>
                    )
                ) : (
                    /* Daily Current Affairs Tab */
                    ca ? (
                        <View className="p-3.5">
                            {/* Eyebrow Meta Tag */}
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
                                <Text style={{ fontSize: 10, fontWeight: '800', color: '#d97706', letterSpacing: 0.6, textTransform: 'uppercase' }}>
                                    CURRENT AFFAIRS BRIEF
                                </Text>
                                <Text style={{ fontSize: 10, color: '#94a3b8', fontWeight: '500' }}>
                                    📅 {ca.publish_date}
                                </Text>
                            </View>

                            <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a', marginBottom: 2 }}>
                                {ca.title}
                            </Text>

                            {ca.summary && (
                                <Text style={{ fontSize: 11, color: '#64748b', fontStyle: 'italic', marginBottom: 8 }}>
                                    {ca.summary}
                                </Text>
                            )}

                            {/* Modern Podcast Mini-Player */}
                            <View style={{ marginBottom: 12, backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fcd34d', borderRadius: 14, padding: 10 }}>
                                {/* Main Row: Play button + Title + Speed */}
                                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                                    <TouchableOpacity
                                        onPress={toggleAudioPlay}
                                        disabled={audioLoading}
                                        activeOpacity={0.8}
                                        style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#d97706', alignItems: 'center', justifyContent: 'center', marginRight: 10 }}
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

                                    <View style={{ flex: 1, marginRight: 6 }}>
                                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#78350f' }} numberOfLines={1}>
                                            1-Minute Daily Audio Brief
                                        </Text>
                                        <Text style={{ fontSize: 10, color: '#92400e', marginTop: 1 }}>
                                            Studio Voice • Indian English News
                                        </Text>
                                    </View>

                                    {/* Speed Selector */}
                                    <TouchableOpacity
                                        onPress={cyclePlaybackSpeed}
                                        activeOpacity={0.7}
                                        style={{ paddingHorizontal: 8, height: 26, borderRadius: 6, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#fcd34d', alignItems: 'center', justifyContent: 'center' }}
                                    >
                                        <Text style={{ fontSize: 10, fontWeight: '700', color: '#92400e' }}>
                                            {playbackRate}x
                                        </Text>
                                    </TouchableOpacity>
                                </View>

                                {/* Scrub Bar Row */}
                                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                                    <Text style={{ fontSize: 10, fontWeight: '700', color: '#78350f', width: 30, textAlign: 'right', marginRight: 6 }}>
                                        {formatTime(playbackPosition)}
                                    </Text>

                                    <TouchableOpacity
                                        activeOpacity={0.8}
                                        onPress={handleSeek}
                                        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
                                        style={{ flex: 1, height: 24, justifyContent: 'center' }}
                                    >
                                        <View style={{ height: 5, backgroundColor: '#fde68a', borderRadius: 2.5, overflow: 'hidden' }}>
                                            <View
                                                style={{
                                                    height: 5,
                                                    backgroundColor: '#d97706',
                                                    borderRadius: 2.5,
                                                    width: `${Math.min(100, Math.max(0, (playbackPosition / (playbackDuration || 1)) * 100))}%`
                                                }}
                                            />
                                        </View>
                                    </TouchableOpacity>

                                    <Text style={{ fontSize: 10, fontWeight: '700', color: '#78350f', width: 30, textAlign: 'left', marginLeft: 6 }}>
                                        {formatTime(playbackDuration)}
                                    </Text>
                                </View>

                                {/* Secondary Controls: 10s Rewind, Replay, 10s Forward */}
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                                    <TouchableOpacity
                                        onPress={() => handleSkip(-10000)}
                                        activeOpacity={0.7}
                                        style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 26, borderRadius: 6, backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fde68a' }}
                                    >
                                        <Ionicons name="play-back" size={11} color="#92400e" />
                                        <Text style={{ fontSize: 10, fontWeight: '700', color: '#78350f', marginLeft: 3 }}>10s</Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        onPress={handleReplay}
                                        activeOpacity={0.7}
                                        style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 26, borderRadius: 6, backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fde68a' }}
                                    >
                                        <Ionicons name="refresh" size={11} color="#92400e" />
                                        <Text style={{ fontSize: 10, fontWeight: '700', color: '#78350f', marginLeft: 3 }}>Replay</Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        onPress={() => handleSkip(10000)}
                                        activeOpacity={0.7}
                                        style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 26, borderRadius: 6, backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fde68a' }}
                                    >
                                        <Text style={{ fontSize: 10, fontWeight: '700', color: '#78350f', marginRight: 3 }}>10s</Text>
                                        <Ionicons name="play-forward" size={11} color="#92400e" />
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {/* Bullet points */}
                            <View className="gap-1.5">
                                {ca.content_data?.points && Array.isArray(ca.content_data.points) ? (
                                    ca.content_data.points.map((point, index) => (
                                        <View key={index} className="flex-row items-start bg-slate-50/70 p-2 rounded-xl border border-slate-100">
                                            <View className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 mr-2" />
                                            <View className="flex-1">
                                                <CleanRichText content={point} fontSize={12} color="#334155" />
                                            </View>
                                        </View>
                                    ))
                                ) : null}
                            </View>
                        </View>
                    ) : (
                        <View className="p-6 text-center items-center">
                            <Ionicons name="newspaper-outline" size={26} color="#94a3b8" />
                            <Text className="text-xs text-slate-500 mt-2 font-medium">
                                No Current Affairs briefing for this date.
                            </Text>
                        </View>
                    )
                )}

                {/* My Revision Notebook Modal */}
                <Modal
                    visible={showBookmarksModal}
                    animationType="slide"
                    transparent={true}
                    onRequestClose={() => setShowBookmarksModal(false)}
                >
                    <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.65)', justifyContent: 'flex-end' }}>
                        <View style={{ backgroundColor: '#ffffff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, maxHeight: '80%' }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                    <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#fef3c7', alignItems: 'center', justifyContent: 'center', marginRight: 8 }}>
                                        <Ionicons name="bookmark" size={15} color="#d97706" />
                                    </View>
                                    <View>
                                        <Text style={{ fontSize: 15, fontWeight: '800', color: '#0f172a' }}>
                                            My Revision Notebook
                                        </Text>
                                        <Text style={{ fontSize: 10, color: '#64748b' }}>
                                            Saved questions & high-yield current affairs
                                        </Text>
                                    </View>
                                </View>

                                <TouchableOpacity
                                    onPress={() => setShowBookmarksModal(false)}
                                    style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' }}
                                >
                                    <Ionicons name="close" size={16} color="#475569" />
                                </TouchableOpacity>
                            </View>

                            {loadingBookmarks ? (
                                <View style={{ paddingVertical: 36, alignItems: 'center' }}>
                                    <ActivityIndicator size="small" color="#4f46e5" />
                                    <Text style={{ fontSize: 11, color: '#64748b', marginTop: 8 }}>Loading your bookmarks...</Text>
                                </View>
                            ) : savedBookmarks.length === 0 ? (
                                <View style={{ paddingVertical: 36, alignItems: 'center' }}>
                                    <Ionicons name="bookmark-outline" size={32} color="#cbd5e1" />
                                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#475569', marginTop: 8 }}>
                                        No Bookmarked Items Yet
                                    </Text>
                                    <Text style={{ fontSize: 11, color: '#94a3b8', textAlign: 'center', marginTop: 3, paddingHorizontal: 16 }}>
                                        Tap the bookmark icon 🔖 on any Question of the Day or Current Affairs card to save it here for quick revision!
                                    </Text>
                                </View>
                            ) : (
                                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 20, gap: 10 }}>
                                    {savedBookmarks.map((item, idx) => (
                                        <View
                                            key={item.bookmarkId || idx}
                                            style={{ backgroundColor: '#f8fafc', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#e2e8f0' }}
                                        >
                                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                                                <View style={{ backgroundColor: item.type === 'daily_mcq' ? '#e0e7ff' : '#fef3c7', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5 }}>
                                                    <Text style={{ fontSize: 9, fontWeight: '800', color: item.type === 'daily_mcq' ? '#3730a3' : '#92400e' }}>
                                                        {item.type === 'daily_mcq' ? 'Question of the Day' : 'Current Affairs'}
                                                    </Text>
                                                </View>
                                                <Text style={{ fontSize: 10, color: '#94a3b8' }}>
                                                    📅 {item.publish_date}
                                                </Text>
                                            </View>

                                            <Text style={{ fontSize: 12, fontWeight: '700', color: '#0f172a', marginBottom: 3 }}>
                                                {item.title}
                                            </Text>

                                            {item.content_data?.question_text && (
                                                <CleanRichText content={item.content_data.question_text} fontSize={11} color="#334155" />
                                            )}

                                            {item.content_data?.explanation && (
                                                <View style={{ marginTop: 6, padding: 8, backgroundColor: '#f0fdf4', borderRadius: 8, borderWidth: 1, borderColor: '#bbf7d0' }}>
                                                    <Text style={{ fontSize: 10, fontWeight: '700', color: '#166534', marginBottom: 1 }}>💡 Key Takeaways:</Text>
                                                    <CleanRichText content={item.content_data.explanation} fontSize={10} color="#166534" />
                                                </View>
                                            )}
                                        </View>
                                    ))}
                                </ScrollView>
                            )}
                        </View>
                    </View>
                </Modal>
            </View>
        </View>
    );
}
