import { Stack, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useFonts } from 'expo-font';
import { Ionicons } from '@expo/vector-icons';
import { Alert, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import '../global.css';
import ErrorBoundary from '../components/ErrorBoundary';
import { ThemeProvider } from '../context/ThemeContext';
import MaintenanceScreen from '../components/MaintenanceScreen';
import UpdateRequiredScreen from '../components/UpdateRequiredScreen';
import { supabase } from '../lib/supabase';
import { fetchAppConfig, isMaintenanceMode, needsForceUpdate } from '../lib/configService';
import { checkSessionValidity } from '../lib/sessionService';
import { MobilePresenceMonitor } from '../lib/presenceService';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import {
    requestNotificationPermissions,
    registerPushToken,
    addNotificationReceivedListener,
    addNotificationResponseListener
} from '../lib/pushNotifications';
import * as ScreenCapture from 'expo-screen-capture';
let Updates = null;
try {
    Updates = require('expo-updates');
} catch (e) {
    // expo-updates not available in dev client
}

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
    const router = useRouter();
    const notificationListener = useRef();
    const responseListener = useRef();
    const [appIsReady, setAppIsReady] = useState(false);
    const [appConfig, setAppConfig] = useState(null);
    const [blockingScreen, setBlockingScreen] = useState(null); // 'maintenance' | 'update' | null

    const [loaded] = useFonts({
        ...Ionicons.font,
    });

    useEffect(() => {
        if (loaded) {
            SplashScreen.hideAsync();
        }
    }, [loaded]);

    useEffect(() => {
        async function prepare() {
            try {
                // Check for OTA updates silently in the background (NON-BLOCKING)
                if (!__DEV__ && Updates?.checkForUpdateAsync) {
                    (async () => {
                        try {
                            const update = await Updates.checkForUpdateAsync();
                            if (update.isAvailable) {
                                console.log('[Updates] Fetching new bundle in background...');
                                await Updates.fetchUpdateAsync();
                                console.log('[Updates] Reloading with latest bundle...');
                                await Updates.reloadAsync();
                            }
                        } catch (updateErr) {
                            console.log('[Updates] Background update check:', updateErr?.message);
                        }
                    })();
                }

                // Request notification permissions on app start
                requestNotificationPermissions();

                // Set up notification listeners
                notificationListener.current = addNotificationReceivedListener(notification => {
                    console.log('Notification received:', notification);
                });

                const handleNotificationData = (data) => {
                    if (!data) return;
                    if (data?.type === 'daily_current_affairs') {
                        router.push('/(drawer)/daily-practice?dailyTab=ca');
                    } else if (data?.type === 'daily_mcq') {
                        router.push('/(drawer)/daily-practice?dailyTab=mcq');
                    } else if (data?.type === 'topic_confusion' && data?.topic) {
                        router.push({
                            pathname: '/(drawer)/chat',
                            params: { q: `Explain ${data.topic} clearly with key formulas and an example.` },
                        });
                    } else if (data?.url) {
                        const normalizedUrl = String(data.url).replace('/(drawer)/home?dailyTab=', '/(drawer)/daily-practice?dailyTab=');
                        router.push(normalizedUrl);
                    }
                };

                responseListener.current = addNotificationResponseListener(response => {
                    console.log('Notification tapped:', response);
                    handleNotificationData(response?.notification?.request?.content?.data);
                });

                // Handle cold-start notification tap (when app was closed)
                Notifications.getLastNotificationResponseAsync().then(response => {
                    if (response?.notification?.request?.content?.data) {
                        setTimeout(() => {
                            handleNotificationData(response.notification.request.content.data);
                        }, 400);
                    }
                }).catch(() => {});

                // Fetch app config from server
                const config = await fetchAppConfig(true);
                setAppConfig(config);

                // Configure screenshot protection based on admin settings (allow in DEV for debugging/screenshots)
                const sec = config?.security || config?.mobileFeatures || {};
                if (!__DEV__ && sec.preventAllScreenshots) {
                    await ScreenCapture.preventScreenCaptureAsync();
                } else {
                    await ScreenCapture.allowScreenCaptureAsync();
                }

                // Check for blocking conditions
                if (isMaintenanceMode(config)) {
                    setBlockingScreen('maintenance');
                } else if (needsForceUpdate(config)) {
                    setBlockingScreen('update');
                }

                // App ready for instant rendering

            } catch (e) {
                console.warn('Error during app preparation:', e);
            } finally {
                setAppIsReady(true);
            }
        }

        prepare();
    }, []);

    useEffect(() => {
        // Register push token when user logs in, or redirect on sign out
        const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
            if (event === 'SIGNED_IN' && session?.user) {
                // 1. Fetch Member
                let { data: member } = await supabase
                    .from('members')
                    .select('id, auth_user_id')
                    .eq('email', session.user.email)
                    .single();

                // 2. Self-Heal: If member exists but auth_user_id is missing, link it now.
                if (member && !member.auth_user_id) {
                    console.log('Self-healing member record: Linking auth_user_id');
                    const { error: updateError } = await supabase
                        .from('members')
                        .update({ auth_user_id: session.user.id })
                        .eq('id', member.id);

                    if (!updateError) {
                        member.auth_user_id = session.user.id; // Update local ref
                    } else {
                        console.error('Failed to link auth_user_id:', updateError);
                    }
                }

                if (member) {
                    registerPushToken(member.id);
                }
            } else if (event === 'SIGNED_OUT') {
                try {
                    router.dismissAll();
                } catch (_) {}
                router.replace('/');
            }
        });

        // -----------------------------------------------------------------
        // SINGLE DEVICE POLICY ENFORCEMENT
        // Periodically and on app focus check if the current session is still valid
        // -----------------------------------------------------------------
        let isHandlingLogout = false;

        const enforceSingleDevicePolicy = async () => {
            if (isHandlingLogout) return;
            try {
                // Only run check if user is logged in
                const { data: { session } } = await supabase.auth.getSession();
                if (!session) return;

                const isValid = await checkSessionValidity();

                // If false, it means we have been kicked out by another device
                // (i.e. is_current was set to false by another login)
                if (!isValid && !isHandlingLogout) {
                    isHandlingLogout = true;
                    console.log('Device session invalidated. Logging out and redirecting to login screen.');
                    try {
                        await AsyncStorage.multiRemove([
                            'app_active_session_id',
                            '@dashboard_cache_v2',
                            'app_logged_in_member_id',
                            'ebooklet_active_member_id'
                        ]);
                        await supabase.auth.signOut();
                    } catch (signOutErr) {
                        console.error('Sign out error:', signOutErr);
                    }
                    try {
                        router.dismissAll();
                    } catch (_) {}
                    router.replace('/');
                    Alert.alert(
                        'Session Expired',
                        'You have been logged out because this account was logged in on another device.',
                        [
                            {
                                text: 'OK',
                                onPress: () => {
                                    try { router.dismissAll(); } catch (_) {}
                                    router.replace('/');
                                }
                            }
                        ],
                        { cancelable: false }
                    );
                }
            } catch (err) {
                console.error('Session validity check failed:', err);
            }
        };

        const sessionCheckInterval = setInterval(enforceSingleDevicePolicy, 30000); // Check every 30 seconds

        // Check immediately when app transitions to active/foreground
        const appStateSub = AppState.addEventListener('change', (nextAppState) => {
            if (nextAppState === 'active') {
                enforceSingleDevicePolicy();
            }
        });

        return () => {
            subscription.unsubscribe();
            clearInterval(sessionCheckInterval);
            appStateSub.remove();
            if (notificationListener.current) {
                notificationListener.current.remove();
            }
            if (responseListener.current) {
                responseListener.current.remove();
            }
        };
    }, []);

    // Show nothing while loading
    if (!appIsReady) {
        return null;
    }

    // Show maintenance screen if enabled
    if (blockingScreen === 'maintenance') {
        return (
            <ErrorBoundary>
                <MaintenanceScreen config={appConfig} />
            </ErrorBoundary>
        );
    }

    // Show update required screen if force update needed
    if (blockingScreen === 'update') {
        return (
            <ErrorBoundary>
                <UpdateRequiredScreen config={appConfig} />
            </ErrorBoundary>
        );
    }

    // Normal app flow
    return (
        <ThemeProvider>
            <ErrorBoundary>
                <MobilePresenceMonitor />
                <Stack screenOptions={{ headerShown: false }} />
            </ErrorBoundary>
        </ThemeProvider>
    );
}
