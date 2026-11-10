import React, { useState, useEffect, useRef } from 'react';
import {
    Modal,
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ActivityIndicator,
    Linking,
    Share,
    ScrollView,
    Alert,
    Image,
    Platform
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ORG_CONFIG } from '../config/organization';
import { createRazorpayPaymentLink, checkPaymentLinkStatus } from '../lib/razorpayLink';

export default function RazorpayQrModal({
    visible,
    onClose,
    orderData,
    onSuccess,
    onError
}) {
    const [generatingLink, setGeneratingLink] = useState(true);
    const [paymentLink, setPaymentLink] = useState(null);
    const [sharingWhatsapp, setSharingWhatsapp] = useState(false);
    const [paymentDetected, setPaymentDetected] = useState(false);
    const pollIntervalRef = useRef(null);

    const amountInRupees = orderData?.amount ? (orderData.amount / 100).toFixed(2) : '0.00';
    const numAmount = parseFloat(amountInRupees) || 0;

    // 1. Generate the official Razorpay Payment Link when modal opens
    useEffect(() => {
        let isMounted = true;
        if (!visible || !orderData) {
            setPaymentLink(null);
            setGeneratingLink(true);
            setPaymentDetected(false);
            if (pollIntervalRef.current) {
                clearInterval(pollIntervalRef.current);
                pollIntervalRef.current = null;
            }
            return;
        }

        const initLink = async () => {
            setGeneratingLink(true);
            try {
                const link = await createRazorpayPaymentLink({
                    amount: numAmount,
                    description: orderData.description || `Purchase ${orderData.name || 'Course'}`,
                    userName: orderData.prefill?.name,
                    userEmail: orderData.prefill?.email,
                    userPhone: orderData.prefill?.contact,
                    orderId: orderData.orderId,
                    dbOrderId: orderData.dbOrderId
                });
                if (isMounted) {
                    setPaymentLink(link);
                    setGeneratingLink(false);
                }
            } catch (err) {
                console.error('Failed to create Razorpay payment link:', err);
                if (isMounted) {
                    setGeneratingLink(false);
                    Alert.alert(
                        'Payment Link Error',
                        err.message || 'Could not generate official payment link. Please try again.',
                        [{ text: 'Close', onPress: onClose }]
                    );
                }
            }
        };

        initLink();

        return () => {
            isMounted = false;
            if (pollIntervalRef.current) {
                clearInterval(pollIntervalRef.current);
                pollIntervalRef.current = null;
            }
        };
    }, [visible, orderData?.orderId]);

    // 2. Real-time 3-second polling to auto-detect when parent pays
    useEffect(() => {
        if (!paymentLink?.paymentLinkId || paymentDetected) {
            if (pollIntervalRef.current) {
                clearInterval(pollIntervalRef.current);
                pollIntervalRef.current = null;
            }
            return;
        }

        const pollStatus = async () => {
            try {
                const result = await checkPaymentLinkStatus(paymentLink.paymentLinkId);
                if (result.isPaid) {
                    setPaymentDetected(true);
                    if (pollIntervalRef.current) {
                        clearInterval(pollIntervalRef.current);
                        pollIntervalRef.current = null;
                    }
                    onSuccess && onSuccess({
                        razorpay_order_id: result.orderId,
                        razorpay_payment_id: result.paymentId,
                        razorpay_signature: 'razorpay_link_verified',
                        paidViaLink: true
                    });
                }
            } catch (e) {
                // Silently retry on next poll interval
            }
        };

        pollIntervalRef.current = setInterval(pollStatus, 3000);

        return () => {
            if (pollIntervalRef.current) {
                clearInterval(pollIntervalRef.current);
                pollIntervalRef.current = null;
            }
        };
    }, [paymentLink?.paymentLinkId, paymentDetected]);

    if (!visible || !orderData) return null;

    const handleShareWhatsapp = async () => {
        if (!paymentLink?.whatsappUrl) return;
        setSharingWhatsapp(true);
        try {
            const canOpen = await Linking.canOpenURL(paymentLink.whatsappUrl);
            if (canOpen) {
                await Linking.openURL(paymentLink.whatsappUrl);
            } else {
                await Share.share({
                    message: paymentLink.shareMessage,
                    title: 'Mahesh IES Academy Payment'
                });
            }
        } catch (err) {
            console.error('Share WhatsApp error:', err);
            await Share.share({
                message: paymentLink.shareMessage
            });
        } finally {
            setSharingWhatsapp(false);
        }
    };

    const qrImageUrl = paymentLink?.shortUrl 
        ? `https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=8&data=${encodeURIComponent(paymentLink.shortUrl)}`
        : null;

    return (
        <Modal
            visible={visible}
            animationType="slide"
            transparent={false}
            onRequestClose={onClose}
        >
            <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
                {/* Header */}
                <View style={styles.header}>
                    <View style={styles.headerLeft}>
                        <View style={styles.iconWrap}>
                            <Ionicons name="shield-checkmark" size={20} color="#059669" />
                        </View>
                        <View>
                            <Text style={styles.headerTitle}>Pay via Father / Mother Phone</Text>
                            <Text style={styles.headerSubtitle}>100% Automated & Instant Verification</Text>
                        </View>
                    </View>
                    <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                        <Ionicons name="close" size={22} color="#0f172a" />
                    </TouchableOpacity>
                </View>

                {generatingLink ? (
                    <View style={styles.loadingContainer}>
                        <ActivityIndicator size="large" color="#059669" />
                        <Text style={styles.loadingTitle}>Generating Official Payment Link...</Text>
                        <Text style={styles.loadingSubtitle}>Secured with 256-bit bank encryption</Text>
                    </View>
                ) : (
                    <ScrollView
                        style={styles.scrollContent}
                        contentContainerStyle={styles.scrollInner}
                        showsVerticalScrollIndicator={false}
                    >
                        {/* Amount Card */}
                        <View style={styles.amountCard}>
                            <Text style={styles.amountLabel}>Payable Fee Amount</Text>
                            <Text style={styles.amountValue}>₹{amountInRupees}</Text>
                            <View style={styles.autoDetectPill}>
                                <View style={styles.pulseDot} />
                                <Text style={styles.autoDetectText}>
                                    {paymentDetected ? 'Payment Received! Unlocking...' : 'Auto-detecting payment in real time...'}
                                </Text>
                            </View>
                        </View>

                        {/* Primary WhatsApp Share Card */}
                        <View style={styles.actionCard}>
                            <View style={styles.actionHeader}>
                                <Ionicons name="logo-whatsapp" size={24} color="#059669" />
                                <View style={{ flex: 1, marginLeft: 10 }}>
                                    <Text style={styles.actionTitle}>Send to Father / Mother on WhatsApp</Text>
                                    <Text style={styles.actionSubtitle}>
                                        Parent can tap the link and pay via Google Pay, PhonePe, Paytm, or Debit Card directly from their phone.
                                    </Text>
                                </View>
                            </View>

                            <TouchableOpacity
                                style={styles.whatsappBtn}
                                onPress={handleShareWhatsapp}
                                disabled={sharingWhatsapp || paymentDetected}
                                activeOpacity={0.85}
                            >
                                {sharingWhatsapp ? (
                                    <ActivityIndicator color="#ffffff" size="small" />
                                ) : (
                                    <>
                                        <Ionicons name="logo-whatsapp" size={20} color="#ffffff" />
                                        <Text style={styles.whatsappBtnText}>Send 1-Click Pay Link (WhatsApp)</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </View>

                        {/* Secondary Scan QR (if parent is nearby) */}
                        <View style={styles.qrCard}>
                            <Text style={styles.qrHeaderTitle}>Or Scan if Parent is Nearby</Text>
                            <Text style={styles.qrHeaderSubtitle}>
                                Point parent's phone camera or scanner to open payment page
                            </Text>

                            {qrImageUrl && (
                                <View style={styles.qrFrame}>
                                    <Image
                                        source={{ uri: qrImageUrl }}
                                        style={styles.qrImage}
                                        resizeMode="contain"
                                    />
                                </View>
                            )}

                            {/* Supported Apps */}
                            <View style={styles.appsRow}>
                                <View style={styles.appBadge}><Text style={styles.appBadgeText}>Google Pay</Text></View>
                                <View style={styles.appBadge}><Text style={styles.appBadgeText}>PhonePe</Text></View>
                                <View style={styles.appBadge}><Text style={styles.appBadgeText}>Paytm</Text></View>
                                <View style={styles.appBadge}><Text style={styles.appBadgeText}>UPI / Cards</Text></View>
                            </View>
                        </View>

                        {/* Security Assurance Footer */}
                        <View style={styles.securityBox}>
                            <Ionicons name="lock-closed" size={16} color="#64748b" />
                            <Text style={styles.securityText}>
                                Once your parent pays on their phone, this screen automatically confirms payment and unlocks your course instantly.
                            </Text>
                        </View>
                    </ScrollView>
                )}
            </SafeAreaView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#ffffff'
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9'
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1
    },
    iconWrap: {
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: '#ecfdf5',
        alignItems: 'center',
        justifyContent: 'center'
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: '#0f172a'
    },
    headerSubtitle: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 1
    },
    closeBtn: {
        padding: 8,
        borderRadius: 10,
        backgroundColor: '#f1f5f9'
    },
    loadingContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24
    },
    loadingTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: '#0f172a',
        marginTop: 16
    },
    loadingSubtitle: {
        fontSize: 12,
        color: '#64748b',
        marginTop: 4
    },
    scrollContent: {
        flex: 1
    },
    scrollInner: {
        padding: 16,
        paddingBottom: 30
    },
    amountCard: {
        backgroundColor: '#f0fdf4',
        borderRadius: 18,
        padding: 18,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#bbf7d0',
        marginBottom: 16
    },
    amountLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: '#166534'
    },
    amountValue: {
        fontSize: 32,
        fontWeight: '900',
        color: '#14532d',
        marginVertical: 4
    },
    autoDetectPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#dcfce7',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20
    },
    pulseDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#16a34a'
    },
    autoDetectText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#15803d'
    },
    actionCard: {
        backgroundColor: '#ffffff',
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 6,
        elevation: 2,
        marginBottom: 16
    },
    actionHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: 14
    },
    actionTitle: {
        fontSize: 15,
        fontWeight: '800',
        color: '#0f172a'
    },
    actionSubtitle: {
        fontSize: 12,
        color: '#64748b',
        marginTop: 4,
        lineHeight: 18
    },
    whatsappBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        backgroundColor: '#059669',
        height: 50,
        borderRadius: 14,
        shadowColor: '#059669',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
        elevation: 3
    },
    whatsappBtnText: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: '800'
    },
    qrCard: {
        backgroundColor: '#f8fafc',
        borderRadius: 18,
        padding: 18,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 16
    },
    qrHeaderTitle: {
        fontSize: 14,
        fontWeight: '800',
        color: '#0f172a'
    },
    qrHeaderSubtitle: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 2,
        textAlign: 'center'
    },
    qrFrame: {
        marginVertical: 14,
        padding: 10,
        backgroundColor: '#ffffff',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#cbd5e1'
    },
    qrImage: {
        width: 190,
        height: 190
    },
    appsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: 6
    },
    appBadge: {
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8
    },
    appBadgeText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#475569'
    },
    securityBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#f8fafc',
        padding: 12,
        borderRadius: 12
    },
    securityText: {
        flex: 1,
        fontSize: 11,
        color: '#64748b',
        lineHeight: 16
    }
});
