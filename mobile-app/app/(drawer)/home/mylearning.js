import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { View, Text, FlatList, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl, Image, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter, useNavigation } from 'expo-router';
import { DrawerActions, useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../../lib/supabase';
import { ORG_CONFIG } from '../../../config/organization';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { sortStudentCourses, getContinueLearningCourses, getHighlightedPublicCourses, isRecentlyPublic } from '../../../lib/courseSort';

const MYLEARNING_CACHE_KEY = '@mylearning_courses_cache';

export default function MyLearning() {
    const router = useRouter();
    const navigation = useNavigation();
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

    const filteredCourses = useMemo(() => {
        let result = courses;

        // Apply tab filter
        if (activeFilter === 'active') {
            result = result.filter(item => !item.isExpired);
        } else if (activeFilter === 'expired') {
            result = result.filter(item => item.isExpired);
        } else if (activeFilter.startsWith('tag:')) {
            const targetTagId = Number(activeFilter.slice(4));
            result = result.filter(item => {
                const c = item.courses || item;
                const tags = getCourseTags(c);
                return tags.some(t => Number(t.id) === targetTagId);
            });
        } else if (activeFilter.startsWith('cat:')) {
            const targetCat = activeFilter.slice(4).toLowerCase();
            result = result.filter(item => {
                const c = item.courses || item;
                return (c?.category || '').trim().toLowerCase() === targetCat;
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
                className="bg-white border-b border-gray-100 flex-row"
                style={{ minHeight: 84 }}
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
                    <Text className="text-[15px] font-bold text-slate-900 mb-2 leading-snug" numberOfLines={2}>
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
        <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
            <StatusBar style="dark" />

            {/* Header Section */}
            <View className="bg-white px-4 pt-3 pb-2.5 border-b border-slate-100">
                <View className="flex-row items-center justify-between mb-2.5">
                    <View className="flex-row items-center flex-1">
                        <TouchableOpacity
                            activeOpacity={0.7}
                            onPress={() => navigation.dispatch(DrawerActions.openDrawer())}
                            className="w-9 h-9 rounded-xl bg-slate-100 items-center justify-center mr-2.5"
                        >
                            <Ionicons name="menu" size={20} color="#1e293b" />
                        </TouchableOpacity>
                        <View className="flex-1">
                            <Text className="text-lg font-bold text-slate-900 leading-tight">My Courses</Text>
                            <Text className="text-[11px] text-blue-600 font-medium">Continue your learning journey</Text>
                        </View>
                    </View>
                    <View className="bg-blue-50 px-2.5 py-1 rounded-full">
                        <Text className="text-[11px] font-bold text-blue-600">
                            {courses.length} {courses.length === 1 ? 'Course' : 'Courses'}
                        </Text>
                    </View>
                </View>

                {/* Compact Search Bar */}
                <View className="flex-row items-center bg-slate-100 rounded-xl px-3 py-1.5 mb-2">
                    <Ionicons name="search" size={15} color="#94a3b8" />
                    <TextInput
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        placeholder="Search courses by title or category..."
                        placeholderTextColor="#94a3b8"
                        className="flex-1 text-xs text-slate-800 ml-2 py-0"
                    />
                    {searchQuery.length > 0 && (
                        <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                            <Ionicons name="close-circle" size={16} color="#94a3b8" />
                        </TouchableOpacity>
                    )}
                </View>

                {/* Filter Tabs / Pills */}
                {filterTabs.length > 1 && (
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ paddingRight: 8, gap: 6 }}
                    >
                        {filterTabs.map(tab => {
                            const isActive = activeFilter === tab.key;
                            const isTag = Boolean(tab.color && tab.key.startsWith('tag:'));
                            return (
                                <TouchableOpacity
                                    key={tab.key}
                                    activeOpacity={0.8}
                                    onPress={() => setActiveFilter(tab.key)}
                                    style={
                                        isActive
                                            ? { backgroundColor: isTag ? tab.color : '#2563EB' }
                                            : {}
                                    }
                                    className={`flex-row items-center py-1 px-2.5 rounded-full ${
                                        isActive ? '' : 'bg-slate-100'
                                    }`}
                                >
                                    {isTag && !isActive && (
                                        <View
                                            style={{ backgroundColor: tab.color }}
                                            className="w-2 h-2 rounded-full mr-1.5"
                                        />
                                    )}
                                    <Text
                                        className={`text-[11px] font-semibold ${
                                            isActive ? 'text-white' : 'text-slate-600'
                                        }`}
                                    >
                                        {tab.label}
                                    </Text>
                                    <View
                                        style={
                                            isActive
                                                ? { backgroundColor: 'rgba(255, 255, 255, 0.25)' }
                                                : {}
                                        }
                                        className={`ml-1.5 px-1.5 py-0.2 rounded-full ${
                                            isActive ? '' : 'bg-slate-200'
                                        }`}
                                    >
                                        <Text
                                            className={`text-[9px] font-bold ${
                                                isActive ? 'text-white' : 'text-slate-600'
                                            }`}
                                        >
                                            {tab.count}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>
                )}

                {/* Sort Pills */}
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ paddingRight: 8, gap: 6, marginTop: 8 }}
                >
                    {[
                        { key: 'smart', label: 'Smart' },
                        { key: 'most_visited', label: 'Most Visited' },
                        { key: 'newest', label: 'Newest' },
                        { key: 'progress_high', label: 'In Progress' },
                        { key: 'alphabetical', label: 'A–Z' },
                    ].map(opt => {
                        const active = sortBy === opt.key;
                        return (
                            <TouchableOpacity
                                key={opt.key}
                                activeOpacity={0.8}
                                onPress={() => setSortBy(opt.key)}
                                className={`px-2.5 py-1 rounded-lg border ${
                                    active ? 'bg-slate-900 border-slate-900' : 'bg-white border-slate-200'
                                }`}
                            >
                                <Text className={`text-[10px] font-bold ${active ? 'text-white' : 'text-slate-600'}`}>
                                    {opt.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>

            <FlatList
                data={filteredCourses}
                renderItem={renderCourseItem}
                keyExtractor={item => (item.id || item.course_id).toString()}
                contentContainerStyle={{ paddingBottom: 16 }}
                ListHeaderComponent={
                    !searchQuery && activeFilter === 'all' && (continueLearning.length > 0 || highlightedPublic.length > 0) ? (
                        <View className="bg-slate-50 pt-3 pb-1 border-b border-slate-200">
                            {continueLearning.length > 0 && (
                                <View className="mb-3">
                                    <View className="flex-row items-center px-4 mb-2">
                                        <Ionicons name="flame" size={14} color="#f59e0b" />
                                        <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-700 ml-1.5">
                                            Continue Learning
                                        </Text>
                                    </View>
                                    <ScrollView
                                        horizontal
                                        showsHorizontalScrollIndicator={false}
                                        contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
                                    >
                                        {continueLearning.map(item => {
                                            const c = item.courses || item;
                                            return (
                                                <TouchableOpacity
                                                    key={`cont-${item.course_id}`}
                                                    activeOpacity={0.85}
                                                    onPress={() => router.push(`/course/${item.course_id}`)}
                                                    className="bg-white border border-slate-200 rounded-xl p-3 w-56 shadow-xs"
                                                >
                                                    <View className="flex-row items-center mb-1">
                                                        {item.is_pinned && (
                                                            <Ionicons name="pin" size={11} color="#d97706" style={{ marginRight: 4 }} />
                                                        )}
                                                        <Text className="text-xs font-bold text-slate-900 flex-1" numberOfLines={1}>
                                                            {c.title}
                                                        </Text>
                                                    </View>
                                                    <Text className="text-[10px] text-slate-500">
                                                        {item.open_count > 0 ? `Opened ${item.open_count}x` : 'In Progress'}
                                                        {Number(item.progress || 0) > 0 ? ` • ${item.progress}%` : ''}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </ScrollView>
                                </View>
                            )}
                            {highlightedPublic.length > 0 && (
                                <View className="mb-2">
                                    <View className="flex-row items-center px-4 mb-2">
                                        <Ionicons name="sparkles" size={13} color="#059669" />
                                        <Text className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 ml-1.5">
                                            Free & Open Access
                                        </Text>
                                    </View>
                                    <ScrollView
                                        horizontal
                                        showsHorizontalScrollIndicator={false}
                                        contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
                                    >
                                        {highlightedPublic.map(item => {
                                            const c = item.courses || item;
                                            return (
                                                <TouchableOpacity
                                                    key={`pub-${item.course_id}`}
                                                    activeOpacity={0.85}
                                                    onPress={() => router.push(`/course/${item.course_id}`)}
                                                    className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 w-56"
                                                >
                                                    <Text className="text-xs font-bold text-emerald-950 mb-0.5" numberOfLines={1}>
                                                        {c.title}
                                                    </Text>
                                                    <Text className="text-[10px] text-emerald-700 font-medium">
                                                        Open for all students
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </ScrollView>
                                </View>
                            )}
                        </View>
                    ) : null
                }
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
        </SafeAreaView>
    );
}
