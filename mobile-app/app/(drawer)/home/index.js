import React, { useEffect, useState, useMemo, useRef } from 'react';
import { View, Text, FlatList, TouchableOpacity, ActivityIndicator, Alert, ScrollView, RefreshControl, NativeModules, Linking } from 'react-native';
import { Image } from 'expo-image';
import { useRouter, useNavigation, useLocalSearchParams } from 'expo-router';
import { DrawerActions } from '@react-navigation/native';
import { supabase } from '../../../lib/supabase';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import HorizontalScrollSection from '../../../components/HorizontalScrollSection';
import ContentCard from '../../../components/ContentCard';
import BannerCard from '../../../components/BannerCard';
import SoftUpdateBanner from '../../../components/SoftUpdateBanner';
import HomePromoBanner from '../../../components/HomePromoBanner';
import { ORG_CONFIG, getApiUrl } from '../../../config/organization';
import { fetchAppConfig, isFeatureEnabled } from '../../../lib/configService';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { checkSessionValidity } from '../../../lib/sessionService';
import { fetchResumeStudyItems, fetchRecentlyAddedContent } from '../../../lib/dashboardStudy';
import { cartService } from '../../../lib/cartService';
import { useTheme } from '../../../context/ThemeContext';

const DASHBOARD_CACHE_KEY = '@dashboard_cache_v2';

export default function Dashboard() {
    const { isDark, colors } = useTheme();
    const router = useRouter();
    const navigation = useNavigation();
    const { screen, tab } = useLocalSearchParams();

    useEffect(() => {
        const target = screen || tab;
        if (target === 'Store' || target === 'Explore') {
            navigation.navigate('Store');
        } else if (target === 'My Courses' || target === 'Learn') {
            navigation.navigate('My Courses');
        }
    }, [screen, tab]);

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [userName, setUserName] = useState('');
    const [quote, setQuote] = useState(null);
    const [cartCount, setCartCount] = useState(0);
    const [cartProductIds, setCartProductIds] = useState(new Set());
    const [storeFilter, setStoreFilter] = useState('all');

    useEffect(() => {
        cartService.getCart().then(c => {
            setCartCount(c?.count || 0);
            setCartProductIds(new Set((c?.items || []).map(i => i.product_id || i.id)));
        }).catch(() => {});
        const unsubscribe = cartService.subscribeCart((count, cart) => {
            setCartCount(count || 0);
            if (cart?.items) {
                setCartProductIds(new Set(cart.items.map(i => i.product_id || i.id)));
            }
        });
        return unsubscribe;
    }, []);

    const filteredStoreCourses = useMemo(() => {
        const list = Array.isArray(newCourses) ? newCourses : [];
        if (storeFilter === 'all') return list;
        return list.filter(p => {
            const t = (p?.title || '').toLowerCase();
            if (storeFilter === 'tests') return /test\s*series|mock|quiz|\bexam\b/.test(t);
            if (storeFilter === 'enotes') return /enote|e-note|study\s*material/.test(t);
            if (storeFilter === 'pyqs') return /pyq|booklet/.test(t);
            if (storeFilter === 'qrc') return /quick\s*revision|revision\s*chart|\bqrc\b/.test(t);
            if (storeFilter === 'videos') return /video|recorded|combo|batch|course/.test(t) && !/test\s*series|booklet|enote|e-note|chart/.test(t);
            return true;
        });
    }, [newCourses, storeFilter]);

    const handleBannerPress = (item) => {
        const rawUrl = (item?.link_url || '').trim();
        if (!rawUrl) {
            navigation.navigate('Store');
            return;
        }
        if (rawUrl.startsWith('/')) {
            router.push(rawUrl);
            return;
        }
        const prodMatch = rawUrl.match(/\/product\/(\d+)/i);
        if (prodMatch) {
            router.push({ pathname: '/product/[id]', params: { id: prodMatch[1] } });
            return;
        }
        const courseMatch = rawUrl.match(/\/course\/(\d+)/i);
        if (courseMatch) {
            router.push(`/course/${courseMatch[1]}`);
            return;
        }
        Linking.openURL(rawUrl).catch(() => navigation.navigate('Store'));
    };

    const handleQuickAddToCart = async (product) => {
        if (!product?.id) return;
        if (cartProductIds.has(product.id)) {
            router.push('/(drawer)/cart');
            return;
        }
        setCartProductIds(prev => new Set([...prev, product.id]));
        setCartCount(prev => prev + 1);
        const res = await cartService.addToCart(product);
        if (!res?.success && res?.message !== 'Already in cart') {
            const c = await cartService.getCart().catch(() => null);
            setCartCount(c?.count || 0);
            setCartProductIds(new Set((c?.items || []).map(i => i.product_id || i.id)));
        }
    };
    const [resumeCourse, setResumeCourse] = useState(null);
    const [recentContent, setRecentContent] = useState([]);

    // New state for enhanced sections
    const [resumeContent, setResumeContent] = useState([]);
    const [newCourses, setNewCourses] = useState([]);
    const [recentPosts, setRecentPosts] = useState([]);
    const [bannerAds, setBannerAds] = useState([]);
    const bannerFlatListRef = useRef(null);
    const bannerIndexRef = useRef(0);

    useEffect(() => {
        if (!Array.isArray(bannerAds) || bannerAds.length <= 1) return;
        const timer = setInterval(() => {
            const nextIdx = (bannerIndexRef.current + 1) % bannerAds.length;
            bannerIndexRef.current = nextIdx;
            try {
                bannerFlatListRef.current?.scrollToIndex({ index: nextIdx, animated: true });
            } catch (_) {}
        }, 3500);
        return () => clearInterval(timer);
    }, [bannerAds.length]);
    const [monthlyLeaders, setMonthlyLeaders] = useState([]);
    const [pausedExams, setPausedExams] = useState([]);
    const [appConfig, setAppConfig] = useState(null);

    const [loadingStep, setLoadingStep] = useState('Checking session...');

    useEffect(() => {
        let isMounted = true;
        (async () => {
            // 1. Instant Cache Hydration: Render instantly (0ms) from local cache
            try {
                const cachedRaw = await AsyncStorage.getItem(DASHBOARD_CACHE_KEY);
                if (cachedRaw && isMounted) {
                    const c = JSON.parse(cachedRaw);
                    if (c.userName) setUserName(c.userName);
                    if (c.quote) setQuote(c.quote);
                    if (c.bannerAds?.length) setBannerAds(c.bannerAds);
                    if (c.newCourses?.length) setNewCourses(c.newCourses);
                    if (c.recentPosts?.length) setRecentPosts(c.recentPosts);
                    if (c.monthlyLeaders?.length) setMonthlyLeaders(c.monthlyLeaders);
                    if (c.pausedExams?.length) setPausedExams(c.pausedExams);
                    if (c.recentContent?.length) setRecentContent(c.recentContent);
                    // Hide full-page spinner immediately for returning users!
                    setLoading(false);
                }
            } catch (err) {
                console.log('[Dashboard] Cache hydration error:', err);
            }
            if (isMounted) {
                fetchDashboardData(true);
            }
        })();

        return () => { isMounted = false; };
    }, []);

    async function fetchDashboardData(isBackground = false) {
        try {
            if (!isBackground) {
                setLoading(true);
            }
            setLoadingStep('Verifying user...');
            const { data: { user }, error: authError } = await supabase.auth.getUser();

            if (authError || !user) {
                console.log('Auth check failed or no user:', authError);
                try { router.dismissAll(); } catch (_) {}
                router.replace('/');
                return;
            }

            const isSessionValid = await checkSessionValidity();
            if (!isSessionValid) {
                console.log('Session invalid on another device, logging out.');
                setUserName('');
                setResumeCourse(null);
                setResumeContent([]);
                try {
                    await AsyncStorage.multiRemove([
                        'app_active_session_id',
                        DASHBOARD_CACHE_KEY,
                        'app_logged_in_member_id',
                        'ebooklet_active_member_id'
                    ]);
                    await supabase.auth.signOut();
                } catch (_) {}
                try { router.dismissAll(); } catch (_) {}
                router.replace('/');
                return;
            }

            setLoadingStep('Loading profile...');
            // 1. Fetch Profile (Essential for memberId)
            let member = null;
            let memberId = null;
            try {
                // Try auth_user_id first for guaranteed matching
                let { data: memberData } = await supabase
                    .from('members')
                    .select('id, first_name, last_name, display_name')
                    .eq('auth_user_id', user.id)
                    .maybeSingle();

                if (!memberData && user.email) {
                    const { data: emailMember } = await supabase
                        .from('members')
                        .select('id, first_name, last_name, display_name')
                        .ilike('email', user.email.trim())
                        .maybeSingle();
                    memberData = emailMember;
                }

                member = memberData;
            } catch (e) {
                console.log('Error fetching member:', e);
            }

            if (member) {
                memberId = member.id;
                AsyncStorage.setItem('app_logged_in_member_id', String(member.id)).catch(() => {});
                const fullName = member.display_name || [member.first_name, member.last_name].filter(Boolean).join(' ') || 'Student';
                setUserName(fullName);
            }

            // PROGRESSIVE LOADING: Unblock UI shell immediately so user never sees a 20s frozen spinner!
            setLoading(false);
            setLoadingStep('Fetching dashboard items...');

            // Prepare all non-blocking fetches
            const dashboardFetches = [
                // App Configuration (for version check & soft update banner)
                (async () => {
                    try {
                        const cfg = await fetchAppConfig();
                        if (cfg) setAppConfig(cfg);
                    } catch (e) {
                        console.log('App config fetch error in dashboard:', e);
                    }
                })(),

                // Resume Content Fetch (paused exams + recent content across enrolled/accessible courses)
                (async () => {
                    if (!memberId) {
                        console.log('[Dashboard] Skipping Resume Fetch (No Member ID)');
                        return;
                    }
                    try {
                        const items = await fetchResumeStudyItems(memberId);
                        setPausedExams(items);
                    } catch (e) {
                        console.log('Resume fetch error:', e);
                    }
                })(),

                // Recently Added Content (last 7 days, strictly from enrolled/batch/public mobile-accessible courses)
                (async () => {
                    if (!memberId) return;
                    try {
                        const items = await fetchRecentlyAddedContent(memberId);
                        setRecentContent(items);
                    } catch (e) {
                        console.log('Recently added fetch error:', e);
                    }
                })(),

                // Store/Products Fetch
                (async () => {
                    try {
                        const { data: allProducts } = await supabase
                            .from('products')
                            .select('id, title, image, price, strikethrough_price, created_at')
                            .eq('institute_id', ORG_CONFIG.id)
                            .order('created_at', { ascending: false })
                            .limit(120);
                        if (allProducts) setNewCourses(allProducts);
                    } catch (e) { console.log('Products fetch error:', e); }
                })(),

                // Posts Fetch
                (async () => {
                    try {
                        const { data: posts } = await supabase
                            .from('posts')
                            .select('id, title, description, icon, cover_image, created_at, category_id, publication_date, is_featured')
                            .eq('institute_id', ORG_CONFIG.id)
                            .eq('is_deleted', false)
                            .eq('status', 'published')
                            .lte('publication_date', new Date().toISOString())
                            .order('is_featured', { ascending: false })
                            .order('created_at', { ascending: false })
                            .limit(10);

                        if (posts) {
                            const categoryIds = [...new Set(posts.map(p => p.category_id).filter(id => id != null))];
                            let categoriesMap = {};
                            if (categoryIds.length > 0) {
                                const { data: categoriesData } = await supabase.from('categories').select('id, name, color').in('id', categoryIds);
                                if (categoriesData) categoriesData.forEach(cat => categoriesMap[cat.id] = cat);
                            }
                            setRecentPosts(posts.map(post => ({ ...post, category: categoriesMap[post.category_id] })));
                        }
                    } catch (e) { console.log('Posts fetch error:', e); }
                })(),

                // Banner Fetch
                (async () => {
                    try {
                        const { data: banners } = await supabase
                            .from('banner_ads')
                            .select('*')
                            .eq('institute_id', ORG_CONFIG.id)
                            .eq('status', 'Active')
                            .order('created_at', { ascending: false })
                            .limit(10);
                        if (banners) setBannerAds(banners);
                    } catch (e) { console.log('Banners fetch error:', e); }
                })(),

                // Leaderboard Fetch
                (async () => {
                    try {
                        const { data: leaders } = await supabase.rpc('get_leaderboard', { p_time_filter: 'month', p_limit: 10 });
                        if (leaders) setMonthlyLeaders(leaders);
                    } catch (e) { console.log('Leaderboard fetch error:', e); }
                })(),

                // Quote Fetch
                (async () => {
                    try {
                        const { data: quoteData } = await supabase.from('quotes').select('text, author').eq('status', 'Active');
                        if (quoteData?.length > 0) setQuote(quoteData[Math.floor(Math.random() * quoteData.length)]);
                        else setQuote({ text: "Learning is a treasure that will follow its owner everywhere.", author: "Chinese Proverb" });
                    } catch (e) { console.log('Quote fetch error:', e); }
                })(),
            ];

            // Core fetches above include Resume Your Study and Recently Added

            // Wait for core fetches to settle
            await Promise.allSettled(dashboardFetches);
            console.log('[Dashboard] All fetches settled.');
        } catch (error) {
            console.error('Final Dashboard Error:', error);
        } finally {
            console.log('[Dashboard] Loading complete.');
            setLoading(false);
            setRefreshing(false);

            // Persist latest cache snapshot for 0ms cold-start next launch
            try {
                AsyncStorage.setItem(DASHBOARD_CACHE_KEY, JSON.stringify({
                    userName,
                    quote,
                    bannerAds,
                    newCourses,
                    recentPosts,
                    monthlyLeaders,
                    pausedExams,
                    recentContent,
                    timestamp: Date.now()
                })).catch(() => {});
            } catch (cacheErr) {
                // ignore
            }
        }
    }

    const onRefresh = () => {
        setRefreshing(true);
        fetchDashboardData();
    };

    const handleLogout = async () => {
        setUserName('');
        setResumeCourse(null);
        setResumeContent([]);
        try {
            await AsyncStorage.multiRemove([
                'app_active_session_id',
                DASHBOARD_CACHE_KEY,
                'app_logged_in_member_id',
                'ebooklet_active_member_id'
            ]);
        } catch (_) {}
        await supabase.auth.signOut();
        try { router.dismissAll(); } catch (_) {}
        router.replace('/');
    };

    const renderHeader = () => (
        <View className="pt-4">

            {/* Soft In-App Update Banner */}
            {appConfig && (
                <View className="mb-2">
                    <SoftUpdateBanner config={appConfig} />
                </View>
            )}

            {/* Welcome Greeting */}
            {userName && (
                <View className="mb-2 px-6 pt-2">
                    <Text style={{ color: colors.text }} className="text-xl font-bold">Welcome back, {userName}! 👋</Text>
                </View>
            )}

            {/* Quote Widget */}
            {quote && (
                <View className="px-6 mb-3">
                    <View style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }} className="flex-row items-center p-2.5 rounded-xl">
                        <View className="w-1 h-7 bg-blue-500 rounded-full mr-3" />
                        <View className="flex-1">
                            <Text style={{ color: colors.subtext }} className="italic text-xs">"{quote.text}"</Text>
                            <Text style={{ color: colors.muted }} className="text-[10px] mt-0.5 font-medium">— {quote.author}</Text>
                        </View>
                    </View>
                </View>
            )}

            {/* Top Hero Announcements / Offer Banners (Above the Fold) */}
            {bannerAds.length > 0 && (
                <View style={{ backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1 }} className="px-5 py-3.5">
                    <View className="flex-row items-center justify-between mb-2.5">
                        <View className="flex-row items-center gap-2">
                            <View className="w-7 h-7 bg-amber-50 rounded-lg items-center justify-center">
                                <Ionicons name="megaphone" size={15} color="#f59e0b" />
                            </View>
                            <Text style={{ color: colors.text }} className="text-sm font-bold">Offers & Announcements</Text>
                        </View>
                        <TouchableOpacity onPress={() => navigation.navigate('Store')} className="flex-row items-center">
                            <Text className="text-amber-600 font-semibold text-xs">Explore</Text>
                            <Ionicons name="chevron-forward" size={13} color="#d97706" style={{ marginLeft: 2 }} />
                        </TouchableOpacity>
                    </View>
                    <FlatList
                        ref={bannerFlatListRef}
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        data={bannerAds}
                        keyExtractor={(item, index) => item.id?.toString() || index.toString()}
                        contentContainerStyle={{ gap: 12 }}
                        snapToInterval={252}
                        decelerationRate="fast"
                        getItemLayout={(_, index) => ({ length: 252, offset: 252 * index, index })}
                        onMomentumScrollEnd={(e) => {
                            const x = e?.nativeEvent?.contentOffset?.x || 0;
                            bannerIndexRef.current = Math.round(x / 252);
                        }}
                        onScrollToIndexFailed={() => {}}
                        renderItem={({ item }) => (
                            <TouchableOpacity
                                activeOpacity={0.88}
                                className="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-200"
                                style={{ width: 240 }}
                                onPress={() => handleBannerPress(item)}
                            >
                                {(item.image_url || item.banner_url) ? (
                                    <Image source={{ uri: item.image_url || item.banner_url }} style={{ width: '100%', height: 125 }} contentFit="cover" transition={200} />
                                ) : (
                                    <View className="w-full h-[125px] bg-amber-50 items-center justify-center">
                                        <Ionicons name="image-outline" size={32} color="#fcd34d" />
                                    </View>
                                )}
                                {!item.hide_title && item.title && (
                                    <View style={{ backgroundColor: colors.card }} className="px-3 py-2 flex-row items-center justify-between">
                                        <Text style={{ color: colors.text }} className="text-xs font-bold flex-1 pr-2" numberOfLines={1}>{item.title}</Text>
                                        <Text className="text-[10px] font-bold text-blue-500">View →</Text>
                                    </View>
                                )}
                            </TouchableOpacity>
                        )}
                    />
                </View>
            )}

            {/* Resume Your Study - Unified Section */}
            {pausedExams.length > 0 && (
                <View style={{ backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1 }} className="px-5 py-3.5">
                    {/* Section Header */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                        <View className="w-8 h-8 bg-indigo-50 rounded-lg items-center justify-center" style={{ marginRight: 12 }}>
                            <Ionicons name="play-circle" size={18} color="#6366f1" />
                        </View>
                        <Text style={{ color: colors.text }} className="text-sm font-bold">Resume Your Study</Text>
                    </View>

                    {/* Content */}
                    <FlatList
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        data={pausedExams}
                        keyExtractor={(item) => `${item.type}-${item.id}`}
                        contentContainerStyle={{ gap: 12 }}
                        renderItem={({ item }) => {
                            const courseImage = item.courseImage;
                            const targetId = item.contentId || item.id;

                            // Defensive: Don't render broken items
                            if (!targetId || String(targetId) === 'undefined') {
                                console.warn('[Dashboard v4] Skipped invalid item:', JSON.stringify(item));
                                return null;
                            }

                            return (
                                <TouchableOpacity
                                    style={{ width: 240, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }}
                                    className="rounded-2xl p-3 shadow-sm flex-row items-center"
                                    onPress={() => {
                                        console.log('[Dashboard v4] Navigating to:', item.type, targetId);

                                        if (!targetId) {
                                            Alert.alert('Error', 'Content ID is missing\n' + JSON.stringify(item));
                                            return;
                                        }

                                        if (item.type === 'exam') {
                                            router.push(`/exam/${targetId}/take`);
                                        } else {
                                            router.push(`/course/content/${targetId}`);
                                        }
                                    }}
                                >
                                    {/* Thumbnail */}
                                    <View className="w-12 h-12 rounded-full bg-gray-100 mr-3 overflow-hidden" style={{ borderRadius: 24 }}>
                                        {courseImage ? (
                                            <Image
                                                source={{ uri: courseImage }}
                                                className="w-full h-full"
                                                style={{ borderRadius: 24, width: '100%', height: '100%' }}
                                                contentFit="cover"
                                                transition={200}
                                            />
                                        ) : (
                                            <View className={`w-full h-full items-center justify-center ${item.type === 'exam' ? 'bg-red-50' :
                                                item.type === 'video' ? 'bg-blue-50' :
                                                    item.type === 'enotes' ? 'bg-indigo-50' :
                                                        item.type === 'ebooklet' ? 'bg-purple-50' : 'bg-amber-50'
                                                }`}>
                                                <Ionicons
                                                    name={
                                                        item.type === 'exam' ? 'school' :
                                                            item.type === 'video' ? 'play-circle' :
                                                                (item.type === 'enotes' || item.type === 'ebooklet') ? 'book' : 'document-text'
                                                    }
                                                    size={20}
                                                    color={
                                                        item.type === 'exam' ? '#ef4444' :
                                                            item.type === 'video' ? '#3b82f6' :
                                                                item.type === 'enotes' ? '#4f46e5' :
                                                                    item.type === 'ebooklet' ? '#9333ea' : '#f59e0b'
                                                    }
                                                />
                                            </View>
                                        )}
                                    </View>

                                    {/* Details */}
                                    <View className="flex-1">
                                        <Text style={{ color: colors.text }} className="text-xs font-bold mb-0.5 leading-4" numberOfLines={1}>{item.title}</Text>
                                        <Text style={{ color: colors.muted }} className="text-[10px] mb-1" numberOfLines={1}>
                                            {item.type === 'exam'
                                                ? `${item.answeredCount || 0} answered • ${Math.floor((item.timeLeft || 0) / 60)}:${((item.timeLeft || 0) % 60).toString().padStart(2, '0')} left`
                                                : item.courseTitle || 'Course Content'
                                            }
                                        </Text>

                                        {/* Tag */}
                                        <View className="flex-row items-center">
                                            <View className={`px-1.5 py-0.5 rounded flex-row items-center ${item.type === 'exam' ? 'bg-red-50' :
                                                item.type === 'video' ? 'bg-blue-50' :
                                                    item.type === 'enotes' ? 'bg-indigo-50' :
                                                        item.type === 'ebooklet' ? 'bg-purple-50' : 'bg-amber-50'
                                                }`}>
                                                <Ionicons
                                                    name={
                                                        item.type === 'exam' ? 'school' :
                                                            item.type === 'video' ? 'play' :
                                                                (item.type === 'enotes' || item.type === 'ebooklet') ? 'book' : 'document'
                                                    }
                                                    size={8}
                                                    color={
                                                        item.type === 'exam' ? '#ef4444' :
                                                            item.type === 'video' ? '#3b82f6' :
                                                                item.type === 'enotes' ? '#4f46e5' :
                                                                    item.type === 'ebooklet' ? '#9333ea' : '#f59e0b'
                                                    }
                                                    style={{ marginRight: 2 }}
                                                />
                                                <Text className={`text-[8px] font-bold ${item.type === 'exam' ? 'text-red-700' :
                                                    item.type === 'video' ? 'text-blue-700' :
                                                        item.type === 'enotes' ? 'text-indigo-700' :
                                                            item.type === 'ebooklet' ? 'text-purple-700' : 'text-amber-700'
                                                    }`}>
                                                    {item.type?.toUpperCase() || 'CONTENT'}
                                                </Text>
                                            </View>
                                        </View>
                                    </View>
                                </TouchableOpacity>
                            );
                        }}
                    />
                </View>
            )}

            {/* Resume Learning */}
            {resumeCourse && resumeCourse.products && (
                <View className="mb-0 px-6">
                    <Text className="text-xl font-bold text-slate-800 mb-4">Continue Learning</Text>
                    <TouchableOpacity
                        className="bg-white rounded-3xl p-5 shadow-sm border border-gray-100 overflow-hidden relative"
                        onPress={() => router.push(`/course/${resumeCourse.products.id}`)}
                    >
                        <View className="absolute top-0 left-0 bottom-0 w-1.5 bg-blue-600" />
                        <View className="flex-row">
                            <Image
                                source={{ uri: resumeCourse.products.thumbnail_url }}
                                className="w-24 h-24 rounded-2xl bg-gray-200 mr-4"
                                contentFit="cover"
                                transition={200}
                            />
                            <View className="flex-1 justify-center">
                                <View className="flex-row items-center mb-2">
                                    <View className="bg-blue-50 px-3 py-1 rounded-full border border-blue-100 self-start">
                                        <Text className="text-blue-700 text-[10px] font-bold uppercase tracking-wide">Continue</Text>
                                    </View>
                                </View>
                                <Text className="text-lg font-bold text-slate-800 mb-1 leading-6">{resumeCourse.products.title}</Text>
                                <Text className="text-slate-500 text-xs mb-3 font-medium">
                                    {resumeCourse.chapters?.title || 'Course Start'} • {resumeCourse.chapter_contents?.title || 'Overview'}
                                </Text>
                            </View>
                        </View>
                        <Text className="text-white font-bold text-sm">Resume Lesson</Text>
                    </TouchableOpacity>
                </View >
            )
            }

            {/* Recently Added Section */}
            {
                recentContent.length > 0 && (
                    <View style={{ backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1 }} className="px-5 py-3.5">
                        <View className="flex-row items-center mb-3 gap-2">
                            <View className="w-8 h-8 bg-indigo-50 rounded-lg items-center justify-center">
                                <Ionicons name="sparkles" size={16} color="#4f46e5" />
                            </View>
                            <Text style={{ color: colors.text }} className="text-sm font-bold">Recently Added</Text>
                        </View>

                        <FlatList
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            data={recentContent}
                            keyExtractor={(item) => item.id.toString()}
                            contentContainerStyle={{ gap: 12 }}
                            renderItem={({ item }) => {
                                const courseImage = item.chapters?.courses?.image;
                                const courseId = item.chapters?.courses?.id;
                                const typeLabel =
                                    item.type === 'video' ? 'Video' :
                                    item.type === 'exam' ? 'Exam' :
                                    item.type === 'enotes' ? 'eNotes' :
                                    item.type === 'ebooklet' ? 'PYQ Booklet' : 'PDF';
                                const iconBg =
                                    item.type === 'video' ? 'bg-blue-50' :
                                    item.type === 'exam' ? 'bg-red-50' :
                                    item.type === 'enotes' ? 'bg-indigo-50' :
                                    item.type === 'ebooklet' ? 'bg-purple-50' : 'bg-amber-50';
                                const iconColor =
                                    item.type === 'video' ? '#2563eb' :
                                    item.type === 'exam' ? '#dc2626' :
                                    item.type === 'enotes' ? '#4f46e5' :
                                    item.type === 'ebooklet' ? '#9333ea' : '#d97706';
                                const textColor =
                                    item.type === 'video' ? 'text-blue-700' :
                                    item.type === 'exam' ? 'text-red-700' :
                                    item.type === 'enotes' ? 'text-indigo-700' :
                                    item.type === 'ebooklet' ? 'text-purple-700' : 'text-amber-700';

                                return (
                                    <TouchableOpacity
                                        style={{ width: 240, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }}
                                        className="rounded-2xl p-3 shadow-sm flex-row items-center"
                                        onPress={() => {
                                            if (item.type === 'exam' && item.exam_id) {
                                                router.push(`/exam/${item.exam_id}/take`);
                                            } else if (item.id) {
                                                router.push({
                                                    pathname: '/course/content/[id]',
                                                    params: { id: item.id }
                                                });
                                            } else if (courseId) {
                                                router.push(`/course/${courseId}`);
                                            }
                                        }}
                                    >
                                        {/* Thumbnail */}
                                        <View className="w-12 h-12 rounded-full bg-gray-100 mr-3 overflow-hidden" style={{ borderRadius: 24 }}>
                                            {courseImage ? (
                                                <Image
                                                    source={{ uri: courseImage }}
                                                    className="w-full h-full"
                                                    style={{ borderRadius: 24, width: '100%', height: '100%' }}
                                                    contentFit="cover"
                                                    transition={200}
                                                />
                                            ) : (
                                                <View className={`w-full h-full items-center justify-center ${iconBg}`}>
                                                    <Ionicons
                                                        name={
                                                            item.type === 'video' ? 'play-circle' :
                                                                item.type === 'exam' ? 'school' :
                                                                    (item.type === 'enotes' || item.type === 'ebooklet') ? 'book' : 'document-text'
                                                        }
                                                        size={20}
                                                        color={iconColor}
                                                    />
                                                </View>
                                            )}
                                        </View>

                                        {/* Details */}
                                        <View className="flex-1">
                                            <Text style={{ color: colors.text }} className="text-xs font-bold mb-0.5 leading-4" numberOfLines={1}>{item.title}</Text>
                                            <Text className="text-[10px] text-slate-500 mb-1" numberOfLines={1}>
                                                {item.chapters?.courses?.title || 'Course Content'}
                                            </Text>

                                            {/* Tag + Date */}
                                            <View className="flex-row items-center">
                                                <View className={`px-1.5 py-0.5 rounded flex-row items-center ${iconBg}`}>
                                                    <Ionicons
                                                        name={
                                                            item.type === 'video' ? 'play' :
                                                                item.type === 'exam' ? 'school' :
                                                                    (item.type === 'enotes' || item.type === 'ebooklet') ? 'book' : 'document'
                                                        }
                                                        size={8}
                                                        color={iconColor}
                                                        style={{ marginRight: 2 }}
                                                    />
                                                    <Text className={`text-[8px] font-bold uppercase ${textColor}`}>
                                                        {typeLabel}
                                                    </Text>
                                                </View>
                                                {item.created_at && (
                                                    <Text className="text-[9px] text-slate-400 ml-2">
                                                        {new Date(item.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                                    </Text>
                                                )}
                                            </View>
                                        </View>
                                    </TouchableOpacity>
                                );
                            }}
                        />
                    </View>
                )
            }

            {/* Separator Line */}
            {
                resumeCourse && resumeCourse.products && (
                    <View style={{ height: 1, backgroundColor: '#e2e8f0', marginHorizontal: 24, marginTop: 32, marginBottom: 24 }} />
                )
            }

            {/* Popular Courses & Test Series Section */}
            {newCourses.length > 0 && (
                <View style={{ backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1 }} className="px-5 py-3.5">
                    <View className="flex-row items-center justify-between mb-2.5">
                        <View className="flex-row items-center gap-2">
                            <View className="w-8 h-8 bg-blue-50 rounded-lg items-center justify-center">
                                <Ionicons name="flame" size={16} color="#2563eb" />
                            </View>
                            <Text style={{ color: colors.text }} className="text-sm font-bold">Popular Courses &amp; Test Series</Text>
                        </View>
                        <TouchableOpacity onPress={() => navigation.navigate('Store')} className="flex-row items-center">
                            <Text className="text-blue-600 font-semibold text-xs">See All</Text>
                            <Ionicons name="chevron-forward" size={14} color="#2563eb" style={{ marginLeft: 4 }} />
                        </TouchableOpacity>
                    </View>

                    {/* Quick Category Tabs */}
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 6, marginBottom: 12 }}
                    >
                        {[
                            { key: 'all', label: 'All', storeFormat: null },
                            { key: 'videos', label: 'Video Courses', storeFormat: 'videos' },
                            { key: 'tests', label: 'Test Series', storeFormat: 'testseries' },
                            { key: 'enotes', label: 'E-Notes', storeFormat: 'enotes' },
                            { key: 'pyqs', label: 'PYQs', storeFormat: 'pyqs' },
                            { key: 'qrc', label: 'QRC', storeFormat: 'charts' },
                        ].map(tab => {
                            const active = storeFilter === tab.key;
                            return (
                                <TouchableOpacity
                                    key={tab.key}
                                    activeOpacity={0.8}
                                    onPress={() => {
                                        setStoreFilter(tab.key);
                                        if (tab.storeFormat) {
                                            navigation.navigate('Store', { filterFormat: tab.storeFormat });
                                        }
                                    }}
                                    className={`px-3 py-1 rounded-full border ${
                                        active ? 'bg-blue-600 border-blue-600' : 'bg-slate-50 border-slate-200'
                                    }`}
                                >
                                    <Text className={`text-[11px] font-bold ${active ? 'text-white' : 'text-slate-600'}`}>
                                        {tab.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>

                    <FlatList
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        data={filteredStoreCourses}
                        keyExtractor={(item) => item.id.toString()}
                        contentContainerStyle={{ gap: 12 }}
                        renderItem={({ item, index }) => {
                            const inCart = cartProductIds.has(item.id);
                            return (
                                <TouchableOpacity
                                    activeOpacity={0.9}
                                    style={{ width: 185, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }}
                                    className="rounded-2xl overflow-hidden shadow-sm"
                                    onPress={() => {
                                        if (item.id) {
                                            router.push({
                                                pathname: '/product/[id]',
                                                params: { id: item.id }
                                            });
                                        }
                                    }}
                                >
                                    <View className="relative">
                                        {item.image ? (
                                            <Image source={{ uri: item.image }} style={{ width: '100%', height: 100 }} contentFit="cover" transition={200} />
                                        ) : (
                                            <View className="w-full h-[100px] bg-blue-50 items-center justify-center">
                                                <Ionicons name="image-outline" size={32} color="#93c5fd" />
                                            </View>
                                        )}
                                        {index < 2 && storeFilter === 'all' && (
                                            <View className="absolute top-2 left-2 bg-amber-500 px-2 py-0.5 rounded-full">
                                                <Text className="text-[9px] font-black text-white">🔥 BESTSELLER</Text>
                                            </View>
                                        )}
                                    </View>
                                    <View className="p-3">
                                        <View className="mb-2" style={{ minHeight: 38 }}>
                                            <Text style={{ color: colors.text }} className="text-xs font-bold leading-snug" numberOfLines={2}>{item.title}</Text>
                                        </View>
                                        <View className="flex-row items-center flex-wrap gap-1.5 mb-2.5">
                                            <Text className="text-sm text-blue-600 font-extrabold">
                                                {item.price > 0 ? `₹${item.price}` : 'Free'}
                                            </Text>
                                            {item.strikethrough_price > item.price && (
                                                <>
                                                    <Text className="text-[10px] text-slate-400 line-through">
                                                        ₹{item.strikethrough_price}
                                                    </Text>
                                                    <View className="bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100">
                                                        <Text className="text-[9px] font-extrabold text-emerald-700">
                                                            {Math.round(((item.strikethrough_price - item.price) / item.strikethrough_price) * 100)}% OFF
                                                        </Text>
                                                    </View>
                                                </>
                                            )}
                                        </View>
                                        <TouchableOpacity
                                            activeOpacity={0.85}
                                            onPress={() => handleQuickAddToCart(item)}
                                            className={`py-1.5 rounded-lg flex-row items-center justify-center border ${
                                                inCart
                                                    ? 'bg-emerald-50 border-emerald-200'
                                                    : 'bg-blue-600 border-blue-600'
                                            }`}
                                        >
                                            <Ionicons
                                                name={inCart ? 'checkmark-circle' : 'cart-outline'}
                                                size={13}
                                                color={inCart ? '#059669' : '#ffffff'}
                                                style={{ marginRight: 4 }}
                                            />
                                            <Text className={`text-[11px] font-bold ${inCart ? 'text-emerald-700' : 'text-white'}`}>
                                                {inCart ? 'In Cart' : 'Add to Cart'}
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                </TouchableOpacity>
                            );
                        }}
                    />
                </View>
            )}

            {/* Recent Posts Section */}
            {recentPosts.length > 0 && (
                <View style={{ backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1 }} className="px-5 py-3.5">
                    <View className="flex-row items-center justify-between mb-3">
                        <View className="flex-row items-center gap-2">
                            <View className="w-8 h-8 bg-purple-50 rounded-lg items-center justify-center">
                                <Ionicons name="newspaper" size={16} color="#7c3aed" />
                            </View>
                            <Text style={{ color: colors.text }} className="text-sm font-bold">Recent Posts</Text>
                        </View>
                        <TouchableOpacity onPress={() => router.push('/(drawer)/posts')} className="flex-row items-center">
                            <Text className="text-purple-600 font-semibold text-xs">See All</Text>
                            <Ionicons name="chevron-forward" size={14} color="#7c3aed" style={{ marginLeft: 4 }} />
                        </TouchableOpacity>
                    </View>
                    <FlatList
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        data={recentPosts}
                        keyExtractor={(item) => item.id.toString()}
                        contentContainerStyle={{ gap: 12 }}
                        renderItem={({ item }) => (
                            <TouchableOpacity
                                style={{ width: 160, backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }}
                                className="rounded-b-2xl overflow-hidden shadow-sm"
                                onPress={() => {
                                    if (!item.id) {
                                        console.warn('Missing product ID');
                                        return;
                                    }
                                    router.push({
                                        pathname: '/posts/[id]',
                                        params: { id: item.id }
                                    });
                                }}
                            >
                                <View style={{ width: '100%', height: 90 }}>
                                    {item.cover_image || (item.icon && item.icon.startsWith('http')) ? (
                                        <Image
                                            source={{ uri: item.cover_image || item.icon }}
                                            style={{ width: '100%', height: '100%' }}
                                            contentFit="cover"
                                            transition={200}
                                        />
                                    ) : (
                                        <View className="w-full h-full bg-purple-50 items-center justify-center">
                                            {item.icon && !item.icon.startsWith('http') ? (
                                                <Text style={{ fontSize: 32 }}>{item.icon}</Text>
                                            ) : (
                                                <Ionicons name="newspaper-outline" size={32} color="#c4b5fd" />
                                            )}
                                        </View>
                                    )}
                                </View>

                                <View className="p-3">
                                    <View className="flex-row items-baseline gap-1" style={{ flexWrap: 'wrap' }}>
                                        {item.is_featured && (
                                            <Text style={{ fontSize: 10 }}>📌</Text>
                                        )}
                                        <Text style={{ flex: 1, color: colors.text }} className="text-sm font-bold mb-1" numberOfLines={2}>{item.title}</Text>
                                    </View>

                                    {/* Category Badge - Below Title */}
                                    {item.category && (
                                        <View
                                            className="px-2 py-0.5 rounded self-start mt-1"
                                            style={{ backgroundColor: item.category.color || '#2563EB' }}
                                        >
                                            <Text className="text-[8px] font-bold text-white uppercase tracking-wider">
                                                {item.category.name}
                                            </Text>
                                        </View>
                                    )}
                                </View>
                            </TouchableOpacity>
                        )}
                    />
                </View>
            )}

            {/* My Courses - Only show if there are courses */}


            {/* Monthly Leaderboard Preview - Top Students */}
            <View style={{ backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1 }} className="px-5 py-3.5">
                <View className="flex-row justify-between items-end mb-3">
                    <View className="flex-row items-center gap-2">
                        <View className="w-8 h-8 bg-yellow-50 rounded-lg items-center justify-center">
                            <Ionicons name="trophy" size={16} color="#ca8a04" />
                        </View>
                        <View>
                            <Text style={{ color: colors.text }} className="text-sm font-bold">Top Students</Text>
                            <Text style={{ color: colors.muted }} className="text-[10px]">This Month</Text>
                        </View>
                    </View>
                    <TouchableOpacity onPress={() => navigation.navigate('Ranking')}>
                        <Text className="text-blue-600 text-xs font-bold">View Ranking</Text>
                    </TouchableOpacity>
                </View>

                {monthlyLeaders.length > 0 ? (
                    <View className="bg-gray-50 rounded-xl overflow-hidden border border-gray-100">
                        {/* Header */}
                        <View className="flex-row py-2 px-3 bg-blue-50 border-b border-gray-200">
                            <Text className="w-8 text-center text-[10px] font-bold text-gray-500 uppercase">#</Text>
                            <Text className="flex-1 px-2 text-[10px] font-bold text-gray-500 uppercase">Student</Text>
                            <Text className="w-16 text-center text-[10px] font-bold text-gray-500 uppercase">Pts</Text>
                        </View>
                        {/* Rows */}
                        {monthlyLeaders.slice(0, 5).map((item, index) => (
                            <View key={index} style={{ backgroundColor: colors.card, borderBottomColor: colors.border, borderBottomWidth: 1 }} className="flex-row items-center py-2.5 px-3">
                                <Text className={`w-8 text-center font-bold ${index < 3 ? 'text-yellow-600' : 'text-slate-500'}`}>
                                    {index + 1}
                                </Text>
                                <View className="flex-1 px-2 flex-row items-center">
                                    {item.photo_url ? (
                                        <Image
                                            source={{ uri: item.photo_url }}
                                            style={{ width: 24, height: 24, borderRadius: 12, marginRight: 8 }}
                                            className="mr-2"
                                            contentFit="cover"
                                        />
                                    ) : (
                                        <View className="w-6 h-6 rounded-full bg-blue-100 items-center justify-center mr-2">
                                            <Text className="text-blue-700 font-bold text-[10px]">
                                                {item.name ? item.name.charAt(0).toUpperCase() : 'U'}
                                            </Text>
                                        </View>
                                    )}
                                    <Text style={{ color: colors.text }} className="font-semibold text-xs flex-1" numberOfLines={1}>
                                        {item.name || 'Unknown'}
                                    </Text>
                                </View>
                                <Text className="w-16 text-center font-bold text-blue-600 text-xs">
                                    {parseFloat(Number(item.total_score || 0).toFixed(2))}
                                </Text>
                            </View>
                        ))}
                    </View>
                ) : (
                    <View className="bg-gray-50 rounded-xl p-4 items-center justify-center border border-gray-100 border-dashed">
                        <Text className="text-slate-400 text-xs font-medium">No top learners yet this month.</Text>
                        <Text className="text-slate-300 text-[10px] mt-0.5">Be the first to take an exam!</Text>
                    </View>
                )}
            </View>
        </View >
    );



    if (loading && !userName) {
        return (
            <View className="flex-1 justify-center items-center bg-gray-50">
                <ActivityIndicator size="large" color="#2563EB" />
                <Text className="text-slate-400 mt-4 font-medium text-sm">{loadingStep}</Text>

                {/* Fallback button if stuck too long */}
                <TouchableOpacity
                    onPress={() => setLoading(false)}
                    style={{ marginTop: 40, padding: 10 }}
                >
                    <Text className="text-blue-500 text-xs">Still loading? Tap to skip</Text>
                </TouchableOpacity>
            </View>
        );
    }

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
            <StatusBar style={isDark ? 'light' : 'dark'} />

            {/* Fixed Header */}
            <View style={{ backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1 }} className="px-5 pt-4 pb-4">
                <View className="flex-row justify-between items-center">
                    <View className="flex-row items-center flex-1">
                        <TouchableOpacity
                            activeOpacity={0.7}
                            onPress={() => {
                                navigation.dispatch(DrawerActions.openDrawer());
                            }}
                            style={{ backgroundColor: colors.subtle }}
                            className="w-10 h-10 rounded-xl items-center justify-center mr-3"
                        >
                            <Ionicons name="menu" size={22} color={colors.text} />
                        </TouchableOpacity>
                        <View className="flex-1">
                            <Text style={{ color: colors.text }} className="text-xl font-bold" numberOfLines={1}>{ORG_CONFIG.name || 'Dashboard'}</Text>
                            <Text className="text-xs text-blue-500 font-medium">Student Dashboard</Text>
                        </View>
                    </View>
                    <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => router.push('/(drawer)/cart')}
                        style={isDark ? { backgroundColor: '#1e293b', borderColor: '#334155' } : undefined}
                        className="w-10 h-10 rounded-xl bg-blue-50 items-center justify-center relative border border-blue-100"
                    >
                        <Ionicons name="cart" size={21} color={isDark ? '#60a5fa' : '#2563EB'} />
                        {cartCount > 0 && (
                            <View className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 items-center justify-center border-2 border-white">
                                <Text className="text-white text-[9px] font-black">{cartCount}</Text>
                            </View>
                        )}
                    </TouchableOpacity>
                </View>
            </View>

            {/* Scrollable Content */}
            <ScrollView
                contentContainerStyle={{ paddingBottom: 88 }}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                }
            >
                <HomePromoBanner onOpenStore={() => navigation.navigate('Store')} />
                {renderHeader()}
            </ScrollView>

            {/* Floating AI Chat Button (Home Page Only) */}
            {isFeatureEnabled(appConfig, 'aiChatEnabled') && (
                <TouchableOpacity
                    onPress={() => router.push('/(drawer)/chat')}
                    activeOpacity={0.85}
                    style={{
                        position: 'absolute',
                        right: 16,
                        bottom: 16,
                        flexDirection: 'row',
                        alignItems: 'center',
                        backgroundColor: '#2563EB',
                        paddingHorizontal: 16,
                        height: 48,
                        borderRadius: 999,
                        shadowColor: '#1e3a8a',
                        shadowOffset: { width: 0, height: 4 },
                        shadowOpacity: 0.28,
                        shadowRadius: 8,
                        elevation: 6,
                        zIndex: 30,
                    }}
                >
                    <Ionicons name="sparkles" size={18} color="#ffffff" />
                    <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 13.5, marginLeft: 7 }}>
                        Ask AI
                    </Text>
                </TouchableOpacity>
            )}
        </SafeAreaView>
    );
}
