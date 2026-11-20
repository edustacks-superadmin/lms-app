import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ScrollView,
    Image,
    ActivityIndicator,
    RefreshControl,
    Platform
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import { getApiUrl } from '../../config/organization';

export default function MyOrdersScreen() {
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [orders, setOrders] = useState([]);
    const [member, setMember] = useState(null);
    const [selectedFilter, setSelectedFilter] = useState('all'); // 'all' | 'completed' | 'pending'

    const fetchOrders = useCallback(async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            let resolvedMid = null;

            try {
                const cachedMid = await AsyncStorage.getItem('app_logged_in_member_id');
                if (cachedMid) resolvedMid = parseInt(cachedMid, 10);
            } catch (_) {}

            let currentMember = null;
            if (user) {
                const { data: memberData } = await supabase
                    .from('members')
                    .select('id, first_name, last_name, display_name, email, phone_number')
                    .eq('auth_user_id', user.id)
                    .maybeSingle();

                if (memberData) {
                    currentMember = memberData;
                    resolvedMid = memberData.id;
                } else if (user.email) {
                    const { data: emailMember } = await supabase
                        .from('members')
                        .select('id, first_name, last_name, display_name, email, phone_number')
                        .ilike('email', user.email.trim())
                        .maybeSingle();
                    if (emailMember) {
                        currentMember = emailMember;
                        resolvedMid = emailMember.id;
                    }
                }
            }

            setMember(currentMember);

            const queryParams = new URLSearchParams();
            if (resolvedMid) queryParams.append('memberId', String(resolvedMid));
            if (user?.id) queryParams.append('userId', user.id);
            if (user?.email) queryParams.append('email', user.email);

            const response = await fetch(getApiUrl(`/api/student/orders?${queryParams.toString()}`));
            if (!response.ok) {
                throw new Error('Failed to fetch orders');
            }

            const data = await response.json();
            setOrders(data.orders || []);
        } catch (err) {
            console.error('Error fetching student orders:', err);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchOrders();
    }, [fetchOrders]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchOrders();
    };

    const filteredOrders = orders.filter(order => {
        if (selectedFilter === 'all') return true;
        return (order.status || '').toLowerCase() === selectedFilter;
    });

    const totalSpent = orders
        .filter(o => (o.status || '').toLowerCase() === 'completed')
        .reduce((sum, o) => sum + (Number(o.amount) || 0), 0);

    const completedCount = orders.filter(o => (o.status || '').toLowerCase() === 'completed').length;

    const formatDate = (dateStr) => {
        if (!dateStr) return '—';
        try {
            const d = new Date(dateStr);
            return d.toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric'
            });
        } catch (_) {
            return String(dateStr);
        }
    };

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            <StatusBar style="dark" />

            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => router.back()}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Ionicons name="arrow-back" size={22} color="#0f172a" />
                </TouchableOpacity>
                <View style={styles.headerTitleContainer}>
                    <Text style={styles.headerTitle}>My Orders & Receipts</Text>
                    <Text style={styles.headerSubtitle}>
                        {member?.display_name || member?.first_name || 'Purchase History'}
                    </Text>
                </View>
                <TouchableOpacity
                    style={styles.refreshButton}
                    onPress={onRefresh}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Ionicons name="refresh-outline" size={20} color="#0f172a" />
                </TouchableOpacity>
            </View>

            {loading ? (
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color="#059669" />
                    <Text style={styles.loadingText}>Loading purchase history...</Text>
                </View>
            ) : (
                <ScrollView
                    style={styles.scrollView}
                    contentContainerStyle={styles.scrollContent}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#059669']} />
                    }
                    showsVerticalScrollIndicator={false}
                >
                    {/* Summary KPI Banner */}
                    <View style={styles.summaryGrid}>
                        <View style={[styles.kpiCard, { borderColor: '#d1fae5', backgroundColor: '#f0fdf4' }]}>
                            <Ionicons name="bag-check-outline" size={22} color="#059669" />
                            <Text style={styles.kpiValue}>{completedCount}</Text>
                            <Text style={styles.kpiLabel}>Purchased</Text>
                        </View>
                        <View style={[styles.kpiCard, { borderColor: '#e0e7ff', backgroundColor: '#eef2ff' }]}>
                            <Ionicons name="wallet-outline" size={22} color="#4f46e5" />
                            <Text style={styles.kpiValue}>₹{totalSpent.toLocaleString('en-IN')}</Text>
                            <Text style={styles.kpiLabel}>Invested</Text>
                        </View>
                        <View style={[styles.kpiCard, { borderColor: '#e2e8f0', backgroundColor: '#f8fafc' }]}>
                            <Ionicons name="receipt-outline" size={22} color="#475569" />
                            <Text style={styles.kpiValue}>{orders.length}</Text>
                            <Text style={styles.kpiLabel}>Total Orders</Text>
                        </View>
                    </View>

                    {/* Filter Tabs */}
                    <View style={styles.filterBar}>
                        {[
                            { key: 'all', label: `All (${orders.length})` },
                            { key: 'completed', label: `Completed (${completedCount})` },
                            { key: 'pending', label: 'Pending' }
                        ].map(tab => (
                            <TouchableOpacity
                                key={tab.key}
                                style={[
                                    styles.filterTab,
                                    selectedFilter === tab.key && styles.filterTabActive
                                ]}
                                onPress={() => setSelectedFilter(tab.key)}
                            >
                                <Text
                                    style={[
                                        styles.filterTabText,
                                        selectedFilter === tab.key && styles.filterTabTextActive
                                    ]}
                                >
                                    {tab.label}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>

                    {/* Orders List */}
                    {filteredOrders.length === 0 ? (
                        <View style={styles.emptyContainer}>
                            <View style={styles.emptyIconCircle}>
                                <Ionicons name="receipt-outline" size={42} color="#94a3b8" />
                            </View>
                            <Text style={styles.emptyTitle}>No Orders Found</Text>
                            <Text style={styles.emptySubtitle}>
                                {selectedFilter === 'all'
                                    ? "You haven't made any purchases yet. Explore our test series and courses to get started!"
                                    : `No ${selectedFilter} orders found.`}
                            </Text>
                            <TouchableOpacity
                                style={styles.exploreButton}
                                onPress={() => {
                                    try {
                                        router.push('/(drawer)/home');
                                    } catch (_) {}
                                }}
                            >
                                <Ionicons name="sparkles-outline" size={16} color="#fff" style={{ marginRight: 6 }} />
                                <Text style={styles.exploreButtonText}>Explore Store & Courses</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <View style={styles.orderList}>
                            {filteredOrders.map((order) => {
                                const isCompleted = (order.status || '').toLowerCase() === 'completed';
                                const product = order.products || {};
                                const linkedCourses = product.linked_courses || [];
                                const firstCourse = linkedCourses[0];

                                return (
                                    <View key={order.id} style={styles.orderCard}>
                                        {/* Order Card Header */}
                                        <View style={styles.orderHeader}>
                                            <View>
                                                <Text style={styles.orderNumber}>
                                                    Order #{order.id}
                                                </Text>
                                                <Text style={styles.orderDate}>
                                                    {formatDate(order.created_at)}
                                                </Text>
                                            </View>
                                            <View
                                                style={[
                                                    styles.statusBadge,
                                                    isCompleted ? styles.statusCompleted : styles.statusPending
                                                ]}
                                            >
                                                <Text
                                                    style={[
                                                        styles.statusText,
                                                        isCompleted ? styles.statusTextCompleted : styles.statusTextPending
                                                    ]}
                                                >
                                                    {isCompleted ? 'COMPLETED' : (order.status || 'PENDING').toUpperCase()}
                                                </Text>
                                            </View>
                                        </View>

                                        {/* Product Details */}
                                        <View style={styles.productRow}>
                                            {product.image ? (
                                                <Image
                                                    source={{ uri: product.image }}
                                                    style={styles.productThumbnail}
                                                    resizeMode="cover"
                                                />
                                            ) : (
                                                <View style={styles.productThumbnailFallback}>
                                                    <Ionicons name="book-outline" size={24} color="#64748b" />
                                                </View>
                                            )}

                                            <View style={styles.productInfo}>
                                                <Text style={styles.productTitle} numberOfLines={2}>
                                                    {product.title || `Product #${order.product_id}`}
                                                </Text>
                                                <View style={styles.metaRow}>
                                                    <Text style={styles.metaText}>
                                                        {product.validity_type === 'days'
                                                            ? `${product.validity || '—'} Days Access`
                                                            : 'Full Validity'}
                                                    </Text>
                                                    {order.payment_method && (
                                                        <>
                                                            <Text style={styles.metaDot}>•</Text>
                                                            <Text style={styles.metaText}>
                                                                {order.payment_method.toUpperCase()}
                                                            </Text>
                                                        </>
                                                    )}
                                                </View>
                                            </View>

                                            <View style={styles.priceContainer}>
                                                <Text style={styles.priceAmount}>
                                                    ₹{Number(order.amount || 0).toLocaleString('en-IN')}
                                                </Text>
                                            </View>
                                        </View>

                                        {/* Actions / Access Info */}
                                        <View style={styles.orderFooter}>
                                            {order.razorpay_payment_id ? (
                                                <Text style={styles.refText} numberOfLines={1}>
                                                    Ref: {order.razorpay_payment_id}
                                                </Text>
                                            ) : (
                                                <Text style={styles.refText}>Instant Activation</Text>
                                            )}

                                            {isCompleted && firstCourse && (
                                                <TouchableOpacity
                                                    style={styles.openCourseButton}
                                                    onPress={() => {
                                                        try {
                                                            router.push(`/course/${firstCourse.id}`);
                                                        } catch (_) {}
                                                    }}
                                                >
                                                    <Ionicons name="play-circle-outline" size={16} color="#059669" style={{ marginRight: 4 }} />
                                                    <Text style={styles.openCourseText}>Go to Course</Text>
                                                </TouchableOpacity>
                                            )}
                                        </View>
                                    </View>
                                );
                            })}
                        </View>
                    )}
                </ScrollView>
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f8fafc'
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: '#ffffff',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9'
    },
    backButton: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
        justifyContent: 'center'
    },
    headerTitleContainer: {
        flex: 1,
        marginLeft: 12
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#0f172a'
    },
    headerSubtitle: {
        fontSize: 12,
        color: '#64748b',
        marginTop: 1
    },
    refreshButton: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
        justifyContent: 'center'
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24
    },
    loadingText: {
        marginTop: 12,
        fontSize: 13,
        color: '#64748b'
    },
    scrollView: {
        flex: 1
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 40
    },
    summaryGrid: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 16
    },
    kpiCard: {
        flex: 1,
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center'
    },
    kpiValue: {
        fontSize: 15,
        fontWeight: '800',
        color: '#0f172a',
        marginTop: 4
    },
    kpiLabel: {
        fontSize: 10,
        fontWeight: '600',
        color: '#64748b',
        marginTop: 2,
        textTransform: 'uppercase'
    },
    filterBar: {
        flexDirection: 'row',
        backgroundColor: '#e2e8f0',
        padding: 3,
        borderRadius: 10,
        marginBottom: 16
    },
    filterTab: {
        flex: 1,
        paddingVertical: 7,
        alignItems: 'center',
        borderRadius: 8
    },
    filterTabActive: {
        backgroundColor: '#ffffff',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.08,
        shadowRadius: 2,
        elevation: 1
    },
    filterTabText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#64748b'
    },
    filterTabTextActive: {
        color: '#0f172a',
        fontWeight: '700'
    },
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 48,
        paddingHorizontal: 24,
        backgroundColor: '#ffffff',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#e2e8f0'
    },
    emptyIconCircle: {
        width: 72,
        height: 72,
        borderRadius: 36,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 14
    },
    emptyTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#1e293b',
        marginBottom: 6
    },
    emptySubtitle: {
        fontSize: 12,
        color: '#64748b',
        textAlign: 'center',
        lineHeight: 18,
        marginBottom: 20
    },
    exploreButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#059669',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 10
    },
    exploreButtonText: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '700'
    },
    orderList: {
        gap: 12
    },
    orderCard: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        padding: 14,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.03,
        shadowRadius: 3,
        elevation: 1
    },
    orderHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
        paddingBottom: 10,
        marginBottom: 12
    },
    orderNumber: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0f172a'
    },
    orderDate: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 2
    },
    statusBadge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6
    },
    statusCompleted: {
        backgroundColor: '#d1fae5'
    },
    statusPending: {
        backgroundColor: '#fef3c7'
    },
    statusText: {
        fontSize: 10,
        fontWeight: '800'
    },
    statusTextCompleted: {
        color: '#047857'
    },
    statusTextPending: {
        color: '#b45309'
    },
    productRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12
    },
    productThumbnail: {
        width: 52,
        height: 52,
        borderRadius: 10,
        backgroundColor: '#f1f5f9'
    },
    productThumbnailFallback: {
        width: 52,
        height: 52,
        borderRadius: 10,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
        justifyContent: 'center'
    },
    productInfo: {
        flex: 1,
        marginLeft: 12,
        marginRight: 8
    },
    productTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#1e293b',
        lineHeight: 18
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 4
    },
    metaText: {
        fontSize: 11,
        color: '#64748b'
    },
    metaDot: {
        fontSize: 11,
        color: '#94a3b8',
        marginHorizontal: 4
    },
    priceContainer: {
        alignItems: 'flex-end'
    },
    priceAmount: {
        fontSize: 15,
        fontWeight: '800',
        color: '#059669'
    },
    orderFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderTopWidth: 1,
        borderTopColor: '#f8fafc',
        paddingTop: 10
    },
    refText: {
        fontSize: 10,
        color: '#94a3b8',
        flex: 1
    },
    openCourseButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#ecfdf5',
        borderWidth: 1,
        borderColor: '#a7f3d0',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8
    },
    openCourseText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#047857'
    }
});
