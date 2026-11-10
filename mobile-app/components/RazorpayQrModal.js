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
    TextInput,
    ScrollView,
    Alert,
    Image,
    KeyboardAvoidingView,
    Platform
} from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ORG_CONFIG, getApiUrl } from '../config/organization';

const OFFICIAL_UPI_ID = '7658951142@okbizaxis';
const INSTITUTE_NAME = 'Mahesh IES Academy';

export default function RazorpayQrModal({
    visible,
    onClose,
    orderData,
    onSuccess,
    onError
}) {
    const [activeTab, setActiveTab] = useState('qr'); // 'qr' or 'gateway'
    const [utrNumber, setUtrNumber] = useState('');
    const [submittingUtr, setSubmittingUtr] = useState(false);
    const [sharingLink, setSharingLink] = useState(false);
    const [loadingWebView, setLoadingWebView] = useState(true);
    const [paymentVerified, setPaymentVerified] = useState(false);
    const pollTimerRef = useRef(null);

    const amountInRupees = orderData?.amount ? (orderData.amount / 100).toFixed(2) : '0.00';
    const numAmount = parseFloat(amountInRupees) || 0;

    // Standard NPCI UPI URI scheme compatible with Google Pay, PhonePe, Paytm, BHIM, Cred
    const upiUri = `upi://pay?pa=${OFFICIAL_UPI_ID}&pn=${encodeURIComponent(INSTITUTE_NAME)}&am=${numAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`MIA-Order-${orderData?.orderId || 'Fee'}`)}`;
    const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=8&data=${encodeURIComponent(upiUri)}`;

    // Real-time backend status polling every 3 seconds
    // Automatically detects when parent pays via WhatsApp Razorpay link
    useEffect(() => {
        if (!visible || !orderData?.orderId || paymentVerified) {
            if (pollTimerRef.current) {
                clearInterval(pollTimerRef.current);
                pollTimerRef.current = null;
            }
            return;
        }

        const checkStatus = async () => {
            try {
                const res = await fetch(getApiUrl('/api/razorpay/check-payment-status'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        orderId: orderData.orderId,
                        memberId: orderData.memberId,
                        isWalletRecharge: !!orderData.numAmount,
                        rechargeAmount: orderData.numAmount
                    })
                });
                const data = await res.json();
                if (data.success && data.paid) {
                    setPaymentVerified(true);
                    if (pollTimerRef.current) {
                        clearInterval(pollTimerRef.current);
                        pollTimerRef.current = null;
                    }
                    onSuccess && onSuccess({
                        razorpay_order_id: data.orderId,
                        razorpay_payment_id: data.paymentId,
                        razorpay_signature: data.signature
                    });
                }
            } catch (err) {
                // Polling retry silently
            }
        };

        pollTimerRef.current = setInterval(checkStatus, 3000);

        return () => {
            if (pollTimerRef.current) {
                clearInterval(pollTimerRef.current);
                pollTimerRef.current = null;
            }
        };
    }, [visible, orderData?.orderId, paymentVerified]);

    if (!visible || !orderData) return null;

    const handleShareUpiId = async () => {
        try {
            await Share.share({
                message: `🎯 *Mahesh IES Academy — UPI Payment*\n\nPlease transfer *₹${numAmount}* using Google Pay / PhonePe to our official UPI ID:\n\n👉 *${OFFICIAL_UPI_ID}*\n\n(Account: Mahesh IES Academy)`
            });
        } catch (e) {
            console.error('Share UPI ID error:', e);
        }
    };

    const handleVerifyUtr = async () => {
        const clean = utrNumber.trim();
        if (!clean || clean.length < 6) {
            Alert.alert('Invalid UTR / Ref No', 'Please enter a valid 12-digit UPI Reference / UTR number from your payment confirmation screen.');
            return;
        }

        setSubmittingUtr(true);
        try {
            const res = await fetch(getApiUrl('/api/student/checkout/submit-upi-payment'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    orderId: orderData.orderId,
                    dbOrderId: orderData.dbOrderId,
                    memberId: orderData.memberId,
                    userEmail: orderData.prefill?.email,
                    amount: numAmount,
                    utr: clean,
                    productId: orderData.productId,
                    isWalletRecharge: !!orderData.numAmount,
                    numAmount: orderData.numAmount
                })
            });

            const data = await res.json();
            if (data.success) {
                setPaymentVerified(true);
                Alert.alert(
                    'Payment Confirmed! 🎉',
                    data.message || 'Your access has been activated successfully.',
                    [
                        {
                            text: 'Continue',
                            onPress: () => {
                                onSuccess && onSuccess({
                                    razorpay_order_id: orderData.orderId,
                                    razorpay_payment_id: `UPI_${clean}`,
                                    razorpay_signature: 'verified_upi_utr'
                                });
                            }
                        }
                    ]
                );
            } else {
                Alert.alert('Verification Issue', data.error || 'Could not verify UTR. Please check the number and try again.');
            }
        } catch (err) {
            console.error('Submit UTR error:', err);
            Alert.alert('Network Error', 'Could not submit payment reference. Please check your internet connection.');
        } finally {
            setSubmittingUtr(false);
        }
    };

    const handleSharePaymentLink = async () => {
        setSharingLink(true);
        try {
            const res = await fetch(getApiUrl('/api/razorpay/create-payment-link'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: numAmount,
                    description: orderData.description,
                    userName: orderData.prefill?.name,
                    userEmail: orderData.prefill?.email,
                    userPhone: orderData.prefill?.contact,
                    notes: {
                        razorpay_order_id: orderData.orderId,
                        db_order_id: orderData.dbOrderId
                    }
                })
            });

            const data = await res.json();
            if (data.success && data.whatsappUrl) {
                const supported = await Linking.canOpenURL(data.whatsappUrl);
                if (supported) {
                    await Linking.openURL(data.whatsappUrl);
                } else {
                    await Share.share({ message: data.shareMessage });
                }
            } else {
                throw new Error(data.error || 'Failed to create payment link');
            }
        } catch (err) {
            console.error('Share payment link error:', err);
            await Share.share({
                message: `Hi Dad/Mom, please complete my course payment of ₹${numAmount} for Mahesh IES Academy. Visit: https://maheshiesacademy.edustacks.co.in/store`
            });
        } finally {
            setSharingLink(false);
        }
    };

    // Razorpay standard checkout HTML for 'gateway' tab
    const checkoutHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
          <style>
            * { box-sizing: border-box; }
            body { margin: 0; background: #ffffff; font-family: sans-serif; }
          </style>
        </head>
        <body>
          <script>
            var options = {
              key: "${orderData.keyId}",
              amount: ${orderData.amount},
              currency: "${orderData.currency || 'INR'}",
              name: "${orderData.name || ORG_CONFIG.name}",
              description: "${orderData.description || 'Mahesh IES Academy'}",
              order_id: "${orderData.orderId}",
              prefill: {
                name: "${orderData.prefill?.name || ''}",
                email: "${orderData.prefill?.email || ''}",
                contact: "${orderData.prefill?.contact || ''}"
              },
              theme: { color: "#2563eb" },
              modal: {
                ondismiss: function() {
                  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'dismiss' }));
                }
              },
              handler: function(response) {
                if (window.ReactNativeWebView) {
                  window.ReactNativeWebView.postMessage(JSON.stringify({
                    type: 'success',
                    razorpay_order_id: response.razorpay_order_id,
                    razorpay_payment_id: response.razorpay_payment_id,
                    razorpay_signature: response.razorpay_signature
                  }));
                }
              }
            };
            window.onload = function() {
              var rzp = new Razorpay(options);
              rzp.open();
            };
          </script>
        </body>
      </html>
    `;

    const handleGatewayMessage = (event) => {
        try {
            const data = JSON.parse(event.nativeEvent.data);
            if (data.type === 'success') {
                setPaymentVerified(true);
                onSuccess && onSuccess(data);
            } else if (data.type === 'dismiss') {
                onClose && onClose();
            }
        } catch (e) {
            console.error('Gateway message error:', e);
        }
    };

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
                            <Ionicons name="qr-code" size={20} color="#2563eb" />
                        </View>
                        <View>
                            <Text style={styles.headerTitle}>UPI & Parent Payment</Text>
                            <Text style={styles.headerSubtitle}>Pay using Father's or Mother's Phone</Text>
                        </View>
                    </View>
                    <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                        <Ionicons name="close" size={22} color="#0f172a" />
                    </TouchableOpacity>
                </View>

                {/* Tab Switcher */}
                <View style={styles.tabContainer}>
                    <TouchableOpacity
                        style={[styles.tabBtn, activeTab === 'qr' && styles.tabBtnActive]}
                        onPress={() => setActiveTab('qr')}
                    >
                        <Ionicons
                            name="qr-code-outline"
                            size={16}
                            color={activeTab === 'qr' ? '#2563eb' : '#64748b'}
                        />
                        <Text style={[styles.tabText, activeTab === 'qr' && styles.tabTextActive]}>
                            Dynamic UPI QR Code
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.tabBtn, activeTab === 'gateway' && styles.tabBtnActive]}
                        onPress={() => setActiveTab('gateway')}
                    >
                        <Ionicons
                            name="card-outline"
                            size={16}
                            color={activeTab === 'gateway' ? '#2563eb' : '#64748b'}
                        />
                        <Text style={[styles.tabText, activeTab === 'gateway' && styles.tabTextActive]}>
                            Card / Netbanking
                        </Text>
                    </TouchableOpacity>
                </View>

                {activeTab === 'qr' ? (
                    <KeyboardAvoidingView
                        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                        style={{ flex: 1 }}
                    >
                        <ScrollView
                            style={styles.scrollContent}
                            contentContainerStyle={styles.scrollInner}
                            showsVerticalScrollIndicator={false}
                            keyboardShouldPersistTaps="handled"
                        >
                            {/* Amount Card */}
                            <View style={styles.amountCard}>
                                <Text style={styles.amountLabel}>Total Payable Amount</Text>
                                <Text style={styles.amountValue}>₹{amountInRupees}</Text>
                                <View style={styles.liveBadge}>
                                    <View style={styles.liveDot} />
                                    <Text style={styles.liveText}>Live Dynamic NPCI UPI QR</Text>
                                </View>
                            </View>

                            {/* Scannable Dynamic UPI QR Code */}
                            <View style={styles.qrCard}>
                                <View style={styles.qrFrame}>
                                    <Image
                                        source={{ uri: qrImageUrl }}
                                        style={styles.qrImage}
                                        resizeMode="contain"
                                    />
                                </View>
                                <Text style={styles.scanInstruction}>
                                    Point Father's or Mother's GPay, PhonePe, or Paytm camera to scan & pay
                                </Text>

                                {/* Supported Apps */}
                                <View style={styles.appsRow}>
                                    <View style={styles.appPill}>
                                        <Text style={styles.appPillText}>Google Pay</Text>
                                    </View>
                                    <View style={styles.appPill}>
                                        <Text style={styles.appPillText}>PhonePe</Text>
                                    </View>
                                    <View style={styles.appPill}>
                                        <Text style={styles.appPillText}>Paytm</Text>
                                    </View>
                                    <View style={styles.appPill}>
                                        <Text style={styles.appPillText}>BHIM / Cred</Text>
                                    </View>
                                </View>
                            </View>

                            {/* Official UPI ID Box with 1-Tap Share */}
                            <View style={styles.upiIdCard}>
                                <View style={styles.upiIdHeader}>
                                    <Text style={styles.upiIdTitle}>Official Academy UPI ID</Text>
                                    <Text style={styles.selectableHint}>Selectable / Shareable</Text>
                                </View>
                                <View style={styles.upiIdRow}>
                                    <Text selectable={true} style={styles.upiIdText}>
                                        {OFFICIAL_UPI_ID}
                                    </Text>
                                    <TouchableOpacity onPress={handleShareUpiId} style={styles.shareUpiBtn}>
                                        <Ionicons name="share-social-outline" size={16} color="#2563eb" />
                                        <Text style={styles.shareUpiText}>Share</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {/* Enter 12-Digit UTR for Instant Activation */}
                            <View style={styles.utrCard}>
                                <View style={styles.utrHeader}>
                                    <Ionicons name="receipt-outline" size={18} color="#0f172a" />
                                    <Text style={styles.utrTitle}>Paid via Parent's Phone?</Text>
                                </View>
                                <Text style={styles.utrSubtitle}>
                                    Enter 12-digit UTR / UPI Ref ID from Google Pay or PhonePe payment confirmation screen:
                                </Text>
                                <View style={styles.utrInputRow}>
                                    <TextInput
                                        style={styles.utrInput}
                                        value={utrNumber}
                                        onChangeText={setUtrNumber}
                                        placeholder="e.g. 512345678901 (12 digits)"
                                        placeholderTextColor="#94a3b8"
                                        keyboardType="numeric"
                                        maxLength={22}
                                        autoCapitalize="characters"
                                    />
                                    <TouchableOpacity
                                        style={[styles.verifyBtn, submittingUtr && styles.verifyBtnDisabled]}
                                        onPress={handleVerifyUtr}
                                        disabled={submittingUtr}
                                    >
                                        {submittingUtr ? (
                                            <ActivityIndicator size="small" color="#ffffff" />
                                        ) : (
                                            <Text style={styles.verifyBtnText}>Confirm</Text>
                                        )}
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {/* Remote Parent WhatsApp Button */}
                            <View style={styles.remoteParentCard}>
                                <Text style={styles.remotePrompt}>Parent in another room or at work?</Text>
                                <TouchableOpacity
                                    onPress={handleSharePaymentLink}
                                    disabled={sharingLink}
                                    style={styles.whatsappBtn}
                                    activeOpacity={0.8}
                                >
                                    {sharingLink ? (
                                        <ActivityIndicator color="#fff" size="small" />
                                    ) : (
                                        <>
                                            <Ionicons name="logo-whatsapp" size={18} color="#fff" />
                                            <Text style={styles.whatsappBtnText}>Send 1-Click Pay Link via WhatsApp</Text>
                                        </>
                                    )}
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    </KeyboardAvoidingView>
                ) : (
                    /* Gateway View */
                    <View style={{ flex: 1 }}>
                        <WebView
                            source={{ html: checkoutHtml }}
                            onMessage={handleGatewayMessage}
                            onLoadEnd={() => setLoadingWebView(false)}
                            javaScriptEnabled={true}
                            domStorageEnabled={true}
                            style={{ flex: 1 }}
                        />
                        {loadingWebView && (
                            <View style={styles.loadingOverlay}>
                                <ActivityIndicator size="large" color="#2563eb" />
                                <Text style={styles.loadingOverlayText}>Opening Razorpay Gateway...</Text>
                            </View>
                        )}
                    </View>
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
        backgroundColor: '#eff6ff',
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
    tabContainer: {
        flexDirection: 'row',
        backgroundColor: '#f1f5f9',
        padding: 4,
        marginHorizontal: 16,
        marginVertical: 10,
        borderRadius: 12
    },
    tabBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 8,
        gap: 6,
        borderRadius: 10
    },
    tabBtnActive: {
        backgroundColor: '#ffffff',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.08,
        shadowRadius: 2,
        elevation: 1
    },
    tabText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#64748b'
    },
    tabTextActive: {
        color: '#2563eb',
        fontWeight: '800'
    },
    scrollContent: {
        flex: 1
    },
    scrollInner: {
        paddingHorizontal: 16,
        paddingBottom: 30
    },
    amountCard: {
        backgroundColor: '#eff6ff',
        borderRadius: 16,
        padding: 16,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#dbeafe',
        marginBottom: 12
    },
    amountLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: '#1e40af'
    },
    amountValue: {
        fontSize: 28,
        fontWeight: '900',
        color: '#1e3a8a',
        marginVertical: 4
    },
    liveBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#dcfce7',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 20
    },
    liveDot: {
        width: 7,
        height: 7,
        borderRadius: 4,
        backgroundColor: '#16a34a'
    },
    liveText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#15803d'
    },
    qrCard: {
        backgroundColor: '#ffffff',
        borderRadius: 20,
        padding: 18,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 2,
        marginBottom: 12
    },
    qrFrame: {
        padding: 12,
        backgroundColor: '#ffffff',
        borderRadius: 16,
        borderWidth: 2,
        borderColor: '#2563eb',
        shadowColor: '#2563eb',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 8,
        elevation: 3
    },
    qrImage: {
        width: 200,
        height: 200
    },
    scanInstruction: {
        fontSize: 12,
        fontWeight: '700',
        color: '#334155',
        textAlign: 'center',
        marginTop: 12,
        marginBottom: 8
    },
    appsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: 6
    },
    appPill: {
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8
    },
    appPillText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#475569'
    },
    upiIdCard: {
        backgroundColor: '#f8fafc',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 12
    },
    upiIdHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 6
    },
    upiIdTitle: {
        fontSize: 11,
        fontWeight: '700',
        color: '#64748b',
        textTransform: 'uppercase'
    },
    selectableHint: {
        fontSize: 10,
        color: '#94a3b8'
    },
    upiIdRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#ffffff',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: '#e2e8f0'
    },
    upiIdText: {
        fontSize: 14,
        fontWeight: '800',
        color: '#0f172a',
        fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace'
    },
    shareUpiBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingVertical: 4,
        paddingHorizontal: 8,
        borderRadius: 8,
        backgroundColor: '#eff6ff'
    },
    shareUpiText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#2563eb'
    },
    utrCard: {
        backgroundColor: '#f8fafc',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 12
    },
    utrHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 4
    },
    utrTitle: {
        fontSize: 13,
        fontWeight: '800',
        color: '#0f172a'
    },
    utrSubtitle: {
        fontSize: 11,
        color: '#64748b',
        marginBottom: 10,
        lineHeight: 16
    },
    utrInputRow: {
        flexDirection: 'row',
        gap: 8
    },
    utrInput: {
        flex: 1,
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 13,
        fontWeight: '700',
        color: '#0f172a',
        fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace'
    },
    verifyBtn: {
        backgroundColor: '#059669',
        paddingHorizontal: 16,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 80
    },
    verifyBtnDisabled: {
        opacity: 0.6
    },
    verifyBtnText: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '800'
    },
    remoteParentCard: {
        backgroundColor: '#f1f5f9',
        borderRadius: 14,
        padding: 14,
        alignItems: 'center'
    },
    remotePrompt: {
        fontSize: 11,
        fontWeight: '600',
        color: '#64748b',
        marginBottom: 8
    },
    whatsappBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#059669',
        width: '100%',
        height: 44,
        borderRadius: 12
    },
    whatsappBtnText: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: '800'
    },
    loadingOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: '#ffffff',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 10
    },
    loadingOverlayText: {
        marginTop: 12,
        fontSize: 13,
        fontWeight: '700',
        color: '#475569'
    }
});
