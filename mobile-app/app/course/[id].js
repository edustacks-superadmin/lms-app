import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Image, Dimensions, Linking, Platform, FlatList, Alert, TextInput } from 'react-native';
import PdfViewer from '../../components/PdfViewer';
import ExamViewer from '../../components/ExamViewer';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { ResizeMode, Video } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { getApiUrl } from '../../config/organization';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, measure, runOnUI, useDerivedValue, useAnimatedRef } from 'react-native-reanimated';

// Helper component for Accordion Section
const ChapterAccordion = ({ chapter, index, isExpanded, onToggle, onContentPress, currentContentId, progressMap = {}, examStatusMap = {}, contentFilter = 'all' }) => {
    const { isDark, colors } = useTheme();
    const listRef = useAnimatedRef();
    const heightValue = useSharedValue(0);
    const opacityValue = useSharedValue(0);

    const open = isExpanded;

    const completedCount = chapter.contents?.filter(c => {
        if (c.type === 'exam') {
            return Boolean(examStatusMap[c.id]?.hasAttempted);
        }
        return Boolean(progressMap[c.id]?.completed);
    }).length || 0;
    const isChapterCompleted = (chapter.contents?.length || 0) > 0 && completedCount === chapter.contents.length;

    // Filter contents based on active contentFilter
    const displayedContents = useMemo(() => {
        if (!chapter.contents || chapter.contents.length === 0) return [];
        if (contentFilter === 'pending') {
            return chapter.contents.filter(c => {
                if (c.type === 'exam') return !examStatusMap[c.id]?.hasAttempted;
                return !progressMap[c.id]?.completed;
            });
        }
        if (contentFilter === 'completed') {
            return chapter.contents.filter(c => {
                if (c.type === 'exam') return Boolean(examStatusMap[c.id]?.hasAttempted);
                return Boolean(progressMap[c.id]?.completed);
            });
        }
        return chapter.contents;
    }, [chapter.contents, contentFilter, examStatusMap, progressMap]);

    // Derived value ensuring UI updates happen on UI thread 
    const progress = useDerivedValue(() =>
        open ? withTiming(1) : withTiming(0)
    );

    useEffect(() => {
        if (open) {
            const count = Math.max(displayedContents?.length || 0, 1);
            heightValue.value = withTiming(count * 74 + 30);
            opacityValue.value = withTiming(1);
        } else {
            heightValue.value = withTiming(0);
            opacityValue.value = withTiming(0);
        }
    }, [open, displayedContents?.length]);

    const animatedStyle = useAnimatedStyle(() => ({
        height: heightValue.value,
        opacity: opacityValue.value,
        overflow: 'hidden',
    }));

    return (
        <View style={{ backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1 }}>
            <TouchableOpacity
                activeOpacity={0.7}
                onPress={onToggle}
                style={{
                    backgroundColor: isDark
                        ? (isChapterCompleted ? '#064e3b' : isExpanded ? '#172554' : colors.surface)
                        : undefined,
                }}
                className={`p-4 flex-row items-center justify-between ${!isDark ? (isChapterCompleted ? 'bg-emerald-50/20' : isExpanded ? 'bg-blue-50/40' : 'bg-white') : ''}`}
            >
                <View className="flex-row items-center flex-1 pr-4">
                    <View className={`w-10 h-10 rounded-lg items-center justify-center mr-3 border ${
                        isChapterCompleted
                            ? 'bg-emerald-50 border-emerald-200'
                            : isExpanded
                            ? 'bg-blue-100 border-blue-200'
                            : 'bg-blue-50 border-blue-100'
                    }`}>
                        <Ionicons
                            name={isChapterCompleted ? "checkmark-circle" : isExpanded ? "folder-open" : "folder"}
                            size={22}
                            color={isChapterCompleted ? "#059669" : "#2563EB"}
                        />
                    </View>
                    <View className="flex-1">
                        <Text
                            style={{ color: isDark ? (isChapterCompleted ? '#6ee7b7' : isExpanded ? '#93c5fd' : colors.text) : undefined }}
                            className={`font-semibold text-[15px] ${!isDark ? (isChapterCompleted ? 'text-emerald-950 font-bold' : isExpanded ? 'text-blue-800' : 'text-slate-800') : (isChapterCompleted ? 'font-bold' : '')}`}
                        >
                            {chapter.name}
                        </Text>
                        <View className="flex-row items-center mt-0.5">
                            <Text className="text-xs text-slate-500">
                                {chapter.contents?.length || 0} Contents
                            </Text>
                            {completedCount > 0 && (
                                <Text className="text-xs text-emerald-600 font-semibold ml-1">
                                    • {completedCount}/{chapter.contents?.length} Completed
                                </Text>
                            )}
                        </View>
                    </View>
                </View>
                <Ionicons
                    name={isExpanded ? "chevron-up" : "chevron-down"}
                    size={20}
                    color={isChapterCompleted ? "#059669" : isExpanded ? "#2563EB" : "#94a3b8"}
                />
            </TouchableOpacity>

            <Animated.View style={animatedStyle}>
                <View style={{ backgroundColor: isDark ? colors.bg : undefined, borderTopColor: colors.border, borderTopWidth: 1 }} className={!isDark ? 'bg-slate-50/50' : ''}>
                    {displayedContents?.length > 0 ? (
                        displayedContents.map((content, idx) => {
                            const isSelected = currentContentId === content.id;
                            const isExam = content.type === 'exam';
                            const examStatus = isExam ? examStatusMap[content.id] : null;

                            let isCompleted = false;
                            let isInProgress = false;

                            if (isExam) {
                                isCompleted = Boolean(examStatus?.hasAttempted);
                                isInProgress = !isCompleted && Boolean(examStatus?.inProgress);
                            } else {
                                const progress = progressMap[content.id];
                                isCompleted = Boolean(progress?.completed);
                                isInProgress = !isCompleted && ((progress?.viewCount || 0) > 0);
                            }

                            let iconName = 'document-text-outline';
                            let iconColor = '#64748b';

                            if (content.type === 'video') {
                                iconName = isCompleted ? 'play-circle' : 'play-circle-outline';
                                iconColor = isCompleted ? '#059669' : '#4f46e5';
                            } else if (content.type === 'pdf') {
                                iconName = isCompleted ? 'document-text' : 'document-text-outline';
                                iconColor = isCompleted ? '#059669' : '#ef4444';
                            } else if (content.type === 'exam') {
                                iconName = isCompleted ? 'clipboard' : 'clipboard-outline';
                                iconColor = isCompleted ? '#059669' : '#f59e0b';
                            } else if (content.type === 'ebooklet') {
                                iconName = isCompleted ? 'book' : 'book-outline';
                                iconColor = isCompleted ? '#059669' : '#9333ea';
                            } else if (content.type === 'enotes') {
                                iconName = isCompleted ? 'reader' : 'reader-outline';
                                iconColor = isCompleted ? '#059669' : '#4f46e5';
                            }

                            return (
                                <TouchableOpacity
                                    key={content.id}
                                    onPress={() => onContentPress(content)}
                                    style={{
                                        backgroundColor: isDark
                                            ? (isSelected ? '#172554' : colors.card)
                                            : undefined,
                                        borderBottomColor: colors.border,
                                        borderBottomWidth: idx < displayedContents.length - 1 ? 1 : 0,
                                    }}
                                    className={`flex-row items-center py-3.5 px-4 ${
                                        !isDark ? (isSelected ? 'bg-blue-50/60' : isExam && isCompleted ? 'bg-emerald-50/15' : 'bg-white') : ''
                                    }`}
                                >
                                    {/* Single Status-Tinted Icon Tile */}
                                    <View className={`relative w-9 h-9 rounded-xl items-center justify-center mr-3 border ${
                                        isCompleted
                                            ? 'bg-emerald-50 border-emerald-200'
                                            : isInProgress
                                            ? (isExam ? 'bg-amber-50 border-amber-200' : 'bg-blue-50 border-blue-200')
                                            : 'bg-slate-50 border-slate-200'
                                    }`}>
                                        <Ionicons name={iconName} size={18} color={iconColor} />
                                        {isCompleted && (
                                            <View className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-600 items-center justify-center border border-white">
                                                <Ionicons name="checkmark" size={10} color="#ffffff" />
                                            </View>
                                        )}
                                        {!isCompleted && isInProgress && (
                                            <View className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-white ${
                                                isExam ? 'bg-amber-500' : 'bg-blue-600'
                                            }`} />
                                        )}
                                    </View>

                                    {/* Title and Subtitle Info */}
                                    <View className="flex-1 mr-2.5">
                                        <Text
                                            numberOfLines={3}
                                            style={{ color: isDark ? (isSelected ? '#93c5fd' : colors.text) : undefined }}
                                            className={`text-sm leading-5 ${!isDark ? (isSelected ? 'text-blue-700 font-semibold' : isCompleted ? 'text-slate-900 font-medium' : 'text-slate-700') : (isSelected ? 'font-semibold' : isCompleted ? 'font-medium' : '')}`}
                                        >
                                            {content.title}
                                        </Text>

                                        {isExam && (
                                            <View className="flex-row items-center mt-1 flex-wrap">
                                                {isCompleted ? (
                                                    <View className="flex-row items-center">
                                                        <Ionicons name="trophy" size={11} color="#059669" style={{ marginRight: 3 }} />
                                                        <Text className="text-[11px] font-bold text-emerald-700">
                                                            Score: {examStatus.bestScore ?? 0}/{examStatus.totalMarks || '?'} ({examStatus.percentage}%)
                                                        </Text>
                                                        <Text className="text-[10px] text-slate-400 mx-1">•</Text>
                                                        <Text className="text-[11px] text-slate-500 font-medium">
                                                            {examStatus.attemptsCount} {examStatus.attemptsCount === 1 ? 'attempt' : 'attempts'}
                                                        </Text>
                                                    </View>
                                                ) : isInProgress ? (
                                                    <Text className="text-[11px] font-semibold text-amber-600">
                                                        In Progress • Tap to resume
                                                    </Text>
                                                ) : (
                                                    <Text className="text-[11px] text-slate-400">
                                                        {content.exams?.number_of_questions ? `${content.exams.number_of_questions} Qs` : ''}
                                                        {content.exams?.duration_minutes ? ` • ${content.exams.duration_minutes} mins` : ''}
                                                        {content.exams?.total_marks ? ` • ${content.exams.total_marks} Marks` : ''}
                                                    </Text>
                                                )}
                                            </View>
                                        )}
                                    </View>

                                    {/* Single Clean Right-Side Pill */}
                                    {!isExam && isCompleted ? (
                                        <View className="flex-row items-center bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                                            <Ionicons name="checkmark" size={11} color="#059669" style={{ marginRight: 2 }} />
                                            <Text className="text-[10px] text-emerald-700 font-bold">Done</Text>
                                        </View>
                                    ) : !isExam && isInProgress ? (
                                        <View className="flex-row items-center bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                                            <Text className="text-[10px] text-blue-700 font-semibold">Resume</Text>
                                        </View>
                                    ) : !isExam ? (
                                        <>
                                            {content.type === 'video' && (
                                                <Text className="text-[10px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md font-medium">
                                                    Video
                                                </Text>
                                            )}
                                            {content.type === 'ebooklet' && (
                                                <Text className="text-[10px] text-purple-600 bg-purple-50 px-2 py-0.5 rounded-md font-medium">
                                                    E-Booklet
                                                </Text>
                                            )}
                                            {content.type === 'enotes' && (
                                                <Text className="text-[10px] text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md font-medium">
                                                    eNotes
                                                </Text>
                                            )}
                                            {content.type === 'pdf' && (
                                                <Text className="text-[10px] text-red-600 bg-red-50 px-2 py-0.5 rounded-md font-medium">
                                                    PDF
                                                </Text>
                                            )}
                                        </>
                                    ) : null}

                                    {/* Exam Status Pill on the Right */}
                                    {isExam && isCompleted && (
                                        <View className="flex-row items-center bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                                            <Ionicons name="checkmark-circle" size={11} color="#059669" style={{ marginRight: 2 }} />
                                            <Text className="text-[10px] text-emerald-700 font-bold">Attempted</Text>
                                        </View>
                                    )}
                                    {isExam && isInProgress && (
                                        <View className="flex-row items-center bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                                            <Text className="text-[10px] text-amber-700 font-bold">Resume</Text>
                                        </View>
                                    )}
                                    {isExam && !isCompleted && !isInProgress && (
                                        <View className="flex-row items-center bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                                            <Text className="text-[10px] text-blue-700 font-semibold">Start Test</Text>
                                        </View>
                                    )}
                                </TouchableOpacity>
                            );
                        })
                    ) : (
                        <View className="p-4 items-center">
                            <Text className="text-slate-400 text-sm italic">
                                {contentFilter === 'pending'
                                    ? 'All items in this chapter completed ✓'
                                    : contentFilter === 'completed'
                                    ? 'No completed items in this chapter yet'
                                    : 'No content in this chapter'}
                            </Text>
                        </View>
                    )}
                </View>
            </Animated.View>
        </View>
    );
};

// Tab definitions
const TABS = [
    { id: 'learn', label: 'Learn', icon: 'book-outline' },
    { id: 'running', label: 'Running', icon: 'play-circle-outline' },
    { id: 'upcoming', label: 'Upcoming', icon: 'time-outline' },
    { id: 'leaderboard', label: 'Progress', icon: 'stats-chart-outline' },
];

export default function CoursePlayer() {
    const { isDark, colors } = useTheme();
    const { id } = useLocalSearchParams();
    const router = useRouter();

    const [course, setCourse] = useState(null);
    const [chapters, setChapters] = useState([]);
    const [currentParentChapter, setCurrentParentChapter] = useState(null);
    const [loading, setLoading] = useState(true);
    const [activeChapterId, setActiveChapterId] = useState(null);
    const [activeTab, setActiveTab] = useState('learn');
    const [examSearch, setExamSearch] = useState('');
    const [bestUpgrade, setBestUpgrade] = useState(null);
    const [examFilter, setExamFilter] = useState('all'); // 'all' | 'available' | 'completed'

    // Exams & Study Progress data
    const [allExams, setAllExams] = useState([]);
    const [leaderboard, setLeaderboard] = useState([]);
    const [leaderboardLoading, setLeaderboardLoading] = useState(false);
    const [contentProgressMap, setContentProgressMap] = useState({});
    const [examStatusMap, setExamStatusMap] = useState({});
    const [contentFilter, setContentFilter] = useState('all'); // 'all' | 'pending' | 'completed'
    const [myStudyStats, setMyStudyStats] = useState(null);
    const trackedCourseIdRef = useRef(null);

    useFocusEffect(
        useCallback(() => {
            fetchCourseDetails();
        }, [id])
    );

    const fetchCourseDetails = async () => {
        const cacheKey = `@course_detail_cache_v1_${id}`;
        try {
            // Hydrate cached course + chapters immediately for instant render
            try {
                const rawCache = await AsyncStorage.getItem(cacheKey);
                if (rawCache) {
                    const parsed = JSON.parse(rawCache);
                    if (parsed?.course && Array.isArray(parsed?.chapters)) {
                        setCourse(parsed.course);
                        setChapters(parsed.chapters);
                        setLoading(false);
                    }
                }
            } catch {}

            // 1. Fetch Course, Chapters, Session, and Cached Member ID in parallel
            const [courseRes, chaptersRes, sessionRes, cachedMid] = await Promise.all([
                supabase.from('courses').select('*').eq('id', id).single(),
                supabase
                    .from('chapters')
                    .select('id, name, order, parent_id, icon')
                    .eq('course_id', id)
                    .order('order', { ascending: true }),
                supabase.auth.getSession(),
                AsyncStorage.getItem('app_logged_in_member_id').catch(() => null)
            ]);

            const { data: courseData, error: courseError } = courseRes;
            if (courseError) throw courseError;

            // Check Platform restriction
            const mobileAllowed = (courseData.allowed_platforms && Array.isArray(courseData.allowed_platforms)) ? courseData.allowed_platforms.includes('mobile') : (courseData.platform_availability && typeof courseData.platform_availability === 'object' ? courseData.platform_availability.mobile !== false : true);
            if (!mobileAllowed) {
                alert('This content is not available on the mobile app. Please access it via the web browser.');
                if (router.canGoBack()) {
                    router.back();
                } else {
                    navigateToMyCourses();
                }
                return;
            }

            setCourse(courseData);

            // Resolve Student identity (prefer cached memberId; fallback to members lookup)
            let memberId = cachedMid ? parseInt(cachedMid, 10) : null;
            const user = sessionRes?.data?.session?.user || null;
            if (!memberId && user?.email) {
                const { data: member } = await supabase
                    .from('members')
                    .select('id')
                    .ilike('email', user.email)
                    .maybeSingle();
                if (member?.id) {
                    memberId = member.id;
                    AsyncStorage.setItem('app_logged_in_member_id', String(member.id)).catch(() => {});
                }
            }

            if (memberId && trackedCourseIdRef.current !== String(id)) {
                trackedCourseIdRef.current = String(id);
                supabase.rpc('track_course_open', {
                    p_member_id: memberId,
                    p_course_id: Number(id)
                }).then(() => {}, () => {});
            }

            if (memberId) {
                fetch(getApiUrl(`/api/student/upgrade-options?memberId=${memberId}&courseId=${id}`))
                    .then(r => r.json())
                    .then(d => {
                        if (d?.success && d?.bestUpgrade) setBestUpgrade(d.bestUpgrade);
                        else setBestUpgrade(null);
                    })
                    .catch(() => {});
            }

            const { data: chaptersData, error: chaptersError } = chaptersRes;
            if (chaptersError) throw chaptersError;

            if (!chaptersData?.length) {
                setChapters([]);
                return;
            }

            const chapterIds = chaptersData.map(c => c.id);

            // 2. Fetch lightweight contents (omit heavy url/description JSON), enrollment, attempts, progress & bookmarks in parallel
            const [contentsRes, enrollmentRes, attemptsRes, progressRes, bookmarksRes] = await Promise.all([
                supabase
                    .from('chapter_contents')
                    .select('id, chapter_id, title, type, order, exam_id, duration, is_locked, free_preview, available_from, exams(id, title, duration_minutes, total_marks, number_of_questions, max_attempts)')
                    .in('chapter_id', chapterIds)
                    .order('order', { ascending: true }),
                memberId
                    ? supabase
                        .from('enrollments')
                        .select('enrolled_at, expires_at, status')
                        .eq('member_id', memberId)
                        .eq('course_id', id)
                        .maybeSingle()
                    : Promise.resolve({ data: null }),
                memberId
                    ? supabase
                        .from('exam_attempts')
                        .select('id, exam_id, score, total_marks, started_at, submitted_at')
                        .eq('member_id', memberId)
                        .order('started_at', { ascending: false })
                        .limit(120)
                    : Promise.resolve({ data: [] }),
                memberId
                    ? supabase
                        .from('content_progress')
                        .select('content_id, completed, view_count, updated_at')
                        .eq('member_id', memberId)
                        .eq('course_id', id)
                    : Promise.resolve({ data: [] }),
                memberId
                    ? supabase
                        .from('bookmarks')
                        .select('id', { count: 'exact', head: true })
                        .eq('member_id', memberId)
                    : Promise.resolve({ count: 0 })
            ]);

            const enrollment = enrollmentRes?.data;
            if (!courseData.is_public && enrollment?.expires_at && new Date(enrollment.expires_at) < new Date()) {
                Alert.alert(
                    '🔒 Access Expired',
                    'Your validity for this course has expired. Please repurchase from the store to renew access.',
                    [{ text: 'OK', onPress: () => router.canGoBack() ? router.back() : router.replace('/(drawer)/home') }]
                );
                return;
            }

            const enrollmentCycleStart = enrollment?.enrolled_at ? new Date(enrollment.enrolled_at) : null;
            const { data: contentsData, error: contentsError } = contentsRes;

            if (!contentsError) {
                const chaptersWithContents = chaptersData.map(chapter => ({
                    ...chapter,
                    contents: contentsData.filter(c => c.chapter_id === chapter.id)
                }));
                setChapters(chaptersWithContents);
                AsyncStorage.setItem(cacheKey, JSON.stringify({
                    course: courseData,
                    chapters: chaptersWithContents,
                })).catch(() => {});

                const attemptsByExam = {};
                (attemptsRes?.data || []).forEach(att => {
                    if (!attemptsByExam[att.exam_id]) {
                        attemptsByExam[att.exam_id] = [];
                    }
                    attemptsByExam[att.exam_id].push(att);
                });

                const progressMap = {};
                let completedContentsCount = 0;
                let viewedContentsCount = 0;
                let latestProgressTime = null;

                (progressRes?.data || []).forEach(p => {
                    const isComp = Boolean(p.completed);
                    const vCount = p.view_count || 0;
                    progressMap[p.content_id] = {
                        completed: isComp,
                        viewCount: vCount,
                        updatedAt: p.updated_at
                    };
                    if (isComp) completedContentsCount++;
                    if (vCount > 0 || isComp) viewedContentsCount++;
                    if (p.updated_at && (!latestProgressTime || new Date(p.updated_at) > new Date(latestProgressTime))) {
                        latestProgressTime = p.updated_at;
                    }
                });
                setContentProgressMap(progressMap);

                    // Build exam status map for all exam contents in the course
                    const examStatus = {};
                    (contentsData || []).forEach(c => {
                        if (c.type === 'exam') {
                            const examId = c.exam_id || c.exams?.id;
                            const allUserAttempts = attemptsByExam[examId] || [];
                            const submittedAttempts = allUserAttempts.filter(a => a.submitted_at);
                            const inProgressAttempt = allUserAttempts.find(a => !a.submitted_at);

                            const cycleSubmittedAttempts = enrollmentCycleStart
                                ? submittedAttempts.filter(a => new Date(a.started_at) >= enrollmentCycleStart)
                                : submittedAttempts;

                            const hasAttempted = cycleSubmittedAttempts.length > 0;
                            let bestScore = null;
                            let latestScore = null;

                            if (cycleSubmittedAttempts.length > 0) {
                                bestScore = Math.max(...cycleSubmittedAttempts.map(a => a.score ?? 0));
                                latestScore = cycleSubmittedAttempts[0].score ?? 0;
                                const latestTime = cycleSubmittedAttempts[0].submitted_at;
                                if (latestTime && (!latestProgressTime || new Date(latestTime) > new Date(latestProgressTime))) {
                                    latestProgressTime = latestTime;
                                }
                            }

                            const totalMarks = c.exams?.total_marks || (cycleSubmittedAttempts[0]?.total_marks) || c.exams?.number_of_questions || 0;
                            const percentage = totalMarks > 0 && bestScore !== null ? Math.round((bestScore / totalMarks) * 100) : 0;

                            examStatus[c.id] = {
                                hasAttempted,
                                inProgress: !hasAttempted && Boolean(inProgressAttempt),
                                attemptsCount: cycleSubmittedAttempts.length,
                                bestScore: bestScore !== null ? parseFloat(Number(bestScore).toFixed(2)) : null,
                                latestScore: latestScore !== null ? parseFloat(Number(latestScore).toFixed(2)) : null,
                                totalMarks,
                                percentage,
                                latestAttemptId: cycleSubmittedAttempts[0]?.id || inProgressAttempt?.id || null
                            };

                            if (hasAttempted) {
                                completedContentsCount++;
                                viewedContentsCount++;
                            } else if (inProgressAttempt) {
                                viewedContentsCount++;
                            }
                        }
                    });
                    setExamStatusMap(examStatus);

                    // Bookmarks count from parallel fetch
                    const bookmarksCount = bookmarksRes?.count || 0;

                    const totalCourseContents = contentsData?.length || 0;
                    const compPct = totalCourseContents > 0 ? Math.round((completedContentsCount / totalCourseContents) * 100) : 0;
                    setMyStudyStats({
                        totalContents: totalCourseContents,
                        completedContents: completedContentsCount,
                        viewedContents: viewedContentsCount,
                        completionPercentage: compPct,
                        bookmarksCount,
                        lastStudiedAt: latestProgressTime
                    });

                    // Extract exams from contents with attempt status
                    const exams = contentsData
                        .filter(c => c.type === 'exam' && c.exams)
                        .map(c => {
                            const exam = { ...c.exams, content_id: c.id, content_title: c.title };
                            const userAttempts = attemptsByExam[exam.id] || [];
                            const submittedAttempts = userAttempts.filter(a => a.submitted_at);

                            const cycleSubmittedAttempts = enrollmentCycleStart
                                ? submittedAttempts.filter(a => new Date(a.started_at) >= enrollmentCycleStart)
                                : submittedAttempts;

                            const isCompleted = cycleSubmittedAttempts.length > 0;

                            let bestScore = null;
                            let latestScore = null;
                            let latestAttemptId = null;

                            if (cycleSubmittedAttempts.length > 0) {
                                bestScore = Math.max(...cycleSubmittedAttempts.map(a => a.score ?? 0));
                                latestScore = cycleSubmittedAttempts[0].score ?? 0;
                                latestAttemptId = cycleSubmittedAttempts[0].id;
                            } else if (submittedAttempts.length > 0) {
                                latestAttemptId = submittedAttempts[0].id;
                            }

                            const maxAttempts = exam.max_attempts || 0;
                            const canRetake = maxAttempts === 0 || cycleSubmittedAttempts.length < maxAttempts;

                            return {
                                ...exam,
                                isCompleted,
                                hasCompleted: isCompleted,
                                attemptsCount: cycleSubmittedAttempts.length,
                                bestScore: bestScore !== null ? parseFloat(Number(bestScore).toFixed(2)) : null,
                                latestScore: latestScore !== null ? parseFloat(Number(latestScore).toFixed(2)) : null,
                                latestAttemptId,
                                canRetake,
                            };
                        });
                    setAllExams(exams);

                    // Auto-expand first chapter
                    if (chaptersWithContents.length > 0) {
                        setActiveChapterId(chaptersWithContents[0].id);
                    }
                } else {
                    setChapters(chaptersData);
                }

        } catch (error) {
            console.error('Error fetching course:', error);
        } finally {
            setLoading(false);
        }
    };

    const fetchLeaderboard = async () => {
        if (leaderboard.length > 0) return; // Already fetched
        setLeaderboardLoading(true);

        try {
            // Get exam IDs for this course
            const examIds = allExams.map(e => e.id);
            if (examIds.length === 0) {
                // Non-exam course (PYQ / E-Notes / Quick Revision): Rank by study activity!
                let progressRows = [];
                try {
                    const { data: joinData, error: joinErr } = await supabase
                        .from('content_progress')
                        .select('member_id, completed, view_count, updated_at, members(id, display_name, first_name, last_name, photo_url)')
                        .eq('course_id', id);

                    if (!joinErr && joinData && joinData.length > 0) {
                        progressRows = joinData;
                    } else {
                        const { data: rawProgress } = await supabase
                            .from('content_progress')
                            .select('member_id, completed, view_count, updated_at')
                            .eq('course_id', id);

                        if (rawProgress && rawProgress.length > 0) {
                            const uIds = Array.from(new Set(rawProgress.map(r => r.member_id).filter(Boolean)));
                            const { data: mData } = await supabase
                                .from('members')
                                .select('id, display_name, first_name, last_name, photo_url')
                                .in('id', uIds);

                            const mMap = {};
                            (mData || []).forEach(m => { mMap[m.id] = m; });
                            progressRows = rawProgress.map(r => ({
                                ...r,
                                members: mMap[r.member_id] || null
                            }));
                        }
                    }
                } catch (e) {
                    console.error('Error fetching activity progress:', e);
                }

                // Aggregate by member
                const memberMap = {};
                progressRows.forEach(row => {
                    const mId = row.member_id;
                    if (!mId) return;
                    if (!memberMap[mId]) {
                        const name = row.members?.display_name || `${row.members?.first_name || ''} ${row.members?.last_name || ''}`.trim() || 'Anonymous Student';
                        memberMap[mId] = {
                            member_id: mId,
                            name,
                            photo_url: row.members?.photo_url,
                            completedCount: 0,
                            viewedCount: 0,
                            total: 0
                        };
                    }
                    if (row.completed) {
                        memberMap[mId].completedCount += 1;
                    }
                    if (row.view_count > 0 || row.completed) {
                        memberMap[mId].viewedCount += 1;
                    }
                });

                Object.values(memberMap).forEach(m => {
                    // Points formula: 10 pts per completed unit + 1 pt per opened unit
                    m.total = (m.completedCount * 10) + m.viewedCount;
                });

                const ranked = Object.values(memberMap)
                    .filter(m => m.total > 0)
                    .sort((a, b) => b.total - a.total || b.completedCount - a.completedCount)
                    .map((m, idx) => ({ ...m, rank: idx + 1, isActivity: true }));

                setLeaderboard(ranked);
                return;
            }

            // Get all attempts for these exams, grouped by member with best scores
            const { data: attempts, error } = await supabase
                .from('exam_attempts')
                .select('member_id, score, exam_id, members!exam_attempts_member_id_fkey(id, display_name, first_name, last_name, photo_url)')
                .in('exam_id', examIds)
                .not('submitted_at', 'is', null);

            if (error) throw error;

            // Aggregate: for each member, sum their best score per exam
            const memberScores = {};
            attempts.forEach(att => {
                const memberId = att.member_id;
                if (!memberScores[memberId]) {
                    memberScores[memberId] = {
                        member_id: memberId,
                        name: att.members?.display_name || `${att.members?.first_name || ''} ${att.members?.last_name || ''}`.trim() || 'Unknown',
                        photo_url: att.members?.photo_url,
                        scores: {}, // exam_id -> best score
                        total: 0
                    };
                }
                const currentBest = memberScores[memberId].scores[att.exam_id] || 0;
                if (att.score > currentBest) {
                    memberScores[memberId].scores[att.exam_id] = att.score;
                }
            });

            // Calculate totals
            Object.values(memberScores).forEach(m => {
                const totalRaw = Object.values(m.scores).reduce((sum, s) => sum + (Number(s) || 0), 0);
                m.total = Math.round(totalRaw * 100) / 100;
            });

            // Sort by total descending
            const ranked = Object.values(memberScores)
                .sort((a, b) => b.total - a.total)
                .map((m, idx) => ({ ...m, rank: idx + 1 }));

            setLeaderboard(ranked);
        } catch (error) {
            console.error('Error fetching leaderboard:', error);
        } finally {
            setLeaderboardLoading(false);
        }
    };

    useEffect(() => {
        // Progress analytics are computed locally from private student data; no public leaderboard fetch needed.
    }, [activeTab]);

    const progressAnalytics = useMemo(() => {
        const now = Date.now();
        const DAY_MS = 24 * 60 * 60 * 1000;

        const unitBreakdown = (chapters || []).map((ch) => {
            const contents = ch.contents || [];
            const total = contents.length;
            let completed = 0;
            let latestUpdatedAt = null;

            contents.forEach((c) => {
                const isDone = c.type === 'exam'
                    ? Boolean(examStatusMap[c.id]?.hasAttempted)
                    : Boolean(contentProgressMap[c.id]?.completed);
                if (isDone) completed += 1;
                const ts = contentProgressMap[c.id]?.updatedAt;
                if (ts && (!latestUpdatedAt || new Date(ts) > new Date(latestUpdatedAt))) {
                    latestUpdatedAt = ts;
                }
            });

            const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
            const isRevisionDue = total > 0 && completed === total && latestUpdatedAt && (now - new Date(latestUpdatedAt).getTime() > 14 * DAY_MS);

            return {
                id: ch.id,
                name: ch.name,
                total,
                completed,
                pct,
                latestUpdatedAt,
                isRevisionDue,
            };
        });

        const inProgressUnits = unitBreakdown.filter(u => u.total > 0 && u.completed > 0 && u.completed < u.total);
        const notStartedUnits = unitBreakdown.filter(u => u.total > 0 && u.completed === 0);
        const nextBestUnit = inProgressUnits.sort((a, b) => b.pct - a.pct)[0] || notStartedUnits[0] || null;
        const revisionDueUnits = unitBreakdown.filter(u => u.isRevisionDue);

        // Weekly consistency (last 7 days)
        const daySet = new Set();
        let activeItemsLast7 = 0;
        Object.values(contentProgressMap || {}).forEach((p) => {
            if (!p?.updatedAt) return;
            const ms = new Date(p.updatedAt).getTime();
            if (Number.isFinite(ms) && now - ms <= 7 * DAY_MS) {
                daySet.add(new Date(ms).toISOString().slice(0, 10));
                activeItemsLast7 += 1;
            }
        });

        const totalContents = myStudyStats?.totalContents || 0;
        const completedContents = myStudyStats?.completedContents || 0;
        const remainingContents = Math.max(0, totalContents - completedContents);
        const estimatedDaysAtTwoPerDay = remainingContents > 0 ? Math.max(1, Math.ceil(remainingContents / 2)) : 0;

        const weakExams = (allExams || []).filter(e => e.isCompleted && (e.percentage || 0) < 60);

        return {
            unitBreakdown,
            nextBestUnit,
            revisionDueUnits,
            activeDaysLast7: daySet.size,
            activeItemsLast7,
            remainingContents,
            estimatedDaysAtTwoPerDay,
            weakExams,
        };
    }, [chapters, contentProgressMap, examStatusMap, myStudyStats, allExams]);

    const handleContentPress = (content) => {
        router.push(`/course/content/${content.id}`);
    };

    const handleTakeExam = (exam) => {
        router.push(`/exam/${exam.id}/take?courseId=${id}`);
    };

    const handleReviewExam = (exam) => {
        if (exam.show_answers === false) {
            Alert.alert("Review Not Available", "The administrator has disabled viewing question answers and solutions for this exam.");
            return;
        }
        if (exam.latestAttemptId) {
            router.push(`/exam/${exam.id}/review?attemptId=${exam.latestAttemptId}`);
        } else {
            router.push(`/exam/${exam.id}/review`);
        }
    };

    const handleExamPress = (exam) => {
        if (exam.isCompleted) {
            handleReviewExam(exam);
        } else {
            handleTakeExam(exam);
        }
    };

    // Filter exams by status
    const now = new Date();
    const runningExams = allExams.filter(exam => {
        const start = exam.start_date ? new Date(exam.start_date) : new Date(0);
        const end = exam.end_date ? new Date(exam.end_date) : new Date('2099-12-31');
        return start <= now && now <= end;
    });

    const upcomingExams = allExams.filter(exam => {
        const start = exam.start_date ? new Date(exam.start_date) : null;
        return start && start > now;
    });

    const availableCount = runningExams.filter(e => !e.isCompleted).length;
    const completedCount = runningExams.filter(e => e.isCompleted).length;
    const completedExamsTotal = allExams.filter(e => e.isCompleted).length;
    const pendingExamsTotal = allExams.filter(e => !e.isCompleted).length;

    const filteredRunningExams = runningExams.filter(e => {
        const matchesSearch = !examSearch.trim() || e.title?.toLowerCase().includes(examSearch.toLowerCase());
        if (!matchesSearch) return false;
        if (examFilter === 'available') return !e.isCompleted;
        if (examFilter === 'completed') return e.isCompleted;
        return true;
    });

    const filteredUpcomingExams = upcomingExams.filter(e =>
        !examSearch.trim() || e.title?.toLowerCase().includes(examSearch.toLowerCase())
    );

    if (loading) {
        return (
            <View className="flex-1 bg-slate-50 justify-center items-center">
                <ActivityIndicator size="large" color="#2563EB" />
            </View>
        );
    }

    const renderExamCard = (exam, status, index) => {
        const isRunning = status === 'running';
        const isCompleted = isRunning && Boolean(exam.isCompleted);
        const isAvailable = isRunning && !isCompleted;

        return (
            <View key={`${exam.id}-${exam.content_id || index}`} className="bg-white px-4 py-3.5 border-b border-slate-200">
                {/* Header Row: Course Tag & Status Badge */}
                <View className="flex-row items-center justify-between mb-1.5">
                    <Text className="text-[11px] font-semibold text-blue-600 flex-1 mr-2" numberOfLines={1}>
                        {course?.title || 'Online Test Series'}
                    </Text>

                    {isCompleted && (
                        <View className="flex-row items-center bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                            <Ionicons name="trophy" size={11} color="#059669" />
                            <Text className="text-[11px] font-bold text-emerald-700 ml-1">
                                Score: {exam.bestScore ?? 0}/{exam.total_marks || exam.number_of_questions || '?'}
                            </Text>
                        </View>
                    )}

                    {isAvailable && (
                        <View className="flex-row items-center bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                            <View className="w-1.5 h-1.5 rounded-full bg-blue-600 mr-1" />
                            <Text className="text-[11px] font-semibold text-blue-700">Available</Text>
                        </View>
                    )}

                    {!isRunning && (
                        <View className="flex-row items-center bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200">
                            <Ionicons name="time" size={11} color="#7c3aed" />
                            <Text className="text-[11px] font-semibold text-purple-700 ml-1">Upcoming</Text>
                        </View>
                    )}
                </View>

                {/* Exam Title */}
                <Text className="text-[15px] font-bold text-slate-800 leading-snug mb-1">
                    {exam.title}
                </Text>

                {/* Upcoming Schedule Info (if applicable) */}
                {!isRunning && exam.start_date && (
                    <View className="flex-row items-center bg-purple-50 px-2.5 py-1.5 rounded-lg mb-2 border border-purple-100">
                        <Ionicons name="calendar-outline" size={13} color="#7c3aed" />
                        <Text className="text-xs font-medium text-purple-800 ml-1.5">
                            Starts {new Date(exam.start_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                        </Text>
                    </View>
                )}

                {/* Metadata & Compact Action Row */}
                <View className="flex-row items-center justify-between pt-1">
                    <View className="flex-1 mr-3">
                        <Text className="text-xs text-slate-500 font-medium" numberOfLines={1}>
                            {exam.duration_minutes ? `${exam.duration_minutes} mins` : ''}
                            {exam.duration_minutes && exam.number_of_questions ? '  •  ' : ''}
                            {exam.number_of_questions ? `${exam.number_of_questions} Qs` : ''}
                            {(exam.duration_minutes || exam.number_of_questions) && exam.total_marks ? '  •  ' : ''}
                            {exam.total_marks ? `${exam.total_marks} Marks` : ''}
                        </Text>
                        {Boolean(exam.negative_marking_enabled) && (
                            <Text className="text-[11px] text-rose-600 font-medium mt-0.5">
                                -{exam.negative_marks_per_question ?? 0.33} Negative Marking
                            </Text>
                        )}
                    </View>

                    {/* Compact Action Buttons */}
                    <View className="flex-row items-center gap-2">
                        {isCompleted ? (
                            <>
                                <TouchableOpacity
                                    activeOpacity={0.8}
                                    onPress={() => handleReviewExam(exam)}
                                    className="flex-row items-center justify-center py-1.5 px-3 rounded-lg bg-blue-600 shadow-sm"
                                >
                                    <Ionicons name="eye-outline" size={13} color="#ffffff" />
                                    <Text className="text-white text-xs font-bold ml-1">Review</Text>
                                </TouchableOpacity>

                                {exam.canRetake && (
                                    <TouchableOpacity
                                        activeOpacity={0.8}
                                        onPress={() => handleTakeExam(exam)}
                                        className="flex-row items-center justify-center py-1.5 px-2.5 rounded-lg bg-slate-100 border border-slate-200"
                                    >
                                        <Ionicons name="refresh-outline" size={12} color="#334155" />
                                        <Text className="text-slate-700 text-xs font-bold ml-1">Retake</Text>
                                    </TouchableOpacity>
                                )}
                            </>
                        ) : isAvailable ? (
                            <TouchableOpacity
                                activeOpacity={0.8}
                                onPress={() => handleTakeExam(exam)}
                                className="flex-row items-center justify-center py-1.5 px-3.5 rounded-lg bg-blue-600 shadow-sm"
                            >
                                <Ionicons name="play" size={12} color="#ffffff" />
                                <Text className="text-white text-xs font-bold ml-1">Start Exam</Text>
                            </TouchableOpacity>
                        ) : (
                            <View className="py-1 px-2.5 rounded-lg bg-slate-100 items-center justify-center">
                                <Text className="text-slate-500 text-[11px] font-semibold">Not Started</Text>
                            </View>
                        )}
                    </View>
                </View>
            </View>
        );
    };

    const renderLeaderboardItem = (item, index) => {
        const isTop3 = item.rank <= 3;
        const rankColors = {
            1: { bg: 'bg-amber-100', text: 'text-amber-800', border: 'border-amber-300' },
            2: { bg: 'bg-slate-200', text: 'text-slate-800', border: 'border-slate-300' },
            3: { bg: 'bg-orange-100', text: 'text-orange-800', border: 'border-orange-300' },
        };
        const badge = rankColors[item.rank] || { bg: 'bg-slate-100', text: 'text-slate-600', border: 'border-slate-100' };

        return (
            <View
                key={item.member_id || index}
                className={`mx-3.5 my-1.5 p-3 bg-white rounded-2xl border flex-row items-center justify-between shadow-sm ${
                    isTop3 ? badge.border : 'border-slate-100'
                }`}
            >
                <View className="flex-row items-center flex-1 mr-3">
                    <View className={`w-8 h-8 rounded-full items-center justify-center mr-3 ${badge.bg}`}>
                        <Text className={`font-black text-xs ${badge.text}`}>#{item.rank}</Text>
                    </View>

                    {item.photo_url ? (
                        <Image source={{ uri: item.photo_url }} className="w-9 h-9 rounded-full mr-2.5 bg-slate-100" />
                    ) : (
                        <View className="w-9 h-9 rounded-full bg-blue-100 items-center justify-center mr-2.5">
                            <Text className="text-blue-600 font-bold text-sm">
                                {item.name?.charAt(0)?.toUpperCase() || '?'}
                            </Text>
                        </View>
                    )}

                    <View className="flex-1">
                        <Text className="font-bold text-slate-800 text-sm" numberOfLines={1}>
                            {item.name || 'Anonymous Student'}
                        </Text>
                        {item.isActivity ? (
                            <Text className="text-[11px] text-slate-500 font-medium">
                                {item.completedCount} {item.completedCount === 1 ? 'unit' : 'units'} completed
                            </Text>
                        ) : isTop3 ? (
                            <Text className="text-[10px] text-amber-600 font-bold">Top Performer</Text>
                        ) : null}
                    </View>
                </View>

                <View className="bg-blue-50 px-2.5 py-1 rounded-lg items-end border border-blue-100">
                    <Text className="font-black text-blue-700 text-xs">
                        {item.isActivity ? item.completedCount : parseFloat(Number(item.total || 0).toFixed(1))}
                    </Text>
                    <Text className="text-[9px] text-blue-500 font-medium">
                        {item.isActivity ? (item.completedCount === 1 ? 'unit' : 'units') : 'pts'}
                    </Text>
                </View>
            </View>
        );
    };

    const handleBack = () => {
        if (currentParentChapter) {
            setCurrentParentChapter(null);
            setActiveChapterId(null);
        } else if (router.canGoBack()) {
            router.back();
        } else {
            router.replace('/(drawer)/home');
        }
    };

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
            <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={colors.surface} />

            {/* Header */}
            <View style={{ backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1 }} className="px-4 py-3 flex-row items-center">
                <TouchableOpacity onPress={handleBack} className="mr-3 p-1">
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={{ color: colors.text }} className="text-lg font-bold flex-1" numberOfLines={1}>
                    {course?.title || 'Course Content'}
                </Text>
            </View>

            {/* Tabs */}
            {allExams.length > 0 ? (
                <View style={{ backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1 }} className="flex-row">
                    <TouchableOpacity
                        onPress={() => setActiveTab('learn')}
                        className={`flex-1 py-3 items-center border-b-2 ${activeTab === 'learn' ? 'border-blue-600' : 'border-transparent'}`}
                    >
                        <Text className={`font-semibold text-sm ${activeTab === 'learn' ? 'text-blue-600' : 'text-slate-500'}`}>Learn</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={() => setActiveTab('running')}
                        className={`flex-1 py-3 items-center border-b-2 ${activeTab === 'running' ? 'border-blue-600' : 'border-transparent'}`}
                    >
                        <Text className={`font-semibold text-sm ${activeTab === 'running' ? 'text-blue-600' : 'text-slate-500'}`}>
                            Running ({runningExams.length})
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={() => setActiveTab('upcoming')}
                        className={`flex-1 py-3 items-center border-b-2 ${activeTab === 'upcoming' ? 'border-blue-600' : 'border-transparent'}`}
                    >
                        <Text className={`font-semibold text-sm ${activeTab === 'upcoming' ? 'text-blue-600' : 'text-slate-500'}`}>
                            Upcoming ({upcomingExams.length})
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={() => setActiveTab('leaderboard')}
                        className={`flex-1 py-3 items-center border-b-2 ${activeTab === 'leaderboard' ? 'border-blue-600' : 'border-transparent'}`}
                    >
                        <Text className={`font-semibold text-sm ${activeTab === 'leaderboard' ? 'text-blue-600' : 'text-slate-500'}`}>Progress</Text>
                    </TouchableOpacity>
                </View>
            ) : (
                <View style={{ backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1 }} className="flex-row">
                    <TouchableOpacity
                        onPress={() => setActiveTab('learn')}
                        className={`flex-1 py-3 items-center border-b-2 ${activeTab === 'learn' ? 'border-blue-600' : 'border-transparent'}`}
                    >
                        <Text className={`font-semibold text-sm ${activeTab === 'learn' ? 'text-blue-600' : 'text-slate-500'}`}>Learn</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={() => setActiveTab('leaderboard')}
                        className={`flex-1 py-3 items-center border-b-2 ${activeTab === 'leaderboard' ? 'border-blue-600' : 'border-transparent'}`}
                    >
                        <Text className={`font-semibold text-sm ${activeTab === 'leaderboard' ? 'text-blue-600' : 'text-slate-500'}`}>
                            My Progress
                        </Text>
                    </TouchableOpacity>
                </View>
            )}

            {/* Tab Content */}
            <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 40 }}>
                {activeTab === 'learn' && (
                    <View className="pb-8">
                        {/* Quick Filter Bar when course has tests */}
                        {allExams.length > 0 && (
                            <View className="flex-row items-center px-4 py-2.5 bg-slate-50 border-t border-b border-slate-200">
                                <Text className="text-xs font-semibold text-slate-500 mr-2">Filter:</Text>
                                <TouchableOpacity
                                    activeOpacity={0.7}
                                    onPress={() => setContentFilter('all')}
                                    className={`px-3 py-1 rounded-full mr-1.5 border ${
                                        contentFilter === 'all'
                                            ? 'bg-blue-600 border-blue-600'
                                            : 'bg-white border-slate-200'
                                    }`}
                                >
                                    <Text className={`text-xs font-semibold ${contentFilter === 'all' ? 'text-white' : 'text-slate-600'}`}>
                                        All
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    activeOpacity={0.7}
                                    onPress={() => setContentFilter('pending')}
                                    className={`flex-row items-center px-3 py-1 rounded-full mr-1.5 border ${
                                        contentFilter === 'pending'
                                            ? 'bg-amber-600 border-amber-600'
                                            : 'bg-white border-slate-200'
                                    }`}
                                >
                                    <Text className={`text-xs font-semibold ${contentFilter === 'pending' ? 'text-white' : 'text-slate-600'}`}>
                                        Pending Tests
                                    </Text>
                                    {pendingExamsTotal > 0 && (
                                        <View className={`ml-1.5 px-1.5 py-0.2 rounded-full ${contentFilter === 'pending' ? 'bg-amber-700' : 'bg-amber-100'}`}>
                                            <Text className={`text-[10px] font-bold ${contentFilter === 'pending' ? 'text-white' : 'text-amber-800'}`}>
                                                {pendingExamsTotal}
                                            </Text>
                                        </View>
                                    )}
                                </TouchableOpacity>

                                <TouchableOpacity
                                    activeOpacity={0.7}
                                    onPress={() => setContentFilter('completed')}
                                    className={`flex-row items-center px-3 py-1 rounded-full border ${
                                        contentFilter === 'completed'
                                            ? 'bg-emerald-600 border-emerald-600'
                                            : 'bg-white border-slate-200'
                                    }`}
                                >
                                    <Text className={`text-xs font-semibold ${contentFilter === 'completed' ? 'text-white' : 'text-slate-600'}`}>
                                        Attempted
                                    </Text>
                                    {completedExamsTotal > 0 && (
                                        <View className={`ml-1.5 px-1.5 py-0.2 rounded-full ${contentFilter === 'completed' ? 'bg-emerald-700' : 'bg-emerald-100'}`}>
                                            <Text className={`text-[10px] font-bold ${contentFilter === 'completed' ? 'text-white' : 'text-emerald-800'}`}>
                                                {completedExamsTotal}
                                            </Text>
                                        </View>
                                    )}
                                </TouchableOpacity>
                            </View>
                        )}

                        {/* Course Upgrade Credit Banner */}
                        {bestUpgrade && (
                            <TouchableOpacity
                                activeOpacity={0.88}
                                onPress={() => router.push(`/checkout?productId=${bestUpgrade.product.id}&upgrade=1`)}
                                className="mx-4 mt-3 mb-3 p-3.5 rounded-2xl border border-amber-300 bg-amber-50 flex-row items-center justify-between"
                            >
                                <View className="flex-1 pr-3">
                                    <View className="flex-row items-center mb-1">
                                        <View className="bg-emerald-100 px-2 py-0.5 rounded-full mr-2">
                                            <Text className="text-[10px] font-extrabold text-emerald-800">
                                                ₹{bestUpgrade.creditAmount} ALREADY ADJUSTED
                                            </Text>
                                        </View>
                                    </View>
                                    <Text className="text-sm font-bold text-slate-900" numberOfLines={2}>
                                        Upgrade to {bestUpgrade.product.title}
                                    </Text>
                                    <Text className="text-[11px] text-slate-600 mt-0.5">
                                        Unlock {bestUpgrade.newCoursesCount} more {bestUpgrade.newCoursesCount === 1 ? 'course' : 'courses'} by paying only the difference
                                    </Text>
                                </View>
                                <View className="items-end">
                                    <Text className="text-[11px] text-slate-400 line-through">₹{bestUpgrade.product.price}</Text>
                                    <Text className="text-lg font-black text-amber-800">₹{bestUpgrade.upgradePrice}</Text>
                                    <View className="bg-slate-900 px-2.5 py-1 rounded-lg mt-1">
                                        <Text className="text-[10px] font-bold text-white">Upgrade →</Text>
                                    </View>
                                </View>
                            </TouchableOpacity>
                        )}

                        <View className="bg-white border-t border-slate-200">
                            {/* Breadcrumb when drilled into a parent chapter */}
                            {currentParentChapter && (
                                <TouchableOpacity
                                    onPress={() => {
                                        setCurrentParentChapter(null);
                                        setActiveChapterId(null);
                                    }}
                                    activeOpacity={0.7}
                                    className="flex-row items-center p-3.5 bg-blue-50/60 border-b border-blue-200"
                                >
                                    <View className="w-8 h-8 rounded-full bg-blue-100 items-center justify-center mr-2.5">
                                        <Ionicons name="arrow-back" size={18} color="#2563EB" />
                                    </View>
                                    <View className="flex-1">
                                        <Text className="text-[11px] text-blue-600 font-bold uppercase tracking-wider">
                                            Back to Main Chapters
                                        </Text>
                                        <Text className="text-base font-bold text-slate-800 mt-0.5" numberOfLines={1}>
                                            {currentParentChapter.name}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            )}

                            {/* Parent Chapter direct contents (if any) */}
                            {currentParentChapter && currentParentChapter.contents?.length > 0 && (
                                <ChapterAccordion
                                    index={0}
                                    chapter={currentParentChapter}
                                    isExpanded={activeChapterId === currentParentChapter.id}
                                    onToggle={() => setActiveChapterId(activeChapterId === currentParentChapter.id ? null : currentParentChapter.id)}
                                    onContentPress={handleContentPress}
                                    currentContentId={null}
                                    progressMap={contentProgressMap}
                                    examStatusMap={examStatusMap}
                                    contentFilter={contentFilter}
                                />
                            )}

                            {/* Render Visible Chapters or Sub-chapters */}
                            {(() => {
                                const visibleList = chapters.filter(c =>
                                    currentParentChapter ? c.parent_id === currentParentChapter.id : !c.parent_id
                                );

                                if (visibleList.length === 0) {
                                    return (
                                        <View className="p-8 items-center bg-white border-b border-slate-200">
                                            <Ionicons name="folder-open-outline" size={40} color="#94a3b8" />
                                            <Text className="text-slate-400 text-sm mt-2 font-medium">No contents available</Text>
                                        </View>
                                    );
                                }

                                return visibleList.map((chapter, index) => {
                                    const subChapters = chapters.filter(c => c.parent_id === chapter.id);

                                    // If chapter has sub-chapters, render as Folder Row
                                    if (subChapters.length > 0) {
                                        return (
                                            <TouchableOpacity
                                                key={chapter.id}
                                                activeOpacity={0.7}
                                                onPress={() => {
                                                    setCurrentParentChapter(chapter);
                                                    setActiveChapterId(null);
                                                }}
                                                className="p-4 bg-white flex-row items-center justify-between border-b border-slate-200"
                                            >
                                                <View className="flex-row items-center flex-1 pr-3">
                                                    <View className="w-10 h-10 rounded-lg bg-blue-50 items-center justify-center mr-3 border border-blue-100">
                                                        <Ionicons name="folder" size={22} color="#2563EB" />
                                                    </View>
                                                    <View className="flex-1">
                                                        <Text className="font-bold text-slate-800 text-[15px]">
                                                            {chapter.name}
                                                        </Text>
                                                        <Text className="text-xs text-blue-600 mt-0.5 font-semibold">
                                                            {subChapters.length} Sub-chapters
                                                        </Text>
                                                    </View>
                                                </View>
                                                <View className="w-8 h-8 rounded-full bg-slate-50 items-center justify-center">
                                                    <Ionicons name="chevron-forward" size={18} color="#64748b" />
                                                </View>
                                            </TouchableOpacity>
                                        );
                                    }

                                    // Leaf chapter: Render normal accordion with its contents
                                    return (
                                        <ChapterAccordion
                                            key={chapter.id}
                                            index={index}
                                            chapter={chapter}
                                            isExpanded={activeChapterId === chapter.id}
                                            onToggle={() => setActiveChapterId(activeChapterId === chapter.id ? null : chapter.id)}
                                            onContentPress={handleContentPress}
                                            currentContentId={null}
                                            progressMap={contentProgressMap}
                                            examStatusMap={examStatusMap}
                                            contentFilter={contentFilter}
                                        />
                                    );
                                });
                            })()}
                        </View>
                    </View>
                )}

                {activeTab === 'running' && (
                    <View>
                        {runningExams.length > 2 && (
                            <View className="bg-white px-4 py-2 border-b border-slate-200">
                                <View className="flex-row items-center bg-slate-100 rounded-xl px-3 h-9">
                                    <Ionicons name="search" size={15} color="#94a3b8" />
                                    <TextInput
                                        value={examSearch}
                                        onChangeText={setExamSearch}
                                        placeholder="Search tests..."
                                        placeholderTextColor="#94a3b8"
                                        className="flex-1 text-xs text-slate-800 ml-2 py-0"
                                        style={{ paddingVertical: 0 }}
                                    />
                                    {examSearch.length > 0 && (
                                        <TouchableOpacity onPress={() => setExamSearch('')}>
                                            <Ionicons name="close-circle" size={15} color="#94a3b8" />
                                        </TouchableOpacity>
                                    )}
                                </View>
                            </View>
                        )}

                        {/* Sub-filter Pills */}
                        {runningExams.length > 0 && (
                            <View className="flex-row items-center gap-1.5 px-4 pt-2.5 pb-2.5 bg-white border-b border-slate-200">
                                {[
                                    { key: 'all', label: 'All', count: runningExams.length },
                                    { key: 'available', label: 'Available', count: availableCount },
                                    { key: 'completed', label: 'Completed', count: completedCount },
                                ].map(tab => {
                                    const isActive = examFilter === tab.key;
                                    return (
                                        <TouchableOpacity
                                            key={tab.key}
                                            activeOpacity={0.7}
                                            onPress={() => setExamFilter(tab.key)}
                                            className={`flex-row items-center px-3 py-1.5 rounded-full border ${
                                                isActive
                                                    ? 'bg-blue-600 border-blue-600'
                                                    : 'bg-white border-slate-200'
                                            }`}
                                        >
                                            <Text
                                                className={`text-xs font-semibold ${
                                                    isActive ? 'text-white' : 'text-slate-600'
                                                }`}
                                            >
                                                {tab.label}
                                            </Text>
                                            <View
                                                className={`ml-1.5 px-1.5 py-0.2 rounded-full ${
                                                    isActive ? 'bg-blue-700' : 'bg-slate-100'
                                                }`}
                                            >
                                                <Text
                                                    className={`text-[10px] font-bold ${
                                                        isActive ? 'text-white' : 'text-slate-600'
                                                    }`}
                                                >
                                                    {tab.count}
                                                </Text>
                                            </View>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        )}

                        {filteredRunningExams.length > 0 ? (
                            <View className="bg-white border-t border-slate-200">
                                {filteredRunningExams.map((exam, index) => renderExamCard(exam, 'running', index))}
                            </View>
                        ) : (
                            <View className="items-center py-16 bg-white mx-4 mt-4 rounded-2xl border border-slate-100">
                                <Ionicons name="search-outline" size={42} color="#cbd5e1" />
                                <Text className="text-slate-500 font-semibold mt-3 text-sm">
                                    {examSearch
                                        ? `No tests matching "${examSearch}"`
                                        : examFilter === 'completed'
                                        ? 'No completed tests yet'
                                        : examFilter === 'available'
                                        ? 'No available tests'
                                        : 'No running exams'}
                                </Text>
                                <Text className="text-slate-400 text-xs mt-1">
                                    {examFilter === 'completed'
                                        ? 'Take tests from the Available tab to view results here'
                                        : 'Check back later or explore other subjects'}
                                </Text>
                            </View>
                        )}
                    </View>
                )}

                {activeTab === 'upcoming' && (
                    <View className="pt-2">
                        {upcomingExams.length > 2 && (
                            <View className="mx-3.5 mb-2 flex-row items-center bg-white border border-slate-200 rounded-xl px-3 h-9">
                                <Ionicons name="search" size={15} color="#94a3b8" />
                                <TextInput
                                    value={examSearch}
                                    onChangeText={setExamSearch}
                                    placeholder="Search upcoming tests..."
                                    placeholderTextColor="#94a3b8"
                                    className="flex-1 text-xs text-slate-800 ml-2 py-0"
                                    style={{ paddingVertical: 0 }}
                                />
                                {examSearch.length > 0 && (
                                    <TouchableOpacity onPress={() => setExamSearch('')}>
                                        <Ionicons name="close-circle" size={15} color="#94a3b8" />
                                    </TouchableOpacity>
                                )}
                            </View>
                        )}
                        {filteredUpcomingExams.length > 0 ? (
                            filteredUpcomingExams.map((exam, index) => renderExamCard(exam, 'upcoming', index))
                        ) : (
                            <View className="items-center py-16 bg-white mx-3.5 mt-2 rounded-2xl border border-slate-100">
                                <Ionicons name="time-outline" size={42} color="#cbd5e1" />
                                <Text className="text-slate-500 font-semibold mt-3 text-sm">No upcoming exams</Text>
                                <Text className="text-slate-400 text-xs mt-1">New schedule will appear here when posted</Text>
                            </View>
                        )}
                    </View>
                )}

                {activeTab === 'leaderboard' && (
                    <View className="pt-2 pb-6">
                        {/* 1. Personal Study Progress Overview */}
                        {myStudyStats && (
                            <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }} className="mx-3.5 mb-3 p-4 rounded-2xl shadow-sm">
                                <View className="flex-row items-center justify-between mb-3">
                                    <View className="flex-row items-center">
                                        <View className="w-8 h-8 rounded-lg bg-blue-50 items-center justify-center mr-2.5 border border-blue-100">
                                            <Ionicons name="bar-chart" size={17} color="#2563EB" />
                                        </View>
                                        <View>
                                            <Text className="text-xs font-bold text-slate-500 uppercase tracking-wider">Syllabus Mastery</Text>
                                            <Text style={{ color: colors.text }} className="text-sm font-black">
                                                {myStudyStats.completionPercentage}% Completed
                                            </Text>
                                        </View>
                                    </View>
                                    <View className="px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200">
                                        <Text className="text-[11px] font-bold text-blue-700">
                                            {myStudyStats.completedContents}/{myStudyStats.totalContents} Done
                                        </Text>
                                    </View>
                                </View>

                                {/* Progress Bar */}
                                <View className="h-2.5 bg-slate-100 rounded-full overflow-hidden mb-3.5">
                                    <View
                                        style={{ width: `${Math.min(100, Math.max(0, myStudyStats.completionPercentage))}%` }}
                                        className="h-full bg-blue-600 rounded-full"
                                    />
                                </View>

                                {/* 3 Actionable Stats */}
                                <View className="flex-row justify-between pt-3 border-t border-slate-100">
                                    <View className="flex-1 items-center border-r border-slate-100">
                                        <Text className="text-emerald-600 font-black text-sm">
                                            {myStudyStats.completedContents}
                                        </Text>
                                        <Text className="text-slate-400 text-[10px] uppercase font-semibold mt-0.5">
                                            Completed
                                        </Text>
                                    </View>
                                    <View className="flex-1 items-center border-r border-slate-100">
                                        <Text className="text-amber-600 font-black text-sm">
                                            {progressAnalytics.remainingContents}
                                        </Text>
                                        <Text className="text-slate-400 text-[10px] uppercase font-semibold mt-0.5">
                                            Remaining
                                        </Text>
                                    </View>
                                    <View className="flex-1 items-center">
                                        <Text className="text-blue-600 font-black text-sm">
                                            {myStudyStats.viewedContents}
                                        </Text>
                                        <Text className="text-slate-400 text-[10px] uppercase font-semibold mt-0.5">
                                            Opened
                                        </Text>
                                    </View>
                                </View>
                            </View>
                        )}

                        {/* 2. Next Best Action Card */}
                        {progressAnalytics.nextBestUnit && (
                            <TouchableOpacity
                                activeOpacity={0.85}
                                onPress={() => {
                                    setActiveChapterId(progressAnalytics.nextBestUnit.id);
                                    setActiveTab('learn');
                                }}
                                className="mx-3.5 mb-3 bg-blue-600 p-4 rounded-2xl flex-row items-center justify-between shadow-sm"
                            >
                                <View className="flex-1 pr-3">
                                    <Text className="text-[10px] font-bold uppercase tracking-wider text-blue-100 mb-0.5">
                                        Next Best Action
                                    </Text>
                                    <Text className="text-sm font-bold text-white" numberOfLines={1}>
                                        {progressAnalytics.nextBestUnit.completed > 0
                                            ? `Continue: ${progressAnalytics.nextBestUnit.name}`
                                            : `Start: ${progressAnalytics.nextBestUnit.name}`}
                                    </Text>
                                    <Text className="text-[11px] text-blue-100 mt-0.5">
                                        {progressAnalytics.nextBestUnit.total - progressAnalytics.nextBestUnit.completed} lessons left in this unit ({progressAnalytics.nextBestUnit.pct}% done)
                                    </Text>
                                </View>
                                <View className="bg-white/20 px-3 py-1.5 rounded-xl flex-row items-center">
                                    <Text className="text-xs font-bold text-white mr-1">Study</Text>
                                    <Ionicons name="arrow-forward" size={14} color="#fff" />
                                </View>
                            </TouchableOpacity>
                        )}

                        {/* 3. Weekly Consistency & Exam Pace */}
                        <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }} className="mx-3.5 mb-3 p-4 rounded-2xl shadow-sm">
                            <View className="flex-row items-center mb-2.5">
                                <Ionicons name="flame" size={16} color="#f59e0b" style={{ marginRight: 6 }} />
                                <Text style={{ color: colors.text }} className="font-bold text-sm">Study Pace & Consistency</Text>
                            </View>
                            <View className="flex-row gap-2.5">
                                <View className="flex-1 bg-amber-50/70 border border-amber-200/80 rounded-xl p-3">
                                    <Text className="text-lg font-black text-amber-700">
                                        {progressAnalytics.activeDaysLast7} / 7 Days
                                    </Text>
                                    <Text className="text-[11px] text-amber-800 font-medium mt-0.5">
                                        Active this week ({progressAnalytics.activeItemsLast7} lessons)
                                    </Text>
                                </View>
                                <View className="flex-1 bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-3">
                                    <Text className="text-lg font-black text-emerald-700">
                                        {progressAnalytics.remainingContents === 0
                                            ? '100% Ready'
                                            : `~${progressAnalytics.estimatedDaysAtTwoPerDay} Days`}
                                    </Text>
                                    <Text className="text-[11px] text-emerald-800 font-medium mt-0.5">
                                        {progressAnalytics.remainingContents === 0
                                            ? 'All units completed!'
                                            : 'To finish at 2 lessons/day'}
                                    </Text>
                                </View>
                            </View>
                        </View>

                        {/* 4. Quick Revision Bookmarks Shortcut */}
                        {myStudyStats?.bookmarksCount > 0 && (
                            <TouchableOpacity
                                activeOpacity={0.85}
                                onPress={() => router.push('/(drawer)/bookmarks')}
                                className="mx-3.5 mb-3 bg-purple-50 border border-purple-200 p-3.5 rounded-2xl flex-row items-center justify-between"
                            >
                                <View className="flex-row items-center flex-1 pr-2">
                                    <View className="w-9 h-9 rounded-xl bg-purple-100 items-center justify-center mr-3">
                                        <Ionicons name="bookmark" size={18} color="#7c3aed" />
                                    </View>
                                    <View className="flex-1">
                                        <Text className="text-xs font-bold text-purple-900">Quick Revision Queue</Text>
                                        <Text className="text-[11px] text-purple-700">
                                            {myStudyStats.bookmarksCount} saved items — tap to revise before exam
                                        </Text>
                                    </View>
                                </View>
                                <Ionicons name="chevron-forward" size={18} color="#7c3aed" />
                            </TouchableOpacity>
                        )}

                        {/* 5. Weak-Spot Exam Diagnosis (when course has tests) */}
                        {progressAnalytics.weakExams.length > 0 && (
                            <View className="mx-3.5 mb-3 bg-rose-50/70 border border-rose-200 p-4 rounded-2xl">
                                <View className="flex-row items-center mb-2.5">
                                    <Ionicons name="alert-circle" size={16} color="#e11d48" style={{ marginRight: 6 }} />
                                    <Text className="font-bold text-rose-900 text-sm">Needs Revision (Score &lt; 60%)</Text>
                                </View>
                                {progressAnalytics.weakExams.map((exam) => (
                                    <TouchableOpacity
                                        key={`weak-${exam.id}`}
                                        activeOpacity={0.8}
                                        onPress={() => router.push(`/course/content/${exam.content_id}`)}
                                        className="bg-white border border-rose-200 rounded-xl p-3 mb-2 last:mb-0 flex-row items-center justify-between"
                                    >
                                        <View className="flex-1 pr-2">
                                            <Text className="text-xs font-bold text-slate-900" numberOfLines={1}>
                                                {exam.title || exam.content_title}
                                            </Text>
                                            <Text className="text-[11px] text-rose-600 font-semibold mt-0.5">
                                                Best Score: {exam.percentage}% — Retake recommended
                                            </Text>
                                        </View>
                                        <View className="bg-rose-600 px-2.5 py-1 rounded-lg">
                                            <Text className="text-[11px] font-bold text-white">Retake</Text>
                                        </View>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        )}

                        {/* 6. Unit-by-Unit Mastery Breakdown */}
                        <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }} className="mx-3.5 p-4 rounded-2xl shadow-sm">
                            <View className="flex-row items-center justify-between mb-3">
                                <View className="flex-row items-center">
                                    <Ionicons name="layers" size={16} color="#2563EB" style={{ marginRight: 6 }} />
                                    <Text style={{ color: colors.text }} className="font-bold text-sm">Unit-by-Unit Mastery</Text>
                                </View>
                                <Text className="text-[11px] text-slate-400 font-medium">Tap any unit to study</Text>
                            </View>

                            {progressAnalytics.unitBreakdown.length === 0 ? (
                                <Text className="text-xs text-slate-400 italic py-4 text-center">
                                    No units available yet.
                                </Text>
                            ) : (
                                progressAnalytics.unitBreakdown.map((unit) => (
                                    <TouchableOpacity
                                        key={`unit-${unit.id}`}
                                        activeOpacity={0.75}
                                        onPress={() => {
                                            setActiveChapterId(unit.id);
                                            setActiveTab('learn');
                                        }}
                                        className="py-2.5 border-b border-slate-100 last:border-b-0"
                                    >
                                        <View className="flex-row items-center justify-between mb-1.5">
                                            <Text style={{ color: colors.text }} className="text-xs font-bold flex-1 pr-2" numberOfLines={1}>
                                                {unit.name}
                                            </Text>
                                            <View className="flex-row items-center gap-1.5">
                                                {unit.isRevisionDue && (
                                                    <View className="bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                                                        <Text className="text-[9px] font-bold text-amber-700">Revision Due</Text>
                                                    </View>
                                                )}
                                                <Text className={`text-[11px] font-bold ${unit.pct === 100 ? 'text-emerald-600' : unit.pct > 0 ? 'text-blue-600' : 'text-slate-400'}`}>
                                                    {unit.completed}/{unit.total} ({unit.pct}%)
                                                </Text>
                                            </View>
                                        </View>
                                        <View className="h-2 bg-slate-100 rounded-full overflow-hidden">
                                            <View
                                                style={{ width: `${Math.min(100, Math.max(0, unit.pct))}%` }}
                                                className={`h-full rounded-full ${unit.pct === 100 ? 'bg-emerald-500' : unit.pct > 0 ? 'bg-blue-600' : 'bg-slate-200'}`}
                                            />
                                        </View>
                                    </TouchableOpacity>
                                ))
                            )}
                        </View>
                    </View>
                )}
            </ScrollView>
        </SafeAreaView>
    );
}
