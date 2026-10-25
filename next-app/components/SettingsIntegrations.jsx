'use client';

import React, { useState, useEffect } from 'react';
import { useInstitute } from '../context/InstituteContext';
import { 
    Save, MessageCircle, CreditCard, ExternalLink, Info, X, 
    Mail, AlertCircle, CheckCircle, RefreshCw, Send, Radio, Smartphone 
} from 'lucide-react';

const SettingsIntegrations = () => {
    const { institute, updateInstituteSettings, loading: contextLoading } = useInstitute();

    // UI State
    const [loading, setLoading] = useState(false);
    const [notification, setNotification] = useState(null);
    const [showGmailHelp, setShowGmailHelp] = useState(false);

    // OpenWA State
    const [openwaStatus, setOpenwaStatus] = useState({
        loading: true,
        connected: false,
        activeSession: null,
        sessions: [],
        gatewayUrl: 'http://43.204.110.87:3000',
        configuredSessionId: '345a5440-f70b-4a67-a75d-bd22c036a2cd',
        error: null
    });
    const [testPhone, setTestPhone] = useState('');
    const [sendingTest, setSendingTest] = useState(false);

    // Form Data
    const [whatsappData, setWhatsappData] = useState({
        whatsapp_url: '',
        openwa_gateway_url: 'http://43.204.110.87:3000',
        openwa_api_key: 'owa_k1_d5c8a47d332844740fac710daf714c311b11edfd464de0b33905ad74ab7b0b4d',
        openwa_session_id: '345a5440-f70b-4a67-a75d-bd22c036a2cd'
    });

    const [razorpayData, setRazorpayData] = useState({
        key_id: '',
        key_secret: ''
    });

    const [gmailData, setGmailData] = useState({
        smtp_user: '',
        smtp_password: ''
    });

    // Fetch OpenWA Status
    const fetchOpenWAStatus = async () => {
        setOpenwaStatus(prev => ({ ...prev, loading: true }));
        try {
            const res = await fetch('/api/admin/whatsapp/status');
            const data = await res.json();
            setOpenwaStatus({
                loading: false,
                connected: !!data.connected,
                activeSession: data.activeSession || null,
                sessions: data.sessions || [],
                gatewayUrl: data.gatewayUrl || 'http://43.204.110.87:3000',
                configuredSessionId: data.configuredSessionId || '',
                error: data.error || null
            });

            if (data.configuredSessionId) {
                setWhatsappData(prev => ({
                    ...prev,
                    openwa_session_id: data.configuredSessionId
                }));
            }
        } catch (err) {
            setOpenwaStatus(prev => ({
                ...prev,
                loading: false,
                connected: false,
                error: err.message
            }));
        }
    };

    // Load data from context
    useEffect(() => {
        if (institute) {
            const openwaConfig = institute.feature_flags?.openwa || {};

            setWhatsappData(prev => ({
                ...prev,
                whatsapp_url: institute.whatsapp_url || '',
                openwa_gateway_url: openwaConfig.gateway_url || prev.openwa_gateway_url,
                openwa_api_key: openwaConfig.api_key || prev.openwa_api_key,
                openwa_session_id: openwaConfig.session_id || prev.openwa_session_id
            }));

            setRazorpayData({
                key_id: institute.razorpay_key_id || '',
                key_secret: institute.razorpay_key_secret || ''
            });

            const gmailCreds = institute.gmail_app_credentials || {};
            setGmailData({
                smtp_user: gmailCreds.smtp_user || institute.smtp_user || '',
                smtp_password: gmailCreds.smtp_password || institute.smtp_password || ''
            });
        }
        fetchOpenWAStatus();
    }, [institute]);

    // Auto-dismiss notification
    useEffect(() => {
        if (notification) {
            const timer = setTimeout(() => setNotification(null), 4000);
            return () => clearTimeout(timer);
        }
    }, [notification]);

    const handleWhatsappChange = (e) => {
        const { name, value } = e.target;
        setWhatsappData(prev => ({ ...prev, [name]: value }));
    };

    const handleRazorpayChange = (e) => {
        const { name, value } = e.target;
        setRazorpayData(prev => ({ ...prev, [name]: value }));
    };

    const handleGmailChange = (e) => {
        const { name, value } = e.target;
        setGmailData(prev => ({ ...prev, [name]: value }));
    };

    const handleSave = async (section) => {
        setLoading(true);
        let result;

        if (section === 'whatsapp') {
            const currentFlags = institute?.feature_flags || {};
            result = await updateInstituteSettings({
                whatsapp_url: whatsappData.whatsapp_url,
                feature_flags: {
                    ...currentFlags,
                    openwa: {
                        gateway_url: whatsappData.openwa_gateway_url,
                        api_key: whatsappData.openwa_api_key,
                        session_id: whatsappData.openwa_session_id
                    }
                }
            });
            fetchOpenWAStatus();
        } else if (section === 'razorpay') {
            result = await updateInstituteSettings({
                razorpay_key_id: razorpayData.key_id,
                razorpay_key_secret: razorpayData.key_secret
            });
        } else if (section === 'gmail') {
            result = await updateInstituteSettings({
                gmail_app_credentials: {
                    smtp_user: gmailData.smtp_user,
                    smtp_password: gmailData.smtp_password
                }
            });
        }

        setLoading(false);
        if (result?.success) {
            let sectionName = 'Settings';
            if (section === 'whatsapp') sectionName = 'WhatsApp & OpenWA';
            else if (section === 'razorpay') sectionName = 'Razorpay';
            else if (section === 'gmail') sectionName = 'Gmail';

            setNotification({ type: 'success', message: `${sectionName} settings saved successfully!` });
        } else {
            setNotification({ type: 'error', message: `Failed to save ${section} settings.` });
        }
    };

    const handleSendTestMessage = async (e) => {
        e.preventDefault();
        if (!testPhone.trim()) {
            setNotification({ type: 'error', message: 'Please enter a test phone number' });
            return;
        }

        setSendingTest(true);
        try {
            const res = await fetch('/api/admin/whatsapp/test', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    phone: testPhone,
                    sessionId: whatsappData.openwa_session_id
                })
            });

            const data = await res.json();
            if (res.ok && data.success) {
                setNotification({ 
                    type: 'success', 
                    message: `Test WhatsApp delivered to ${testPhone} successfully!` 
                });
                setTestPhone('');
            } else {
                setNotification({ 
                    type: 'error', 
                    message: data.error || 'Failed to send test message via OpenWA.' 
                });
            }
        } catch (err) {
            setNotification({ type: 'error', message: err.message });
        } finally {
            setSendingTest(false);
        }
    };

    if (contextLoading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="flex flex-col items-center gap-3">
                    <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-slate-500 font-medium">Loading settings...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex-1 p-8 max-w-5xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-5 duration-300">
            {/* Header */}
            <div>
                <h2 className="text-2xl font-bold text-slate-800 tracking-tight">App Integrations</h2>
                <p className="text-slate-500 text-sm mt-1">Manage your third-party application connections and automation gateways.</p>
            </div>

            {/* Notification */}
            {notification && (
                <div className={`
                    fixed top-5 right-5 z-50 px-6 py-3 rounded-lg shadow-lg flex items-center gap-3 text-sm font-medium animate-in slide-in-from-right-10 duration-300
                    ${notification.type === 'success'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-red-50 text-red-700 border border-red-200'}
                `}>
                    {notification.type === 'success' ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
                    {notification.message}
                </div>
            )}

            {/* WhatsApp & OpenWA Gateway Integration */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-600 shadow-sm">
                            <MessageCircle size={24} />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-lg font-semibold text-slate-800">WhatsApp & OpenWA Gateway</h2>
                                {openwaStatus.connected ? (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                        Live (Active: +{openwaStatus.activeSession?.phone || 'Connected'})
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                                        Offline / Not Connected
                                    </span>
                                )}
                            </div>
                            <p className="text-sm text-slate-500">Zero-cost automated WhatsApp messaging powered by your self-hosted OpenWA gateway.</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={fetchOpenWAStatus}
                            disabled={openwaStatus.loading}
                            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200 text-xs font-medium flex items-center gap-1.5"
                            title="Refresh Gateway Status"
                        >
                            <RefreshCw size={14} className={openwaStatus.loading ? 'animate-spin' : ''} />
                            Check Health
                        </button>
                        <a
                            href="http://43.204.110.87:3000/sessions"
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg text-xs font-semibold border border-emerald-200 transition-colors"
                        >
                            OpenWA Dashboard <ExternalLink size={13} />
                        </a>
                    </div>
                </div>

                <div className="p-8 space-y-6">
                    {/* Live Session Status Card */}
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-600 uppercase tracking-wider">
                            <span>OpenWA Gateway Status</span>
                            <span className="font-mono text-slate-500">{openwaStatus.gatewayUrl}</span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                            <div className="bg-white p-3 rounded-lg border border-slate-200 flex items-center gap-3">
                                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${openwaStatus.connected ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-400'}`}>
                                    <Smartphone size={20} />
                                </div>
                                <div>
                                    <p className="text-xs text-slate-400 font-medium">Sender Phone Number</p>
                                    <p className="text-sm font-bold text-slate-800">
                                        {openwaStatus.activeSession?.phone ? `+${openwaStatus.activeSession.phone}` : 'No phone connected'}
                                    </p>
                                    <p className="text-[11px] text-slate-500">
                                        Session: {openwaStatus.activeSession?.name || 'default'} ({openwaStatus.activeSession?.status || 'disconnected'})
                                    </p>
                                </div>
                            </div>

                            <div className="bg-white p-3 rounded-lg border border-slate-200 flex items-center gap-3">
                                <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                                    <Radio size={20} />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-xs text-slate-400 font-medium">Available Sessions</p>
                                    <p className="text-sm font-bold text-slate-800 truncate">
                                        {openwaStatus.sessions.length > 0
                                            ? `${openwaStatus.sessions.length} Session(s) Registered`
                                            : 'No sessions found'}
                                    </p>
                                    <p className="text-[11px] text-slate-500 truncate">
                                        Active ID: {whatsappData.openwa_session_id.substring(0, 14)}...
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* OpenWA Configuration Fields */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                        <div className="space-y-1.5">
                            <label className="text-sm font-semibold text-slate-700">OpenWA Gateway URL</label>
                            <input
                                type="url"
                                name="openwa_gateway_url"
                                value={whatsappData.openwa_gateway_url}
                                onChange={handleWhatsappChange}
                                placeholder="http://43.204.110.87:3000"
                                className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-colors text-sm text-slate-900"
                            />
                            <p className="text-xs text-slate-500">Self-hosted OpenWA server endpoint.</p>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-sm font-semibold text-slate-700">Select Active WhatsApp Session</label>
                            {openwaStatus.sessions.length > 0 ? (
                                <select
                                    name="openwa_session_id"
                                    value={whatsappData.openwa_session_id}
                                    onChange={handleWhatsappChange}
                                    className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-colors text-sm text-slate-900"
                                >
                                    {openwaStatus.sessions.map((s) => (
                                        <option key={s.id} value={s.id}>
                                            {s.name} ({s.phone ? `+${s.phone}` : 'No phone'} - {s.status})
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <input
                                    type="text"
                                    name="openwa_session_id"
                                    value={whatsappData.openwa_session_id}
                                    onChange={handleWhatsappChange}
                                    placeholder="345a5440-f70b-4a67-a75d-bd22c036a2cd"
                                    className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-colors text-sm text-slate-900 font-mono text-xs"
                                />
                            )}
                            <p className="text-xs text-slate-500">Pick which phone number sends LMS messages.</p>
                        </div>

                        <div className="space-y-1.5 md:col-span-2">
                            <label className="text-sm font-semibold text-slate-700">OpenWA API Key (X-Api-Key)</label>
                            <input
                                type="password"
                                name="openwa_api_key"
                                value={whatsappData.openwa_api_key}
                                onChange={handleWhatsappChange}
                                placeholder="owa_k1_..."
                                className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-colors text-sm text-slate-900 font-mono"
                            />
                            <p className="text-xs text-slate-500">Secret key used to authorize API calls to OpenWA.</p>
                        </div>

                        <div className="space-y-1.5 md:col-span-2">
                            <label className="text-sm font-semibold text-slate-700">Direct Contact Link / Chat URL</label>
                            <input
                                type="url"
                                name="whatsapp_url"
                                value={whatsappData.whatsapp_url}
                                onChange={handleWhatsappChange}
                                placeholder="https://wa.me/917010056913"
                                className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-colors text-sm text-slate-900"
                            />
                            <p className="text-xs text-slate-500">
                                Static chat link (e.g. <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-700">https://wa.me/917010056913</code>) shown in website footer & support widgets.
                            </p>
                        </div>
                    </div>

                    {/* Live Test Sender Widget */}
                    <div className="p-4 bg-emerald-50/50 border border-emerald-100 rounded-xl space-y-3">
                        <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
                            <Send size={16} />
                            <span>Instant Test Sender</span>
                        </div>
                        <p className="text-xs text-slate-600">
                            Enter your 10-digit mobile number to verify that messages are delivered instantly from your OpenWA gateway.
                        </p>
                        <form onSubmit={handleSendTestMessage} className="flex gap-2 max-w-md">
                            <input
                                type="tel"
                                value={testPhone}
                                onChange={(e) => setTestPhone(e.target.value)}
                                placeholder="Enter mobile number (e.g. 9876543210)"
                                className="flex-1 px-3 py-2 bg-white border border-emerald-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                            />
                            <button
                                type="submit"
                                disabled={sendingTest || !openwaStatus.connected}
                                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                            >
                                {sendingTest ? (
                                    <><div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div> Sending...</>
                                ) : (
                                    <><Send size={14} /> Send Test</>
                                )}
                            </button>
                        </form>
                    </div>

                    <div className="pt-2 flex justify-end">
                        <button
                            onClick={() => handleSave('whatsapp')}
                            disabled={loading}
                            className={`
                                flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white font-medium rounded-lg 
                                hover:bg-emerald-700 focus:ring-4 focus:ring-emerald-500/20 transition-all shadow-sm
                                ${loading ? 'opacity-70 cursor-not-allowed' : ''}
                            `}
                        >
                            <Save size={18} /> Save WhatsApp & OpenWA Settings
                        </button>
                    </div>
                </div>
            </div>

            {/* Razorpay Integration */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex items-center gap-4 bg-slate-50/50">
                    <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center text-blue-600 shadow-sm">
                        <CreditCard size={24} />
                    </div>
                    <div>
                        <h2 className="text-lg font-semibold text-slate-800">Razorpay Payment Gateway</h2>
                        <p className="text-sm text-slate-500">Accept online payments securely.</p>
                    </div>
                    <a
                        href="https://dashboard.razorpay.com/"
                        target="_blank"
                        rel="noreferrer"
                        className="ml-auto flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 transition-colors"
                    >
                        Dashboard <ExternalLink size={14} />
                    </a>
                </div>

                <div className="p-8 space-y-6">
                    <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-slate-700">Key ID</label>
                        <input
                            type="text"
                            name="key_id"
                            value={razorpayData.key_id}
                            onChange={handleRazorpayChange}
                            placeholder="rzp_test_..."
                            className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors text-sm text-slate-900 placeholder:text-slate-400"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-slate-700">Key Secret</label>
                        <input
                            type="password"
                            name="key_secret"
                            value={razorpayData.key_secret}
                            onChange={handleRazorpayChange}
                            placeholder="••••••••••••••••"
                            className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors text-sm text-slate-900 placeholder:text-slate-400"
                        />
                    </div>

                    <div className="pt-2 flex justify-end">
                        <button
                            onClick={() => handleSave('razorpay')}
                            disabled={loading}
                            className={`
                                flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white font-medium rounded-lg 
                                hover:bg-blue-700 focus:ring-4 focus:ring-blue-500/20 transition-all shadow-sm
                                ${loading ? 'opacity-70 cursor-not-allowed' : ''}
                            `}
                        >
                            <Save size={18} /> Save Razorpay Keys
                        </button>
                    </div>
                </div>
            </div>

            {/* Gmail Integration */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex items-center gap-4 bg-slate-50/50">
                    <div className="w-12 h-12 rounded-xl bg-red-100 flex items-center justify-center text-red-600 shadow-sm">
                        <Mail size={24} />
                    </div>
                    <div>
                        <h2 className="text-lg font-semibold text-slate-800">Gmail Integration</h2>
                        <p className="text-sm text-slate-500">Configure Gmail to send automated emails.</p>
                    </div>
                    <a
                        href="https://myaccount.google.com/apppasswords"
                        target="_blank"
                        rel="noreferrer"
                        className="ml-auto flex items-center gap-1.5 text-sm font-medium text-red-600 hover:text-red-700 transition-colors"
                    >
                        Get App Password <ExternalLink size={14} />
                    </a>
                </div>

                <div className="p-8 space-y-6">
                    <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-slate-700">Gmail Address</label>
                        <input
                            type="email"
                            name="smtp_user"
                            value={gmailData.smtp_user}
                            onChange={handleGmailChange}
                            placeholder="your_email@gmail.com"
                            className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-colors text-sm text-slate-900 placeholder:text-slate-400"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <div className="flex justify-between items-center">
                            <label className="text-sm font-semibold text-slate-700">App Password</label>
                            <button
                                onClick={() => setShowGmailHelp(true)}
                                className="text-xs font-medium text-red-600 hover:text-red-700 flex items-center gap-1 transition-colors"
                            >
                                <Info size={14} /> How to create?
                            </button>
                        </div>
                        <input
                            type="password"
                            name="smtp_password"
                            value={gmailData.smtp_password}
                            onChange={handleGmailChange}
                            placeholder="xxxx xxxx xxxx xxxx"
                            className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-colors text-sm text-slate-900 placeholder:text-slate-400"
                        />
                        <p className="text-xs text-slate-500">
                            Use a generated <strong>App Password</strong>, not your regular Gmail password.
                        </p>
                    </div>

                    <div className="pt-2 flex justify-end">
                        <button
                            onClick={() => handleSave('gmail')}
                            disabled={loading}
                            className={`
                                flex items-center gap-2 px-5 py-2.5 bg-red-600 text-white font-medium rounded-lg 
                                hover:bg-red-700 focus:ring-4 focus:ring-red-500/20 transition-all shadow-sm
                                ${loading ? 'opacity-70 cursor-not-allowed' : ''}
                            `}
                        >
                            <Save size={18} /> Save Gmail Settings
                        </button>
                    </div>
                </div>
            </div>

            {/* Help Modal */}
            {showGmailHelp && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200 relative">
                        <button
                            onClick={() => setShowGmailHelp(false)}
                            className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 transition-colors"
                        >
                            <X size={20} />
                        </button>

                        <div className="p-8">
                            <h3 className="text-xl font-bold text-slate-800 mb-6">
                                How to create an App Password
                            </h3>

                            <div className="space-y-6">
                                <div className="flex gap-4">
                                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-600 text-sm">1</div>
                                    <div>
                                        <p className="font-semibold text-slate-800 mb-1">Enable 2-Step Verification</p>
                                        <p className="text-sm text-slate-500 leading-relaxed">
                                            Go to your <a href="https://myaccount.google.com/security" target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">Google Account Security</a> settings and ensure 2-Step Verification is turned ON.
                                        </p>
                                    </div>
                                </div>

                                <div className="flex gap-4">
                                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-600 text-sm">2</div>
                                    <div>
                                        <p className="font-semibold text-slate-800 mb-1">Search for "App passwords"</p>
                                        <p className="text-sm text-slate-500 leading-relaxed">
                                            In the search bar at the top of your Google Account page, type "App passwords" and select it.
                                        </p>
                                    </div>
                                </div>

                                <div className="flex gap-4">
                                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-600 text-sm">3</div>
                                    <div>
                                        <p className="font-semibold text-slate-800 mb-1">Create new App Password</p>
                                        <p className="text-sm text-slate-500 leading-relaxed">
                                            Give it any name (e.g., "LMS App") and click <strong>Create</strong>.
                                        </p>
                                    </div>
                                </div>

                                <div className="flex gap-4">
                                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-600 text-sm">4</div>
                                    <div>
                                        <p className="font-semibold text-slate-800 mb-1">Copy & Paste</p>
                                        <p className="text-sm text-slate-500 leading-relaxed">
                                            Copy the 16-character password displayed on your screen and paste it into the <strong>App Password</strong> field here.
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="mt-8 pt-6 border-t border-slate-100">
                                <a
                                    href="https://myaccount.google.com/apppasswords"
                                    target="_blank"
                                    rel="noreferrer"
                                    className="block w-full py-2.5 bg-blue-600 text-white text-center font-medium rounded-lg hover:bg-blue-700 transition-colors shadow-sm"
                                >
                                    Go to App Passwords Settings
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default SettingsIntegrations;
