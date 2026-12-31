import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    ScrollView,
    ActivityIndicator,
    Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { getApiUrl } from '../../config/organization';
import MathWebView from '../../components/MathWebView';

export default function CustomTestScreen() {
    const router = useRouter();
    const [memberId, setMemberId] = useState(0);
    const [meta, setMeta] = useState(null);
    const [loading, setLoading] = useState(true);
    const [selectedSubjects, setSelectedSubjects] = useState([]);
    const [filter, setFilter] = useState('all');
    const [count, setCount] = useState(10);
    const [mode, setMode] = useState('exam');
    const [examGroup, setExamGroup] = useState('All');
    const [subjectSearch, setSubjectSearch] = useState('');
    const [expandedParentId, setExpandedParentId] = useState(null);
    const [generating, setGenerating] = useState(false);

    // Active test state
    const [sessionToken, setSessionToken] = useState('');
    const [questions, setQuestions] = useState([]);
    const [answers, setAnswers] = useState({});
    const [tutorFeedback, setTutorFeedback] = useState({});
    const [timeLeftSec, setTimeLeftSec] = useState(0);
    const [submitting, setSubmitting] = useState(false);
    const [result, setResult] = useState(null);
    const autoSubmittedRef = useRef(false);

    const apiBase = getApiUrl();

    const loadConfig = async (mId) => {
        setLoading(true);
        try {
            const res = await fetch(`${apiBase}/api/student/custom-test?memberId=${mId}`);
            const d = await res.json();
            if (d.success) {
                setMeta(d);
                if (Array.isArray(d.subjects) && d.subjects.length > 0 && selectedSubjects.length === 0) {
                    setSelectedSubjects([d.subjects[0].id]);
                }
            }
        } catch (e) {
            console.warn('[CustomTest] Config load error:', e?.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        supabase.auth.getUser().then(async ({ data: { user } }) => {
            if (!user?.email) {
                setLoading(false);
                return;
            }
            const { data: m } = await supabase
                .from('members')
                .select('id')
                .eq('email', user.email)
                .maybeSingle();
            const mId = m?.id || 0;
            setMemberId(mId);
            loadConfig(mId);
        });
    }, []);

    const examGroups = useMemo(() => {
        const groups = ['All'];
        for (const s of meta?.subjects || []) {
            if (s.examGroup && !groups.includes(s.examGroup)) groups.push(s.examGroup);
        }
        return groups;
    }, [meta?.subjects]);

    const filteredSubjects = useMemo(() => {
        const q = subjectSearch.trim().toLowerCase();
        return (meta?.subjects || []).filter((s) => {
            if (examGroup !== 'All' && s.examGroup !== examGroup) return false;
            if (!q) return true;
            if (String(s.name || '').toLowerCase().includes(q)) return true;
            return (s.children || []).some((c) => String(c.name || '').toLowerCase().includes(q));
        });
    }, [meta?.subjects, examGroup, subjectSearch]);

    const toggleSubject = (s) => {
        if (s.locked) {
            Alert.alert('Pro Feature', 'Upgrade to any Test Series or Course to unlock all subjects.');
            return;
        }
        setSelectedSubjects((prev) =>
            prev.includes(s.id)
                ? prev.length > 1 ? prev.filter((id) => id !== s.id) : prev
                : [...prev, s.id]
        );
    };

    const handleStart = async () => {
        if (!memberId) {
            Alert.alert('Login Required', 'Please sign in to create a custom test.');
            return;
        }
        setGenerating(true);
        try {
            const res = await fetch(`${apiBase}/api/student/custom-test`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'generate',
                    memberId,
                    subjectIds: selectedSubjects,
                    filter,
                    count,
                    mode,
                }),
            });
            const d = await res.json();
            if (!res.ok || !d.success) {
                Alert.alert('Cannot Start Test', d.error || 'Please try again.');
                return;
            }
            setSessionToken(d.sessionToken);
            setQuestions(d.questions || []);
            setAnswers({});
            setTutorFeedback({});
            setResult(null);
            autoSubmittedRef.current = false;
            setTimeLeftSec(mode === 'exam' ? (d.durationMinutes || 12) * 60 : 0);
        } catch {
            Alert.alert('Network Error', 'Could not reach the server.');
        } finally {
            setGenerating(false);
        }
    };

    useEffect(() => {
        if (mode !== 'exam' || questions.length === 0 || result || timeLeftSec <= 0) return;
        const t = setInterval(() => {
            setTimeLeftSec((prev) => {
                if (prev <= 1) {
                    clearInterval(t);
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
        return () => clearInterval(t);
    }, [mode, questions.length, result, timeLeftSec > 0]);

    useEffect(() => {
        if (mode === 'exam' && questions.length > 0 && !result && timeLeftSec === 0 && !autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            handleSubmit();
        }
    }, [timeLeftSec, mode, questions.length, result]);

    const handlePickOption = async (qId, optId) => {
        setAnswers((p) => ({ ...p, [String(qId)]: optId }));
        if (mode !== 'practice' || tutorFeedback[String(qId)]) return;
        try {
            const res = await fetch(`${apiBase}/api/student/custom-test`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'check_one',
                    sessionToken,
                    questionId: qId,
                    optionId: optId,
                }),
            });
            const d = await res.json();
            if (d?.success) {
                setTutorFeedback((prev) => ({ ...prev, [String(qId)]: d }));
            }
        } catch {}
    };

    const formatTimer = (sec) => {
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };

    const handleSubmit = async () => {
        if (submitting || !sessionToken) return;
        setSubmitting(true);
        try {
            const res = await fetch(`${apiBase}/api/student/custom-test`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'grade', sessionToken, answers }),
            });
            const d = await res.json();
            if (d.success) {
                setResult(d);
                loadConfig(memberId);
            } else {
                Alert.alert('Error', d.error || 'Grading failed.');
            }
        } catch {
            Alert.alert('Error', 'Could not submit test.');
        } finally {
            setSubmitting(false);
        }
    };

    const resetTest = () => {
        setQuestions([]);
        setResult(null);
        setAnswers({});
        setSessionToken('');
    };

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }} edges={['top', 'left', 'right']}>
            <StatusBar style="dark" />
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingHorizontal: 16,
                    paddingVertical: 12,
                    backgroundColor: '#ffffff',
                    borderBottomWidth: 1,
                    borderBottomColor: '#e2e8f0',
                }}
            >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <TouchableOpacity
                        onPress={() => (router.canGoBack() ? router.back() : router.replace('/(drawer)/home'))}
                        style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' }}
                    >
                        <Ionicons name="arrow-back" size={20} color="#0f172a" />
                    </TouchableOpacity>
                    <Text style={{ fontSize: 17, fontWeight: '800', color: '#0f172a' }}>Custom Test Builder</Text>
                </View>
                {questions.length > 0 && !result && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        {mode === 'exam' && (
                            <View style={{ backgroundColor: timeLeftSec <= 60 ? '#fee2e2' : '#eff6ff', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}>
                                <Text style={{ color: timeLeftSec <= 60 ? '#b91c1c' : '#1d4ed8', fontWeight: '800', fontSize: 13 }}>
                                    ⏱️ {formatTimer(timeLeftSec)}
                                </Text>
                            </View>
                        )}
                        <TouchableOpacity
                            onPress={handleSubmit}
                            disabled={submitting}
                            style={{ backgroundColor: '#059669', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 }}
                        >
                            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>
                                {submitting ? 'Grading...' : 'Submit'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                )}
            </View>

            {loading ? (
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                    <ActivityIndicator size="large" color="#2563eb" />
                </View>
            ) : result ? (
                <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
                    <View style={{ backgroundColor: '#0f172a', borderRadius: 18, padding: 18 }}>
                        <Text style={{ color: '#fbbf24', fontSize: 12, fontWeight: '800' }}>CUSTOM TEST SCORECARD</Text>
                        <Text style={{ color: '#fff', fontSize: 28, fontWeight: '900', marginTop: 4 }}>
                            {result.summary.score} / {result.summary.maxScore}
                        </Text>
                        <Text style={{ color: '#cbd5e1', fontSize: 13, marginTop: 4 }}>
                            Correct: {result.summary.correct} · Wrong: {result.summary.wrong} · Skipped: {result.summary.skipped}
                        </Text>
                        <TouchableOpacity
                            onPress={resetTest}
                            style={{ marginTop: 14, backgroundColor: '#2563eb', paddingVertical: 11, borderRadius: 12, alignItems: 'center' }}
                        >
                            <Text style={{ color: '#fff', fontWeight: '800' }}>Create Another Test</Text>
                        </TouchableOpacity>
                    </View>

                    {result.review.map((r, idx) => {
                        const isSkipped = r.isSkipped ?? !r.pickedOptionId;
                        const cleanedExplanation = (r.explanation || '')
                            .replace(/^(?:<[^>]+>\s*)*Correct\s+Answer\s*:[^\n<]*(?:<\/[^>]+>|<br\s*\/?>|\n)*/i, '')
                            .trim();
                        return (
                            <View key={r.id} style={{ backgroundColor: '#fff', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#e2e8f0', gap: 8 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <Text style={{ fontWeight: '800', color: '#0f172a', fontSize: 13 }}>Question {idx + 1}</Text>
                                    <View
                                        style={{
                                            paddingHorizontal: 8,
                                            paddingVertical: 3,
                                            borderRadius: 999,
                                            backgroundColor: r.isCorrect ? '#dcfce7' : isSkipped ? '#f1f5f9' : '#fee2e2',
                                        }}
                                    >
                                        <Text
                                            style={{
                                                fontSize: 11,
                                                fontWeight: '800',
                                                color: r.isCorrect ? '#166534' : isSkipped ? '#475569' : '#991b1b',
                                            }}
                                        >
                                            {r.isCorrect ? '✅ Correct' : isSkipped ? '⏭️ Skipped' : '❌ Wrong'}
                                        </Text>
                                    </View>
                                </View>

                                <MathWebView
                                    content={r.questionText}
                                    isQuestion={true}
                                    fontSize={14}
                                    fontWeight={700}
                                    color="#0f172a"
                                />

                                {!isSkipped && (r.selectedLabel || r.selectedText) && (
                                    <View
                                        style={{
                                            flexDirection: 'row',
                                            alignItems: 'flex-start',
                                            gap: 6,
                                            padding: 9,
                                            borderRadius: 10,
                                            backgroundColor: r.isCorrect ? '#ecfdf5' : '#fef2f2',
                                            borderWidth: 1,
                                            borderColor: r.isCorrect ? '#a7f3d0' : '#fecaca',
                                        }}
                                    >
                                        <Text style={{ color: r.isCorrect ? '#047857' : '#b91c1c', fontWeight: '700', fontSize: 13, lineHeight: 19 }}>
                                            Your Answer: {r.selectedLabel})
                                        </Text>
                                        <View style={{ flex: 1 }}>
                                            <MathWebView
                                                content={r.selectedText}
                                                isOption={true}
                                                fontSize={13}
                                                fontWeight={600}
                                                color={r.isCorrect ? '#047857' : '#b91c1c'}
                                            />
                                        </View>
                                    </View>
                                )}

                                {!r.isCorrect && (
                                    <View
                                        style={{
                                            flexDirection: 'row',
                                            alignItems: 'flex-start',
                                            gap: 6,
                                            padding: 9,
                                            borderRadius: 10,
                                            backgroundColor: '#ecfdf5',
                                            borderWidth: 1,
                                            borderColor: '#a7f3d0',
                                        }}
                                    >
                                        <Text style={{ color: '#047857', fontWeight: '700', fontSize: 13, lineHeight: 19 }}>
                                            Correct Answer: {r.correctLabel})
                                        </Text>
                                        <View style={{ flex: 1 }}>
                                            <MathWebView
                                                content={r.correctText}
                                                isOption={true}
                                                fontSize={13}
                                                fontWeight={700}
                                                color="#047857"
                                            />
                                        </View>
                                    </View>
                                )}

                                {!!cleanedExplanation && (
                                    <View style={{ marginTop: 2, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#f1f5f9' }}>
                                        <MathWebView
                                            content={cleanedExplanation}
                                            fontSize={12}
                                            fontWeight={400}
                                            color="#475569"
                                        />
                                    </View>
                                )}
                            </View>
                        );
                    })}
                </ScrollView>
            ) : questions.length > 0 ? (
                <ScrollView contentContainerStyle={{ padding: 16, gap: 14, width: '100%', maxWidth: 820, alignSelf: 'center' }}>
                    {questions.map((q, idx) => {
                        const fb = tutorFeedback[String(q.id)];
                        return (
                        <View key={q.id} style={{ backgroundColor: '#fff', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#e2e8f0', gap: 8 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                                <Text style={{ fontWeight: '700', color: '#0f172a', fontSize: 14, lineHeight: 20 }}>
                                    Q{idx + 1}.
                                </Text>
                                <View style={{ flex: 1 }}>
                                    <MathWebView
                                        content={q.questionText}
                                        isQuestion={true}
                                        fontSize={14}
                                        fontWeight={700}
                                        color="#0f172a"
                                    />
                                </View>
                            </View>
                            {q.options.map((opt) => {
                                const picked = answers[String(q.id)] === opt.id;
                                const isRightOpt = fb && fb.correctOptionId === opt.id;
                                const isWrongPick = fb && picked && !fb.isCorrect;
                                return (
                                    <TouchableOpacity
                                        key={opt.id}
                                        onPress={() => handlePickOption(q.id, opt.id)}
                                        style={{
                                            padding: 11,
                                            borderRadius: 10,
                                            borderWidth: 1,
                                            borderColor: isRightOpt ? '#10b981' : isWrongPick ? '#ef4444' : picked ? '#2563eb' : '#cbd5e1',
                                            backgroundColor: isRightOpt ? '#ecfdf5' : isWrongPick ? '#fef2f2' : picked ? '#eff6ff' : '#f8fafc',
                                            flexDirection: 'row',
                                            alignItems: 'flex-start',
                                            gap: 6,
                                        }}
                                    >
                                        <Text style={{ color: isRightOpt ? '#047857' : isWrongPick ? '#b91c1c' : picked ? '#1e40af' : '#1e293b', fontWeight: picked || isRightOpt ? '700' : '500', fontSize: 13, lineHeight: 19 }}>
                                            {opt.label})
                                        </Text>
                                        <View style={{ flex: 1 }} pointerEvents="none">
                                            <MathWebView
                                                content={opt.text}
                                                isOption={true}
                                                fontSize={13}
                                                fontWeight={picked || isRightOpt ? 700 : 500}
                                                color={isRightOpt ? '#047857' : isWrongPick ? '#b91c1c' : picked ? '#1e40af' : '#1e293b'}
                                                pointerEvents="none"
                                            />
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                            {fb && (
                                <View style={{ marginTop: 4, padding: 10, borderRadius: 10, backgroundColor: fb.isCorrect ? '#ecfdf5' : '#fffbeb', borderWidth: 1, borderColor: fb.isCorrect ? '#a7f3d0' : '#fde68a', gap: 4 }}>
                                    <Text style={{ fontSize: 12, fontWeight: '800', color: fb.isCorrect ? '#047857' : '#b45309' }}>
                                        {fb.isCorrect ? '✅ Correct!' : `❌ Correct Answer: ${fb.correctLabel}`}
                                    </Text>
                                    {!!fb.explanation && (
                                        <MathWebView content={fb.explanation} fontSize={12} fontWeight={400} color="#334155" />
                                    )}
                                </View>
                            )}
                        </View>
                        );
                    })}
                </ScrollView>
            ) : (
                <ScrollView contentContainerStyle={{ padding: 16, gap: 16, width: '100%', maxWidth: 820, alignSelf: 'center' }}>
                    <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#e2e8f0', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontWeight: '800', color: '#0f172a', fontSize: 13 }}>
                            {meta?.isPaid ? 'PRO UNLOCKED' : 'FREE PREVIEW'} · {selectedSubjects.length} Selected
                        </Text>
                        <Text style={{ color: '#2563eb', fontWeight: '700', fontSize: 12 }}>
                            {Math.max(0, (meta?.dailyLimit || 2) - (meta?.usedToday || 0))}/{meta?.dailyLimit || 2} Left Today
                        </Text>
                    </View>

                    <View style={{ gap: 10 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text style={{ fontSize: 12, fontWeight: '800', color: '#64748b' }}>1. PICK SUBJECTS</Text>
                            {selectedSubjects.length > 1 && (
                                <TouchableOpacity onPress={() => setSelectedSubjects([meta?.subjects?.[0]?.id].filter(Boolean))}>
                                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#2563eb' }}>Reset</Text>
                                </TouchableOpacity>
                            )}
                        </View>

                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                            {examGroups.map((g) => (
                                <TouchableOpacity
                                    key={g}
                                    onPress={() => setExamGroup(g)}
                                    style={{
                                        paddingHorizontal: 11,
                                        paddingVertical: 6,
                                        borderRadius: 999,
                                        backgroundColor: examGroup === g ? '#0f172a' : '#e2e8f0',
                                    }}
                                >
                                    <Text style={{ fontSize: 11, fontWeight: '800', color: examGroup === g ? '#fff' : '#334155' }}>
                                        {g}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </ScrollView>

                        <TextInput
                            value={subjectSearch}
                            onChangeText={setSubjectSearch}
                            placeholder="Search subject (e.g., Polity, Tamil, Survey, Soil)..."
                            placeholderTextColor="#94a3b8"
                            style={{
                                backgroundColor: '#fff',
                                borderWidth: 1,
                                borderColor: '#cbd5e1',
                                borderRadius: 12,
                                paddingHorizontal: 12,
                                paddingVertical: 9,
                                fontSize: 13,
                                color: '#0f172a',
                            }}
                        />

                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                            {filteredSubjects.map((s) => {
                                const active = selectedSubjects.includes(s.id);
                                const hasChildren = (s.children || []).length > 0;
                                const expanded = expandedParentId === s.id;
                                return (
                                    <View key={s.id} style={{ gap: 6 }}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                            <TouchableOpacity
                                                onPress={() => toggleSubject(s)}
                                                style={{
                                                    paddingHorizontal: 12,
                                                    paddingVertical: 10,
                                                    borderRadius: 12,
                                                    borderWidth: 1,
                                                    borderColor: active ? '#2563eb' : '#cbd5e1',
                                                    backgroundColor: s.locked ? '#f1f5f9' : active ? '#eff6ff' : '#fff',
                                                    opacity: s.locked ? 0.6 : 1,
                                                }}
                                            >
                                                <Text style={{ fontSize: 13, fontWeight: '700', color: active ? '#1d4ed8' : '#0f172a' }}>
                                                    {s.locked ? '🔒 ' : ''}{s.name}
                                                </Text>
                                            </TouchableOpacity>
                                            {hasChildren && !s.locked && (
                                                <TouchableOpacity
                                                    onPress={() => setExpandedParentId(expanded ? null : s.id)}
                                                    style={{
                                                        paddingHorizontal: 9,
                                                        paddingVertical: 10,
                                                        borderRadius: 10,
                                                        backgroundColor: expanded ? '#1d4ed8' : '#e2e8f0',
                                                    }}
                                                >
                                                    <Text style={{ fontSize: 11, fontWeight: '800', color: expanded ? '#fff' : '#334155' }}>
                                                        {expanded ? 'Hide ▲' : `+${s.children.length} ▼`}
                                                    </Text>
                                                </TouchableOpacity>
                                            )}
                                        </View>
                                        {expanded && hasChildren && (
                                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingLeft: 8, paddingVertical: 4 }}>
                                                {s.children.map((c) => {
                                                    const cActive = selectedSubjects.includes(c.id);
                                                    return (
                                                        <TouchableOpacity
                                                            key={c.id}
                                                            onPress={() => toggleSubject(c)}
                                                            style={{
                                                                paddingHorizontal: 10,
                                                                paddingVertical: 7,
                                                                borderRadius: 10,
                                                                borderWidth: 1,
                                                                borderColor: cActive ? '#2563eb' : '#cbd5e1',
                                                                backgroundColor: cActive ? '#dbeafe' : '#f8fafc',
                                                            }}
                                                        >
                                                            <Text style={{ fontSize: 12, fontWeight: '700', color: cActive ? '#1e40af' : '#334155' }}>
                                                                {c.name}
                                                            </Text>
                                                        </TouchableOpacity>
                                                    );
                                                })}
                                            </View>
                                        )}
                                    </View>
                                );
                            })}
                        </View>
                    </View>

                    <View style={{ gap: 8 }}>
                        <Text style={{ fontSize: 12, fontWeight: '800', color: '#64748b' }}>2. QUESTION FILTER</Text>
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                            {[
                                { id: 'all', label: 'All Questions', locked: false },
                                { id: 'unattempted', label: 'Unattempted', locked: false },
                                { id: 'wrong', label: `${!meta?.isPaid ? '🔒 ' : ''}Wrong Only`, locked: !meta?.isPaid },
                            ].map((f) => (
                                <TouchableOpacity
                                    key={f.id}
                                    disabled={f.locked}
                                    onPress={() => setFilter(f.id)}
                                    style={{
                                        flex: 1,
                                        paddingVertical: 10,
                                        borderRadius: 12,
                                        borderWidth: 1,
                                        alignItems: 'center',
                                        borderColor: filter === f.id ? '#2563eb' : '#cbd5e1',
                                        backgroundColor: f.locked ? '#f1f5f9' : filter === f.id ? '#eff6ff' : '#fff',
                                        opacity: f.locked ? 0.55 : 1,
                                    }}
                                >
                                    <Text style={{ fontWeight: '700', color: filter === f.id ? '#1d4ed8' : '#0f172a', fontSize: 12 }}>
                                        {f.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>

                    <View style={{ gap: 8 }}>
                        <Text style={{ fontSize: 12, fontWeight: '800', color: '#64748b' }}>3. QUESTION COUNT</Text>
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                            {[10, 25, 50].map((c) => {
                                const locked = c > (meta?.maxQuestions || 10);
                                return (
                                    <TouchableOpacity
                                        key={c}
                                        disabled={locked}
                                        onPress={() => setCount(c)}
                                        style={{
                                            flex: 1,
                                            paddingVertical: 11,
                                            borderRadius: 12,
                                            borderWidth: 1,
                                            alignItems: 'center',
                                            borderColor: count === c ? '#2563eb' : '#cbd5e1',
                                            backgroundColor: locked ? '#f1f5f9' : count === c ? '#2563eb' : '#fff',
                                            opacity: locked ? 0.55 : 1,
                                        }}
                                    >
                                        <Text style={{ fontWeight: '800', color: count === c ? '#fff' : '#0f172a', fontSize: 13 }}>
                                            {locked ? '🔒 ' : ''}{c} Qs
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>

                    <View style={{ gap: 8 }}>
                        <Text style={{ fontSize: 12, fontWeight: '800', color: '#64748b' }}>4. TEST MODE</Text>
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                            {[
                                { id: 'exam', label: '⏱️ Timed Exam (-0.33)' },
                                { id: 'practice', label: '💡 Tutor Mode' },
                            ].map((m) => (
                                <TouchableOpacity
                                    key={m.id}
                                    onPress={() => setMode(m.id)}
                                    style={{
                                        flex: 1,
                                        paddingVertical: 11,
                                        borderRadius: 12,
                                        borderWidth: 1,
                                        alignItems: 'center',
                                        borderColor: mode === m.id ? '#2563eb' : '#cbd5e1',
                                        backgroundColor: mode === m.id ? '#2563eb' : '#fff',
                                    }}
                                >
                                    <Text style={{ fontWeight: '700', color: mode === m.id ? '#fff' : '#0f172a', fontSize: 13 }}>
                                        {m.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>

                    <TouchableOpacity
                        onPress={handleStart}
                        disabled={generating}
                        style={{
                            marginTop: 8,
                            backgroundColor: '#2563eb',
                            paddingVertical: 14,
                            borderRadius: 14,
                            alignItems: 'center',
                        }}
                    >
                        <Text style={{ color: '#fff', fontWeight: '900', fontSize: 15 }}>
                            {generating ? 'Generating Test...' : `🚀 Start ${count}-Question Custom Test`}
                        </Text>
                    </TouchableOpacity>
                </ScrollView>
            )}
        </SafeAreaView>
    );
}
