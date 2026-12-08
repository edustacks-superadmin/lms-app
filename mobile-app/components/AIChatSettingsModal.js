import React, { useState, useEffect } from 'react';
import {
    Modal,
    View,
    Text,
    TextInput,
    TouchableOpacity,
    ScrollView,
    KeyboardAvoidingView,
    Platform,
    Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const EXAM_OPTIONS = [
    'TNPSC AE (Code 398)',
    'TNPSC JDO (443/509)',
    'GATE Civil',
    'APPSC AEE',
    'SSC JE',
    'RRB JE',
    'IES / ESE',
    'TNPSC GS',
];

const QUALIFICATION_OPTIONS = [
    'B.E / B.Tech Civil',
    'Diploma Civil',
    'Other Branch',
];

const STYLE_OPTIONS = [
    { key: 'concise', label: 'Concise & Exam-Focused' },
    { key: 'detailed', label: 'Detailed Step-by-Step' },
    { key: 'formulas', label: 'Formulas & IS Codes' },
];

export const DEFAULT_AI_PREFS = {
    targetExams: [],
    qualification: '',
    responseStyle: 'concise',
    customInstructions: '',
};

export default function AIChatSettingsModal({ visible, onClose, initialPrefs, onSave }) {
    const [targetExams, setTargetExams] = useState([]);
    const [qualification, setQualification] = useState('');
    const [responseStyle, setResponseStyle] = useState('concise');
    const [customInstructions, setCustomInstructions] = useState('');

    useEffect(() => {
        if (!visible) return;
        const p = initialPrefs || DEFAULT_AI_PREFS;
        setTargetExams(Array.isArray(p.targetExams) ? p.targetExams : []);
        setQualification(p.qualification || '');
        setResponseStyle(p.responseStyle || 'concise');
        setCustomInstructions(p.customInstructions || '');
    }, [visible, initialPrefs]);

    const toggleExam = (exam) => {
        setTargetExams((prev) =>
            prev.includes(exam) ? prev.filter((e) => e !== exam) : [...prev, exam]
        );
    };

    const handleReset = () => {
        setTargetExams([]);
        setQualification('');
        setResponseStyle('concise');
        setCustomInstructions('');
    };

    const handleSave = () => {
        onSave?.({
            targetExams,
            qualification,
            responseStyle,
            customInstructions: customInstructions.trim(),
        });
        onClose?.();
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="slide"
            onRequestClose={onClose}
        >
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.5)' }}
            >
                <Pressable style={{ flex: 1 }} onPress={onClose} />
                <View
                    style={{
                        backgroundColor: '#ffffff',
                        borderTopLeftRadius: 24,
                        borderTopRightRadius: 24,
                        paddingHorizontal: 20,
                        paddingTop: 18,
                        paddingBottom: 24,
                        maxHeight: '88%',
                    }}
                >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center' }}>
                                <Ionicons name="settings-outline" size={18} color="#2563eb" />
                            </View>
                            <View>
                                <Text style={{ fontSize: 16, fontWeight: '800', color: '#0f172a' }}>
                                    Personalize Your AI Tutor
                                </Text>
                                <Text style={{ fontSize: 11.5, color: '#64748b' }}>
                                    Tell AI your exam, background &amp; instructions
                                </Text>
                            </View>
                        </View>
                        <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                            <Ionicons name="close" size={22} color="#64748b" />
                        </TouchableOpacity>
                    </View>

                    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                        {/* Target Exams */}
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: 8 }}>
                            Target Exam(s)
                        </Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                            {EXAM_OPTIONS.map((exam) => {
                                const active = targetExams.includes(exam);
                                return (
                                    <TouchableOpacity
                                        key={exam}
                                        onPress={() => toggleExam(exam)}
                                        style={{
                                            paddingHorizontal: 12,
                                            paddingVertical: 7,
                                            borderRadius: 999,
                                            backgroundColor: active ? '#2563eb' : '#f1f5f9',
                                            borderWidth: 1,
                                            borderColor: active ? '#2563eb' : '#e2e8f0',
                                        }}
                                    >
                                        <Text style={{ fontSize: 12.5, fontWeight: '600', color: active ? '#ffffff' : '#334155' }}>
                                            {exam}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {/* Qualification */}
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: 8 }}>
                            Qualification
                        </Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                            {QUALIFICATION_OPTIONS.map((q) => {
                                const active = qualification === q;
                                return (
                                    <TouchableOpacity
                                        key={q}
                                        onPress={() => setQualification(active ? '' : q)}
                                        style={{
                                            paddingHorizontal: 12,
                                            paddingVertical: 7,
                                            borderRadius: 10,
                                            backgroundColor: active ? '#0f172a' : '#f8fafc',
                                            borderWidth: 1,
                                            borderColor: active ? '#0f172a' : '#e2e8f0',
                                        }}
                                    >
                                        <Text style={{ fontSize: 12.5, fontWeight: '600', color: active ? '#ffffff' : '#334155' }}>
                                            {q}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {/* Answer Style */}
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: 8 }}>
                            Preferred Answer Style
                        </Text>
                        <View style={{ gap: 8, marginBottom: 16 }}>
                            {STYLE_OPTIONS.map((opt) => {
                                const active = responseStyle === opt.key;
                                return (
                                    <TouchableOpacity
                                        key={opt.key}
                                        onPress={() => setResponseStyle(opt.key)}
                                        style={{
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            paddingHorizontal: 12,
                                            paddingVertical: 10,
                                            borderRadius: 12,
                                            backgroundColor: active ? '#eff6ff' : '#f8fafc',
                                            borderWidth: 1,
                                            borderColor: active ? '#2563eb' : '#e2e8f0',
                                        }}
                                    >
                                        <Text style={{ fontSize: 13, fontWeight: '600', color: active ? '#1d4ed8' : '#334155' }}>
                                            {opt.label}
                                        </Text>
                                        {active && <Ionicons name="checkmark-circle" size={18} color="#2563eb" />}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {/* About Yourself / Custom Instructions */}
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginBottom: 8 }}>
                            About You &amp; Custom Instructions
                        </Text>
                        <TextInput
                            value={customInstructions}
                            onChangeText={setCustomInstructions}
                            placeholder="e.g., Working professional with 2 hrs/day, weak in Geotech & RCC, explain concepts simply..."
                            placeholderTextColor="#94a3b8"
                            multiline
                            maxLength={600}
                            style={{
                                minHeight: 90,
                                textAlignVertical: 'top',
                                backgroundColor: '#f8fafc',
                                borderWidth: 1,
                                borderColor: '#cbd5e1',
                                borderRadius: 12,
                                padding: 12,
                                fontSize: 13.5,
                                color: '#0f172a',
                                marginBottom: 18,
                            }}
                        />
                    </ScrollView>

                    <View style={{ flexDirection: 'row', gap: 10 }}>
                        <TouchableOpacity
                            onPress={handleReset}
                            style={{
                                paddingHorizontal: 16,
                                height: 46,
                                borderRadius: 12,
                                backgroundColor: '#f1f5f9',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                        >
                            <Text style={{ fontSize: 13.5, fontWeight: '700', color: '#475569' }}>Reset</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={handleSave}
                            style={{
                                flex: 1,
                                height: 46,
                                borderRadius: 12,
                                backgroundColor: '#2563eb',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                        >
                            <Text style={{ fontSize: 14, fontWeight: '800', color: '#ffffff' }}>
                                Save Preferences
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}
