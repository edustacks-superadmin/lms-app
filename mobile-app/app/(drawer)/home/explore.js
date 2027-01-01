import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { View, Text, FlatList, TextInput, TouchableOpacity, TouchableWithoutFeedback, ActivityIndicator, ScrollView, RefreshControl, Image, Modal, Animated, Dimensions } from 'react-native';
import { useRouter, useNavigation, useLocalSearchParams } from 'expo-router';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import { supabase } from '../../../lib/supabase';
import { ORG_CONFIG } from '../../../config/organization';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../../context/ThemeContext';
import { ProductCardSkeleton } from '../../../components/SkeletonLoader';
import { cartService } from '../../../lib/cartService';
import TinyAsrVoiceButton from '../../../components/TinyAsrVoiceButton';

// ─── Smart Auto-Classifier ─────────────────────────────────────────────────────
// Extracts Exam Board, Target Post, and Resource Format from product title
// without requiring any database schema changes.

const BOARD_DEFS = [
    { key: 'APPSC', label: 'APPSC', patterns: [/\bAPPSC\b/i] },
    { key: 'SSC',   label: 'SSC',   patterns: [/\bSSC\b/i] },
    { key: 'TNPSC', label: 'TNPSC', patterns: [/\bTNPSC\b/i] },
    { key: 'RRB',   label: 'RRB',   patterns: [/\bRRB\b/i] },
    { key: 'GATE',  label: 'GATE',  patterns: [/\bGATE\b/i] },
    { key: 'TRB',   label: 'TRB',   patterns: [/\bTRB\b/i] },
];

const POST_DEFS = [
    { key: 'AEE',      label: 'AEE',      patterns: [/\bAEE\b/i] },
    { key: 'AE',       label: 'AE',       patterns: [/\bAE\b/i] },
    { key: 'JE',       label: 'JE',       patterns: [/\bJE\b/i] },
    { key: 'Lecturer', label: 'Lecturer', patterns: [/\bLecturer\b/i, /\bPolytechnic\b/i] },
];

const FORMAT_DEFS = [
    { key: 'videos',      label: 'Video Courses',         icon: '🎥', patterns: [/\bRecorded\s*Videos?\b/i, /\bVideo\s*Lectures?\b/i] },
    { key: 'pyqs',        label: 'PYQs E-Booklet',       icon: '📝', patterns: [/\bPYQ/i, /\bE-Booklet\b/i] },
    { key: 'charts',      label: 'Quick Revision Chart',  icon: '📊', patterns: [/\bRevision\s*Chart\b/i, /\bQuick\s*Revision\b/i] },
    { key: 'enotes',      label: 'E-Notes',               icon: '📚', patterns: [/\bENotes?\b/i, /\bE-Notes?\b/i] },
    { key: 'testseries',  label: 'Test Series',           icon: '✍️', patterns: [/\bTest\s*Series\b/i, /\bOnline\s*Test\b/i, /\bMock\b/i] },
    { key: 'combo',       label: 'Combo / Foundation',    icon: '🎯', patterns: [/\bCombo\b/i, /\bFoundation\b/i, /\bComplete\s*Preparation\b/i] },
];

const SORT_OPTIONS = [
    { key: 'newest',     label: 'Newest',            icon: 'time-outline' },
    { key: 'popularity', label: 'Popularity',        icon: 'flame-outline' },
    { key: 'price_asc',  label: 'Price: Low to High', icon: 'trending-up-outline' },
    { key: 'price_desc', label: 'Price: High to Low', icon: 'trending-down-outline' },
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

// ─── Component ──────────────────────────────────────────────────────────────────

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

export default function Store() {
    const { isDark, colors } = useTheme();
    const router = useRouter();
    const navigation = useNavigation();
    const route = useRoute();
    const localParams = useLocalSearchParams();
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

    // ─── Database Tags State ────────────────────────────────────────────────
    const [storeTags, setStoreTags] = useState([]);
    const [selectedTagId, setSelectedTagId] = useState('all');
    const [filterTags, setFilterTags] = useState(new Set());
    const [pendingTags, setPendingTags] = useState(new Set());

    // ─── Sorting State ──────────────────────────────────────────────────────
    const [sortBy, setSortBy] = useState('newest');
    const [pendingSortBy, setPendingSortBy] = useState('newest');

    // ─── Phase 1: Quick-Filter Ribbons ──────────────────────────────────────
    const [selectedBoard, setSelectedBoard] = useState('all');
    const [selectedFormat, setSelectedFormat] = useState('all');

    // Sync incoming filterFormat param when navigated from Home quick-category tabs
    useEffect(() => {
        const incomingFormat = route?.params?.filterFormat;
        if (!incomingFormat) return;
        const formatLabelMap = {
            testseries: /test\s*series/i,
            videos: /video/i,
            enotes: /e-?notes/i,
            pyqs: /pyq|booklet/i,
            charts: /revision\s*chart|quick\s*revision|\bqrc\b/i,
        };
        const matcher = formatLabelMap[incomingFormat];
        const matchingTag = matcher && Array.isArray(storeTags)
            ? storeTags.find(t => matcher.test(t.name || ''))
            : null;
        if (matchingTag) {
            setSelectedTagId(matchingTag.id);
            setSelectedFormat('all');
        } else {
            setSelectedFormat(incomingFormat);
            setSelectedTagId('all');
        }
        setSelectedBoard('all');
        setSelectedCategory('all');
        setSearchQuery('');
    }, [route?.params?.filterFormat, storeTags]);

    // Sync deep-link / URL query params (?board=GATE&search=Civil&format=pyqs&category=...)
    useEffect(() => {
        const boardParam = localParams?.board || route?.params?.board;
        const searchParam = localParams?.search || route?.params?.search;
        const formatParam = localParams?.format || route?.params?.format;
        const catParam = localParams?.category || route?.params?.category;
        if (!boardParam && !searchParam && !formatParam && !catParam) return;

        if (boardParam) {
            const boardNormalized = String(boardParam).trim().toLowerCase();
            const matchingTag = Array.isArray(storeTags)
                ? storeTags.find(t => String(t.name || '').trim().toLowerCase() === boardNormalized)
                : null;
            if (matchingTag) {
                setSelectedTagId(matchingTag.id);
                setSelectedBoard('all');
            } else {
                const matchedBoard = BOARD_DEFS.find(b => b.key.toLowerCase() === boardNormalized);
                if (matchedBoard) {
                    setSelectedBoard(matchedBoard.key);
                    setSelectedTagId('all');
                }
            }
        }
        if (formatParam) {
            setSelectedFormat(String(formatParam).trim().toLowerCase());
        }
        if (catParam && Array.isArray(categories) && categories.length > 0) {
            const matchedCat = categories.find(
                c => String(c.id) === String(catParam) || String(c.name || '').toLowerCase().includes(String(catParam).trim().toLowerCase())
            );
            if (matchedCat) setSelectedCategory(matchedCat.id);
        }
        if (searchParam !== undefined) {
            setSearchQuery(String(searchParam));
        }
    }, [localParams?.board, localParams?.search, localParams?.format, localParams?.category, route?.params?.board, route?.params?.search, route?.params?.format, route?.params?.category, categories, storeTags]);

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

    // ─── Database Tags Map & Helpers ──────────────────────────────────────
    const tagsMap = useMemo(() => {
        const map = new Map();
        (storeTags || []).forEach(t => {
            if (t && t.id != null) map.set(Number(t.id), t);
        });
        return map;
    }, [storeTags]);

    const getProductTags = useCallback((product) => {
        if (!product) return [];
        if (Array.isArray(product.tags) && product.tags.length > 0) {
            return product.tags
                .map(id => tagsMap.get(Number(id)))
                .filter(Boolean);
        }
        return [];
    }, [tagsMap]);

    // Dynamic tags computed from current products + all institute tags
    const dynamicTags = useMemo(() => {
        const tagCountMap = new Map();

        // 1. Tag IDs from products
        products.forEach(p => {
            const pTags = getProductTags(p);
            pTags.forEach(tag => {
                if (!tag?.name) return;
                const existing = tagCountMap.get(tag.id);
                if (existing) {
                    existing.count++;
                } else {
                    tagCountMap.set(tag.id, {
                        id: tag.id,
                        name: tag.name.trim(),
                        color: tag.color || '#2563eb',
                        count: 1,
                    });
                }
            });
        });

        // 2. Also check all tags in storeTags for any title regex matches on untagged products
        (storeTags || []).forEach(tag => {
            if (!tag?.name) return;
            const tagId = Number(tag.id);
            const pattern = new RegExp(`\\b${tag.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
            let matchCount = 0;
            products.forEach(p => {
                const hasId = Array.isArray(p.tags) && p.tags.map(Number).includes(tagId);
                if (hasId || (p.title && pattern.test(p.title))) {
                    matchCount++;
                }
            });
            if (matchCount > 0) {
                const existing = tagCountMap.get(tagId);
                if (existing) {
                    existing.count = Math.max(existing.count, matchCount);
                } else {
                    tagCountMap.set(tagId, {
                        id: tagId,
                        name: tag.name.trim(),
                        color: tag.color || '#2563eb',
                        count: matchCount,
                    });
                }
            }
        });

        return Array.from(tagCountMap.values())
            .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    }, [products, storeTags, getProductTags]);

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
        const sortActive = sortBy !== 'newest' ? 1 : 0;
        const tagRibbonActive = selectedTagId !== 'all' ? 1 : 0;
        const boardRibbonActive = selectedBoard !== 'all' ? 1 : 0;
        const formatRibbonActive = selectedFormat !== 'all' ? 1 : 0;
        return filterTags.size + filterBoards.size + filterPosts.size + filterFormats.size + sortActive + tagRibbonActive + boardRibbonActive + formatRibbonActive;
    }, [filterTags, filterBoards, filterPosts, filterFormats, sortBy, selectedTagId, selectedBoard, selectedFormat]);

    // ─── Combined Smart Filter & Sorting ───────────────────────────────────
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
        // Phase 1: Quick Ribbon — Dynamic Database Tag
        if (selectedTagId !== 'all') {
            const targetId = Number(selectedTagId);
            const targetTag = tagsMap.get(targetId);
            const pattern = targetTag?.name ? new RegExp(`\\b${targetTag.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i') : null;
            result = result.filter(p => {
                const hasId = Array.isArray(p.tags) && p.tags.map(Number).includes(targetId);
                if (hasId) return true;
                if (pattern && p.title && pattern.test(p.title)) return true;
                return false;
            });
        }
        // Phase 1: Quick Ribbon — Board
        if (selectedBoard !== 'all') {
            result = result.filter(p => p._cls.boards.includes(selectedBoard));
        }
        // Phase 1: Quick Ribbon — Format
        if (selectedFormat !== 'all') {
            result = result.filter(p => {
                if (p._cls.formatKey === selectedFormat) return true;
                const fDef = FORMAT_DEFS.find(f => f.key === selectedFormat);
                if (fDef) {
                    const pTags = getProductTags(p);
                    if (pTags.some(t => t.name.toLowerCase().includes(fDef.label.toLowerCase()))) return true;
                }
                return false;
            });
        }
        // Phase 2: Deep Filter Modal selections — Tags
        if (filterTags.size > 0) {
            result = result.filter(p => {
                const pTagIds = Array.isArray(p.tags) ? p.tags.map(Number) : [];
                if (pTagIds.some(id => filterTags.has(id))) return true;
                for (const tagId of filterTags) {
                    const tag = tagsMap.get(Number(tagId));
                    if (tag?.name && p.title) {
                        const pattern = new RegExp(`\\b${tag.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
                        if (pattern.test(p.title)) return true;
                    }
                }
                return false;
            });
        }
        if (filterBoards.size > 0) {
            result = result.filter(p => p._cls.boards.some(b => filterBoards.has(b)));
        }
        if (filterPosts.size > 0) {
            result = result.filter(p => p._cls.posts.some(pt => filterPosts.has(pt)));
        }
        if (filterFormats.size > 0) {
            result = result.filter(p => filterFormats.has(p._cls.formatKey));
        }

        // ─── Sorting Options ───────────────────────────────────────────────
        let sorted = [...result];
        if (sortBy === 'price_asc') {
            sorted.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
        } else if (sortBy === 'price_desc') {
            sorted.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
        } else if (sortBy === 'popularity') {
            sorted.sort((a, b) => {
                const discA = a.strikethrough_price ? (a.strikethrough_price - a.price) : 0;
                const discB = b.strikethrough_price ? (b.strikethrough_price - b.price) : 0;
                if (discB !== discA) return discB - discA;
                return (b.id || 0) - (a.id || 0);
            });
        } else {
            // newest (default)
            sorted.sort((a, b) => {
                if (a.created_at && b.created_at) {
                    return new Date(b.created_at) - new Date(a.created_at);
                }
                return (b.id || 0) - (a.id || 0);
            });
        }

        return sorted;
    }, [classifiedProducts, selectedCategory, searchQuery, selectedTagId, selectedBoard, selectedFormat, filterTags, filterBoards, filterPosts, filterFormats, sortBy, tagsMap, getProductTags]);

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

            // 2. Fetch Tags
            const { data: tagsData, error: tagsError } = await supabase
                .from('tags')
                .select('id, name, color, type')
                .eq('institute_id', ORG_CONFIG.id)
                .order('name');

            if (!tagsError && tagsData) {
                setStoreTags(tagsData);
            }

            // 3. Fetch Products with latest real-time prices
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
        setPendingTags(new Set(filterTags));
        setPendingBoards(new Set(filterBoards));
        setPendingPosts(new Set(filterPosts));
        setPendingFormats(new Set(filterFormats));
        setPendingSortBy(sortBy);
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
        setFilterTags(new Set(pendingTags));
        setFilterBoards(new Set(pendingBoards));
        setFilterPosts(new Set(pendingPosts));
        setFilterFormats(new Set(pendingFormats));
        setSortBy(pendingSortBy);
        closeFilterModal();
    };

    const clearAllFilters = () => {
        setPendingTags(new Set());
        setPendingBoards(new Set());
        setPendingPosts(new Set());
        setPendingFormats(new Set());
        setPendingSortBy('newest');
    };

    const clearAllActiveFilters = () => {
        setFilterTags(new Set());
        setFilterBoards(new Set());
        setFilterPosts(new Set());
        setFilterFormats(new Set());
        setSelectedTagId('all');
        setSelectedBoard('all');
        setSelectedFormat('all');
        setSelectedCategory('all');
        setSearchQuery('');
        setSortBy('newest');
    };

    const togglePendingTag = (tagId) => {
        setPendingTags(prev => {
            const next = new Set(prev);
            next.has(tagId) ? next.delete(tagId) : next.add(tagId);
            return next;
        });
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
        if (pendingTags.size > 0) {
            result = result.filter(p => {
                const pTagIds = Array.isArray(p.tags) ? p.tags.map(Number) : [];
                if (pTagIds.some(id => pendingTags.has(id))) return true;
                for (const tagId of pendingTags) {
                    const tag = tagsMap.get(Number(tagId));
                    if (tag?.name && p.title) {
                        const pattern = new RegExp(`\\b${tag.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
                        if (pattern.test(p.title)) return true;
                    }
                }
                return false;
            });
        }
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
    }, [classifiedProducts, pendingTags, pendingBoards, pendingPosts, pendingFormats, tagsMap]);

    const pendingTotalSelected = useMemo(() => {
        const sortActive = pendingSortBy !== 'newest' ? 1 : 0;
        return pendingTags.size + pendingBoards.size + pendingPosts.size + pendingFormats.size + sortActive;
    }, [pendingTags, pendingBoards, pendingPosts, pendingFormats, pendingSortBy]);

    // ─── Micro-Badge Component ──────────────────────────────────────────────
    const MicroBadge = ({ label, color = '#2563eb', bg = '#eff6ff' }) => (
        <View style={{ backgroundColor: bg, paddingHorizontal: 5, paddingVertical: 1.5, borderRadius: 4, marginRight: 4, marginTop: 2 }}>
            <Text style={{ color, fontSize: 8.5, fontWeight: '800', letterSpacing: 0.2 }}>{label}</Text>
        </View>
    );

    // ─── Unified List Item with Compact 16:9 Thumbnail ───────────────────────
    const renderProduct = ({ item }) => {
        const discount = item.strikethrough_price && item.price < item.strikethrough_price
            ? Math.round(((item.strikethrough_price - item.price) / item.strikethrough_price) * 100)
            : 0;

        const imageUrl = getImageUrl(item.image);
        const isInCart = cartProductIds.has(item.id);
        const cls = item._cls || classifyProduct(item.title);
        const itemTags = getProductTags(item);

        return (
            <TouchableOpacity
                style={{ backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1 }}
                className="px-4 py-3 flex-row items-start"
                activeOpacity={0.7}
                onPress={() => {
                    if (item.id) {
                        router.push({
                            pathname: '/product/[id]',
                            params: { id: item.id, from: 'Store' }
                        });
                    }
                }}
            >
                {/* Compact 16:9 Aspect Ratio Small Thumbnail */}
                <View
                    style={{ width: 92, aspectRatio: 16 / 9 }}
                    className="rounded-lg bg-slate-100 overflow-hidden relative mr-3.5 shrink-0 items-center justify-center border border-slate-200/60 mt-0.5"
                >
                    {imageUrl ? (
                        <Image
                            source={{ uri: imageUrl }}
                            className="w-full h-full"
                            resizeMode="cover"
                        />
                    ) : (
                        <Ionicons name="book-outline" size={22} color="#94a3b8" />
                    )}
                </View>

                {/* Content */}
                <View className="flex-1 min-w-0">
                    {/* Title */}
                    <Text
                        style={{ color: colors.text }}
                        className="text-[13.5px] font-bold leading-[18px]"
                        numberOfLines={2}
                    >
                        {item.title}
                    </Text>

                    {/* Micro-Badges Row */}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 2 }}>
                        {/* 1. Database Assigned Tags with custom hex colors */}
                        {itemTags.map(tag => (
                            <MicroBadge
                                key={tag.id}
                                label={tag.name}
                                color={tag.color || '#2563eb'}
                                bg={`${tag.color || '#2563eb'}18`}
                            />
                        ))}

                        {/* 2. Fallback auto-classified boards if no database tags assigned */}
                        {itemTags.length === 0 && cls.boards.map(bk => (
                            <MicroBadge key={bk} label={bk} color="#2563eb" bg="#eff6ff" />
                        ))}

                        {/* 3. Target Post badge */}
                        {cls.posts.map(pk => (
                            <MicroBadge key={pk} label={pk} color="#4338ca" bg="#eef2ff" />
                        ))}

                        {/* 4. Format badge (if not already represented in itemTags) */}
                        {cls.format && !itemTags.some(t => t.name.toLowerCase() === cls.format.toLowerCase()) && (
                            <MicroBadge label={cls.format} color="#b45309" bg="#fffbeb" />
                        )}
                    </View>

                    {/* Price, Discount & Add to Cart Action Row */}
                    <View className="flex-row items-center justify-between mt-2">
                        {/* Left: Price, Strikethrough & % OFF badge */}
                        <View className="flex-row items-center flex-wrap gap-1.5 flex-1 mr-2">
                            <Text style={{ color: colors.text }} className="text-[14.5px] font-black">
                                {item.price > 0 ? `₹${item.price}` : 'Free'}
                            </Text>
                            {item.strikethrough_price && item.price < item.strikethrough_price && (
                                <>
                                    <Text className="text-[11.5px] text-slate-400 line-through">
                                        ₹{item.strikethrough_price}
                                    </Text>
                                    {discount > 0 && (
                                        <View className="bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                            <Text className="text-emerald-700 font-extrabold text-[10px]">
                                                {discount}% OFF
                                            </Text>
                                        </View>
                                    )}
                                </>
                            )}
                        </View>

                        {/* Right: Compact In Cart / Add Button */}
                        <TouchableOpacity
                            onPress={(e) => {
                                e.stopPropagation?.();
                                handleAddToCart(item);
                            }}
                            className={`px-3 py-1.5 rounded-lg flex-row items-center gap-1 shrink-0 ${
                                isInCart
                                    ? 'bg-emerald-50 border border-emerald-300'
                                    : 'bg-blue-600 active:bg-blue-700'
                            }`}
                            activeOpacity={0.8}
                        >
                            <Ionicons
                                name={isInCart ? "checkmark-circle" : "cart"}
                                size={13}
                                color={isInCart ? "#059669" : "#ffffff"}
                            />
                            <Text className={`text-[11px] font-bold ${
                                isInCart ? 'text-emerald-700' : 'text-white'
                            }`}>
                                {isInCart ? 'In Cart' : 'Add'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </TouchableOpacity>
        );
    };

    // ─── Filter Chip: CONSISTENT BLUE FOR ALL SELECTED CHIPS ─────────────────
    const FilterChip = ({ label, selected, onPress, icon }) => (
        <TouchableOpacity
            onPress={onPress}
            activeOpacity={0.7}
            style={{
                flexDirection: 'row', alignItems: 'center',
                paddingHorizontal: 14, paddingVertical: 8,
                borderRadius: 20, marginRight: 8, marginBottom: 8,
                backgroundColor: selected ? '#2563eb' : '#f8fafc',
                borderWidth: 1.5,
                borderColor: selected ? '#2563eb' : '#e2e8f0',
            }}
        >
            {icon ? <Text style={{ marginRight: 5, fontSize: 13 }}>{icon}</Text> : null}
            <Text style={{
                fontSize: 12.5,
                fontWeight: selected ? '800' : '600',
                color: selected ? '#ffffff' : '#475569',
            }}>{label}</Text>
            {selected && (
                <Ionicons name="checkmark" size={14} color="#ffffff" style={{ marginLeft: 5 }} />
            )}
        </TouchableOpacity>
    );

    // ─── Active Filter State ────────────────────────────────────────────────
    const hasAnyFilter = activeFilterCount > 0 || selectedTagId !== 'all' || selectedBoard !== 'all' || selectedFormat !== 'all' || selectedCategory !== 'all' || searchQuery.length > 0 || sortBy !== 'newest';

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
            <StatusBar style={isDark ? 'light' : 'dark'} />

            {/* Top Floating Toast Notification */}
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

            <View style={{ backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1 }} className="px-5 pt-3">
                {/* Header: Storefront icon on left, Cart on right */}
                <View className="flex-row items-center justify-between mb-3">
                    <View className="flex-row items-center">
                        <View className="w-11 h-11 bg-blue-50 rounded-2xl items-center justify-center mr-3 border border-blue-100">
                            <Ionicons name="storefront" size={22} color="#2563EB" />
                        </View>
                        <View>
                            <Text style={{ color: colors.text }} className="text-xl font-bold">Store</Text>
                            <Text className="text-xs text-blue-500 font-medium">Upgrade your skills today</Text>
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
                    <View style={{ backgroundColor: colors.subtle, borderColor: colors.border, borderWidth: 1 }} className="flex-1 flex-row items-center rounded-xl px-3.5 h-10">
                        <Ionicons name="search" size={16} color="#64748b" style={{ marginRight: 8 }} />
                        <TextInput
                            placeholder="Search courses..."
                            className="flex-1 text-xs py-0"
                            style={{ paddingVertical: 0, color: colors.text }}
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

                    <TinyAsrVoiceButton
                        defaultLang="en"
                        isDark={isDark}
                        onTranscript={(text) => setSearchQuery(text)}
                    />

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

                {/* ─── Dynamic Tags & Exam Categories Ribbon ─────────────────────── */}
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    className="mb-2"
                    contentContainerStyle={{ paddingRight: 16 }}
                >
                    <TouchableOpacity
                        onPress={() => {
                            setSelectedTagId('all');
                            setSelectedBoard('all');
                        }}
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            paddingHorizontal: 13,
                            paddingVertical: 6.5,
                            borderRadius: 20,
                            marginRight: 7,
                            backgroundColor: (selectedTagId === 'all' && selectedBoard === 'all') ? '#2563eb' : '#f8fafc',
                            borderWidth: 1.5,
                            borderColor: (selectedTagId === 'all' && selectedBoard === 'all') ? '#2563eb' : '#e2e8f0',
                        }}
                    >
                        <Text style={{
                            fontSize: 11.5,
                            fontWeight: (selectedTagId === 'all' && selectedBoard === 'all') ? '800' : '600',
                            color: (selectedTagId === 'all' && selectedBoard === 'all') ? '#ffffff' : '#475569',
                        }}>All</Text>
                        <View style={{
                            marginLeft: 5,
                            backgroundColor: (selectedTagId === 'all' && selectedBoard === 'all') ? 'rgba(255,255,255,0.25)' : '#e2e8f0',
                            paddingHorizontal: 5,
                            paddingVertical: 1,
                            borderRadius: 8,
                        }}>
                            <Text style={{
                                fontSize: 9.5,
                                fontWeight: '800',
                                color: (selectedTagId === 'all' && selectedBoard === 'all') ? '#ffffff' : '#64748b'
                            }}>
                                {products.length}
                            </Text>
                        </View>
                    </TouchableOpacity>

                    {dynamicTags.length > 0 ? (
                        dynamicTags.map(tag => {
                            const isActive = selectedTagId === tag.id;
                            return (
                                <TouchableOpacity
                                    key={tag.id}
                                    onPress={() => {
                                        setSelectedBoard('all');
                                        setSelectedTagId(isActive ? 'all' : tag.id);
                                    }}
                                    style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        paddingHorizontal: 12,
                                        paddingVertical: 6.5,
                                        borderRadius: 20,
                                        marginRight: 7,
                                        backgroundColor: isActive ? '#2563eb' : '#f8fafc',
                                        borderWidth: 1.5,
                                        borderColor: isActive ? '#2563eb' : '#e2e8f0',
                                    }}
                                >
                                    {tag.color && (
                                        <View style={{
                                            width: 7,
                                            height: 7,
                                            borderRadius: 4,
                                            backgroundColor: isActive ? '#ffffff' : tag.color,
                                            marginRight: 6,
                                        }} />
                                    )}
                                    <Text style={{
                                        fontSize: 11.5,
                                        fontWeight: isActive ? '800' : '600',
                                        color: isActive ? '#ffffff' : '#475569',
                                    }}>{tag.name}</Text>
                                    {tag.count > 0 && (
                                        <View style={{
                                            marginLeft: 5,
                                            backgroundColor: isActive ? 'rgba(255,255,255,0.25)' : '#e2e8f0',
                                            paddingHorizontal: 5,
                                            paddingVertical: 1,
                                            borderRadius: 8,
                                        }}>
                                            <Text style={{
                                                fontSize: 9.5,
                                                fontWeight: '800',
                                                color: isActive ? '#ffffff' : '#64748b'
                                            }}>
                                                {tag.count}
                                            </Text>
                                        </View>
                                    )}
                                </TouchableOpacity>
                            );
                        })
                    ) : (
                        BOARD_DEFS.map(b => {
                            const isActive = selectedBoard === b.key;
                            return (
                                <TouchableOpacity
                                    key={b.key}
                                    onPress={() => setSelectedBoard(isActive ? 'all' : b.key)}
                                    style={{
                                        paddingHorizontal: 14,
                                        paddingVertical: 6.5,
                                        borderRadius: 20,
                                        marginRight: 7,
                                        backgroundColor: isActive ? '#2563eb' : '#f8fafc',
                                        borderWidth: 1.5,
                                        borderColor: isActive ? '#2563eb' : '#e2e8f0',
                                    }}
                                >
                                    <Text style={{
                                        fontSize: 11.5,
                                        fontWeight: isActive ? '800' : '600',
                                        color: isActive ? '#ffffff' : '#475569',
                                    }}>{b.label}</Text>
                                </TouchableOpacity>
                            );
                        })
                    )}
                </ScrollView>

                {/* ─── Resource Format Carousel: CONSISTENT BLUE SELECTION ───────── */}
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    className="mb-2.5"
                    contentContainerStyle={{ paddingRight: 16 }}
                >
                    <TouchableOpacity
                        onPress={() => setSelectedFormat('all')}
                        style={{
                            paddingHorizontal: 12, paddingVertical: 6.5, borderRadius: 20,
                            marginRight: 7,
                            backgroundColor: selectedFormat === 'all' ? '#2563eb' : '#f8fafc',
                            borderWidth: 1.5,
                            borderColor: selectedFormat === 'all' ? '#2563eb' : '#e2e8f0',
                        }}
                    >
                        <Text style={{
                            fontSize: 11,
                            fontWeight: selectedFormat === 'all' ? '800' : '600',
                            color: selectedFormat === 'all' ? '#ffffff' : '#475569',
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
                                    paddingHorizontal: 12, paddingVertical: 6.5, borderRadius: 20,
                                    marginRight: 7,
                                    backgroundColor: isActive ? '#2563eb' : '#f8fafc',
                                    borderWidth: 1.5,
                                    borderColor: isActive ? '#2563eb' : '#e2e8f0',
                                }}
                            >
                                <Text style={{ fontSize: 12, marginRight: 4 }}>{f.icon}</Text>
                                <Text style={{
                                    fontSize: 11,
                                    fontWeight: isActive ? '800' : '600',
                                    color: isActive ? '#ffffff' : '#475569',
                                }}>{f.label}</Text>
                                {count > 0 && (
                                    <View style={{
                                        marginLeft: 5,
                                        backgroundColor: isActive ? 'rgba(255,255,255,0.25)' : '#e2e8f0',
                                        paddingHorizontal: 5, paddingVertical: 1, borderRadius: 8,
                                    }}>
                                        <Text style={{
                                            fontSize: 9.5,
                                            fontWeight: '800',
                                            color: isActive ? '#ffffff' : '#64748b'
                                        }}>
                                            {count}
                                        </Text>
                                    </View>
                                )}
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>

                {/* ─── Sorting Options Bar ─────────────────────────────────────── */}
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    className="mb-2.5"
                    contentContainerStyle={{ paddingRight: 16 }}
                >
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 8 }}>
                        <Ionicons name="swap-vertical" size={13} color="#64748b" style={{ marginRight: 3 }} />
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#64748b' }}>Sort:</Text>
                    </View>
                    {SORT_OPTIONS.map(opt => {
                        const isSelected = sortBy === opt.key;
                        return (
                            <TouchableOpacity
                                key={opt.key}
                                onPress={() => setSortBy(opt.key)}
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    paddingHorizontal: 11,
                                    paddingVertical: 5,
                                    borderRadius: 16,
                                    marginRight: 6,
                                    backgroundColor: isSelected ? '#2563eb' : '#f8fafc',
                                    borderWidth: 1.2,
                                    borderColor: isSelected ? '#2563eb' : '#e2e8f0',
                                }}
                            >
                                <Ionicons
                                    name={opt.icon}
                                    size={12}
                                    color={isSelected ? '#ffffff' : '#64748b'}
                                    style={{ marginRight: 4 }}
                                />
                                <Text style={{
                                    fontSize: 11,
                                    fontWeight: isSelected ? '800' : '600',
                                    color: isSelected ? '#ffffff' : '#475569',
                                }}>
                                    {opt.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>

            {/* Active Filters Strip */}
            {hasAnyFilter && (
                <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}>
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
                    ItemSeparatorComponent={() => (
                        <View style={{ height: 1, backgroundColor: isDark ? colors.border : '#f1f5f9', marginHorizontal: 16 }} />
                    )}
                    contentContainerStyle={{
                        backgroundColor: colors.surface,
                        paddingBottom: cartCount > 0 ? 90 : 20,
                    }}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                    }
                    ListEmptyComponent={
                        <View className="items-center justify-center py-20 bg-gray-50">
                            <Ionicons name="search-outline" size={48} color="#cbd5e1" />
                            <Text className="text-slate-500 mt-4 font-medium">No products found</Text>
                            <Text className="text-slate-400 text-xs mt-1">Try adjusting your filters or sort order</Text>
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

            {/* ─── Deep Filter Bottom Sheet Modal ─────────────────────────────── */}
            <Modal
                visible={showFilterModal}
                transparent
                animationType="none"
                onRequestClose={closeFilterModal}
                statusBarTranslucent
            >
                {/* Full-screen dimmed backdrop */}
                <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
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
                                <Text style={{ fontSize: 17, fontWeight: '800', color: '#0f172a' }}>Filter & Sort</Text>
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
                            {/* Section 0: Sort By */}
                            <View style={{ marginBottom: 20 }}>
                                <Text style={{ fontSize: 12, fontWeight: '800', color: '#475569', letterSpacing: 0.6, marginBottom: 10 }}>
                                    ⇅  SORT BY
                                </Text>
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                                    {SORT_OPTIONS.map(opt => (
                                        <FilterChip
                                            key={opt.key}
                                            label={opt.label}
                                            selected={pendingSortBy === opt.key}
                                            onPress={() => setPendingSortBy(opt.key)}
                                        />
                                    ))}
                                </View>
                            </View>

                            {/* Section 1: Tags & Categories */}
                            {dynamicTags.length > 0 && (
                                <View style={{ marginBottom: 20 }}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                                        <Text style={{ fontSize: 12, fontWeight: '800', color: '#475569', letterSpacing: 0.6 }}>
                                            🏷️  TAGS & CATEGORIES
                                        </Text>
                                        {pendingTags.size > 0 && (
                                            <Text style={{ fontSize: 11, fontWeight: '700', color: '#2563eb' }}>
                                                {pendingTags.size} selected
                                            </Text>
                                        )}
                                    </View>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                                        {dynamicTags.map(tag => (
                                            <FilterChip
                                                key={tag.id}
                                                label={`${tag.name} (${tag.count})`}
                                                selected={pendingTags.has(tag.id)}
                                                onPress={() => togglePendingTag(tag.id)}
                                            />
                                        ))}
                                    </View>
                                </View>
                            )}

                            {/* Section 2: Exam Board */}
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
                                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#2563eb' }}>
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
                                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#2563eb' }}>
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
