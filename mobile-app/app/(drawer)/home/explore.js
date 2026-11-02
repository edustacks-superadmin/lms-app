import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { View, Text, FlatList, TextInput, TouchableOpacity, TouchableWithoutFeedback, ActivityIndicator, ScrollView, RefreshControl, Image, Modal, Animated, Dimensions } from 'react-native';
import { useRouter, useNavigation } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../../lib/supabase';
import { ORG_CONFIG } from '../../../config/organization';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProductCardSkeleton } from '../../../components/SkeletonLoader';
import { cartService } from '../../../lib/cartService';

// ─── Smart Auto-Classifier ─────────────────────────────────────────────────────
// Extracts Exam Board, Target Post, and Resource Format from product title
// without requiring any database schema changes.

const BOARD_DEFS = [
    { key: 'APPSC', label: 'APPSC', color: '#2563eb', bg: '#dbeafe', patterns: [/\bAPPSC\b/i] },
    { key: 'SSC',   label: 'SSC',   color: '#ea580c', bg: '#fff7ed', patterns: [/\bSSC\b/i] },
    { key: 'TNPSC', label: 'TNPSC', color: '#059669', bg: '#ecfdf5', patterns: [/\bTNPSC\b/i] },
    { key: 'RRB',   label: 'RRB',   color: '#dc2626', bg: '#fef2f2', patterns: [/\bRRB\b/i] },
    { key: 'GATE',  label: 'GATE',  color: '#7c3aed', bg: '#f5f3ff', patterns: [/\bGATE\b/i] },
    { key: 'TRB',   label: 'TRB',   color: '#0891b2', bg: '#ecfeff', patterns: [/\bTRB\b/i] },
];

const POST_DEFS = [
    { key: 'AEE',      label: 'AEE',      patterns: [/\bAEE\b/i] },
    { key: 'AE',       label: 'AE',       patterns: [/\bAE\b/i] },
    { key: 'JE',       label: 'JE',       patterns: [/\bJE\b/i] },
    { key: 'Lecturer', label: 'Lecturer', patterns: [/\bLecturer\b/i, /\bPolytechnic\b/i] },
];

const FORMAT_DEFS = [
    { key: 'pyqs',        label: 'PYQs E-Booklet',       icon: '📝', patterns: [/\bPYQ/i, /\bE-Booklet\b/i] },
    { key: 'charts',      label: 'Quick Revision Chart',  icon: '📊', patterns: [/\bRevision\s*Chart\b/i, /\bQuick\s*Revision\b/i] },
    { key: 'enotes',      label: 'E-Notes',               icon: '📚', patterns: [/\bENotes?\b/i, /\bE-Notes?\b/i] },
    { key: 'testseries',  label: 'Test Series',           icon: '✍️', patterns: [/\bTest\s*Series\b/i, /\bOnline\s*Test\b/i, /\bMock\b/i] },
    { key: 'combo',       label: 'Combo / Foundation',    icon: '🎯', patterns: [/\bCombo\b/i, /\bFoundation\b/i, /\bComplete\s*Preparation\b/i] },
];

function classifyProduct(title) {
    if (!title) return { boards: [], posts: [], format: null, formatKey: null };
    const boards = [];
    for (const b of BOARD_DEFS) {
        if (b.patterns.some(p => p.test(title))) boards.push(b.key);
    }
    const posts = [];
    for (const p of POST_DEFS) {
        if (p.patterns.some(pat => pat.test(title))) posts.push(p.key);
    }
    let format = null;
    let formatKey = null;
    for (const f of FORMAT_DEFS) {
        if (f.patterns.some(p => p.test(title))) {
            format = f.label;
            formatKey = f.key;
            break;
        }
    }
    return { boards, posts, format, formatKey };
}

function getBoardDef(key) {
    return BOARD_DEFS.find(b => b.key === key);
}

// ─── Component ──────────────────────────────────────────────────────────────────

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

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

    // ─── Phase 1: Quick-Filter Ribbons ──────────────────────────────────────
    const [selectedBoard, setSelectedBoard] = useState('all');
    const [selectedFormat, setSelectedFormat] = useState('all');

    // ─── Phase 2: Deep Filter Modal ─────────────────────────────────────────
    const [showFilterModal, setShowFilterModal] = useState(false);
    const [filterBoards, setFilterBoards] = useState(new Set());
    const [filterPosts, setFilterPosts] = useState(new Set());
    const [filterFormats, setFilterFormats] = useState(new Set());
    // Pending selections inside the modal (applied only on "Show Results")
    const [pendingBoards, setPendingBoards] = useState(new Set());
    const [pendingPosts, setPendingPosts] = useState(new Set());
    const [pendingFormats, setPendingFormats] = useState(new Set());
    const modalAnim = useRef(new Animated.Value(0)).current;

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

    // ─── Pre-classify all products (memoized) ──────────────────────────────
    const classifiedProducts = useMemo(() => {
        return products.map(p => ({
            ...p,
            _cls: classifyProduct(p.title),
        }));
    }, [products]);

    // ─── Compute counts for format ribbon ──────────────────────────────────
    const formatCounts = useMemo(() => {
        const counts = {};
        FORMAT_DEFS.forEach(f => { counts[f.key] = 0; });
        classifiedProducts.forEach(p => {
            if (p._cls.formatKey) {
                counts[p._cls.formatKey] = (counts[p._cls.formatKey] || 0) + 1;
            }
        });
        return counts;
    }, [classifiedProducts]);

    // ─── Active filter count for badge on filter button ─────────────────────
    const activeFilterCount = useMemo(() => {
        return filterBoards.size + filterPosts.size + filterFormats.size;
    }, [filterBoards, filterPosts, filterFormats]);

    // ─── Combined Smart Filter ─────────────────────────────────────────────
    const filteredProducts = useMemo(() => {
        let result = classifiedProducts;

        // DB Category filter
        if (selectedCategory !== 'all') {
            result = result.filter(p => p.category_id === selectedCategory);
        }
        // Search
        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            result = result.filter(p =>
                (p.title && p.title.toLowerCase().includes(query)) ||
                (p.short_description && p.short_description.toLowerCase().includes(query))
            );
        }
        // Phase 1: Quick Ribbon — Board
        if (selectedBoard !== 'all') {
            result = result.filter(p => p._cls.boards.includes(selectedBoard));
        }
        // Phase 1: Quick Ribbon — Format
        if (selectedFormat !== 'all') {
            result = result.filter(p => p._cls.formatKey === selectedFormat);
        }
        // Phase 2: Deep Filter Modal selections
        if (filterBoards.size > 0) {
            result = result.filter(p => p._cls.boards.some(b => filterBoards.has(b)));
        }
        if (filterPosts.size > 0) {
            result = result.filter(p => p._cls.posts.some(pt => filterPosts.has(pt)));
        }
        if (filterFormats.size > 0) {
            result = result.filter(p => filterFormats.has(p._cls.formatKey));
        }

        return result;
    }, [classifiedProducts, selectedCategory, searchQuery, selectedBoard, selectedFormat, filterBoards, filterPosts, filterFormats]);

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

    // ─── Filter Modal Handlers ──────────────────────────────────────────────
    const openFilterModal = () => {
        setPendingBoards(new Set(filterBoards));
        setPendingPosts(new Set(filterPosts));
        setPendingFormats(new Set(filterFormats));
        setShowFilterModal(true);
        Animated.spring(modalAnim, {
            toValue: 1,
            useNativeDriver: true,
            tension: 65,
            friction: 11,
        }).start();
    };

    const closeFilterModal = () => {
        Animated.timing(modalAnim, {
            toValue: 0,
            duration: 200,
            useNativeDriver: true,
        }).start(() => setShowFilterModal(false));
    };

    const applyFilters = () => {
        setFilterBoards(new Set(pendingBoards));
        setFilterPosts(new Set(pendingPosts));
        setFilterFormats(new Set(pendingFormats));
        closeFilterModal();
    };

    const clearAllFilters = () => {
        setPendingBoards(new Set());
        setPendingPosts(new Set());
        setPendingFormats(new Set());
    };

    const clearAllActiveFilters = () => {
        setFilterBoards(new Set());
        setFilterPosts(new Set());
        setFilterFormats(new Set());
        setSelectedBoard('all');
        setSelectedFormat('all');
        setSelectedCategory('all');
        setSearchQuery('');
    };

    const togglePendingBoard = (key) => {
        setPendingBoards(prev => {
            const next = new Set(prev);
            next.has(key) ? next.delete(key) : next.add(key);
            return next;
        });
    };
    const togglePendingPost = (key) => {
        setPendingPosts(prev => {
            const next = new Set(prev);
            next.has(key) ? next.delete(key) : next.add(key);
            return next;
        });
    };
    const togglePendingFormat = (key) => {
        setPendingFormats(prev => {
            const next = new Set(prev);
            next.has(key) ? next.delete(key) : next.add(key);
            return next;
        });
    };

    // Compute how many products match pending filters (preview count)
    const pendingFilterCount = useMemo(() => {
        let result = classifiedProducts;
        if (pendingBoards.size > 0) {
            result = result.filter(p => p._cls.boards.some(b => pendingBoards.has(b)));
        }
        if (pendingPosts.size > 0) {
            result = result.filter(p => p._cls.posts.some(pt => pendingPosts.has(pt)));
        }
        if (pendingFormats.size > 0) {
            result = result.filter(p => pendingFormats.has(p._cls.formatKey));
        }
        return result.length;
    }, [classifiedProducts, pendingBoards, pendingPosts, pendingFormats]);

    const pendingTotalSelected = useMemo(() => {
        return pendingBoards.size + pendingPosts.size + pendingFormats.size;
    }, [pendingBoards, pendingPosts, pendingFormats]);

    // ─── Micro-Badge Component ──────────────────────────────────────────────
    const MicroBadge = ({ label, color, bg }) => (
        <View style={{ backgroundColor: bg, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, marginRight: 4, marginTop: 4 }}>
            <Text style={{ color, fontSize: 9, fontWeight: '800', letterSpacing: 0.3 }}>{label}</Text>
        </View>
    );

    // ─── Product Card ───────────────────────────────────────────────────────
    const renderProduct = ({ item }) => {
        const discount = item.strikethrough_price && item.price < item.strikethrough_price
            ? Math.round(((item.strikethrough_price - item.price) / item.strikethrough_price) * 100)
            : 0;

        const imageUrl = getImageUrl(item.image);
        const isInCart = cartProductIds.has(item.id);
        const cls = item._cls || classifyProduct(item.title);

        return (
            <TouchableOpacity
                className="bg-white rounded-2xl mx-4 my-2 p-3.5 border border-slate-200/80 shadow-xs"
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
                {/* Top row: Image + Content */}
                <View className="flex-row items-start">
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
                            {/* Micro-Badges Row */}
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 3 }}>
                                {cls.boards.map(bk => {
                                    const bd = getBoardDef(bk);
                                    return bd ? <MicroBadge key={bk} label={bd.label} color={bd.color} bg={bd.bg} /> : null;
                                })}
                                {cls.posts.map(pk => (
                                    <MicroBadge key={pk} label={pk} color="#4338ca" bg="#eef2ff" />
                                ))}
                                {cls.format && (
                                    <MicroBadge label={cls.format} color="#b45309" bg="#fffbeb" />
                                )}
                            </View>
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
                </View>
            </TouchableOpacity>
        );
    };

    // ─── Filter Chip (used inside the modal) ───────────────────────────────
    const FilterChip = ({ label, selected, onPress, color, icon }) => (
        <TouchableOpacity
            onPress={onPress}
            activeOpacity={0.7}
            style={{
                flexDirection: 'row', alignItems: 'center',
                paddingHorizontal: 14, paddingVertical: 8,
                borderRadius: 20, marginRight: 8, marginBottom: 8,
                backgroundColor: selected ? (color || '#2563eb') : '#f1f5f9',
                borderWidth: 1.5,
                borderColor: selected ? (color || '#2563eb') : '#e2e8f0',
            }}
        >
            {icon ? <Text style={{ marginRight: 5, fontSize: 13 }}>{icon}</Text> : null}
            <Text style={{
                fontSize: 12.5, fontWeight: '700',
                color: selected ? '#fff' : '#475569',
            }}>{label}</Text>
            {selected && (
                <Ionicons name="checkmark" size={14} color="#fff" style={{ marginLeft: 5 }} />
            )}
        </TouchableOpacity>
    );

    // ─── Active Filter Chips Strip ─────────────────────────────────────────
    const hasAnyFilter = activeFilterCount > 0 || selectedBoard !== 'all' || selectedFormat !== 'all' || selectedCategory !== 'all' || searchQuery.length > 0;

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
                {/* Header: Storefront icon on left, Cart on right */}
                <View className="flex-row items-center justify-between mb-3">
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

                {/* Search Bar + Filter Button */}
                <View className="flex-row items-center mb-3 gap-2">
                    <View className="flex-1 flex-row items-center bg-slate-100/90 rounded-xl px-3.5 h-10 border border-slate-200/70">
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
                    {/* Filter Button with active badge */}
                    <TouchableOpacity
                        onPress={openFilterModal}
                        activeOpacity={0.7}
                        style={{
                            width: 40, height: 40, borderRadius: 12,
                            backgroundColor: activeFilterCount > 0 ? '#2563eb' : '#f1f5f9',
                            borderWidth: 1,
                            borderColor: activeFilterCount > 0 ? '#2563eb' : '#e2e8f0',
                            alignItems: 'center', justifyContent: 'center',
                        }}
                    >
                        <Ionicons name="options" size={18} color={activeFilterCount > 0 ? '#fff' : '#64748b'} />
                        {activeFilterCount > 0 && (
                            <View style={{
                                position: 'absolute', top: -5, right: -5,
                                backgroundColor: '#ef4444', minWidth: 18, height: 18,
                                borderRadius: 9, alignItems: 'center', justifyContent: 'center',
                                paddingHorizontal: 4, borderWidth: 2, borderColor: '#fff',
                            }}>
                                <Text style={{ color: '#fff', fontSize: 9, fontWeight: '900' }}>{activeFilterCount}</Text>
                            </View>
                        )}
                    </TouchableOpacity>
                </View>

                {/* ─── Phase 1: Exam Commission Ribbon ─────────────────────────── */}
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    className="mb-2"
                    contentContainerStyle={{ paddingRight: 16 }}
                >
                    <TouchableOpacity
                        onPress={() => setSelectedBoard('all')}
                        style={{
                            paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20,
                            marginRight: 7,
                            backgroundColor: selectedBoard === 'all' ? '#1e293b' : '#f8fafc',
                            borderWidth: 1.5,
                            borderColor: selectedBoard === 'all' ? '#1e293b' : '#e2e8f0',
                        }}
                    >
                        <Text style={{
                            fontSize: 11.5, fontWeight: '700',
                            color: selectedBoard === 'all' ? '#fff' : '#64748b',
                        }}>All Exams</Text>
                    </TouchableOpacity>
                    {BOARD_DEFS.map(b => {
                        const isActive = selectedBoard === b.key;
                        return (
                            <TouchableOpacity
                                key={b.key}
                                onPress={() => setSelectedBoard(isActive ? 'all' : b.key)}
                                style={{
                                    paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20,
                                    marginRight: 7,
                                    backgroundColor: isActive ? b.color : b.bg,
                                    borderWidth: 1.5,
                                    borderColor: isActive ? b.color : '#e2e8f0',
                                }}
                            >
                                <Text style={{
                                    fontSize: 11.5, fontWeight: '800',
                                    color: isActive ? '#fff' : b.color,
                                }}>{b.label}</Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>

                {/* ─── Phase 1: Resource Format Carousel ───────────────────────── */}
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    className="mb-3"
                    contentContainerStyle={{ paddingRight: 16 }}
                >
                    <TouchableOpacity
                        onPress={() => setSelectedFormat('all')}
                        style={{
                            paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20,
                            marginRight: 7,
                            backgroundColor: selectedFormat === 'all' ? '#1e293b' : '#f8fafc',
                            borderWidth: 1.5,
                            borderColor: selectedFormat === 'all' ? '#1e293b' : '#e2e8f0',
                        }}
                    >
                        <Text style={{
                            fontSize: 11, fontWeight: '700',
                            color: selectedFormat === 'all' ? '#fff' : '#64748b',
                        }}>All Types</Text>
                    </TouchableOpacity>
                    {FORMAT_DEFS.map(f => {
                        const isActive = selectedFormat === f.key;
                        const count = formatCounts[f.key] || 0;
                        return (
                            <TouchableOpacity
                                key={f.key}
                                onPress={() => setSelectedFormat(isActive ? 'all' : f.key)}
                                style={{
                                    flexDirection: 'row', alignItems: 'center',
                                    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20,
                                    marginRight: 7,
                                    backgroundColor: isActive ? '#b45309' : '#fffbeb',
                                    borderWidth: 1.5,
                                    borderColor: isActive ? '#b45309' : '#fde68a',
                                }}
                            >
                                <Text style={{ fontSize: 12, marginRight: 4 }}>{f.icon}</Text>
                                <Text style={{
                                    fontSize: 11, fontWeight: '700',
                                    color: isActive ? '#fff' : '#92400e',
                                }}>{f.label}</Text>
                                {count > 0 && (
                                    <View style={{
                                        marginLeft: 5, backgroundColor: isActive ? 'rgba(255,255,255,0.3)' : '#fef3c7',
                                        paddingHorizontal: 5, paddingVertical: 1, borderRadius: 8,
                                    }}>
                                        <Text style={{ fontSize: 9.5, fontWeight: '800', color: isActive ? '#fff' : '#92400e' }}>{count}</Text>
                                    </View>
                                )}
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>

            {/* Active Filters Strip */}
            {hasAnyFilter && (
                <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Text style={{ fontSize: 12, fontWeight: '600', color: '#64748b' }}>
                            {filteredProducts.length} {filteredProducts.length === 1 ? 'course' : 'courses'} found
                        </Text>
                        <TouchableOpacity onPress={clearAllActiveFilters} style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <Ionicons name="close-circle-outline" size={14} color="#ef4444" style={{ marginRight: 3 }} />
                            <Text style={{ fontSize: 11, fontWeight: '700', color: '#ef4444' }}>Clear All</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}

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
                            {hasAnyFilter && (
                                <TouchableOpacity onPress={clearAllActiveFilters} style={{ marginTop: 12, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: '#2563eb', borderRadius: 20 }}>
                                    <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>Clear All Filters</Text>
                                </TouchableOpacity>
                            )}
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

            {/* ─── Phase 2: Deep Filter Bottom Sheet Modal ───────────────────── */}
            <Modal
                visible={showFilterModal}
                transparent
                animationType="none"
                onRequestClose={closeFilterModal}
                statusBarTranslucent
            >
                {/* Full-screen container with dimmed backdrop */}
                <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
                    {/* Tap backdrop to dismiss */}
                    <TouchableWithoutFeedback onPress={closeFilterModal}>
                        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
                    </TouchableWithoutFeedback>

                    {/* Bottom Sheet */}
                    <Animated.View
                        style={{
                            backgroundColor: '#ffffff',
                            borderTopLeftRadius: 28,
                            borderTopRightRadius: 28,
                            height: Math.min(SCREEN_HEIGHT * 0.82, 660),
                            maxHeight: '85%',
                            flexDirection: 'column',
                            overflow: 'hidden',
                            shadowColor: '#000',
                            shadowOffset: { width: 0, height: -4 },
                            shadowOpacity: 0.15,
                            shadowRadius: 16,
                            elevation: 24,
                            transform: [{
                                translateY: modalAnim.interpolate({
                                    inputRange: [0, 1],
                                    outputRange: [SCREEN_HEIGHT || 800, 0],
                                }),
                            }],
                        }}
                    >
                        {/* Drag Handle */}
                        <View style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 6 }}>
                            <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: '#cbd5e1' }} />
                        </View>

                        {/* Sheet Header (Fixed) */}
                        <View style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            paddingHorizontal: 20,
                            paddingBottom: 14,
                            borderBottomWidth: 1,
                            borderBottomColor: '#f1f5f9',
                        }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center' }}>
                                    <Ionicons name="filter" size={17} color="#2563eb" />
                                </View>
                                <Text style={{ fontSize: 17, fontWeight: '800', color: '#0f172a' }}>Filter Courses</Text>
                                {pendingTotalSelected > 0 && (
                                    <View style={{ backgroundColor: '#2563eb', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10 }}>
                                        <Text style={{ color: '#ffffff', fontSize: 11, fontWeight: '800' }}>{pendingTotalSelected}</Text>
                                    </View>
                                )}
                            </View>

                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                                {pendingTotalSelected > 0 && (
                                    <TouchableOpacity onPress={clearAllFilters} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                                        <Text style={{ fontSize: 13, fontWeight: '700', color: '#ef4444' }}>Reset</Text>
                                    </TouchableOpacity>
                                )}
                                <TouchableOpacity
                                    onPress={closeFilterModal}
                                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                    style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' }}
                                >
                                    <Ionicons name="close" size={18} color="#64748b" />
                                </TouchableOpacity>
                            </View>
                        </View>

                        {/* Scrollable Filters Body (flex: 1 enables smooth scrolling) */}
                        <ScrollView
                            style={{ flex: 1 }}
                            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: 24 }}
                            showsVerticalScrollIndicator={true}
                            keyboardShouldPersistTaps="handled"
                            bounces={true}
                        >
                            {/* Section 1: Exam Board */}
                            <View style={{ marginBottom: 20 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#475569', letterSpacing: 0.6 }}>
                                        📋  EXAM COMMISSION / BOARD
                                    </Text>
                                    {pendingBoards.size > 0 && (
                                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#2563eb' }}>
                                            {pendingBoards.size} selected
                                        </Text>
                                    )}
                                </View>
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                                    {BOARD_DEFS.map(b => (
                                        <FilterChip
                                            key={b.key}
                                            label={b.label}
                                            selected={pendingBoards.has(b.key)}
                                            onPress={() => togglePendingBoard(b.key)}
                                            color={b.color}
                                        />
                                    ))}
                                </View>
                            </View>

                            {/* Section 2: Target Post */}
                            <View style={{ marginBottom: 20 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#475569', letterSpacing: 0.6 }}>
                                        🎯  TARGET POST / CADRE
                                    </Text>
                                    {pendingPosts.size > 0 && (
                                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#4338ca' }}>
                                            {pendingPosts.size} selected
                                        </Text>
                                    )}
                                </View>
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                                    {POST_DEFS.map(p => (
                                        <FilterChip
                                            key={p.key}
                                            label={p.label}
                                            selected={pendingPosts.has(p.key)}
                                            onPress={() => togglePendingPost(p.key)}
                                            color="#4338ca"
                                        />
                                    ))}
                                </View>
                            </View>

                            {/* Section 3: Resource Format */}
                            <View style={{ marginBottom: 10 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#475569', letterSpacing: 0.6 }}>
                                        📦  RESOURCE FORMAT / PRODUCT TYPE
                                    </Text>
                                    {pendingFormats.size > 0 && (
                                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#b45309' }}>
                                            {pendingFormats.size} selected
                                        </Text>
                                    )}
                                </View>
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                                    {FORMAT_DEFS.map(f => (
                                        <FilterChip
                                            key={f.key}
                                            label={f.label}
                                            selected={pendingFormats.has(f.key)}
                                            onPress={() => togglePendingFormat(f.key)}
                                            color="#b45309"
                                            icon={f.icon}
                                        />
                                    ))}
                                </View>
                            </View>
                        </ScrollView>

                        {/* Sticky Action Footer (Always 100% visible, never cut off) */}
                        <View style={{
                            flexDirection: 'row',
                            paddingHorizontal: 20,
                            paddingTop: 12,
                            paddingBottom: Math.max(insets.bottom, 16),
                            backgroundColor: '#ffffff',
                            borderTopWidth: 1,
                            borderTopColor: '#f1f5f9',
                            gap: 12,
                            shadowColor: '#000',
                            shadowOffset: { width: 0, height: -3 },
                            shadowOpacity: 0.06,
                            shadowRadius: 6,
                            elevation: 12,
                        }}>
                            <TouchableOpacity
                                onPress={clearAllFilters}
                                activeOpacity={0.7}
                                disabled={pendingTotalSelected === 0}
                                style={{
                                    flex: 1,
                                    paddingVertical: 13,
                                    borderRadius: 14,
                                    borderWidth: 1.5,
                                    borderColor: pendingTotalSelected > 0 ? '#cbd5e1' : '#f1f5f9',
                                    backgroundColor: '#f8fafc',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    opacity: pendingTotalSelected > 0 ? 1 : 0.45,
                                }}
                            >
                                <Text style={{
                                    fontSize: 13,
                                    fontWeight: '700',
                                    color: pendingTotalSelected > 0 ? '#475569' : '#94a3b8'
                                }}>
                                    Clear All
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                onPress={applyFilters}
                                activeOpacity={0.85}
                                style={{
                                    flex: 2,
                                    paddingVertical: 13,
                                    borderRadius: 14,
                                    backgroundColor: '#2563eb',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexDirection: 'row',
                                    shadowColor: '#2563eb',
                                    shadowOffset: { width: 0, height: 3 },
                                    shadowOpacity: 0.3,
                                    shadowRadius: 6,
                                    elevation: 4,
                                }}
                            >
                                <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#ffffff', marginRight: 6 }}>
                                    Show {pendingFilterCount} {pendingFilterCount === 1 ? 'Course' : 'Courses'}
                                </Text>
                                <Ionicons name="arrow-forward" size={15} color="#ffffff" />
                            </TouchableOpacity>
                        </View>
                    </Animated.View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}
