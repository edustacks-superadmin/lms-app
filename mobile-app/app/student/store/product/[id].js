import React, { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

export default function StudentStoreProductRedirect() {
    const { id } = useLocalSearchParams();
    const router = useRouter();

    useEffect(() => {
        if (id) {
            router.replace(`/store/product/${id}`);
        } else {
            router.replace({ pathname: '/(drawer)/home', params: { tab: 'Store' } });
        }
    }, [id, router]);

    return (
        <View style={{ flex: 1, backgroundColor: '#0f172a', justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator size="large" color="#3b82f6" />
        </View>
    );
}
