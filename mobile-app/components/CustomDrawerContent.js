import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet, Share, Platform, Linking, Alert, Switch } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DrawerContentScrollView, DrawerItem, useDrawerStatus } from '@react-navigation/drawer';
import { CommonActions } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { supabase } from '../lib/supabase';
import { cartService } from '../lib/cartService';
import { useIsFocused } from '@react-navigation/native';
import Constants from 'expo-constants';
import * as StoreReview from 'expo-store-review';
import { fetchAppConfig, isFeatureEnabled, getAppVersion } from '../lib/configService';
import { useTheme } from '../context/ThemeContext';
import { clearAllOfflineLectures, listOfflineLectures } from '../utils/offlineSlidesStorage';

export default function CustomDrawerContent(props) {
    const { isDark, themeMode, toggleNightMode, resetToSystemTheme, colors } = useTheme();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const isFocused = useIsFocused();
    const drawerStatus = useDrawerStatus();
    const [appConfig, setAppConfig] = useState(null);
    const [cartCount, setCartCount] = useState(0);

    useEffect(() => {
        const loadConfig = async () => {
            const config = await fetchAppConfig();
            setAppConfig(config);
        };
        loadConfig();
    }, []);

    // Real-time cart synchronization
    useEffect(() => {
        // Fetch current count on mount
        cartService.getCart().then(cart => setCartCount(cart.count || 0));

        // Subscribe to live cart changes (add/remove anywhere in app)
        const unsubscribe = cartService.subscribeCart(count => {
            setCartCount(count);
        });

        return unsubscribe;
    }, []);

    // Re-verify immediately when drawer is slid open
    useEffect(() => {
        if (drawerStatus === 'open') {
            cartService.getCart().then(cart => setCartCount(cart.count || 0));
        }
    }, [drawerStatus]);

    const handleRateUs = async () => {
        try {
            console.log('[Drawer] Rate Us clicked');
            const storeUrl = appConfig?.version?.storeUrl || 'https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile';
            console.log('[Drawer] Opening store URL:', storeUrl);
            await Linking.openURL(storeUrl);
        } catch (error) {
            console.error('[Drawer] Rate Us Error:', error);
        }
    };

    const handleShare = async () => {
        try {
            const storeUrl = appConfig?.version?.storeUrl || 'https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile';
            const appName = appConfig?.appName || 'Mahesh IES Academy';
            const message = `Check out ${appName} App for competitive exam preparation!\n\nDownload here: ${storeUrl}`;

            await Share.share({
                message: message,
                url: storeUrl,
                title: appName
            });
        } catch (error) {
            console.error('Share Error:', error);
        }
    };

    const performLogout = async () => {
        try {
            console.log('Logging out from drawer...');
            props.navigation.closeDrawer();
            try {
                await clearAllOfflineLectures();
                await AsyncStorage.multiRemove([
                    'app_active_session_id',
                    '@dashboard_cache_v2',
                    'app_logged_in_member_id',
                    'ebooklet_active_member_id'
                ]);
            } catch (_) {}
            await supabase.auth.signOut();
            try { router.dismissAll(); } catch (_) {}
            router.replace('/');
        } catch (err) {
            console.error('Unexpected logout error:', err);
        }
    };

    const handleLogout = async () => {
        let offlineCount = 0;
        try {
            const mid = await AsyncStorage.getItem('app_logged_in_member_id');
            const list = await listOfflineLectures(mid || null);
            offlineCount = list.length;
        } catch (_) {}

        Alert.alert(
            'Logout',
            offlineCount > 0
                ? `Logging out will delete your ${offlineCount} offline downloaded lecture${offlineCount === 1 ? '' : 's'} from this device. Are you sure you want to continue?`
                : 'Are you sure you want to logout?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: offlineCount > 0 ? 'Logout & Delete' : 'Logout',
                    style: 'destructive',
                    onPress: performLogout,
                },
            ]
        );
    };

    const handleDeleteAccount = () => {
        Alert.alert(
            'Delete Account',
            'Are you sure you want to permanently delete your account? All your personal information, exam history, and learning progress will be permanently removed. This action cannot be undone.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete Permanently',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            props.navigation.closeDrawer();
                            const { data: { session } } = await supabase.auth.getSession();
                            const token = session?.access_token;
                            const email = session?.user?.email;

                            await fetch('https://maheshiesacademy.edustacks.co.in/api/student/account/delete', {
                                method: 'POST',
                                headers: {
                                    'Content-Type': 'application/json',
                                    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                                },
                                body: JSON.stringify({ email })
                            });

                            try {
                                await clearAllOfflineLectures();
                                await AsyncStorage.multiRemove([
                                    'app_active_session_id',
                                    '@dashboard_cache_v2',
                                    'app_logged_in_member_id',
                                    'ebooklet_active_member_id'
                                ]);
                            } catch (_) {}

                            await supabase.auth.signOut();
                            Alert.alert('Account Deleted', 'Your account has been deleted successfully.');
                            try { router.dismissAll(); } catch (_) {}
                            router.replace('/');
                        } catch (err) {
                            console.error('Delete account error:', err);
                            Alert.alert('Error', 'Failed to delete account. Please try again.');
                        }
                    }
                }
            ]
        );
    };

    const activeRouteName = props.state?.routes?.[props.state?.index ?? 0]?.name;

    const renderIconBox = (name, color, bg) => (
        <View style={[styles.iconBox, { backgroundColor: bg }]}>
            <Ionicons name={name} size={18} color={color} />
        </View>
    );

    const getItemStyle = (routeName) => [
        styles.drawerItem,
        activeRouteName === routeName && styles.drawerItemActive,
    ];

    const getLabelStyle = (routeName, extraColor) => [
        styles.menuItemLabel,
        { color: isDark ? '#e2e8f0' : '#1e293b' },
        activeRouteName === routeName && styles.menuItemLabelActive,
        extraColor ? { color: extraColor } : null,
    ];

    return (
        <View style={{ flex: 1, backgroundColor: isDark ? '#0f172a' : '#fff' }}>
            {/* Fixed Drawer Header (stays pinned below status bar, never overlapped by scrolled items) */}
            <View style={[styles.headerContainer, { paddingTop: Math.max(insets.top + 10, 20), backgroundColor: isDark ? '#1e293b' : '#f8fafc', borderBottomColor: isDark ? '#334155' : '#f1f5f9' }]}>
                <Image
                    source={require('../assets/adaptive-icon.png')}
                    style={styles.logo}
                    resizeMode="contain"
                />
                <Text style={[styles.appName, { color: isDark ? '#f8fafc' : '#1e293b' }]}>
                    {appConfig?.appName || 'Mahesh IES Academy'}
                </Text>
            </View>

            <DrawerContentScrollView
                {...props}
                contentContainerStyle={{ paddingTop: 6, paddingBottom: Math.max(insets.bottom + 14, 20) }}
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.drawerItemsContainer}>
                    {/* 1. LEARNING */}
                    <Text style={[styles.sectionTitle, isDark && { color: '#94a3b8' }]}>Learning</Text>

                    <DrawerItem
                        label="Study Planner"
                        style={getItemStyle('planner')}
                        labelStyle={getLabelStyle('planner')}
                        icon={() => renderIconBox('calendar-outline', '#2563eb', '#eff6ff')}
                        onPress={() => {
                            props.navigation.closeDrawer();
                            router.push('/(drawer)/planner');
                        }}
                    />

                    <DrawerItem
                        style={getItemStyle('daily-practice')}
                        label={() => (
                            <View style={styles.menuItemRow}>
                                <Text style={getLabelStyle('daily-practice')}>Daily MCQs &amp; News</Text>
                                <View style={[styles.badge, { backgroundColor: '#ea580c' }]}>
                                    <Text style={styles.badgeText}>Daily</Text>
                                </View>
                            </View>
                        )}
                        icon={() => renderIconBox('flash-outline', '#ea580c', '#fff7ed')}
                        onPress={() => {
                            props.navigation.closeDrawer();
                            router.push('/(drawer)/daily-practice');
                        }}
                    />

                    <DrawerItem
                        style={getItemStyle('custom-test')}
                        label={() => (
                            <View style={styles.menuItemRow}>
                                <Text style={getLabelStyle('custom-test')}>Custom Test Builder</Text>
                                <View style={[styles.badge, { backgroundColor: '#2563eb' }]}>
                                    <Text style={styles.badgeText}>New</Text>
                                </View>
                            </View>
                        )}
                        icon={() => renderIconBox('options-outline', '#2563eb', '#eff6ff')}
                        onPress={() => {
                            props.navigation.closeDrawer();
                            router.push('/(drawer)/custom-test');
                        }}
                    />

                    {isFeatureEnabled(appConfig, 'bookmarksEnabled') && (
                        <DrawerItem
                            label={appConfig?.labels?.bookmarks || 'Bookmarks'}
                            style={getItemStyle('bookmarks')}
                            labelStyle={getLabelStyle('bookmarks')}
                            icon={() => renderIconBox('bookmark-outline', '#0284c7', '#f0f9ff')}
                            onPress={() => {
                                props.navigation.closeDrawer();
                                router.push('/(drawer)/bookmarks');
                            }}
                        />
                    )}

                    {isFeatureEnabled(appConfig, 'postsEnabled') && (
                        <DrawerItem
                            label="Posts"
                            style={getItemStyle('posts')}
                            labelStyle={getLabelStyle('posts')}
                            icon={() => renderIconBox('megaphone-outline', '#4f46e5', '#eef2ff')}
                            onPress={() => {
                                props.navigation.closeDrawer();
                                router.push('/(drawer)/posts');
                            }}
                        />
                    )}

                    {isFeatureEnabled(appConfig, 'studentAnalyticsEnabled') && (
                        <DrawerItem
                            label="Analytics"
                            style={getItemStyle('analytics')}
                            labelStyle={getLabelStyle('analytics')}
                            icon={() => renderIconBox('pie-chart-outline', '#0d9488', '#f0fdfa')}
                            onPress={() => {
                                props.navigation.closeDrawer();
                                router.push('/(drawer)/analytics');
                            }}
                        />
                    )}

                    {isFeatureEnabled(appConfig, 'studentAnalyticsEnabled') && (
                        <DrawerItem
                            label="Your Report"
                            labelStyle={[styles.menuItemLabel, { color: isDark ? '#e2e8f0' : '#1e293b' }]}
                            style={styles.drawerItem}
                            icon={() => renderIconBox('trending-up-outline', '#059669', '#ecfdf5')}
                            onPress={() => {
                                props.navigation.closeDrawer();
                                router.push('/(drawer)/analytics');
                            }}
                        />
                    )}

                    {isFeatureEnabled(appConfig, 'aiChatEnabled') && (
                        <DrawerItem
                            label="AI Chat"
                            style={getItemStyle('chat')}
                            labelStyle={getLabelStyle('chat')}
                            icon={() => renderIconBox('chatbubbles-outline', '#7c3aed', '#f5f3ff')}
                            onPress={() => {
                                props.navigation.closeDrawer();
                                router.push('/(drawer)/chat');
                            }}
                        />
                    )}

                    <View style={styles.sectionDivider} />

                    {/* 2. WALLET & STORE */}
                    <Text style={[styles.sectionTitle, isDark && { color: '#94a3b8' }]}>Wallet &amp; Store</Text>

                    <DrawerItem
                        label="My Wallet"
                        style={getItemStyle('wallet')}
                        labelStyle={getLabelStyle('wallet')}
                        icon={() => renderIconBox('wallet-outline', '#2563eb', '#eff6ff')}
                        onPress={() => {
                            props.navigation.closeDrawer();
                            router.push('/(drawer)/wallet');
                        }}
                    />

                    <DrawerItem
                        style={getItemStyle('refer')}
                        label={() => (
                            <View style={styles.menuItemRow}>
                                <Text style={getLabelStyle('refer')}>Refer &amp; Earn</Text>
                                <View style={[styles.badge, { backgroundColor: '#7c3aed' }]}>
                                    <Text style={styles.badgeText}>₹100</Text>
                                </View>
                            </View>
                        )}
                        icon={() => renderIconBox('gift-outline', '#7c3aed', '#f5f3ff')}
                        onPress={() => {
                            props.navigation.closeDrawer();
                            router.push('/(drawer)/refer');
                        }}
                    />

                    <DrawerItem
                        label="My Orders"
                        style={getItemStyle('orders')}
                        labelStyle={getLabelStyle('orders')}
                        icon={() => renderIconBox('receipt-outline', '#059669', '#ecfdf5')}
                        onPress={() => {
                            props.navigation.closeDrawer();
                            router.push('/(drawer)/orders');
                        }}
                    />

                    <DrawerItem
                        style={getItemStyle('cart')}
                        label={() => (
                            <View style={styles.menuItemRow}>
                                <Text style={getLabelStyle('cart')}>Cart</Text>
                                {cartCount > 0 && (
                                    <View style={styles.badge}>
                                        <Text style={styles.badgeText}>{cartCount}</Text>
                                    </View>
                                )}
                            </View>
                        )}
                        icon={() => renderIconBox('cart-outline', '#d97706', '#fffbeb')}
                        onPress={() => {
                            props.navigation.closeDrawer();
                            router.push('/(drawer)/cart');
                        }}
                    />

                    <View style={styles.sectionDivider} />

                    {/* 3. ACCOUNT */}
                    <Text style={[styles.sectionTitle, isDark && { color: '#94a3b8' }]}>Account</Text>

                    <DrawerItem
                        label="My Profile"
                        style={getItemStyle('profile')}
                        labelStyle={getLabelStyle('profile')}
                        icon={() => renderIconBox('person-outline', '#475569', '#f1f5f9')}
                        onPress={() => {
                            props.navigation.closeDrawer();
                            router.push('/(drawer)/profile');
                        }}
                    />

                    <DrawerItem
                        label="Login Activity"
                        style={getItemStyle('login-activity')}
                        labelStyle={getLabelStyle('login-activity')}
                        icon={() => renderIconBox('lock-closed-outline', '#475569', '#f1f5f9')}
                        onPress={() => {
                            props.navigation.closeDrawer();
                            router.push('/(drawer)/login-activity');
                        }}
                    />

                    <DrawerItem
                        label="Logout"
                        style={styles.drawerItem}
                        labelStyle={[styles.menuItemLabel, { color: '#dc2626' }]}
                        icon={() => renderIconBox('log-out-outline', '#dc2626', '#fef2f2')}
                        onPress={handleLogout}
                    />

                    <View style={[styles.sectionDivider, isDark && { backgroundColor: '#1e293b' }]} />

                    {/* Night Mode Toggle */}
                    <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={toggleNightMode}
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            paddingHorizontal: 18,
                            paddingVertical: 10,
                            marginHorizontal: 8,
                            borderRadius: 10,
                            backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                            marginBottom: 4,
                        }}
                    >
                        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                            {renderIconBox(isDark ? 'moon' : 'sunny-outline', isDark ? '#fbbf24' : '#475569', isDark ? '#0f172a' : '#e2e8f0')}
                            <View style={{ marginLeft: 12 }}>
                                <Text style={[styles.menuItemLabel, { color: isDark ? '#f8fafc' : '#1e293b' }]}>
                                    Night Mode
                                </Text>
                                <Text style={{ fontSize: 11, color: isDark ? '#94a3b8' : '#64748b', marginTop: 1 }}>
                                    {themeMode === 'system' ? 'Following phone setting' : 'Manual override'}
                                </Text>
                            </View>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            {themeMode !== 'system' && (
                                <TouchableOpacity
                                    onPress={resetToSystemTheme}
                                    style={{
                                        paddingHorizontal: 8,
                                        paddingVertical: 4,
                                        borderRadius: 6,
                                        backgroundColor: isDark ? '#0f172a' : '#e2e8f0',
                                    }}
                                >
                                    <Text style={{ fontSize: 11, fontWeight: '600', color: isDark ? '#60a5fa' : '#2563EB' }}>
                                        Auto
                                    </Text>
                                </TouchableOpacity>
                            )}
                            <Switch
                                value={isDark}
                                onValueChange={toggleNightMode}
                                trackColor={{ false: '#cbd5e1', true: '#2563EB' }}
                                thumbColor={isDark ? '#f8fafc' : '#ffffff'}
                            />
                        </View>
                    </TouchableOpacity>

                    <View style={[styles.sectionDivider, isDark && { backgroundColor: '#1e293b' }]} />

                    {/* 4. ABOUT */}
                    <Text style={[styles.sectionTitle, isDark && { color: '#94a3b8' }]}>About</Text>

                    <DrawerItem
                        label="Rate Us"
                        style={styles.drawerItem}
                        labelStyle={[styles.menuItemLabel, { color: isDark ? '#e2e8f0' : '#1e293b' }]}
                        icon={() => renderIconBox('star-outline', '#475569', '#f1f5f9')}
                        onPress={handleRateUs}
                    />

                    <DrawerItem
                        label="Share"
                        style={styles.drawerItem}
                        labelStyle={[styles.menuItemLabel, { color: isDark ? '#e2e8f0' : '#1e293b' }]}
                        icon={() => renderIconBox('share-social-outline', '#475569', '#f1f5f9')}
                        onPress={handleShare}
                    />

                    <DrawerItem
                        label="Privacy Policy"
                        style={getItemStyle('privacy-policy')}
                        labelStyle={getLabelStyle('privacy-policy')}
                        icon={() => renderIconBox('shield-checkmark-outline', '#475569', '#f1f5f9')}
                        onPress={() => {
                            props.navigation.closeDrawer();
                            router.push('/(drawer)/privacy-policy');
                        }}
                    />

                    <View style={styles.versionContainer}>
                        <Ionicons name="information-circle-outline" size={18} color="#64748b" style={{ marginRight: 10 }} />
                        <Text style={[styles.versionText, isDark && { color: '#94a3b8' }]}>
                            Version - {getAppVersion()}
                        </Text>
                    </View>

                    <View style={styles.sectionDivider} />

                    {/* Isolated Danger Action */}
                    <DrawerItem
                        label="Delete Account"
                        style={styles.drawerItem}
                        labelStyle={[styles.menuItemLabel, { color: '#dc2626' }]}
                        icon={() => renderIconBox('trash-outline', '#dc2626', '#fef2f2')}
                        onPress={handleDeleteAccount}
                    />
                </View>
            </DrawerContentScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    headerContainer: {
        padding: 16,
        paddingTop: Platform.OS === 'android' ? 36 : 16,
        backgroundColor: '#f8fafc',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
        alignItems: 'center',
    },
    logo: {
        width: 54,
        height: 54,
        borderRadius: 12,
        marginBottom: 8,
    },
    appName: {
        fontSize: 15,
        fontWeight: 'bold',
        color: '#1e293b',
        textAlign: 'center',
    },
    drawerItemsContainer: {
        paddingTop: 2,
    },
    sectionTitle: {
        fontSize: 11,
        fontWeight: '700',
        color: '#94a3b8',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        paddingHorizontal: 18,
        paddingTop: 6,
        paddingBottom: 2,
    },
    sectionDivider: {
        height: 1,
        backgroundColor: '#f1f5f9',
        marginVertical: 4,
        marginHorizontal: 16,
    },
    drawerItem: {
        marginVertical: 1,
        marginHorizontal: 8,
        borderRadius: 10,
        paddingVertical: 0,
    },
    drawerItemActive: {
        backgroundColor: '#eff6ff',
    },
    iconBox: {
        width: 30,
        height: 30,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    menuItemLabel: {
        fontSize: 13.5,
        fontWeight: '500',
        color: '#1e293b',
        marginLeft: -8,
    },
    menuItemLabelActive: {
        color: '#1d4ed8',
        fontWeight: '700',
    },
    menuItemRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flex: 1,
        paddingRight: 12,
    },
    badge: {
        backgroundColor: '#ef4444',
        borderRadius: 10,
        minWidth: 20,
        height: 20,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 6,
    },
    badgeText: {
        color: '#ffffff',
        fontSize: 11,
        fontWeight: 'bold',
    },
    versionContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 16,
        marginTop: 8,
    },
    versionText: {
        fontSize: 13,
        color: '#64748b',
        fontWeight: '500',
    },
});
