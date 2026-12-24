import React, { useState, useEffect } from 'react';
import {
    Modal,
    View,
    Text,
    TextInput,
    TouchableOpacity,
    ActivityIndicator,
    Pressable,
    ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getApiUrl } from '../../config/organization';
import { supabase } from '../../lib/supabase';

const REPORT_TYPES = [
    { id: 'audio_mismatch', label: 'Audio Pronunciation / Slide Mismatch' },
    { id: 'audio_broken', label: 'Audio Not Playing / Cut Off' },
    { id: 'slide_visual_error', label: 'Slide Text / Diagram / Formula Error' },
    { id: 'missing_topic', label: 'Missing Topic / Formula / Concept' },
    { id: 'needs_diagram', label: 'Needs Diagram / Figure (PNG)' },
    { id: 'formatting_issue', label: 'Formatting / Math (LaTeX) Broken' },
    { id: 'factual_error', label: 'Incorrect Formula / Value / Typo' },
    { id: 'other', label: 'Other Suggestion' },
];

export default function ENotesReportModal({
    visible,
    onClose,
    contentId,
    headingIndex,
    headingTitle,
    subHeadings = [],
    defaultSubheading = '',
    defaultReportType = 'missing_topic',
}) {
    const [reportType, setReportType] = useState(defaultReportType);
    const [subheading, setSubheading] = useState(defaultSubheading);
    const [comment, setComment] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [feedback, setFeedback] = useState(null);

    useEffect(() => {
        if (visible) {
            setReportType(defaultReportType || 'missing_topic');
            setSubheading(defaultSubheading || '');
            setComment('');
            setSubmitting(false);
            setFeedback(null);
        }
    }, [visible, contentId, headingIndex, defaultSubheading, defaultReportType]);

    const handleSubmit = async () => {
        if (!contentId || submitting) return;
        setSubmitting(true);
        setFeedback(null);

        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData?.session?.access_token;
            if (!token) {
                throw new Error('Please sign in to submit feedback.');
            }

            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 10000);

            const res = await fetch(`${getApiUrl()}/api/student/enotes/report`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    contentId,
                    headingIndex,
                    headingTitle,
                    subheading: subheading || null,
                    reportType,
                    comment: comment.trim() || null,
                }),
                signal: controller.signal,
            });
            clearTimeout(timer);

            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(data?.error || 'Could not submit feedback.');
            }

            setSubmitting(false);
            setFeedback({ ok: true, text: 'Thank you! Feedback submitted.' });
            setTimeout(() => {
                setFeedback(null);
                onClose();
            }, 800);
        } catch (err) {
            setSubmitting(false);
            setFeedback({
                ok: false,
                text: err?.name === 'AbortError' ? 'Request timed out. Please try again.' : (err?.message || 'Could not submit feedback.'),
            });
        }
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="slide"
            onRequestClose={() => !submitting && onClose()}
        >
            <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
                <Pressable style={{ flex: 1 }} onPress={() => !submitting && onClose()} />
                <View
                    style={{
                        backgroundColor: '#ffffff',
                        borderTopLeftRadius: 24,
                        borderTopRightRadius: 24,
                        padding: 18,
                        paddingBottom: 28,
                        maxHeight: '85%',
                    }}
                >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                        <View style={{ flex: 1, marginRight: 10 }}>
                            <Text style={{ fontSize: 15, fontWeight: '800', color: '#0f172a' }}>
                                Improve This E-Notes Topic
                            </Text>
                            <Text numberOfLines={1} style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                                {headingTitle}
                            </Text>
                        </View>
                        <TouchableOpacity onPress={() => !submitting && onClose()} style={{ padding: 4 }}>
                            <Ionicons name="close" size={22} color="#64748b" />
                        </TouchableOpacity>
                    </View>

                    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 8 }}>
                            What needs improvement?
                        </Text>

                        {REPORT_TYPES.map((opt) => {
                            const selected = reportType === opt.id;
                            return (
                                <TouchableOpacity
                                    key={opt.id}
                                    onPress={() => setReportType(opt.id)}
                                    style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        paddingVertical: 10,
                                        paddingHorizontal: 12,
                                        borderRadius: 12,
                                        borderWidth: 1,
                                        borderColor: selected ? '#4f46e5' : '#e2e8f0',
                                        backgroundColor: selected ? '#eef2ff' : '#ffffff',
                                        marginBottom: 8,
                                        gap: 10,
                                    }}
                                >
                                    <Ionicons
                                        name={selected ? 'radio-button-on' : 'radio-button-off'}
                                        size={18}
                                        color={selected ? '#4f46e5' : '#94a3b8'}
                                    />
                                    <Text style={{ fontSize: 13, fontWeight: selected ? '700' : '500', color: selected ? '#3730a3' : '#334155' }}>
                                        {opt.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}

                        {subHeadings.length > 0 && (
                            <View style={{ marginTop: 6, marginBottom: 10 }}>
                                <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6 }}>
                                    Sub-section (optional)
                                </Text>
                                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                                    <TouchableOpacity
                                        onPress={() => setSubheading('')}
                                        style={{
                                            paddingHorizontal: 10,
                                            paddingVertical: 6,
                                            borderRadius: 999,
                                            borderWidth: 1,
                                            borderColor: !subheading ? '#4f46e5' : '#cbd5e1',
                                            backgroundColor: !subheading ? '#eef2ff' : '#f8fafc',
                                            marginRight: 6,
                                        }}
                                    >
                                        <Text style={{ fontSize: 11.5, fontWeight: '600', color: !subheading ? '#3730a3' : '#475569' }}>
                                            Entire topic
                                        </Text>
                                    </TouchableOpacity>
                                    {subHeadings.map((sh) => {
                                        const active = subheading === sh.title;
                                        return (
                                            <TouchableOpacity
                                                key={sh.id}
                                                onPress={() => setSubheading(sh.title)}
                                                style={{
                                                    paddingHorizontal: 10,
                                                    paddingVertical: 6,
                                                    borderRadius: 999,
                                                    borderWidth: 1,
                                                    borderColor: active ? '#4f46e5' : '#cbd5e1',
                                                    backgroundColor: active ? '#eef2ff' : '#f8fafc',
                                                    marginRight: 6,
                                                }}
                                            >
                                                <Text style={{ fontSize: 11.5, fontWeight: '600', color: active ? '#3730a3' : '#475569' }}>
                                                    {sh.title}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </ScrollView>
                            </View>
                        )}

                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6, marginTop: 4 }}>
                            Details (optional)
                        </Text>
                        <TextInput
                            value={comment}
                            onChangeText={setComment}
                            placeholder="e.g., Circular section missing, or diagram needed..."
                            placeholderTextColor="#94a3b8"
                            multiline
                            numberOfLines={3}
                            style={{
                                borderWidth: 1,
                                borderColor: '#cbd5e1',
                                borderRadius: 12,
                                padding: 10,
                                fontSize: 13,
                                color: '#0f172a',
                                minHeight: 72,
                                textAlignVertical: 'top',
                                marginBottom: 12,
                            }}
                        />

                        {feedback && (
                            <Text
                                style={{
                                    fontSize: 12.5,
                                    fontWeight: '700',
                                    color: feedback.ok ? '#059669' : '#dc2626',
                                    marginBottom: 10,
                                    textAlign: 'center',
                                }}
                            >
                                {feedback.text}
                            </Text>
                        )}

                        <TouchableOpacity
                            onPress={handleSubmit}
                            disabled={submitting}
                            style={{
                                backgroundColor: '#4f46e5',
                                borderRadius: 12,
                                paddingVertical: 13,
                                alignItems: 'center',
                                justifyContent: 'center',
                                opacity: submitting ? 0.6 : 1,
                            }}
                        >
                            {submitting ? (
                                <ActivityIndicator color="#ffffff" size="small" />
                            ) : (
                                <Text style={{ color: '#ffffff', fontSize: 14, fontWeight: '800' }}>
                                    Submit Feedback
                                </Text>
                            )}
                        </TouchableOpacity>
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
}
