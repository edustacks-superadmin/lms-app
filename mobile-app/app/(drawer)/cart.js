import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { View, Text, TextInput, FlatList, TouchableOpacity, ActivityIndicator, Image, Alert, RefreshControl, Animated } from 'react-native';
import { useRouter, useNavigation } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { cartService } from '../../lib/cartService';
import { ORG_CONFIG } from '../../config/organization';
import { initiateCartPayment } from '../../lib/payment';
import { supabase } from '../../lib/supabase';

export default function CartScreen() {
    const router = useRouter();
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();

    const navigateToMyCourses = () => {
        try {
            navigation.navigate('(drawer)', {
                screen: 'home',
                params: { screen: 'My Courses' }
            });
        } catch (e1) {
            try {
                navigation.navigate('home', { screen: 'My Courses' });
            } catch (e2) {
                router.replace('/home');
            }
        }
    };

    const navigateToStore = () => {
        try {
            navigation.navigate('home', { screen: 'Store' });
        } catch (e1) {
            try {
                navigation.navigate('(drawer)', {
                    screen: 'home',
                    params: { screen: 'Store' }
                });
            } catch (e2) {
                try {
                    router.push({
                        pathname: '/(drawer)/home',
                        params: { screen: 'Store' }
                    });
                } catch (e3) {
                    router.replace('/(drawer)/home');
                }
            }
        }
    };

    const [cart, setCart] = useState({ items: [], count: 0, total: 0 });
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [processing, setProcessing] = useState(false);

    // ─── Coupon States ──────────────────────────────────────────────────────
    const [couponCode, setCouponCode] = useState('');
    const [appliedCoupon, setAppliedCoupon] = useState(null);
    const [couponError, setCouponError] = useState('');
    const [validatingCoupon, setValidatingCoupon] = useState(false);
    const [availableCoupons, setAvailableCoupons] = useState([]);

    // ─── Undo State & Animation ─────────────────────────────────────────────
    const [undoItem, setUndoItem] = useState(null);
    const undoTimerRef = useRef(null);
    const undoAnim = useRef(new Animated.Value(0)).current;

    const loadCart = useCallback(async () => {
        try {
            const data = await cartService.getCart();
            setCart(data);
        } catch (error) {
            console.error('Error loading cart:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    // Load every time the Cart screen comes into focus
    useFocusEffect(
        useCallback(() => {
            loadCart();
        }, [loadCart])
    );

    // Subscribe to real-time cart changes (add/remove anywhere in app)
    useEffect(() => {
        const unsubscribe = cartService.subscribeCart((count, cartData) => {
            if (cartData && cartData.items) {
                setCart(cartData);
            } else {
                loadCart();
            }
        });
        return unsubscribe;
    }, [loadCart]);

    useEffect(() => {
        return () => {
            if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
        };
    }, []);

    // Fetch available coupons matching items currently in cart
    useEffect(() => {
        let cancelled = false;
        const fetchCouponsForCart = async () => {
            const productIds = (cart.items || []).map(i => Number(i.product_id || i.id)).filter(Boolean);
            if (productIds.length === 0) {
                setAvailableCoupons([]);
                setAppliedCoupon(null);
                return;
            }
            try {
                const { data: sessionData } = await supabase.auth.getSession();
                const user = sessionData?.session?.user;
                let memberId = null;
                if (user?.email) {
                    const { data: mem } = await supabase.from('members').select('id').ilike('email', user.email).maybeSingle();
                    if (mem?.id) memberId = mem.id;
                }

                const [{ data: offersData }, { data: rewardRows }] = await Promise.all([
                    supabase
                        .from('offers')
                        .select('*')
                        .eq('institute_id', ORG_CONFIG.id)
                        .eq('type', 'coupon')
                        .eq('status', 'active'),
                    memberId
                        ? supabase.from('scholarship_rewards').select('coupon_code').eq('member_id', memberId)
                        : Promise.resolve({ data: [] }),
                ]);

                if (cancelled) return;
                const earnedCodes = new Set((rewardRows || []).map(r => String(r.coupon_code || '').toUpperCase()));
                const now = new Date();
                const valid = (offersData || []).filter(o => {
                    const isEarnedScholarship = earnedCodes.has(String(o.code || '').toUpperCase());
                    if (!o.show_on_checkout && !isEarnedScholarship) return false;
                    const endDate = o.end_date || o.valid_to;
                    if (endDate && new Date(endDate) < now) return false;
                    const startDate = o.start_date || o.valid_from;
                    if (startDate && new Date(startDate) > now) return false;
                    if (o.max_uses && (o.usage_count || 0) >= o.max_uses) return false;
                    if (Array.isArray(o.applicable_products) && o.applicable_products.length > 0) {
                        const applicableSet = o.applicable_products.map(Number);
                        if (!productIds.some(pid => applicableSet.includes(pid))) return false;
                    }
                    return Number(o.discount_value) > 0;
                });
                setAvailableCoupons(valid);

                // Clear applied coupon if cart items or total no longer satisfy it
                if (appliedCoupon) {
                    const minAmt = appliedCoupon.min_order_value ? parseFloat(appliedCoupon.min_order_value) : (appliedCoupon.min_purchase_amount || 0);
                    const hasMatchingProduct = !Array.isArray(appliedCoupon.applicable_products)
                        || appliedCoupon.applicable_products.length === 0
                        || productIds.some(pid => appliedCoupon.applicable_products.map(Number).includes(pid));
                    if (!hasMatchingProduct || (Number(cart.total) || 0) < minAmt) {
                        setAppliedCoupon(null);
                        setCouponCode('');
                    }
                }
            } catch (err) {
                console.error('Error fetching cart coupons:', err);
            }
        };
        fetchCouponsForCart();
        return () => { cancelled = true; };
    }, [cart.items, cart.total]);

    const validateCoupon = async (customCode = null) => {
        const code = (typeof customCode === 'string' ? customCode : couponCode).trim().toUpperCase();
        if (!code) {
            setCouponError('Please enter a coupon code');
            return;
        }
        setValidatingCoupon(true);
        setCouponError('');
        try {
            const { data: offer, error } = await supabase
                .from('offers')
                .select('*')
                .eq('code', code)
                .eq('type', 'coupon')
                .eq('status', 'active')
                .maybeSingle();

            if (error || !offer) {
                setCouponError('Invalid or inactive coupon code');
                return;
            }
            const now = new Date();
            const startDate = offer.start_date || offer.valid_from;
            const endDate = offer.end_date || offer.valid_to;
            if (startDate && now < new Date(startDate)) {
                setCouponError('Coupon is not yet active');
                return;
            }
            if (endDate && now > new Date(endDate)) {
                setCouponError('Coupon has expired');
                return;
            }
            if (offer.max_uses && (offer.usage_count || 0) >= offer.max_uses) {
                setCouponError('Coupon usage limit reached');
                return;
            }
            const subtotal = Number(cart.total) || 0;
            const minAmount = offer.min_order_value ? parseFloat(offer.min_order_value) : (offer.min_purchase_amount || 0);
            if (subtotal < minAmount) {
                setCouponError(`Minimum purchase of ₹${minAmount} required`);
                return;
            }
            const productIds = (cart.items || []).map(i => Number(i.product_id || i.id)).filter(Boolean);
            if (Array.isArray(offer.applicable_products) && offer.applicable_products.length > 0) {
                const applicableSet = offer.applicable_products.map(Number);
                if (!productIds.some(pid => applicableSet.includes(pid))) {
                    setCouponError('This coupon is not valid for the items in your cart');
                    return;
                }
            }
            if (/^SCHOLAR(40|25|15)$/i.test(code)) {
                const { data: sessionData } = await supabase.auth.getSession();
                const user = sessionData?.session?.user;
                let memberId = null;
                if (user?.email) {
                    const { data: mem } = await supabase.from('members').select('id').ilike('email', user.email).maybeSingle();
                    if (mem?.id) memberId = mem.id;
                }
                if (!memberId) {
                    setCouponError('Please login to use a Scholarship Test reward coupon');
                    return;
                }
                const { data: rewardRows } = await supabase
                    .from('scholarship_rewards')
                    .select('id')
                    .eq('member_id', memberId)
                    .eq('coupon_code', code)
                    .limit(1);
                if (!rewardRows || rewardRows.length === 0) {
                    setCouponError('This scholarship coupon is reserved for eligible Scholarship Test rankers only');
                    return;
                }
            }
            setAppliedCoupon(offer);
            setCouponCode(offer.code);
            setCouponError('');
        } catch (err) {
            console.error('Cart coupon validation error:', err);
            setCouponError('Failed to validate coupon');
        } finally {
            setValidatingCoupon(false);
        }
    };

    const removeCoupon = () => {
        setAppliedCoupon(null);
        setCouponCode('');
        setCouponError('');
    };

    const onRefresh = () => {
        setRefreshing(true);
        loadCart();
    };

    // ─── Remove Item with Undo Support ──────────────────────────────────────
    const handleRemove = async (item) => {
        const targetProductId = item.product_id || item.id;

        // Save removed item for Undo
        setUndoItem(item);
        Animated.spring(undoAnim, {
            toValue: 1,
            useNativeDriver: true,
            tension: 80,
            friction: 10,
        }).start();

        if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
        undoTimerRef.current = setTimeout(() => {
            Animated.timing(undoAnim, {
                toValue: 0,
                duration: 250,
                useNativeDriver: true,
            }).start(() => setUndoItem(null));
        }, 5000);

        const res = await cartService.removeFromCart(targetProductId);
        if (res.success) {
            loadCart();
        } else {
            Alert.alert('Error', res.message || 'Failed to remove item');
        }
    };

    // ─── Restore Removed Item ───────────────────────────────────────────────
    const handleUndo = async () => {
        if (!undoItem) return;
        const itemToRestore = undoItem;
        if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
        setUndoItem(null);

        const res = await cartService.addToCart(itemToRestore);
        if (res.success) {
            loadCart();
        }
    };

    const handleProceedToCheckout = async () => {
        if (!cart.items || cart.items.length === 0) {
            Alert.alert('Cart Empty', 'Your cart has no items to purchase.');
            return;
        }

        try {
            setProcessing(true);
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                Alert.alert('Login Required', 'Please login to complete your purchase.');
                return;
            }

            const cartPayload = { ...cart, total: finalTotal };
            const result = await initiateCartPayment(cartPayload, user, appliedCoupon ? appliedCoupon.code : null);
            if (result.success) {
                // Clear cart locally and notify
                await cartService.clearCart();

                Alert.alert(
                    'Payment Successful! 🎉',
                    `You have successfully purchased ${result.count || cart.items.length} ${
                        (result.count || cart.items.length) === 1 ? 'course' : 'courses'
                    }. All materials are now unlocked.`,
                    [
                        {
                            text: 'Go to My Courses',
                            onPress: () => navigateToMyCourses()
                        }
                    ]
                );
            }
        } catch (err) {
            console.error('Cart checkout error:', err);
            Alert.alert('Checkout Error', err.message || 'Failed to complete checkout');
        } finally {
            setProcessing(false);
        }
    };

    const getImageUrl = (imagePath) => {
        if (!imagePath) return null;
        if (imagePath.startsWith('http')) return imagePath;
        const cleanPath = imagePath.startsWith('/') ? imagePath.slice(1) : imagePath;
        return `${ORG_CONFIG.supabase.url}/storage/v1/object/public/${cleanPath}`;
    };

    // ─── Actual Savings & Coupon Calculations ────────────────────────────────
    const { originalTotal, couponDiscount, finalTotal, totalSavings, savingsPercent } = useMemo(() => {
        const subtotal = Number(cart.total) || 0;
        const orig = (cart.items || []).reduce((sum, item) => {
            const originalPrice = Number(item.strikethrough_price) || Number(item.price) || 0;
            return sum + originalPrice;
        }, 0);

        let cDiscount = 0;
        if (appliedCoupon && subtotal > 0) {
            if (appliedCoupon.discount_type === 'percentage' || appliedCoupon.discount_type === 'percent') {
                cDiscount = (subtotal * Number(appliedCoupon.discount_value || 0)) / 100;
                if (appliedCoupon.max_discount_amount && cDiscount > Number(appliedCoupon.max_discount_amount)) {
                    cDiscount = Number(appliedCoupon.max_discount_amount);
                }
            } else {
                cDiscount = Number(appliedCoupon.discount_value || 0);
            }
            cDiscount = Math.min(subtotal, Math.round(cDiscount));
        }

        const payable = Math.max(0, subtotal - cDiscount);
        const savings = Math.max(0, orig - payable);
        const percent = orig > 0 ? Math.round((savings / orig) * 100) : 0;
        return { originalTotal: orig, couponDiscount: cDiscount, finalTotal: payable, totalSavings: savings, savingsPercent: percent };
    }, [cart.items, cart.total, appliedCoupon]);

    const renderItem = ({ item }) => {
        const imageUrl = getImageUrl(item.image);
        const targetProductId = item.product_id || item.id;
        const itemDiscount = item.strikethrough_price && item.price < item.strikethrough_price
            ? Math.round(((item.strikethrough_price - item.price) / item.strikethrough_price) * 100)
            : 0;
        const itemSavings = item.strikethrough_price && item.price < item.strikethrough_price
            ? item.strikethrough_price - item.price
            : 0;

        return (
            <View className="bg-white p-3.5 mx-4 mb-3 rounded-2xl shadow-xs border border-slate-200/80 flex-row items-center">
                {/* Product Thumbnail with consistent 1:1 ratio and high visibility */}
                <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => router.push(`/product/${targetProductId}`)}
                    style={{ width: 80, height: 80, aspectRatio: 1 }}
                    className="bg-slate-50 rounded-xl overflow-hidden items-center justify-center mr-3.5 border border-slate-100 shrink-0 relative"
                >
                    {imageUrl ? (
                        <Image source={{ uri: imageUrl }} className="w-full h-full" resizeMode="cover" />
                    ) : (
                        <Ionicons name="book-outline" size={28} color="#94a3b8" />
                    )}
                </TouchableOpacity>

                {/* Course details with enhanced readability */}
                <View className="flex-1 mr-2 justify-center">
                    <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => router.push(`/product/${targetProductId}`)}
                    >
                        <Text className="text-[14.5px] font-bold text-slate-900 leading-[20px]" numberOfLines={3}>
                            {item.title}
                        </Text>
                    </TouchableOpacity>
                    <Text className="text-xs text-slate-500 font-medium mt-1" numberOfLines={1}>
                        {item.category_name || 'Digital Course / Preparation Material'}
                    </Text>

                    {/* Price and Individual Savings */}
                    <View className="flex-row items-baseline flex-wrap gap-1.5 mt-1.5">
                        <Text className="text-base font-extrabold text-slate-900">
                            {item.price > 0 ? `₹${item.price}` : 'Free'}
                        </Text>
                        {item.strikethrough_price && item.price < item.strikethrough_price && (
                            <>
                                <Text className="text-xs text-slate-400 line-through">
                                    ₹{item.strikethrough_price}
                                </Text>
                                {itemDiscount > 0 && (
                                    <View className="bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                        <Text className="text-[10px] font-extrabold text-emerald-700">
                                            {itemDiscount}% OFF
                                        </Text>
                                    </View>
                                )}
                            </>
                        )}
                    </View>
                </View>

                {/* Remove text button in red */}
                <TouchableOpacity
                    onPress={() => handleRemove(item)}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    className="px-2 py-1 items-center justify-center"
                >
                    <Ionicons name="trash-outline" size={16} color="#f43f5e" style={{ marginBottom: 2 }} />
                    <Text className="text-[11px] font-semibold text-rose-500">Remove</Text>
                </TouchableOpacity>
            </View>
        );
    };

    return (
        <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
            {/* Header */}
            <View className="bg-white px-5 py-3.5 border-b border-gray-100 flex-row items-center justify-between">
                <View className="flex-row items-center">
                    <TouchableOpacity onPress={() => router.back()} className="mr-3 p-1">
                        <Ionicons name="arrow-back" size={22} color="#1e293b" />
                    </TouchableOpacity>
                    <View>
                        <View className="flex-row items-center gap-2">
                            <Text className="text-xl font-bold text-slate-900">My Cart</Text>
                            {cart.count > 0 && (
                                <View className="bg-blue-100 px-2.5 py-0.5 rounded-full">
                                    <Text className="text-blue-700 text-xs font-bold">
                                        {cart.count} {cart.count === 1 ? 'Item' : 'Items'}
                                    </Text>
                                </View>
                            )}
                        </View>
                        <Text className="text-xs text-slate-500 font-medium mt-0.5">
                            {cart.count} {cart.count === 1 ? 'course' : 'courses'} selected
                        </Text>
                    </View>
                </View>
            </View>

            {loading && !refreshing ? (
                <View className="flex-1 items-center justify-center">
                    <ActivityIndicator size="large" color="#2563EB" />
                </View>
            ) : (
                <FlatList
                    data={cart.items}
                    renderItem={renderItem}
                    keyExtractor={(item) => (item.product_id || item.id).toString()}
                    contentContainerStyle={{ paddingVertical: 14 }}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                    }
                    ListEmptyComponent={
                        <View className="items-center justify-center py-20 px-10">
                            <View className="w-20 h-20 bg-blue-50 rounded-full items-center justify-center mb-5 border border-blue-100">
                                <Ionicons name="cart-outline" size={38} color="#2563EB" />
                            </View>
                            <Text className="text-xl font-bold text-slate-900 text-center">Your cart is empty</Text>
                            <Text className="text-slate-500 text-center mt-2 leading-snug text-sm">
                                Looks like you haven't added any courses to your cart yet.
                            </Text>
                            <TouchableOpacity
                                onPress={navigateToStore}
                                className="mt-7 bg-blue-600 px-7 py-3 rounded-full shadow-sm"
                            >
                                <Text className="text-white font-bold text-sm">Explore Courses</Text>
                            </TouchableOpacity>
                        </View>
                    }
                    ListFooterComponent={cart.count > 0 ? (
                        <View className="px-4 pt-2 pb-24">
                            {/* Coupon Card */}
                            <View className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs mb-3">
                                <View className="flex-row items-center mb-2.5">
                                    <Ionicons name="pricetag-outline" size={16} color="#2563EB" style={{ marginRight: 6 }} />
                                    <Text className="text-sm font-bold text-slate-900">Apply Coupon</Text>
                                </View>

                                {!appliedCoupon && availableCoupons.length > 0 && (
                                    <View className="flex-row flex-wrap gap-2 mb-3">
                                        {availableCoupons.map((c) => {
                                            const badge = (c.discount_type === 'percentage' || c.discount_type === 'percent')
                                                ? `${c.discount_value}% OFF`
                                                : `₹${c.discount_value} OFF`;
                                            return (
                                                <TouchableOpacity
                                                    key={c.id}
                                                    onPress={() => {
                                                        setCouponCode(c.code);
                                                        validateCoupon(c.code);
                                                    }}
                                                    activeOpacity={0.8}
                                                    className="bg-blue-50 border border-dashed border-blue-400 rounded-xl px-3 py-1.5 flex-row items-center"
                                                >
                                                    <Text className="text-xs font-extrabold text-blue-700 mr-1.5">{c.code}</Text>
                                                    <Text className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">{badge}</Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                )}

                                {appliedCoupon ? (
                                    <View className="bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 flex-row items-center justify-between">
                                        <View className="flex-row items-center flex-1 mr-2">
                                            <Ionicons name="checkmark-circle" size={18} color="#059669" style={{ marginRight: 8 }} />
                                            <View>
                                                <Text className="text-xs font-extrabold text-emerald-800">{appliedCoupon.code} applied</Text>
                                                <Text className="text-[11px] text-emerald-700 font-semibold">Saved ₹{couponDiscount} on this cart</Text>
                                            </View>
                                        </View>
                                        <TouchableOpacity onPress={removeCoupon} className="px-2.5 py-1 bg-white rounded-lg border border-emerald-200">
                                            <Text className="text-xs font-bold text-red-600">Remove</Text>
                                        </TouchableOpacity>
                                    </View>
                                ) : (
                                    <View className="flex-row items-center gap-2">
                                        <TextInput
                                            value={couponCode}
                                            onChangeText={(t) => {
                                                setCouponCode(t);
                                                if (couponError) setCouponError('');
                                            }}
                                            placeholder="Enter coupon code"
                                            autoCapitalize="characters"
                                            className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-900"
                                        />
                                        <TouchableOpacity
                                            onPress={() => validateCoupon()}
                                            disabled={validatingCoupon}
                                            className="bg-blue-600 px-4 py-2.5 rounded-xl items-center justify-center"
                                        >
                                            {validatingCoupon ? (
                                                <ActivityIndicator size="small" color="#ffffff" />
                                            ) : (
                                                <Text className="text-white font-bold text-sm">Apply</Text>
                                            )}
                                        </TouchableOpacity>
                                    </View>
                                )}

                                {couponError ? (
                                    <Text className="text-xs text-red-600 font-semibold mt-2">{couponError}</Text>
                                ) : null}
                            </View>

                            {/* Order Summary Card with Actual Savings Breakdown */}
                            <View className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                                <Text className="text-base font-bold text-slate-900 mb-3">Order Summary</Text>

                                {/* Total MRP / Original Price */}
                                <View className="flex-row justify-between mb-2">
                                    <Text className="text-sm text-slate-500 font-medium">Total MRP</Text>
                                    <Text className="text-sm font-semibold text-slate-700">₹{originalTotal}</Text>
                                </View>

                                {couponDiscount > 0 && (
                                    <View className="flex-row justify-between mb-2">
                                        <Text className="text-sm text-slate-500 font-medium">Coupon ({appliedCoupon?.code})</Text>
                                        <Text className="text-sm font-bold text-emerald-600">-₹{couponDiscount}</Text>
                                    </View>
                                )}

                                {/* Actual Savings instead of vague "Included" */}
                                <View className="flex-row justify-between mb-2">
                                    <Text className="text-sm text-slate-500 font-medium">Discount / Savings</Text>
                                    {totalSavings > 0 ? (
                                        <Text className="text-sm font-bold text-emerald-600">
                                            -₹{totalSavings} ({savingsPercent}% OFF)
                                        </Text>
                                    ) : (
                                        <Text className="text-sm font-semibold text-slate-500">₹0</Text>
                                    )}
                                </View>

                                {/* Savings Celebration Callout */}
                                {totalSavings > 0 && (
                                    <View className="bg-emerald-50 border border-emerald-200/80 rounded-xl p-3 my-2 flex-row items-center">
                                        <Ionicons name="sparkles" size={17} color="#059669" style={{ marginRight: 8 }} />
                                        <Text className="text-xs font-bold text-emerald-800 flex-1 leading-snug">
                                            🎉 You are saving ₹{totalSavings} ({savingsPercent}%) on this order!
                                        </Text>
                                    </View>
                                )}

                                <View className="h-px bg-slate-200/80 my-3" />

                                <View className="flex-row justify-between items-baseline mb-1">
                                    <Text className="text-base font-bold text-slate-900">Total Amount</Text>
                                    <Text className="text-2xl font-black text-blue-600">₹{finalTotal}</Text>
                                </View>

                                {/* Proceed to Payment */}
                                <TouchableOpacity
                                    className={`py-3.5 rounded-full items-center justify-center flex-row mt-4 shadow-md ${
                                        processing ? 'bg-slate-700' : 'bg-slate-950 active:bg-slate-800'
                                    }`}
                                    onPress={handleProceedToCheckout}
                                    disabled={processing}
                                    activeOpacity={0.88}
                                >
                                    {processing ? (
                                        <ActivityIndicator color="#ffffff" className="mr-2" />
                                    ) : (
                                        <Ionicons name="lock-closed" size={16} color="#ffffff" style={{ marginRight: 8 }} />
                                    )}
                                    <Text className="text-white font-bold text-base">
                                        {processing ? 'Processing...' : `Proceed to Payment · ₹${finalTotal}`}
                                    </Text>
                                </TouchableOpacity>

                                {/* Secure payment reassurance */}
                                <View className="flex-row items-center justify-center mt-3.5">
                                    <Ionicons name="shield-checkmark" size={14} color="#16a34a" style={{ marginRight: 6 }} />
                                    <Text className="text-xs font-semibold text-slate-600">Secure payment</Text>
                                </View>
                            </View>
                        </View>
                    ) : null}
                />
            )}

            {/* ─── Undo Floating Action Bar ──────────────────────────────────── */}
            {undoItem && (
                <Animated.View
                    style={{
                        position: 'absolute',
                        bottom: Math.max(insets.bottom, 16) + 12,
                        left: 16,
                        right: 16,
                        zIndex: 9999,
                        backgroundColor: '#0f172a',
                        borderRadius: 16,
                        paddingVertical: 12,
                        paddingHorizontal: 16,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        shadowColor: '#000',
                        shadowOffset: { width: 0, height: 4 },
                        shadowOpacity: 0.3,
                        shadowRadius: 10,
                        elevation: 12,
                        borderWidth: 1,
                        borderColor: '#334155',
                        opacity: undoAnim,
                        transform: [{
                            translateY: undoAnim.interpolate({
                                inputRange: [0, 1],
                                outputRange: [30, 0],
                            }),
                        }],
                    }}
                >
                    <View style={{ flex: 1, marginRight: 12 }}>
                        <Text style={{ color: '#94a3b8', fontSize: 11, fontWeight: '600' }}>Item removed</Text>
                        <Text style={{ color: '#ffffff', fontSize: 13, fontWeight: '700' }} numberOfLines={1}>
                            {undoItem.title}
                        </Text>
                    </View>
                    <TouchableOpacity
                        onPress={handleUndo}
                        activeOpacity={0.8}
                        style={{
                            backgroundColor: '#2563eb',
                            paddingHorizontal: 14,
                            paddingVertical: 8,
                            borderRadius: 10,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 5,
                        }}
                    >
                        <Ionicons name="arrow-undo" size={15} color="#ffffff" />
                        <Text style={{ color: '#ffffff', fontSize: 12.5, fontWeight: '800' }}>UNDO</Text>
                    </TouchableOpacity>
                </Animated.View>
            )}
        </SafeAreaView>
    );
}
