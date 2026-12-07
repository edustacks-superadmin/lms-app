import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ORG_CONFIG } from '../../config/organization';

export default function QuestionsBankTopicWebScreen() {
    const { slug } = useLocalSearchParams();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const [loading, setLoading] = useState(true);

    const targetUrl = slug
        ? `${ORG_CONFIG.webUrl}/questions-bank/${encodeURIComponent(String(slug))}?mobile=true`
        : `${ORG_CONFIG.webUrl}/questions-bank?mobile=true`;

    const handleBack = () => {
        if (router.canGoBack()) {
            router.back();
        } else {
            router.replace('/(drawer)/home');
        }
    };

    return (
        <View style={{ flex: 1, backgroundColor: '#ffffff', paddingTop: insets.top, paddingBottom: insets.bottom }}>
            <StatusBar style="dark" />
            <Stack.Screen options={{ headerShown: false }} />
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingHorizontal: 14,
                    paddingVertical: 11,
                    borderBottomWidth: 1,
                    borderBottomColor: '#e2e8f0',
                    backgroundColor: '#ffffff',
                }}
            >
                <TouchableOpacity
                    onPress={handleBack}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}
                >
                    <Ionicons name="arrow-back" size={20} color="#0f172a" />
                    <Text style={{ fontSize: 15, fontWeight: '700', color: '#0f172a' }}>Question Bank</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    onPress={() => router.replace('/(drawer)/home')}
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 8,
                        backgroundColor: '#f1f5f9',
                    }}
                >
                    <Ionicons name="home-outline" size={14} color="#334155" />
                    <Text style={{ fontSize: 12, fontWeight: '600', color: '#334155' }}>Home</Text>
                </TouchableOpacity>
            </View>

            <View style={{ flex: 1 }}>
                {loading && (
                    <View
                        style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                            justifyContent: 'center',
                            alignItems: 'center',
                            backgroundColor: '#f8fafc',
                            zIndex: 10,
                        }}
                    >
                        <ActivityIndicator size="large" color="#2563EB" />
                    </View>
                )}
                <WebView
                    source={{ uri: targetUrl }}
                    applicationNameForUserAgent="MaheshIESMobileApp"
                    onLoadEnd={() => setLoading(false)}
                    startInLoadingState={true}
                    javaScriptEnabled={true}
                    domStorageEnabled={true}
                />
            </View>
        </View>
    );
}
