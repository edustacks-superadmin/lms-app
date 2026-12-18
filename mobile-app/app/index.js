import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, Alert, ActivityIndicator, KeyboardAvoidingView, ScrollView, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { supabase } from '../lib/supabase';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import { recordSession, checkSessionValidity, isRecordingSession } from '../lib/sessionService';
import { ORG_CONFIG } from '../config/organization';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';

export default function LoginScreen() {
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [loginMode, setLoginMode] = useState('password'); // 'password' | 'otp'
    const [otpSent, setOtpSent] = useState(false);
    const [otpCode, setOtpCode] = useState('');
    const [allowGoogleLogin, setAllowGoogleLogin] = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);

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

        // Check institute Google Login setting
        supabase
            .from('institute_settings')
            .select('allow_google_login')
            .eq('id', ORG_CONFIG.id)
            .single()
            .then(({ data }) => {
                if (data?.allow_google_login) setAllowGoogleLogin(true);
            })
            .catch(() => {});

        // Handle OAuth deep-link callback
        const handleOAuthUrl = async (incomingUrl) => {
            if (!incomingUrl) return;
            try {
                const hashPart = incomingUrl.split('#')[1] || '';
                const queryPart = incomingUrl.split('?')[1]?.split('#')[0] || '';
                const hashParams = new URLSearchParams(hashPart);
                const queryParams = new URLSearchParams(queryPart);

                const accessToken = hashParams.get('access_token');
                const refreshToken = hashParams.get('refresh_token');
                const code = queryParams.get('code');

                let user = null;
                if (accessToken && refreshToken) {
                    const { data, error } = await supabase.auth.setSession({
                        access_token: accessToken,
                        refresh_token: refreshToken,
                    });
                    if (error) throw error;
                    user = data?.user;
                } else if (code) {
                    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
                    if (error) throw error;
                    user = data?.user;
                } else {
                    return;
                }

                if (user) {
                    const { data: memberData } = await supabase
                        .from('members')
                        .select('id')
                        .eq('email', user.email)
                        .eq('institute_id', ORG_CONFIG.id)
                        .single();

                    if (!memberData) {
                        await supabase.auth.signOut();
                        Alert.alert('Access Denied', 'You are not a registered member of this institute.');
                        setGoogleLoading(false);
                        return;
                    }
                    await recordSession(user.id);
                    setGoogleLoading(false);
                    router.replace('/home');
                }
            } catch (err) {
                console.warn('OAuth callback error:', err);
                Alert.alert('Google Sign-In Failed', err?.message || 'Please try again.');
                setGoogleLoading(false);
            }
        };

        const linkSub = Linking.addEventListener('url', (event) => handleOAuthUrl(event.url));
        Linking.getInitialURL().then((initialUrl) => {
            if (initialUrl) handleOAuthUrl(initialUrl);
        });

        // Listen for explicit sign-in events (skip while signInWithEmail / OTP / OAuth is recording session)
        const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
            if (session && event === 'SIGNED_IN') {
                if (isRecordingSession()) return;
                const isValid = await checkSessionValidity();
                if (isValid) {
                    router.replace('/home');
                }
            }
        });

        return () => {
            subscription.unsubscribe();
            linkSub.remove();
        };
    }, []);

    async function signInWithEmail() {
        if (!email.trim() || !password) {
            Alert.alert("Missing Fields", "Please enter your email and password.");
            return;
        }

        setLoading(true);
        try {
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
                            await Promise.race([
                                recordSession(retry.data.user.id),
                                new Promise((r) => setTimeout(r, 4000))
                            ]);
                            router.replace('/home');
                            return;
                        }
                    }
                } catch (migrateErr) {
                    console.warn('Migration login attempt error:', migrateErr);
                }

                if (!migrated) {
                    Alert.alert("Login Failed", error.message);
                }
            } else {
                // Record session after successful login (with 4s safety cap so login never hangs)
                if (data?.user) {
                    await Promise.race([
                        recordSession(data.user.id),
                        new Promise((r) => setTimeout(r, 4000))
                    ]);
                }
                router.replace('/home');
            }
        } catch (err) {
            Alert.alert("Login Failed", err?.message || "Something went wrong. Please try again.");
        } finally {
            setLoading(false);
        }
    }

    async function signInWithGoogle() {
        setGoogleLoading(true);
        try {
            const redirectTo = 'maheshiesacademy://auth-callback';
            const { data, error } = await supabase.auth.signInWithOAuth({
                provider: 'google',
                options: {
                    redirectTo,
                    skipBrowserRedirect: true,
                    queryParams: { prompt: 'select_account' },
                },
            });
            if (error) throw error;
            if (data?.url) {
                await Linking.openURL(data.url);
            }
        } catch (err) {
            console.warn('Google login error:', err);
            Alert.alert('Google Sign-In Failed', err?.message || 'Could not start Google sign-in.');
            setGoogleLoading(false);
        }
    }

    async function sendEmailOtp() {
        if (!email.trim()) {
            Alert.alert('Missing Email', 'Please enter your email address.');
            return;
        }
        setLoading(true);
        try {
            const prepRes = await fetch(`${ORG_CONFIG.webUrl}/api/auth/prepare-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: email.trim(), instituteId: ORG_CONFIG.id }),
            });
            const prepData = await prepRes.json();
            if (!prepRes.ok || !prepData?.success) {
                throw new Error(prepData?.error || 'Could not send login code for this email.');
            }
            setOtpSent(true);
            Alert.alert('Code Sent', 'A login code has been sent to your email.');
        } catch (err) {
            Alert.alert('Could Not Send Code', err?.message || 'Ensure this email is registered.');
        } finally {
            setLoading(false);
        }
    }

    async function verifyEmailOtp() {
        if (!email.trim() || otpCode.trim().length < 6) {
            Alert.alert('Invalid Code', 'Please enter the 6-digit code sent to your email.');
            return;
        }
        setLoading(true);
        try {
            const { data, error } = await supabase.auth.verifyOtp({
                email: email.trim(),
                token: otpCode.trim(),
                type: 'email',
            });
            if (error) throw error;
            if (data?.user) {
                await recordSession(data.user.id);
            }
            setLoading(false);
            router.replace('/home');
        } catch (err) {
            Alert.alert('Verification Failed', err?.message || 'Invalid or expired code.');
            setLoading(false);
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

                    {/* Mode Switcher: Password vs Email OTP */}
                    <View className="flex-row bg-gray-100 rounded-xl p-1 mb-5">
                        <TouchableOpacity
                            onPress={() => { setLoginMode('password'); setOtpSent(false); setOtpCode(''); }}
                            className={`flex-1 py-2.5 rounded-lg items-center ${loginMode === 'password' ? 'bg-white shadow-sm' : ''}`}
                        >
                            <Text className={`text-xs font-bold ${loginMode === 'password' ? 'text-blue-600' : 'text-gray-600'}`}>
                                Password
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={() => setLoginMode('otp')}
                            className={`flex-1 py-2.5 rounded-lg items-center ${loginMode === 'otp' ? 'bg-white shadow-sm' : ''}`}
                        >
                            <Text className={`text-xs font-bold ${loginMode === 'otp' ? 'text-blue-600' : 'text-gray-600'}`}>
                                Email OTP (No Password)
                            </Text>
                        </TouchableOpacity>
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
                                editable={!(loginMode === 'otp' && otpSent)}
                                placeholder="student@example.com"
                                autoCapitalize="none"
                                keyboardType="email-address"
                            />
                        </View>
                    </View>

                    {loginMode === 'password' ? (
                        <>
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
                        </>
                    ) : (
                        <>
                            {otpSent && (
                                <View className="mb-4">
                                    <Text className="mb-2 text-gray-700 font-medium">Email Login Code</Text>
                                    <TextInput
                                        className="w-full border border-blue-500 rounded-lg p-3 bg-gray-50 text-center text-2xl font-bold tracking-widest"
                                        style={{ color: '#0f172a' }}
                                        placeholderTextColor="#94a3b8"
                                        keyboardType="number-pad"
                                        maxLength={8}
                                        value={otpCode}
                                        onChangeText={(t) => setOtpCode(t.replace(/\D/g, ''))}
                                        placeholder="00000000"
                                    />
                                    <TouchableOpacity
                                        onPress={() => { setOtpSent(false); setOtpCode(''); }}
                                        className="mt-2"
                                    >
                                        <Text className="text-blue-600 text-xs font-semibold">Change email or resend code</Text>
                                    </TouchableOpacity>
                                </View>
                            )}
                            <TouchableOpacity
                                className="w-full bg-blue-600 p-4 rounded-lg items-center mt-2"
                                onPress={otpSent ? verifyEmailOtp : sendEmailOtp}
                                disabled={loading}
                            >
                                {loading ? (
                                    <ActivityIndicator color="#fff" />
                                ) : (
                                    <Text className="text-white font-bold text-lg">
                                        {otpSent ? 'Verify Code & Sign In' : 'Send Login Code'}
                                    </Text>
                                )}
                            </TouchableOpacity>
                        </>
                    )}

                    {allowGoogleLogin && (
                        <View className="mt-5">
                            <View className="flex-row items-center mb-4">
                                <View className="flex-1 h-px bg-gray-200" />
                                <Text className="mx-3 text-xs font-semibold text-gray-400 uppercase">Or</Text>
                                <View className="flex-1 h-px bg-gray-200" />
                            </View>
                            <TouchableOpacity
                                className="w-full border border-gray-300 bg-white p-3.5 rounded-lg flex-row items-center justify-center"
                                onPress={signInWithGoogle}
                                disabled={googleLoading}
                            >
                                {googleLoading ? (
                                    <ActivityIndicator color="#2563eb" />
                                ) : (
                                    <>
                                        <Ionicons name="logo-google" size={20} color="#EA4335" style={{ marginRight: 10 }} />
                                        <Text className="text-gray-700 font-semibold text-base">Continue with Google</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </View>
                    )}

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
