import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { View, Text, FlatList, TextInput, TouchableOpacity, ActivityIndicator, ScrollView, RefreshControl, Image } from 'react-native';
import { useRouter, useNavigation } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../../lib/supabase';
import { ORG_CONFIG } from '../../../config/organization';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProductCardSkeleton } from '../../../components/SkeletonLoader';
import { cartService } from '../../../lib/cartService';

export default function Store() {
    const router = useRouter();
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();

    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // Live Cart State & In-Cart Tracking
    const [cartCount, setCartCount] = useState(0);
    const [cartProductIds, setCartProductIds] = useState(new Set());

    // Filter states
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [filteredProducts, setFilteredProducts] = useState([]);

    // Top Floating Toast state (never covers bottom cart buttons)
    const [toast, setToast] = useState(null);
    const toastTimerRef = useRef(null);

    const showTopToast = useCallback((message, type = 'success') => {
        if (toastTimerRef.current) {
            clearTimeout(toastTimerRef.current);
        }
        setToast({ message, type });
        toastTimerRef.current = setTimeout(() => {
            setToast(null);
            toastTimerRef.current = null;
        }, 2500);
    }, []);

    useEffect(() => {
        return () => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        };
    }, []);

    const refreshCart = useCallback(async () => {
        try {
            const cart = await cartService.getCart();
            setCartCount(cart?.count || 0);
            const ids = new Set((cart?.items || []).map(i => i.product_id || i.id));
            setCartProductIds(ids);
        } catch (e) {
            console.warn('[Store] Error refreshing cart:', e);
        }
    }, []);

    // Auto-refresh product prices, catalog, and cart badge every time student visits Store
    useFocusEffect(
        useCallback(() => {
            fetchStoreData(products.length > 0);
            refreshCart();
        }, [products.length, refreshCart])
    );

    // Subscribe to live cart changes across the entire app
    useEffect(() => {
        refreshCart();
        const unsubscribe = cartService.subscribeCart((count, cart) => {
            setCartCount(count || 0);
            if (cart && cart.items) {
                const ids = new Set(cart.items.map(i => i.product_id || i.id));
                setCartProductIds(ids);
            } else {
                refreshCart();
            }
        });
        return unsubscribe;
    }, [refreshCart]);

    const categoryMap = useMemo(() => {
        const map = {};
        (categories || []).forEach(c => {
            if (c && c.id) map[c.id] = c.name;
        });
        return map;
    }, [categories]);

    useEffect(() => {
        filterProducts();
    }, [products, searchQuery, selectedCategory]);

    const fetchStoreData = async (silent = false) => {
        try {
            if (!silent) {
                setLoading(true);
            }

            // 1. Fetch Categories
            let categoriesData = [];
            const { data: filteredCats, error: catError } = await supabase
                .from('product_categories')
                .select('id, name, institute_id')
                .eq('institute_id', ORG_CONFIG.id)
                .order('name');

            if (!catError) {
                categoriesData = filteredCats || [];
            }

            if (categoriesData.length === 0) {
                const { data: allCats, error: allError } = await supabase
                    .from('product_categories')
                    .select('id, name, institute_id')
                    .order('name');

                if (!allError && allCats) {
                    categoriesData = allCats.filter(cat => cat.institute_id === ORG_CONFIG.id);
                }
            }

            setCategories(categoriesData);

            // 2. Fetch Products with latest real-time prices
            const { data: productsData, error: prodError } = await supabase
                .from('products')
                .select('*')
                .eq('is_active', true)
                .eq('institute_id', ORG_CONFIG.id)
                .order('created_at', { ascending: false });

            if (prodError) {
                console.error('Error fetching products:', prodError);
            } else {
                setProducts(productsData || []);
            }

        } catch (error) {
            console.error('Store data fetch error:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const onRefresh = () => {
        setRefreshing(true);
        fetchStoreData(false);
        refreshCart();
    };

    const filterProducts = () => {
        let result = products;
        if (selectedCategory !== 'all') {
            result = result.filter(p => p.category_id === selectedCategory);
        }
        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            result = result.filter(p =>
                (p.title && p.title.toLowerCase().includes(query)) ||
                (p.short_description && p.short_description.toLowerCase().includes(query))
            );
        }
        setFilteredProducts(result);
    };

    const getImageUrl = (imagePath) => {
        if (!imagePath) return null;
        if (imagePath.startsWith('http')) return imagePath;
        const cleanPath = imagePath.startsWith('/') ? imagePath.slice(1) : imagePath;
        return `${ORG_CONFIG.supabase.url}/storage/v1/object/public/${cleanPath}`;
    };

    const handleAddToCart = async (product) => {
        const isCurrentlyInCart = cartProductIds.has(product.id);

        if (isCurrentlyInCart) {
            // Already added -> Open cart directly
            router.push('/(drawer)/cart');
            return;
        }

        // 1. Instantly update cart badge and in-cart button state (0ms latency)
        setCartProductIds(prev => new Set([...prev, product.id]));
        setCartCount(prev => prev + 1);

        // 2. Show top toast notification (single instance, never covers bottom cart)
        showTopToast(`${product.title} added to cart`);

        // 3. Persist via cartService
        const res = await cartService.addToCart(product);
        if (!res.success && res.message !== 'Already in cart') {
            refreshCart();
            showTopToast(res.message || 'Failed to add to cart', 'error');
        }
    };

    const renderProduct = ({ item }) => {
        const discount = item.strikethrough_price && item.price < item.strikethrough_price
            ? Math.round(((item.strikethrough_price - item.price) / item.strikethrough_price) * 100)
            : 0;

        const imageUrl = getImageUrl(item.image);
        const isInCart = cartProductIds.has(item.id);
        const categoryName = categoryMap[item.category_id] || 'Digital Course';

        return (
            <TouchableOpacity
                className="bg-white rounded-2xl mx-4 my-2 p-3.5 border border-slate-200/80 shadow-xs flex-row items-center"
                activeOpacity={0.8}
                onPress={() => {
                    if (item.id) {
                        router.push({
                            pathname: '/product/[id]',
                            params: { id: item.id, from: 'Store' }
                        });
                    }
                }}
            >
                {/* Product Image Thumbnail */}
                <View className="w-24 h-24 rounded-xl bg-slate-50 border border-slate-100 overflow-hidden relative mr-3.5 shrink-0 items-center justify-center">
                    {imageUrl ? (
                        <Image
                            source={{ uri: imageUrl }}
                            className="w-full h-full"
                            resizeMode="contain"
                        />
                    ) : (
                        <Ionicons name="book-outline" size={28} color="#94a3b8" />
                    )}
                    {discount > 0 && (
                        <View className="absolute top-1 left-1 bg-emerald-600 px-1.5 py-0.5 rounded-md shadow-xs">
                            <Text className="text-white font-extrabold text-[9px]">{discount}% OFF</Text>
                        </View>
                    )}
                </View>

                {/* Content */}
                <View className="flex-1 justify-between py-0.5">
                    <View>
                        <Text className="text-[14px] font-bold text-slate-900 leading-snug" numberOfLines={2}>
                            {item.title}
                        </Text>
                        <Text className="text-[11px] font-medium text-slate-500 mt-0.5" numberOfLines={1}>
                            {categoryName}
                        </Text>
                    </View>

                    <View className="flex-row items-center justify-between mt-2.5">
                        <View className="flex-row items-baseline flex-wrap">
                            <Text className="text-base font-extrabold text-slate-900 mr-1.5">
                                {item.price > 0 ? `₹${item.price}` : 'Free'}
                            </Text>
                            {item.strikethrough_price && item.price < item.strikethrough_price && (
                                <Text className="text-xs text-slate-400 line-through">
                                    ₹{item.strikethrough_price}
                                </Text>
                            )}
                        </View>

                        {/* Clear Add to Cart / In Cart Button */}
                        <TouchableOpacity
                            onPress={(e) => {
                                e.stopPropagation?.();
                                handleAddToCart(item);
                            }}
                            className={`px-3 py-1.5 rounded-xl flex-row items-center gap-1.5 shadow-xs ${
                                isInCart
                                    ? 'bg-emerald-50 border border-emerald-300'
                                    : 'bg-blue-600 active:bg-blue-700'
                            }`}
                            activeOpacity={0.8}
                        >
                            <Ionicons
                                name={isInCart ? "checkmark-circle" : "cart"}
                                size={14}
                                color={isInCart ? "#059669" : "#ffffff"}
                            />
                            <Text className={`text-xs font-bold ${
                                isInCart ? 'text-emerald-700' : 'text-white'
                            }`}>
                                {isInCart ? 'In Cart' : 'Add to Cart'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
            <StatusBar style="dark" />

            {/* Top Floating Toast Notification (Safe from overlapping bottom bar) */}
            {toast && (
                <View
                    style={{ position: 'absolute', top: 12, left: 16, right: 16, zIndex: 9999 }}
                    pointerEvents="box-none"
                >
                    <TouchableOpacity
                        activeOpacity={0.9}
                        onPress={() => {
                            setToast(null);
                            router.push('/(drawer)/cart');
                        }}
                        className="bg-slate-900/95 py-2.5 px-4 rounded-full flex-row items-center shadow-lg border border-slate-700/60"
                    >
                        <Ionicons
                            name={toast.type === 'error' ? "alert-circle" : "checkmark-circle"}
                            size={18}
                            color={toast.type === 'error' ? "#ef4444" : "#10B981"}
                            style={{ marginRight: 8 }}
                        />
                        <Text className="text-white text-xs font-semibold flex-1" numberOfLines={1}>
                            {toast.message}
                        </Text>
                        <View className="bg-blue-600 px-2.5 py-1 rounded-full ml-2">
                            <Text className="text-white text-[10px] font-bold">View Cart</Text>
                        </View>
                    </TouchableOpacity>
                </View>
            )}

            <View className="bg-white px-5 pt-3 border-b border-gray-100">
                {/* Header: Storefront icon on left, ONLY ONE shopping cart on right */}
                <View className="flex-row items-center justify-between mb-3.5">
                    <View className="flex-row items-center">
                        <View className="w-11 h-11 bg-blue-50 rounded-2xl items-center justify-center mr-3 border border-blue-100">
                            <Ionicons name="storefront" size={22} color="#2563EB" />
                        </View>
                        <View>
                            <Text className="text-xl font-bold text-slate-900">Store</Text>
                            <Text className="text-xs text-blue-600 font-medium">Upgrade your skills today</Text>
                        </View>
                    </View>

                    {/* Single Cart Button with Live Badge */}
                    <TouchableOpacity
                        onPress={() => router.push('/(drawer)/cart')}
                        className="w-11 h-11 bg-blue-50 rounded-2xl items-center justify-center relative border border-blue-100 shadow-xs"
                        activeOpacity={0.7}
                    >
                        <Ionicons name="cart" size={22} color="#2563EB" />
                        {cartCount > 0 && (
                            <View className="absolute -top-1.5 -right-1.5 bg-rose-500 min-w-[20px] h-5 rounded-full items-center justify-center px-1 border-2 border-white shadow-xs">
                                <Text className="text-white text-[10px] font-black">{cartCount}</Text>
                            </View>
                        )}
                    </TouchableOpacity>
                </View>

                {/* Search Bar with clear button */}
                <View className="flex-row items-center bg-slate-100/90 rounded-xl px-3.5 h-10 mb-3 border border-slate-200/70">
                    <Ionicons name="search" size={16} color="#64748b" style={{ marginRight: 8 }} />
                    <TextInput
                        placeholder="Search courses..."
                        className="flex-1 text-slate-800 text-xs py-0"
                        style={{ paddingVertical: 0 }}
                        placeholderTextColor="#94a3b8"
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                    />
                    {searchQuery.length > 0 && (
                        <TouchableOpacity onPress={() => setSearchQuery('')}>
                            <Ionicons name="close-circle" size={16} color="#94a3b8" />
                        </TouchableOpacity>
                    )}
                </View>

                {/* Category Chips: Horizontally scrollable */}
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    className="flex-row mb-3"
                    contentContainerStyle={{ paddingRight: 16 }}
                >
                    <TouchableOpacity
                        onPress={() => setSelectedCategory('all')}
                        className={`px-4 py-1.5 rounded-full mr-2 border ${
                            selectedCategory === 'all'
                                ? 'bg-blue-600 border-blue-600'
                                : 'bg-slate-100 border-slate-200/80'
                        }`}
                    >
                        <Text className={`text-xs font-bold ${
                            selectedCategory === 'all' ? 'text-white' : 'text-slate-600'
                        }`}>
                            All
                        </Text>
                    </TouchableOpacity>
                    {categories.map(cat => (
                        <TouchableOpacity
                            key={cat.id}
                            onPress={() => setSelectedCategory(cat.id)}
                            className={`px-4 py-1.5 rounded-full mr-2 border ${
                                selectedCategory === cat.id
                                    ? 'bg-blue-600 border-blue-600'
                                    : 'bg-slate-100 border-slate-200/80'
                            }`}
                        >
                            <Text className={`text-xs font-semibold ${
                                selectedCategory === cat.id ? 'text-white' : 'text-slate-600'
                            }`}>
                                {cat.name}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            </View>

            {loading && !refreshing ? (
                <View className="px-4 pt-4">
                    {[1, 2, 3, 4, 5].map(i => <ProductCardSkeleton key={i} />)}
                </View>
            ) : (
                <FlatList
                    data={filteredProducts}
                    renderItem={renderProduct}
                    keyExtractor={item => item.id.toString()}
                    contentContainerStyle={{ paddingBottom: cartCount > 0 ? 90 : 20, paddingTop: 6 }}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                    }
                    ListEmptyComponent={
                        <View className="items-center justify-center py-20">
                            <Ionicons name="search-outline" size={48} color="#cbd5e1" />
                            <Text className="text-slate-500 mt-4 font-medium">No products found</Text>
                            <Text className="text-slate-400 text-xs mt-1">Try adjusting your filters</Text>
                        </View>
                    }
                />
            )}

            {/* Bottom Floating Cart Bar */}
            {cartCount > 0 && (
                <View className="px-4 py-2.5 bg-white border-t border-slate-200 shadow-md">
                    <TouchableOpacity
                        onPress={() => router.push('/(drawer)/cart')}
                        activeOpacity={0.85}
                        className="bg-blue-600 py-3 px-4 rounded-xl flex-row items-center justify-between shadow-sm"
                    >
                        <View className="flex-row items-center gap-2">
                            <View className="w-7 h-7 rounded-full bg-blue-500 items-center justify-center">
                                <Ionicons name="cart" size={16} color="white" />
                            </View>
                            <Text className="text-white font-bold text-sm">
                                {cartCount} {cartCount === 1 ? 'course' : 'courses'} in cart
                            </Text>
                        </View>
                        <View className="flex-row items-center gap-1">
                            <Text className="text-white font-bold text-sm">View Cart</Text>
                            <Ionicons name="arrow-forward" size={16} color="white" />
                        </View>
                    </TouchableOpacity>
                </View>
            )}
        </SafeAreaView>
    );
}
