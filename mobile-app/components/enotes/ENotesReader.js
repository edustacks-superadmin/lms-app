import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StatusBar, Modal, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getApiUrl } from '../../config/organization';
import { normalizeENotesData, prepareENotesModule } from '../../utils/eNotesParser';
import {
    DEFAULT_ENOTES_PREFS,
    loadENotesPrefs,
    saveENotesPrefs,
    loadCachedENotes,
    saveCachedENotes,
    loadENotesProgress,
    saveENotesProgress,
} from '../../utils/eNotesStorage';
import { ENOTES_THEMES } from './eNotesThemes';
import ENotesCanvasWebView from './ENotesCanvasWebView';
import ENotesTopicSheet from './ENotesTopicSheet';
import ENotesAppearanceSheet from './ENotesAppearanceSheet';
import ENotesReportModal from './ENotesReportModal';
import ENotesPracticeModal from './ENotesPracticeModal';
import FreePreviewUpgradeCard from '../FreePreviewUpgradeCard';
import ImageZoomModal from '../ImageZoomModal';

export default function ENotesReader({
    content,
    onBack,
    isCompleted = false,
    isMarkingComplete = false,
    onMarkComplete,
}) {
    const insets = useSafeAreaInsets();
    const contentId = content?.id;

    const [prefs, setPrefs] = useState(DEFAULT_ENOTES_PREFS);
    const [rawModuleData, setRawModuleData] = useState(() =>
        normalizeENotesData(content?.url || content?.description, {
            title: content?.title,
            description: content?.description,
        })
    );
    const [loading, setLoading] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const [scrollProgress, setScrollProgress] = useState(0);
    const [bookmarkedSet, setBookmarkedSet] = useState(() => new Set());
    const [completedSet, setCompletedSet] = useState(() => new Set());
    const [pendingAnchor, setPendingAnchor] = useState(null);

    const [showTopicSheet, setShowTopicSheet] = useState(false);
    const [showAppearanceSheet, setShowAppearanceSheet] = useState(false);
    const [showReportModal, setShowReportModal] = useState(false);
    const [showPracticeModal, setShowPracticeModal] = useState(false);
    const [showMoreMenu, setShowMoreMenu] = useState(false);
    const [zoomImage, setZoomImage] = useState(null);

    // Audio Revision Player State
    const [showAudioPlayer, setShowAudioPlayer] = useState(false);
    const [audioTopicIdx, setAudioTopicIdx] = useState(0);
    const [isAudioPlaying, setIsAudioPlaying] = useState(false);
    const [isAudioLoading, setIsAudioLoading] = useState(false);
    const [audioPositionMs, setAudioPositionMs] = useState(0);
    const [audioDurationMs, setAudioDurationMs] = useState(0);
    const [audioRate, setAudioRate] = useState(1);
    const soundRef = useRef(null);
    const audioTracksRef = useRef([]);
    const audioRateRef = useRef(1);

    const theme = ENOTES_THEMES[prefs.theme] || ENOTES_THEMES.light;

    // Load preferences & saved progress
    useEffect(() => {
        let mounted = true;
        loadENotesPrefs().then((p) => {
            if (mounted) setPrefs(p);
        });
        if (contentId) {
            loadENotesProgress(contentId).then((prog) => {
                if (!mounted) return;
                setActiveIndex(prog.activeIndex || 0);
                setBookmarkedSet(new Set(prog.bookmarkedKeys || []));
                setCompletedSet(new Set(prog.completedKeys || []));
            });
        }
        return () => {
            mounted = false;
        };
    }, [contentId]);

    // Hydrate from offline cache or remote URL / API
    useEffect(() => {
        let mounted = true;
        async function hydrateContent() {
            if (!contentId) return;

            const cached = await loadCachedENotes(contentId);
            if (mounted && cached?.data) {
                setRawModuleData(cached.data);
            }

            const rawUrl = content?.url;
            const isRemoteJson = typeof rawUrl === 'string' && /^https?:\/\//i.test(rawUrl);

            if (isRemoteJson) {
                setLoading(!cached?.data);
                try {
                    const res = await fetch(rawUrl);
                    if (res.ok) {
                        const json = await res.json();
                        const normalized = normalizeENotesData(json, {
                            title: content?.title,
                            description: content?.description,
                        });
                        if (mounted && normalized) {
                            setRawModuleData(normalized);
                            saveCachedENotes(contentId, normalized);
                        }
                    }
                } catch {
                    // Keep cached or inline fallback
                } finally {
                    if (mounted) setLoading(false);
                }
            } else {
                const inlineNormalized = normalizeENotesData(rawUrl || content?.description, {
                    title: content?.title,
                    description: content?.description,
                });
                if (inlineNormalized?.headings?.length) {
                    saveCachedENotes(contentId, inlineNormalized);
                } else {
                    // Fallback to student eNotes API if inline payload is missing
                    setLoading(!cached?.data);
                    try {
                        const res = await fetch(getApiUrl(`/api/student/enotes?contentId=${contentId}`));
                        if (res.ok) {
                            const apiData = await res.json();
                            const normalized = normalizeENotesData(apiData?.url || apiData?.description, {
                                title: apiData?.title || content?.title,
                                description: apiData?.description,
                            });
                            if (mounted && normalized) {
                                setRawModuleData(normalized);
                                saveCachedENotes(contentId, normalized);
                            }
                        }
                    } catch {
                        // Keep fallback
                    } finally {
                        if (mounted) setLoading(false);
                    }
                }
            }
        }

        hydrateContent();
        return () => {
            mounted = false;
        };
    }, [contentId, content?.url, content?.description, content?.title]);

    const prepared = useMemo(
        () =>
            prepareENotesModule(rawModuleData, {
                title: content?.title,
                formatMode: content?.formatMode,
            }),
        [rawModuleData, content?.title, content?.formatMode]
    );

    const headings = prepared.headings;
    const totalHeadings = headings.length;
    const safeIndex = totalHeadings > 0 ? Math.max(0, Math.min(activeIndex, totalHeadings - 1)) : 0;
    const activeHeading = headings[safeIndex];

    const audioTracks = useMemo(() => headings.filter((h) => Boolean(h.audioUrl)), [headings]);
    audioTracksRef.current = audioTracks;
    audioRateRef.current = audioRate;
    const activeAudioPos = Math.max(0, audioTracks.findIndex((t) => t.index === audioTopicIdx));
    const activeAudioTrack = audioTracks[activeAudioPos] || null;

    const formatAudioTime = (ms) => {
        const s = Math.floor((ms || 0) / 1000);
        const m = Math.floor(s / 60);
        return `${m}:${String(s % 60).padStart(2, '0')}`;
    };

    const unloadSound = useCallback(async () => {
        if (soundRef.current) {
            try {
                await soundRef.current.unloadAsync();
            } catch {}
            soundRef.current = null;
        }
    }, []);

    useEffect(() => {
        return () => {
            unloadSound();
        };
    }, [unloadSound]);

    const playTopicAudio = useCallback(async (topicIdx) => {
        const tracks = audioTracksRef.current;
        const targetPos = tracks.findIndex((t) => t.index === topicIdx);
        const target = targetPos >= 0 ? tracks[targetPos] : tracks[0];
        if (!target?.audioUrl) return;

        setAudioTopicIdx(target.index);
        setShowAudioPlayer(true);
        setIsAudioLoading(true);
        setAudioPositionMs(0);
        setAudioDurationMs(0);

        try {
            await Audio.setAudioModeAsync({
                staysActiveInBackground: true,
                playsInSilentModeIOS: true,
                shouldDuckAndroid: true,
            });
            await unloadSound();

            const { sound } = await Audio.Sound.createAsync(
                { uri: target.audioUrl },
                { shouldPlay: true, rate: audioRateRef.current, shouldCorrectPitch: true },
                (status) => {
                    if (!status.isLoaded) return;
                    setIsAudioPlaying(Boolean(status.isPlaying));
                    setAudioPositionMs(status.positionMillis || 0);
                    setAudioDurationMs(status.durationMillis || 0);
                    if (status.didJustFinish) {
                        const list = audioTracksRef.current;
                        const curPos = list.findIndex((t) => t.index === target.index);
                        const nextTrack = list[curPos + 1];
                        if (nextTrack) {
                            playTopicAudio(nextTrack.index);
                        } else {
                            setIsAudioPlaying(false);
                        }
                    }
                }
            );
            soundRef.current = sound;
        } catch {
            setIsAudioPlaying(false);
        } finally {
            setIsAudioLoading(false);
        }
    }, [unloadSound]);

    const toggleAudioPlay = useCallback(async () => {
        const s = soundRef.current;
        if (!s) {
            if (activeAudioTrack) await playTopicAudio(activeAudioTrack.index);
            return;
        }
        try {
            const st = await s.getStatusAsync();
            if (!st.isLoaded) return;
            if (st.isPlaying) {
                await s.pauseAsync();
            } else {
                await s.setRateAsync(audioRateRef.current, true);
                await s.playAsync();
            }
        } catch {}
    }, [activeAudioTrack, playTopicAudio]);

    const cycleAudioRate = useCallback(async () => {
        const rates = [1, 1.25, 1.5, 2];
        const next = rates[(rates.indexOf(audioRate) + 1) % rates.length];
        setAudioRate(next);
        if (soundRef.current) {
            try {
                await soundRef.current.setRateAsync(next, true);
            } catch {}
        }
    }, [audioRate]);

    const closeAudioPlayer = useCallback(async () => {
        await unloadSound();
        setIsAudioPlaying(false);
        setShowAudioPlayer(false);
    }, [unloadSound]);

    const persistProgress = useCallback(
        (nextIndex, nextBookmarks, nextCompleted) => {
            if (!contentId) return;
            saveENotesProgress(contentId, {
                activeIndex: nextIndex,
                bookmarkedKeys: Array.from(nextBookmarks),
                completedKeys: Array.from(nextCompleted),
            });
        },
        [contentId]
    );

    const handleChangePrefs = useCallback((nextPrefs) => {
        setPrefs(nextPrefs);
        saveENotesPrefs(nextPrefs);
    }, []);

    const handleSelectTopic = useCallback(
        (idx) => {
            const clamped = Math.max(0, Math.min(idx, totalHeadings - 1));
            setActiveIndex(clamped);
            persistProgress(clamped, bookmarkedSet, completedSet);
            if (prefs.viewMode === 'scroll') {
                setPendingAnchor(`enotes-topic-${clamped}`);
            }
        },
        [totalHeadings, prefs.viewMode, bookmarkedSet, completedSet, persistProgress]
    );

    const handleSelectSubheading = useCallback(
        (topicIdx, anchorId) => {
            setActiveIndex(topicIdx);
            persistProgress(topicIdx, bookmarkedSet, completedSet);
            setPendingAnchor(anchorId);
        },
        [bookmarkedSet, completedSet, persistProgress]
    );

    const toggleBookmark = useCallback(
        (topicKey) => {
            if (!topicKey) return;
            setBookmarkedSet((prev) => {
                const next = new Set(prev);
                if (next.has(topicKey)) next.delete(topicKey);
                else next.add(topicKey);
                persistProgress(safeIndex, next, completedSet);
                return next;
            });
        },
        [safeIndex, completedSet, persistProgress]
    );

    const toggleCompleted = useCallback(
        (topicKey) => {
            if (!topicKey) return;
            setCompletedSet((prev) => {
                const next = new Set(prev);
                if (next.has(topicKey)) next.delete(topicKey);
                else next.add(topicKey);
                persistProgress(safeIndex, bookmarkedSet, next);
                return next;
            });
        },
        [safeIndex, bookmarkedSet, persistProgress]
    );

    const handleWebViewAction = useCallback(
        (type, payload) => {
            if (type === 'toggleBookmark') toggleBookmark(payload);
            else if (type === 'toggleComplete') toggleCompleted(payload);
            else if (type === 'openImage') setZoomImage(payload);
            else if (type === 'visibleTopic' && typeof payload === 'number') setActiveIndex(payload);
        },
        [toggleBookmark, toggleCompleted]
    );

    const activeBookmarked = activeHeading ? bookmarkedSet.has(activeHeading.topicKey) : false;
    const progressPct =
        prefs.viewMode === 'scroll'
            ? scrollProgress || Math.round(((safeIndex + 1) / Math.max(1, totalHeadings)) * 100)
            : Math.round(((safeIndex + 1) / Math.max(1, totalHeadings)) * 100);

    return (
        <View style={{ flex: 1, backgroundColor: theme.bg }}>
            <StatusBar barStyle={theme.statusBarStyle} backgroundColor={theme.surface} />

            {/* Single Unified Mobile Top Bar */}
            <View
                style={{
                    paddingTop: insets.top + 6,
                    paddingBottom: 8,
                    paddingHorizontal: 12,
                    backgroundColor: theme.surface,
                    borderBottomWidth: 1,
                    borderBottomColor: theme.border,
                }}
            >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 }}>
                        <TouchableOpacity
                            onPress={onBack}
                            style={{
                                width: 36,
                                height: 36,
                                borderRadius: 10,
                                alignItems: 'center',
                                justifyContent: 'center',
                                marginRight: 6,
                            }}
                        >
                            <Ionicons name="arrow-back" size={22} color={theme.text} />
                        </TouchableOpacity>

                        <View style={{ flex: 1, minWidth: 0 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <View
                                    style={{
                                        paddingHorizontal: 6,
                                        paddingVertical: 1.5,
                                        borderRadius: 5,
                                        backgroundColor: prepared.isQrc ? theme.qrcBg : theme.takeawayBg,
                                    }}
                                >
                                    <Text
                                        style={{
                                            fontSize: 9.5,
                                            fontWeight: '800',
                                            textTransform: 'uppercase',
                                            color: prepared.isQrc ? theme.qrcAccent : theme.takeawayAccent,
                                        }}
                                    >
                                        {prepared.isQrc ? '⚡ QRC' : 'eNotes'}
                                    </Text>
                                </View>
                                <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textMuted }}>
                                    {safeIndex + 1} / {Math.max(1, totalHeadings)}
                                </Text>
                            </View>
                            <Text
                                numberOfLines={1}
                                style={{
                                    fontSize: 14.5,
                                    fontWeight: '800',
                                    color: theme.text,
                                    marginTop: 1,
                                }}
                            >
                                {prepared.title}
                            </Text>
                        </View>
                    </View>

                    {/* Right Controls: Minimalist 🎯 + 🎧 + ⋮ */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <TouchableOpacity
                            onPress={() => setShowPracticeModal(true)}
                            activeOpacity={0.85}
                            style={{
                                height: 34,
                                paddingHorizontal: 10,
                                borderRadius: 10,
                                backgroundColor: theme.accentSoft,
                                borderWidth: 1,
                                borderColor: theme.accent,
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 4,
                            }}
                        >
                            <Text style={{ fontSize: 12 }}>🎯</Text>
                            <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.accent }}>Practice</Text>
                        </TouchableOpacity>

                        {audioTracks.length > 0 && (
                            <TouchableOpacity
                                onPress={() => {
                                    if (showAudioPlayer) {
                                        closeAudioPlayer();
                                    } else {
                                        const cur = audioTracks.find((t) => t.index === safeIndex) || audioTracks[0];
                                        playTopicAudio(cur.index);
                                    }
                                }}
                                style={{
                                    width: 34,
                                    height: 34,
                                    borderRadius: 10,
                                    backgroundColor: showAudioPlayer ? theme.accent : theme.accentSoft,
                                    borderWidth: 1,
                                    borderColor: theme.accent,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                }}
                            >
                                <Ionicons
                                    name="headset-outline"
                                    size={17}
                                    color={showAudioPlayer ? '#ffffff' : theme.accent}
                                />
                            </TouchableOpacity>
                        )}

                        <TouchableOpacity
                            onPress={() => setShowMoreMenu(true)}
                            style={{
                                width: 34,
                                height: 34,
                                borderRadius: 10,
                                backgroundColor: theme.surfaceMuted,
                                borderWidth: 1,
                                borderColor: theme.border,
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                        >
                            <Ionicons name="ellipsis-vertical" size={17} color={theme.text} />
                        </TouchableOpacity>
                    </View>
                </View>
            </View>

            {/* Micro Progress Bar */}
            <View style={{ height: 2.5, backgroundColor: theme.surfaceMuted, width: '100%' }}>
                <View
                    style={{
                        height: '100%',
                        width: `${Math.max(4, Math.min(100, progressPct))}%`,
                        backgroundColor: theme.accent,
                    }}
                />
            </View>

            {/* Collapsible Audio Revision Player */}
            {showAudioPlayer && activeAudioTrack && (
                <View
                    style={{
                        backgroundColor: theme.surface,
                        borderBottomWidth: 1,
                        borderBottomColor: theme.border,
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        gap: 8,
                    }}
                >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <TouchableOpacity
                            onPress={() => {
                                const prev = audioTracks[activeAudioPos - 1];
                                if (prev) playTopicAudio(prev.index);
                            }}
                            disabled={activeAudioPos <= 0}
                            style={{ padding: 4, opacity: activeAudioPos <= 0 ? 0.35 : 1 }}
                        >
                            <Ionicons name="play-skip-back" size={18} color={theme.text} />
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={toggleAudioPlay}
                            disabled={isAudioLoading}
                            style={{
                                width: 34,
                                height: 34,
                                borderRadius: 17,
                                backgroundColor: theme.accent,
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                        >
                            {isAudioLoading ? (
                                <ActivityIndicator size="small" color="#ffffff" />
                            ) : (
                                <Ionicons
                                    name={isAudioPlaying ? 'pause' : 'play'}
                                    size={17}
                                    color="#ffffff"
                                    style={isAudioPlaying ? undefined : { marginLeft: 2 }}
                                />
                            )}
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => {
                                const next = audioTracks[activeAudioPos + 1];
                                if (next) playTopicAudio(next.index);
                            }}
                            disabled={activeAudioPos >= audioTracks.length - 1}
                            style={{ padding: 4, opacity: activeAudioPos >= audioTracks.length - 1 ? 0.35 : 1 }}
                        >
                            <Ionicons name="play-skip-forward" size={18} color={theme.text} />
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => handleSelectTopic(activeAudioTrack.index)}
                            style={{ flex: 1 }}
                        >
                            <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '800', color: theme.text }}>
                                🎧 {activeAudioTrack.tocTitle?.full || activeAudioTrack.heading}
                            </Text>
                            <Text style={{ fontSize: 10.5, fontWeight: '600', color: theme.textMuted, marginTop: 1 }}>
                                {formatAudioTime(audioPositionMs)} / {formatAudioTime(audioDurationMs)}
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={cycleAudioRate}
                            style={{
                                paddingHorizontal: 8,
                                paddingVertical: 4,
                                borderRadius: 8,
                                backgroundColor: theme.accentSoft,
                                borderWidth: 1,
                                borderColor: theme.accent,
                            }}
                        >
                            <Text style={{ fontSize: 11, fontWeight: '800', color: theme.accent }}>
                                {audioRate}×
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity onPress={closeAudioPlayer} style={{ padding: 4 }}>
                            <Ionicons name="close" size={18} color={theme.textMuted} />
                        </TouchableOpacity>
                    </View>

                    {/* Audio Progress Track */}
                    <View style={{ height: 3, borderRadius: 2, backgroundColor: theme.surfaceMuted, overflow: 'hidden' }}>
                        <View
                            style={{
                                height: '100%',
                                width: `${audioDurationMs > 0 ? Math.min(100, (audioPositionMs / audioDurationMs) * 100) : 0}%`,
                                backgroundColor: theme.accent,
                            }}
                        />
                    </View>
                </View>
            )}

            {/* Reading Canvas */}
            {loading && totalHeadings === 0 ? (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                    <ActivityIndicator size="large" color={theme.accent} />
                    <Text style={{ fontSize: 13, color: theme.textMuted, fontWeight: '600' }}>
                        Loading eNotes...
                    </Text>
                </View>
            ) : (
                <ENotesCanvasWebView
                    headings={headings}
                    activeIndex={safeIndex}
                    viewMode={prefs.viewMode}
                    isQrc={prepared.isQrc}
                    themeId={prefs.theme}
                    fontSize={prefs.fontSize}
                    fontFamily={prefs.fontFamily}
                    bookmarkedSet={bookmarkedSet}
                    completedSet={completedSet}
                    pendingAnchor={pendingAnchor}
                    onClearPendingAnchor={() => setPendingAnchor(null)}
                    onAction={handleWebViewAction}
                    onScrollProgress={setScrollProgress}
                />
            )}

            {Boolean(content?.free_preview) && safeIndex >= totalHeadings - 1 && (
                <FreePreviewUpgradeCard courseId={content?.course_id} compact />
            )}

            {/* Thumb-Zone Bottom Action Bar */}
            <View
                style={{
                    paddingBottom: Math.max(insets.bottom, 8),
                    paddingTop: 8,
                    paddingHorizontal: 12,
                    backgroundColor: theme.surface,
                    borderTopWidth: 1,
                    borderTopColor: theme.border,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                }}
            >
                <TouchableOpacity
                    onPress={() => handleSelectTopic(safeIndex - 1)}
                    disabled={safeIndex <= 0}
                    style={{
                        width: 40,
                        height: 40,
                        borderRadius: 12,
                        backgroundColor: theme.surfaceMuted,
                        borderWidth: 1,
                        borderColor: theme.border,
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: safeIndex <= 0 ? 0.35 : 1,
                    }}
                >
                    <Ionicons name="chevron-back" size={19} color={theme.text} />
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={() => setShowTopicSheet(true)}
                    activeOpacity={0.8}
                    style={{
                        flex: 1,
                        height: 40,
                        borderRadius: 12,
                        backgroundColor: theme.surfaceMuted,
                        borderWidth: 1,
                        borderColor: theme.border,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingHorizontal: 12,
                    }}
                >
                    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 6, gap: 7 }}>
                        <Ionicons name="list" size={16} color={theme.accent} />
                        <Text
                            numberOfLines={1}
                            style={{ fontSize: 12.5, fontWeight: '700', color: theme.text, flex: 1 }}
                        >
                            {activeHeading?.tocTitle?.full || activeHeading?.heading || 'Topics'}
                        </Text>
                    </View>
                    <Ionicons name="chevron-up" size={15} color={theme.textMuted} />
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={() => activeHeading && toggleBookmark(activeHeading.topicKey)}
                    style={{
                        width: 40,
                        height: 40,
                        borderRadius: 12,
                        backgroundColor: activeBookmarked ? theme.takeawayBg : theme.surfaceMuted,
                        borderWidth: 1,
                        borderColor: activeBookmarked ? theme.takeawayAccent : theme.border,
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                >
                    <Ionicons
                        name={activeBookmarked ? 'bookmark' : 'bookmark-outline'}
                        size={17}
                        color={activeBookmarked ? theme.takeawayAccent : theme.text}
                    />
                </TouchableOpacity>

                {safeIndex >= totalHeadings - 1 && onMarkComplete ? (
                    <TouchableOpacity
                        onPress={onMarkComplete}
                        disabled={isMarkingComplete || isCompleted}
                        style={{
                            width: 40,
                            height: 40,
                            borderRadius: 12,
                            backgroundColor: isCompleted ? '#059669' : theme.accent,
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}
                    >
                        {isMarkingComplete ? (
                            <ActivityIndicator size="small" color="#ffffff" />
                        ) : (
                            <Ionicons name={isCompleted ? 'checkmark-circle' : 'checkmark'} size={20} color="#ffffff" />
                        )}
                    </TouchableOpacity>
                ) : (
                    <TouchableOpacity
                        onPress={() => handleSelectTopic(safeIndex + 1)}
                        disabled={safeIndex >= totalHeadings - 1}
                        style={{
                            width: 40,
                            height: 40,
                            borderRadius: 12,
                            backgroundColor: theme.accent,
                            alignItems: 'center',
                            justifyContent: 'center',
                            opacity: safeIndex >= totalHeadings - 1 ? 0.35 : 1,
                        }}
                    >
                        <Ionicons name="chevron-forward" size={19} color="#ffffff" />
                    </TouchableOpacity>
                )}
            </View>

            {/* Native Bottom Sheets */}
            <ENotesTopicSheet
                visible={showTopicSheet}
                onClose={() => setShowTopicSheet(false)}
                headings={headings}
                activeIndex={safeIndex}
                bookmarkedSet={bookmarkedSet}
                completedSet={completedSet}
                themeId={prefs.theme}
                onSelectTopic={handleSelectTopic}
                onSelectSubheading={handleSelectSubheading}
            />

            <ENotesAppearanceSheet
                visible={showAppearanceSheet}
                onClose={() => setShowAppearanceSheet(false)}
                prefs={prefs}
                onChangePrefs={handleChangePrefs}
            />

            <ImageZoomModal
                visible={Boolean(zoomImage)}
                imageData={zoomImage}
                onClose={() => setZoomImage(null)}
            />

            <ENotesReportModal
                visible={showReportModal}
                onClose={() => setShowReportModal(false)}
                contentId={contentId}
                headingIndex={safeIndex}
                headingTitle={activeHeading?.heading || ''}
                subHeadings={activeHeading?.subHeadings || []}
            />

            <ENotesPracticeModal
                visible={showPracticeModal}
                onClose={() => setShowPracticeModal(false)}
                contentId={contentId}
                topicIndex={safeIndex}
                moduleTitle={content?.title || ''}
                topicTitle={activeHeading?.tocTitle?.full || activeHeading?.heading || content?.title || ''}
                topicText={activeHeading?.content || activeHeading?.html || activeHeading?.text || content?.description || ''}
                freePreview={Boolean(content?.free_preview)}
                courseId={content?.course_id}
                theme={theme}
            />

            {/* Minimalist More Menu Sheet (Aa, Mark Done, Report Issue) */}
            <Modal
                visible={showMoreMenu}
                transparent
                animationType="fade"
                onRequestClose={() => setShowMoreMenu(false)}
            >
                <Pressable
                    onPress={() => setShowMoreMenu(false)}
                    style={{
                        flex: 1,
                        backgroundColor: 'rgba(15,23,42,0.45)',
                        justifyContent: 'flex-end',
                    }}
                >
                    <Pressable
                        onPress={() => {}}
                        style={{
                            backgroundColor: theme.surface,
                            borderTopLeftRadius: 20,
                            borderTopRightRadius: 20,
                            paddingTop: 12,
                            paddingBottom: Math.max(insets.bottom, 16),
                            paddingHorizontal: 16,
                            borderTopWidth: 1,
                            borderColor: theme.border,
                            gap: 8,
                        }}
                    >
                        <View style={{ alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: theme.border, marginBottom: 4 }} />

                        <TouchableOpacity
                            onPress={() => {
                                setShowMoreMenu(false);
                                setShowAppearanceSheet(true);
                            }}
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 12,
                                paddingVertical: 12,
                                paddingHorizontal: 14,
                                borderRadius: 12,
                                backgroundColor: theme.surfaceMuted,
                                borderWidth: 1,
                                borderColor: theme.border,
                            }}
                        >
                            <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: theme.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                                <Text style={{ fontSize: 13, fontWeight: '800', color: theme.accent }}>Aa</Text>
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text }}>Reading Appearance</Text>
                                <Text style={{ fontSize: 11.5, color: theme.textMuted }}>Font size, theme & reading mode</Text>
                            </View>
                            <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
                        </TouchableOpacity>

                        {onMarkComplete && (
                            <TouchableOpacity
                                onPress={() => {
                                    setShowMoreMenu(false);
                                    if (!isCompleted && !isMarkingComplete) onMarkComplete();
                                }}
                                disabled={isMarkingComplete || isCompleted}
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 12,
                                    paddingVertical: 12,
                                    paddingHorizontal: 14,
                                    borderRadius: 12,
                                    backgroundColor: isCompleted ? 'rgba(16,185,129,0.12)' : theme.surfaceMuted,
                                    borderWidth: 1,
                                    borderColor: isCompleted ? 'rgba(16,185,129,0.4)' : theme.border,
                                }}
                            >
                                <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: isCompleted ? 'rgba(16,185,129,0.2)' : theme.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                                    <Ionicons name={isCompleted ? 'checkmark-circle' : 'checkmark'} size={18} color={isCompleted ? '#059669' : theme.accent} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={{ fontSize: 14, fontWeight: '700', color: isCompleted ? '#059669' : theme.text }}>
                                        {isCompleted ? 'Chapter Completed' : 'Mark Chapter as Done'}
                                    </Text>
                                    <Text style={{ fontSize: 11.5, color: theme.textMuted }}>
                                        {isCompleted ? 'Saved to your course progress' : 'Record this chapter as completed'}
                                    </Text>
                                </View>
                            </TouchableOpacity>
                        )}

                        {contentId && activeHeading && (
                            <TouchableOpacity
                                onPress={() => {
                                    setShowMoreMenu(false);
                                    setShowReportModal(true);
                                }}
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 12,
                                    paddingVertical: 12,
                                    paddingHorizontal: 14,
                                    borderRadius: 12,
                                    backgroundColor: theme.surfaceMuted,
                                    borderWidth: 1,
                                    borderColor: theme.border,
                                }}
                            >
                                <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: 'rgba(239,68,68,0.12)', alignItems: 'center', justifyContent: 'center' }}>
                                    <Ionicons name="flag-outline" size={17} color="#ef4444" />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text }}>Report Issue</Text>
                                    <Text style={{ fontSize: 11.5, color: theme.textMuted }}>Flag a typo or formula error in this topic</Text>
                                </View>
                                <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
                            </TouchableOpacity>
                        )}
                    </Pressable>
                </Pressable>
            </Modal>
        </View>
    );
}
