import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Drawer } from 'expo-router/drawer';
import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { supabase } from '../../lib/supabase';

import CustomDrawerContent from '../../components/CustomDrawerContent';
import { useTheme } from '../../context/ThemeContext';

export default function DrawerLayout() {
    const { isDark } = useTheme();
    console.log('[DrawerLayout] Rendering...');
    const router = useRouter();

    useEffect(() => {
        // Enforce session check on drawer mount
        supabase.auth.getSession().then(({ data: { session } }) => {
            if (!session) {
                console.log('[DrawerLayout] No active session, redirecting to login.');
                try { router.dismissAll(); } catch (_) {}
                router.replace('/');
            }
        });

        // Listen for sign-out events inside drawer hierarchy
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
            if (event === 'SIGNED_OUT' || !session) {
                console.log('[DrawerLayout] User signed out, redirecting to login.');
                try { router.dismissAll(); } catch (_) {}
                router.replace('/');
            }
        });

        return () => subscription.unsubscribe();
    }, []);

    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <Drawer
                drawerContent={(props) => <CustomDrawerContent {...props} />}
                screenOptions={{
                    headerShown: false,
                    drawerStyle: {
                        backgroundColor: isDark ? '#0f172a' : '#fff',
                        width: 280,
                    },
                    drawerType: 'front'
                }}
            >
                <Drawer.Screen
                    name="home" // Matches app/(drawer)/home path
                    options={{
                        drawerLabel: 'Home',
                        title: 'LMS Student',
                    }}
                />
                <Drawer.Screen
                    name="profile" // We will create this
                    options={{
                        drawerLabel: 'Profile',
                        title: 'My Profile',
                    }}
                />
                <Drawer.Screen
                    name="bookmarks"
                    options={{
                        drawerLabel: 'Bookmarks',
                        title: 'Bookmarks',
                    }}
                />
                <Drawer.Screen
                    name="planner"
                    options={{
                        drawerLabel: 'Study Planner',
                        title: 'Study Planner',
                    }}
                />
                <Drawer.Screen
                    name="daily-practice"
                    options={{
                        drawerLabel: 'Daily MCQs & News',
                        title: 'Daily MCQs & News',
                    }}
                />
                <Drawer.Screen
                    name="custom-test"
                    options={{
                        drawerLabel: 'Custom Test Builder',
                        title: 'Custom Test Builder',
                    }}
                />
                <Drawer.Screen
                    name="wallet"
                    options={{
                        drawerLabel: 'My Wallet',
                        title: 'My Wallet',
                    }}
                />
                <Drawer.Screen
                    name="refer"
                    options={{
                        drawerLabel: 'Refer & Earn',
                        title: 'Refer & Earn',
                    }}
                />
                <Drawer.Screen
                    name="orders"
                    options={{
                        drawerLabel: 'My Orders',
                        title: 'My Orders',
                    }}
                />
            </Drawer>
        </GestureHandlerRootView>
    );
}
