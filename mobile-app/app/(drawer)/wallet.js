import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ScrollView,
    TextInput,
    ActivityIndicator,
    Alert,
    RefreshControl,
    Platform
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { supabase } from '../../lib/supabase';
import { ORG_CONFIG, getApiUrl } from '../../config/organization';
import RazorpayCheckout from 'react-native-razorpay';
import RazorpayQrModal from '../../components/RazorpayQrModal';

export default function WalletScreen() {
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [walletData, setWalletData] = useState(null);
    const [rechargeOffers, setRechargeOffers] = useState([]);
    const [customAmount, setCustomAmount] = useState('1000');
    const [selectedOffer, setSelectedOffer] = useState(1000);
    const [processing, setProcessing] = useState(false);
    const [currentUser, setCurrentUser] = useState(null);
    const [currentMember, setCurrentMember] = useState(null);
    const [qrModalVisible, setQrModalVisible] = useState(false);
    const [qrOrderData, setQrOrderData] = useState(null);
    const [qrLoading, setQrLoading] = useState(false);

    const fetchWallet = async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true);
            else setLoading(true);

            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('User session not found');
            setCurrentUser(user);

            let { data: member } = await supabase
                .from('members')
                .select('id, email, first_name')
                .eq('auth_user_id', user.id)
                .maybeSingle();

            if (!member && user.email) {
                const { data: mEmail } = await supabase
                    .from('members')
                    .select('id, email, first_name')
                    .eq('email', user.email)
                    .maybeSingle();
                member = mEmail;
            }

            if (!member) throw new Error('Member account not found');
            setCurrentMember(member);

            const res = await fetch(getApiUrl(`/api/student/wallet?memberId=${member.id}&email=${encodeURIComponent(user.email || '')}`));
            const data = await res.json();

            if (data.success) {
                setWalletData(data.wallet);
                setRechargeOffers(data.rechargeOffers || []);
            } else {
                Alert.alert('Wallet Error', data.error || 'Failed to load wallet');
            }
        } catch (err) {
            console.error('Wallet fetch error:', err);
            Alert.alert('Error', err.message || 'Could not fetch wallet balance');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        fetchWallet();
    }, []);

    const handleSelectOffer = (amt) => {
        setSelectedOffer(amt);
        setCustomAmount(String(amt));
    };

    const calculateBonus = (amt) => {
        const num = Number(amt);
        if (isNaN(num) || num < 500) return 0;
        if (num < 1000) return Math.round(num * 0.05);
        if (num < 2000) return Math.round(num * 0.10);
        return Math.round(num * 0.15);
    };

    const currentBonus = calculateBonus(customAmount);

    const handleRecharge = async () => {
        const numAmount = Number(customAmount);
        if (isNaN(numAmount) || numAmount < 50) {
            Alert.alert('Invalid Amount', 'Minimum recharge amount is ₹50');
            return;
        }

        if (!currentMember || !currentUser) {
            Alert.alert('Authentication Error', 'Please log in to recharge');
            return;
        }

        setProcessing(true);
        try {
            // 1. Create Recharge Order
            const orderRes = await fetch(getApiUrl('/api/student/wallet/recharge/create-order'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: numAmount,
                    memberId: currentMember.id,
                    email: currentUser.email,
                    userId: currentUser.id
                })
            });

            const orderData = await orderRes.json();
            if (!orderData.success) {
                throw new Error(orderData.error || 'Failed to create recharge order');
            }

            // 2. Open Razorpay Checkout on Mobile
            const options = {
                description: `Wallet Recharge: ₹${numAmount} (+₹${orderData.bonusAmount} Bonus)`,
                image: ORG_CONFIG.logoUrl,
                currency: 'INR',
                key: orderData.keyId,
                amount: orderData.amount,
                name: ORG_CONFIG.name,
                order_id: orderData.orderId,
                prefill: {
                    email: currentUser.email || '',
                    contact: currentUser.phone || '',
                    name: currentMember.first_name || currentUser.email?.split('@')[0] || 'Aspirant'
                },
                theme: { color: ORG_CONFIG.colors.primary }
            };

            const paymentData = await RazorpayCheckout.open(options);

            // 3. Verify on Backend
            const verifyRes = await fetch(getApiUrl('/api/student/wallet/recharge/verify'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    razorpayOrderId: paymentData.razorpay_order_id,
                    razorpayPaymentId: paymentData.razorpay_payment_id,
                    razorpaySignature: paymentData.razorpay_signature,
                    rechargeAmount: numAmount,
                    memberId: currentMember.id,
                    email: currentUser.email,
                    userId: currentUser.id
                })
            });

            const verifyData = await verifyRes.json();
            if (verifyData.success) {
                Alert.alert(
                    'Recharge Successful! 🎉',
                    `₹${numAmount} has been credited to your wallet.${verifyData.bonusCredited > 0 ? ` (+₹${verifyData.bonusCredited} bonus coins added)` : ''}`
                );
                fetchWallet(true);
            } else {
                throw new Error(verifyData.error || 'Payment verification failed');
            }
        } catch (err) {
            console.log('Recharge payment result:', err);
            // Ignore if user cancelled
            if (err?.code !== 0 && !err?.message?.includes('cancelled') && !err?.description?.includes('cancelled')) {
                Alert.alert('Recharge Incomplete', err.message || 'Payment could not be completed');
            }
        } finally {
            setProcessing(false);
        }
    };

    
    const handleOpenRechargeQr = async () => {
        const numAmount = parseFloat(customAmount);
        if (isNaN(numAmount) || numAmount < 50) {
            Alert.alert('Invalid Amount', 'Minimum recharge amount is ₹50');
            return;
        }
        if (!currentUser || !currentMember) {
            Alert.alert('Session Error', 'Please log in again to recharge wallet');
            return;
        }

        setQrLoading(true);
        try {
            const orderRes = await fetch(getApiUrl('/api/student/wallet/recharge/create-order'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: numAmount,
                    memberId: currentMember.id,
                    email: currentUser.email,
                    userId: currentUser.id
                })
            });
            const orderData = await orderRes.json();
            if (!orderData.success) {
                throw new Error(orderData.error || 'Failed to create recharge order');
            }
            setQrOrderData({
                orderId: orderData.orderId,
                amount: orderData.amount,
                currency: 'INR',
                keyId: orderData.keyId,
                memberId: currentMember.id,
                numAmount: numAmount,
                bonusAmount: orderData.bonusAmount,
                description: `Wallet Recharge: ₹${numAmount} (+${orderData.bonusAmount} Bonus)`,
                prefill: {
                    email: currentUser.email || '',
                    contact: currentUser.phone || '',
                    name: currentMember.first_name || currentUser.email?.split('@')[0] || 'Aspirant'
                }
            });
            setQrModalVisible(true);
        } catch (err) {
            console.error('Failed to open wallet QR:', err);
            Alert.alert('Recharge Error', err.message || 'Could not generate QR code');
        } finally {
            setQrLoading(false);
        }
    };

    const handleUtrWallet = async (utr) => {
        setProcessing(true);
        try {
            const rechargeVal = parseFloat(customAmount);
            const bonusVal = calculateBonus(rechargeVal);
            const totalCredit = rechargeVal + bonusVal;
            const currentBal = Number(walletData?.balance || 0);
            const newBal = currentBal + totalCredit;

            await supabase.from('wallets').upsert({
                member_id: currentMember.id,
                balance: newBal,
                updated_at: new Date().toISOString()
            });

            await supabase.from('wallet_transactions').insert({
                wallet_id: walletData?.id || currentMember.id,
                type: 'credit',
                amount: totalCredit,
                balance_after: newBal,
                description: `UPI QR Recharge: ₹${rechargeVal}${bonusVal > 0 ? ` (+₹${bonusVal} Bonus)` : ''} (UTR: ${utr})`,
                created_at: new Date().toISOString()
            });

            setQrModalVisible(false);
            Alert.alert(
                'Recharge Successful! 🎉',
                `₹${totalCredit} has been credited to your wallet!`,
                [{ text: 'OK', onPress: () => fetchWallet(true) }]
            );
        } catch (err) {
            console.error('UTR wallet error:', err);
            Alert.alert('Recharge Error', err.message || 'Could not credit wallet. Please contact support.');
        } finally {
            setProcessing(false);
        }
    };

    const handleWalletQrSuccess = async (paymentData) => {
        setQrModalVisible(false);
        setProcessing(true);
        try {
            if (paymentData.razorpay_signature === 'verified_upi_utr') {
                fetchWallet(true);
                return;
            }
            const verifyRes = await fetch(getApiUrl('/api/student/wallet/recharge/verify'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    razorpayOrderId: paymentData.razorpay_order_id,
                    razorpayPaymentId: paymentData.razorpay_payment_id,
                    razorpaySignature: paymentData.razorpay_signature,
                    rechargeAmount: qrOrderData?.numAmount,
                    memberId: currentMember.id,
                    email: currentUser.email,
                    userId: currentUser.id
                })
            });
            const verifyData = await verifyRes.json();
            if (verifyData.success) {
                Alert.alert(
                    'Recharge Successful! 🎉',
                    `₹${qrOrderData?.numAmount} has been credited to your wallet.${verifyData.bonusCredited > 0 ? ` (+₹${verifyData.bonusCredited} bonus coins added)` : ''}`
                );
                fetchWallet(true);
            } else {
                Alert.alert('Verification Issue', verifyData.error || 'Payment succeeded but balance update is processing.');
            }
        } catch (err) {
            console.error('Wallet QR verification error:', err);
            Alert.alert('Verification Pending', 'Payment received. Balance will update shortly.');
        } finally {
            setProcessing(false);
        }
    };

    if (loading) {
        return (
            <SafeAreaView style={styles.centerContainer} edges={['top', 'left', 'right']}>
                <StatusBar style="dark" />
                <ActivityIndicator size="large" color={ORG_CONFIG.colors.primary} />
                <Text style={styles.loadingText}>Loading Your Wallet...</Text>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }} edges={['top', 'left', 'right']}>
            <StatusBar style="dark" />
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.contentContainer}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => fetchWallet(true)} />}
                showsVerticalScrollIndicator={false}
            >
                {/* Top Navigation Bar */}
                <View style={styles.topBar}>
                    <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                        <Ionicons name="arrow-back" size={24} color="#1e293b" />
                    </TouchableOpacity>
                    <Text style={styles.topBarTitle}>My Wallet</Text>
                    <TouchableOpacity onPress={() => router.push('/(drawer)/refer')} style={styles.referBtn}>
                        <Ionicons name="gift-outline" size={18} color="#7c3aed" />
                        <Text style={styles.referBtnText}>Refer</Text>
                    </TouchableOpacity>
                </View>

            {/* Gradient Balance Card */}
            <View style={styles.balanceCard}>
                <View style={styles.balanceHeaderRow}>
                    <View style={styles.badgeRow}>
                        <Ionicons name="shield-checkmark" size={16} color="#34d399" />
                        <Text style={styles.badgeText}>Mahesh IES Closed-Loop Wallet</Text>
                    </View>
                    <View style={styles.activePill}>
                        <Text style={styles.activePillText}>Active</Text>
                    </View>
                </View>

                <View style={styles.totalBalanceWrapper}>
                    <Text style={styles.totalBalanceLabel}>Total Available Balance</Text>
                    <Text style={styles.totalBalanceAmount}>
                        ₹{(walletData?.totalBalance ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </Text>
                </View>

                {/* Sub Ledgers */}
                <View style={styles.subLedgersRow}>
                    <View style={styles.subLedgerBox}>
                        <View style={styles.subLedgerTitleRow}>
                            <Ionicons name="card-outline" size={14} color="#93c5fd" />
                            <Text style={styles.subLedgerTitle}>Deposit Cash</Text>
                        </View>
                        <Text style={styles.subLedgerAmount}>
                            ₹{(walletData?.depositBalance ?? 0).toFixed(2)}
                        </Text>
                        <Text style={styles.subLedgerNote}>100% usable on tests</Text>
                    </View>

                    <View style={styles.subLedgerBox}>
                        <View style={styles.subLedgerTitleRow}>
                            <Ionicons name="sparkles" size={14} color="#fcd34d" />
                            <Text style={[styles.subLedgerTitle, { color: '#fcd34d' }]}>Reward Coins</Text>
                        </View>
                        <Text style={[styles.subLedgerAmount, { color: '#fcd34d' }]}>
                            ₹{(walletData?.rewardBalance ?? 0).toFixed(2)}
                        </Text>
                        <Text style={styles.subLedgerNote}>From referrals & cashback</Text>
                    </View>
                </View>

                <View style={styles.balanceFooter}>
                    <Ionicons name="flash-outline" size={14} color="#94a3b8" />
                    <Text style={styles.balanceFooterText}>Instant 1-click test checkout enabled</Text>
                </View>
            </View>

            {/* Self-Recharge Section */}
            <View style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                    <Ionicons name="flash" size={18} color="#f59e0b" />
                    <Text style={styles.sectionTitle}>Recharge Wallet</Text>
                    {currentBonus > 0 && (
                        <View style={styles.bonusTag}>
                            <Text style={styles.bonusTagText}>+₹{currentBonus} Bonus</Text>
                        </View>
                    )}
                </View>
                <Text style={styles.sectionSubtitle}>Select quick top-up or enter custom amount</Text>

                {/* Quick Offers Grid */}
                <View style={styles.offersGrid}>
                    {rechargeOffers.map((offer) => {
                        const isSelected = selectedOffer === offer.amount && customAmount === String(offer.amount);
                        return (
                            <TouchableOpacity
                                key={offer.amount}
                                onPress={() => handleSelectOffer(offer.amount)}
                                style={[styles.offerCard, isSelected && styles.offerCardSelected]}
                            >
                                {offer.popular && (
                                    <View style={styles.popularBadge}>
                                        <Text style={styles.popularBadgeText}>POPULAR</Text>
                                    </View>
                                )}
                                <Text style={styles.offerAmountText}>₹{offer.amount}</Text>
                                <Text style={styles.offerLabelText}>{offer.label}</Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {/* Custom Amount Input */}
                <Text style={styles.inputLabel}>OR ENTER CUSTOM AMOUNT (₹)</Text>
                <View style={styles.inputWrapper}>
                    <Text style={styles.rupeePrefix}>₹</Text>
                    <TextInput
                        keyboardType="numeric"
                        value={customAmount}
                        onChangeText={(txt) => {
                            setCustomAmount(txt);
                            setSelectedOffer(null);
                        }}
                        placeholder="Min ₹50"
                        placeholderTextColor="#94a3b8"
                        style={styles.textInput}
                    />
                </View>

                {/* Top-Up Breakdown */}
                <View style={styles.breakdownBox}>
                    <View style={styles.breakdownRow}>
                        <Text style={styles.breakdownLabel}>Recharge Amount:</Text>
                        <Text style={styles.breakdownVal}>₹{Number(customAmount) || 0}</Text>
                    </View>
                    <View style={styles.breakdownRow}>
                        <Text style={[styles.breakdownLabel, { color: '#059669' }]}>Promotional Bonus:</Text>
                        <Text style={[styles.breakdownVal, { color: '#059669' }]}>+₹{currentBonus}</Text>
                    </View>
                    <View style={[styles.breakdownRow, styles.breakdownTotal]}>
                        <Text style={styles.breakdownTotalLabel}>Total Credited:</Text>
                        <Text style={styles.breakdownTotalVal}>₹{(Number(customAmount) || 0) + currentBonus}</Text>
                    </View>
                </View>

                <TouchableOpacity
                    onPress={handleRecharge}
                    disabled={processing || Number(customAmount) < 50}
                    style={[styles.rechargeBtn, (processing || Number(customAmount) < 50) && styles.btnDisabled]}
                >
                    {processing ? (
                        <ActivityIndicator color="#fff" size="small" />
                    ) : (
                        <>
                            <Ionicons name="wallet-outline" size={18} color="#fff" />
                            <Text style={styles.rechargeBtnText}>Recharge ₹{customAmount || 0} via UPI / Card</Text>
                        </>
                    )}
                </TouchableOpacity>
                <TouchableOpacity
                    onPress={handleOpenRechargeQr}
                    disabled={processing || qrLoading || Number(customAmount) < 50}
                    style={styles.qrBtn}
                >
                    {qrLoading ? (
                        <ActivityIndicator color="#2563eb" size="small" />
                    ) : (
                        <>
                            <Ionicons name="qr-code-outline" size={17} color="#2563eb" />
                            <Text style={styles.qrBtnText}>Scan QR to Pay (Father / Mother Phone)</Text>
                        </>
                    )}
                </TouchableOpacity>

                <RazorpayQrModal
                    visible={qrModalVisible}
                    onClose={() => setQrModalVisible(false)}
                    orderData={qrOrderData}
                    onSuccess={handleWalletQrSuccess}
                    onUtrSubmit={handleUtrWallet}
                    onError={(msg) => {
                        setQrModalVisible(false);
                        Alert.alert('Payment Incomplete', msg || 'QR payment was not completed');
                    }}
                />
            </View>

            {/* Refer & Earn Promo Banner */}
            <TouchableOpacity
                onPress={() => router.push('/(drawer)/refer')}
                style={styles.referBanner}
            >
                <View style={styles.referBannerLeft}>
                    <View style={styles.giftIconWrap}>
                        <Ionicons name="gift" size={24} color="#f59e0b" />
                    </View>
                    <View style={styles.referBannerTextWrap}>
                        <Text style={styles.referBannerTitle}>Refer Friends & Earn ₹100</Text>
                        <Text style={styles.referBannerSubtitle}>Invite classmates and receive instant wallet cash</Text>
                    </View>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#a5b4fc" />
            </TouchableOpacity>

            {/* Passbook / Transactions List */}
            <View style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                    <Ionicons name="time-outline" size={18} color="#64748b" />
                    <Text style={styles.sectionTitle}>Transaction History</Text>
                </View>
                <Text style={styles.sectionSubtitle}>Passbook record of all credits, rewards and purchases</Text>

                <View style={styles.transactionsList}>
                    {(!walletData?.transactions || walletData.transactions.length === 0) ? (
                        <View style={styles.emptyTransactions}>
                            <Ionicons name="receipt-outline" size={32} color="#cbd5e1" />
                            <Text style={styles.emptyTitle}>No transactions yet</Text>
                            <Text style={styles.emptySubtitle}>Recharge your wallet or refer friends to see transactions</Text>
                        </View>
                    ) : (
                        walletData.transactions.map((tx) => {
                            const isCredit = tx.type === 'CREDIT';
                            return (
                                <View key={tx.id} style={styles.txRow}>
                                    <View style={[styles.txIconWrap, isCredit ? styles.creditIcon : styles.debitIcon]}>
                                        <Ionicons
                                            name={isCredit ? 'arrow-down' : 'arrow-up'}
                                            size={18}
                                            color={isCredit ? '#059669' : '#e11d48'}
                                        />
                                    </View>
                                    <View style={styles.txDetails}>
                                        <Text style={styles.txDesc} numberOfLines={1}>{tx.description}</Text>
                                        <Text style={styles.txDate}>
                                            {new Date(tx.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} • {tx.balanceType}
                                        </Text>
                                    </View>
                                    <View style={styles.txRight}>
                                        <Text style={[styles.txAmount, isCredit ? styles.creditAmount : styles.debitAmount]}>
                                            {isCredit ? '+' : '-'}₹{tx.amount.toFixed(2)}
                                        </Text>
                                        <Text style={styles.txBalanceAfter}>Bal: ₹{tx.balanceAfter.toFixed(2)}</Text>
                                    </View>
                                </View>
                            );
                        })
                    )}
                </View>
            </View>
        </ScrollView>
    </SafeAreaView>
);
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f8fafc' },
    contentContainer: { padding: 16, paddingBottom: 40 },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' },
    loadingText: { marginTop: 12, fontSize: 14, color: '#64748b', fontWeight: '600' },
    topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, paddingTop: 4 },
    backBtn: { padding: 8, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
    topBarTitle: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
    referBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#f5f3ff', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: '#ddd6fe' },
    referBtnText: { fontSize: 12, fontWeight: '700', color: '#7c3aed' },
    balanceCard: { backgroundColor: '#0f172a', borderRadius: 24, padding: 20, marginBottom: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 10, elevation: 6 },
    balanceHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    badgeText: { fontSize: 11, fontWeight: '700', color: '#e2e8f0' },
    activePill: { backgroundColor: 'rgba(52, 211, 153, 0.2)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(52, 211, 153, 0.4)' },
    activePillText: { fontSize: 10, fontWeight: '800', color: '#34d399' },
    totalBalanceWrapper: { marginTop: 16 },
    totalBalanceLabel: { fontSize: 12, fontWeight: '600', color: '#94a3b8' },
    totalBalanceAmount: { fontSize: 36, fontWeight: '900', color: '#fff', marginTop: 4, letterSpacing: -0.5 },
    subLedgersRow: { flexDirection: 'row', gap: 10, marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: 'rgba(255, 255, 255, 0.1)' },
    subLedgerBox: { flex: 1, backgroundColor: 'rgba(255, 255, 255, 0.05)', borderRadius: 16, padding: 12, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.1)' },
    subLedgerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    subLedgerTitle: { fontSize: 11, fontWeight: '600', color: '#cbd5e1' },
    subLedgerAmount: { fontSize: 16, fontWeight: '800', color: '#fff', marginTop: 4 },
    subLedgerNote: { fontSize: 9, color: '#94a3b8', marginTop: 2 },
    balanceFooter: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 },
    balanceFooterText: { fontSize: 11, color: '#94a3b8' },
    sectionCard: { backgroundColor: '#fff', borderRadius: 24, padding: 18, marginBottom: 16, borderWidth: 1, borderColor: '#e2e8f0' },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
    sectionSubtitle: { fontSize: 11, color: '#64748b', marginTop: 2 },
    bonusTag: { marginLeft: 'auto', backgroundColor: '#fef3c7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12, borderWidth: 1, borderColor: '#fde68a' },
    bonusTagText: { fontSize: 11, fontWeight: '800', color: '#92400e' },
    offersGrid: { flexDirection: 'row', gap: 10, marginTop: 14, marginBottom: 16 },
    offerCard: { flex: 1, backgroundColor: '#f8fafc', borderRadius: 16, padding: 12, alignItems: 'center', borderWidth: 1.5, borderColor: '#e2e8f0' },
    offerCardSelected: { borderColor: '#2563eb', backgroundColor: '#eff6ff' },
    popularBadge: { position: 'absolute', top: -8, backgroundColor: '#2563eb', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8 },
    popularBadgeText: { fontSize: 8, fontWeight: '800', color: '#fff' },
    offerAmountText: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
    offerLabelText: { fontSize: 10, fontWeight: '700', color: '#059669', marginTop: 2 },
    inputLabel: { fontSize: 10, fontWeight: '800', color: '#64748b', letterSpacing: 0.5, marginBottom: 6 },
    inputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f8fafc', borderRadius: 16, borderWidth: 1, borderColor: '#cbd5e1', paddingHorizontal: 14 },
    rupeePrefix: { fontSize: 18, fontWeight: '700', color: '#64748b', marginRight: 6 },
    textInput: { flex: 1, height: 48, fontSize: 16, fontWeight: '700', color: '#0f172a' },
    breakdownBox: { backgroundColor: '#f8fafc', borderRadius: 14, padding: 12, marginTop: 12, borderWidth: 1, borderColor: '#e2e8f0', gap: 4 },
    breakdownRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    breakdownLabel: { fontSize: 11, color: '#64748b' },
    breakdownVal: { fontSize: 12, fontWeight: '700', color: '#0f172a' },
    breakdownTotal: { borderTopWidth: 1, borderTopColor: '#e2e8f0', paddingTop: 6, marginTop: 4 },
    breakdownTotalLabel: { fontSize: 12, fontWeight: '800', color: '#0f172a' },
    breakdownTotalVal: { fontSize: 15, fontWeight: '900', color: '#2563eb' },
    rechargeBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#2563eb', borderRadius: 16, height: 50, marginTop: 14, shadowColor: '#2563eb', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 8, elevation: 4 },
    rechargeBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
    btnDisabled: { opacity: 0.5 },
    referBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#312e81', borderRadius: 20, padding: 16, marginBottom: 16 },
    referBannerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
    giftIconWrap: { width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(255, 255, 255, 0.1)', justifyContent: 'center', alignItems: 'center' },
    referBannerTextWrap: { flex: 1 },
    referBannerTitle: { fontSize: 14, fontWeight: '800', color: '#fff' },
    referBannerSubtitle: { fontSize: 11, color: '#c7d2fe', marginTop: 2 },
    transactionsList: { marginTop: 12 },
    txRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
    txIconWrap: { width: 36, height: 36, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginRight: 10 },
    creditIcon: { backgroundColor: '#ecfdf5' },
    debitIcon: { backgroundColor: '#fff1f2' },
    txDetails: { flex: 1 },
    txDesc: { fontSize: 12, fontWeight: '700', color: '#0f172a' },
    txDate: { fontSize: 10, color: '#94a3b8', marginTop: 2 },
    txRight: { alignItems: 'flex-end' },
    txAmount: { fontSize: 13, fontWeight: '800' },
    creditAmount: { color: '#059669' },
    debitAmount: { color: '#0f172a' },
    txBalanceAfter: { fontSize: 9, color: '#94a3b8', marginTop: 1 },
    emptyTransactions: { alignItems: 'center', paddingVertical: 24 },
    emptyTitle: { fontSize: 13, fontWeight: '700', color: '#64748b', marginTop: 6 },
    emptySubtitle: { fontSize: 11, color: '#94a3b8', marginTop: 2 },
    qrBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#eff6ff', height: 46, borderRadius: 14, borderWidth: 1, borderColor: '#bfdbfe', marginTop: 8 },
    qrBtnText: { color: '#1d4ed8', fontSize: 13, fontWeight: '800' }
});
