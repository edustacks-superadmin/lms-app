import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { View, Text, FlatList, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl, Image, Alert, Modal } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter, useNavigation } from 'expo-router';
import { DrawerActions, useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../../lib/supabase';
import { ORG_CONFIG } from '../../../config/organization';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { sortStudentCourses, getContinueLearningCourses, getHighlightedPublicCourses, isRecentlyPublic } from '../../../lib/courseSort';
import { useTheme } from '../../../context/ThemeContext';
import { listOfflineLectures, removeOfflineLecture, formatBytes } from '../../../utils/offlineSlidesStorage';

const MYLEARNING_CACHE_KEY = '@mylearning_courses_cache';

const MY_FORMAT_DEFS = [
    { key: 'videos',     label: 'Videos',      icon: '🎥', patterns: [/\bRecorded\s*Videos?\b/i, /\bVideo\s*Lectures?\b/i] },
    { key: 'testseries', label: 'Test Series', icon: '✍️', patterns: [/\bTest\s*Series\b/i, /\bOnline\s*Test\b/i, /\bMock\b/i] },
    { key: 'enotes',     label: 'E-Notes',     icon: '📚', patterns: [/\bENotes?\b/i, /\bE-Notes?\b/i] },
    { key: 'pyqs',       label: 'PYQs',        icon: '📝', patterns: [/\bPYQ/i, /\bE-Booklet\b/i] },
    { key: 'charts',     label: 'QRC',         icon: '📊', patterns: [/\bRevision\s*Chart\b/i, /\bQuick\s*Revision\b/i, /\bQRC\b/i] },
];

const matchesFormat = (course, fmtKey, tags = []) => {
    const def = MY_FORMAT_DEFS.find(f => f.key === fmtKey);
    if (!def) return false;
    const title = course?.title || '';
    const tagStr = tags.map(t => t?.name || '').join(' ');
    return def.patterns.some(rx => rx.test(title) || rx.test(tagStr));
};

export default function MyLearning() {
    const { isDark, colors } = useTheme();
    const router = useRouter();
    const navigation = useNavigation();
    const [offlineLectures, setOfflineLectures] = useState([]);
    const [showOfflineModal, setShowOfflineModal] = useState(false);
    const [courses, setCourses] = useState([]);
    const [allTags, setAllTags] = useState([]);
    const [memberId, setMemberId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeFilter, setActiveFilter] = useState('all');
    const [sortBy, setSortBy] = useState('smart');
    const lastFetchRef = useRef(0);
    const coursesCountRef = useRef(0);

    useEffect(() => {
        coursesCountRef.current = courses.length;
    }, [courses.length]);

    // Helper to check if course allows mobile (supports allowed_platforms array, platform_availability object, or stringified JSON)
    const isMobileAllowed = (course) => {
        if (!course) return false;
        let platforms = course.allowed_platforms;
        if (typeof platforms === 'string') {
            try { platforms = JSON.parse(platforms); } catch (e) {}
        }
        if (Array.isArray(platforms)) {
            return platforms.includes('mobile');
        }
        let availability = course.platform_availability;
        if (typeof availability === 'string') {
            try { availability = JSON.parse(availability); } catch (e) {}
        }
        if (availability && typeof availability === 'object') {
            return availability.mobile !== false;
        }
        return true;
    };

    // Hydrate immediately from cache on mount (0ms instant display)
    useEffect(() => {
        const hydrateFromCache = async () => {
            try {
                const cachedRaw = await AsyncStorage.getItem(MYLEARNING_CACHE_KEY);
                if (cachedRaw) {
                    const cached = JSON.parse(cachedRaw);
                    if (Array.isArray(cached.courses) && cached.courses.length > 0) {
                        setCourses(cached.courses);
                        coursesCountRef.current = cached.courses.length;
                        if (Array.isArray(cached.allTags)) {
                            setAllTags(cached.allTags);
                        }
                        setLoading(false);
                    }
                }
            } catch (e) {
                console.log('Error reading mylearning cache:', e);
            }
        };
        hydrateFromCache();
    }, []);

    // Refresh courses whenever student returns to My Courses / Learn tab (throttled to 15s to avoid duplicate hits)
    useFocusEffect(
        useCallback(() => {
            AsyncStorage.getItem('app_logged_in_member_id')
                .then((mid) => listOfflineLectures(mid || null))
                .then(setOfflineLectures)
                .catch(() => {});
            const now = Date.now();
            if (now - lastFetchRef.current > 15000) {
                fetchEnrolledCourses(coursesCountRef.current > 0);
            }
        }, [])
    );

    const fetchEnrolledCourses = async (silent = false) => {
        try {
            lastFetchRef.current = Date.now();
            if (!silent && coursesCountRef.current === 0) {
                setLoading(true);
            }

            // Launch Tags fetch in parallel
            const tagsPromise = supabase
                .from('tags')
                .select('id, name, color')
                .eq('institute_id', ORG_CONFIG.id);

            const { data: { user } } = await supabase.auth.getUser();

            if (!user) {
                setLoading(false);
                return;
            }

            // 1. Get Member ID
            const { data: member } = await supabase
                .from('members')
                .select('id, email')
                .eq('email', user.email)
                .eq('institute_id', ORG_CONFIG.id)
                .single();

            if (!member) {
                setLoading(false);
                return;
            }
            setMemberId(member.id);

            // Parallelize all course sources + tags + activity query simultaneously
            const [
                tagsResult,
                activityResult,
                manualEnrollmentsResult,
                batchCoursesResult,
                productCoursesResult,
                publicCoursesResult
            ] = await Promise.all([
                tagsPromise,
                supabase
                    .from('student_course_activity')
                    .select('course_id, open_count, last_opened_at, is_pinned')
                    .eq('member_id', member.id),
                // Stream 1: Manual Enrollments (lightweight chapters(id) instead of heavy chapter_contents count aggregate)
                supabase
                    .from('enrollments')
                    .select(`
                        *,
                        courses:course_id (
                            *,
                            chapters:chapters(id)
                        )
                    `)
                    .eq('member_id', member.id)
                    .in('status', ['active', 'completed']),

                // Stream 2: Batch Memberships & Batches Courses
                (async () => {
                    try {
                        const [bmRes, subsRes] = await Promise.all([
                            supabase.from('batch_members').select('batch_id').eq('member_id', member.id),
                            supabase.from('subscriptions').select('batch_id, status, expires_on').eq('member_id', member.id)
                        ]);

                        const studentBatches = (bmRes.data || []).map(bm => bm.batch_id);
                        if (studentBatches.length === 0) return [];

                        const today = new Date().toISOString().split('T')[0];
                        const validBatches = (subsRes.data || [])
                            .filter(sub => studentBatches.includes(sub.batch_id))
                            .filter(sub => {
                                if (sub.status !== 'Active') return false;
                                if (sub.expires_on && sub.expires_on < today) return false;
                                return true;
                            })
                            .map(sub => sub.batch_id);

                        if (validBatches.length === 0) return [];

                        const { data: batchCourseLinks } = await supabase
                            .from('batch_courses')
                            .select('course_id')
                            .in('batch_id', validBatches);

                        if (!batchCourseLinks || batchCourseLinks.length === 0) return [];
                        const courseIds = [...new Set(batchCourseLinks.map(bc => bc.course_id))];

                        const { data: courseData, error: courseDataError } = await supabase
                            .from('courses')
                            .select('*, chapters(id)')
                            .in('id', courseIds);

                        if (courseDataError) {
                            console.error('Error fetching batch courseData:', courseDataError);
                        }

                        return (courseData || [])
                            .filter(c => isMobileAllowed(c))
                            .map(course => ({
                                id: `batch-${course.id}`,
                                course_id: course.id,
                                progress: 0,
                                status: 'active',
                                enrolled_at: course.created_at || null,
                                source: 'batch',
                                courses: course
                            }));
                    } catch (e) {
                        console.error('Error fetching batch courses:', e);
                        return [];
                    }
                })(),

                // Stream 3: Product / Order Based Courses
                (async () => {
                    try {
                        const { data: orders } = await supabase
                            .from('orders')
                            .select('product_id')
                            .or(`member_id.eq.${member.id},user_id.eq.${member.id},user_email.ilike.${member.email}`)
                            .eq('status', 'completed');

                        if (!orders || orders.length === 0) return [];
                        const purchasedProductIds = orders.map(o => o.product_id).filter(Boolean);
                        if (purchasedProductIds.length === 0) return [];

                        const { data: allowedProductCourses, error: prodErr } = await supabase
                            .from('courses')
                            .select('*, chapters(id)')
                            .overlaps('allowed_products', purchasedProductIds);

                        if (prodErr) {
                            console.error('Error fetching product courses:', prodErr);
                        }

                        if (!allowedProductCourses || allowedProductCourses.length === 0) return [];

                        return allowedProductCourses
                            .filter(c => isMobileAllowed(c))
                            .map(course => ({
                                id: `product-allowed-${course.id}`,
                                course_id: course.id,
                                progress: 0,
                                status: 'active',
                                enrolled_at: course.created_at || null,
                                source: 'product',
                                courses: course
                            }));
                    } catch (e) {
                        console.error('Error fetching product courses:', e);
                        return [];
                    }
                })(),

                // Stream 4: Public Courses
                (async () => {
                    try {
                        const { data: publicCoursesData, error: pubErr } = await supabase
                            .from('courses')
                            .select('*, chapters(id)')
                            .eq('is_public', true)
                            .eq('institute_id', ORG_CONFIG.id);

                        if (pubErr) {
                            console.error('Error fetching public courses:', pubErr);
                        }

                        if (!publicCoursesData) return [];

                        return publicCoursesData
                            .filter(c => isMobileAllowed(c))
                            .map(course => ({
                                id: `public-${course.id}`,
                                course_id: course.id,
                                progress: 0,
                                status: 'active',
                                enrolled_at: course.created_at || null,
                                source: 'public',
                                courses: course
                            }));
                    } catch (e) {
                        console.error('Error fetching public courses:', e);
                        return [];
                    }
                })()
            ]);

            // Save tags
            if (tagsResult?.data) {
                setAllTags(tagsResult.data);
            }

            // Filter manual enrollments
            const filteredManualEnrollments = (manualEnrollmentsResult?.data || []).filter(enrollment =>
                isMobileAllowed(enrollment.courses)
            );

            // Merge & Deduplicate
            const allCourses = [
                ...filteredManualEnrollments,
                ...(batchCoursesResult || []),
                ...(productCoursesResult || []),
                ...(publicCoursesResult || [])
            ];

            const courseMap = new Map();
            allCourses.forEach(enrollment => {
                const courseId = enrollment.course_id;
                const isExpired = Boolean(enrollment.expires_at && new Date(enrollment.expires_at) < new Date());
                const enriched = { ...enrollment, isExpired };

                // Prefer manual enrollments for progress and expiration accuracy
                if (!courseMap.has(courseId)) {
                    courseMap.set(courseId, enriched);
                } else {
                    const existing = courseMap.get(courseId);
                    if (enrollment.source !== 'batch' && enrollment.source !== 'public' && enrollment.source !== 'product') {
                        courseMap.set(courseId, enriched);
                    }
                }
            });

            const activityMap = new Map((activityResult?.data || []).map(r => [r.course_id, r]));

            const mergedList = Array.from(courseMap.values()).map(item => {
                const act = activityMap.get(item.course_id);
                return {
                    ...item,
                    open_count: act?.open_count || 0,
                    last_opened_at: act?.last_opened_at || null,
                    is_pinned: Boolean(act?.is_pinned),
                };
            });
            setCourses(mergedList);

            // Save fresh snapshot to cache for instant 0ms next load
            AsyncStorage.setItem(
                MYLEARNING_CACHE_KEY,
                JSON.stringify({ courses: mergedList, allTags: tagsResult?.data || allTags, timestamp: Date.now() })
            ).catch(() => {});

        } catch (error) {
            console.error('Error fetching courses:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const onRefresh = () => {
        setRefreshing(true);
        fetchEnrolledCourses(false);
    };

    const getImageUrl = (imagePath) => {
        if (!imagePath) return null;
        if (imagePath.startsWith('http')) return imagePath;
        // Fallback for relative paths: assume Supabase Storage
        // Remove leading slash if present to avoid double slashes
        const cleanPath = imagePath.startsWith('/') ? imagePath.slice(1) : imagePath;
        return `${ORG_CONFIG.supabase.url}/storage/v1/object/public/${cleanPath}`;
    };

    // Filter & search calculations
    const counts = useMemo(() => {
        let active = 0;
        let expired = 0;
        courses.forEach(item => {
            if (item.isExpired) {
                expired++;
            } else {
                active++;
            }
        });
        return {
            all: courses.length,
            active,
            expired,
        };
    }, [courses]);

    // Map of all available tags by ID for instant resolution
    const allTagsMap = useMemo(() => {
        return new Map((allTags || []).map(t => [Number(t.id), t]));
    }, [allTags]);

    // Helper to get resolved tags for a course directly from course.tags
    const getCourseTags = useCallback((course) => {
        if (!course) return [];
        if (Array.isArray(course.tags) && course.tags.length > 0) {
            return course.tags
                .map(id => allTagsMap.get(Number(id)))
                .filter(Boolean);
        }
        return [];
    }, [allTagsMap]);

    // Dynamic tags extracted from user's enrolled courses
    const dynamicTags = useMemo(() => {
        const tagMap = new Map();
        courses.forEach(item => {
            const course = item.courses || item;
            const tags = getCourseTags(course);
            tags.forEach(tag => {
                if (!tag?.name) return;
                const existing = tagMap.get(tag.id);
                if (existing) {
                    existing.count++;
                } else {
                    tagMap.set(tag.id, {
                        id: tag.id,
                        name: tag.name.trim(),
                        color: tag.color || '#2563EB',
                        count: 1
                    });
                }
            });
        });

        return Array.from(tagMap.values())
            .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
            .map(tag => ({
                key: `tag:${tag.id}`,
                label: tag.name,
                color: tag.color,
                count: tag.count
            }));
    }, [courses, getCourseTags]);

    // Dynamic categories extracted from user's enrolled courses
    const categories = useMemo(() => {
        const catMap = new Map();
        courses.forEach(item => {
            const course = item.courses || item;
            const cat = course?.category?.trim();
            if (cat && cat.toLowerCase() !== 'general') {
                catMap.set(cat, (catMap.get(cat) || 0) + 1);
            }
        });
        return Array.from(catMap.entries()).map(([name, count]) => ({
            key: `cat:${name}`,
            label: name,
            count,
        }));
    }, [courses]);

    const filterTabs = useMemo(() => {
        const tabs = [
            { key: 'all', label: 'All', count: counts.all },
            { key: 'active', label: 'Active', count: counts.active },
        ];
        if (counts.expired > 0) {
            tabs.push({ key: 'expired', label: 'Expired', count: counts.expired });
        }
        // Tags come first as primary subject/branch filters, then any categories
        return [...tabs, ...dynamicTags, ...categories];
    }, [counts, dynamicTags, categories]);

    const formatFilterTabs = useMemo(() => {
        const tabs = [{ key: 'all', label: 'All', count: courses.length }];
        const pinnedCount = courses.filter(c => c.is_pinned).length;
        if (pinnedCount > 0) {
            tabs.push({ key: 'pinned', label: '📌 Pinned', count: pinnedCount });
        }
        MY_FORMAT_DEFS.forEach(def => {
            const count = courses.filter(item => {
                const c = item.courses || item;
                return matchesFormat(c, def.key, getCourseTags(c));
            }).length;
            if (count > 0) {
                tabs.push({ key: `fmt:${def.key}`, label: `${def.icon} ${def.label}`, count });
            }
        });
        return tabs;
    }, [courses, getCourseTags]);

    const filteredCourses = useMemo(() => {
        let result = courses;

        // Apply format / pinned filter
        if (activeFilter === 'pinned') {
            result = result.filter(item => item.is_pinned);
        } else if (activeFilter.startsWith('fmt:')) {
            const fmtKey = activeFilter.slice(4);
            result = result.filter(item => {
                const c = item.courses || item;
                return matchesFormat(c, fmtKey, getCourseTags(c));
            });
        }

        // Apply search query across title, category, description, and tags
        const query = searchQuery.trim().toLowerCase();
        if (query) {
            result = result.filter(item => {
                const c = item.courses || item;
                const tags = getCourseTags(c);
                const titleMatch = (c?.title || '').toLowerCase().includes(query);
                const catMatch = (c?.category || '').toLowerCase().includes(query);
                const descMatch = (c?.description || '').toLowerCase().includes(query);
                const tagMatch = tags.some(t => (t.name || '').toLowerCase().includes(query));
                return titleMatch || catMatch || descMatch || tagMatch;
            });
        }

        return sortStudentCourses(result, sortBy);
    }, [courses, activeFilter, searchQuery, sortBy, getCourseTags]);

    const continueLearning = useMemo(
        () => getContinueLearningCourses(courses, 3),
        [courses]
    );

    const highlightedPublic = useMemo(() => {
        const exclude = new Set(continueLearning.map(c => c.course_id));
        return getHighlightedPublicCourses(courses, exclude, 14, 3);
    }, [courses, continueLearning]);

    const handleTogglePin = async (item) => {
        if (!memberId || !item?.course_id) return;
        const nextPinned = !item.is_pinned;
        setCourses(prev => prev.map(c =>
            c.course_id === item.course_id ? { ...c, is_pinned: nextPinned } : c
        ));
        try {
            await supabase.rpc('set_course_pin', {
                p_member_id: memberId,
                p_course_id: item.course_id,
                p_pinned: nextPinned,
            });
        } catch (err) {
            console.error('Error toggling pin:', err);
        }
    };

    const renderCourseItem = ({ item }) => {
        const course = item.courses || item;
        const chapCount = course.chapters?.length || 0;
        const progress = item.progress || 0;
        const iconOrThumb = course.image || course.thumbnail_url || course.thumbnail || course.image_url;
        const isExpired = Boolean(item.isExpired);
        const courseTags = getCourseTags(course);

        return (
            <TouchableOpacity
                className="flex-row"
                style={{ minHeight: 84, backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1 }}
                onPress={() => {
                    if (isExpired) {
                        Alert.alert(
                            '🔒 Access Expired',
                            'Your access to this course has expired. Please repurchase the product from the store to renew access and start fresh attempts.',
                            [
                                { text: 'View Store', onPress: () => navigation.navigate('Store') },
                                { text: 'Cancel', style: 'cancel' }
                            ]
                        );
                        return;
                    }
                    if (course && course.id) {
                        router.push({
                            pathname: '/course/[id]',
                            params: { id: course.id }
                        });
                    } else {
                        console.warn('Attempted to navigate with invalid course ID', course);
                    }
                }}
            >
                {/* Image Section */}
                <View className="justify-center pl-4">
                    <View className="w-12 h-12 rounded-full bg-gray-100 overflow-hidden">
                        {iconOrThumb ? (
                            <Image
                                source={{ uri: getImageUrl(iconOrThumb) }}
                                className="w-full h-full"
                                resizeMode="cover"
                            />
                        ) : (
                            <View className="w-full h-full items-center justify-center bg-gray-50">
                                <Ionicons name="book-outline" size={20} color="#9ca3af" />
                            </View>
                        )}
                    </View>
                </View>

                {/* Details Section */}
                <View className="flex-1 p-3 pr-4 justify-center">
                    <Text style={{ color: colors.text }} className="text-[15px] font-bold mb-2 leading-snug" numberOfLines={2}>
                        {course.title}
                    </Text>

                    <View className="flex-row items-center flex-wrap gap-1">
                        {item.is_pinned && (
                            <View className="bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded mr-1 flex-row items-center">
                                <Ionicons name="pin" size={9} color="#d97706" style={{ marginRight: 2 }} />
                                <Text className="text-[9px] text-amber-700 font-bold">PINNED</Text>
                            </View>
                        )}
                        <View className={`${isExpired ? 'bg-rose-50 border-rose-200' : course.is_public ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200'} border px-1.5 py-0.5 rounded mr-1`}>
                            <Text className={`text-[9px] ${isExpired ? 'text-rose-600' : course.is_public ? 'text-green-600' : 'text-amber-600'} font-bold`}>
                                {isExpired ? 'EXPIRED' : (item.source === 'public' && isRecentlyPublic(course, 14) ? 'FREE ACCESS' : course.is_public ? 'FREE' : 'PAID')}
                            </Text>
                        </View>
                        {/* Course Tags */}
                        {courseTags.slice(0, 2).map(tag => (
                            <View
                                key={tag.id}
                                style={{
                                    backgroundColor: (tag.color || '#2563EB') + '15',
                                    borderColor: (tag.color || '#2563EB') + '40'
                                }}
                                className="border px-1.5 py-0.5 rounded mr-1 max-w-[110px]"
                            >
                                <Text
                                    style={{ color: tag.color || '#2563EB' }}
                                    className="text-[9px] font-semibold"
                                    numberOfLines={1}
                                >
                                    {tag.name}
                                </Text>
                            </View>
                        ))}
                        {courseTags.length > 2 && (
                            <Text className="text-[9px] text-slate-400 mr-1 font-medium">
                                +{courseTags.length - 2}
                            </Text>
                        )}
                        {courseTags.length === 0 && course.category && course.category.toLowerCase() !== 'general' && (
                            <View className="bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded mr-1 max-w-[100px]">
                                <Text className="text-[9px] text-slate-600 font-medium" numberOfLines={1}>
                                    {course.category}
                                </Text>
                            </View>
                        )}
                        <Text className="text-[11px] text-slate-400 font-medium">
                            {chapCount} {chapCount === 1 ? 'Ch' : 'Chs'}
                        </Text>
                    </View>
                </View>

                {/* Pin or Expired Lock Icon */}
                {isExpired ? (
                    <View className="justify-center pr-4">
                        <Ionicons name="lock-closed" size={22} color="#f43f5e" opacity={0.8} />
                    </View>
                ) : (
                    <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleTogglePin(item)}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        className="justify-center pr-3 pl-1"
                    >
                        <Ionicons
                            name={item.is_pinned ? 'pin' : 'pin-outline'}
                            size={18}
                            color={item.is_pinned ? '#d97706' : '#cbd5e1'}
                        />
                    </TouchableOpacity>
                )}
            </TouchableOpacity>
        );
    };

    if (loading && courses.length === 0) {
        return (
            <View className="flex-1 justify-center items-center bg-gray-50">
                <ActivityIndicator size="large" color="#2563EB" />
            </View>
        );
    }

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
            <StatusBar style={isDark ? 'light' : 'dark'} />

            {/* Header Section */}
            <View style={{ backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1 }} className="px-4 pt-3 pb-2.5">
                <View className="flex-row items-center justify-between mb-2.5">
                    <View className="flex-row items-center flex-1">
                        <TouchableOpacity
                            activeOpacity={0.7}
                            onPress={() => navigation.dispatch(DrawerActions.openDrawer())}
                            style={{ backgroundColor: colors.subtle }}
                            className="w-9 h-9 rounded-xl items-center justify-center mr-2.5"
                        >
                            <Ionicons name="menu" size={20} color={colors.text} />
                        </TouchableOpacity>
                        <View className="flex-1">
                            <Text style={{ color: colors.text }} className="text-lg font-bold leading-tight">My Courses</Text>
                            <Text className="text-[11px] text-blue-500 font-medium">Continue your learning journey</Text>
                        </View>
                    </View>
                    <View className="flex-row items-center gap-2">
                        {offlineLectures.length > 0 && (
                            <TouchableOpacity
                                activeOpacity={0.75}
                                onPress={() => setShowOfflineModal(true)}
                                style={isDark ? { backgroundColor: '#064e3b' } : undefined}
                                className="bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full flex-row items-center gap-1"
                            >
                                <Ionicons name="cloud-done" size={12} color="#10b981" />
                                <Text className="text-[11px] font-bold text-emerald-600">
                                    Offline ({offlineLectures.length})
                                </Text>
                            </TouchableOpacity>
                        )}
                        <View style={isDark ? { backgroundColor: '#1e293b' } : undefined} className="bg-blue-50 px-2.5 py-1 rounded-full">
                            <Text className="text-[11px] font-bold text-blue-500">
                                {courses.length} {courses.length === 1 ? 'Course' : 'Courses'}
                            </Text>
                        </View>
                    </View>
                </View>

                {/* Search Bar */}
                <View style={{ backgroundColor: colors.subtle }} className="flex-row items-center rounded-xl px-3.5 py-3">
                    <Ionicons name="search" size={18} color="#94a3b8" />
                    <TextInput
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        placeholder="Search courses..."
                        placeholderTextColor="#94a3b8"
                        style={{ color: colors.text }}
                        className="flex-1 text-sm ml-2.5 py-0.5"
                    />
                    {searchQuery.length > 0 && (
                        <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                            <Ionicons name="close-circle" size={16} color="#94a3b8" />
                        </TouchableOpacity>
                    )}
                </View>

                {/* Format Filters */}
                {formatFilterTabs.length > 1 && (
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        className="mt-2.5"
                        contentContainerStyle={{ gap: 8, paddingRight: 4 }}
                    >
                        {formatFilterTabs.map(tab => {
                            const selected = activeFilter === tab.key;
                            return (
                                <TouchableOpacity
                                    key={tab.key}
                                    activeOpacity={0.75}
                                    onPress={() => setActiveFilter(tab.key)}
                                    style={{
                                        backgroundColor: selected ? '#2563EB' : colors.subtle,
                                        borderColor: selected ? '#2563EB' : colors.border,
                                        borderWidth: 1,
                                    }}
                                    className="flex-row items-center px-3 py-1.5 rounded-full"
                                >
                                    <Text
                                        style={{ color: selected ? '#ffffff' : colors.text }}
                                        className="text-xs font-semibold"
                                    >
                                        {tab.label}
                                    </Text>
                                    <View
                                        style={{
                                            backgroundColor: selected ? 'rgba(255,255,255,0.22)' : (isDark ? '#0f172a' : '#e2e8f0'),
                                        }}
                                        className="ml-1.5 px-1.5 py-0.5 rounded-full"
                                    >
                                        <Text
                                            style={{ color: selected ? '#ffffff' : colors.subtext }}
                                            className="text-[10px] font-bold"
                                        >
                                            {tab.count}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>
                )}
            </View>

            <FlatList
                data={filteredCourses}
                renderItem={renderCourseItem}
                keyExtractor={item => (item.id || item.course_id).toString()}
                contentContainerStyle={{ paddingBottom: 16 }}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                }
                ListEmptyComponent={
                    courses.length === 0 ? (
                        <View className="flex-1 justify-center items-center mt-20 px-8">
                            <Ionicons name="library-outline" size={64} color="#94a3b8" />
                            <Text className="text-slate-700 text-center mt-4 font-semibold text-base">No courses enrolled yet</Text>
                            <Text className="text-slate-400 text-center text-xs mt-1 mb-5">
                                Your enrolled courses will appear here. Explore our store to start learning!
                            </Text>
                            <TouchableOpacity
                                onPress={() => navigation.navigate('Store')}
                                className="bg-emerald-600 px-6 py-2.5 rounded-full flex-row items-center shadow-sm"
                            >
                                <Ionicons name="sparkles-outline" size={16} color="#fff" style={{ marginRight: 6 }} />
                                <Text className="text-white font-bold text-sm">Explore Store & Courses</Text>
                            </TouchableOpacity>
                            {offlineLectures.length > 0 && (
                                <TouchableOpacity
                                    onPress={() => setShowOfflineModal(true)}
                                    className="mt-3 bg-slate-900 px-5 py-2.5 rounded-full flex-row items-center"
                                >
                                    <Ionicons name="cloud-done" size={15} color="#34d399" style={{ marginRight: 6 }} />
                                    <Text className="text-white font-bold text-sm">
                                        Play Offline Lectures ({offlineLectures.length})
                                    </Text>
                                </TouchableOpacity>
                            )}
                        </View>
                    ) : (
                        <View className="flex-1 justify-center items-center mt-16 px-8">
                            <View className="w-12 h-12 rounded-full bg-slate-100 items-center justify-center mb-3">
                                <Ionicons name="search" size={24} color="#94a3b8" />
                            </View>
                            <Text className="text-slate-800 text-sm font-semibold">No matching courses</Text>
                            <Text className="text-slate-400 text-center text-xs mt-1 mb-3">
                                {searchQuery ? `No courses found matching "${searchQuery}"` : 'No courses found in this category'}
                            </Text>
                            <TouchableOpacity
                                onPress={() => {
                                    setSearchQuery('');
                                    setActiveFilter('all');
                                }}
                                className="bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-200"
                            >
                                <Text className="text-xs font-semibold text-blue-600">Clear filters</Text>
                            </TouchableOpacity>
                        </View>
                    )
                }
            />

            {/* Offline Lectures Modal */}
            <Modal
                visible={showOfflineModal}
                animationType="slide"
                transparent
                onRequestClose={() => setShowOfflineModal(false)}
            >
                <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
                    <View
                        style={{
                            backgroundColor: colors.surface,
                            borderTopLeftRadius: 20,
                            borderTopRightRadius: 20,
                            maxHeight: '80%',
                            paddingBottom: 24,
                        }}
                    >
                        <View
                            style={{ borderBottomColor: colors.border, borderBottomWidth: 1 }}
                            className="flex-row items-center justify-between px-4 py-3.5"
                        >
                            <View className="flex-row items-center gap-2">
                                <Ionicons name="cloud-done" size={18} color="#10b981" />
                                <Text style={{ color: colors.text }} className="text-base font-bold">
                                    Offline Slide Lectures ({offlineLectures.length})
                                </Text>
                            </View>
                            <TouchableOpacity onPress={() => setShowOfflineModal(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                                <Ionicons name="close" size={22} color="#64748b" />
                            </TouchableOpacity>
                        </View>

                        <ScrollView className="px-4 pt-3" contentContainerStyle={{ gap: 10, paddingBottom: 16 }}>
                            <View className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex-row items-center gap-2">
                                <Ionicons name="lock-closed-outline" size={14} color="#b45309" />
                                <Text className="text-[11px] text-amber-800 flex-1">
                                    Encrypted for your account on this device. Logging out will delete your offline downloads.
                                </Text>
                            </View>
                            {offlineLectures.map((item) => (
                                <View
                                    key={String(item.id)}
                                    style={{ backgroundColor: colors.subtle, borderColor: colors.border, borderWidth: 1 }}
                                    className="rounded-xl p-3 flex-row items-center justify-between"
                                >
                                    <TouchableOpacity
                                        className="flex-1 pr-3"
                                        onPress={() => {
                                            setShowOfflineModal(false);
                                            router.push({
                                                pathname: '/course/content/[id]',
                                                params: { id: String(item.id), offline: '1' },
                                            });
                                        }}
                                    >
                                        <Text style={{ color: colors.text }} className="text-sm font-bold" numberOfLines={2}>
                                            {item.title}
                                        </Text>
                                        <Text className="text-[11px] text-slate-500 mt-1">
                                            {item.slideCount} slides • {formatBytes(item.totalBytes)} • Works without internet
                                        </Text>
                                    </TouchableOpacity>
                                    <View className="flex-row items-center gap-2">
                                        <TouchableOpacity
                                            onPress={() => {
                                                setShowOfflineModal(false);
                                                router.push({
                                                    pathname: '/course/content/[id]',
                                                    params: { id: String(item.id), offline: '1' },
                                                });
                                            }}
                                            className="bg-emerald-600 px-3 py-1.5 rounded-lg flex-row items-center gap-1"
                                        >
                                            <Ionicons name="play" size={12} color="#fff" />
                                            <Text className="text-white text-xs font-bold">Play</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            onPress={() => {
                                                Alert.alert(
                                                    'Remove Offline Lecture',
                                                    `Delete "${item.title}" from offline storage?`,
                                                    [
                                                        { text: 'Cancel', style: 'cancel' },
                                                        {
                                                            text: 'Delete',
                                                            style: 'destructive',
                                                            onPress: async () => {
                                                                await removeOfflineLecture(item.id);
                                                                const updated = await listOfflineLectures();
                                                                setOfflineLectures(updated);
                                                                if (updated.length === 0) setShowOfflineModal(false);
                                                            },
                                                        },
                                                    ]
                                                );
                                            }}
                                            className="p-1.5"
                                        >
                                            <Ionicons name="trash-outline" size={16} color="#ef4444" />
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            ))}
                        </ScrollView>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}
