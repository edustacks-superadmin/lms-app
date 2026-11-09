import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { View, Text, FlatList, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl, Image, Alert } from 'react-native';
import { useRouter, useNavigation } from 'expo-router';
import { DrawerActions, useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../../lib/supabase';
import { ORG_CONFIG } from '../../../config/organization';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function MyLearning() {
    const router = useRouter();
    const navigation = useNavigation();
    const [courses, setCourses] = useState([]);
    const [allTags, setAllTags] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeFilter, setActiveFilter] = useState('all');

    // Helper to check if course allows mobile
    const isMobileAllowed = (course) => {
        if (!course) return false;
        // Check if allowed_platforms exists and includes 'mobile'
        // If the column doesn't exist yet (cached data?), default to allow
        if (!course.allowed_platforms) return true;
        return course.allowed_platforms.includes('mobile');
    };

    // Auto-refresh courses and thumbnails whenever student returns to My Courses / Learn tab
    useFocusEffect(
        useCallback(() => {
            fetchEnrolledCourses(courses.length > 0);
        }, [courses.length])
    );

    const fetchEnrolledCourses = async (silent = false) => {
        try {
            if (!silent) {
                setLoading(true);
            }

            // Fetch Institute Tags dictionary for direct course.tags resolution
            supabase
                .from('tags')
                .select('id, name, color')
                .eq('institute_id', ORG_CONFIG.id)
                .then(({ data }) => {
                    if (data) setAllTags(data);
                })
                .catch(() => {});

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

            // 2. Fetch Batches & Valid Subscriptions
            const { data: batchMemberships } = await supabase
                .from('batch_members')
                .select('batch_id')
                .eq('member_id', member.id);

            const studentBatches = (batchMemberships || []).map(bm => bm.batch_id);
            let validBatches = [];

            if (studentBatches.length > 0) {
                const { data: subscriptions } = await supabase
                    .from('subscriptions')
                    .select('batch_id, status, expires_on')
                    .eq('member_id', member.id)
                    .in('batch_id', studentBatches);

                const today = new Date().toISOString().split('T')[0];
                validBatches = (subscriptions || [])
                    .filter(sub => {
                        if (sub.status !== 'Active') return false;
                        if (sub.expires_on && sub.expires_on < today) return false;
                        return true;
                    })
                    .map(sub => sub.batch_id);
            }

            // 3. Manual Enrollments
            const { data: manualEnrollments } = await supabase
                .from('enrollments')
                .select(`
                    *,
                    courses:course_id (
                        *,
                        chapters:chapters(id, chapter_contents(count)),
                        course_tags(tags(id, name, color))
                    )
                `)
                .eq('member_id', member.id)
                .in('status', ['active', 'completed']);

            // Filter out courses not allowed on mobile
            const filteredManualEnrollments = (manualEnrollments || []).filter(enrollment =>
                isMobileAllowed(enrollment.courses)
            );

            // 4. Batch Courses (Linked via batch_courses)
            let batchCourses = [];
            if (validBatches.length > 0) {
                const { data: batchCourseLinks } = await supabase
                    .from('batch_courses')
                    .select('course_id')
                    .in('batch_id', validBatches);

                if (batchCourseLinks && batchCourseLinks.length > 0) {
                    const courseIds = batchCourseLinks.map(bc => bc.course_id);
                    const { data: courseData } = await supabase
                        .from('courses')
                        .select('*, chapters(id, chapter_contents(count)), course_tags(tags(id, name, color))')
                        .in('id', courseIds);

                    const linkedCourses = (courseData || [])
                        .filter(c => isMobileAllowed(c))
                        .map(course => ({
                            id: `batch-${course.id}`,
                            course_id: course.id,
                            progress: 0,
                            status: 'active',
                            enrolled_at: new Date().toISOString(),
                            source: 'batch',
                            courses: course
                        }));
                    batchCourses = [...batchCourses, ...linkedCourses];
                }
            }

            // 5. Product/Order Based Courses
            let productCourses = [];
            const { data: orders } = await supabase
                .from('orders')
                .select('product_id')
                .or(`member_id.eq.${member.id},user_id.eq.${member.id},user_email.ilike.${member.email}`)
                .eq('status', 'completed');

            if (orders && orders.length > 0) {
                const purchasedProductIds = orders.map(o => o.product_id).filter(Boolean);
                if (purchasedProductIds.length > 0) {
                    const { data: allowedProductCourses } = await supabase
                        .from('courses')
                        .select('*, chapters(id, chapter_contents(count)), course_tags(tags(id, name, color))')
                        .overlaps('allowed_products', purchasedProductIds);

                    if (allowedProductCourses && allowedProductCourses.length > 0) {
                        productCourses = allowedProductCourses
                            .filter(c => isMobileAllowed(c))
                            .map(course => ({
                                id: `product-allowed-${course.id}`,
                                course_id: course.id,
                                progress: 0,
                                status: 'active',
                                enrolled_at: new Date().toISOString(),
                                source: 'product',
                                courses: course
                            }));
                    }
                }
            }

            // 6. Public Courses
            let publicCourses = [];
            const { data: publicCoursesData } = await supabase
                .from('courses')
                .select('*, chapters(id, chapter_contents(count)), course_tags(tags(id, name, color))')
                .eq('is_public', true)
                .eq('institute_id', ORG_CONFIG.id);

            if (publicCoursesData) {
                publicCourses = publicCoursesData
                    .filter(c => isMobileAllowed(c))
                    .map(course => ({
                        id: `public-${course.id}`,
                        course_id: course.id,
                        progress: 0,
                        status: 'active',
                        enrolled_at: new Date().toISOString(),
                        source: 'public',
                        courses: course
                    }));
            }

            // Merge & Deduplicate
            const allCourses = [
                ...(filteredManualEnrollments || []),
                ...batchCourses,
                ...productCourses,
                ...publicCourses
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

            setCourses(Array.from(courseMap.values()));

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

    // Helper to get resolved tags for a course (supports both direct course.tags and legacy course_tags)
    const getCourseTags = useCallback((course) => {
        if (!course) return [];
        // 1. Direct tags array on course row (bigint[] / array of numbers)
        if (Array.isArray(course.tags) && course.tags.length > 0) {
            return course.tags
                .map(id => allTagsMap.get(Number(id)))
                .filter(Boolean);
        }
        // 2. Legacy course_tags join fallback
        if (Array.isArray(course.course_tags) && course.course_tags.length > 0) {
            return course.course_tags.map(ct => ct.tags).filter(Boolean);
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

        return result;
    }, [courses, activeFilter, searchQuery, getCourseTags]);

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
                                { text: 'View Store', onPress: () => router.push('/store') },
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
                        <View className={`${isExpired ? 'bg-rose-50 border-rose-200' : course.is_public ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200'} border px-1.5 py-0.5 rounded mr-1`}>
                            <Text className={`text-[9px] ${isExpired ? 'text-rose-600' : course.is_public ? 'text-green-600' : 'text-amber-600'} font-bold`}>
                                {isExpired ? 'EXPIRED' : (course.is_public ? 'FREE' : 'PAID')}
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

                {/* Action Icon for Expired Access */}
                {isExpired && (
                    <View className="justify-center pr-4">
                        <Ionicons name="lock-closed" size={22} color="#f43f5e" opacity={0.8} />
                    </View>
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
                        <View className="flex-1 justify-center items-center mt-20 px-8 opacity-60">
                            <Ionicons name="library-outline" size={64} color="#94a3b8" />
                            <Text className="text-slate-500 text-center mt-4 font-medium">No courses found.</Text>
                            <Text className="text-slate-400 text-center text-xs mt-1">
                                Your enrolled courses will appear here.
                            </Text>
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
