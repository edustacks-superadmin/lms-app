import React, { useEffect } from 'react';
import { createMaterialTopTabNavigator } from '@react-navigation/material-top-tabs';
import { Ionicons } from '@expo/vector-icons';
import { TouchableOpacity, Platform, View, Text } from 'react-native';
import { useNavigation, useLocalSearchParams } from 'expo-router';
import { DrawerActions } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../../context/ThemeContext';
import * as Haptics from 'expo-haptics';

// Import screens
import Dashboard from './index';
import MyLearning from './mylearning';
import Explore from './explore';
import Ranking from './ranking';
import Exams from './exams';

const Tab = createMaterialTopTabNavigator();
const VALID_TABS = ['Dashboard', 'My Courses', 'Store', 'Ranking', 'Exams'];

let currentTab = 'Dashboard';

export default function TabsLayout({ route }) {
    const { isDark } = useTheme();
    const navigation = useNavigation();
    const localParams = useLocalSearchParams();
    const insets = useSafeAreaInsets();

    const rawTarget = localParams?.screen || localParams?.tab || route?.params?.screen;
    const targetTab = rawTarget === 'Explore' ? 'Store' : (rawTarget === 'Learn' ? 'My Courses' : rawTarget);
    const validInitial = VALID_TABS.includes(targetTab) ? targetTab : (VALID_TABS.includes(currentTab) ? currentTab : 'Dashboard');

    useEffect(() => {
        if (targetTab && VALID_TABS.includes(targetTab) && targetTab !== currentTab) {
            currentTab = targetTab;
            try {
                navigation.navigate(targetTab);
            } catch (_) {}
        }
    }, [targetTab]);

    // Dynamic bottom inset to prevent overlapping Android 3-button navigation (≡ □ ◁) & iOS Home Bar
    const bottomInset = insets.bottom || 0;
    const tabHeight = 60 + bottomInset;
    const paddingBottom = bottomInset > 0 ? bottomInset : 8;

    return (
        <Tab.Navigator
            initialRouteName={validInitial}
            screenListeners={{
                tabPress: () => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                },
                state: (e) => {
                    const routes = e.data?.state?.routes;
                    const idx = e.data?.state?.index;
                    if (routes && routes[idx]) {
                        currentTab = routes[idx].name;
                    }
                }
            }}
            tabBarPosition="bottom"
            swipeEnabled={false}
            screenOptions={{
                swipeEnabled: false,
                tabBarActiveTintColor: '#2563EB',
                tabBarInactiveTintColor: isDark ? '#94a3b8' : '#64748b',
                tabBarStyle: {
                    height: tabHeight,
                    paddingBottom: paddingBottom,
                    paddingTop: 6,
                    backgroundColor: isDark ? '#0f172a' : '#ffffff',
                    borderTopWidth: 1,
                    borderTopColor: isDark ? '#1e293b' : '#e5e7eb',
                    elevation: 8,
                    shadowOpacity: 0.05,
                    shadowRadius: 4,
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: -2 },
                },
                tabBarLabelStyle: {
                    fontSize: 11,
                    fontWeight: '600',
                    textTransform: 'none',
                    marginTop: 2,
                    marginBottom: 0,
                },
                tabBarItemStyle: {
                    flex: 1, // Distribute evenly
                    alignItems: 'center',
                    justifyContent: 'center',
                },
                tabBarIndicatorStyle: {
                    display: 'none',
                },
                tabBarPressColor: 'transparent',
                tabBarShowIcon: true,
                tabBarShowLabel: true,
                tabBarScrollEnabled: false, // Prevent scrolling, keep all tabs visible
                // Smooth spring animation with directional slide
                transitionSpec: {
                    open: {
                        animation: 'spring',
                        config: {
                            stiffness: 300,
                            damping: 30,
                            mass: 0.8,
                        },
                    },
                    close: {
                        animation: 'spring',
                        config: {
                            stiffness: 300,
                            damping: 30,
                            mass: 0.8,
                        },
                    },
                },
                // Directional slide animation
                cardStyleInterpolator: ({ current, layouts }) => {
                    return {
                        cardStyle: {
                            transform: [
                                {
                                    translateX: current.progress.interpolate({
                                        inputRange: [0, 1],
                                        outputRange: [layouts.screen.width, 0],
                                    }),
                                },
                            ],
                        },
                    };
                },
                swipeDirection: 'horizontal',
                gestureEnabled: false,
            }}
        >
            <Tab.Screen
                name="Dashboard"
                component={Dashboard}
                options={{
                    tabBarIcon: ({ color, focused }) => (
                        <Ionicons name={focused ? "grid" : "grid-outline"} size={20} color={color} />
                    ),
                    tabBarLabel: 'Home',
                }}
            />
            <Tab.Screen
                name="My Courses"
                component={MyLearning}
                options={{
                    tabBarIcon: ({ color, focused }) => (
                        <Ionicons name={focused ? "book" : "book-outline"} size={20} color={color} />
                    ),
                    tabBarLabel: 'Learn',
                }}
            />
            <Tab.Screen
                name="Store"
                component={Explore}
                options={{
                    tabBarIcon: ({ color, focused }) => (
                        <Ionicons name={focused ? "cart" : "cart-outline"} size={20} color={color} />
                    ),
                    tabBarLabel: 'Store',
                }}
            />
            <Tab.Screen
                name="Ranking"
                component={Ranking}
                options={{
                    tabBarIcon: ({ color, focused }) => (
                        <Ionicons name={focused ? "trophy" : "trophy-outline"} size={20} color={color} />
                    ),
                    tabBarLabel: 'Ranking',
                }}
            />
            <Tab.Screen
                name="Exams"
                component={Exams}
                options={{
                    tabBarIcon: ({ color, focused }) => (
                        <Ionicons name={focused ? "document-text" : "document-text-outline"} size={20} color={color} />
                    ),
                    tabBarLabel: 'Exams',
                }}
            />
        </Tab.Navigator>
    );
}
