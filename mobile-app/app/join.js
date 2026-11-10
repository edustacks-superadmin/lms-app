import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ActivityIndicator,
    ScrollView,
    Image,
    Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { ORG_CONFIG, getApiUrl } from '../config/organization';

export default function JoinScreen() {
    const params = useLocalSearchParams();
    const router = useRouter();

    const referralCode = (params.ref || params.code || '').toString().trim().toUpperCase();

    const [checking, setChecking] = useState(true);
    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [userEmail, setUserEmail] = useState('');
    const [autoApplying, setAutoApplying] = useState(false);
    const [statusMsg, setStatusMsg] = useState(null);

    useEffect(() => {
        let isMounted = true;

        async function init() {
            try {
                if (referralCode) {
                    await AsyncStorage.setItem('pending_referral_code', referralCode);
                }

                const { data: { session } } = await supabase.auth.getSession();

                if (!isMounted) return;

                if (session?.user) {
                    setIsLoggedIn(true);
                    setUserEmail(session.user.email || '');

                    // Auto-apply referral code if user already has an active session
                    if (referralCode) {
                        setAutoApplying(true);
                        try {
                            const res = await fetch(getApiUrl('/api/student/referral'), {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    referralCode,
                                    userId: session.user.id,
                                    email: session.user.email
                                })
                            });
                            const data = await res.json();
                            if (isMounted) {
                                if (data.success) {
                                    setStatusMsg('🎉 Invite code successfully applied to your account!');
                                    await AsyncStorage.removeItem('pending_referral_code');
                                } else {
                                    setStatusMsg(data.error || 'Invite code received.');
                                }
                            }
                        } catch (e) {
                            if (isMounted) setStatusMsg('Invite code recorded.');
                        } finally {
                            if (isMounted) setAutoApplying(false);
                        }
                    }
                }
            } catch (err) {
                console.warn('Error in JoinScreen init:', err);
            } finally {
                if (isMounted) setChecking(false);
            }
        }

        init();

        return () => {
            isMounted = false;
        };
    }, [referralCode]);

    if (checking) {
        return (
            <SafeAreaView style={styles.loadingContainer} edges={['top', 'left', 'right']}>
                <StatusBar style="dark" />
                <ActivityIndicator size="large" color="#4f46e5" />
                <Text style={styles.loadingText}>Connecting your invitation...</Text>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            <StatusBar style="dark" />
            <ScrollView
                style={styles.scrollView}
                contentContainerStyle={styles.contentContainer}
                showsVerticalScrollIndicator={false}
            >
                {/* Header Logo */}
                <View style={styles.header}>
                    <View style={styles.logoWrap}>
                        <Image
                            source={{ uri: ORG_CONFIG.logoUrl }}
                            style={styles.logoImage}
                            resizeMode="contain"
                        />
                    </View>
                    <Text style={styles.academyName}>{ORG_CONFIG.name}</Text>
                    <Text style={styles.tagline}>No. 1 Academy for Civil Engineering & State PSCs</Text>
                </View>

                {/* Hero Invitation Card */}
                <View style={styles.heroCard}>
                    <View style={styles.badgeRow}>
                        <Ionicons name="sparkles" size={15} color="#fcd34d" />
                        <Text style={styles.badgeText}>EXCLUSIVE STUDENT INVITATION</Text>
                    </View>

                    <Text style={styles.heroTitle}>You're Invited by a Classmate!</Text>
                    <Text style={styles.heroSubtitle}>
                        Join thousands of students preparing for TNPSC AE/JDO, APPSC AEE, and GATE Civil with top faculty.
                    </Text>

                    {/* Invite Code Highlight Box */}
                    <View style={styles.codeBox}>
                        <View>
                            <Text style={styles.codeLabel}>INVITE DISCOUNT CODE</Text>
                            <Text style={styles.codeValue}>{referralCode || 'STUDENTBONUS'}</Text>
                        </View>
                        <View style={styles.perkPill}>
                            <Ionicons name="gift-outline" size={14} color="#10b981" />
                            <Text style={styles.perkText}>₹50 Welcome OFF</Text>
                        </View>
                    </View>

                    {/* Benefits List */}
                    <View style={styles.perksList}>
                        <View style={styles.perkRow}>
                            <Ionicons name="checkmark-circle" size={18} color="#34d399" />
                            <Text style={styles.perkRowText}>₹50 Instant Discount on your first Test Series</Text>
                        </View>
                        <View style={styles.perkRow}>
                            <Ionicons name="checkmark-circle" size={18} color="#34d399" />
                            <Text style={styles.perkRowText}>Daily Free MCQs with Bilingual Explanations</Text>
                        </View>
                        <View style={styles.perkRow}>
                            <Ionicons name="checkmark-circle" size={18} color="#34d399" />
                            <Text style={styles.perkRowText}>In-app Self Wallet for 1-Click test enrolments</Text>
                        </View>
                    </View>
                </View>

                {/* Status Message (if auto-applied) */}
                {statusMsg && (
                    <View style={styles.statusBox}>
                        <Ionicons name="information-circle" size={18} color="#2563eb" />
                        <Text style={styles.statusText}>{statusMsg}</Text>
                    </View>
                )}

                {/* Action Buttons */}
                {isLoggedIn ? (
                    <View style={styles.actionsContainer}>
                        <Text style={styles.sessionNotice}>
                            Signed in as <Text style={{ fontWeight: '700' }}>{userEmail}</Text>
                        </Text>

                        <TouchableOpacity
                            style={styles.primaryBtn}
                            onPress={() => router.replace('/(drawer)/refer')}
                        >
                            <Ionicons name="gift-outline" size={20} color="#fff" />
                            <Text style={styles.primaryBtnText}>View Refer & Earn / Wallet</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.secondaryBtn}
                            onPress={() => router.replace('/(drawer)/home')}
                        >
                            <Text style={styles.secondaryBtnText}>Go to Home Dashboard</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    <View style={styles.actionsContainer}>
                        <TouchableOpacity
                            style={styles.primaryBtn}
                            onPress={() => router.push({ pathname: '/signup', params: { ref: referralCode } })}
                        >
                            <Ionicons name="person-add-outline" size={20} color="#fff" />
                            <Text style={styles.primaryBtnText}>Claim Discount & Sign Up</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.secondaryBtn}
                            onPress={() => router.push('/')}
                        >
                            <Text style={styles.secondaryBtnText}>Already have an account? Log In</Text>
                        </TouchableOpacity>
                    </View>
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f8fafc'
    },
    loadingContainer: {
        flex: 1,
        backgroundColor: '#f8fafc',
        justifyContent: 'center',
        alignItems: 'center'
    },
    loadingText: {
        marginTop: 14,
        fontSize: 14,
        fontWeight: '600',
        color: '#64748b'
    },
    scrollView: {
        flex: 1
    },
    contentContainer: {
        padding: 20,
        paddingBottom: 40
    },
    header: {
        alignItems: 'center',
        marginBottom: 20,
        marginTop: 10
    },
    logoWrap: {
        width: 64,
        height: 64,
        borderRadius: 18,
        backgroundColor: '#fff',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
        elevation: 3,
        marginBottom: 10
    },
    logoImage: {
        width: 50,
        height: 50,
        borderRadius: 12
    },
    academyName: {
        fontSize: 20,
        fontWeight: '900',
        color: '#0f172a'
    },
    tagline: {
        fontSize: 12,
        color: '#64748b',
        fontWeight: '500',
        marginTop: 2,
        textAlign: 'center'
    },
    heroCard: {
        backgroundColor: '#1e1b4b',
        borderRadius: 24,
        padding: 22,
        marginBottom: 16,
        shadowColor: '#312e81',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.3,
        shadowRadius: 14,
        elevation: 8
    },
    badgeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 8
    },
    badgeText: {
        fontSize: 10,
        fontWeight: '800',
        color: '#fcd34d',
        letterSpacing: 0.6
    },
    heroTitle: {
        fontSize: 22,
        fontWeight: '900',
        color: '#ffffff',
        lineHeight: 28
    },
    heroSubtitle: {
        fontSize: 13,
        color: '#c7d2fe',
        marginTop: 6,
        lineHeight: 18
    },
    codeBox: {
        backgroundColor: 'rgba(255, 255, 255, 0.12)',
        borderRadius: 16,
        padding: 14,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 16,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.2)'
    },
    codeLabel: {
        fontSize: 9,
        fontWeight: '800',
        color: '#a5b4fc',
        letterSpacing: 0.6
    },
    codeValue: {
        fontSize: 22,
        fontWeight: '900',
        color: '#fcd34d',
        letterSpacing: 1.5,
        marginTop: 2
    },
    perkPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: 'rgba(16, 185, 129, 0.2)',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.35)'
    },
    perkText: {
        fontSize: 11,
        fontWeight: '800',
        color: '#6ee7b7'
    },
    perksList: {
        marginTop: 18,
        gap: 10,
        paddingTop: 14,
        borderTopWidth: 1,
        borderTopColor: 'rgba(255, 255, 255, 0.1)'
    },
    perkRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8
    },
    perkRowText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#e0e7ff',
        flex: 1
    },
    statusBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#eff6ff',
        borderRadius: 14,
        padding: 12,
        borderWidth: 1,
        borderColor: '#bfdbfe',
        marginBottom: 16
    },
    statusText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1d4ed8',
        flex: 1
    },
    actionsContainer: {
        gap: 12,
        marginTop: 8
    },
    sessionNotice: {
        fontSize: 12,
        color: '#64748b',
        textAlign: 'center',
        marginBottom: 4
    },
    primaryBtn: {
        backgroundColor: '#2563eb',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        height: 52,
        borderRadius: 16,
        shadowColor: '#2563eb',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
        elevation: 4
    },
    primaryBtnText: {
        fontSize: 15,
        fontWeight: '800',
        color: '#ffffff'
    },
    secondaryBtn: {
        backgroundColor: '#ffffff',
        alignItems: 'center',
        justifyContent: 'center',
        height: 50,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#cbd5e1'
    },
    secondaryBtnText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#334155'
    }
});
