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
    Share,
    Linking,
    RefreshControl,
    Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { ORG_CONFIG, getApiUrl } from '../../config/organization';

export default function ReferScreen() {
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [referralData, setReferralData] = useState(null);
    const [friendCode, setFriendCode] = useState('');
    const [applying, setApplying] = useState(false);
    const [copied, setCopied] = useState(false);
    const [currentUser, setCurrentUser] = useState(null);
    const [currentMember, setCurrentMember] = useState(null);

    const fetchReferral = async (isRefresh = false) => {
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

            const res = await fetch(getApiUrl(`/api/student/referral?memberId=${member.id}&email=${encodeURIComponent(user.email || '')}`));
            const data = await res.json();

            if (data.success) {
                setReferralData(data);
            } else {
                Alert.alert('Referral Error', data.error || 'Failed to load referral data');
            }
        } catch (err) {
            console.error('Referral fetch error:', err);
            Alert.alert('Error', err.message || 'Could not fetch referral details');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        fetchReferral();
    }, []);

    const handleShareWhatsApp = async () => {
        if (!referralData) return;
        const publicUrl = ORG_CONFIG.webUrl || 'https://maheshiesacademy.edustacks.co.in';
        let shareUrl = referralData.shareUrl;
        if (!shareUrl || shareUrl.includes('localhost') || shareUrl.includes('127.0.0.1')) {
            shareUrl = `${publicUrl}/join?ref=${referralData.referralCode}`;
        }

        let msg = referralData.shareMessage || `🎯 Join Mahesh IES Academy with my invite code *${referralData.referralCode}* and get special discounts on Civil Engineering / APPSC / TSPSC test series and courses!\n\nRegister here: ${shareUrl}`;
        if (msg.includes('localhost') || msg.includes('127.0.0.1')) {
            msg = msg.replace(/https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/gi, publicUrl);
        }

        const url = `whatsapp://send?text=${encodeURIComponent(msg)}`;

        try {
            const supported = await Linking.canOpenURL(url);
            if (supported) {
                await Linking.openURL(url);
            } else {
                // Fallback to native share
                await Share.share({ message: msg });
            }
        } catch (err) {
            await Share.share({ message: msg });
        }
    };

    const handleNativeShare = async () => {
        if (!referralData) return;
        const publicUrl = ORG_CONFIG.webUrl || 'https://maheshiesacademy.edustacks.co.in';
        let shareUrl = referralData.shareUrl;
        if (!shareUrl || shareUrl.includes('localhost') || shareUrl.includes('127.0.0.1')) {
            shareUrl = `${publicUrl}/join?ref=${referralData.referralCode}`;
        }

        let msg = referralData.shareMessage || `🎯 Join Mahesh IES Academy with my invite code *${referralData.referralCode}* and get special discounts on Civil Engineering / APPSC / TSPSC test series and courses!\n\nRegister here: ${shareUrl}`;
        if (msg.includes('localhost') || msg.includes('127.0.0.1')) {
            msg = msg.replace(/https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/gi, publicUrl);
        }

        try {
            await Share.share({
                message: msg,
                url: shareUrl,
                title: 'Invite Friends to Mahesh IES Academy'
            });
        } catch (err) {
            console.error('Share error:', err);
        }
    };

    const handleApplyCode = async () => {
        if (!friendCode.trim()) {
            Alert.alert('Input Error', 'Please enter a referral code');
            return;
        }

        setApplying(true);
        try {
            const res = await fetch(getApiUrl('/api/student/referral'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    referralCode: friendCode.trim().toUpperCase(),
                    memberId: currentMember?.id,
                    email: currentUser?.email,
                    userId: currentUser?.id
                })
            });

            const data = await res.json();
            if (data.success) {
                Alert.alert('Success! 🎉', data.message || 'Referral code applied successfully');
                setFriendCode('');
                fetchReferral(true);
            } else {
                Alert.alert('Could Not Apply Code', data.error || 'Invalid or expired code');
            }
        } catch (err) {
            Alert.alert('Error', err.message || 'Network error while applying code');
        } finally {
            setApplying(false);
        }
    };

    const stats = referralData?.stats || {
        totalInvites: 0,
        successfulReferrals: 0,
        totalEarned: 0,
        currentTier: 'BRONZE'
    };

    const tierTargets = { BRONZE: 5, SILVER: 10, GOLD: 25, AMBASSADOR: 50 };
    const currentTarget = tierTargets[stats.currentTier] || 5;
    const progressPercent = Math.min(Math.round((stats.successfulReferrals / currentTarget) * 100), 100);

    if (loading) {
        return (
            <SafeAreaView style={styles.centerContainer} edges={['top', 'left', 'right']}>
                <StatusBar style="dark" />
                <ActivityIndicator size="large" color="#7c3aed" />
                <Text style={styles.loadingText}>Loading Referral Program...</Text>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }} edges={['top', 'left', 'right']}>
            <StatusBar style="dark" />
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.contentContainer}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => fetchReferral(true)} />}
                showsVerticalScrollIndicator={false}
            >
                {/* Top Navigation */}
                <View style={styles.topBar}>
                    <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                        <Ionicons name="arrow-back" size={24} color="#1e293b" />
                    </TouchableOpacity>
                    <Text style={styles.topBarTitle}>Refer & Earn</Text>
                    <TouchableOpacity onPress={() => router.push('/(drawer)/wallet')} style={styles.walletBtn}>
                        <Ionicons name="wallet-outline" size={18} color="#2563eb" />
                        <Text style={styles.walletBtnText}>Wallet</Text>
                    </TouchableOpacity>
                </View>

            {/* Hero Invite Card */}
            <View style={styles.heroCard}>
                <View style={styles.badgeRow}>
                    <Ionicons name="sparkles" size={16} color="#fcd34d" />
                    <Text style={styles.badgeText}>UNLIMITED STUDENT REFERRAL PROGRAM</Text>
                </View>

                <Text style={styles.heroHeading}>Give ₹50 Discount,</Text>
                <Text style={styles.heroHeadingAccent}>Get ₹100 Wallet Cash</Text>
                <Text style={styles.heroSubtext}>
                    When your classmate signs up with your code and enrolls in any test series or course (≥ ₹199), you receive ₹100 instant wallet cash!
                </Text>

                {/* Referral Code Box */}
                <View style={styles.codeBox}>
                    <View>
                        <Text style={styles.codeLabel}>YOUR EXCLUSIVE INVITE CODE</Text>
                        <Text style={styles.codeValue}>{referralData?.referralCode || 'IES---'}</Text>
                    </View>
                    <TouchableOpacity onPress={handleNativeShare} style={styles.copyBtn}>
                        <Ionicons name="share-social-outline" size={20} color="#fff" />
                    </TouchableOpacity>
                </View>

                {/* Share Buttons */}
                <View style={styles.shareButtonsRow}>
                    <TouchableOpacity onPress={handleShareWhatsApp} style={styles.whatsappBtn}>
                        <Ionicons name="logo-whatsapp" size={20} color="#fff" />
                        <Text style={styles.shareBtnText}>WhatsApp</Text>
                    </TouchableOpacity>

                    <TouchableOpacity onPress={handleNativeShare} style={styles.otherShareBtn}>
                        <Ionicons name="paper-plane-outline" size={18} color="#0f172a" />
                        <Text style={[styles.shareBtnText, { color: '#0f172a' }]}>Share Link</Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* 3 Stats Counters */}
            <View style={styles.statsRow}>
                <View style={styles.statCard}>
                    <Ionicons name="people-outline" size={20} color="#7c3aed" />
                    <Text style={styles.statNum}>{stats.totalInvites}</Text>
                    <Text style={styles.statLabel}>Invited</Text>
                </View>

                <View style={styles.statCard}>
                    <Ionicons name="checkmark-done-circle-outline" size={20} color="#059669" />
                    <Text style={[styles.statNum, { color: '#059669' }]}>{stats.successfulReferrals}</Text>
                    <Text style={styles.statLabel}>Enrolled</Text>
                </View>

                <View style={styles.statCard}>
                    <Ionicons name="cash-outline" size={20} color="#d97706" />
                    <Text style={[styles.statNum, { color: '#d97706' }]}>₹{stats.totalEarned.toFixed(0)}</Text>
                    <Text style={styles.statLabel}>Earned</Text>
                </View>
            </View>

            {/* Ambassador Tier Status */}
            <View style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                    <Ionicons name="trophy" size={18} color="#f59e0b" />
                    <Text style={styles.sectionTitle}>Referral Tier: </Text>
                    <Text style={[styles.sectionTitle, { color: '#7c3aed' }]}>{stats.currentTier}</Text>
                    <View style={styles.tierPill}>
                        <Text style={styles.tierPillText}>{stats.successfulReferrals}/{currentTarget}</Text>
                    </View>
                </View>
                <Text style={styles.sectionSubtitle}>Invite friends to unlock milestone rewards</Text>

                <View style={styles.progressBarBg}>
                    <View style={[styles.progressBarFill, { width: `${progressPercent}%` }]} />
                </View>

                <View style={styles.tierGrid}>
                    <View style={[styles.tierCol, stats.currentTier === 'BRONZE' && styles.tierColActive]}>
                        <Text style={styles.tierName}>Bronze</Text>
                        <Text style={styles.tierReq}>1–4</Text>
                    </View>
                    <View style={[styles.tierCol, stats.currentTier === 'SILVER' && styles.tierColActive]}>
                        <Text style={styles.tierName}>Silver</Text>
                        <Text style={styles.tierReward}>Free Test</Text>
                    </View>
                    <View style={[styles.tierCol, stats.currentTier === 'GOLD' && styles.tierColActive]}>
                        <Text style={styles.tierName}>Gold</Text>
                        <Text style={styles.tierReward}>Mock Series</Text>
                    </View>
                    <View style={[styles.tierCol, stats.currentTier === 'AMBASSADOR' && styles.tierColActive]}>
                        <Text style={styles.tierName}>Ambassador</Text>
                        <Text style={styles.tierReward}>VIP Merch</Text>
                    </View>
                </View>
            </View>

            {/* Apply Friend's Code */}
            <View style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                    <Ionicons name="sparkles" size={18} color="#7c3aed" />
                    <Text style={styles.sectionTitle}>Have a Friend's Code?</Text>
                </View>
                <Text style={styles.sectionSubtitle}>Enter an invite code to unlock welcome discount</Text>

                <View style={styles.applyRow}>
                    <TextInput
                        value={friendCode}
                        onChangeText={setFriendCode}
                        placeholder="ENTER INVITE CODE"
                        placeholderTextColor="#94a3b8"
                        autoCapitalize="characters"
                        style={styles.applyInput}
                    />
                    <TouchableOpacity
                        onPress={handleApplyCode}
                        disabled={applying || !friendCode.trim()}
                        style={[styles.applyBtn, (applying || !friendCode.trim()) && styles.btnDisabled]}
                    >
                        {applying ? (
                            <ActivityIndicator color="#fff" size="small" />
                        ) : (
                            <Text style={styles.applyBtnText}>Apply</Text>
                        )}
                    </TouchableOpacity>
                </View>
            </View>

            {/* Referrals List */}
            <View style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                    <Ionicons name="list-outline" size={18} color="#64748b" />
                    <Text style={styles.sectionTitle}>Your Referrals</Text>
                </View>

                {(!referralData?.referrals || referralData.referrals.length === 0) ? (
                    <View style={styles.emptyWrap}>
                        <Ionicons name="share-social-outline" size={32} color="#cbd5e1" />
                        <Text style={styles.emptyTitle}>No referrals yet</Text>
                        <Text style={styles.emptySubtitle}>Share your code with friends to start earning wallet cash</Text>
                    </View>
                ) : (
                    referralData.referrals.map((item) => {
                        const isRewarded = item.status === 'REWARDED';
                        return (
                            <View key={item.id} style={styles.refRow}>
                                <View style={styles.avatar}>
                                    <Text style={styles.avatarText}>{item.refereeName?.charAt(0) || 'A'}</Text>
                                </View>
                                <View style={styles.refDetails}>
                                    <Text style={styles.refName}>{item.refereeName}</Text>
                                    <Text style={styles.refDate}>{new Date(item.createdAt).toLocaleDateString('en-IN')}</Text>
                                </View>
                                <View style={[styles.statusBadge, isRewarded ? styles.statusRewarded : styles.statusPending]}>
                                    <Text style={[styles.statusText, isRewarded ? styles.statusTextRewarded : styles.statusTextPending]}>
                                        {isRewarded ? '₹100 Earned' : 'Signed Up'}
                                    </Text>
                                </View>
                            </View>
                        );
                    })
                )}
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
    walletBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#eff6ff', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: '#bfdbfe' },
    walletBtnText: { fontSize: 12, fontWeight: '700', color: '#2563eb' },
    heroCard: { backgroundColor: '#312e81', borderRadius: 24, padding: 20, marginBottom: 16, shadowColor: '#312e81', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.25, shadowRadius: 12, elevation: 6 },
    badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
    badgeText: { fontSize: 9, fontWeight: '800', color: '#fcd34d', letterSpacing: 0.5 },
    heroHeading: { fontSize: 24, fontWeight: '900', color: '#fff' },
    heroHeadingAccent: { fontSize: 24, fontWeight: '900', color: '#fcd34d', marginTop: -2 },
    heroSubtext: { fontSize: 12, color: '#c7d2fe', marginTop: 8, lineHeight: 18 },
    codeBox: { backgroundColor: 'rgba(255, 255, 255, 0.1)', borderRadius: 16, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.15)' },
    codeLabel: { fontSize: 9, fontWeight: '800', color: '#a5b4fc', letterSpacing: 0.5 },
    codeValue: { fontSize: 22, fontWeight: '900', color: '#fff', letterSpacing: 1.5, marginTop: 2 },
    copyBtn: { padding: 10, borderRadius: 12, backgroundColor: 'rgba(255, 255, 255, 0.2)' },
    shareButtonsRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
    whatsappBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#059669', height: 46, borderRadius: 14 },
    otherShareBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#fff', height: 46, borderRadius: 14 },
    shareBtnText: { fontSize: 13, fontWeight: '800', color: '#fff' },
    statsRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
    statCard: { flex: 1, backgroundColor: '#fff', borderRadius: 18, padding: 14, alignItems: 'center', borderWidth: 1, borderColor: '#e2e8f0' },
    statNum: { fontSize: 20, fontWeight: '900', color: '#0f172a', marginTop: 4 },
    statLabel: { fontSize: 10, fontWeight: '700', color: '#64748b', marginTop: 2 },
    sectionCard: { backgroundColor: '#fff', borderRadius: 20, padding: 18, marginBottom: 16, borderWidth: 1, borderColor: '#e2e8f0' },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
    sectionSubtitle: { fontSize: 11, color: '#64748b', marginTop: 2, marginBottom: 12 },
    tierPill: { marginLeft: 'auto', backgroundColor: '#f3e8ff', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
    tierPillText: { fontSize: 11, fontWeight: '800', color: '#7c3aed' },
    progressBarBg: { height: 8, backgroundColor: '#f1f5f9', borderRadius: 6, overflow: 'hidden', marginVertical: 8 },
    progressBarFill: { height: 8, backgroundColor: '#7c3aed', borderRadius: 6 },
    tierGrid: { flexDirection: 'row', gap: 6, marginTop: 8 },
    tierCol: { flex: 1, backgroundColor: '#f8fafc', padding: 8, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: '#e2e8f0' },
    tierColActive: { borderColor: '#7c3aed', backgroundColor: '#f5f3ff' },
    tierName: { fontSize: 11, fontWeight: '800', color: '#0f172a' },
    tierReq: { fontSize: 9, color: '#64748b', marginTop: 2 },
    tierReward: { fontSize: 9, fontWeight: '700', color: '#059669', marginTop: 2 },
    applyRow: { flexDirection: 'row', gap: 8 },
    applyInput: { flex: 1, height: 46, backgroundColor: '#f8fafc', borderRadius: 14, borderWidth: 1, borderColor: '#cbd5e1', paddingHorizontal: 12, fontSize: 14, fontWeight: '700', color: '#0f172a' },
    applyBtn: { backgroundColor: '#7c3aed', paddingHorizontal: 18, height: 46, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
    applyBtnText: { color: '#fff', fontSize: 13, fontWeight: '800' },
    btnDisabled: { opacity: 0.5 },
    emptyWrap: { alignItems: 'center', paddingVertical: 20 },
    emptyTitle: { fontSize: 13, fontWeight: '700', color: '#64748b', marginTop: 6 },
    emptySubtitle: { fontSize: 11, color: '#94a3b8', marginTop: 2, textAlign: 'center' },
    refRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
    avatar: { width: 34, height: 34, borderRadius: 12, backgroundColor: '#f3e8ff', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
    avatarText: { fontSize: 14, fontWeight: '800', color: '#7c3aed' },
    refDetails: { flex: 1 },
    refName: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
    refDate: { fontSize: 10, color: '#94a3b8', marginTop: 1 },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
    statusRewarded: { backgroundColor: '#ecfdf5' },
    statusPending: { backgroundColor: '#fffbeb' },
    statusText: { fontSize: 10, fontWeight: '800' },
    statusTextRewarded: { color: '#059669' },
    statusTextPending: { color: '#d97706' }
});
