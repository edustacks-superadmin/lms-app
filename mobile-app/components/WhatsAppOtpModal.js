import React, { useEffect, useState } from 'react';
import {
    Modal,
    View,
    Text,
    TextInput,
    TouchableOpacity,
    ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getApiUrl } from '../config/organization';

export default function WhatsAppOtpModal({
    visible,
    onClose,
    memberId,
    initialPhone = '',
    onVerified,
}) {
    const [phone, setPhone] = useState(initialPhone);
    const [otp, setOtp] = useState('');
    const [step, setStep] = useState('phone'); // 'phone' | 'otp'
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (visible) {
            const clean = String(initialPhone || '').replace(/^91(?=\d{10}$)/, '');
            setPhone(clean);
            setOtp('');
            setStep('phone');
            setError('');
        }
    }, [visible, initialPhone]);

    const handleSendOtp = async () => {
        const digits = phone.replace(/\D/g, '');
        if (digits.length < 10) {
            setError('Enter a valid 10-digit WhatsApp number');
            return;
        }
        setLoading(true);
        setError('');
        try {
            const res = await fetch(getApiUrl('/api/student/whatsapp-otp'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'send', memberId, phone: digits }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Failed to send OTP');
            }
            setStep('otp');
        } catch (err) {
            setError(err.message || 'Could not send WhatsApp OTP');
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyOtp = async () => {
        const cleanOtp = otp.trim();
        if (!/^\d{6}$/.test(cleanOtp)) {
            setError('Enter the 6-digit OTP sent to your WhatsApp');
            return;
        }
        setLoading(true);
        setError('');
        try {
            const res = await fetch(getApiUrl('/api/student/whatsapp-otp'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'verify', memberId, phone: phone.replace(/\D/g, ''), otp: cleanOtp }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Invalid or expired OTP');
            }
            if (onVerified) onVerified(data.phone);
        } catch (err) {
            setError(err.message || 'OTP verification failed');
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.65)', justifyContent: 'center', padding: 20 }}>
                <View style={{ backgroundColor: '#ffffff', borderRadius: 22, padding: 20 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: '#dcfce7', alignItems: 'center', justifyContent: 'center' }}>
                                <Ionicons name="logo-whatsapp" size={19} color="#16a34a" />
                            </View>
                            <Text style={{ fontSize: 16, fontWeight: '800', color: '#0f172a' }}>
                                Verify WhatsApp
                            </Text>
                        </View>
                        <TouchableOpacity onPress={onClose} style={{ padding: 4 }}>
                            <Ionicons name="close" size={22} color="#64748b" />
                        </TouchableOpacity>
                    </View>

                    <Text style={{ fontSize: 12.5, color: '#475569', lineHeight: 18, marginBottom: 14 }}>
                        {step === 'phone'
                            ? 'Verify your WhatsApp number once to unlock the Free All-TN Scholarship Test and receive your rank & scholarship coupon.'
                            : `Enter the 6-digit OTP sent to WhatsApp (+91 ${phone.replace(/\D/g, '').slice(-10)}).`}
                    </Text>

                    {step === 'phone' ? (
                        <TextInput
                            value={phone}
                            onChangeText={(t) => { setPhone(t); if (error) setError(''); }}
                            placeholder="10-digit WhatsApp number"
                            keyboardType="phone-pad"
                            maxLength={13}
                            style={{
                                backgroundColor: '#f8fafc',
                                borderWidth: 1,
                                borderColor: '#cbd5e1',
                                borderRadius: 12,
                                paddingHorizontal: 14,
                                paddingVertical: 12,
                                fontSize: 15,
                                fontWeight: '700',
                                color: '#0f172a',
                            }}
                        />
                    ) : (
                        <TextInput
                            value={otp}
                            onChangeText={(t) => { setOtp(t); if (error) setError(''); }}
                            placeholder="6-digit OTP"
                            keyboardType="number-pad"
                            maxLength={6}
                            style={{
                                backgroundColor: '#f8fafc',
                                borderWidth: 1,
                                borderColor: '#cbd5e1',
                                borderRadius: 12,
                                paddingHorizontal: 14,
                                paddingVertical: 12,
                                fontSize: 18,
                                fontWeight: '800',
                                letterSpacing: 6,
                                textAlign: 'center',
                                color: '#0f172a',
                            }}
                        />
                    )}

                    {error ? (
                        <Text style={{ fontSize: 12, fontWeight: '600', color: '#dc2626', marginTop: 8 }}>{error}</Text>
                    ) : null}

                    <TouchableOpacity
                        disabled={loading}
                        onPress={step === 'phone' ? handleSendOtp : handleVerifyOtp}
                        style={{
                            marginTop: 14,
                            backgroundColor: '#16a34a',
                            paddingVertical: 13,
                            borderRadius: 12,
                            alignItems: 'center',
                            flexDirection: 'row',
                            justifyContent: 'center',
                            gap: 8,
                        }}
                    >
                        {loading ? (
                            <ActivityIndicator color="#ffffff" size="small" />
                        ) : (
                            <Text style={{ color: '#ffffff', fontSize: 14, fontWeight: '800' }}>
                                {step === 'phone' ? 'Send OTP on WhatsApp' : 'Verify & Start Test'}
                            </Text>
                        )}
                    </TouchableOpacity>

                    {step === 'otp' && (
                        <TouchableOpacity
                            onPress={() => { setStep('phone'); setError(''); }}
                            style={{ marginTop: 10, alignItems: 'center' }}
                        >
                            <Text style={{ fontSize: 12, fontWeight: '700', color: '#2563eb' }}>
                                Change Number / Resend OTP
                            </Text>
                        </TouchableOpacity>
                    )}
                </View>
            </View>
        </Modal>
    );
}
