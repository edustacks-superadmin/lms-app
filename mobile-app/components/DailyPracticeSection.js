import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    ActivityIndicator,
    NativeModules,
    LayoutAnimation,
    Platform,
    UIManager
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import MathWebView from './MathWebView';
import { getApiUrl, ORG_CONFIG } from '../config/organization';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

function stripHtml(html = '') {
    if (!html) return '';
    return html.replace(/<[^>]*>?/gm, '').replace(/&nbsp;/g, ' ').trim();
}

export default function DailyPracticeSection({ initialTab = 'mcq', onLoaded }) {
    const [activeTab, setActiveTab] = useState(initialTab); // 'mcq' | 'current_affairs'
    const [loading, setLoading] = useState(true);
    const [dailyData, setDailyData] = useState({ current_affairs: null, daily_mcq: null });
    
    // MCQ interaction state
    const [selectedOption, setSelectedOption] = useState(null); // label string e.g. 'B'
    const [showExplanation, setShowExplanation] = useState(false);
    const [isAnswered, setIsAnswered] = useState(false);

    useEffect(() => {
        fetchTodayContent();
    }, []);

    const fetchTodayContent = async () => {
        try {
            setLoading(true);
            let apiUrl = getApiUrl(`/api/daily-content/today?instituteId=${ORG_CONFIG.id}`);
            if (__DEV__) {
                const scriptURL = NativeModules.SourceCode?.scriptURL;
                if (scriptURL) {
                    const address = scriptURL.split('://')[1]?.split('/')[0];
                    const hostname = address?.split(':')[0];
                    if (hostname) apiUrl = `http://${hostname}:3000/api/daily-content/today?instituteId=${ORG_CONFIG.id}`;
                }
            }

            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 9000);
            const res = await fetch(apiUrl, { signal: controller.signal });
            clearTimeout(timer);

            const json = await res.json();
            if (json.success) {
                setDailyData({
                    current_affairs: json.current_affairs,
                    daily_mcq: json.daily_mcq
                });

                // Check if user already answered today's MCQ
                if (json.daily_mcq?.id) {
                    const storageKey = `@daily_mcq_ans_${json.daily_mcq.id}_${json.date}`;
                    const savedAns = await AsyncStorage.getItem(storageKey);
                    if (savedAns) {
                        setSelectedOption(savedAns);
                        setIsAnswered(true);
                        setShowExplanation(true);
                    }
                }

                if (onLoaded) onLoaded(json);
            }
        } catch (err) {
            console.log('[DailyPracticeSection] Fetch error:', err?.message);
        } finally {
            setLoading(false);
        }
    };

    const handleSelectOption = async (optionLabel) => {
        if (isAnswered) return; // Prevent changing answer after submitting
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setSelectedOption(optionLabel);
        setIsAnswered(true);
        setShowExplanation(true);

        if (dailyData.daily_mcq?.id) {
            const storageKey = `@daily_mcq_ans_${dailyData.daily_mcq.id}_${dailyData.daily_mcq.publish_date}`;
            await AsyncStorage.setItem(storageKey, optionLabel);
        }
    };

    const mcq = dailyData.daily_mcq;
    const ca = dailyData.current_affairs;

    // If both are empty and not loading, don't display empty container
    if (!loading && !mcq && !ca) {
        return null;
    }

    const options = mcq?.content_data?.options || [];
    const correctLabel = mcq?.content_data?.answer || options.find(o => o.is_correct)?.label;

    return (
        <View className="mx-6 mb-4 bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
            {/* Header Tabs */}
            <View className="flex-row items-center border-b border-slate-100 bg-slate-50/70 p-1">
                <TouchableOpacity
                    onPress={() => {
                        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                        setActiveTab('mcq');
                    }}
                    className={`flex-1 flex-row items-center justify-center py-2.5 rounded-xl gap-1.5 transition ${
                        activeTab === 'mcq'
                            ? 'bg-white shadow-xs border border-indigo-100'
                            : 'bg-transparent'
                    }`}
                >
                    <View className="w-5 h-5 rounded-full bg-indigo-50 items-center justify-center">
                        <Ionicons
                            name="help-circle"
                            size={14}
                            color={activeTab === 'mcq' ? '#4f46e5' : '#94a3b8'}
                        />
                    </View>
                    <Text
                        className={`text-xs font-bold ${
                            activeTab === 'mcq' ? 'text-indigo-900' : 'text-slate-500'
                        }`}
                    >
                        Question of the Day
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={() => {
                        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                        setActiveTab('current_affairs');
                    }}
                    className={`flex-1 flex-row items-center justify-center py-2.5 rounded-xl gap-1.5 transition ${
                        activeTab === 'current_affairs'
                            ? 'bg-white shadow-xs border border-amber-100'
                            : 'bg-transparent'
                    }`}
                >
                    <View className="w-5 h-5 rounded-full bg-amber-50 items-center justify-center">
                        <Ionicons
                            name="newspaper"
                            size={14}
                            color={activeTab === 'current_affairs' ? '#d97706' : '#94a3b8'}
                        />
                    </View>
                    <Text
                        className={`text-xs font-bold ${
                            activeTab === 'current_affairs' ? 'text-amber-900' : 'text-slate-500'
                        }`}
                    >
                        Daily Current Affairs
                    </Text>
                </TouchableOpacity>
            </View>

            {loading ? (
                <View className="py-8 items-center justify-center">
                    <ActivityIndicator size="small" color="#4f46e5" />
                    <Text className="text-xs text-slate-400 mt-2 font-medium">Loading daily practice...</Text>
                </View>
            ) : activeTab === 'mcq' ? (
                /* Question of the Day Tab */
                mcq ? (
                    <View className="p-4">
                        {/* Subject Badge */}
                        <View className="flex-row items-center justify-between mb-2">
                            <View className="bg-indigo-50 border border-indigo-200/60 px-2.5 py-0.5 rounded-full">
                                <Text className="text-[11px] font-bold text-indigo-700">
                                    {mcq.content_data?.subject_name || 'General Practice'}
                                </Text>
                            </View>
                            <Text className="text-[10px] text-slate-400 font-medium">
                                📅 {mcq.publish_date}
                            </Text>
                        </View>

                        {/* Question Text */}
                        <View className="mb-3">
                            <MathWebView
                                content={mcq.content_data?.question_text || mcq.title}
                                fontSize={14}
                                isQuestion={true}
                                fontWeight={600}
                            />
                        </View>

                        {/* Options List */}
                        <View className="gap-2">
                            {options.map((opt) => {
                                const isSelected = selectedOption === opt.label;
                                const isCorrect = opt.label === correctLabel || opt.is_correct;

                                let optBg = 'bg-slate-50/80 border-slate-200';
                                let badgeBg = 'bg-slate-200 text-slate-700';
                                let textColor = 'text-slate-800';

                                if (isAnswered) {
                                    if (isCorrect) {
                                        optBg = 'bg-emerald-50 border-emerald-400';
                                        badgeBg = 'bg-emerald-500 text-white';
                                        textColor = 'text-emerald-950 font-semibold';
                                    } else if (isSelected && !isCorrect) {
                                        optBg = 'bg-rose-50 border-rose-300';
                                        badgeBg = 'bg-rose-500 text-white';
                                        textColor = 'text-rose-950';
                                    }
                                }

                                return (
                                    <TouchableOpacity
                                        key={opt.label || opt.id}
                                        disabled={isAnswered}
                                        onPress={() => handleSelectOption(opt.label)}
                                        activeOpacity={0.7}
                                        className={`flex-row items-center p-2.5 rounded-xl border ${optBg}`}
                                    >
                                        <View
                                            className={`w-6 h-6 rounded-lg items-center justify-center mr-2.5 ${badgeBg}`}
                                        >
                                            <Text className="text-xs font-bold">
                                                {opt.label}
                                            </Text>
                                        </View>

                                        <View className="flex-1">
                                            {opt.raw_text?.includes('$') || opt.raw_text?.includes('\\') ? (
                                                <MathWebView content={opt.raw_text} fontSize={13} />
                                            ) : (
                                                <Text className={`text-xs ${textColor}`}>
                                                    {opt.text || stripHtml(opt.raw_text)}
                                                </Text>
                                            )}
                                        </View>

                                        {isAnswered && isCorrect && (
                                            <Ionicons name="checkmark-circle" size={18} color="#10b981" />
                                        )}
                                        {isAnswered && isSelected && !isCorrect && (
                                            <Ionicons name="close-circle" size={18} color="#f43f5e" />
                                        )}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {/* Answer Feedback Banner */}
                        {isAnswered && (
                            <View className="mt-3">
                                {selectedOption === correctLabel ? (
                                    <View className="flex-row items-center bg-emerald-100/70 p-2.5 rounded-xl gap-2">
                                        <Ionicons name="sparkles" size={16} color="#047857" />
                                        <Text className="text-xs font-bold text-emerald-900 flex-1">
                                            🎉 Correct! Great job preparing today.
                                        </Text>
                                    </View>
                                ) : (
                                    <View className="flex-row items-center bg-amber-50 p-2.5 rounded-xl gap-2 border border-amber-200">
                                        <Ionicons name="alert-circle" size={16} color="#b45309" />
                                        <Text className="text-xs font-medium text-amber-900 flex-1">
                                            Correct answer is option <Text className="font-bold">{correctLabel}</Text>. Review the solution below!
                                        </Text>
                                    </View>
                                )}

                                {/* Explanation Toggle */}
                                {mcq.content_data?.explanation && (
                                    <View className="mt-2.5">
                                        <TouchableOpacity
                                            onPress={() => {
                                                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                                                setShowExplanation(!showExplanation);
                                            }}
                                            className="flex-row items-center justify-between p-2 bg-slate-100 rounded-lg"
                                        >
                                            <Text className="text-xs font-bold text-slate-700 flex-row items-center">
                                                💡 Explanation & Key Takeaways
                                            </Text>
                                            <Ionicons
                                                name={showExplanation ? "chevron-up" : "chevron-down"}
                                                size={14}
                                                color="#64748b"
                                            />
                                        </TouchableOpacity>

                                        {showExplanation && (
                                            <View className="mt-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                                                <MathWebView
                                                    content={mcq.content_data.explanation}
                                                    fontSize={12}
                                                />
                                            </View>
                                        )}
                                    </View>
                                )}
                            </View>
                        )}
                    </View>
                ) : (
                    <View className="p-6 text-center items-center">
                        <Ionicons name="hourglass-outline" size={24} color="#94a3b8" />
                        <Text className="text-xs text-slate-500 mt-2 font-medium">
                            Today&apos;s question will be dispatched at 6:00 PM IST.
                        </Text>
                    </View>
                )
            ) : (
                /* Daily Current Affairs Tab */
                ca ? (
                    <View className="p-4">
                        <View className="flex-row items-center justify-between mb-2">
                            <View className="bg-amber-100/70 border border-amber-200 px-2.5 py-0.5 rounded-full">
                                <Text className="text-[11px] font-bold text-amber-800">
                                    Current Affairs
                                </Text>
                            </View>
                            <Text className="text-[10px] text-slate-400 font-medium">
                                📅 {ca.publish_date}
                            </Text>
                        </View>

                        <Text className="text-sm font-bold text-slate-900 mb-1">
                            {ca.title}
                        </Text>

                        {ca.summary && (
                            <Text className="text-xs text-slate-500 italic mb-3">
                                {ca.summary}
                            </Text>
                        )}

                        {/* Bullet points */}
                        <View className="space-y-2 gap-2">
                            {ca.content_data?.points && Array.isArray(ca.content_data.points) ? (
                                ca.content_data.points.map((point, index) => (
                                    <View
                                        key={index}
                                        className="flex-row items-start bg-amber-50/40 p-2.5 rounded-xl border border-amber-100"
                                    >
                                        <View className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 mr-2" />
                                        <Text className="text-xs text-slate-800 flex-1 leading-relaxed">
                                            {point}
                                        </Text>
                                    </View>
                                ))
                            ) : (
                                <Text className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-xl">
                                    {ca.content_data?.notes || 'No points recorded for today.'}
                                </Text>
                            )}
                        </View>
                    </View>
                ) : (
                    <View className="p-6 text-center items-center">
                        <Ionicons name="sunny-outline" size={24} color="#d97706" />
                        <Text className="text-xs text-slate-500 mt-2 font-medium">
                            Today&apos;s Current Affairs will be published at 8:00 AM IST.
                        </Text>
                    </View>
                )
            )}
        </View>
    );
}
