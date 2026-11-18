import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ScrollView,
    Modal,
    TextInput,
    ActivityIndicator,
    Alert,
    RefreshControl,
    Platform
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import { supabase } from '../../lib/supabase';
import { ORG_CONFIG } from '../../config/organization';

const DURATION_PRESETS = [
    { label: '15m', value: 15 },
    { label: '30m', value: 30 },
    { label: '45m', value: 45 },
    { label: '1h', value: 60 },
    { label: '1.5h', value: 90 },
    { label: '2h', value: 120 }
];

export default function StudyPlannerScreen() {
    const router = useRouter();

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [currentMember, setCurrentMember] = useState(null);

    // Goal & Summary state
    const [goal, setGoal] = useState(null);
    const [daysRemaining, setDaysRemaining] = useState(null);
    const [selectedDate, setSelectedDate] = useState(() => {
        const today = new Date();
        return today.toISOString().split('T')[0];
    });

    const [tasks, setTasks] = useState([]);
    const [weekMap, setWeekMap] = useState({});
    const [streak, setStreak] = useState(0);

    // Modals
    const [goalModalVisible, setGoalModalVisible] = useState(false);
    const [taskModalVisible, setTaskModalVisible] = useState(false);

    // Goal Form
    const [targetExamName, setTargetExamName] = useState('');
    const [targetExamDate, setTargetExamDate] = useState('');
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [dailyTargetHours, setDailyTargetHours] = useState('3.0');
    const [savingGoal, setSavingGoal] = useState(false);

    // Task Form
    const [taskTab, setTaskTab] = useState('custom'); // 'custom' | 'exam' | 'course'
    const [taskTitle, setTaskTitle] = useState('');
    const [taskDuration, setTaskDuration] = useState(45);
    const [taskNotes, setTaskNotes] = useState('');
    const [selectedExam, setSelectedExam] = useState(null);
    const [selectedCourse, setSelectedCourse] = useState(null);
    const [savingTask, setSavingTask] = useState(false);

    // Quick pick lists
    const [availableExams, setAvailableExams] = useState([]);
    const [availableCourses, setAvailableCourses] = useState([]);

    // Week Days Ribbon computation
    const weekDays = useMemo(() => {
        const curr = new Date(selectedDate);
        const dayOfWeek = curr.getDay(); // 0 is Sunday
        const start = new Date(curr);
        start.setDate(curr.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));

        const days = [];
        const todayStr = new Date().toISOString().split('T')[0];

        for (let i = 0; i < 7; i++) {
            const d = new Date(start);
            d.setDate(start.getDate() + i);
            const str = d.toISOString().split('T')[0];
            const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
            days.push({
                dateStr: str,
                dayName: dayNames[d.getDay()],
                dayNum: d.getDate(),
                isToday: str === todayStr,
                isSelected: str === selectedDate
            });
        }
        return days;
    }, [selectedDate]);

    // Telemetry logger
    const logTelemetry = async (eventType, metadata = {}) => {
        if (!currentMember) return;
        try {
            await supabase.from('study_planner_telemetry').insert({
                member_id: currentMember.id,
                user_email: currentMember.email,
                event_type: eventType,
                metadata
            });
        } catch (e) {}
    };

    // Load initial user & data
    useEffect(() => {
        initScreen();
    }, []);

    // Load tasks when selectedDate changes
    useEffect(() => {
        if (currentMember) {
            loadTasksForDate(selectedDate, currentMember);
            loadWeekSummary(currentMember);
        }
    }, [selectedDate, currentMember]);

    const initScreen = async () => {
        try {
            setLoading(true);
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                router.replace('/');
                return;
            }

            // Get Member
            let { data: member } = await supabase
                .from('members')
                .select('id, email, first_name')
                .eq('auth_user_id', user.id)
                .maybeSingle();

            if (!member && user.email) {
                const { data: emailMember } = await supabase
                    .from('members')
                    .select('id, email, first_name')
                    .eq('email', user.email)
                    .maybeSingle();
                member = emailMember;
            }

            if (!member) {
                Alert.alert('Error', 'Student record not found');
                return;
            }

            setCurrentMember(member);
            await Promise.all([
                loadGoal(member),
                loadTasksForDate(selectedDate, member),
                loadWeekSummary(member),
                loadQuickPickerData(member),
                calculateStreak(member)
            ]);

            // Telemetry
            try {
                await supabase.from('study_planner_telemetry').insert({
                    member_id: member.id,
                    user_email: member.email,
                    event_type: 'mobile_planner_opened',
                    metadata: { platform: Platform.OS }
                });
            } catch (e) {}
        } catch (err) {
            console.error('Study planner init error:', err);
        } finally {
            setLoading(false);
        }
    };

    const onRefresh = async () => {
        if (!currentMember) return;
        setRefreshing(true);
        await Promise.all([
            loadGoal(currentMember),
            loadTasksForDate(selectedDate, currentMember),
            loadWeekSummary(currentMember),
            calculateStreak(currentMember)
        ]);
        setRefreshing(false);
    };

    // 1. Load Active Goal
    const loadGoal = async (member) => {
        try {
            const { data: goals } = await supabase
                .from('student_study_goals')
                .select('*')
                .or(`member_id.eq.${member.id},user_email.eq.${member.email}`)
                .eq('is_active', true)
                .order('updated_at', { ascending: false })
                .limit(1);

            const activeGoal = goals && goals.length > 0 ? goals[0] : null;
            setGoal(activeGoal);

            if (activeGoal) {
                setTargetExamName(activeGoal.target_exam_name || '');
                setDailyTargetHours(String(activeGoal.daily_target_hours || '3.0'));
                if (activeGoal.target_exam_date) {
                    setTargetExamDate(activeGoal.target_exam_date.split('T')[0]);
                    const targetD = new Date(activeGoal.target_exam_date);
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    targetD.setHours(0, 0, 0, 0);
                    const diffTime = targetD.getTime() - today.getTime();
                    setDaysRemaining(Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24))));
                } else {
                    setDaysRemaining(null);
                }
            } else {
                setDaysRemaining(null);
            }
        } catch (err) {
            console.error('Error loading goal:', err);
        }
    };

    // 2. Load Tasks for Date
    const loadTasksForDate = async (dateStr, member) => {
        try {
            const { data, error } = await supabase
                .from('student_study_tasks')
                .select('*')
                .or(`member_id.eq.${member.id},user_email.eq.${member.email}`)
                .eq('scheduled_date', dateStr)
                .order('id', { ascending: true });

            if (!error && data) {
                setTasks(data);
            }
        } catch (err) {
            console.error('Error loading tasks for date:', err);
        }
    };

    // 3. Load Week Summary (for dots)
    const loadWeekSummary = async (member) => {
        if (!weekDays.length) return;
        const start = weekDays[0].dateStr;
        const end = weekDays[6].dateStr;

        try {
            const { data } = await supabase
                .from('student_study_tasks')
                .select('scheduled_date, status')
                .or(`member_id.eq.${member.id},user_email.eq.${member.email}`)
                .gte('scheduled_date', start)
                .lte('scheduled_date', end);

            const map = {};
            (data || []).forEach(t => {
                const dStr = t.scheduled_date ? t.scheduled_date.split('T')[0] : '';
                if (!map[dStr]) map[dStr] = { total: 0, completed: 0 };
                map[dStr].total++;
                if (t.status === 'completed') map[dStr].completed++;
            });
            setWeekMap(map);
        } catch (err) {
            console.error('Error loading week summary:', err);
        }
    };

    // 4. Calculate Streak
    const calculateStreak = async (member) => {
        try {
            const { data: completedTasks } = await supabase
                .from('student_study_tasks')
                .select('scheduled_date')
                .or(`member_id.eq.${member.id},user_email.eq.${member.email}`)
                .eq('status', 'completed')
                .order('scheduled_date', { ascending: false });

            if (!completedTasks || completedTasks.length === 0) {
                setStreak(0);
                return;
            }

            const dates = Array.from(new Set(completedTasks.map(t => t.scheduled_date.split('T')[0])));
            const todayStr = new Date().toISOString().split('T')[0];
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            const yesterdayStr = yesterday.toISOString().split('T')[0];

            let count = 0;
            let check = new Date();

            if (dates.includes(todayStr)) {
                check = new Date();
            } else if (dates.includes(yesterdayStr)) {
                check = yesterday;
            } else {
                setStreak(0);
                return;
            }

            while (true) {
                const s = check.toISOString().split('T')[0];
                if (dates.includes(s)) {
                    count++;
                    check.setDate(check.getDate() - 1);
                } else {
                    break;
                }
            }
            setStreak(count);
        } catch (err) {
            console.error('Error calculating streak:', err);
        }
    };

    // 5. Quick Picker Data (Mirrors My Courses / Learn page 100%)
    const loadQuickPickerData = async (member) => {
        try {
            // First check if MyLearning cached courses exist for instant 100% sync
            let courseList = [];
            try {
                const cachedRaw = await AsyncStorage.getItem('mylearning_courses_cache_v3');
                if (cachedRaw) {
                    const parsed = JSON.parse(cachedRaw);
                    if (parsed && Array.isArray(parsed.courses) && parsed.courses.length > 0) {
                        courseList = parsed.courses
                            .map(c => c.courses || c)
                            .filter(Boolean)
                            .map(c => ({ id: c.id, title: c.title }));
                    }
                }
            } catch (e) {}

            // Fallback: Query all enrollment streams directly if cache not ready
            if (courseList.length === 0) {
                const today = new Date().toISOString().split('T')[0];

                const [manualRes, bmRes, subsRes, ordersRes, pubRes] = await Promise.all([
                    // 1. Manual Enrollments
                    supabase
                        .from('enrollments')
                        .select('course_id, courses(id, title)')
                        .eq('member_id', member.id)
                        .in('status', ['active', 'completed']),
                    // 2. Batch Members
                    supabase.from('batch_members').select('batch_id').eq('member_id', member.id),
                    // 3. Subscriptions
                    supabase.from('subscriptions').select('batch_id, status, expires_on').eq('member_id', member.id),
                    // 4. Completed Orders
                    supabase
                        .from('orders')
                        .select('product_id')
                        .or(`member_id.eq.${member.id},user_id.eq.${member.id},user_email.ilike.${member.email}`)
                        .eq('status', 'completed'),
                    // 5. Public Courses
                    supabase
                        .from('courses')
                        .select('id, title')
                        .eq('is_public', true)
                        .eq('institute_id', ORG_CONFIG.id)
                ]);

                const manualCourses = (manualRes.data || []).map(e => e.courses).filter(Boolean);
                const publicCourses = pubRes.data || [];

                // Valid Batches
                const studentBatches = (bmRes.data || []).map(b => b.batch_id);
                const validBatches = (subsRes.data || [])
                    .filter(sub => studentBatches.includes(sub.batch_id))
                    .filter(sub => sub.status === 'Active' && (!sub.expires_on || sub.expires_on >= today))
                    .map(sub => sub.batch_id);

                let batchCourses = [];
                if (validBatches.length > 0) {
                    const { data: bCourseLinks } = await supabase
                        .from('batch_courses')
                        .select('courses(id, title)')
                        .in('batch_id', validBatches);
                    batchCourses = (bCourseLinks || []).map(bc => bc.courses).filter(Boolean);
                }

                // Product Courses
                let productCourses = [];
                const purchasedProductIds = (ordersRes.data || []).map(o => o.product_id).filter(Boolean);
                if (purchasedProductIds.length > 0) {
                    const { data: prodCourses } = await supabase
                        .from('courses')
                        .select('id, title')
                        .overlaps('allowed_products', purchasedProductIds);
                    productCourses = prodCourses || [];
                }

                // Merge & Deduplicate
                const courseMap = new Map();
                [...manualCourses, ...batchCourses, ...productCourses, ...publicCourses].forEach(c => {
                    if (c && c.id && !courseMap.has(c.id)) {
                        courseMap.set(c.id, { id: c.id, title: c.title });
                    }
                });
                courseList = Array.from(courseMap.values());
            }

            setAvailableCourses(courseList);
            const courseIds = courseList.map(c => c.id);

            // Get active exams that are currently live (opened and not expired)
            const { data: rawExams } = await supabase
                .from('exams')
                .select('id, title, duration_minutes, start_date, end_date, course_id')
                .eq('is_active', true)
                .order('created_at', { ascending: false })
                .limit(50);

            const activeExams = (rawExams || []).filter(ex => {
                // Must belong to student's course or be open test
                if (ex.course_id && !courseIds.includes(ex.course_id)) return false;
                // Cannot be an upcoming exam that hasn't started yet
                if (ex.start_date && new Date(ex.start_date) > new Date()) return false;
                // Cannot be an expired exam
                if (ex.end_date && new Date(ex.end_date) < new Date()) return false;
                return true;
            });
            setAvailableExams(activeExams);
        } catch (err) {
            console.error('Quick picker error:', err);
        }
    };

    // Date Picker Handlers & Helpers for Exam Target
    const handleDateChange = (event, selectedDate) => {
        if (Platform.OS === 'android') {
            setShowDatePicker(false);
            if (event.type === 'set' && selectedDate) {
                const y = selectedDate.getFullYear();
                const m = String(selectedDate.getMonth() + 1).padStart(2, '0');
                const d = String(selectedDate.getDate()).padStart(2, '0');
                setTargetExamDate(`${y}-${m}-${d}`);
            }
        } else {
            // iOS spinner keeps updating
            if (selectedDate) {
                const y = selectedDate.getFullYear();
                const m = String(selectedDate.getMonth() + 1).padStart(2, '0');
                const d = String(selectedDate.getDate()).padStart(2, '0');
                setTargetExamDate(`${y}-${m}-${d}`);
            }
        }
    };

    const handleQuickPresetDays = (days) => {
        const d = new Date();
        d.setDate(d.getDate() + days);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        setTargetExamDate(`${y}-${m}-${day}`);
        setShowDatePicker(false);
    };

    const getExamDateSummary = (dateStr) => {
        if (!dateStr) return null;
        try {
            const targetD = new Date(dateStr + 'T00:00:00');
            if (isNaN(targetD.getTime())) return { formatted: dateStr, diffDays: null };
            const formatted = targetD.toLocaleDateString('en-IN', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                year: 'numeric'
            });
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            targetD.setHours(0, 0, 0, 0);
            const diffDays = Math.ceil((targetD.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
            return { formatted, diffDays };
        } catch {
            return { formatted: dateStr, diffDays: null };
        }
    };

    // Action: Save Goal
    const handleSaveGoal = async () => {
        if (!targetExamName.trim()) {
            Alert.alert('Required', 'Please enter target exam name');
            return;
        }

        setSavingGoal(true);
        try {
            // Deactivate previous
            await supabase
                .from('student_study_goals')
                .update({ is_active: false })
                .or(`member_id.eq.${currentMember.id},user_email.eq.${currentMember.email}`)
                .eq('is_active', true);

            // Insert new
            const { data: newGoal, error } = await supabase
                .from('student_study_goals')
                .insert({
                    member_id: currentMember.id,
                    user_email: currentMember.email,
                    target_exam_name: targetExamName.trim(),
                    target_exam_date: targetExamDate ? targetExamDate : null,
                    daily_target_hours: parseFloat(dailyTargetHours) || 3.0,
                    is_active: true
                })
                .select()
                .single();

            if (error) throw error;

            setGoalModalVisible(false);
            loadGoal(currentMember);
            logTelemetry('goal_created', { targetExamName, targetExamDate });
        } catch (err) {
            Alert.alert('Error', err.message || 'Failed to save target');
        } finally {
            setSavingGoal(false);
        }
    };

    // Action: Save Task
    const handleSaveTask = async () => {
        let finalTitle = taskTitle.trim();
        let finalType = taskTab;
        let examId = null;
        let examTitle = null;
        let courseId = null;
        let courseTitle = null;

        if (taskTab === 'exam') {
            if (!selectedExam) {
                Alert.alert('Required', 'Please select an exam');
                return;
            }
            examId = selectedExam.id;
            examTitle = selectedExam.title;
            finalType = 'exam';
            if (!finalTitle) finalTitle = `Take: ${selectedExam.title}`;
        } else if (taskTab === 'course') {
            if (!selectedCourse) {
                Alert.alert('Required', 'Please select a course');
                return;
            }
            courseId = selectedCourse.id;
            courseTitle = selectedCourse.title;
            finalType = 'content';
            if (!finalTitle) finalTitle = `Study: ${selectedCourse.title}`;
        }

        if (!finalTitle) {
            Alert.alert('Required', 'Please enter task title or topic');
            return;
        }

        setSavingTask(true);
        try {
            const { error } = await supabase
                .from('student_study_tasks')
                .insert({
                    member_id: currentMember.id,
                    user_email: currentMember.email,
                    goal_id: goal?.id || null,
                    scheduled_date: selectedDate,
                    title: finalTitle,
                    task_type: finalType,
                    duration_minutes: taskDuration,
                    exam_id: examId,
                    exam_title: examTitle,
                    course_id: courseId,
                    course_title: courseTitle,
                    notes: taskNotes.trim() || null,
                    status: 'pending'
                });

            if (error) throw error;

            setTaskModalVisible(false);
            setTaskTitle('');
            setTaskNotes('');
            setSelectedExam(null);
            setSelectedCourse(null);

            loadTasksForDate(selectedDate, currentMember);
            loadWeekSummary(currentMember);
            logTelemetry('task_created', { title: finalTitle, taskType: finalType, duration: taskDuration });
        } catch (err) {
            Alert.alert('Error', err.message || 'Failed to create task');
        } finally {
            setSavingTask(false);
        }
    };

    // Action: Toggle Task
    const handleToggleTask = async (task) => {
        const newStatus = task.status === 'completed' ? 'pending' : 'completed';
        // Optimistic update
        setTasks(prev => prev.map(t => (t.id === task.id ? { ...t, status: newStatus } : t)));

        try {
            await supabase
                .from('student_study_tasks')
                .update({
                    status: newStatus,
                    completed_at: newStatus === 'completed' ? new Date().toISOString() : null
                })
                .eq('id', task.id);

            loadTasksForDate(selectedDate, currentMember);
            loadWeekSummary(currentMember);
            calculateStreak(currentMember);
            logTelemetry(newStatus === 'completed' ? 'task_completed' : 'task_pending', { taskId: task.id });
        } catch (err) {
            console.error('Failed to toggle task:', err);
            loadTasksForDate(selectedDate, currentMember);
        }
    };

    // Action: Rollover to Tomorrow
    const handleRolloverTask = async (task) => {
        const curDate = new Date(task.scheduled_date || selectedDate);
        curDate.setDate(curDate.getDate() + 1);
        const tomorrowStr = curDate.toISOString().split('T')[0];

        try {
            await supabase
                .from('student_study_tasks')
                .update({ scheduled_date: tomorrowStr })
                .eq('id', task.id);

            loadTasksForDate(selectedDate, currentMember);
            loadWeekSummary(currentMember);
            logTelemetry('task_rolled_over', { taskId: task.id, toDate: tomorrowStr });
            Alert.alert('Task Moved', `Target moved to tomorrow (${tomorrowStr})`);
        } catch (err) {
            Alert.alert('Error', 'Failed to rollover task');
        }
    };

    // Action: Delete Task
    const handleDeleteTask = (taskId) => {
        Alert.alert('Delete Task', 'Are you sure you want to remove this target?', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                    try {
                        await supabase.from('student_study_tasks').delete().eq('id', taskId);
                        setTasks(prev => prev.filter(t => t.id !== taskId));
                        loadWeekSummary(currentMember);
                        logTelemetry('task_deleted', { taskId });
                    } catch (err) {
                        console.error('Delete error:', err);
                    }
                }
            }
        ]);
    };

    // Quick Day Shift
    const shiftDate = (offset) => {
        const d = new Date(selectedDate);
        d.setDate(d.getDate() + offset);
        setSelectedDate(d.toISOString().split('T')[0]);
    };

    // Daily Stats
    const totalCount = tasks.length;
    const completedCount = tasks.filter(t => t.status === 'completed').length;
    const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
    const totalMinutesPlanned = tasks.reduce((sum, t) => sum + (t.duration_minutes || 0), 0);
    const totalMinutesDone = tasks
        .filter(t => t.status === 'completed')
        .reduce((sum, t) => sum + (t.duration_minutes || 0), 0);

    const formattedDate = new Date(selectedDate + 'T00:00:00').toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric'
    });

    if (loading) {
        return (
            <SafeAreaView style={styles.safeArea}>
                <View style={styles.centerContainer}>
                    <ActivityIndicator size="large" color="#2563eb" />
                    <Text style={styles.loadingText}>Loading Study Planner...</Text>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
            <StatusBar style="dark" />

            {/* Navigation Header */}
            <View style={styles.navBar}>
                <TouchableOpacity
                    onPress={() => router.back()}
                    style={styles.iconButton}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Ionicons name="arrow-back" size={24} color="#0f172a" />
                </TouchableOpacity>
                <View style={styles.navTitleContainer}>
                    <Text style={styles.navTitle}>Study Planner</Text>
                    <Text style={styles.navSubtitle}>Daily Focus & Goal Tracker</Text>
                </View>
                <TouchableOpacity
                    onPress={() => setGoalModalVisible(true)}
                    style={styles.targetBadgeBtn}
                >
                    <Ionicons name="flag-outline" size={18} color="#2563eb" />
                </TouchableOpacity>
            </View>

            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            >
                {/* 1. Goal Banner Card */}
                <View style={styles.goalCard}>
                    <View style={styles.goalCardHeader}>
                        <View style={{ flex: 1 }}>
                            <View style={styles.goalPill}>
                                <Ionicons name="rocket-outline" size={13} color="#93c5fd" />
                                <Text style={styles.goalPillText}>TARGET EXAM</Text>
                            </View>
                            <Text style={styles.goalExamName} numberOfLines={1}>
                                {goal ? goal.target_exam_name : 'Set Your Primary Exam'}
                            </Text>
                            <Text style={styles.goalDailyTarget}>
                                Target Daily Study: <Text style={{ fontWeight: '700', color: '#fff' }}>{goal ? goal.daily_target_hours : 3.0} hrs/day</Text>
                            </Text>
                        </View>

                        {/* Edit button */}
                        <TouchableOpacity
                            onPress={() => setGoalModalVisible(true)}
                            style={styles.editGoalBtn}
                        >
                            <Ionicons name="pencil" size={14} color="#fff" />
                        </TouchableOpacity>
                    </View>

                    {/* Stats Strip */}
                    <View style={styles.goalStatsRow}>
                        <View style={styles.statBox}>
                            <Text style={styles.statLabel}>COUNTDOWN</Text>
                            <Text style={styles.statValueBold}>
                                {daysRemaining !== null ? `${daysRemaining}d` : '—'}
                            </Text>
                        </View>
                        <View style={styles.statDivider} />
                        <View style={styles.statBox}>
                            <Text style={styles.statLabel}>STREAK</Text>
                            <View style={styles.streakRow}>
                                <Ionicons name="flame" size={16} color="#f97316" />
                                <Text style={[styles.statValueBold, { color: '#fff' }]}>{streak}d</Text>
                            </View>
                        </View>
                        <View style={styles.statDivider} />
                        <View style={styles.statBox}>
                            <Text style={styles.statLabel}>TODAY DONE</Text>
                            <Text style={[styles.statValueBold, { color: '#86efac' }]}>
                                {totalMinutesDone}m
                            </Text>
                        </View>
                    </View>
                </View>

                {/* 2. Week Ribbon Selector */}
                <View style={styles.weekCard}>
                    <View style={styles.weekHeader}>
                        <Text style={styles.selectedDateLabel}>{formattedDate}</Text>
                        <View style={styles.weekNavControls}>
                            <TouchableOpacity
                                onPress={() => setSelectedDate(new Date().toISOString().split('T')[0])}
                                style={styles.todayBtn}
                            >
                                <Text style={styles.todayBtnText}>Today</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => shiftDate(-1)} style={styles.arrowBtn}>
                                <Ionicons name="chevron-back" size={18} color="#475569" />
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => shiftDate(1)} style={styles.arrowBtn}>
                                <Ionicons name="chevron-forward" size={18} color="#475569" />
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* 7-Day Buttons */}
                    <View style={styles.weekGrid}>
                        {weekDays.map(day => {
                            const sum = weekMap[day.dateStr];
                            const hasTasks = sum && sum.total > 0;
                            const isAllDone = hasTasks && sum.completed >= sum.total;

                            return (
                                <TouchableOpacity
                                    key={day.dateStr}
                                    onPress={() => setSelectedDate(day.dateStr)}
                                    style={[
                                        styles.dayItem,
                                        day.isSelected && styles.dayItemSelected,
                                        !day.isSelected && day.isToday && styles.dayItemToday
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.dayNameText,
                                            day.isSelected && styles.dayNameSelected,
                                            !day.isSelected && day.isToday && styles.dayNameToday
                                        ]}
                                    >
                                        {day.dayName}
                                    </Text>
                                    <Text
                                        style={[
                                            styles.dayNumText,
                                            day.isSelected && styles.dayNumSelected,
                                            !day.isSelected && day.isToday && styles.dayNumToday
                                        ]}
                                    >
                                        {day.dayNum}
                                    </Text>

                                    {/* Indicator Dot */}
                                    <View style={styles.dotContainer}>
                                        {hasTasks ? (
                                            <View
                                                style={[
                                                    styles.statusDot,
                                                    {
                                                        backgroundColor: day.isSelected
                                                            ? isAllDone
                                                                ? '#86efac'
                                                                : '#fff'
                                                            : isAllDone
                                                            ? '#22c55e'
                                                            : '#f59e0b'
                                                    }
                                                ]}
                                            />
                                        ) : (
                                            <View style={styles.statusDotEmpty} />
                                        )}
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>

                {/* 3. Daily Targets Section */}
                <View style={styles.tasksSection}>
                    <View style={styles.tasksSectionHeader}>
                        <View>
                            <View style={styles.sectionTitleRow}>
                                <Text style={styles.sectionTitle}>Daily Targets</Text>
                                <View style={styles.taskCountBadge}>
                                    <Text style={styles.taskCountText}>
                                        {completedCount}/{totalCount}
                                    </Text>
                                </View>
                            </View>
                            <Text style={styles.sectionSubtitle}>
                                Planned: {totalMinutesPlanned}m • Done: {totalMinutesDone}m
                            </Text>
                        </View>

                        <TouchableOpacity
                            onPress={() => {
                                setTaskTab('custom');
                                setTaskTitle('');
                                setTaskDuration(45);
                                setTaskNotes('');
                                setTaskModalVisible(true);
                            }}
                            style={styles.addTaskBtn}
                        >
                            <Ionicons name="add" size={18} color="#fff" />
                            <Text style={styles.addTaskBtnText}>Add</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Progress Bar */}
                    {totalCount > 0 && (
                        <View style={styles.progressBarBg}>
                            <View
                                style={[
                                    styles.progressBarFill,
                                    { width: `${progressPercent}%` }
                                ]}
                            />
                        </View>
                    )}

                    {/* Task List */}
                    {totalCount === 0 ? (
                        <View style={styles.emptyContainer}>
                            <View style={styles.emptyIconCircle}>
                                <Ionicons name="calendar-outline" size={32} color="#2563eb" />
                            </View>
                            <Text style={styles.emptyTitle}>No targets set for this day</Text>
                            <Text style={styles.emptySubtitle}>
                                Break your revision into 2 to 3 micro-targets to stay consistent.
                            </Text>
                            <TouchableOpacity
                                onPress={() => {
                                    setTaskTab('custom');
                                    setTaskModalVisible(true);
                                }}
                                style={styles.emptyAddBtn}
                            >
                                <Ionicons name="add-circle-outline" size={18} color="#fff" />
                                <Text style={styles.emptyAddBtnText}>Schedule First Target</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <View style={styles.taskList}>
                            {tasks.map(task => {
                                const isDone = task.status === 'completed';

                                return (
                                    <View
                                        key={task.id}
                                        style={[
                                            styles.taskItem,
                                            isDone ? styles.taskItemDone : styles.taskItemPending
                                        ]}
                                    >
                                        {/* Toggle Checkbox */}
                                        <TouchableOpacity
                                            onPress={() => handleToggleTask(task)}
                                            style={styles.checkBtn}
                                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                        >
                                            <Ionicons
                                                name={isDone ? 'checkmark-circle' : 'ellipse-outline'}
                                                size={24}
                                                color={isDone ? '#16a34a' : '#94a3b8'}
                                            />
                                        </TouchableOpacity>

                                        {/* Info */}
                                        <View style={styles.taskInfo}>
                                            <View style={styles.taskMetaRow}>
                                                <View
                                                    style={[
                                                        styles.taskTypeTag,
                                                        task.task_type === 'exam'
                                                            ? styles.tagExam
                                                            : task.task_type === 'content'
                                                            ? styles.tagCourse
                                                            : styles.tagCustom
                                                    ]}
                                                >
                                                    <Text style={styles.taskTypeTagText}>
                                                        {task.task_type || 'custom'}
                                                    </Text>
                                                </View>
                                                <Text style={styles.taskDurationText}>
                                                    <Ionicons name="time-outline" size={11} color="#64748b" /> {task.duration_minutes || 30}m
                                                </Text>
                                            </View>

                                            <Text
                                                style={[
                                                    styles.taskTitle,
                                                    isDone && styles.taskTitleDone
                                                ]}
                                                numberOfLines={2}
                                            >
                                                {task.title}
                                            </Text>

                                            {task.notes && (
                                                <Text style={styles.taskNotesText} numberOfLines={1}>
                                                    {task.notes}
                                                </Text>
                                            )}
                                        </View>

                                        {/* Actions */}
                                        <View style={styles.taskActions}>
                                            {/* Direct Exam Take */}
                                            {task.exam_id && (
                                                <TouchableOpacity
                                                    onPress={() => router.push(`/exam/${task.exam_id}/take`)}
                                                    style={styles.startExamBtn}
                                                >
                                                    <Text style={styles.startExamBtnText}>Start</Text>
                                                </TouchableOpacity>
                                            )}

                                            {/* Rollover to Tomorrow (if pending) */}
                                            {!isDone && (
                                                <TouchableOpacity
                                                    onPress={() => handleRolloverTask(task)}
                                                    style={styles.actionIconBtn}
                                                    title="Move to tomorrow"
                                                >
                                                    <Ionicons name="arrow-redo-outline" size={17} color="#d97706" />
                                                </TouchableOpacity>
                                            )}

                                            {/* Delete */}
                                            <TouchableOpacity
                                                onPress={() => handleDeleteTask(task.id)}
                                                style={styles.actionIconBtn}
                                            >
                                                <Ionicons name="trash-outline" size={17} color="#ef4444" />
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                );
                            })}
                        </View>
                    )}
                </View>
            </ScrollView>

            {/* =================================================== */}
            {/* MODAL: Set / Edit Goal */}
            {/* =================================================== */}
            <Modal
                visible={goalModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setGoalModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContainer}>
                        <View style={styles.modalHeader}>
                            <View style={styles.modalIconWrap}>
                                <Ionicons name="flag" size={20} color="#2563eb" />
                            </View>
                            <Text style={styles.modalTitle}>
                                {goal ? 'Edit Exam Target' : 'Set Exam Target'}
                            </Text>
                            <TouchableOpacity
                                onPress={() => setGoalModalVisible(false)}
                                style={styles.modalCloseBtn}
                            >
                                <Ionicons name="close" size={22} color="#64748b" />
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.inputLabel}>TARGET EXAM NAME *</Text>
                        <TextInput
                            style={styles.textInput}
                            placeholder="e.g. TNPSC Draughtsman Civil, APPSC AEE"
                            placeholderTextColor="#94a3b8"
                            value={targetExamName}
                            onChangeText={setTargetExamName}
                        />

                        <Text style={styles.inputLabel}>EXAM DATE (OPTIONAL)</Text>
                        <TouchableOpacity
                            style={[
                                styles.datePickerBtn,
                                targetExamDate ? styles.datePickerBtnActive : null
                            ]}
                            onPress={() => setShowDatePicker(true)}
                            activeOpacity={0.7}
                        >
                            <View style={styles.datePickerLeft}>
                                <View style={[styles.calendarIconCircle, targetExamDate ? styles.calendarIconCircleActive : null]}>
                                    <Ionicons
                                        name="calendar"
                                        size={16}
                                        color={targetExamDate ? "#2563eb" : "#64748b"}
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.datePickerText, targetExamDate ? styles.datePickerTextActive : null]}>
                                        {targetExamDate
                                            ? getExamDateSummary(targetExamDate)?.formatted
                                            : 'Tap to pick exam date'}
                                    </Text>
                                    {targetExamDate ? (
                                        <Text style={styles.datePickerDaysLeft}>
                                            {(() => {
                                                const summary = getExamDateSummary(targetExamDate);
                                                if (!summary || summary.diffDays == null) return '';
                                                if (summary.diffDays > 0) return `🎯 ${summary.diffDays} days remaining to prepare`;
                                                if (summary.diffDays === 0) return '🎯 Exam is today!';
                                                return `⚠️ Exam date passed (${Math.abs(summary.diffDays)} days ago)`;
                                            })()}
                                        </Text>
                                    ) : null}
                                </View>
                            </View>

                            {targetExamDate ? (
                                <TouchableOpacity
                                    onPress={(e) => {
                                        e.stopPropagation?.();
                                        setTargetExamDate('');
                                    }}
                                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                    style={styles.clearDateBtn}
                                >
                                    <Ionicons name="close-circle" size={18} color="#94a3b8" />
                                </TouchableOpacity>
                            ) : (
                                <Ionicons name="chevron-forward" size={16} color="#94a3b8" />
                            )}
                        </TouchableOpacity>

                        {/* Quick Presets */}
                        <View style={styles.quickPresetRow}>
                            <Text style={styles.quickPresetLabel}>Quick:</Text>
                            {[
                                { label: '+30d', days: 30 },
                                { label: '+60d', days: 60 },
                                { label: '+90d', days: 90 },
                                { label: '+6m', days: 180 }
                            ].map(p => (
                                <TouchableOpacity
                                    key={p.days}
                                    onPress={() => handleQuickPresetDays(p.days)}
                                    style={styles.quickPresetChip}
                                    activeOpacity={0.7}
                                >
                                    <Text style={styles.quickPresetChipText}>{p.label}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        {/* iOS Picker Wrap */}
                        {showDatePicker && Platform.OS === 'ios' && (
                            <View style={styles.iosPickerWrap}>
                                <View style={styles.iosPickerHeader}>
                                    <Text style={styles.iosPickerTitle}>Select Exam Date</Text>
                                    <TouchableOpacity onPress={() => setShowDatePicker(false)}>
                                        <Text style={styles.iosPickerDone}>Done</Text>
                                    </TouchableOpacity>
                                </View>
                                <DateTimePicker
                                    value={targetExamDate ? new Date(targetExamDate + 'T00:00:00') : new Date()}
                                    mode="date"
                                    display="spinner"
                                    onChange={handleDateChange}
                                />
                            </View>
                        )}

                        {/* Android Native Picker Dialog */}
                        {showDatePicker && Platform.OS === 'android' && (
                            <DateTimePicker
                                value={targetExamDate ? new Date(targetExamDate + 'T00:00:00') : new Date()}
                                mode="date"
                                display="default"
                                onChange={handleDateChange}
                            />
                        )}

                        <Text style={styles.inputLabel}>DAILY TARGET (HOURS)</Text>
                        <TextInput
                            style={styles.textInput}
                            placeholder="e.g. 3.0"
                            placeholderTextColor="#94a3b8"
                            keyboardType="numeric"
                            value={dailyTargetHours}
                            onChangeText={setDailyTargetHours}
                        />

                        <View style={styles.modalActionRow}>
                            <TouchableOpacity
                                onPress={() => setGoalModalVisible(false)}
                                style={styles.cancelBtn}
                            >
                                <Text style={styles.cancelBtnText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={handleSaveGoal}
                                disabled={savingGoal}
                                style={styles.confirmBtn}
                            >
                                <Text style={styles.confirmBtnText}>
                                    {savingGoal ? 'Saving...' : 'Save Target'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            {/* =================================================== */}
            {/* MODAL: Add Task */}
            {/* =================================================== */}
            <Modal
                visible={taskModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setTaskModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContainer}>
                        <View style={styles.modalHeader}>
                            <View style={styles.modalIconWrap}>
                                <Ionicons name="add" size={20} color="#2563eb" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.modalTitle}>Add Study Target</Text>
                                <Text style={styles.modalSubtitle}>Date: {selectedDate}</Text>
                            </View>
                            <TouchableOpacity
                                onPress={() => setTaskModalVisible(false)}
                                style={styles.modalCloseBtn}
                            >
                                <Ionicons name="close" size={22} color="#64748b" />
                            </TouchableOpacity>
                        </View>

                        {/* Segment Tabs */}
                        <View style={styles.tabsRow}>
                            <TouchableOpacity
                                onPress={() => setTaskTab('custom')}
                                style={[styles.tabBtn, taskTab === 'custom' && styles.tabBtnActive]}
                            >
                                <Text style={[styles.tabText, taskTab === 'custom' && styles.tabTextActive]}>
                                    Custom
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => setTaskTab('exam')}
                                style={[styles.tabBtn, taskTab === 'exam' && styles.tabBtnActive]}
                            >
                                <Text style={[styles.tabText, taskTab === 'exam' && styles.tabTextActive]}>
                                    From Exams
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => setTaskTab('course')}
                                style={[styles.tabBtn, taskTab === 'course' && styles.tabBtnActive]}
                            >
                                <Text style={[styles.tabText, taskTab === 'course' && styles.tabTextActive]}>
                                    From Courses
                                </Text>
                            </TouchableOpacity>
                        </View>

                        {/* Tab Content */}
                        {taskTab === 'custom' && (
                            <View>
                                <Text style={styles.inputLabel}>TOPIC / TARGET TITLE *</Text>
                                <TextInput
                                    style={styles.textInput}
                                    placeholder="e.g. Read Surveying Unit 4, Practice 50 MCQs"
                                    placeholderTextColor="#94a3b8"
                                    value={taskTitle}
                                    onChangeText={setTaskTitle}
                                />
                            </View>
                        )}

                        {taskTab === 'exam' && (
                            <View style={{ marginBottom: 12 }}>
                                <Text style={styles.inputLabel}>SELECT EXAM *</Text>
                                <ScrollView style={{ maxHeight: 130 }} nestedScrollEnabled>
                                    {availableExams.map(ex => (
                                        <TouchableOpacity
                                            key={ex.id}
                                            onPress={() => {
                                                setSelectedExam(ex);
                                                setTaskTitle(`Take: ${ex.title}`);
                                                setTaskDuration(ex.duration_minutes || 60);
                                            }}
                                            style={[
                                                styles.pickerItem,
                                                selectedExam?.id === ex.id && styles.pickerItemSelected
                                            ]}
                                        >
                                            <Ionicons
                                                name={selectedExam?.id === ex.id ? 'radio-button-on' : 'radio-button-off'}
                                                size={16}
                                                color="#2563eb"
                                            />
                                            <Text style={styles.pickerItemText} numberOfLines={1}>
                                                {ex.title} ({ex.duration_minutes || 60}m)
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </ScrollView>
                            </View>
                        )}

                        {taskTab === 'course' && (
                            <View style={{ marginBottom: 12 }}>
                                <Text style={styles.inputLabel}>SELECT COURSE *</Text>
                                <ScrollView style={{ maxHeight: 130 }} nestedScrollEnabled>
                                    {availableCourses.map(cr => (
                                        <TouchableOpacity
                                            key={cr.id}
                                            onPress={() => {
                                                setSelectedCourse(cr);
                                                setTaskTitle(`Study: ${cr.title}`);
                                            }}
                                            style={[
                                                styles.pickerItem,
                                                selectedCourse?.id === cr.id && styles.pickerItemSelected
                                            ]}
                                        >
                                            <Ionicons
                                                name={selectedCourse?.id === cr.id ? 'radio-button-on' : 'radio-button-off'}
                                                size={16}
                                                color="#2563eb"
                                            />
                                            <Text style={styles.pickerItemText} numberOfLines={1}>
                                                {cr.title}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </ScrollView>
                            </View>
                        )}

                        {/* Duration Presets */}
                        <Text style={styles.inputLabel}>DURATION</Text>
                        <View style={styles.durationRow}>
                            {DURATION_PRESETS.map(p => (
                                <TouchableOpacity
                                    key={p.value}
                                    onPress={() => setTaskDuration(p.value)}
                                    style={[
                                        styles.durationChip,
                                        taskDuration === p.value && styles.durationChipActive
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.durationChipText,
                                            taskDuration === p.value && styles.durationChipTextActive
                                        ]}
                                    >
                                        {p.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        {/* Notes */}
                        <Text style={styles.inputLabel}>NOTES / FOCUS TIP (OPTIONAL)</Text>
                        <TextInput
                            style={[styles.textInput, { height: 50 }]}
                            placeholder="e.g. Focus on formulas, make flashcards"
                            placeholderTextColor="#94a3b8"
                            multiline
                            value={taskNotes}
                            onChangeText={setTaskNotes}
                        />

                        {/* Action buttons */}
                        <View style={styles.modalActionRow}>
                            <TouchableOpacity
                                onPress={() => setTaskModalVisible(false)}
                                style={styles.cancelBtn}
                            >
                                <Text style={styles.cancelBtnText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={handleSaveTask}
                                disabled={savingTask}
                                style={styles.confirmBtn}
                            >
                                <Text style={styles.confirmBtnText}>
                                    {savingTask ? 'Scheduling...' : 'Schedule'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#f8fafc'
    },
    centerContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20
    },
    loadingText: {
        marginTop: 12,
        fontSize: 14,
        color: '#64748b',
        fontWeight: '500'
    },
    navBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: '#fff',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9'
    },
    iconButton: {
        padding: 4
    },
    navTitleContainer: {
        flex: 1,
        marginLeft: 12
    },
    navTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#0f172a'
    },
    navSubtitle: {
        fontSize: 11,
        color: '#64748b',
        fontWeight: '500'
    },
    targetBadgeBtn: {
        padding: 8,
        borderRadius: 12,
        backgroundColor: '#eff6ff'
    },
    scroll: {
        flex: 1
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 40
    },

    /* Goal Hero Card */
    goalCard: {
        backgroundColor: '#1d4ed8',
        borderRadius: 22,
        padding: 18,
        marginBottom: 16,
        shadowColor: '#1d4ed8',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 10,
        elevation: 6
    },
    goalCardHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between'
    },
    goalPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: 'rgba(255,255,255,0.18)',
        alignSelf: 'flex-start',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 10,
        marginBottom: 6
    },
    goalPillText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#bfdbfe',
        letterSpacing: 0.5
    },
    goalExamName: {
        fontSize: 20,
        fontWeight: '900',
        color: '#fff',
        marginBottom: 2
    },
    goalDailyTarget: {
        fontSize: 12,
        color: '#bfdbfe'
    },
    editGoalBtn: {
        padding: 8,
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderRadius: 12
    },
    goalStatsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-around',
        backgroundColor: 'rgba(255,255,255,0.12)',
        borderRadius: 14,
        marginTop: 14,
        paddingVertical: 10
    },
    statBox: {
        alignItems: 'center'
    },
    statLabel: {
        fontSize: 9,
        fontWeight: '700',
        color: '#93c5fd',
        letterSpacing: 0.5,
        marginBottom: 2
    },
    statValueBold: {
        fontSize: 16,
        fontWeight: '800',
        color: '#fde047'
    },
    streakRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2
    },
    statDivider: {
        width: 1,
        height: 24,
        backgroundColor: 'rgba(255,255,255,0.18)'
    },

    /* Week Ribbon Card */
    weekCard: {
        backgroundColor: '#fff',
        borderRadius: 18,
        padding: 14,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 3,
        elevation: 2
    },
    weekHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12
    },
    selectedDateLabel: {
        fontSize: 14,
        fontWeight: '800',
        color: '#1e293b'
    },
    weekNavControls: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6
    },
    todayBtn: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        backgroundColor: '#eff6ff',
        borderRadius: 8
    },
    todayBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#2563eb'
    },
    arrowBtn: {
        padding: 4,
        borderRadius: 8,
        backgroundColor: '#f1f5f9'
    },
    weekGrid: {
        flexDirection: 'row',
        justifyContent: 'space-between'
    },
    dayItem: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 8,
        borderRadius: 12,
        backgroundColor: '#f8fafc',
        marginHorizontal: 2
    },
    dayItemSelected: {
        backgroundColor: '#2563eb'
    },
    dayItemToday: {
        borderWidth: 1.5,
        borderColor: '#93c5fd',
        backgroundColor: '#eff6ff'
    },
    dayNameText: {
        fontSize: 10,
        fontWeight: '600',
        color: '#64748b',
        textTransform: 'uppercase'
    },
    dayNameSelected: {
        color: '#e0e7ff'
    },
    dayNameToday: {
        color: '#2563eb'
    },
    dayNumText: {
        fontSize: 15,
        fontWeight: '800',
        color: '#1e293b',
        marginTop: 2
    },
    dayNumSelected: {
        color: '#fff'
    },
    dayNumToday: {
        color: '#1e40af'
    },
    dotContainer: {
        height: 6,
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 4
    },
    statusDot: {
        width: 5,
        height: 5,
        borderRadius: 2.5
    },
    statusDotEmpty: {
        width: 5,
        height: 5
    },

    /* Tasks Section */
    tasksSection: {
        backgroundColor: '#fff',
        borderRadius: 20,
        padding: 16,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 3,
        elevation: 2
    },
    tasksSectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12
    },
    sectionTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: '#0f172a'
    },
    taskCountBadge: {
        paddingHorizontal: 7,
        paddingVertical: 2,
        backgroundColor: '#f1f5f9',
        borderRadius: 8
    },
    taskCountText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#475569'
    },
    sectionSubtitle: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 2
    },
    addTaskBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 12,
        paddingVertical: 7,
        backgroundColor: '#2563eb',
        borderRadius: 10
    },
    addTaskBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#fff'
    },
    progressBarBg: {
        height: 6,
        backgroundColor: '#f1f5f9',
        borderRadius: 3,
        overflow: 'hidden',
        marginBottom: 14
    },
    progressBarFill: {
        height: '100%',
        backgroundColor: '#16a34a',
        borderRadius: 3
    },

    /* Empty state */
    emptyContainer: {
        paddingVertical: 28,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: '#e2e8f0',
        borderStyle: 'dashed',
        borderRadius: 16,
        marginTop: 4
    },
    emptyIconCircle: {
        width: 52,
        height: 52,
        borderRadius: 26,
        backgroundColor: '#eff6ff',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 10
    },
    emptyTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#1e293b',
        marginBottom: 4
    },
    emptySubtitle: {
        fontSize: 12,
        color: '#64748b',
        textAlign: 'center',
        maxWidth: 240,
        marginBottom: 14
    },
    emptyAddBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#2563eb',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 12
    },
    emptyAddBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#fff'
    },

    /* Task Items */
    taskList: {
        gap: 10
    },
    taskItem: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        padding: 12,
        borderRadius: 14,
        borderWidth: 1
    },
    taskItemPending: {
        backgroundColor: '#fff',
        borderColor: '#e2e8f0'
    },
    taskItemDone: {
        backgroundColor: '#f0fdf4',
        borderColor: '#bbf7d0'
    },
    checkBtn: {
        marginRight: 10,
        marginTop: 2
    },
    taskInfo: {
        flex: 1
    },
    taskMetaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 3
    },
    taskTypeTag: {
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: 5
    },
    tagExam: {
        backgroundColor: '#dbeafe'
    },
    tagCourse: {
        backgroundColor: '#f3e8ff'
    },
    tagCustom: {
        backgroundColor: '#f1f5f9'
    },
    taskTypeTagText: {
        fontSize: 9,
        fontWeight: '700',
        color: '#1e40af',
        textTransform: 'uppercase'
    },
    taskDurationText: {
        fontSize: 10,
        color: '#64748b',
        fontWeight: '600'
    },
    taskTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0f172a',
        lineHeight: 18
    },
    taskTitleDone: {
        textDecorationLine: 'line-through',
        color: '#94a3b8'
    },
    taskNotesText: {
        fontSize: 11,
        color: '#64748b',
        fontStyle: 'italic',
        marginTop: 2
    },
    taskActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginLeft: 6
    },
    startExamBtn: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        backgroundColor: '#2563eb',
        borderRadius: 8
    },
    startExamBtnText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#fff'
    },
    actionIconBtn: {
        padding: 5
    },

    /* Modal */
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20
    },
    modalContainer: {
        width: '100%',
        backgroundColor: '#fff',
        borderRadius: 22,
        padding: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.25,
        shadowRadius: 15,
        elevation: 10
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 16
    },
    modalIconWrap: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#eff6ff',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10
    },
    modalTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: '#0f172a'
    },
    modalSubtitle: {
        fontSize: 11,
        color: '#64748b'
    },
    modalCloseBtn: {
        padding: 4
    },
    inputLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: '#475569',
        letterSpacing: 0.5,
        marginBottom: 6,
        marginTop: 8
    },
    textInput: {
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 13,
        color: '#0f172a',
        backgroundColor: '#f8fafc'
    },
    datePickerBtn: {
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        backgroundColor: '#f8fafc',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        minHeight: 46
    },
    datePickerBtnActive: {
        borderColor: '#93c5fd',
        backgroundColor: '#eff6ff'
    },
    datePickerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1
    },
    calendarIconCircle: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
        justifyContent: 'center'
    },
    calendarIconCircleActive: {
        backgroundColor: '#dbeafe'
    },
    datePickerText: {
        fontSize: 13,
        color: '#94a3b8',
        fontWeight: '500'
    },
    datePickerTextActive: {
        fontSize: 13,
        color: '#0f172a',
        fontWeight: '700'
    },
    datePickerDaysLeft: {
        fontSize: 11,
        color: '#059669',
        fontWeight: '600',
        marginTop: 2
    },
    clearDateBtn: {
        padding: 4
    },
    quickPresetRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 8,
        marginBottom: 2
    },
    quickPresetLabel: {
        fontSize: 11,
        color: '#64748b',
        fontWeight: '700'
    },
    quickPresetChip: {
        backgroundColor: '#f1f5f9',
        paddingHorizontal: 9,
        paddingVertical: 4.5,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#e2e8f0'
    },
    quickPresetChipText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#334155'
    },
    iosPickerWrap: {
        backgroundColor: '#fff',
        borderRadius: 12,
        marginTop: 8,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        overflow: 'hidden'
    },
    iosPickerHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 8,
        backgroundColor: '#f8fafc',
        borderBottomWidth: 1,
        borderBottomColor: '#e2e8f0'
    },
    iosPickerTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#475569'
    },
    iosPickerDone: {
        fontSize: 13,
        fontWeight: '700',
        color: '#2563eb'
    },
    modalActionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 10,
        marginTop: 20
    },
    cancelBtn: {
        paddingHorizontal: 14,
        paddingVertical: 10
    },
    cancelBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#64748b'
    },
    confirmBtn: {
        backgroundColor: '#2563eb',
        paddingHorizontal: 18,
        paddingVertical: 10,
        borderRadius: 12
    },
    confirmBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#fff'
    },

    /* Tabs in Task Modal */
    tabsRow: {
        flexDirection: 'row',
        backgroundColor: '#f1f5f9',
        borderRadius: 12,
        padding: 3,
        marginBottom: 10
    },
    tabBtn: {
        flex: 1,
        paddingVertical: 7,
        alignItems: 'center',
        borderRadius: 9
    },
    tabBtnActive: {
        backgroundColor: '#fff',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1
    },
    tabText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#64748b'
    },
    tabTextActive: {
        color: '#2563eb',
        fontWeight: '700'
    },
    durationRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 4
    },
    durationChip: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: '#f1f5f9'
    },
    durationChipActive: {
        backgroundColor: '#2563eb'
    },
    durationChipText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#475569'
    },
    durationChipTextActive: {
        color: '#fff'
    },
    pickerItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 7,
        paddingHorizontal: 8,
        borderRadius: 8,
        backgroundColor: '#f8fafc',
        marginBottom: 4
    },
    pickerItemSelected: {
        backgroundColor: '#eff6ff',
        borderWidth: 1,
        borderColor: '#bfdbfe'
    },
    pickerItemText: {
        fontSize: 12,
        color: '#1e293b',
        fontWeight: '600'
    }
});
