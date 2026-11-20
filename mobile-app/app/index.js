import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, Alert, ActivityIndicator, KeyboardAvoidingView, ScrollView, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { supabase } from '../lib/supabase';
import { StatusBar } from 'expo-status-bar';
import { recordSession, checkSessionValidity } from '../lib/sessionService';
import { ORG_CONFIG } from '../config/organization';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';

export default function LoginScreen() {
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        // Check for existing session and verify single-device validity
        supabase.auth.getSession().then(async ({ data: { session } }) => {
            if (session) {
                const isValid = await checkSessionValidity();
                if (isValid) {
                    router.replace('/home');
                } else {
                    console.log('[LoginScreen] Session invalidated on another device. Staying on login.');
                    await AsyncStorage.multiRemove([
                        'app_active_session_id',
                        '@dashboard_cache_v2',
                        'app_logged_in_member_id',
                        'ebooklet_active_member_id'
                    ]);
                    await supabase.auth.signOut();
                }
            }
        });

        // Listen for explicit sign-in events
        const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
            if (session && event === 'SIGNED_IN') {
                const isValid = await checkSessionValidity();
                if (isValid) {
                    router.replace('/home');
                }
            }
        });

        return () => subscription.unsubscribe();
    }, []);

    async function signInWithEmail() {
        if (!email.trim() || !password) {
            Alert.alert("Missing Fields", "Please enter your email and password.");
            return;
        }

        setLoading(true);
        const { error, data } = await supabase.auth.signInWithPassword({
            email: email.trim(),
            password: password,
        });

        if (error) {
            // Attempt automatic provisioning for legacy/imported members
            let migrated = false;
            try {
                const migrateRes = await fetch(`${ORG_CONFIG.webUrl}/api/auth/migrate-login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email: email.trim(), password: password })
                });
                const migrateData = await migrateRes.json();
                if (migrateData?.success) {
                    const retry = await supabase.auth.signInWithPassword({
                        email: email.trim(),
                        password: password,
                    });
                    if (!retry.error && retry.data?.user) {
                        migrated = true;
                        if (retry.data.user) {
                            await recordSession(retry.data.user.id);
                        }
                        setLoading(false);
                        router.replace('/home');
                        return;
                    }
                }
            } catch (migrateErr) {
                console.warn('Migration login attempt error:', migrateErr);
            }

            if (!migrated) {
                Alert.alert("Login Failed", error.message);
                setLoading(false);
            }
        } else {
            // Record session after successful login
            if (data.user) {
                await recordSession(data.user.id);
            }
            setLoading(false);
            router.replace('/home');
        }
    }

    return (
        <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}
            className="flex-1 bg-white"
            keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
        >
            <StatusBar style="dark" />
            <ScrollView
                className="flex-1"
                contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, paddingBottom: 100 }}
                keyboardShouldPersistTaps="handled"
            >
                <View className="w-full max-w-sm mx-auto">
                    {/* Brand Logo */}
                    <View className="items-center mb-8">
                        <View className="w-24 h-24 mb-4 items-center justify-center">
                            {ORG_CONFIG.logoUrl ? (
                                <Image
                                    source={{ uri: ORG_CONFIG.logoUrl }}
                                    style={{ width: '100%', height: '100%' }}
                                    contentFit="contain"
                                    transition={200}
                                />
                            ) : (
                                <View className="w-16 h-16 bg-blue-50 rounded-2xl items-center justify-center">
                                    <Text className="text-blue-600 font-bold text-2xl">M</Text>
                                </View>
                            )}
                        </View>
                        <Text className="text-2xl font-bold text-slate-800 text-center">{ORG_CONFIG.name}</Text>
                        <Text className="text-sm text-slate-500 mt-1">Sign in to your student account</Text>
                    </View>

                    {/* Email Input */}
                    <View className="mb-4">
                        <Text className="mb-2 text-gray-700 font-medium">Email</Text>
                        <View className="relative flex-row items-center">
                            <TextInput
                                className="w-full border border-gray-300 rounded-lg p-3 bg-gray-50 text-base"
                                style={{ color: '#0f172a' }}
                                placeholderTextColor="#94a3b8"
                                cursorColor="#2563eb"
                                selectionColor="#93c5fd"
                                onChangeText={(text) => setEmail(text)}
                                value={email}
                                placeholder="student@example.com"
                                autoCapitalize="none"
                                keyboardType="email-address"
                            />
                        </View>
                    </View>

                    {/* Password Input with Show/Hide Toggle */}
                    <View className="mb-2">
                        <Text className="mb-2 text-gray-700 font-medium">Password</Text>
                        <View className="relative flex-row items-center">
                            <TextInput
                                className="w-full border border-gray-300 rounded-lg p-3 bg-gray-50 text-base pr-11"
                                style={{ color: '#0f172a' }}
                                placeholderTextColor="#94a3b8"
                                cursorColor="#2563eb"
                                selectionColor="#93c5fd"
                                onChangeText={(text) => setPassword(text)}
                                value={password}
                                secureTextEntry={!showPassword}
                                placeholder="Password"
                                autoCapitalize="none"
                            />
                            <TouchableOpacity
                                onPress={() => setShowPassword(!showPassword)}
                                className="absolute right-3 p-1"
                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            >
                                <Ionicons
                                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                                    size={22}
                                    color="#64748b"
                                />
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Forgot Password Link */}
                    <View className="flex-row justify-end mb-6">
                        <TouchableOpacity
                            onPress={() => router.push({
                                pathname: '/forgot-password',
                                params: email ? { email: email.trim() } : {}
                            })}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        >
                            <Text className="text-blue-600 font-medium text-sm">Forgot Password?</Text>
                        </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                        className="w-full bg-blue-600 p-4 rounded-lg items-center"
                        onPress={signInWithEmail}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#fff" />
                        ) : (
                            <Text className="text-white font-bold text-lg">Sign In</Text>
                        )}
                    </TouchableOpacity>

                    {/* Signup Link */}
                    <View className="flex-row justify-center mt-6">
                        <Text className="text-gray-500">Don't have an account? </Text>
                        <TouchableOpacity onPress={() => router.push('/signup')}>
                            <Text className="text-blue-600 font-semibold">Sign Up</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}
