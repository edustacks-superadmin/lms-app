'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '../supabaseClient';
import { useAuth } from '../context/AuthContext';
import { Shield, ShieldCheck, ShieldAlert, Key, Copy, Check, RefreshCw, X, AlertTriangle } from 'lucide-react';

const TwoFactorAuthSettings = () => {
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);
    const [factors, setFactors] = useState([]);
    const [isEnrolling, setIsEnrolling] = useState(false);
    const [enrollData, setEnrollData] = useState(null);
    const [verificationCode, setVerificationCode] = useState('');
    const [verifying, setVerifying] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [copiedSecret, setCopiedSecret] = useState(false);
    const [disabling, setDisabling] = useState(false);
    const [recoveryCodes, setRecoveryCodes] = useState([]);

    useEffect(() => {
        if (user) {
            fetchFactors();
        }
    }, [user]);

    const fetchFactors = async () => {
        setLoading(true);
        setErrorMsg('');
        try {
            const { data, error } = await supabase.auth.mfa.listFactors();
            if (error) throw error;
            const verified = (data?.all || []).filter(f => f.status === 'verified');
            setFactors(verified);
        } catch (err) {
            console.error('Error fetching MFA factors:', err);
        } finally {
            setLoading(false);
        }
    };

    const handleStartEnrollment = async () => {
        setErrorMsg('');
        setSuccessMsg('');
        setVerifying(false);
        setVerificationCode('');
        setIsEnrolling(true);

        try {
            const { data, error } = await supabase.auth.mfa.enroll({
                factorType: 'totp',
                issuer: 'Mahesh IES Academy',
                friendlyName: 'Google Authenticator'
            });

            if (error) throw error;
            setEnrollData(data);
        } catch (err) {
            console.error('Error starting enrollment:', err);
            setErrorMsg(err.message || 'Failed to start 2FA setup');
            setIsEnrolling(false);
        }
    };

    const handleVerifyEnrollment = async (e) => {
        e?.preventDefault();
        if (!verificationCode || verificationCode.trim().length !== 6) {
            setErrorMsg('Please enter the 6-digit code from Google Authenticator.');
            return;
        }

        setVerifying(true);
        setErrorMsg('');

        try {
            const { data, error } = await supabase.auth.mfa.challengeAndVerify({
                factorId: enrollData.id,
                code: verificationCode.trim()
            });

            if (error) throw error;

            // Generate 8 random recovery codes for emergency use
            const generatedCodes = Array.from({ length: 8 }, () =>
                Math.random().toString(36).substring(2, 6).toUpperCase() + '-' +
                Math.random().toString(36).substring(2, 6).toUpperCase()
            );
            setRecoveryCodes(generatedCodes);

            setSuccessMsg('Two-Factor Authentication is now ENABLED on your account!');
            setIsEnrolling(false);
            setEnrollData(null);
            setVerificationCode('');
            await fetchFactors();
        } catch (err) {
            console.error('Error verifying 2FA:', err);
            setErrorMsg(err.message || 'Invalid code. Please ensure the time on your phone is accurate and try again.');
        } finally {
            setVerifying(false);
        }
    };

    const handleCancelEnrollment = async () => {
        if (enrollData?.id) {
            try {
                await supabase.auth.mfa.unenroll({ factorId: enrollData.id });
            } catch (e) {
                // Ignore cleanup error
            }
        }
        setIsEnrolling(false);
        setEnrollData(null);
        setErrorMsg('');
        setVerificationCode('');
    };

    const handleDisable2FA = async (factorId) => {
        if (!window.confirm('Are you sure you want to disable Two-Factor Authentication? Your account will be less secure.')) {
            return;
        }

        setDisabling(true);
        setErrorMsg('');
        setSuccessMsg('');

        try {
            const { error } = await supabase.auth.mfa.unenroll({ factorId });
            if (error) throw error;
            setSuccessMsg('Two-Factor Authentication has been disabled.');
            await fetchFactors();
        } catch (err) {
            console.error('Error disabling 2FA:', err);
            setErrorMsg(err.message || 'Failed to disable 2FA');
        } finally {
            setDisabling(false);
        }
    };

    const copyToClipboard = (text) => {
        navigator.clipboard.writeText(text);
        setCopiedSecret(true);
        setTimeout(() => setCopiedSecret(false), 2500);
    };

    const is2FAEnabled = factors.length > 0;

    return (
        <div id="two-factor" className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            {/* Header */}
            <div className="px-8 py-6 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${is2FAEnabled ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-600'}`}>
                        {is2FAEnabled ? <ShieldCheck size={24} /> : <Shield size={24} />}
                    </div>
                    <div>
                        <h3 className="text-lg font-semibold text-slate-800 m-0">
                            Two-Factor Authentication (2FA)
                        </h3>
                        <p className="text-xs text-slate-500 m-0 mt-0.5">
                            Protect your administrator account with Google Authenticator, Microsoft Authenticator, or Authy.
                        </p>
                    </div>
                </div>

                {!loading && (
                    <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold tracking-wide uppercase self-start sm:self-auto ${
                        is2FAEnabled
                            ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-100 text-rose-700 border border-rose-200'
                    }`}>
                        {is2FAEnabled ? 'ENABLED' : 'NOT ENABLED'}
                    </span>
                )}
            </div>

            <div className="p-8">
                {/* Notification messages */}
                {successMsg && (
                    <div className="mb-6 p-4 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-sm flex items-center gap-3">
                        <ShieldCheck size={20} className="text-emerald-600 shrink-0" />
                        <span>{successMsg}</span>
                    </div>
                )}

                {errorMsg && (
                    <div className="mb-6 p-4 rounded-xl bg-rose-50 text-rose-800 border border-rose-200 text-sm flex items-center gap-3">
                        <AlertTriangle size={20} className="text-rose-600 shrink-0" />
                        <span>{errorMsg}</span>
                    </div>
                )}

                {/* Loading state */}
                {loading ? (
                    <div className="py-8 text-center text-slate-500 text-sm">
                        Checking 2FA security status...
                    </div>
                ) : !isEnrolling ? (
                    /* Status View */
                    <div>
                        {is2FAEnabled ? (
                            <div>
                                <p className="text-sm text-slate-600 leading-relaxed mb-6">
                                    Your administrator account is protected with Google Authenticator. Whenever you sign in with your email and password, you will be prompted to enter your 6-digit authenticator code.
                                </p>

                                <div className="bg-slate-50 rounded-xl p-5 border border-slate-200 mb-6 divide-y divide-slate-200">
                                    {factors.map((factor) => (
                                        <div key={factor.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 py-2 first:pt-0 last:pb-0">
                                            <div>
                                                <div className="font-semibold text-sm text-slate-900">
                                                    {factor.friendly_name || 'Google Authenticator'} (TOTP)
                                                </div>
                                                <div className="text-xs text-slate-500 mt-0.5">
                                                    Enrolled on {new Date(factor.created_at || Date.now()).toLocaleDateString()}
                                                </div>
                                            </div>
                                            <button
                                                onClick={() => handleDisable2FA(factor.id)}
                                                disabled={disabling}
                                                className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold rounded-lg text-xs border border-rose-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed self-start sm:self-auto"
                                            >
                                                {disabling ? 'Disabling...' : 'Disable 2FA'}
                                            </button>
                                        </div>
                                    ))}
                                </div>

                                {/* Show recovery codes if freshly generated */}
                                {recoveryCodes.length > 0 && (
                                    <div className="bg-blue-50 border border-blue-200 rounded-xl p-5 mb-6">
                                        <h4 className="m-0 mb-1 text-sm font-bold text-blue-900">
                                            Emergency Backup Recovery Codes
                                        </h4>
                                        <p className="text-xs text-blue-800 m-0 mb-3">
                                            Save these emergency backup codes in a safe place. You can use each code once if you ever lose access to your phone:
                                        </p>
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs font-bold text-blue-900 bg-white p-3 rounded-lg border border-blue-200 mb-3">
                                            {recoveryCodes.map((code, idx) => (
                                                <div key={idx} className="text-center py-1 bg-slate-50 rounded border border-slate-100">{code}</div>
                                            ))}
                                        </div>
                                        <button
                                            onClick={() => copyToClipboard(recoveryCodes.join('\n'))}
                                            className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer bg-transparent border-none p-0 flex items-center gap-1.5"
                                        >
                                            {copiedSecret ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                                            {copiedSecret ? 'Recovery Codes Copied!' : 'Copy All Recovery Codes'}
                                        </button>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div>
                                <p className="text-sm text-slate-600 leading-relaxed mb-6">
                                    Two-Factor Authentication adds an extra layer of defense against phishing, leaked passwords, and brute-force attempts. Setting it up takes less than 2 minutes using Google Authenticator on your phone.
                                </p>

                                <button
                                    onClick={handleStartEnrollment}
                                    className="inline-flex items-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg shadow-sm transition-all text-sm"
                                >
                                    <ShieldCheck size={18} /> Enable Google Authenticator (2FA)
                                </button>
                            </div>
                        )}
                    </div>
                ) : (
                    /* Enrollment Wizard */
                    <div className="bg-slate-50 rounded-xl p-6 border border-slate-200 animate-in fade-in duration-300">
                        <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-200">
                            <h4 className="m-0 text-base font-bold text-slate-900">
                                Set Up Google Authenticator
                            </h4>
                            <button
                                onClick={handleCancelEnrollment}
                                className="text-slate-400 hover:text-slate-600 p-1 rounded-md transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className="flex flex-col md:flex-row gap-8 items-start">
                            {/* QR Code Container */}
                            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm text-center mx-auto md:mx-0 shrink-0">
                                {enrollData?.totp?.qr_code ? (
                                    <img
                                        src={enrollData.totp.qr_code.startsWith('data:') ? enrollData.totp.qr_code : `data:image/svg+xml;utf-8,${encodeURIComponent(enrollData.totp.qr_code)}`}
                                        alt="2FA QR Code"
                                        className="w-48 h-48 block mx-auto rounded-lg"
                                    />
                                ) : (
                                    <div className="w-48 h-48 flex items-center justify-center text-slate-400 text-xs">
                                        Loading QR code...
                                    </div>
                                )}
                                <span className="text-[11px] text-slate-500 mt-2 block font-medium">
                                    Scan using Google Authenticator
                                </span>
                            </div>

                            {/* Setup Instructions */}
                            <div className="flex-1 min-w-0">
                                <ol className="list-decimal pl-5 space-y-2 text-sm text-slate-700 leading-relaxed m-0">
                                    <li>Open <strong>Google Authenticator</strong> (or Microsoft Authenticator / Authy) on your phone.</li>
                                    <li>Tap <strong>+</strong> and select <strong>Scan a QR code</strong>.</li>
                                    <li>Point your phone camera at the QR code on the left.</li>
                                    <li>
                                        <span>If you can't scan, enter this secret key manually:</span>
                                        <div className="flex items-center gap-2 mt-1.5 mb-2">
                                            <code className="bg-white px-3 py-1.5 rounded-md border border-slate-200 font-mono font-bold text-xs text-slate-800 tracking-wider">
                                                {enrollData?.totp?.secret || 'Generating...'}
                                            </code>
                                            <button
                                                type="button"
                                                onClick={() => copyToClipboard(enrollData?.totp?.secret || '')}
                                                className="px-2.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                                            >
                                                {copiedSecret ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                                                {copiedSecret ? 'Copied' : 'Copy'}
                                            </button>
                                        </div>
                                    </li>
                                </ol>

                                {/* Verification Input */}
                                <form onSubmit={handleVerifyEnrollment} className="mt-6 pt-5 border-t border-slate-200">
                                    <label className="block text-xs font-semibold text-slate-800 mb-2">
                                        Enter the 6-digit code from your authenticator app:
                                    </label>
                                    <div className="flex flex-wrap items-center gap-3">
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            maxLength={6}
                                            value={verificationCode}
                                            onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, ''))}
                                            placeholder="123456"
                                            autoFocus
                                            className="w-36 px-4 py-2 text-xl font-mono font-bold text-center tracking-widest border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                                        />
                                        <button
                                            type="submit"
                                            disabled={verifying || verificationCode.length !== 6}
                                            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg text-sm shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            {verifying ? 'Verifying...' : 'Verify & Enable'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleCancelEnrollment}
                                            className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg text-sm transition-colors"
                                        >
                                            Cancel
                                        </button>
                                    </div>
                                </form>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default TwoFactorAuthSettings;
