import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    FlatList,
    ScrollView,
    ActivityIndicator,
    StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getApiUrl } from '../../config/organization';
import {
    loadEBookletProgressively,
} from '../../utils/ebookletLoader';
import {
    cleanToSearchText,
    formatExamBadge,
    cleanSubjectTitle,
} from '../../utils/ebookletHelpers';
import {
    loadCachedEBooklet,
    saveCachedEBooklet,
    loadLocalEBookletBookmarks,
    saveLocalEBookletBookmarks,
    loadEBookletViewState,
    saveEBookletViewState,
} from '../../utils/ebookletStorage';
import EBookletQuestionCard from './EBookletQuestionCard';
import EBookletFilterSheet from './EBookletFilterSheet';
import EBookletJumpModal from './EBookletJumpModal';
import EBookletReportModal from './EBookletReportModal';
import ImageZoomModal from '../ImageZoomModal';

export default function EBookletReader({
    content,
    memberId,
    onBack,
    isCompleted = false,
    isMarkingComplete = false,
    onMarkComplete,
}) {
    const insets = useSafeAreaInsets();
    const contentId = content?.id;
    const flatListRef = useRef(null);
    const firstVisibleIndexRef = useRef(0);
    const viewabilityConfigRef = useRef({ itemVisiblePercentThreshold: 20 });
    const onViewableItemsChangedRef = useRef(({ viewableItems }) => {
        if (viewableItems && viewableItems.length > 0 && typeof viewableItems[0].index === 'number') {
            firstVisibleIndexRef.current = viewableItems[0].index;
        }
    });

    const [bookletData, setBookletData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [syncingMore, setSyncingMore] = useState(false);
    const [error, setError] = useState(null);

    const [searchQuery, setSearchQuery] = useState('');
    const [selectedFolderId, setSelectedFolderId] = useState(null);
    const [selectedSubjectId, setSelectedSubjectId] = useState(null);
    const [selectedChildSubjectId, setSelectedChildSubjectId] = useState(null);
    const [showBookmarkedOnly, setShowBookmarkedOnly] = useState(false);
    const [showSolutions, setShowSolutions] = useState(true);
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [viewStateHydrated, setViewStateHydrated] = useState(false);

    const [showFolderSheet, setShowFolderSheet] = useState(false);
    const [showSubjectSheet, setShowSubjectSheet] = useState(false);
    const [showJumpModal, setShowJumpModal] = useState(false);
    const [reportingQuestion, setReportingQuestion] = useState(null);
    const [zoomImage, setZoomImage] = useState(null);

    const ZOOM_STEPS = [0.85, 0.95, 1, 1.15, 1.3, 1.5];
    const [textZoom, setTextZoom] = useState(1);

    useEffect(() => {
        AsyncStorage.getItem('ebooklet_text_zoom')
            .then((val) => {
                const parsed = parseFloat(val || '');
                if (!isNaN(parsed) && parsed >= 0.8 && parsed <= 1.6) setTextZoom(parsed);
            })
            .catch(() => {});
    }, []);

    const stepTextZoom = useCallback((dir) => {
        setTextZoom((prev) => {
            let idx = ZOOM_STEPS.findIndex((s) => Math.abs(s - prev) < 0.02);
            if (idx === -1) idx = 2;
            const next = ZOOM_STEPS[Math.max(0, Math.min(ZOOM_STEPS.length - 1, idx + dir))];
            AsyncStorage.setItem('ebooklet_text_zoom', String(next)).catch(() => {});
            return next;
        });
    }, []);

    const resetTextZoom = useCallback(() => {
        setTextZoom(1);
        AsyncStorage.setItem('ebooklet_text_zoom', '1').catch(() => {});
    }, []);

    // Load saved view preference (solutions on/off, lastPage, pageSize)
    useEffect(() => {
        if (!contentId) return;
        loadEBookletViewState(contentId)
            .then((st) => {
                if (typeof st?.showSolutions === 'boolean') {
                    setShowSolutions(st.showSolutions);
                }
                if (typeof st?.pageSize === 'number' && [10, 20, 50].includes(st.pageSize)) {
                    setPageSize(st.pageSize);
                }
                if (typeof st?.lastPage === 'number' && st.lastPage >= 1) {
                    setCurrentPage(st.lastPage);
                }
            })
            .finally(() => setViewStateHydrated(true));
    }, [contentId]);

    const contentRef = useRef(content);
    contentRef.current = content;

    // Fetch booklet data progressively from Supabase with offline cache hydration
    useEffect(() => {
        let cancelled = false;
        async function loadBooklet() {
            if (!contentId) return;
            setError(null);

            const currentContent = contentRef.current;
            const [cached, localBookmarks] = await Promise.all([
                loadCachedEBooklet(contentId),
                loadLocalEBookletBookmarks(contentId),
            ]);
            const localBmSet = new Set(localBookmarks);
            const hasCached = Boolean(cached?.data?.questions?.length);

            if (!cancelled && hasCached) {
                const hydrated = {
                    ...cached.data,
                    questions: cached.data.questions.map((q) => ({
                        ...q,
                        is_bookmarked: Boolean(q.is_bookmarked || localBmSet.has(q.id)),
                    })),
                };
                setBookletData(hydrated);
                setLoading(false);
            }

            try {
                if (!hasCached) setSyncingMore(true);
                await loadEBookletProgressively({
                    content: currentContent,
                    memberId,
                    isCancelled: () => cancelled,
                    onBatch: (questionsBatch, isComplete) => {
                        if (cancelled) return;
                        // When cached data is already displayed, avoid shrinking/jumping the list
                        // with partial batches; wait for onDone to swap in the full synced list.
                        if (hasCached) {
                            setSyncingMore(!isComplete);
                            return;
                        }
                        const mergedQs = questionsBatch.map((q) => ({
                            ...q,
                            is_bookmarked: Boolean(q.is_bookmarked || localBmSet.has(q.id)),
                        }));
                        setBookletData((prev) => ({
                            ...(prev || {}),
                            title: currentContent?.title || prev?.title || 'PYQ E-Booklet',
                            questions: mergedQs,
                        }));
                        setLoading(false);
                        setSyncingMore(!isComplete);
                    },
                    onDone: (finalQuestions) => {
                        if (cancelled) return;
                        setSyncingMore(false);
                        const mergedFinal = finalQuestions.map((q) => ({
                            ...q,
                            is_bookmarked: Boolean(q.is_bookmarked || localBmSet.has(q.id)),
                        }));
                        if (hasCached) {
                            setBookletData((prev) => ({
                                ...(prev || {}),
                                title: currentContent?.title || prev?.title || 'PYQ E-Booklet',
                                questions: mergedFinal,
                            }));
                        }
                        const finalPayload = {
                            title: currentContent?.title || 'PYQ E-Booklet',
                            questions: mergedFinal,
                        };
                        saveCachedEBooklet(contentId, finalPayload);
                    },
                });
            } catch (err) {
                if (!cancelled) {
                    setSyncingMore(false);
                    if (!hasCached) {
                        setError(err.message || 'Failed to load E-Booklet');
                        setLoading(false);
                    }
                }
            }
        }

        loadBooklet();
        return () => {
            cancelled = true;
        };
    }, [contentId, content?.url, content?.description, content?.title, memberId]);

    const allQuestions = bookletData?.questions || [];

    const folderItems = useMemo(() => {
        const counts = new Map();
        for (const q of allQuestions) {
            const fid = q.original_folder_id;
            if (!fid) continue;
            if (!counts.has(fid)) {
                counts.set(fid, {
                    id: fid,
                    label: formatExamBadge(q.folder_name) || `Folder ${fid}`,
                    count: 0,
                });
            }
            counts.get(fid).count += 1;
        }
        return Array.from(counts.values());
    }, [allQuestions]);

    const subjectItems = useMemo(() => {
        const counts = new Map();
        for (const q of allQuestions) {
            const sid = q.parent_subject_id || q.subject_id;
            const sname = q.parent_subject || q.subject;
            if (!sid || !sname) continue;
            if (!counts.has(sid)) {
                counts.set(sid, {
                    id: sid,
                    label: cleanSubjectTitle(sname),
                    count: 0,
                    childrenMap: new Map(),
                });
            }
            const entry = counts.get(sid);
            entry.count += 1;
            if (q.parent_subject_id && q.subject_id && q.subject && q.subject_id !== sid) {
                if (!entry.childrenMap.has(q.subject_id)) {
                    entry.childrenMap.set(q.subject_id, {
                        id: q.subject_id,
                        label: cleanSubjectTitle(q.subject),
                        count: 0,
                    });
                }
                entry.childrenMap.get(q.subject_id).count += 1;
            }
        }
        return Array.from(counts.values())
            .map(({ childrenMap, ...rest }) => ({
                ...rest,
                children: Array.from(childrenMap.values()).sort((a, b) => b.count - a.count),
            }))
            .sort((a, b) => b.count - a.count);
    }, [allQuestions]);

    const bookmarkedCount = useMemo(
        () => allQuestions.reduce((acc, q) => acc + (q.is_bookmarked ? 1 : 0), 0),
        [allQuestions]
    );

    const filteredQuestions = useMemo(() => {
        const qStr = searchQuery.trim().toLowerCase();
        return allQuestions.filter((q) => {
            if (showBookmarkedOnly && !q.is_bookmarked) return false;
            if (selectedFolderId !== null && q.original_folder_id !== selectedFolderId) return false;
            if (selectedSubjectId !== null) {
                const sid = q.parent_subject_id || q.subject_id;
                if (sid !== selectedSubjectId && q.subject_id !== selectedSubjectId) return false;
            }
            if (selectedChildSubjectId !== null && q.subject_id !== selectedChildSubjectId) {
                return false;
            }
            if (!qStr) return true;

            const stem = cleanToSearchText(q.question_text).toLowerCase();
            const exp = cleanToSearchText(q.explanation).toLowerCase();
            const optsMatch = (q.options || []).some((o) =>
                cleanToSearchText(o.text).toLowerCase().includes(qStr)
            );
            return stem.includes(qStr) || exp.includes(qStr) || optsMatch || `q${q.position}`.includes(qStr);
        });
    }, [allQuestions, searchQuery, showBookmarkedOnly, selectedFolderId, selectedSubjectId, selectedChildSubjectId]);

    const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / pageSize));
    const safePage = Math.max(1, Math.min(currentPage, totalPages));
    const pageStartIdx = (safePage - 1) * pageSize;
    const pagedQuestions = useMemo(
        () => filteredQuestions.slice(pageStartIdx, pageStartIdx + pageSize),
        [filteredQuestions, pageStartIdx, pageSize]
    );
    const rangeStart = filteredQuestions.length === 0 ? 0 : pageStartIdx + 1;
    const rangeEnd = Math.min(pageStartIdx + pageSize, filteredQuestions.length);

    // Persist view state (showSolutions, lastPage, pageSize)
    useEffect(() => {
        if (!contentId || !viewStateHydrated) return;
        saveEBookletViewState(contentId, {
            showSolutions,
            lastPage: safePage,
            pageSize,
        });
    }, [contentId, viewStateHydrated, showSolutions, safePage, pageSize]);

    // Reset to page 1 when filters change (after initial hydration)
    const didMountFiltersRef = useRef(false);
    useEffect(() => {
        if (!didMountFiltersRef.current) {
            didMountFiltersRef.current = true;
            return;
        }
        setCurrentPage(1);
        flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
    }, [searchQuery, selectedFolderId, selectedSubjectId, selectedChildSubjectId, showBookmarkedOnly]);

    const toggleSolutions = useCallback(() => {
        const anchorIdx = firstVisibleIndexRef.current || 0;
        setShowSolutions((prev) => !prev);
        if (anchorIdx > 0) {
            setTimeout(() => {
                flatListRef.current?.scrollToIndex({
                    index: anchorIdx,
                    animated: false,
                    viewPosition: 0,
                });
            }, 60);
        }
    }, []);

    const toggleBookmark = useCallback(
        async (qId) => {
            let nextState = false;
            setBookletData((prev) => {
                if (!prev) return prev;
                const updatedQs = (prev.questions || []).map((q) => {
                    if (q.id !== qId) return q;
                    nextState = !q.is_bookmarked;
                    return { ...q, is_bookmarked: nextState };
                });
                const bmIds = updatedQs.filter((q) => q.is_bookmarked).map((q) => q.id);
                saveLocalEBookletBookmarks(contentId, bmIds);
                return { ...prev, questions: updatedQs };
            });

            if (memberId) {
                try {
                    await fetch(getApiUrl('/api/student/ebooklet/bookmark'), {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ memberId, questionId: qId }),
                    });
                } catch {
                    // Local bookmark already saved as fallback
                }
            }
        },
        [contentId, memberId]
    );

    const goToPage = useCallback(
        (page) => {
            const clamped = Math.max(1, Math.min(page, totalPages));
            setCurrentPage(clamped);
            setTimeout(() => {
                flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
            }, 30);
        },
        [totalPages]
    );

    const handleChangePageSize = useCallback((nextSize) => {
        setPageSize(nextSize);
        setCurrentPage(1);
        setTimeout(() => {
            flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
        }, 30);
    }, []);

    const handleJumpToIndex = useCallback(
        (idx) => {
            if (filteredQuestions.length === 0) return;
            const safeIdx = Math.max(0, Math.min(idx, filteredQuestions.length - 1));
            const targetPage = Math.floor(safeIdx / pageSize) + 1;
            const indexOnPage = safeIdx % pageSize;
            setCurrentPage(targetPage);
            setTimeout(() => {
                flatListRef.current?.scrollToIndex({
                    index: indexOnPage,
                    animated: true,
                    viewPosition: 0,
                });
            }, 80);
        },
        [filteredQuestions.length, pageSize]
    );

    const selectedFolderLabel =
        folderItems.find((f) => f.id === selectedFolderId)?.label || 'All Folders';
    const selectedSubjectObj = subjectItems.find((s) => s.id === selectedSubjectId);
    const selectedChildObj = selectedSubjectObj?.children?.find((c) => c.id === selectedChildSubjectId);
    const selectedSubjectLabel =
        selectedChildObj?.label || selectedSubjectObj?.label || 'All Subjects';

    return (
        <View style={{ flex: 1, backgroundColor: '#f8fafc' }}>
            <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />

            {/* Unified Mobile Header */}
            <View
                style={{
                    paddingTop: insets.top + 6,
                    paddingBottom: 10,
                    paddingHorizontal: 12,
                    backgroundColor: '#ffffff',
                    borderBottomWidth: 1,
                    borderBottomColor: '#e2e8f0',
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
                                marginRight: 4,
                            }}
                        >
                            <Ionicons name="arrow-back" size={22} color="#0f172a" />
                        </TouchableOpacity>

                        <View style={{ flex: 1, minWidth: 0 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <View
                                    style={{
                                        backgroundColor: '#eef2ff',
                                        paddingHorizontal: 6,
                                        paddingVertical: 1.5,
                                        borderRadius: 5,
                                    }}
                                >
                                    <Text style={{ fontSize: 9.5, fontWeight: '800', color: '#4f46e5' }}>
                                        E-BOOKLET
                                    </Text>
                                </View>
                                <Text style={{ fontSize: 11, fontWeight: '700', color: '#64748b' }}>
                                    {filteredQuestions.length} / {allQuestions.length} Qs{syncingMore ? ' • Syncing...' : ''}
                                </Text>
                            </View>
                            <Text
                                numberOfLines={1}
                                style={{ fontSize: 14.5, fontWeight: '800', color: '#0f172a', marginTop: 1 }}
                            >
                                {bookletData?.title || content?.title || 'PYQ E-Booklet'}
                            </Text>
                        </View>
                    </View>

                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                        <TouchableOpacity
                            onPress={toggleSolutions}
                            style={{
                                width: 34,
                                height: 34,
                                borderRadius: 10,
                                backgroundColor: showSolutions ? '#ecfdf5' : '#f1f5f9',
                                borderWidth: 1,
                                borderColor: showSolutions ? '#10b981' : '#cbd5e1',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                            accessibilityLabel="Toggle solutions visibility"
                        >
                            <Ionicons
                                name={showSolutions ? 'eye' : 'eye-off-outline'}
                                size={17}
                                color={showSolutions ? '#059669' : '#475569'}
                            />
                        </TouchableOpacity>

                        {onMarkComplete && (
                            <TouchableOpacity
                                onPress={onMarkComplete}
                                disabled={isMarkingComplete || isCompleted}
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    paddingHorizontal: 10,
                                    height: 34,
                                    borderRadius: 10,
                                    backgroundColor: isCompleted ? 'rgba(16,185,129,0.16)' : '#eff6ff',
                                    borderWidth: 1,
                                    borderColor: isCompleted ? 'rgba(16,185,129,0.5)' : '#2563eb',
                                    gap: 4,
                                }}
                            >
                                {isMarkingComplete ? (
                                    <ActivityIndicator size="small" color="#2563eb" />
                                ) : (
                                    <>
                                        <Ionicons
                                            name={isCompleted ? 'checkmark-circle' : 'checkmark'}
                                            size={15}
                                            color={isCompleted ? '#059669' : '#2563eb'}
                                        />
                                        <Text
                                            style={{
                                                fontSize: 11.5,
                                                fontWeight: '800',
                                                color: isCompleted ? '#059669' : '#2563eb',
                                            }}
                                        >
                                            {isCompleted ? 'Done' : 'Mark Done'}
                                        </Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        )}
                    </View>
                </View>

                {/* Search Input */}
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        backgroundColor: '#f1f5f9',
                        borderRadius: 11,
                        borderWidth: 1,
                        borderColor: '#e2e8f0',
                        paddingHorizontal: 10,
                        height: 38,
                        marginTop: 9,
                    }}
                >
                    <Ionicons name="search" size={16} color="#64748b" />
                    <TextInput
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        placeholder="Search questions, formulas, or Q#..."
                        placeholderTextColor="#94a3b8"
                        style={{ flex: 1, marginLeft: 8, fontSize: 13.5, color: '#0f172a' }}
                    />
                    {searchQuery.length > 0 && (
                        <TouchableOpacity onPress={() => setSearchQuery('')}>
                            <Ionicons name="close-circle" size={16} color="#94a3b8" />
                        </TouchableOpacity>
                    )}
                </View>

                {/* Horizontal Filter Chips */}
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8, paddingTop: 9 }}
                >
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            borderRadius: 10,
                            borderWidth: 1,
                            borderColor: '#cbd5e1',
                            backgroundColor: '#f8fafc',
                            overflow: 'hidden',
                        }}
                    >
                        <TouchableOpacity
                            onPress={() => stepTextZoom(-1)}
                            disabled={textZoom <= ZOOM_STEPS[0]}
                            style={{ paddingHorizontal: 9, paddingVertical: 6, opacity: textZoom <= ZOOM_STEPS[0] ? 0.35 : 1 }}
                        >
                            <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#334155' }}>A-</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={resetTextZoom}
                            style={{ paddingHorizontal: 7, paddingVertical: 6, backgroundColor: '#eef2ff', borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#cbd5e1' }}
                        >
                            <Text style={{ fontSize: 11, fontWeight: '800', color: '#4338ca' }}>
                                {Math.round(textZoom * 100)}%
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={() => stepTextZoom(1)}
                            disabled={textZoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
                            style={{ paddingHorizontal: 9, paddingVertical: 6, opacity: textZoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1] ? 0.35 : 1 }}
                        >
                            <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#334155' }}>A+</Text>
                        </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                        onPress={() => setShowBookmarkedOnly((v) => !v)}
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 5,
                            paddingHorizontal: 11,
                            paddingVertical: 6,
                            borderRadius: 999,
                            backgroundColor: showBookmarkedOnly ? '#fef2f2' : '#f8fafc',
                            borderWidth: 1,
                            borderColor: showBookmarkedOnly ? '#dc2626' : '#cbd5e1',
                        }}
                    >
                        <Ionicons
                            name={showBookmarkedOnly ? 'bookmark' : 'bookmark-outline'}
                            size={13}
                            color={showBookmarkedOnly ? '#dc2626' : '#475569'}
                        />
                        <Text
                            style={{
                                fontSize: 12,
                                fontWeight: '700',
                                color: showBookmarkedOnly ? '#dc2626' : '#334155',
                            }}
                        >
                            Saved ({bookmarkedCount})
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => setShowFolderSheet(true)}
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 11,
                            paddingVertical: 6,
                            borderRadius: 999,
                            backgroundColor: selectedFolderId !== null ? '#eef2ff' : '#f8fafc',
                            borderWidth: 1,
                            borderColor: selectedFolderId !== null ? '#4f46e5' : '#cbd5e1',
                            maxWidth: 185,
                        }}
                    >
                        <Text
                            numberOfLines={1}
                            style={{
                                fontSize: 12,
                                fontWeight: '700',
                                color: selectedFolderId !== null ? '#4338ca' : '#334155',
                                flexShrink: 1,
                            }}
                        >
                            {selectedFolderLabel}
                        </Text>
                        <Ionicons name="chevron-down" size={13} color="#64748b" style={{ flexShrink: 0 }} />
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => setShowSubjectSheet(true)}
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 11,
                            paddingVertical: 6,
                            borderRadius: 999,
                            backgroundColor: selectedSubjectId !== null ? '#eef2ff' : '#f8fafc',
                            borderWidth: 1,
                            borderColor: selectedSubjectId !== null ? '#4f46e5' : '#cbd5e1',
                            maxWidth: 185,
                        }}
                    >
                        <Text
                            numberOfLines={1}
                            style={{
                                fontSize: 12,
                                fontWeight: '700',
                                color: selectedSubjectId !== null ? '#4338ca' : '#334155',
                                flexShrink: 1,
                            }}
                        >
                            {selectedSubjectLabel}
                        </Text>
                        <Ionicons name="chevron-down" size={13} color="#64748b" style={{ flexShrink: 0 }} />
                    </TouchableOpacity>
                </ScrollView>
            </View>

            {/* Body */}
            {loading ? (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                    <ActivityIndicator size="large" color="#4f46e5" />
                    <Text style={{ fontSize: 13, fontWeight: '600', color: '#64748b' }}>
                        Loading E-Booklet questions...
                    </Text>
                </View>
            ) : error && allQuestions.length === 0 ? (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
                    <Ionicons name="alert-circle-outline" size={40} color="#dc2626" />
                    <Text style={{ fontSize: 15, fontWeight: '800', color: '#0f172a', marginTop: 8 }}>
                        Failed to Load E-Booklet
                    </Text>
                    <Text style={{ fontSize: 12.5, color: '#64748b', textAlign: 'center', marginTop: 4 }}>
                        {error}
                    </Text>
                </View>
            ) : (
                <FlatList
                    ref={flatListRef}
                    data={pagedQuestions}
                    keyExtractor={(item) => String(item.id)}
                    contentContainerStyle={{
                        paddingHorizontal: 0,
                        paddingTop: 0,
                        paddingBottom: 16,
                    }}
                    initialNumToRender={6}
                    maxToRenderPerBatch={4}
                    windowSize={7}
                    removeClippedSubviews={false}
                    maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
                    viewabilityConfig={viewabilityConfigRef.current}
                    onViewableItemsChanged={onViewableItemsChangedRef.current}
                    onScrollToIndexFailed={(info) => {
                        setTimeout(() => {
                            flatListRef.current?.scrollToOffset({
                                offset: info.averageItemLength * info.index,
                                animated: true,
                            });
                        }, 100);
                    }}
                    ListEmptyComponent={
                        <View style={{ paddingVertical: 48, alignItems: 'center' }}>
                            <Text style={{ fontSize: 14, fontWeight: '700', color: '#64748b' }}>
                                No questions match your filters.
                            </Text>
                            <TouchableOpacity
                                onPress={() => {
                                    setSearchQuery('');
                                    setSelectedFolderId(null);
                                    setSelectedSubjectId(null);
                                    setSelectedChildSubjectId(null);
                                    setShowBookmarkedOnly(false);
                                }}
                                style={{
                                    marginTop: 12,
                                    paddingHorizontal: 16,
                                    paddingVertical: 8,
                                    borderRadius: 10,
                                    backgroundColor: '#4f46e5',
                                }}
                            >
                                <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 12.5 }}>
                                    Reset Filters
                                </Text>
                            </TouchableOpacity>
                        </View>
                    }
                    renderItem={({ item }) => (
                        <EBookletQuestionCard
                            question={item}
                            showSolutions={showSolutions}
                            textZoom={textZoom}
                            onToggleBookmark={toggleBookmark}
                            onReport={setReportingQuestion}
                            onImagePress={setZoomImage}
                        />
                    )}
                />
            )}

            {/* Bottom Pagination Bar */}
            {filteredQuestions.length > 0 && (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingHorizontal: 14,
                        paddingTop: 10,
                        paddingBottom: Math.max(insets.bottom, 10),
                        backgroundColor: '#ffffff',
                        borderTopWidth: 1,
                        borderTopColor: '#e2e8f0',
                        gap: 8,
                    }}
                >
                    <TouchableOpacity
                        onPress={() => goToPage(safePage - 1)}
                        disabled={safePage <= 1}
                        activeOpacity={0.8}
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            paddingHorizontal: 12,
                            height: 40,
                            borderRadius: 12,
                            backgroundColor: safePage <= 1 ? '#f1f5f9' : '#eef2ff',
                            opacity: safePage <= 1 ? 0.55 : 1,
                        }}
                    >
                        <Ionicons
                            name="chevron-back"
                            size={16}
                            color={safePage <= 1 ? '#94a3b8' : '#4f46e5'}
                        />
                        <Text
                            style={{
                                marginLeft: 2,
                                fontSize: 13,
                                fontWeight: '700',
                                color: safePage <= 1 ? '#94a3b8' : '#4f46e5',
                            }}
                        >
                            Prev
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => setShowJumpModal(true)}
                        activeOpacity={0.85}
                        style={{
                            flex: 1,
                            height: 40,
                            borderRadius: 12,
                            backgroundColor: '#4f46e5',
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 6,
                            paddingHorizontal: 10,
                        }}
                    >
                        <Ionicons name="locate" size={15} color="#ffffff" />
                        <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 12.5 }} numberOfLines={1}>
                            Page {safePage}/{totalPages} • Q{rangeStart}–{rangeEnd}
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => goToPage(safePage + 1)}
                        disabled={safePage >= totalPages}
                        activeOpacity={0.8}
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            paddingHorizontal: 12,
                            height: 40,
                            borderRadius: 12,
                            backgroundColor: safePage >= totalPages ? '#f1f5f9' : '#eef2ff',
                            opacity: safePage >= totalPages ? 0.55 : 1,
                        }}
                    >
                        <Text
                            style={{
                                marginRight: 2,
                                fontSize: 13,
                                fontWeight: '700',
                                color: safePage >= totalPages ? '#94a3b8' : '#4f46e5',
                            }}
                        >
                            Next
                        </Text>
                        <Ionicons
                            name="chevron-forward"
                            size={16}
                            color={safePage >= totalPages ? '#94a3b8' : '#4f46e5'}
                        />
                    </TouchableOpacity>
                </View>
            )}

            {/* Sheets & Modals */}
            <EBookletFilterSheet
                visible={showFolderSheet}
                onClose={() => setShowFolderSheet(false)}
                title="Filter by Exam / Folder"
                items={folderItems}
                selectedId={selectedFolderId}
                onSelect={setSelectedFolderId}
                allLabel="All Folders"
                totalCount={allQuestions.length}
            />

            <EBookletFilterSheet
                visible={showSubjectSheet}
                onClose={() => setShowSubjectSheet(false)}
                title="Filter by Subject / Chapter"
                items={subjectItems}
                selectedId={selectedSubjectId}
                selectedChildId={selectedChildSubjectId}
                onSelect={(id, childId) => {
                    setSelectedSubjectId(id);
                    setSelectedChildSubjectId(childId ?? null);
                }}
                allLabel="All Subjects"
                totalCount={allQuestions.length}
            />

            <EBookletJumpModal
                visible={showJumpModal}
                onClose={() => setShowJumpModal(false)}
                totalCount={filteredQuestions.length}
                currentPage={safePage}
                totalPages={totalPages}
                pageSize={pageSize}
                onJumpToIndex={handleJumpToIndex}
                onJumpToPage={goToPage}
                onChangePageSize={handleChangePageSize}
            />

            <EBookletReportModal
                visible={Boolean(reportingQuestion)}
                onClose={() => setReportingQuestion(null)}
                question={reportingQuestion}
                memberId={memberId}
            />

            <ImageZoomModal
                visible={Boolean(zoomImage)}
                imageData={zoomImage}
                onClose={() => setZoomImage(null)}
            />
        </View>
    );
}
