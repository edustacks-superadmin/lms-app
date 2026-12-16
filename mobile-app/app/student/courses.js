import React, { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';

export default function StudentCoursesRedirect() {
    const router = useRouter();

    useEffect(() => {
        router.replace({ pathname: '/(drawer)/home', params: { tab: 'My Courses' } });
    }, [router]);

    return (
        <View style={{ flex: 1, backgroundColor: '#0f172a', justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator size="large" color="#3b82f6" />
        </View>
    );
}
