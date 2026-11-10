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
    Platform
} from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ORG_CONFIG, getApiUrl } from '../config/organization';

export default function RazorpayQrModal({
    visible,
    onClose,
    orderData,
    onSuccess,
    onError
}) {
    const [sharingLink, setSharingLink] = useState(false);
    const [loadingWebView, setLoadingWebView] = useState(true);
    const [paymentVerified, setPaymentVerified] = useState(false);
    const pollTimerRef = useRef(null);

    // Build the checkout HTML with forced desktop dimensions so Razorpay renders:
    // 1. Dynamic UPI QR Code (for GPay / PhonePe / Paytm / BHIM)
    // 2. "Enter UPI ID" input (to type parent's VPA / UPI ID)
    const checkoutHtml = !orderData ? '' : `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=680, initial-scale=0.55, maximum-scale=1.0, user-scalable=no">
          <script>
            // Spoof desktop dimensions so Razorpay activates its desktop UPI QR Code & Enter UPI ID flows
            Object.defineProperty(window, 'innerWidth', { get: function() { return 680; }, configurable: true });
            Object.defineProperty(window, 'outerWidth', { get: function() { return 680; }, configurable: true });
            Object.defineProperty(screen, 'width', { get: function() { return 680; }, configurable: true });
          </script>
          <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
          <style>
            * { box-sizing: border-box; }
            html, body {
              margin: 0;
              padding: 0;
              width: 680px;
              min-width: 680px;
              background: #f8fafc;
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            }
            .razorpay-container {
              position: fixed !important;
              top: 0 !important;
              left: 0 !important;
              width: 100% !important;
              height: 100% !important;
            }
            .razorpay-backdrop {
              background: #f8fafc !important;
            }
            #loader {
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              height: 100vh;
              color: #334155;
              text-align: center;
              padding: 24px;
            }
            .spinner {
              width: 44px;
              height: 44px;
              border: 4px solid #e2e8f0;
              border-top-color: #2563eb;
              border-radius: 50%;
              animation: spin 0.8s linear infinite;
            }
            @keyframes spin {
              to { transform: rotate(360deg); }
            }
          </style>
        </head>
        <body>
          <div id="loader">
            <div class="spinner"></div>
            <p style="font-weight: 800; font-size: 18px; margin-top: 18px; color: #0f172a;">Generating Dynamic UPI QR...</p>
            <p style="font-size: 14px; color: #64748b; margin-top: -6px;">Supports Google Pay, PhonePe, Paytm, BHIM</p>
          </div>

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
              config: {
                display: {
                  blocks: {
                    upi_qr: {
                      name: "Scan Dynamic UPI QR / Enter UPI ID",
                      instruments: [
                        {
                          method: "upi",
                          flows: ["qr", "collect"],
                          apps: ["google_pay", "phonepe", "paytm", "bhim"]
                        }
                      ]
                    },
                    other_methods: {
                      name: "Cards / Netbanking / Wallets",
                      instruments: [
                        { method: "card" },
                        { method: "netbanking" },
                        { method: "wallet" }
                      ]
                    }
                  },
                  sequence: ["block.upi_qr", "block.other_methods"],
                  preferences: {
                    show_default_blocks: false
                  }
                }
              },
              modal: {
                ondismiss: function() {
                  if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
                    window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'dismiss' }));
                  }
                }
              },
              handler: function(response) {
                if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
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
              try {
                var rzp = new Razorpay(options);
                rzp.on('payment.failed', function(resp) {
                  if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
                    window.ReactNativeWebView.postMessage(JSON.stringify({
                      type: 'error',
                      description: resp.error ? resp.error.description : 'Payment could not be completed'
                    }));
                  }
                });
                rzp.open();
                var l = document.getElementById('loader');
                if (l) l.style.display = 'none';
              } catch (e) {
                if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
                  window.ReactNativeWebView.postMessage(JSON.stringify({
                    type: 'error',
                    description: e.message
                  }));
                }
              }
            };
          </script>
        </body>
      </html>
    `;

    // Real-time backend status polling every 3 seconds
    // Detects when parent scans QR, enters UPI ID, or uses WhatsApp link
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

    const handleMessage = (event) => {
        try {
            const data = JSON.parse(event.nativeEvent.data);
            if (data.type === 'success') {
                setPaymentVerified(true);
                onSuccess && onSuccess({
                    razorpay_order_id: data.razorpay_order_id,
                    razorpay_payment_id: data.razorpay_payment_id,
                    razorpay_signature: data.razorpay_signature
                });
            } else if (data.type === 'dismiss') {
                onClose && onClose();
            } else if (data.type === 'error') {
                onError && onError(data.description);
            }
        } catch (e) {
            console.error('QR Modal onMessage error:', e);
        }
    };

    const handleSharePaymentLink = async () => {
        setSharingLink(true);
        try {
            const amountInRupees = orderData.amount ? orderData.amount / 100 : 0;
            const res = await fetch(getApiUrl('/api/razorpay/create-payment-link'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: amountInRupees,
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
                message: `Hi Dad/Mom, please complete my course payment of ₹${(orderData.amount / 100).toFixed(0)} for Mahesh IES Academy. Visit: https://maheshiesacademy.edustacks.co.in/store`
            });
        } finally {
            setSharingLink(false);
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
                            <Ionicons name="qr-code-outline" size={20} color="#2563eb" />
                        </View>
                        <View>
                            <Text style={styles.headerTitle}>Scan UPI QR / Enter UPI ID</Text>
                            <Text style={styles.headerSubtitle}>Point parent's GPay / PhonePe to scan & pay</Text>
                        </View>
                    </View>
                    <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                        <Ionicons name="close" size={22} color="#0f172a" />
                    </TouchableOpacity>
                </View>

                {/* Info Bar */}
                <View style={styles.infoBar}>
                    <Ionicons name="shield-checkmark" size={15} color="#059669" />
                    <Text style={styles.infoText}>
                        Live Dynamic UPI QR • Amount: <Text style={{ fontWeight: '800' }}>₹{(orderData.amount / 100).toFixed(2)}</Text>
                    </Text>
                </View>

                {/* WebView Container */}
                <View style={styles.webViewContainer}>
                    <WebView
                        source={{ html: checkoutHtml }}
                        userAgent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
                        injectedJavaScriptBeforeContentLoaded={`
                            Object.defineProperty(window, 'innerWidth', { get: function() { return 680; }, configurable: true });
                            Object.defineProperty(window, 'outerWidth', { get: function() { return 680; }, configurable: true });
                            Object.defineProperty(screen, 'width', { get: function() { return 680; }, configurable: true });
                            true;
                        `}
                        scalesPageToFit={true}
                        onMessage={handleMessage}
                        onLoadEnd={() => setLoadingWebView(false)}
                        javaScriptEnabled={true}
                        domStorageEnabled={true}
                        style={styles.webView}
                    />

                    {loadingWebView && (
                        <View style={styles.loadingOverlay}>
                            <ActivityIndicator size="large" color="#2563eb" />
                            <Text style={styles.loadingOverlayText}>Opening Live Razorpay UPI QR...</Text>
                        </View>
                    )}
                </View>

                {/* Footer: Alternative for Remote Parents */}
                <View style={styles.footer}>
                    <Text style={styles.footerPrompt}>Parent in another room, city, or at work?</Text>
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
                                <Text style={styles.whatsappBtnText}>Send 1-Click Pay Link to Parent</Text>
                            </>
                        )}
                    </TouchableOpacity>
                </View>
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
    infoBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#ecfdf5',
        paddingVertical: 6,
        paddingHorizontal: 14,
        borderBottomWidth: 1,
        borderBottomColor: '#d1fae5'
    },
    infoText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#065f46'
    },
    webViewContainer: {
        flex: 1,
        position: 'relative'
    },
    webView: {
        flex: 1,
        backgroundColor: '#ffffff'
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
    },
    footer: {
        padding: 14,
        backgroundColor: '#f8fafc',
        borderTopWidth: 1,
        borderTopColor: '#e2e8f0',
        alignItems: 'center'
    },
    footerPrompt: {
        fontSize: 11,
        color: '#64748b',
        fontWeight: '600',
        marginBottom: 8
    },
    whatsappBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#059669',
        width: '100%',
        height: 46,
        borderRadius: 14,
        shadowColor: '#059669',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.2,
        shadowRadius: 6,
        elevation: 3
    },
    whatsappBtnText: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '800'
    }
});
