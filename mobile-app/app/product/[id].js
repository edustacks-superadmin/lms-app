import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, Text, ScrollView, Image, TouchableOpacity, ActivityIndicator, Alert, useWindowDimensions, BackHandler, Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import RenderHtml from 'react-native-render-html';
import { useLocalSearchParams, useRouter, useNavigation } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { getApiUrl, ORG_CONFIG } from '../../config/organization';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import PostHtmlView from '../../components/PostHtmlView';
import ProductOfferBanner from '../../components/ProductOfferBanner';

const hasComplexHtml = (html) => {
    if (!html) return false;
    return /<table|<tbody|<tr|<th|<td|display:\s*(grid|flex)|linear-gradient|<iframe|<video/i.test(html);
};

export default function ProductDetails() {
    const { id, from } = useLocalSearchParams();
    const router = useRouter();
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();

    const handleBack = useCallback(() => {
        if (from === 'Store' || (!from && !router.canGoBack())) {
            try {
                navigation.navigate('(drawer)', {
                    screen: 'home',
                    params: { screen: 'Store' }
                });
                return;
            } catch (e) {
                console.log('Error navigating back to Store:', e);
            }
        }
        if (from && from !== 'Store') {
            router.replace(from);
            return;
        }
        if (router.canGoBack()) {
            router.back();
        } else {
            router.replace('/(drawer)/home');
        }
    }, [from, router, navigation]);

    useEffect(() => {
        const onBackPress = () => {
            handleBack();
            return true;
        };
        const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
        return () => sub.remove();
    }, [handleBack]);
    const [product, setProduct] = useState(null);
    const [productTags, setProductTags] = useState([]);
    const [loading, setLoading] = useState(true);
    const [buying, setBuying] = useState(false);
    const [courseContent, setCourseContent] = useState([]);
    const [expandedChapters, setExpandedChapters] = useState({});
    const [copied, setCopied] = useState(false);
    const copyTimeoutRef = useRef(null);
    const { width } = useWindowDimensions();

    useEffect(() => {
        return () => {
            if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
        };
    }, []);

    // Auto-refresh product details & pricing when returning to screen
    useFocusEffect(
        useCallback(() => {
            if (id) fetchProductDetails();
        }, [id])
    );

    useEffect(() => {
        if (id) fetchProductDetails();
    }, [id]);

    const fetchProductDetails = async () => {
        try {
            const rawVal = String(id || '').trim();
            const isNumeric = /^\d+$/.test(rawVal);
            let query = supabase.from('products').select('*');
            query = isNumeric ? query.eq('id', Number(rawVal)) : query.ilike('slug', rawVal);
            const { data, error } = await query.single();

            if (error) throw error;
            setProduct(data);
            setLoading(false);

            // Fetch product tags if available
            if (data?.tags && Array.isArray(data.tags) && data.tags.length > 0) {
                const tagIds = data.tags.map(Number).filter(n => !isNaN(n));
                if (tagIds.length > 0) {
                    const { data: tagsData } = await supabase
                        .from('tags')
                        .select('id, name, color')
                        .in('id', tagIds);
                    setProductTags(tagsData || []);
                }
            } else {
                setProductTags([]);
            }

            // Fetch course content in background using numeric product ID
            fetchCourseContent(data.id);
        } catch (error) {
            console.error('Error fetching product:', error);
            Alert.alert('Error', 'Product not found');
            handleBack();
            setLoading(false);
        }
    };

    const organizeChapters = (chapters) => {
        if (!chapters || chapters.length === 0) return [];
        const chMap = {};
        const roots = [];

        const sorted = [...chapters].sort((a, b) => (a.order || 0) - (b.order || 0));
        sorted.forEach(ch => {
            chMap[ch.id] = {
                ...ch,
                subChapters: [],
                chapter_contents: (ch.chapter_contents || []).sort((a, b) => (a.order || 0) - (b.order || 0))
            };
        });

        sorted.forEach(ch => {
            if (ch.parent_id && chMap[ch.parent_id]) {
                chMap[ch.parent_id].subChapters.push(chMap[ch.id]);
            } else {
                roots.push(chMap[ch.id]);
            }
        });

        return roots;
    };

    const fetchCourseContent = async (productId) => {
        try {
            // 1. Try public curriculum API first (bypasses RLS and returns complete syllabus)
            try {
                const apiRes = await fetch(getApiUrl(`/api/store/products/${productId}/curriculum`));
                if (apiRes.ok) {
                    const apiData = await apiRes.json();
                    if (Array.isArray(apiData) && apiData.length > 0) {
                        const parsedCourses = apiData.map(course => ({
                            ...course,
                            chapters: organizeChapters(course.chapters)
                        }));
                        setCourseContent(parsedCourses);
                        if (parsedCourses[0]?.chapters?.[0]) {
                            setExpandedChapters({ [parsedCourses[0].chapters[0].id]: true });
                        }
                        return;
                    }
                }
            } catch (apiErr) {
                console.log('Curriculum API error, using Supabase fallback:', apiErr);
            }

            // 2. Supabase query fallback
            const { data, error } = await supabase
                .from('courses')
                .select(`
                    id, title,
                    chapters (
                        id, name, order, parent_id,
                        chapter_contents (
                            id, title, type, free_preview, order
                        )
                    )
                `)
                .contains('allowed_products', [parseInt(productId) || productId]);

            if (error) {
                console.error('Error fetching course content:', error);
                return;
            }

            if (data && data.length > 0) {
                const parsedCourses = data.map(course => ({
                    ...course,
                    chapters: organizeChapters(course.chapters)
                }));
                setCourseContent(parsedCourses);

                if (parsedCourses[0]?.chapters?.[0]) {
                    setExpandedChapters({ [parsedCourses[0].chapters[0].id]: true });
                }
            }
        } catch (err) {
            console.error('Error fetching course content:', err);
        }
    };

    const toggleChapter = (chapterId) => {
        setExpandedChapters(prev => ({
            ...prev,
            [chapterId]: !prev[chapterId]
        }));
    };

    const handlePreview = (content) => {
        if (!content.free_preview) {
            Alert.alert('Locked Content', 'This content is only available after purchase.');
            return;
        }

        // Navigate to content player
        router.push({
            pathname: '/course/content/[id]',
            params: { id: content.id }
        });
    };

    const handleBuy = async () => {
        if (!product) return;
        setBuying(true);

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                Alert.alert('Error', 'Please login to continue');
                setBuying(false);
                return;
            }

            router.push({
                pathname: '/checkout',
                params: { productId: product.id }
            });

        } catch (error) {
            console.error('Error:', error);
            Alert.alert('Error', error.message || 'An error occurred');
        } finally {
            setBuying(false);
        }
    };

    if (loading) {
        return (
            <View className="flex-1 bg-white justify-center items-center">
                <ActivityIndicator size="large" color="#2563EB" />
            </View>
        );
    }

    if (!product) return null;

    const discount = product.strikethrough_price && product.price < product.strikethrough_price
        ? Math.round(((product.strikethrough_price - product.price) / product.strikethrough_price) * 100)
        : 0;

    const productUrl = `${ORG_CONFIG.webUrl}/store/product/${product.id}`;

    const handleCopyLink = async () => {
        try {
            await Clipboard.setStringAsync(productUrl);
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            setCopied(true);
            if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
            copyTimeoutRef.current = setTimeout(() => setCopied(false), 2000);
        } catch (err) {
            console.error('Failed to copy product link:', err);
            Alert.alert('Error', 'Could not copy link to clipboard.');
        }
    };

    const handleShare = async () => {
        try {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            const priceLabel = product.price > 0
                ? (discount > 0 ? `₹${product.price} (${discount}% OFF)` : `₹${product.price}`)
                : 'Free';
            await Share.share({
                title: product.title,
                message: `${product.title} — ${priceLabel}\n\nCheck it out on ${ORG_CONFIG.name}:\n${productUrl}`,
                url: productUrl,
            });
        } catch (err) {
            console.error('Error sharing product:', err);
        }
    };

    const getImageUrl = (imagePath) => {
        if (!imagePath) return null;
        if (imagePath.startsWith('http')) return imagePath;
        const cleanPath = imagePath.startsWith('/') ? imagePath.slice(1) : imagePath;
        // Import ORG_CONFIG if not already imported, but it seems to be missing in imports.
        // Actually ORG_CONFIG isn't imported in [id].js based on the view_file output.
        // I need to start my replacement earlier to add the import if it's missing, 
        // OR just hardcode the supabase URL logic if I can't easily add the import without a larger diff.
        // Looking at explore.js, it imported ORG_CONFIG. 
        // Let's check imports in [id].js again.
        // Imports are lines 1-8. ORG_CONFIG is NOT imported.
        // I should stick to the current plan but maybe simpler logic or assume I'll add the import in a separate block? 
        // No, I should do it properly. 
        // Wait, replace_file_content targets specific lines. 
        // I'll assume supabase client is available, maybe I can just use supabase.storage... 
        // But explore.js used ORG_CONFIG.supabase.url. 
        // Effectively `supabase` client usually has the URL too. 
        // `supabase.storageUrl` isn't always standard.
        // Let's Import ORG_CONFIG first.
        return `https://xalbtjoykovnlbjeddtv.supabase.co/storage/v1/object/public/${cleanPath}`;
    };

    return (
        <SafeAreaView className="flex-1 bg-white" edges={['top']}>
            <StatusBar style="dark" />

            <View className="flex-1 relative">
                <TouchableOpacity
                    onPress={handleBack}
                    className="absolute top-4 left-4 z-20 w-10 h-10 bg-white/80 rounded-full items-center justify-center shadow-sm backdrop-blur-md"
                >
                    <Ionicons name="arrow-back" size={24} color="#1e293b" />
                </TouchableOpacity>

                <View className="absolute top-4 right-4 z-20 flex-row items-center gap-2">
                    <TouchableOpacity
                        onPress={handleCopyLink}
                        activeOpacity={0.75}
                        accessibilityLabel="Copy product link"
                        className="h-10 px-3 bg-white/90 rounded-full flex-row items-center justify-center shadow-sm backdrop-blur-md border border-slate-200/70"
                    >
                        <Ionicons
                            name={copied ? 'checkmark-circle' : 'copy-outline'}
                            size={19}
                            color={copied ? '#16a34a' : '#1e293b'}
                        />
                        {copied && (
                            <Text className="ml-1.5 text-xs font-bold text-green-600">Copied!</Text>
                        )}
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={handleShare}
                        activeOpacity={0.75}
                        accessibilityLabel="Share product"
                        className="w-10 h-10 bg-white/90 rounded-full items-center justify-center shadow-sm backdrop-blur-md border border-slate-200/70"
                    >
                        <Ionicons name="share-social-outline" size={20} color="#1e293b" />
                    </TouchableOpacity>
                </View>

                <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
                    <View className="w-full bg-white">
                        {getImageUrl(product.image) ? (
                            <Image
                                source={{ uri: getImageUrl(product.image) }}
                                className="w-full"
                                style={{ height: 280, width: '100%' }}
                                resizeMode="contain"
                            />
                        ) : (
                            <View className="w-full h-64 bg-gray-100 items-center justify-center">
                                <Ionicons name="image-outline" size={64} color="#cbd5e1" />
                            </View>
                        )}
                        {/* Removed badge from over image */}
                    </View>

                    <View className="px-5 pt-6">
                        <Text className="text-2xl font-bold text-slate-900 mb-2 leading-tight">
                            {product.title}
                        </Text>

                        {/* Product Tags */}
                        {productTags.length > 0 && (
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                                {productTags.map(t => (
                                    <View
                                        key={t.id}
                                        style={{
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                            paddingHorizontal: 9,
                                            paddingVertical: 3.5,
                                            borderRadius: 6,
                                            backgroundColor: `${t.color || '#2563eb'}18`,
                                            borderWidth: 1,
                                            borderColor: `${t.color || '#2563eb'}35`,
                                        }}
                                    >
                                        <View
                                            style={{
                                                width: 6,
                                                height: 6,
                                                borderRadius: 3,
                                                backgroundColor: t.color || '#2563eb',
                                                marginRight: 5,
                                            }}
                                        />
                                        <Text style={{ fontSize: 11, fontWeight: '700', color: t.color || '#2563eb' }}>
                                            {t.name}
                                        </Text>
                                    </View>
                                ))}
                            </View>
                        )}

                        <View className="flex-row items-center flex-wrap gap-2 mb-6">
                            <Text className="text-3xl font-black text-blue-600">
                                {product.price > 0 ? `₹${product.price}` : 'Free'}
                            </Text>
                            {product.strikethrough_price && (
                                <Text className="text-base text-slate-400 line-through">
                                    ₹{product.strikethrough_price}
                                </Text>
                            )}
                            {discount > 0 && (
                                <View className="bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                    <Text className="text-emerald-700 font-extrabold text-xs">
                                        {discount}% OFF
                                    </Text>
                                </View>
                            )}
                        </View>

                        <ProductOfferBanner productId={product.id} />

                        <View className="mb-8">
                            <Text className="text-lg font-bold text-slate-800 mb-2">About this Course</Text>
                            {product.description || product.short_description ? (
                                hasComplexHtml(product.description || product.short_description) ? (
                                    <PostHtmlView content={product.description || product.short_description} />
                                ) : (
                                    <RenderHtml
                                        contentWidth={width - 40}
                                        source={{ html: product.description || product.short_description }}
                                        tagsStyles={{
                                            body: { color: '#475569', fontSize: 16, lineHeight: 24 },
                                            p: { marginBottom: 10 },
                                            ul: { marginBottom: 10, paddingLeft: 20 },
                                            ol: { marginBottom: 10, paddingLeft: 20 },
                                            li: { marginBottom: 5 },
                                            h1: { fontSize: 22, fontWeight: 'bold', marginBottom: 10, color: '#1e293b' },
                                            h2: { fontSize: 20, fontWeight: 'bold', marginBottom: 8, color: '#334155' },
                                            strong: { fontWeight: 'bold', color: '#0f172a' }
                                        }}
                                    />
                                )
                            ) : (
                                <Text className="text-slate-500 italic">No description available.</Text>
                            )}
                        </View>

                        {courseContent.length > 0 && (
                            <View className="mb-8">
                                <Text className="text-lg font-bold text-slate-800 mb-3">Course Content</Text>

                                {courseContent.map(course => (
                                    <View key={course.id} className="mb-4">
                                        {courseContent.length > 1 && (
                                            <Text className="text-base font-bold text-slate-700 mb-2">{course.title}</Text>
                                        )}

                                        {course.chapters?.map(chapter => {
                                            const directCount = chapter.chapter_contents?.length || 0;
                                            const subChapters = chapter.subChapters || [];
                                            const subCount = subChapters.length;
                                            const totalLessons = directCount + subChapters.reduce((acc, sub) => acc + (sub.chapter_contents?.length || 0), 0);

                                            return (
                                                <View key={chapter.id} className="mb-3 border border-gray-200 rounded-xl overflow-hidden bg-white">
                                                    <TouchableOpacity
                                                        onPress={() => toggleChapter(chapter.id)}
                                                        className="flex-row items-center justify-between p-4 bg-gray-50"
                                                        activeOpacity={0.7}
                                                    >
                                                        <View className="flex-row items-center flex-1">
                                                            <View className="w-9 h-9 bg-white rounded-lg items-center justify-center mr-3 shadow-sm">
                                                                <Ionicons name="document-text" size={18} color="#64748b" />
                                                            </View>
                                                            <View className="flex-1">
                                                                <Text className="font-bold text-slate-700 text-sm mb-0.5" numberOfLines={1}>
                                                                    {chapter.name}
                                                                </Text>
                                                                <Text className="text-xs text-slate-500 font-medium">
                                                                    {subCount > 0 && directCount === 0
                                                                        ? `${subCount} ${subCount === 1 ? 'Topic' : 'Topics'} • ${totalLessons} ${totalLessons === 1 ? 'Lesson' : 'Lessons'}`
                                                                        : `${totalLessons} ${totalLessons === 1 ? 'Lesson' : 'Lessons'}`}
                                                                </Text>
                                                            </View>
                                                        </View>
                                                        <Ionicons
                                                            name={expandedChapters[chapter.id] ? "chevron-up" : "chevron-down"}
                                                            size={20}
                                                            color="#94a3b8"
                                                        />
                                                    </TouchableOpacity>

                                                    {expandedChapters[chapter.id] && (
                                                        <View className="border-t border-gray-100">
                                                            {/* Sub-chapters if present */}
                                                            {subChapters.length > 0 && (
                                                                <View>
                                                                    {subChapters.map(sub => (
                                                                        <View key={sub.id} className="border-b border-gray-100 bg-slate-50/70 p-3 pl-6">
                                                                            <View className="flex-row items-center mb-2">
                                                                                <Ionicons name="folder-outline" size={16} color="#3b82f6" />
                                                                                <Text className="font-semibold text-slate-800 text-xs ml-2 flex-1">
                                                                                    {sub.name}
                                                                                </Text>
                                                                                {sub.chapter_contents?.length > 0 && (
                                                                                    <Text className="text-[11px] text-slate-500">
                                                                                        {sub.chapter_contents.length} {sub.chapter_contents.length === 1 ? 'Item' : 'Items'}
                                                                                    </Text>
                                                                                )}
                                                                            </View>
                                                                            {sub.chapter_contents?.map((content, idx) => (
                                                                                <TouchableOpacity
                                                                                    key={content.id}
                                                                                    className={`flex-row items-center justify-between py-2 pl-4 ${idx < sub.chapter_contents.length - 1 ? 'border-b border-gray-100/60' : ''}`}
                                                                                    onPress={() => handlePreview(content)}
                                                                                    activeOpacity={content.free_preview ? 0.7 : 1}
                                                                                    disabled={!content.free_preview}
                                                                                >
                                                                                    <View className="flex-row items-center flex-1 mr-3">
                                                                                        <View className={`w-6 h-6 rounded-full items-center justify-center mr-2 ${content.type === 'video' ? 'bg-blue-100' : content.type === 'exam' ? 'bg-purple-100' : 'bg-orange-100'}`}>
                                                                                            <Ionicons
                                                                                                name={content.type === 'video' ? 'play' : content.type === 'exam' ? 'clipboard-outline' : 'document-text'}
                                                                                                size={12}
                                                                                                color={content.type === 'video' ? '#2563eb' : content.type === 'exam' ? '#7c3aed' : '#ea580c'}
                                                                                            />
                                                                                        </View>
                                                                                        <Text className="text-xs text-slate-700 font-medium flex-1" numberOfLines={2}>
                                                                                            {content.title}
                                                                                        </Text>
                                                                                    </View>
                                                                                    {content.free_preview ? (
                                                                                        <View className="bg-emerald-50 px-2 py-0.5 rounded">
                                                                                            <Text className="text-emerald-600 font-bold text-[10px]">Free</Text>
                                                                                        </View>
                                                                                    ) : (
                                                                                        <View className="bg-amber-50 px-2 py-0.5 rounded flex-row items-center">
                                                                                            <Ionicons name="diamond" size={10} color="#d97706" />
                                                                                            <Text className="text-amber-600 font-bold text-[10px] ml-1">Premium</Text>
                                                                                        </View>
                                                                                    )}
                                                                                </TouchableOpacity>
                                                                            ))}
                                                                        </View>
                                                                    ))}
                                                                </View>
                                                            )}

                                                            {/* Direct Contents */}
                                                            {chapter.chapter_contents?.length > 0 && (
                                                                chapter.chapter_contents.map((content, index) => (
                                                                    <TouchableOpacity
                                                                        key={content.id}
                                                                        className={`flex-row items-center justify-between px-4 py-3 ${index < chapter.chapter_contents.length - 1 ? 'border-b border-gray-50' : ''}`}
                                                                        onPress={() => handlePreview(content)}
                                                                        activeOpacity={content.free_preview ? 0.7 : 1}
                                                                        disabled={!content.free_preview}
                                                                    >
                                                                        <View className="flex-row items-center flex-1 mr-3">
                                                                            <View className={`w-7 h-7 rounded-full items-center justify-center mr-2.5 ${content.type === 'video' ? 'bg-blue-100' : content.type === 'exam' ? 'bg-purple-100' : 'bg-orange-100'}`}>
                                                                                <Ionicons
                                                                                    name={content.type === 'video' ? 'play' : content.type === 'exam' ? 'clipboard-outline' : 'document-text'}
                                                                                    size={14}
                                                                                    color={content.type === 'video' ? '#2563eb' : content.type === 'exam' ? '#7c3aed' : '#ea580c'}
                                                                                />
                                                                            </View>
                                                                            <Text className="text-sm text-slate-700 font-medium flex-1" numberOfLines={2}>
                                                                                {content.title}
                                                                            </Text>
                                                                        </View>

                                                                        {content.free_preview ? (
                                                                            <View className="bg-emerald-50 px-3 py-1.5 rounded-lg">
                                                                                <Text className="text-emerald-600 font-bold text-xs">Free</Text>
                                                                            </View>
                                                                        ) : (
                                                                            <View className="bg-amber-50 px-3 py-1.5 rounded-lg flex-row items-center">
                                                                                <Ionicons name="diamond" size={11} color="#d97706" />
                                                                                <Text className="text-amber-600 font-bold text-xs ml-1.5">Premium</Text>
                                                                            </View>
                                                                        )}
                                                                    </TouchableOpacity>
                                                                ))
                                                            )}

                                                            {totalLessons === 0 && (
                                                                <View className="p-4">
                                                                    <Text className="text-center text-slate-400 text-sm italic">
                                                                        No content in this chapter yet.
                                                                    </Text>
                                                                </View>
                                                            )}
                                                        </View>
                                                    )}
                                                </View>
                                            );
                                        })}
                                    </View>
                                ))}
                            </View>
                        )}
                    </View>
                </ScrollView>

                <View
                    className="absolute bottom-0 left-0 right-0 bg-white border-t border-gray-100 p-4 px-6 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]"
                    style={{ paddingBottom: Math.max(insets.bottom, 12) + 8 }}
                >
                    <TouchableOpacity
                        onPress={handleBuy}
                        disabled={buying}
                        className={`w-full py-4 rounded-xl flex-row items-center justify-center ${buying ? 'bg-blue-400' : 'bg-blue-600'} shadow-lg shadow-blue-200`}
                    >
                        {buying ? (
                            <ActivityIndicator color="white" />
                        ) : (
                            <>
                                <Text className="text-white font-bold text-lg mr-2">
                                    {product.price > 0 ? 'Buy Now' : 'Enroll for Free'}
                                </Text>
                                <Ionicons name="arrow-forward" size={20} color="white" />
                            </>
                        )}
                    </TouchableOpacity>
                </View>
            </View>
        </SafeAreaView>
    );
}
