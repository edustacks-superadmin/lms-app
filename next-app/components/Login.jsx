'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import { useInstitute } from '../context/InstituteContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../supabaseClient';
import { recordWebSession } from '../lib/sessionService';
import { Mail, Lock, ArrowRight, Loader2, ShieldCheck, KeyRound } from 'lucide-react';
import Link from 'next/link';

const Login = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [mfaChallenge, setMfaChallenge] = useState(null); // { factorId, email, user }
    const [totpCode, setTotpCode] = useState('');
    const [verifyingMfa, setVerifyingMfa] = useState(false);
    const [loginMode, setLoginMode] = useState('password'); // 'password' | 'otp'
    const [otpSent, setOtpSent] = useState(false);
    const [otpCode, setOtpCode] = useState('');
    const [googleLoading, setGoogleLoading] = useState(false);
    const shownErrorRef = useRef(null);

    const { signIn, signOut } = useAuth();
    const { institute } = useInstitute();
    const { showToast } = useToast();
    const router = useRouter();
    const searchParams = useSearchParams();

    const completeLoginRedirect = async (user, userEmail) => {
        try {
            if (!institute?.id) {
                throw new Error('Institute configuration missing');
            }

            // Strict Check: Validate user belongs to THIS institute
            const { data: memberData, error: memberError } = await supabase
                .from('members')
                .select('role')
                .eq('email', userEmail)
                .eq('institute_id', institute.id)
                .single();

            if (memberError || !memberData) {
                console.error('Login Validation Failed: User not part of institute', institute.id);
                await signOut();
                showToast('Access Denied: You are not a registered member of this institute.', 'error');
                setLoading(false);
                setVerifyingMfa(false);
                return;
            }

            if (memberData?.role === 'student') {
                const redirectUrl = searchParams.get('redirect');
                if (redirectUrl) {
                    router.push(decodeURIComponent(redirectUrl));
                } else {
                    router.push('/student/dashboard');
                }
            } else {
                router.push('/admin'); // Redirect to dashboard for admins/staff
            }
        } catch (err) {
            console.error('Error in completeLoginRedirect:', err);
            if (err.message !== 'Institute configuration missing') {
                await signOut();
            }
            showToast(err.message || 'Login failed. Please try again.', 'error');
            setLoading(false);
            setVerifyingMfa(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        const { data, error } = await signIn(email, password);

        if (error) {
            showToast(error.message || 'Invalid email or password', 'error');
            setLoading(false);
            return;
        }

        // Check if 2FA (TOTP) is required
        try {
            const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
            if (aalData && aalData.nextLevel === 'aal2' && aalData.currentLevel === 'aal1') {
                const { data: factors } = await supabase.auth.mfa.listFactors();
                const totpFactor = (factors?.all || factors?.totp || []).find(f => f.status === 'verified');
                if (totpFactor) {
                    setMfaChallenge({
                        factorId: totpFactor.id,
                        email: email,
                        user: data.user
                    });
                    setLoading(false);
                    return;
                }
            }
        } catch (mfaErr) {
            console.warn('MFA check notice:', mfaErr);
        }

        // No 2FA required -> proceed with login redirect
        await completeLoginRedirect(data.user, email);
    };

    useEffect(() => {
        const errParam = searchParams?.get('error');
        if (!errParam || shownErrorRef.current === errParam) return;
        shownErrorRef.current = errParam;
        if (errParam === 'not_registered') {
            showToast('Access Denied: You are not a registered member of this institute.', 'error');
        } else {
            showToast(errParam, 'error');
        }
    }, [searchParams, showToast]);

    const handleGoogleLogin = async () => {
        setGoogleLoading(true);
        try {
            const redirectParam = searchParams?.get('redirect');
            const callbackUrl = new URL('/auth/callback', window.location.origin);
            if (redirectParam) callbackUrl.searchParams.set('next', redirectParam);

            const { error } = await supabase.auth.signInWithOAuth({
                provider: 'google',
                options: {
                    redirectTo: callbackUrl.toString(),
                    queryParams: { prompt: 'select_account' },
                },
            });
            if (error) throw error;
        } catch (err) {
            console.error('Google login error:', err);
            showToast(err.message || 'Could not start Google sign-in.', 'error');
            setGoogleLoading(false);
        }
    };

    const handleSendOtp = async (e) => {
        e.preventDefault();
        const cleanEmail = email.trim();
        if (!cleanEmail) {
            showToast('Please enter your email address.', 'error');
            return;
        }
        setLoading(true);
        try {
            const prepRes = await fetch('/api/auth/prepare-otp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: cleanEmail, instituteId: institute?.id }),
            });
            const prepData = await prepRes.json();
            if (!prepRes.ok || !prepData?.success) {
                throw new Error(prepData?.error || 'Could not send login code for this email.');
            }
            setOtpSent(true);
            showToast('A login code has been sent to your email.', 'success');
        } catch (err) {
            console.error('Send OTP error:', err);
            showToast(err.message || 'Could not send login code. Ensure this email is registered.', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyOtp = async (e) => {
        e.preventDefault();
        const cleanEmail = email.trim();
        const token = otpCode.trim();
        if (!token || token.length < 6) {
            showToast('Please enter the 6-digit code sent to your email.', 'error');
            return;
        }
        setLoading(true);
        try {
            const { data, error } = await supabase.auth.verifyOtp({
                email: cleanEmail,
                token,
                type: 'email',
            });
            if (error) throw error;
            if (data?.user?.id) {
                await recordWebSession(data.user.id);
            }
            await completeLoginRedirect(data.user, cleanEmail);
        } catch (err) {
            console.error('Verify OTP error:', err);
            showToast(err.message || 'Invalid or expired code. Please try again.', 'error');
            setLoading(false);
        }
    };

    const handleVerifyMfa = async (e) => {
        e.preventDefault();
        const code = totpCode.trim();
        if (!code || code.length !== 6) {
            showToast('Please enter the 6-digit code from Google Authenticator', 'error');
            return;
        }

        setVerifyingMfa(true);
        try {
            const { error } = await supabase.auth.mfa.challengeAndVerify({
                factorId: mfaChallenge.factorId,
                code: code
            });

            if (error) throw error;

            showToast('Two-Factor Authentication verified successfully!', 'success');
            await completeLoginRedirect(mfaChallenge.user, mfaChallenge.email);
        } catch (err) {
            console.error('MFA verify error:', err);
            showToast(err.message || 'Invalid 6-digit code. Please check your app and try again.', 'error');
            setVerifyingMfa(false);
        }
    };

    const handleCancelMfa = async () => {
        try {
            await supabase.auth.signOut();
        } catch (e) {
            // Ignore
        }
        setMfaChallenge(null);
        setTotpCode('');
        setLoading(false);
        setVerifyingMfa(false);
    };

    // Safe config parsing
    const androidConfig = React.useMemo(() => {
        if (!institute?.android_app_config) return null;
        if (typeof institute.android_app_config === 'string') {
            try {
                return JSON.parse(institute.android_app_config);
            } catch (e) {
                return {};
            }
        }
        return institute.android_app_config;
    }, [institute]);

    const playStoreUrl = androidConfig?.playStoreUrl;

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-md w-full space-y-8 bg-white p-8 rounded-2xl shadow-xl border border-gray-100">
                {mfaChallenge ? (
                    /* 2FA Verification View */
                    <div className="animate-in fade-in duration-300">
                        <div className="text-center mb-6">
                            <div className="w-16 h-16 mx-auto mb-4 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center shadow-md">
                                <ShieldCheck size={32} />
                            </div>
                            <h2 className="text-2xl font-bold text-gray-900 tracking-tight">
                                Two-Factor Authentication
                            </h2>
                            <p className="mt-2 text-sm text-gray-600">
                                Enter the 6-digit verification code from Google Authenticator for:
                            </p>
                            <span className="block mt-1 font-semibold text-xs text-slate-800 font-mono">
                                {mfaChallenge.email}
                            </span>
                        </div>

                        <form onSubmit={handleVerifyMfa} className="space-y-6">
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 text-center uppercase tracking-wider mb-2">
                                    6-Digit Authenticator Code
                                </label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    value={totpCode}
                                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                                    placeholder="000000"
                                    autoFocus
                                    className="w-full py-3.5 px-4 text-center text-3xl font-mono font-bold tracking-[0.5em] border-2 border-blue-600 rounded-xl bg-slate-50 text-slate-900 focus:outline-none focus:ring-4 focus:ring-blue-100 transition-all"
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={verifyingMfa || totpCode.length !== 6}
                                className={`w-full py-3 px-4 border border-transparent text-sm font-bold rounded-xl text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all shadow-lg shadow-blue-500/30 ${
                                    (verifyingMfa || totpCode.length !== 6) ? 'opacity-70 cursor-not-allowed' : 'hover:scale-[1.02]'
                                }`}
                            >
                                {verifyingMfa ? 'Verifying Code...' : 'Verify Code & Sign In'}
                            </button>

                            <button
                                type="button"
                                onClick={handleCancelMfa}
                                className="w-full py-2.5 px-4 text-sm font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                            >
                                Cancel & Sign In As Different User
                            </button>
                        </form>
                    </div>
                ) : (
                    /* Standard Login Form */
                    <>
                        {searchParams?.get('reason') === 'session_expired' && (
                            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
                                You were logged out because this account was signed in on another device. Please sign in again.
                            </div>
                        )}
                        {/* Logo & Header */}
                        <div className="text-center animate-in fade-in slide-in-from-bottom-4 duration-700">
                            {institute?.logo_url ? (
                                <div className="mx-auto h-24 w-24 relative mb-6 rounded-2xl overflow-hidden shadow-sm bg-gray-50 p-2">
                                    <img
                                        className="h-full w-full object-contain"
                                        src={institute.logo_url}
                                        alt={institute.name}
                                    />
                                </div>
                            ) : (
                                <div className="mx-auto h-20 w-20 bg-blue-100 rounded-full flex items-center justify-center mb-6">
                                    <span className="text-3xl font-bold text-blue-600">
                                        {(institute?.name || 'A').charAt(0)}
                                    </span>
                                </div>
                            )}
                            <h2 className="mt-2 text-3xl font-extrabold text-gray-900 tracking-tight">
                                Welcome Back
                            </h2>
                            <p className="mt-2 text-sm text-gray-600">
                                Sign in to continue to {institute?.name || 'your account'}
                            </p>
                        </div>

                        {/* Login Mode Switcher (Password vs Email OTP) */}
                        <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1">
                            <button
                                type="button"
                                onClick={() => { setLoginMode('password'); setOtpSent(false); setOtpCode(''); }}
                                className={`py-2 text-xs font-bold rounded-lg transition-all ${loginMode === 'password' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
                            >
                                Password
                            </button>
                            <button
                                type="button"
                                onClick={() => setLoginMode('otp')}
                                className={`py-2 text-xs font-bold rounded-lg transition-all ${loginMode === 'otp' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
                            >
                                Email OTP (No Password)
                            </button>
                        </div>

                        {loginMode === 'password' ? (
                        <form className="mt-6 space-y-6 animate-in fade-in slide-in-from-bottom-5 duration-700 delay-100" onSubmit={handleSubmit}>
                            <div className="space-y-4">
                                <div className="mb-4">
                                    <label htmlFor="email-address" className="block text-sm font-semibold text-gray-700 mb-1">
                                        Email Address
                                    </label>
                                    <input
                                        id="email-address"
                                        name="email"
                                        type="email"
                                        autoComplete="email"
                                        required
                                        className="appearance-none rounded-xl relative block w-full px-4 py-3 border border-gray-300 placeholder-gray-400 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:z-10 sm:text-sm transition-all bg-gray-50 hover:bg-white"
                                        placeholder="name@example.com"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                    />
                                </div>
                                <div>
                                    <label htmlFor="password" className="block text-sm font-semibold text-gray-700 mb-1">
                                        Password
                                    </label>
                                    <input
                                        id="password"
                                        name="password"
                                        type="password"
                                        autoComplete="current-password"
                                        required
                                        className="appearance-none rounded-xl relative block w-full px-4 py-3 border border-gray-300 placeholder-gray-400 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:z-10 sm:text-sm transition-all bg-gray-50 hover:bg-white"
                                        placeholder="••••••••"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                    />
                                </div>
                            </div>

                            {!institute?.disable_forgot_password && (
                                <div className="flex items-center justify-end">
                                    <div className="text-sm">
                                        <Link href="/forgot-password" size="sm" className="font-medium text-blue-600 hover:text-blue-500 hover:underline">
                                            Forgot password?
                                        </Link>
                                    </div>
                                </div>
                            )}

                            <div>
                                <button
                                    type="submit"
                                    disabled={loading}
                                    className={`group relative w-full flex justify-center py-3 px-4 border border-transparent text-sm font-bold rounded-xl text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all hover:scale-[1.02] shadow-lg shadow-blue-500/30 ${loading ? 'opacity-75 cursor-not-allowed' : ''}`}
                                >
                                    {loading ? (
                                        <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                        </svg>
                                    ) : null}
                                    Sign In
                                    {!loading && (
                                        <span className="absolute right-4 inset-y-0 flex items-center pl-3">
                                            <ArrowRight className="h-4 w-4 text-blue-100 group-hover:text-white transition-colors" />
                                        </span>
                                    )}
                                </button>
                            </div>
                        </form>
                        ) : (
                        <form className="mt-6 space-y-5" onSubmit={otpSent ? handleVerifyOtp : handleSendOtp}>
                            <div>
                                <label htmlFor="otp-email" className="block text-sm font-semibold text-gray-700 mb-1">
                                    Email Address
                                </label>
                                <input
                                    id="otp-email"
                                    type="email"
                                    autoComplete="email"
                                    required
                                    disabled={otpSent}
                                    className="appearance-none rounded-xl relative block w-full px-4 py-3 border border-gray-300 placeholder-gray-400 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent sm:text-sm transition-all bg-gray-50 hover:bg-white disabled:opacity-60"
                                    placeholder="name@example.com"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                />
                            </div>
                            {otpSent && (
                                <div>
                                    <label htmlFor="otp-code" className="block text-sm font-semibold text-gray-700 mb-1">
                                        Email Login Code
                                    </label>
                                    <input
                                        id="otp-code"
                                        type="text"
                                        inputMode="numeric"
                                        maxLength={8}
                                        required
                                        autoFocus
                                        className="w-full py-3 px-4 text-center text-2xl font-mono font-bold tracking-[0.3em] border border-blue-400 rounded-xl bg-gray-50 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                        placeholder="00000000"
                                        value={otpCode}
                                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => { setOtpSent(false); setOtpCode(''); }}
                                        className="mt-2 text-xs font-semibold text-blue-600 hover:underline"
                                    >
                                        Change email or resend code
                                    </button>
                                </div>
                            )}
                            <button
                                type="submit"
                                disabled={loading}
                                className={`w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent text-sm font-bold rounded-xl text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all shadow-lg shadow-blue-500/30 ${loading ? 'opacity-75 cursor-not-allowed' : ''}`}
                            >
                                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                                {otpSent ? 'Verify Code & Sign In' : 'Send Login Code'}
                            </button>
                        </form>
                        )}

                        {institute?.allow_google_login && (
                            <div className="mt-5">
                                <div className="relative mb-4">
                                    <div className="absolute inset-0 flex items-center">
                                        <div className="w-full border-t border-gray-200" />
                                    </div>
                                    <div className="relative flex justify-center text-xs uppercase">
                                        <span className="bg-white px-2 text-gray-400 font-semibold">Or</span>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleGoogleLogin}
                                    disabled={googleLoading}
                                    className="w-full flex items-center justify-center gap-3 py-3 px-4 border border-gray-300 rounded-xl bg-white hover:bg-gray-50 text-sm font-semibold text-gray-700 shadow-sm transition-all disabled:opacity-60"
                                >
                                    {googleLoading ? (
                                        <Loader2 className="h-4 w-4 animate-spin text-gray-600" />
                                    ) : (
                                        <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                                            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                                            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                                            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                                            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                                        </svg>
                                    )}
                                    Continue with Google
                                </button>
                            </div>
                        )}

                        <div className="mt-6 text-center">
                            <p className="text-sm text-gray-600">
                                Don't have an account?{' '}
                                <button
                                    onClick={() => router.push('/signup')}
                                    className="font-bold text-blue-600 hover:text-blue-500 hover:underline transition-all"
                                >
                                    Create account
                                </button>
                            </p>
                        </div>

                        {/* Mobile App Download Section */}
                        <div className="mt-5 pt-5 border-t border-gray-100 flex flex-col items-center animate-in fade-in slide-in-from-bottom-2 duration-500">
                            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
                                Download Our Mobile App
                            </p>

                            <div className="flex flex-col items-center gap-3">
                                {/* Google Play Badge */}
                                <a
                                    href={playStoreUrl || '#'}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="transition-transform hover:scale-105"
                                >
                                    <img
                                        src="https://upload.wikimedia.org/wikipedia/commons/7/78/Google_Play_Store_badge_EN.svg"
                                        alt="Get it on Google Play"
                                        className="h-12"
                                    />
                                </a>

                                {/* QR Code */}
                                <div className="p-2 bg-white rounded-xl border border-gray-100 shadow-sm">
                                    <img
                                        src={`https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(playStoreUrl || 'https://play.google.com/store/apps')}&bgcolor=ffffff`}
                                        alt="Scan to Download"
                                        className="w-24 h-24"
                                        loading="lazy"
                                    />
                                </div>
                                <p className="text-[10px] text-gray-400">Scan to download</p>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default Login;
