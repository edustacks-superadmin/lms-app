import React, { useState, useRef } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { WebView } from 'react-native-webview';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system/legacy';
import { Ionicons } from '@expo/vector-icons';
import { getApiUrl } from '../config/organization';

/**
 * Reusable TinyASR on-device voice dictation button for Expo/React Native.
 * Records mic audio via expo-av and transcribes Tamil/English locally inside a
 * 0x0 WebView running TinyASR WASM ($0 API cost).
 */
export default function TinyAsrVoiceButton({
    onTranscript,
    defaultLang = 'ta',
    showLangToggle = true,
    disabled = false,
    isDark = false,
    size = 'md',
}) {
    const [lang, setLang] = useState(defaultLang);
    const [recording, setRecording] = useState(null);
    const [isRecording, setIsRecording] = useState(false);
    const [isBusy, setIsBusy] = useState(false);
    const webRef = useRef(null);
    const reqCounter = useRef(0);
    const pendingRef = useRef({});

    const bridgeUrl = `${getApiUrl()}/tinyasr/bridge.html`;

    const handleToggle = async () => {
        if (disabled || isBusy) return;

        if (isRecording && recording) {
            setIsRecording(false);
            setIsBusy(true);
            try {
                await recording.stopAndUnloadAsync();
                const uri = recording.getURI();
                setRecording(null);
                if (!uri) throw new Error('No audio recorded');

                const b64 = await FileSystem.readAsStringAsync(uri, { encoding: 'base64' });
                const reqId = ++reqCounter.current;

                const text = await new Promise((resolve, reject) => {
                    const timer = setTimeout(() => {
                        delete pendingRef.current[reqId];
                        reject(new Error('Transcription timed out'));
                    }, 90000);
                    pendingRef.current[reqId] = { resolve, reject, timer };
                    const js = `window.transcribeBase64(${reqId}, ${JSON.stringify(b64)}, ${JSON.stringify(lang)}); true;`;
                    webRef.current?.injectJavaScript(js);
                });

                if (text) onTranscript?.(text);
            } catch (err) {
                Alert.alert('Voice Input', err?.message || 'Could not transcribe audio.');
            } finally {
                setIsBusy(false);
            }
            return;
        }

        try {
            const perm = await Audio.requestPermissionsAsync();
            if (!perm.granted) {
                Alert.alert('Permission needed', 'Please allow microphone permission.');
                return;
            }
            await Audio.setAudioModeAsync({
                allowsRecordingIOS: true,
                playsInSilentModeIOS: true,
            });
            const { recording: rec } = await Audio.Recording.createAsync(
                Audio.RecordingOptionsPresets.HIGH_QUALITY
            );
            setRecording(rec);
            setIsRecording(true);
        } catch (err) {
            Alert.alert('Microphone Error', err?.message || 'Could not start recording.');
        }
    };

    const handleMessage = (event) => {
        try {
            const msg = JSON.parse(event.nativeEvent.data || '{}');
            if (msg.type === 'result' && pendingRef.current[msg.reqId]) {
                const { resolve, timer } = pendingRef.current[msg.reqId];
                clearTimeout(timer);
                delete pendingRef.current[msg.reqId];
                resolve(msg.text || '');
            } else if (msg.type === 'error' && pendingRef.current[msg.reqId]) {
                const { reject, timer } = pendingRef.current[msg.reqId];
                clearTimeout(timer);
                delete pendingRef.current[msg.reqId];
                reject(new Error(msg.text || 'TinyASR error'));
            }
        } catch { /* ignore */ }
    };

    const isLg = size === 'lg';
    const btnDim = isLg ? 'w-11 h-11' : 'w-9 h-9';
    const langDim = isLg ? 'h-11 px-3 rounded-xl' : 'px-1.5 py-1 rounded-md';
    const iconSize = isLg ? 20 : 18;

    return (
        <View className="flex-row items-center">
            <View style={{ width: 0, height: 0, overflow: 'hidden', position: 'absolute' }}>
                <WebView
                    ref={webRef}
                    source={{ uri: bridgeUrl }}
                    onMessage={handleMessage}
                    javaScriptEnabled={true}
                    originWhitelist={['*']}
                />
            </View>
            {showLangToggle && (
                <TouchableOpacity
                    onPress={() => !isRecording && !isBusy && setLang((p) => (p === 'ta' ? 'en' : 'ta'))}
                    disabled={isRecording || isBusy || disabled}
                    className={`${langDim} items-center justify-center mr-1.5 border ${
                        isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-100 border-slate-200'
                    }`}
                >
                    <Text className={`${isLg ? 'text-xs' : 'text-[10px]'} font-bold uppercase ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                        {lang}
                    </Text>
                </TouchableOpacity>
            )}
            <TouchableOpacity
                onPress={handleToggle}
                disabled={disabled || isBusy}
                className={`${btnDim} rounded-full items-center justify-center ${
                    isRecording
                        ? 'bg-rose-600'
                        : isDark
                            ? 'bg-slate-800'
                            : 'bg-slate-200'
                }`}
                accessibilityLabel={isRecording ? 'Stop voice dictation' : 'Start voice dictation'}
            >
                {isBusy ? (
                    <ActivityIndicator size="small" color={isDark ? '#e2e8f0' : '#334155'} />
                ) : (
                    <Ionicons
                        name={isRecording ? 'stop' : 'mic-outline'}
                        size={iconSize}
                        color={isRecording ? '#ffffff' : isDark ? '#e2e8f0' : '#334155'}
                    />
                )}
            </TouchableOpacity>
        </View>
    );
}
