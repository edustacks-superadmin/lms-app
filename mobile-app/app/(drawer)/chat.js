import React, { useState, useRef, useEffect } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    FlatList,
    ScrollView,
    Image,
    KeyboardAvoidingView,
    Platform,
    ActivityIndicator,
    Alert,
    Keyboard,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import { getApiUrl } from '../../config/organization';
import * as Clipboard from 'expo-clipboard';
import { sendChatViaBackend, parseRecommendations, getLastModelUsed } from '../../lib/geminiService';
import {
    fetchChatCatalogContext,
    getProductImageUrl,
    getEffectivePrice,
    getOriginalPrice,
} from '../../lib/catalogContextService';
import {
    logAiChatTurn,
    submitAiChatFeedback,
    trackAiProductClick,
} from '../../lib/chatAnalyticsService';
import FormattedChatText from '../../components/FormattedChatText';
import AIChatSettingsModal, { DEFAULT_AI_PREFS } from '../../components/AIChatSettingsModal';

const CHAT_STORAGE_KEY = 'ai_chat_history_v1';
const PREFS_STORAGE_KEY = 'ai_chat_user_profile_v1';
const MAX_STORED_MESSAGES = 40;

const SUGGESTED_PROMPTS = [
    'Compaction vs Consolidation',
    'Which course fits my exam?',
    'Explain Terzaghi 1D consolidation',
    'Give me a Civil Engg practice MCQ',
    'Important IS 456:2000 limits',
];

const createWelcomeMessage = () => ({
    id: '1',
    text: "Hi! I'm your **AI Learning Assistant**. Ask me about Civil Engineering concepts, GATE/IES/AEE exam topics, formulas, or practice MCQs!",
    role: 'ai',
    timestamp: new Date().toISOString(),
});

export default function AIChat() {
    const router = useRouter();
    const { q } = useLocalSearchParams();
    const insets = useSafeAreaInsets();
    const [messages, setMessages] = useState([createWelcomeMessage()]);
    const [isHydrated, setIsHydrated] = useState(false);
    const [inputText, setInputText] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [keyboardHeight, setKeyboardHeight] = useState(0);
    const [copiedId, setCopiedId] = useState(null);
    const [catalogContext, setCatalogContext] = useState(null);
    const [userPrefs, setUserPrefs] = useState(DEFAULT_AI_PREFS);
    const [showSettingsModal, setShowSettingsModal] = useState(false);
    const flatListRef = useRef(null);

    // Load saved AI user preferences
    useEffect(() => {
        AsyncStorage.getItem(PREFS_STORAGE_KEY)
            .then((raw) => {
                if (!raw) return;
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') {
                    setUserPrefs({ ...DEFAULT_AI_PREFS, ...parsed });
                }
            })
            .catch((err) => console.warn('Failed to load AI prefs:', err));
    }, []);

    const handleSavePrefs = async (nextPrefs) => {
        setUserPrefs(nextPrefs);
        try {
            await AsyncStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(nextPrefs));
        } catch (err) {
            console.warn('Failed to save AI prefs:', err);
        }
    };

    const hasCustomPrefs =
        (userPrefs?.targetExams?.length || 0) > 0 ||
        Boolean(userPrefs?.qualification) ||
        userPrefs?.responseStyle !== 'concise' ||
        Boolean(userPrefs?.customInstructions);

    // Pre-fill input when opened via deep link (?q=...)
    useEffect(() => {
        if (q && typeof q === 'string' && q.trim()) {
            setInputText(q.trim());
        }
    }, [q]);

    // Load store catalog & owned products for smart recommendations
    useEffect(() => {
        let mounted = true;
        fetchChatCatalogContext().then((ctx) => {
            if (mounted) setCatalogContext(ctx);
        });
        return () => {
            mounted = false;
        };
    }, []);

    // Load saved chat history on mount
    useEffect(() => {
        let mounted = true;
        (async () => {
            let clearedAt = null;
            try {
                const [raw, storedClearedAt] = await Promise.all([
                    AsyncStorage.getItem(CHAT_STORAGE_KEY),
                    AsyncStorage.getItem('ai_chat_cleared_at_v1'),
                ]);
                clearedAt = storedClearedAt;
                if (mounted && raw) {
                    const parsed = JSON.parse(raw);
                    if (Array.isArray(parsed) && parsed.length > 0) {
                        setMessages(parsed);
                    }
                }
            } catch (err) {
                console.warn('Failed to load chat history:', err);
            } finally {
                if (mounted) setIsHydrated(true);
            }

            try {
                const { data: { session } } = await supabase.auth.getSession();
                if (!mounted || !session?.access_token) return;
                const baseUrl = getApiUrl();
                const historyUrl = clearedAt
                    ? `${baseUrl}/api/student/chat/history?since=${encodeURIComponent(clearedAt)}`
                    : `${baseUrl}/api/student/chat/history`;
                const res = await fetch(historyUrl, {
                    headers: {
                        Authorization: `Bearer ${session.access_token}`,
                    },
                });
                if (!res.ok) return;
                const data = await res.json();
                if (!mounted) return;
                if (data?.success && Array.isArray(data.messages) && data.messages.length > 0) {
                    setMessages([createWelcomeMessage(), ...data.messages]);
                }
            } catch (err) {
                console.warn('Failed to sync chat history:', err);
            }
        })();
        return () => {
            mounted = false;
        };
    }, []);

    // Persist chat history when messages change
    useEffect(() => {
        if (!isHydrated) return;
        const toSave = messages.slice(-MAX_STORED_MESSAGES);
        AsyncStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(toSave)).catch((err) =>
            console.warn('Failed to save chat history:', err)
        );
    }, [messages, isHydrated]);

    const reversedMessages = React.useMemo(() => [...messages].reverse(), [messages]);

    // Handle keyboard show/hide
    useEffect(() => {
        const keyboardDidShowListener = Keyboard.addListener('keyboardDidShow', (e) => {
            setKeyboardHeight(e.endCoordinates.height);
        });
        const keyboardDidHideListener = Keyboard.addListener('keyboardDidHide', () => {
            setKeyboardHeight(0);
        });

        return () => {
            keyboardDidShowListener.remove();
            keyboardDidHideListener.remove();
        };
    }, []);

    const submitPrompt = async (rawText) => {
        const userMessage = rawText.trim();
        if (!userMessage || isLoading) return;

        setInputText('');

        const newUserMessage = {
            id: Date.now().toString(),
            text: userMessage,
            role: 'user',
            timestamp: new Date().toISOString(),
        };

        const historySnapshot = messages.slice(-10).map((msg) => ({
            role: msg.role === 'user' ? 'user' : 'ai',
            text: msg.text,
            isError: !!msg.isError,
        }));

        setMessages((prev) => [...prev, newUserMessage]);
        setIsLoading(true);

        try {
            const backendRes = await sendChatViaBackend(userMessage, historySnapshot, catalogContext, userPrefs);

            let finalText = backendRes.text;
            let resolvedRecs = backendRes.recommendations || [];

            if (!backendRes.fromBackend) {
                let activeCatalog = catalogContext;
                if (!activeCatalog) {
                    activeCatalog = await fetchChatCatalogContext();
                    setCatalogContext(activeCatalog);
                }
                const parsed = parseRecommendations(backendRes.text);
                finalText = parsed.cleanText || backendRes.text;
                resolvedRecs = parsed.recommendations
                    .map((rec) => {
                        const product = activeCatalog?.productsById?.[String(rec.productId)];
                        if (!product) return null;
                        return {
                            productId: product.id,
                            title: product.title,
                            price: product.price,
                            strikethrough_price: product.strikethrough_price,
                            image: product.image,
                            reason: rec.reason,
                        };
                    })
                    .filter(Boolean);
            }

            const aiMsgId = (Date.now() + 1).toString();
            const newAIMessage = {
                id: aiMsgId,
                text: finalText,
                recommendations: resolvedRecs,
                feedback: null,
                logId: backendRes.logId || null,
                role: 'ai',
                timestamp: new Date().toISOString(),
            };

            setMessages((prev) => [...prev, newAIMessage]);

            // Only log client-side if the backend proxy didn't already log this turn
            if (!backendRes.fromBackend) {
                logAiChatTurn({
                    question: userMessage,
                    answer: finalText,
                    recommendedProductIds: resolvedRecs.map((r) => r.productId),
                    modelName: getLastModelUsed(),
                }).then((logId) => {
                    if (!logId) return;
                    setMessages((prev) =>
                        prev.map((m) => (m.id === aiMsgId ? { ...m, logId } : m))
                    );
                });
            }
        } catch (error) {
            console.error('Chat error:', error);
            Alert.alert('Error', error.message || 'Failed to get response. Please try again.');

            const errorMessage = {
                id: (Date.now() + 1).toString(),
                text: error.message || "I'm having trouble connecting right now. Please check your internet connection and try again.",
                role: 'ai',
                timestamp: new Date().toISOString(),
                isError: true,
            };
            setMessages((prev) => [...prev, errorMessage]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleSend = () => submitPrompt(inputText);

    const handleCopy = async (item) => {
        try {
            await Clipboard.setStringAsync(item.text);
            setCopiedId(item.id);
            setTimeout(() => {
                setCopiedId((prev) => (prev === item.id ? null : prev));
            }, 1500);
        } catch (err) {
            console.warn('Copy failed:', err);
        }
    };

    const handleFeedback = (item, value) => {
        const nextFeedback = item.feedback === value ? null : value;
        setMessages((prev) =>
            prev.map((m) => (m.id === item.id ? { ...m, feedback: nextFeedback } : m))
        );
        if (item.logId) {
            submitAiChatFeedback({ logId: item.logId, feedback: nextFeedback });
        }
    };

    const clearChat = () => {
        Alert.alert('Clear Chat', 'Are you sure you want to clear the conversation?', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Clear',
                style: 'destructive',
                onPress: async () => {
                    const fresh = [createWelcomeMessage()];
                    setMessages(fresh);
                    try {
                        await AsyncStorage.setItem('ai_chat_cleared_at_v1', new Date().toISOString());
                        await AsyncStorage.removeItem(CHAT_STORAGE_KEY);
                    } catch (err) {
                        console.warn('Failed to clear chat storage:', err);
                    }
                },
            },
        ]);
    };

    const formatTimestamp = (ts) => {
        const d = ts instanceof Date ? ts : new Date(ts);
        if (Number.isNaN(d.getTime())) return '';
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    const renderMessage = ({ item }) => {
        const isUser = item.role === 'user';
        const isCopied = copiedId === item.id;

        return (
            <View className={`px-4 mb-3 ${isUser ? 'items-end' : 'items-start'}`}>
                <View
                    className={`max-w-[85%] rounded-2xl p-3.5 ${
                        isUser
                            ? 'bg-blue-600'
                            : item.isError
                              ? 'bg-red-50 border border-red-200'
                              : 'bg-white border border-gray-200'
                    }`}
                >
                    <FormattedChatText text={item.text} isUser={isUser} isError={!!item.isError} />
                </View>

                {!isUser && Array.isArray(item.recommendations) && item.recommendations.length > 0 && (
                    <View className="w-[85%] mt-2">
                        {item.recommendations.map((rec) => {
                            const imgUrl = getProductImageUrl(rec.image);
                            const effPrice = getEffectivePrice(rec);
                            const origPrice = getOriginalPrice(rec);

                            return (
                                <TouchableOpacity
                                    key={String(rec.productId)}
                                    activeOpacity={0.85}
                                    onPress={() => {
                                        if (item.logId) {
                                            trackAiProductClick({
                                                logId: item.logId,
                                                productId: rec.productId,
                                            });
                                        }
                                        router.push({
                                            pathname: `/product/${rec.productId}`,
                                            params: { from: '/(drawer)/chat' },
                                        });
                                    }}
                                    className="bg-white border border-blue-200 rounded-2xl p-3 mb-2 flex-row items-center"
                                >
                                    {imgUrl ? (
                                        <Image
                                            source={{ uri: imgUrl }}
                                            className="w-14 h-14 rounded-xl bg-gray-100 mr-3"
                                            resizeMode="cover"
                                        />
                                    ) : (
                                        <View className="w-14 h-14 rounded-xl bg-blue-50 items-center justify-center mr-3">
                                            <Ionicons name="book-outline" size={24} color="#2563eb" />
                                        </View>
                                    )}
                                    <View className="flex-1 mr-2">
                                        <Text className="text-[11px] font-semibold text-blue-600 uppercase">
                                            Recommended for your exam
                                        </Text>
                                        <Text className="text-sm font-bold text-slate-900 mt-0.5" numberOfLines={2}>
                                            {rec.title}
                                        </Text>
                                        {rec.reason ? (
                                            <Text className="text-xs text-slate-500 mt-0.5" numberOfLines={2}>
                                                {rec.reason}
                                            </Text>
                                        ) : null}
                                        <View className="flex-row items-center mt-1">
                                            <Text className="text-sm font-bold text-slate-900">
                                                {effPrice === 0 ? 'Free' : effPrice != null ? `₹${effPrice}` : ''}
                                            </Text>
                                            {origPrice != null && (
                                                <Text className="text-xs text-slate-400 line-through ml-1.5">
                                                    ₹{origPrice}
                                                </Text>
                                            )}
                                        </View>
                                    </View>
                                    <View className="bg-blue-600 px-3 py-1.5 rounded-full">
                                        <Text className="text-xs font-semibold text-white">View</Text>
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                )}

                <View className="flex-row items-center mt-1 px-1">
                    <Text className="text-xs text-slate-400">{formatTimestamp(item.timestamp)}</Text>
                    {!isUser && !item.isError && (
                        <>
                            <TouchableOpacity
                                onPress={() => handleCopy(item)}
                                className="flex-row items-center ml-3 py-0.5"
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            >
                                <Ionicons
                                    name={isCopied ? 'checkmark-outline' : 'copy-outline'}
                                    size={13}
                                    color={isCopied ? '#16a34a' : '#64748b'}
                                />
                                <Text
                                    className={`text-xs ml-1 ${
                                        isCopied ? 'text-green-600 font-medium' : 'text-slate-500'
                                    }`}
                                >
                                    {isCopied ? 'Copied' : 'Copy'}
                                </Text>
                            </TouchableOpacity>
                            {item.id !== '1' && (
                                <View className="flex-row items-center ml-3">
                                    <TouchableOpacity
                                        onPress={() => handleFeedback(item, 'up')}
                                        className="p-1 mr-1"
                                        hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                                    >
                                        <Ionicons
                                            name={item.feedback === 'up' ? 'thumbs-up' : 'thumbs-up-outline'}
                                            size={14}
                                            color={item.feedback === 'up' ? '#16a34a' : '#64748b'}
                                        />
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        onPress={() => handleFeedback(item, 'down')}
                                        className="p-1"
                                        hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                                    >
                                        <Ionicons
                                            name={item.feedback === 'down' ? 'thumbs-down' : 'thumbs-down-outline'}
                                            size={14}
                                            color={item.feedback === 'down' ? '#dc2626' : '#64748b'}
                                        />
                                    </TouchableOpacity>
                                </View>
                            )}
                        </>
                    )}
                </View>
            </View>
        );
    };

    const showSuggestions = messages.length === 1 && !isLoading;

    return (
        <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
            <StatusBar style="dark" />

            <KeyboardAvoidingView
                className="flex-1"
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                {/* Header */}
                <View className="bg-white border-b border-gray-200 px-4 py-3">
                    <View className="flex-row items-center justify-between">
                        <View className="flex-row items-center flex-1">
                            <TouchableOpacity onPress={() => router.back()} className="mr-3">
                                <Ionicons name="arrow-back" size={24} color="#1e293b" />
                            </TouchableOpacity>
                            <View className="w-10 h-10 bg-blue-100 rounded-full items-center justify-center mr-3">
                                <Ionicons name="sparkles" size={20} color="#2563eb" />
                            </View>
                            <View className="flex-1">
                                <Text className="text-lg font-bold text-slate-900">AI Assistant</Text>
                                <Text className="text-xs text-slate-500">Always here to help</Text>
                            </View>
                        </View>
                        <View className="flex-row items-center gap-3">
                            <TouchableOpacity
                                onPress={() => setShowSettingsModal(true)}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                className="relative p-1"
                            >
                                <Ionicons name="settings-outline" size={21} color={hasCustomPrefs ? '#2563eb' : '#64748b'} />
                                {hasCustomPrefs && (
                                    <View className="w-2 h-2 rounded-full bg-blue-600 absolute top-0.5 right-0.5" />
                                )}
                            </TouchableOpacity>
                            <TouchableOpacity onPress={clearChat} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                                <Ionicons name="trash-outline" size={20} color="#64748b" />
                            </TouchableOpacity>
                        </View>
                    </View>
                    {hasCustomPrefs && (
                        <TouchableOpacity
                            onPress={() => setShowSettingsModal(true)}
                            className="mt-2 bg-blue-50 border border-blue-100 rounded-lg px-2.5 py-1 flex-row items-center justify-between"
                        >
                            <Text className="text-[11px] text-blue-700 font-medium flex-1" numberOfLines={1}>
                                Personalized:{' '}
                                {[
                                    userPrefs.targetExams?.join(', '),
                                    userPrefs.qualification,
                                    userPrefs.customInstructions ? 'Custom instructions active' : '',
                                ]
                                    .filter(Boolean)
                                    .join(' • ') || `Style: ${userPrefs.responseStyle}`}
                            </Text>
                            <Text className="text-[11px] text-blue-600 font-bold ml-2">Edit</Text>
                        </TouchableOpacity>
                    )}
                </View>

                {/* Messages */}
                <FlatList
                    ref={flatListRef}
                    data={reversedMessages}
                    inverted
                    renderItem={renderMessage}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={{ paddingVertical: 16, paddingTop: 8 }}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                />

                {/* Suggested quick prompts on fresh chat */}
                {showSuggestions && (
                    <View className="pb-2">
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={{ paddingHorizontal: 16 }}
                            keyboardShouldPersistTaps="handled"
                        >
                            {SUGGESTED_PROMPTS.map((prompt) => (
                                <TouchableOpacity
                                    key={prompt}
                                    onPress={() => submitPrompt(prompt)}
                                    className="bg-white border border-blue-200 rounded-full px-3.5 py-2 mr-2"
                                >
                                    <Text className="text-xs font-medium text-blue-700">{prompt}</Text>
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                    </View>
                )}

                {/* Loading indicator */}
                {isLoading && (
                    <View className="px-4 pb-2 flex-row items-center">
                        <View className="bg-white border border-gray-200 rounded-2xl p-3 flex-row items-center">
                            <ActivityIndicator size="small" color="#2563eb" />
                            <Text className="text-slate-600 text-sm ml-2">Thinking...</Text>
                        </View>
                    </View>
                )}

                {/* Input */}
                <View
                    className="bg-white border-t border-gray-200 px-4 pt-3"
                    style={{
                        marginBottom: keyboardHeight,
                        paddingBottom: keyboardHeight > 0 ? 12 : Math.max(insets.bottom, 12),
                    }}
                >
                    <View className="flex-row items-end">
                        <TextInput
                            className="flex-1 bg-gray-100 rounded-2xl px-4 py-3 text-slate-800 max-h-28"
                            placeholder="Ask me anything..."
                            placeholderTextColor="#94a3b8"
                            value={inputText}
                            onChangeText={setInputText}
                            multiline
                            maxLength={2000}
                            editable={!isLoading}
                        />
                        <TouchableOpacity
                            onPress={handleSend}
                            disabled={!inputText.trim() || isLoading}
                            className={`ml-2 w-12 h-12 rounded-full items-center justify-center ${
                                inputText.trim() && !isLoading ? 'bg-blue-600' : 'bg-gray-300'
                            }`}
                        >
                            <Ionicons name="send" size={20} color="white" />
                        </TouchableOpacity>
                    </View>
                </View>
            </KeyboardAvoidingView>

            <AIChatSettingsModal
                visible={showSettingsModal}
                onClose={() => setShowSettingsModal(false)}
                initialPrefs={userPrefs}
                onSave={handleSavePrefs}
            />
        </SafeAreaView>
    );
}
