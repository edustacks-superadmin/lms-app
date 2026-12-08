import React, { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

export default function OpenRedirect() {
    const params = useLocalSearchParams();
    const router = useRouter();

    useEffect(() => {
        const productId = params.product || (params.type === 'product' ? params.id : null);
        const courseId = params.course || (params.type === 'course' ? params.id : null);
        const screen = params.screen || params.type;

        if (screen === 'chat') {
            if (params.q) {
                router.replace({ pathname: '/(drawer)/chat', params: { q: String(params.q) } });
            } else {
                router.replace('/(drawer)/chat');
            }
        } else if (productId) {
            router.replace(`/product/${productId}`);
        } else if (courseId) {
            router.replace(`/course/${courseId}`);
        } else {
            router.replace('/(drawer)/home');
        }
    }, [params, router]);

    return (
        <View style={{ flex: 1, backgroundColor: '#0f172a', justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator size="large" color="#3b82f6" />
        </View>
    );
}
