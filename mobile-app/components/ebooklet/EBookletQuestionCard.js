import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import MathWebView from '../MathWebView';
import {
    formatExamBadge,
    cleanSubjectTitle,
    buildGoogleQuestionQuery,
    getCorrectLabelSummary,
} from '../../utils/ebookletHelpers';
import { trackGoogleTopicTap } from '../../lib/confusionTracker';

function EBookletQuestionCard({
    question,
    showSolutions = true,
    textZoom = 1,
    onToggleBookmark,
    onReport,
    onImagePress,
}) {
    const [localRevealed, setLocalRevealed] = useState(false);

    useEffect(() => {
        setLocalRevealed(false);
    }, [question?.id, showSolutions]);

    const revealAnswer = showSolutions || localRevealed;
    const examBadge = formatExamBadge(question.folder_name);
    const subjectLabel = cleanSubjectTitle(
        question.parent_subject
            ? `${question.parent_subject} • ${question.subject}`
            : question.subject
    );
    const correctSummary = getCorrectLabelSummary(question);

    const handleGoogleSearch = () => {
        const q = buildGoogleQuestionQuery(question.question_text, question.options);
        if (!q) return;
        trackGoogleTopicTap({
            topic: subjectLabel,
            fallbackText: q,
            questionId: question.id,
        });
        const url = `https://www.google.com/search?q=${encodeURIComponent(q)}`;
        Linking.openURL(url).catch(() => {});
    };

    return (
        <View
            style={{
                backgroundColor: '#ffffff',
                borderBottomWidth: 1,
                borderBottomColor: '#e2e8f0',
                paddingHorizontal: 10,
                paddingVertical: 12,
            }}
        >
            {/* Top Row: Q# + Exam Badge + Actions */}
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 8,
                    marginBottom: 8,
                }}
            >
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, flex: 1 }}>
                    <View
                        style={{
                            backgroundColor: '#4f46e5',
                            paddingHorizontal: 8,
                            paddingVertical: 3,
                            borderRadius: 7,
                        }}
                    >
                        <Text style={{ color: '#ffffff', fontSize: 11.5, fontWeight: '800' }}>
                            Q{question.position}
                        </Text>
                    </View>

                    {examBadge && (
                        <View
                            style={{
                                backgroundColor: '#f1f5f9',
                                paddingHorizontal: 8,
                                paddingVertical: 3,
                                borderRadius: 7,
                                borderWidth: 1,
                                borderColor: '#e2e8f0',
                                maxWidth: '76%',
                            }}
                        >
                            <Text
                                numberOfLines={1}
                                style={{ color: '#334155', fontSize: 10.5, fontWeight: '700' }}
                            >
                                {examBadge}
                            </Text>
                        </View>
                    )}
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <TouchableOpacity
                        onPress={handleGoogleSearch}
                        style={{
                            width: 30,
                            height: 30,
                            borderRadius: 8,
                            backgroundColor: '#f8fafc',
                            borderWidth: 1,
                            borderColor: '#e2e8f0',
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}
                        accessibilityLabel="Search on Google"
                    >
                        <Ionicons name="logo-google" size={14} color="#475569" />
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => onReport?.(question)}
                        style={{
                            width: 30,
                            height: 30,
                            borderRadius: 8,
                            backgroundColor: '#f8fafc',
                            borderWidth: 1,
                            borderColor: '#e2e8f0',
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}
                        accessibilityLabel="Report question"
                    >
                        <Ionicons name="flag-outline" size={14} color="#64748b" />
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => onToggleBookmark?.(question.id)}
                        style={{
                            width: 30,
                            height: 30,
                            borderRadius: 8,
                            backgroundColor: question.is_bookmarked ? '#fef2f2' : '#f8fafc',
                            borderWidth: 1,
                            borderColor: question.is_bookmarked ? '#fca5a5' : '#e2e8f0',
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}
                        accessibilityLabel="Bookmark question"
                    >
                        <Ionicons
                            name={question.is_bookmarked ? 'bookmark' : 'bookmark-outline'}
                            size={15}
                            color={question.is_bookmarked ? '#dc2626' : '#64748b'}
                        />
                    </TouchableOpacity>
                </View>
            </View>

            {/* Subject Chip */}
            {Boolean(subjectLabel) && (
                <View
                    style={{
                        alignSelf: 'flex-start',
                        backgroundColor: '#eff6ff',
                        borderColor: '#dbeafe',
                        borderWidth: 1,
                        borderRadius: 8,
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        marginBottom: 10,
                    }}
                >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#1d4ed8' }} numberOfLines={1}>
                        {subjectLabel}
                    </Text>
                </View>
            )}

            {/* Question Stem */}
            <View style={{ marginBottom: 10 }}>
                <MathWebView
                    content={question.question_text}
                    isQuestion={true}
                    fontSize={Math.round(15 * textZoom)}
                    onImagePress={onImagePress}
                />
            </View>

            {/* Options */}
            <View style={{ gap: 6, marginBottom: 8 }}>
                {(question.options || []).map((opt, idx) => {
                    const isCorrect = Boolean(opt.is_correct);
                    const highlightGreen = revealAnswer && isCorrect;
                    const label = opt.label ? String(opt.label).toUpperCase() : String.fromCharCode(65 + idx);

                    return (
                        <View
                            key={opt.id || `${question.id}-opt-${idx}`}
                            style={{
                                flexDirection: 'row',
                                alignItems: 'flex-start',
                                paddingHorizontal: 8,
                                paddingVertical: 7,
                                borderRadius: 9,
                                borderWidth: 1,
                                borderColor: highlightGreen ? '#10b981' : '#e2e8f0',
                                backgroundColor: highlightGreen ? '#ecfdf5' : '#f8fafc',
                                gap: 7,
                            }}
                        >
                            <View
                                style={{
                                    width: 24,
                                    height: 24,
                                    borderRadius: 6,
                                    backgroundColor: highlightGreen ? '#059669' : '#e2e8f0',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    marginTop: 1,
                                }}
                            >
                                <Text
                                    style={{
                                        fontSize: 11.5,
                                        fontWeight: '800',
                                        color: highlightGreen ? '#ffffff' : '#334155',
                                    }}
                                >
                                    {label}
                                </Text>
                            </View>

                            <View style={{ flex: 1 }}>
                                <MathWebView
                                    content={opt.text}
                                    isOption={true}
                                    fontSize={Math.round(14 * textZoom)}
                                    onImagePress={onImagePress}
                                />
                            </View>

                            {highlightGreen && (
                                <Ionicons
                                    name="checkmark-circle"
                                    size={18}
                                    color="#059669"
                                    style={{ marginTop: 2 }}
                                />
                            )}
                        </View>
                    );
                })}
            </View>

            {/* Practice Mode Reveal Button */}
            {!revealAnswer && (
                <TouchableOpacity
                    onPress={() => setLocalRevealed(true)}
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        paddingVertical: 9,
                        borderRadius: 10,
                        backgroundColor: '#eef2ff',
                        borderWidth: 1,
                        borderColor: '#c7d2fe',
                    }}
                >
                    <Ionicons name="eye-outline" size={16} color="#4f46e5" />
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#4f46e5' }}>
                        Show Answer & Solution
                    </Text>
                </TouchableOpacity>
            )}

            {/* Correct Answer & Solution Block (Shown by Default) */}
            {revealAnswer && (
                <View
                    style={{
                        marginTop: 4,
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: '#bbf7d0',
                        backgroundColor: '#f0fdf4',
                        padding: 9,
                    }}
                >
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginBottom: question.explanation ? 8 : 0,
                        }}
                    >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Ionicons name="checkmark-circle" size={16} color="#16a34a" />
                            <Text
                                style={{
                                    fontSize: 11,
                                    fontWeight: '800',
                                    color: '#15803d',
                                    textTransform: 'uppercase',
                                    letterSpacing: 0.4,
                                }}
                            >
                                Correct Answer & Solution
                            </Text>
                        </View>
                        {correctSummary && (
                            <View
                                style={{
                                    backgroundColor: '#dcfce7',
                                    paddingHorizontal: 8,
                                    paddingVertical: 2,
                                    borderRadius: 6,
                                    borderWidth: 1,
                                    borderColor: '#86efac',
                                }}
                            >
                                <Text style={{ fontSize: 11, fontWeight: '800', color: '#166534' }}>
                                    Correct: {correctSummary}
                                </Text>
                            </View>
                        )}
                    </View>

                    {Boolean(question.explanation) && (
                        <MathWebView
                            content={question.explanation}
                            fontSize={Math.round(14 * textZoom)}
                            onImagePress={onImagePress}
                        />
                    )}
                </View>
            )}
        </View>
    );
}

export default React.memo(EBookletQuestionCard);
