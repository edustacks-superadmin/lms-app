import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    Modal,
    TouchableOpacity,
    ScrollView,
    ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getApiUrl } from '../../config/organization';
import FreePreviewUpgradeCard from '../FreePreviewUpgradeCard';

export default function ENotesPracticeModal({
    visible,
    onClose,
    contentId,
    topicIndex = 0,
    moduleTitle = '',
    topicTitle = '',
    topicText = '',
    freePreview = false,
    courseId = null,
    theme,
}) {
    const insets = useSafeAreaInsets();
    const router = useRouter();

    const [activeTab, setActiveTab] = useState('flashcards'); // 'flashcards' | 'quiz'
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [flashcards, setFlashcards] = useState([]);
    const [mcqs, setMcqs] = useState([]);
    const [flippedMap, setFlippedMap] = useState({});
    const [answers, setAnswers] = useState({});

    const loadPracticeData = async (refresh = false) => {
        setLoading(true);
        setError('');
        try {
            const res = await fetch(getApiUrl('/api/student/enotes/practice-mcqs'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contentId,
                    topicIndex,
                    moduleTitle,
                    topicTitle,
                    topicText,
                    refresh,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Could not load practice set');
            }
            setFlashcards(data.flashcards || []);
            setMcqs(data.mcqs || []);
            setFlippedMap({});
            setAnswers({});
            if ((data.flashcards || []).length === 0 && (data.mcqs || []).length > 0) {
                setActiveTab('quiz');
            }
        } catch (err) {
            setError(err.message || 'Failed to generate practice questions');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (visible) {
            setActiveTab('flashcards');
            loadPracticeData(false);
        }
    }, [visible, contentId, topicIndex]);

    const answeredCount = Object.keys(answers).length;
    const correctCount = mcqs.reduce((acc, q, idx) => (answers[idx] === q.correctIndex ? acc + 1 : acc), 0);

    const handleAskAi = (q) => {
        onClose();
        const prompt = `In ${topicTitle || moduleTitle}, explain this MCQ and why the answer is right:\n\n${q.question}`;
        router.push({ pathname: '/(drawer)/chat', params: { q: prompt } });
    };

    return (
        <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
            <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' }}>
                <View
                    style={{
                        backgroundColor: theme.surface,
                        borderTopLeftRadius: 24,
                        borderTopRightRadius: 24,
                        maxHeight: '88%',
                        paddingBottom: Math.max(insets.bottom, 16),
                    }}
                >
                    {/* Header */}
                    <View
                        style={{
                            paddingHorizontal: 18,
                            paddingTop: 14,
                            paddingBottom: 12,
                            borderBottomWidth: 1,
                            borderColor: theme.border,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                        }}
                    >
                        <View style={{ flex: 1, marginRight: 10 }}>
                            <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text }} numberOfLines={1}>
                                {topicTitle || 'Topic Recall & Practice'}
                            </Text>
                            <Text style={{ fontSize: 11.5, color: theme.textMuted, marginTop: 2 }}>
                                Quick formula recall &amp; 5-MCQ check
                            </Text>
                        </View>
                        <TouchableOpacity onPress={onClose} style={{ padding: 6 }}>
                            <Ionicons name="close" size={22} color={theme.text} />
                        </TouchableOpacity>
                    </View>

                    {/* Toggle Tabs: Flashcards / Formula Recall <-> 5-MCQ Quiz */}
                    <View
                        style={{
                            flexDirection: 'row',
                            marginHorizontal: 16,
                            marginTop: 12,
                            padding: 4,
                            borderRadius: 12,
                            backgroundColor: theme.surfaceMuted,
                            borderWidth: 1,
                            borderColor: theme.border,
                        }}
                    >
                        <TouchableOpacity
                            onPress={() => setActiveTab('flashcards')}
                            style={{
                                flex: 1,
                                paddingVertical: 8,
                                borderRadius: 9,
                                alignItems: 'center',
                                backgroundColor: activeTab === 'flashcards' ? theme.accent : 'transparent',
                            }}
                        >
                            <Text
                                style={{
                                    fontSize: 12.5,
                                    fontWeight: '800',
                                    color: activeTab === 'flashcards' ? '#ffffff' : theme.text,
                                }}
                            >
                                ⚡ Formulas &amp; Recall ({flashcards.length})
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => setActiveTab('quiz')}
                            style={{
                                flex: 1,
                                paddingVertical: 8,
                                borderRadius: 9,
                                alignItems: 'center',
                                backgroundColor: activeTab === 'quiz' ? theme.accent : 'transparent',
                            }}
                        >
                            <Text
                                style={{
                                    fontSize: 12.5,
                                    fontWeight: '800',
                                    color: activeTab === 'quiz' ? '#ffffff' : theme.text,
                                }}
                            >
                                🎯 5-MCQ Quiz ({mcqs.length})
                            </Text>
                        </TouchableOpacity>
                    </View>

                    {/* Body */}
                    {loading ? (
                        <View style={{ paddingVertical: 48, alignItems: 'center', gap: 10 }}>
                            <ActivityIndicator size="large" color={theme.accent} />
                            <Text style={{ fontSize: 13, fontWeight: '600', color: theme.textMuted }}>
                                Preparing formulas &amp; MCQs from this topic...
                            </Text>
                        </View>
                    ) : error ? (
                        <View style={{ padding: 24, alignItems: 'center', gap: 12 }}>
                            <Text style={{ fontSize: 13, color: '#dc2626', fontWeight: '600', textAlign: 'center' }}>{error}</Text>
                            <TouchableOpacity
                                onPress={() => loadPracticeData(false)}
                                style={{ backgroundColor: theme.accent, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 }}
                            >
                                <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Retry</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
                            {activeTab === 'flashcards' ? (
                                <>
                                    {flashcards.length === 0 ? (
                                        <Text style={{ textAlign: 'center', color: theme.textMuted, paddingVertical: 20 }}>
                                            No formula cards extracted — switch to 5-MCQ Quiz!
                                        </Text>
                                    ) : (
                                        flashcards.map((card, idx) => {
                                            const flipped = Boolean(flippedMap[idx]);
                                            return (
                                                <TouchableOpacity
                                                    key={idx}
                                                    activeOpacity={0.85}
                                                    onPress={() => setFlippedMap((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                                                    style={{
                                                        backgroundColor: flipped ? theme.takeawayBg : theme.surfaceMuted,
                                                        borderWidth: 1,
                                                        borderColor: flipped ? theme.takeawayAccent : theme.border,
                                                        borderRadius: 14,
                                                        padding: 14,
                                                    }}
                                                >
                                                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                                                        <Text style={{ fontSize: 11, fontWeight: '800', color: theme.accent }}>
                                                            CARD {idx + 1} • {flipped ? 'FORMULA / KEY RULE' : 'TAP TO REVEAL'}
                                                        </Text>
                                                        <Ionicons name="sync" size={14} color={theme.textMuted} />
                                                    </View>
                                                    <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text, lineHeight: 20 }}>
                                                        {flipped ? card.back : card.front}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })
                                    )}

                                    {mcqs.length > 0 && (
                                        <TouchableOpacity
                                            onPress={() => setActiveTab('quiz')}
                                            style={{
                                                marginTop: 6,
                                                backgroundColor: theme.accent,
                                                paddingVertical: 13,
                                                borderRadius: 14,
                                                alignItems: 'center',
                                            }}
                                        >
                                            <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 14 }}>
                                                Ready? Start 5-MCQ Quiz →
                                            </Text>
                                        </TouchableOpacity>
                                    )}
                                </>
                            ) : (
                                <>
                                    {answeredCount === mcqs.length && mcqs.length > 0 && (
                                        <>
                                            <View
                                                style={{
                                                    backgroundColor: '#ecfdf5',
                                                    borderWidth: 1,
                                                    borderColor: '#a7f3d0',
                                                    borderRadius: 14,
                                                    padding: 14,
                                                    flexDirection: 'row',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                }}
                                            >
                                                <Text style={{ fontSize: 14, fontWeight: '800', color: '#065f46' }}>
                                                    🎉 Score: {correctCount} / {mcqs.length}
                                                </Text>
                                                <TouchableOpacity onPress={() => setAnswers({})}>
                                                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#059669' }}>Retry Quiz</Text>
                                                </TouchableOpacity>
                                            </View>
                                            {freePreview && (
                                                <FreePreviewUpgradeCard courseId={courseId} onBeforeNavigate={onClose} />
                                            )}
                                        </>
                                    )}

                                    {mcqs.map((q, qIdx) => {
                                        const picked = answers[qIdx];
                                        const isAnswered = picked !== undefined;
                                        return (
                                            <View
                                                key={q.id || qIdx}
                                                style={{
                                                    backgroundColor: theme.surfaceMuted,
                                                    borderWidth: 1,
                                                    borderColor: theme.border,
                                                    borderRadius: 16,
                                                    padding: 14,
                                                    gap: 8,
                                                }}
                                            >
                                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                                    <Text style={{ fontSize: 11, fontWeight: '800', color: theme.accent }}>
                                                        Q{qIdx + 1} • {q.source === 'pyq' ? 'VERIFIED PYQ' : 'TOPIC CHECK'}
                                                    </Text>
                                                    <TouchableOpacity onPress={() => handleAskAi(q)}>
                                                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.accent }}>
                                                            ✨ Ask AI
                                                        </Text>
                                                    </TouchableOpacity>
                                                </View>

                                                <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text, lineHeight: 20 }}>
                                                    {q.question}
                                                </Text>

                                                {q.options.map((opt, optIdx) => {
                                                    const isSelected = picked === optIdx;
                                                    const isCorrect = optIdx === q.correctIndex;
                                                    let bg = theme.surface;
                                                    let border = theme.border;
                                                    if (isAnswered) {
                                                        if (isCorrect) {
                                                            bg = '#dcfce7';
                                                            border = '#16a34a';
                                                        } else if (isSelected) {
                                                            bg = '#fee2e2';
                                                            border = '#dc2626';
                                                        }
                                                    }
                                                    return (
                                                        <TouchableOpacity
                                                            key={optIdx}
                                                            disabled={isAnswered}
                                                            onPress={() => setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                                                            style={{
                                                                backgroundColor: bg,
                                                                borderWidth: 1,
                                                                borderColor: border,
                                                                borderRadius: 10,
                                                                paddingHorizontal: 12,
                                                                paddingVertical: 10,
                                                                flexDirection: 'row',
                                                                alignItems: 'center',
                                                                gap: 8,
                                                            }}
                                                        >
                                                            <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.textMuted }}>
                                                                {String.fromCharCode(65 + optIdx)}.
                                                            </Text>
                                                            <Text style={{ fontSize: 13, fontWeight: '600', color: theme.text, flex: 1 }}>
                                                                {opt}
                                                            </Text>
                                                        </TouchableOpacity>
                                                    );
                                                })}

                                                {isAnswered && q.explanation ? (
                                                    <View
                                                        style={{
                                                            marginTop: 4,
                                                            backgroundColor: theme.surface,
                                                            borderRadius: 10,
                                                            padding: 10,
                                                            borderWidth: 1,
                                                            borderColor: theme.border,
                                                        }}
                                                    >
                                                        <Text style={{ fontSize: 12, color: theme.text, lineHeight: 17 }}>
                                                            💡 {q.explanation}
                                                        </Text>
                                                    </View>
                                                ) : null}
                                            </View>
                                        );
                                    })}
                                </>
                            )}
                        </ScrollView>
                    )}
                </View>
            </View>
        </Modal>
    );
}
