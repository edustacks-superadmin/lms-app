import React, { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

export default function StudentChatRedirect() {
    const params = useLocalSearchParams();
    const router = useRouter();

    useEffect(() => {
        if (params.q) {
            router.replace({ pathname: '/(drawer)/chat', params: { q: String(params.q) } });
        } else {
            router.replace('/(drawer)/chat');
        }
    }, [params.q, router]);

    return (
        <View style={{ flex: 1, backgroundColor: '#0f172a', justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator size="large" color="#3b82f6" />
        </View>
    );
}
