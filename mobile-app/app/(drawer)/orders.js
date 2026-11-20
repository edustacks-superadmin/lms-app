import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
    Image,
    Modal,
    Share,
    Alert
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import { getApiUrl } from '../../config/organization';

export default function OrdersScreen() {
    const router = useRouter();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [selectedFilter, setSelectedFilter] = useState('all'); // all, completed, pending
    const [member, setMember] = useState(null);
    const [selectedReceipt, setSelectedReceipt] = useState(null);

    const fetchOrders = useCallback(async () => {
        try {
            // Retrieve authenticated member identifier
            let resolvedMid = await AsyncStorage.getItem('app_logged_in_member_id');
            const { data: { user } } = await supabase.auth.getUser();

            let currentMember = null;
            if (user) {
                const { data: authMember } = await supabase
                    .from('members')
                    .select('id, first_name, last_name, display_name, email, phone_number')
                    .eq('auth_user_id', user.id)
                    .maybeSingle();

                if (authMember) {
                    currentMember = authMember;
                    resolvedMid = authMember.id;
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

    const completedCount = orders.filter(o => {
        const st = (o.status || '').toLowerCase();
        return st === 'completed' || st === 'success';
    }).length;

    const pendingCount = orders.length - completedCount;

    const filteredOrders = orders.filter(order => {
        const st = (order.status || '').toLowerCase();
        const isComp = st === 'completed' || st === 'success';
        if (selectedFilter === 'all') return true;
        if (selectedFilter === 'completed') return isComp;
        if (selectedFilter === 'pending') return !isComp;
        return true;
    });

    const totalSpent = orders
        .filter(o => {
            const st = (o.status || '').toLowerCase();
            return st === 'completed' || st === 'success';
        })
        .reduce((sum, o) => sum + (Number(o.amount) || 0), 0);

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

    const formatDateTime = (dateStr) => {
        if (!dateStr) return '—';
        try {
            const d = new Date(dateStr);
            return `${d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} at ${d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;
        } catch (_) {
            return String(dateStr);
        }
    };

    const handleShareReceipt = async (order) => {
        try {
            const pTitle = order.product_title || order.products?.title || `Product #${order.product_id}`;
            await Share.share({
                title: `Order Receipt #${order.id}`,
                message: `Mahesh IES Academy - Payment Receipt\nOrder #${order.id}\nItem: ${pTitle}\nAmount: ₹${order.amount}\nStatus: ${(order.status || '').toUpperCase()}\nDate: ${formatDate(order.created_at)}`
            });
        } catch (_) {}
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
                    {member && (
                        <Text style={styles.headerSubtitle} numberOfLines={1}>
                            {member.display_name || member.first_name || member.email}
                        </Text>
                    )}
                </View>

                <TouchableOpacity
                    style={styles.refreshButton}
                    onPress={onRefresh}
                    disabled={refreshing}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Ionicons
                        name="reload-outline"
                        size={20}
                        color={refreshing ? '#94a3b8' : '#0f172a'}
                    />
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
                            { key: 'pending', label: `Pending (${pendingCount})` }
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
                                const st = (order.status || '').toLowerCase();
                                const isCompleted = st === 'completed' || st === 'success';
                                const product = order.products || {};
                                const productTitle = order.product_title || product.title || (order.product_id ? `Product #${order.product_id}` : 'Course / Test Series');
                                const productImage = order.product_image || product.image || null;
                                const linkedCourses = order.courses || product.linked_courses || [];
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
                                                    {isCompleted ? '✓ ACTIVE' : '⏳ PENDING'}
                                                </Text>
                                            </View>
                                        </View>

                                        {/* Product Details */}
                                        <View style={styles.productRow}>
                                            {productImage ? (
                                                <Image
                                                    source={{ uri: productImage }}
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
                                                    {productTitle}
                                                </Text>
                                                <View style={styles.metaRow}>
                                                    <Text style={styles.metaText}>
                                                        {product.validity_type === 'days' || product.validity_type === 'Relative (in days)'
                                                            ? `${product.validity || '365'} Days Access`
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
                                            <View style={{ flex: 1, marginRight: 8 }}>
                                                {order.razorpay_payment_id ? (
                                                    <Text style={styles.refText} numberOfLines={1}>
                                                        Ref: {order.razorpay_payment_id}
                                                    </Text>
                                                ) : (
                                                    <Text style={styles.refText}>Instant Activation</Text>
                                                )}
                                            </View>

                                            {isCompleted ? (
                                                <View style={styles.actionsRow}>
                                                    <TouchableOpacity
                                                        style={styles.receiptButton}
                                                        onPress={() => setSelectedReceipt(order)}
                                                        activeOpacity={0.8}
                                                    >
                                                        <Ionicons name="receipt-outline" size={13} color="#059669" style={{ marginRight: 3 }} />
                                                        <Text style={styles.receiptButtonText}>Receipt</Text>
                                                    </TouchableOpacity>

                                                    {firstCourse && (
                                                        <TouchableOpacity
                                                            style={styles.openCourseButton}
                                                            onPress={() => {
                                                                try {
                                                                    router.push(`/course/${firstCourse.id}`);
                                                                } catch (_) {}
                                                            }}
                                                            activeOpacity={0.8}
                                                        >
                                                            <Ionicons name="play-circle" size={15} color="#fff" style={{ marginRight: 4 }} />
                                                            <Text style={styles.openCourseText}>Start Learning</Text>
                                                        </TouchableOpacity>
                                                    )}
                                                </View>
                                            ) : (
                                                order.product_id && (
                                                    <TouchableOpacity
                                                        style={styles.payNowButton}
                                                        onPress={() => {
                                                            try {
                                                                router.push(`/product/${order.product_id}`);
                                                            } catch (_) {
                                                                Alert.alert('Checkout', 'Opening product checkout...');
                                                            }
                                                        }}
                                                        activeOpacity={0.85}
                                                    >
                                                        <Ionicons name="flash" size={13} color="#fff" style={{ marginRight: 4 }} />
                                                        <Text style={styles.payNowText}>Complete Payment</Text>
                                                    </TouchableOpacity>
                                                )
                                            )}
                                        </View>
                                    </View>
                                );
                            })}
                        </View>
                    )}
                </ScrollView>
            )}

            {/* Official Receipt Modal */}
            <Modal
                visible={!!selectedReceipt}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setSelectedReceipt(null)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        {/* Modal Header */}
                        <View style={styles.modalHeader}>
                            <View style={styles.modalLogoRow}>
                                <View style={styles.modalIconCircle}>
                                    <Ionicons name="receipt" size={20} color="#059669" />
                                </View>
                                <div>
                                    <Text style={styles.modalBrand}>MAHESH IES ACADEMY</Text>
                                    <Text style={styles.modalSubBrand}>Payment & Enrollment Receipt</Text>
                                </div>
                            </View>
                            <TouchableOpacity
                                onPress={() => setSelectedReceipt(null)}
                                style={styles.modalCloseBtn}
                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            >
                                <Ionicons name="close" size={20} color="#64748b" />
                            </TouchableOpacity>
                        </View>

                        {/* Modal Body */}
                        {selectedReceipt && (
                            <View style={styles.modalBody}>
                                <View style={styles.receiptAmountRow}>
                                    <Text style={styles.receiptAmountLabel}>Amount Paid</Text>
                                    <Text style={styles.receiptAmountValue}>
                                        ₹{Number(selectedReceipt.amount || 0).toLocaleString('en-IN')}
                                    </Text>
                                </View>

                                <View style={styles.receiptDivider} />

                                <View style={styles.receiptDetailItem}>
                                    <Text style={styles.receiptDetailKey}>Order Number</Text>
                                    <Text style={styles.receiptDetailVal}>MAHESH{selectedReceipt.id}</Text>
                                </View>

                                <View style={styles.receiptDetailItem}>
                                    <Text style={styles.receiptDetailKey}>Item Purchased</Text>
                                    <Text style={[styles.receiptDetailVal, { flex: 1, textAlign: 'right' }]} numberOfLines={2}>
                                        {selectedReceipt.product_title || selectedReceipt.products?.title || `Product #${selectedReceipt.product_id}`}
                                    </Text>
                                </View>

                                <View style={styles.receiptDetailItem}>
                                    <Text style={styles.receiptDetailKey}>Date & Time</Text>
                                    <Text style={styles.receiptDetailVal}>{formatDateTime(selectedReceipt.created_at)}</Text>
                                </View>

                                <View style={styles.receiptDetailItem}>
                                    <Text style={styles.receiptDetailKey}>Payment Method</Text>
                                    <Text style={styles.receiptDetailVal}>{(selectedReceipt.payment_method || 'Online').toUpperCase()}</Text>
                                </View>

                                {selectedReceipt.razorpay_payment_id && (
                                    <View style={styles.receiptDetailItem}>
                                        <Text style={styles.receiptDetailKey}>Transaction ID</Text>
                                        <Text style={[styles.receiptDetailVal, { fontFamily: 'monospace' }]}>
                                            {selectedReceipt.razorpay_payment_id}
                                        </Text>
                                    </View>
                                )}

                                <View style={styles.receiptDetailItem}>
                                    <Text style={styles.receiptDetailKey}>Status</Text>
                                    <Text style={[styles.receiptDetailVal, { color: '#047857', fontWeight: '800' }]}>
                                        ✓ SUCCESSFUL
                                    </Text>
                                </View>

                                {member && (
                                    <>
                                        <View style={styles.receiptDivider} />
                                        <View style={styles.receiptDetailItem}>
                                            <Text style={styles.receiptDetailKey}>Issued To</Text>
                                            <Text style={styles.receiptDetailVal}>
                                                {member.display_name || member.first_name || 'Student'} ({member.email})
                                            </Text>
                                        </View>
                                    </>
                                )}

                                <View style={styles.modalBtnRow}>
                                    <TouchableOpacity
                                        style={styles.modalShareBtn}
                                        onPress={() => handleShareReceipt(selectedReceipt)}
                                    >
                                        <Ionicons name="share-social-outline" size={16} color="#059669" style={{ marginRight: 6 }} />
                                        <Text style={styles.modalShareText}>Share</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.modalDoneBtn}
                                        onPress={() => setSelectedReceipt(null)}
                                    >
                                        <Text style={styles.modalDoneText}>Done</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        )}
                    </View>
                </View>
            </Modal>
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
        color: '#94a3b8'
    },
    actionsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6
    },
    receiptButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#ecfdf5',
        borderWidth: 1,
        borderColor: '#a7f3d0',
        paddingHorizontal: 8,
        paddingVertical: 5,
        borderRadius: 8
    },
    receiptButtonText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#047857'
    },
    openCourseButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#059669',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8
    },
    openCourseText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#ffffff'
    },
    payNowButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#059669',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
        shadowColor: '#059669',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.15,
        shadowRadius: 2,
        elevation: 2
    },
    payNowText: {
        fontSize: 11,
        fontWeight: '800',
        color: '#ffffff'
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20
    },
    modalCard: {
        width: '100%',
        maxWidth: 380,
        backgroundColor: '#ffffff',
        borderRadius: 20,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 10,
        elevation: 6
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 18,
        backgroundColor: '#f8fafc',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9'
    },
    modalLogoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10
    },
    modalIconCircle: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: '#ecfdf5',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#d1fae5'
    },
    modalBrand: {
        fontSize: 12,
        fontWeight: '800',
        color: '#0f172a',
        letterSpacing: 0.5
    },
    modalSubBrand: {
        fontSize: 10,
        color: '#64748b'
    },
    modalCloseBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#ffffff',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#e2e8f0'
    },
    modalBody: {
        padding: 20
    },
    receiptAmountRow: {
        alignItems: 'center',
        paddingVertical: 10
    },
    receiptAmountLabel: {
        fontSize: 11,
        color: '#64748b',
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 0.5
    },
    receiptAmountValue: {
        fontSize: 28,
        fontWeight: '900',
        color: '#059669',
        marginTop: 4
    },
    receiptDivider: {
        height: 1,
        backgroundColor: '#f1f5f9',
        marginVertical: 14
    },
    receiptDetailItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 5
    },
    receiptDetailKey: {
        fontSize: 12,
        color: '#64748b',
        fontWeight: '500'
    },
    receiptDetailVal: {
        fontSize: 12,
        fontWeight: '700',
        color: '#0f172a'
    },
    modalBtnRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 20
    },
    modalShareBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#ecfdf5',
        borderWidth: 1,
        borderColor: '#a7f3d0',
        paddingVertical: 10,
        borderRadius: 10
    },
    modalShareText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#047857'
    },
    modalDoneBtn: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#059669',
        paddingVertical: 10,
        borderRadius: 10
    },
    modalDoneText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#ffffff'
    }
});
