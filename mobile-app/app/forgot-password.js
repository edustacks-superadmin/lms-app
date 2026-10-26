import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    Alert,
    ActivityIndicator,
    KeyboardAvoidingView,
    ScrollView,
    Platform,
    Linking
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { ORG_CONFIG } from '../config/organization';
import { supabase } from '../lib/supabase';

export default function ForgotPasswordScreen() {
    const router = useRouter();
    const params = useLocalSearchParams();

    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [countdown, setCountdown] = useState(0);

    // Pre-fill email if passed as parameter
    useEffect(() => {
        if (params?.email && typeof params.email === 'string') {
            setEmail(params.email.trim());
        }
    }, [params?.email]);

    // Countdown timer for resending
    useEffect(() => {
        let timer;
        if (countdown > 0) {
            timer = setTimeout(() => setCountdown(prev => prev - 1), 1000);
        }
        return () => clearTimeout(timer);
    }, [countdown]);

    const handleSendResetLink = async () => {
        const cleanEmail = email.trim().toLowerCase();

        if (!cleanEmail) {
            Alert.alert('Missing Email', 'Please enter your registered email address.');
            return;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(cleanEmail)) {
            Alert.alert('Invalid Email', 'Please enter a valid email address.');
            return;
        }

        setLoading(true);

        try {
            // 1. Call server-side API (handles migrated users provisioning + institute branded SMTP email)
            const apiUrl = `${ORG_CONFIG.webUrl}/api/auth/forgot-password`;
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: cleanEmail,
                    origin: ORG_CONFIG.webUrl
                })
            });

            const data = await response.json();

            if (data?.success) {
                setSubmitted(true);
                setCountdown(60);
                setLoading(false);
                return;
            } else {
                throw new Error(data?.error || 'Failed to send reset link via server.');
            }
        } catch (apiError) {
            console.warn('API reset attempt failed, trying Supabase direct fallback:', apiError);

            // 2. Direct Supabase Fallback
            try {
                const { error: supaError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
                    redirectTo: `${ORG_CONFIG.webUrl}/reset-password`
                });

                if (supaError) {
                    throw supaError;
                }

                setSubmitted(true);
                setCountdown(60);
            } catch (fallbackError) {
                console.error('Password reset failed:', fallbackError);
                Alert.alert(
                    'Reset Failed',
                    fallbackError?.message || apiError?.message || 'Could not send reset link. Please check your email or contact support.'
                );
            } finally {
                setLoading(false);
            }
        }
    };

    const handleOpenEmailApp = () => {
        Linking.openURL('mailto:').catch(() => {
            Alert.alert('Unable to Open Email App', 'Please open your email client manually to check for the reset link.');
        });
    };

    return (
        <SafeAreaView className="flex-1 bg-white" edges={['top', 'left', 'right']}>
            <StatusBar style="dark" />
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                className="flex-1"
            >
                {/* Header with Back Button */}
                <View className="flex-row items-center justify-between px-4 py-2 border-b border-gray-100">
                    <TouchableOpacity
                        onPress={() => router.back()}
                        className="p-2 -ml-2 rounded-full active:bg-gray-100"
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                        <Ionicons name="arrow-back" size={24} color="#1e293b" />
                    </TouchableOpacity>
                    <Text className="text-base font-semibold text-slate-800">Password Recovery</Text>
                    <View style={{ width: 32 }} />
                </View>

                <ScrollView
                    className="flex-1"
                    contentContainerStyle={{ flexGrow: 1, padding: 24, justifyContent: 'center' }}
                    keyboardShouldPersistTaps="handled"
                >
                    <View className="w-full max-w-sm mx-auto">
                        {/* Logo */}
                        <View className="items-center mb-6">
                            <View className="w-20 h-20 mb-3 items-center justify-center">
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
                            <Text className="text-xl font-bold text-slate-900 text-center">
                                {ORG_CONFIG.name}
                            </Text>
                        </View>

                        {!submitted ? (
                            /* Reset Request Form */
                            <View>
                                <View className="mb-6">
                                    <Text className="text-2xl font-bold text-slate-900 text-center mb-2">
                                        Forgot Password?
                                    </Text>
                                    <Text className="text-sm text-slate-500 text-center leading-5">
                                        Enter your registered email address and we'll send you a link to reset your password.
                                    </Text>
                                </View>

                                {/* Email Input */}
                                <View className="mb-4">
                                    <Text className="mb-2 text-gray-700 font-medium">Email Address</Text>
                                    <View className="relative flex-row items-center border border-gray-300 rounded-lg bg-gray-50 px-3">
                                        <Ionicons name="mail-outline" size={20} color="#94a3b8" />
                                        <TextInput
                                            className="flex-1 p-3 text-base"
                                            style={{ color: '#0f172a' }}
                                            placeholderTextColor="#94a3b8"
                                            cursorColor="#2563eb"
                                            selectionColor="#93c5fd"
                                            onChangeText={setEmail}
                                            value={email}
                                            placeholder="student@example.com"
                                            autoCapitalize="none"
                                            keyboardType="email-address"
                                            autoComplete="email"
                                            autoCorrect={false}
                                        />
                                        {email.length > 0 && (
                                            <TouchableOpacity onPress={() => setEmail('')}>
                                                <Ionicons name="close-circle" size={18} color="#94a3b8" />
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                </View>

                                {/* Migrated Student Helper Notice */}
                                <View className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 mb-6">
                                    <View className="flex-row items-start">
                                        <Ionicons name="information-circle" size={20} color="#d97706" style={{ marginTop: 1, marginRight: 8 }} />
                                        <View className="flex-1">
                                            <Text className="text-amber-900 font-semibold text-xs mb-1">
                                                Migrated Student?
                                            </Text>
                                            <Text className="text-amber-800 text-xs leading-4">
                                                If you had an account on the previous portal, your default password is <Text className="font-bold">Welcome@123</Text>. Try logging in with it first!
                                            </Text>
                                        </View>
                                    </View>
                                </View>

                                {/* Submit Button */}
                                <TouchableOpacity
                                    className="w-full bg-blue-600 p-4 rounded-lg items-center shadow-sm"
                                    onPress={handleSendResetLink}
                                    disabled={loading}
                                >
                                    {loading ? (
                                        <ActivityIndicator color="#fff" />
                                    ) : (
                                        <Text className="text-white font-bold text-base">Send Reset Link</Text>
                                    )}
                                </TouchableOpacity>

                                {/* Back to Sign In */}
                                <View className="flex-row justify-center mt-6">
                                    <Text className="text-gray-500 text-sm">Remember your password? </Text>
                                    <TouchableOpacity onPress={() => router.replace('/')}>
                                        <Text className="text-blue-600 font-semibold text-sm">Sign In</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        ) : (
                            /* Success Confirmation */
                            <View className="items-center">
                                <View className="w-16 h-16 bg-green-100 rounded-full items-center justify-center mb-4">
                                    <Ionicons name="checkmark-circle" size={44} color="#16a34a" />
                                </View>

                                <Text className="text-2xl font-bold text-slate-900 text-center mb-2">
                                    Check Your Email
                                </Text>

                                <Text className="text-sm text-slate-600 text-center mb-1 leading-5">
                                    We sent a password reset link to:
                                </Text>
                                <Text className="text-sm font-bold text-blue-600 text-center mb-4">
                                    {email}
                                </Text>

                                <Text className="text-xs text-slate-500 text-center mb-6 leading-5 px-2">
                                    Click the link in the email to set a new password, then return here to log in. Don't forget to check your spam/junk folder.
                                </Text>

                                {/* Open Email App Button */}
                                <TouchableOpacity
                                    className="w-full bg-blue-600 p-4 rounded-lg items-center mb-3 shadow-sm flex-row justify-center"
                                    onPress={handleOpenEmailApp}
                                >
                                    <Ionicons name="mail" size={20} color="#fff" style={{ marginRight: 8 }} />
                                    <Text className="text-white font-bold text-base">Open Email App</Text>
                                </TouchableOpacity>

                                {/* Back to Login Button */}
                                <TouchableOpacity
                                    className="w-full border border-gray-300 p-3.5 rounded-lg items-center mb-4 active:bg-gray-50"
                                    onPress={() => router.replace('/')}
                                >
                                    <Text className="text-slate-700 font-semibold text-sm">Back to Sign In</Text>
                                </TouchableOpacity>

                                {/* Resend option */}
                                <View className="flex-row items-center justify-center mt-2">
                                    <Text className="text-gray-500 text-xs">Didn't receive the email? </Text>
                                    {countdown > 0 ? (
                                        <Text className="text-gray-400 text-xs font-medium">
                                            Resend in {countdown}s
                                        </Text>
                                    ) : (
                                        <TouchableOpacity onPress={handleSendResetLink} disabled={loading}>
                                            <Text className="text-blue-600 font-semibold text-xs">Resend Link</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            </View>
                        )}
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}
