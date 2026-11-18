import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';

export default function TodayStudyTargetsMiniCard() {
    const router = useRouter();
    const [tasks, setTasks] = useState([]);
    const [goal, setGoal] = useState(null);
    const [streak, setStreak] = useState(0);
    const [member, setMember] = useState(null);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            let { data: m } = await supabase
                .from('members')
                .select('id, email')
                .eq('auth_user_id', user.id)
                .maybeSingle();

            if (!m && user.email) {
                const { data: em } = await supabase
                    .from('members')
                    .select('id, email')
                    .eq('email', user.email)
                    .maybeSingle();
                m = em;
            }

            if (!m) return;
            setMember(m);

            const todayStr = new Date().toISOString().split('T')[0];

            // 1. Goal
            const { data: goals } = await supabase
                .from('student_study_goals')
                .select('target_exam_name, daily_target_hours')
                .or(`member_id.eq.${m.id},user_email.eq.${m.email}`)
                .eq('is_active', true)
                .limit(1);
            if (goals && goals.length > 0) setGoal(goals[0]);

            // 2. Today's Tasks
            const { data: todayTasks } = await supabase
                .from('student_study_tasks')
                .select('id, title, duration_minutes, status, task_type, exam_id')
                .or(`member_id.eq.${m.id},user_email.eq.${m.email}`)
                .eq('scheduled_date', todayStr)
                .order('id', { ascending: true });
            setTasks(todayTasks || []);

            // 3. Streak
            const { data: completed } = await supabase
                .from('student_study_tasks')
                .select('scheduled_date')
                .or(`member_id.eq.${m.id},user_email.eq.${m.email}`)
                .eq('status', 'completed')
                .order('scheduled_date', { ascending: false });

            if (completed && completed.length > 0) {
                const dates = Array.from(new Set(completed.map(t => t.scheduled_date.split('T')[0])));
                const yesterday = new Date();
                yesterday.setDate(yesterday.getDate() - 1);
                const yStr = yesterday.toISOString().split('T')[0];
                let count = 0;
                let check = new Date();
                if (dates.includes(todayStr)) check = new Date();
                else if (dates.includes(yStr)) check = yesterday;
                else check = null;

                if (check) {
                    while (true) {
                        const s = check.toISOString().split('T')[0];
                        if (dates.includes(s)) {
                            count++;
                            check.setDate(check.getDate() - 1);
                        } else break;
                    }
                }
                setStreak(count);
            }
        } catch (e) {
            console.warn('MiniCard load error:', e);
        }
    };

    const toggleTask = async (task) => {
        const newStatus = task.status === 'completed' ? 'pending' : 'completed';
        setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: newStatus } : t));
        try {
            await supabase
                .from('student_study_tasks')
                .update({
                    status: newStatus,
                    completed_at: newStatus === 'completed' ? new Date().toISOString() : null
                })
                .eq('id', task.id);
            loadData();
        } catch (e) {}
    };

    const total = tasks.length;
    const completed = tasks.filter(t => t.status === 'completed').length;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

    return (
        <View style={styles.card}>
            {/* Header */}
            <View style={styles.headerRow}>
                <View style={styles.iconTitleRow}>
                    <View style={styles.iconCircle}>
                        <Ionicons name="calendar" size={16} color="#2563eb" />
                    </View>
                    <View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={styles.title}>Today's Targets</Text>
                            {streak > 0 && (
                                <View style={styles.streakBadge}>
                                    <Ionicons name="flame" size={11} color="#ea580c" />
                                    <Text style={styles.streakText}>{streak}d</Text>
                                </View>
                            )}
                        </View>
                        <Text style={styles.subtitle}>
                            {total > 0 ? `${completed}/${total} completed (${percent}%)` : 'Plan your revision for today'}
                        </Text>
                    </View>
                </View>

                <TouchableOpacity
                    onPress={() => router.push('/(drawer)/planner')}
                    style={styles.openBtn}
                >
                    <Text style={styles.openBtnText}>Open</Text>
                    <Ionicons name="chevron-forward" size={13} color="#2563eb" />
                </TouchableOpacity>
            </View>

            {/* Progress Bar */}
            {total > 0 && (
                <View style={styles.barBg}>
                    <View style={[styles.barFill, { width: `${percent}%` }]} />
                </View>
            )}

            {/* Mini List */}
            {total > 0 ? (
                <View style={styles.taskList}>
                    {tasks.slice(0, 2).map(t => {
                        const isDone = t.status === 'completed';
                        return (
                            <View key={t.id} style={styles.taskItem}>
                                <TouchableOpacity
                                    onPress={() => toggleTask(t)}
                                    style={styles.checkBtn}
                                >
                                    <Ionicons
                                        name={isDone ? 'checkmark-circle' : 'ellipse-outline'}
                                        size={20}
                                        color={isDone ? '#16a34a' : '#94a3b8'}
                                    />
                                </TouchableOpacity>
                                <Text
                                    style={[styles.taskTitle, isDone && styles.taskTitleDone]}
                                    numberOfLines={1}
                                >
                                    {t.title}
                                </Text>
                                <Text style={styles.duration}>{t.duration_minutes || 30}m</Text>
                            </View>
                        );
                    })}
                </View>
            ) : (
                <TouchableOpacity
                    onPress={() => router.push('/(drawer)/planner')}
                    style={styles.emptyPrompt}
                >
                    <Text style={styles.emptyText}>Tap to set 1-3 study targets for today</Text>
                    <Ionicons name="add-circle" size={18} color="#2563eb" />
                </TouchableOpacity>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#fff',
        borderRadius: 18,
        padding: 14,
        marginHorizontal: 16,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 3,
        elevation: 2
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8
    },
    iconTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10
    },
    iconCircle: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#eff6ff',
        alignItems: 'center',
        justifyContent: 'center'
    },
    title: {
        fontSize: 14,
        fontWeight: '800',
        color: '#0f172a'
    },
    subtitle: {
        fontSize: 11,
        color: '#64748b'
    },
    streakBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
        backgroundColor: '#fff7ed',
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#ffedd5'
    },
    streakText: {
        fontSize: 10,
        fontWeight: '800',
        color: '#c2410c'
    },
    openBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
        paddingHorizontal: 8,
        paddingVertical: 4,
        backgroundColor: '#eff6ff',
        borderRadius: 8
    },
    openBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#2563eb'
    },
    barBg: {
        height: 4,
        backgroundColor: '#f1f5f9',
        borderRadius: 2,
        overflow: 'hidden',
        marginBottom: 10,
        marginTop: 2
    },
    barFill: {
        height: '100%',
        backgroundColor: '#16a34a',
        borderRadius: 2
    },
    taskList: {
        gap: 6
    },
    taskItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 5,
        paddingHorizontal: 8,
        backgroundColor: '#f8fafc',
        borderRadius: 10
    },
    checkBtn: {
        marginRight: 8
    },
    taskTitle: {
        flex: 1,
        fontSize: 12,
        fontWeight: '600',
        color: '#1e293b'
    },
    taskTitleDone: {
        textDecorationLine: 'line-through',
        color: '#94a3b8'
    },
    duration: {
        fontSize: 10,
        color: '#64748b',
        fontWeight: '600'
    },
    emptyPrompt: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 8,
        paddingHorizontal: 10,
        backgroundColor: '#f8fafc',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#f1f5f9'
    },
    emptyText: {
        fontSize: 11,
        color: '#64748b',
        fontWeight: '500'
    }
});
