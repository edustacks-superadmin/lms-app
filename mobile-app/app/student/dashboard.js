import React, { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';

export default function StudentDashboardRedirect() {
    const router = useRouter();

    useEffect(() => {
        router.replace({ pathname: '/(drawer)/home', params: { tab: 'Dashboard' } });
    }, [router]);

    return (
        <View style={{ flex: 1, backgroundColor: '#0f172a', justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator size="large" color="#3b82f6" />
        </View>
    );
}
