'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  CalendarCheck,
  Target,
  Flame,
  Plus,
  CheckCircle2,
  Circle,
  Clock,
  RotateCcw,
  Trash2,
  Calendar as CalendarIcon,
  BookOpen,
  FileText,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  TrendingUp,
  AlertCircle,
  Edit2,
  Check,
  X,
  Layers,
  ArrowRight
} from 'lucide-react';

const DURATION_PRESETS = [
  { label: '15m', value: 15 },
  { label: '30m', value: 30 },
  { label: '45m', value: 45 },
  { label: '1h', value: 60 },
  { label: '1.5h', value: 90 },
  { label: '2h', value: 120 }
];

export default function StudyPlanner() {
  const router = useRouter();

  // State
  const [loading, setLoading] = useState(true);
  const [goal, setGoal] = useState(null);
  const [daysRemaining, setDaysRemaining] = useState(null);
  const [selectedDate, setSelectedDate] = useState(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  const [tasks, setTasks] = useState([]);
  const [weekSummary, setWeekSummary] = useState({});
  const [todaySummary, setTodaySummary] = useState({
    total: 0,
    completed: 0,
    minutesPlanned: 0,
    minutesCompleted: 0,
    percentage: 0,
    streak: 0
  });

  // Modal states
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);

  // Goal Form state
  const [goalForm, setGoalForm] = useState({
    target_exam_name: '',
    target_exam_date: '',
    daily_target_hours: 3.0
  });

  // Task Form state
  const [taskTab, setTaskTab] = useState('custom'); // 'custom' | 'exam' | 'course'
  const [taskForm, setTaskForm] = useState({
    title: '',
    duration_minutes: 45,
    task_type: 'custom',
    exam_id: '',
    exam_title: '',
    course_id: '',
    course_title: '',
    notes: '',
    scheduled_date: ''
  });

  // Quick picker data (courses and exams)
  const [quickData, setQuickData] = useState({ courses: [], exams: [] });
  const [savingTask, setSavingTask] = useState(false);
  const [savingGoal, setSavingGoal] = useState(false);

  // Week Ribbon calculation around selectedDate
  const weekDays = useMemo(() => {
    const curr = new Date(selectedDate);
    const dayOfWeek = curr.getDay(); // 0 is Sunday
    // Start on Monday (or Sunday)
    const start = new Date(curr);
    start.setDate(curr.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));

    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const str = d.toISOString().split('T')[0];
      days.push({
        dateStr: str,
        dayName: d.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: d.getDate(),
        isToday: str === new Date().toISOString().split('T')[0],
        isSelected: str === selectedDate
      });
    }
    return days;
  }, [selectedDate]);

  // Telemetry logger helper
  const logTelemetry = async (eventType, metadata = {}) => {
    try {
      await fetch('/api/student/study-planner/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event_type: eventType, metadata })
      });
    } catch (e) {
      // Non-blocking
    }
  };

  // Initial Load
  useEffect(() => {
    fetchGoal();
    fetchQuickData();
    logTelemetry('planner_opened');
  }, []);

  // Fetch tasks when selectedDate changes or week changes
  useEffect(() => {
    fetchTasksForDate(selectedDate);
    fetchWeekTasks();
  }, [selectedDate]);

  // Fetch Goal
  const fetchGoal = async () => {
    try {
      const res = await fetch('/api/student/study-planner/goals');
      if (res.ok) {
        const data = await res.json();
        setGoal(data.goal);
        setDaysRemaining(data.daysRemaining);
        if (data.goal) {
          setGoalForm({
            target_exam_name: data.goal.target_exam_name || '',
            target_exam_date: data.goal.target_exam_date ? data.goal.target_exam_date.split('T')[0] : '',
            daily_target_hours: data.goal.daily_target_hours || 3.0
          });
        }
      }
    } catch (err) {
      console.error('Failed to load goal:', err);
    }
  };

  // Fetch Quick Picker data (enrolled exams and courses)
  const fetchQuickData = async () => {
    try {
      const res = await fetch('/api/student/study-planner/quick-list');
      if (res.ok) {
        const data = await res.json();
        setQuickData({
          courses: data.courses || [],
          exams: data.exams || []
        });
      }
    } catch (err) {
      console.error('Failed to load quick list:', err);
    }
  };

  // Fetch tasks for single date
  const fetchTasksForDate = async (dateStr) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/student/study-planner/tasks?date=${dateStr}`);
      if (res.ok) {
        const data = await res.json();
        setTasks(data.tasks || []);
        if (data.todaySummary) {
          setTodaySummary(data.todaySummary);
        }
      }
    } catch (err) {
      console.error('Failed to load tasks:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch tasks for whole current week to show indicator dots on week ribbon
  const fetchWeekTasks = async () => {
    if (!weekDays.length) return;
    const start = weekDays[0].dateStr;
    const end = weekDays[6].dateStr;
    try {
      const res = await fetch(`/api/student/study-planner/tasks?startDate=${start}&endDate=${end}`);
      if (res.ok) {
        const data = await res.json();
        const map = {};
        (data.tasks || []).forEach(t => {
          const dStr = t.scheduled_date ? t.scheduled_date.split('T')[0] : '';
          if (!map[dStr]) map[dStr] = { total: 0, completed: 0 };
          map[dStr].total++;
          if (t.status === 'completed') map[dStr].completed++;
        });
        setWeekSummary(map);
      }
    } catch (err) {
      console.error('Failed to load week tasks:', err);
    }
  };

  // Save Goal
  const handleSaveGoal = async (e) => {
    e.preventDefault();
    if (!goalForm.target_exam_name.trim()) return;
    setSavingGoal(true);
    try {
      const res = await fetch('/api/student/study-planner/goals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(goalForm)
      });
      if (res.ok) {
        const data = await res.json();
        setGoal(data.goal);
        setDaysRemaining(data.daysRemaining);
        setIsGoalModalOpen(false);
      }
    } catch (err) {
      console.error('Failed to save goal:', err);
    } finally {
      setSavingGoal(false);
    }
  };

  // Open Task Modal
  const openAddTaskModal = (presetType = 'custom') => {
    setTaskTab(presetType);
    setTaskForm({
      title: '',
      duration_minutes: 45,
      task_type: presetType,
      exam_id: '',
      exam_title: '',
      course_id: '',
      course_title: '',
      notes: '',
      scheduled_date: selectedDate
    });
    setIsTaskModalOpen(true);
  };

  // Save Task
  const handleSaveTask = async (e) => {
    e.preventDefault();
    let finalTitle = taskForm.title.trim();
    let finalType = taskTab;

    if (taskTab === 'exam') {
      finalType = 'exam';
      if (!finalTitle && taskForm.exam_title) {
        finalTitle = `Exam: ${taskForm.exam_title}`;
      }
    } else if (taskTab === 'course') {
      finalType = 'content';
      if (!finalTitle && taskForm.course_title) {
        finalTitle = `Study: ${taskForm.course_title}`;
      }
    }

    if (!finalTitle) return;

    setSavingTask(true);
    try {
      const payload = {
        ...taskForm,
        title: finalTitle,
        task_type: finalType,
        goal_id: goal?.id || null
      };

      const res = await fetch('/api/student/study-planner/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        setIsTaskModalOpen(false);
        fetchTasksForDate(selectedDate);
        fetchWeekTasks();
      }
    } catch (err) {
      console.error('Failed to create task:', err);
    } finally {
      setSavingTask(false);
    }
  };

  // Toggle Task Completion
  const handleToggleTask = async (task) => {
    const newStatus = task.status === 'completed' ? 'pending' : 'completed';
    // Optimistic update
    setTasks(prev =>
      prev.map(t => (t.id === task.id ? { ...t, status: newStatus } : t))
    );

    try {
      const res = await fetch('/api/student/study-planner/tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: task.id, status: newStatus })
      });
      if (res.ok) {
        fetchTasksForDate(selectedDate);
        fetchWeekTasks();
      }
    } catch (err) {
      console.error('Failed to toggle task:', err);
      fetchTasksForDate(selectedDate);
    }
  };

  // Rollover Task to Tomorrow
  const handleRolloverTask = async (task) => {
    const curDate = new Date(task.scheduled_date || selectedDate);
    curDate.setDate(curDate.getDate() + 1);
    const tomorrowStr = curDate.toISOString().split('T')[0];

    try {
      const res = await fetch('/api/student/study-planner/tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: task.id,
          scheduled_date: tomorrowStr,
          isRollover: true
        })
      });

      if (res.ok) {
        fetchTasksForDate(selectedDate);
        fetchWeekTasks();
      }
    } catch (err) {
      console.error('Failed to rollover task:', err);
    }
  };

  // Delete Task
  const handleDeleteTask = async (taskId) => {
    if (!window.confirm('Are you sure you want to remove this task?')) return;
    try {
      const res = await fetch(`/api/student/study-planner/tasks?id=${taskId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setTasks(prev => prev.filter(t => t.id !== taskId));
        fetchWeekTasks();
      }
    } catch (err) {
      console.error('Failed to delete task:', err);
    }
  };

  // Change Week
  const handleShiftDate = (offsetDays) => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + offsetDays);
    setSelectedDate(d.toISOString().split('T')[0]);
  };

  // Daily Metrics
  const dailyTotal = tasks.length;
  const dailyCompleted = tasks.filter(t => t.status === 'completed').length;
  const dailyPercent = dailyTotal > 0 ? Math.round((dailyCompleted / dailyTotal) * 100) : 0;
  const dailyMinutesPlanned = tasks.reduce((sum, t) => sum + (t.duration_minutes || 0), 0);
  const dailyMinutesDone = tasks
    .filter(t => t.status === 'completed')
    .reduce((sum, t) => sum + (t.duration_minutes || 0), 0);

  const formattedSelectedDate = new Date(selectedDate + 'T00:00:00').toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 pb-12">
      {/* 1. Goal & Header Hero Card */}
      <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-sky-700 rounded-3xl p-6 md:p-8 text-white shadow-xl relative overflow-hidden">
        {/* Background glow decoration */}
        <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-xs font-semibold tracking-wide">
              <CalendarCheck size={14} className="text-blue-200" />
              <span>STUDY PLANNER (PHASE 1)</span>
            </div>

            {goal ? (
              <div>
                <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight flex items-center gap-3">
                  <span>{goal.target_exam_name}</span>
                  <button
                    onClick={() => setIsGoalModalOpen(true)}
                    className="p-1.5 bg-white/15 hover:bg-white/25 rounded-lg text-white/90 transition-all text-xs flex items-center gap-1"
                    title="Edit Target"
                  >
                    <Edit2 size={13} />
                    <span className="hidden sm:inline">Edit</span>
                  </button>
                </h1>
                <p className="text-blue-100 text-sm mt-1">
                  Target Daily Study:{' '}
                  <span className="font-semibold text-white">
                    {goal.daily_target_hours || 3} Hours / Day
                  </span>
                </p>
              </div>
            ) : (
              <div>
                <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
                  Design Your Daily Study Routine
                </h1>
                <p className="text-blue-100 text-sm mt-1">
                  Set your target exam & countdown to stay accountable every day.
                </p>
              </div>
            )}
          </div>

          {/* Goal Action Badges / Setup CTA */}
          <div className="flex flex-wrap items-center gap-3">
            {goal ? (
              <>
                {daysRemaining !== null && (
                  <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-2xl px-4 py-3 text-center min-w-[110px]">
                    <div className="text-xs uppercase tracking-wider text-blue-200 font-semibold">
                      Countdown
                    </div>
                    <div className="text-2xl md:text-3xl font-black text-amber-300">
                      {daysRemaining} <span className="text-xs text-white/90">days</span>
                    </div>
                  </div>
                )}

                <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-2xl px-4 py-3 text-center min-w-[110px]">
                  <div className="text-xs uppercase tracking-wider text-blue-200 font-semibold flex items-center justify-center gap-1">
                    <Flame size={13} className="text-orange-400" /> Streak
                  </div>
                  <div className="text-2xl md:text-3xl font-black text-white">
                    {todaySummary.streak || 0}{' '}
                    <span className="text-xs text-blue-200">days</span>
                  </div>
                </div>
              </>
            ) : (
              <button
                onClick={() => setIsGoalModalOpen(true)}
                className="px-5 py-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-2xl shadow-lg transition-all flex items-center gap-2 text-sm"
              >
                <Target size={18} /> Set Exam Target
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. Interactive Week Navigation Ribbon */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
        <div className="flex items-center justify-between mb-3 px-1">
          <div className="flex items-center gap-2">
            <CalendarIcon size={18} className="text-blue-600" />
            <h2 className="text-base font-bold text-slate-800">{formattedSelectedDate}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedDate(new Date().toISOString().split('T')[0])}
              className="px-2.5 py-1 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
            >
              Today
            </button>
            <div className="flex items-center border border-slate-200 rounded-lg">
              <button
                onClick={() => handleShiftDate(-1)}
                className="p-1 hover:bg-slate-100 rounded-l text-slate-600 transition-colors"
                title="Previous Day"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                onClick={() => handleShiftDate(1)}
                className="p-1 hover:bg-slate-100 rounded-r text-slate-600 transition-colors"
                title="Next Day"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* 7-Day Ribbon */}
        <div className="grid grid-cols-7 gap-2">
          {weekDays.map(day => {
            const sum = weekSummary[day.dateStr];
            const hasTasks = sum && sum.total > 0;
            const isAllDone = hasTasks && sum.completed >= sum.total;

            return (
              <button
                key={day.dateStr}
                onClick={() => setSelectedDate(day.dateStr)}
                className={`flex flex-col items-center justify-center py-2.5 px-1 rounded-xl transition-all text-center relative ${
                  day.isSelected
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20 font-bold'
                    : day.isToday
                    ? 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 font-semibold'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100 font-medium'
                }`}
              >
                <span className="text-[11px] uppercase tracking-wider opacity-80">
                  {day.dayName}
                </span>
                <span className="text-lg font-extrabold mt-0.5">{day.dayNum}</span>

                {/* Status Dot */}
                <div className="mt-1 flex items-center justify-center gap-0.5 h-1.5">
                  {hasTasks ? (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        day.isSelected
                          ? isAllDone
                            ? 'bg-emerald-300'
                            : 'bg-white'
                          : isAllDone
                          ? 'bg-emerald-500'
                          : 'bg-amber-400'
                      }`}
                    />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-transparent" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Today's Focus & Daily Task Checklist */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-6">
        {/* Daily Progress Bar & Action */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-bold text-slate-900">Today's Schedule & Tasks</h3>
              <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                {dailyCompleted}/{dailyTotal} Done
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-3">
              <span>
                Planned: <strong className="text-slate-700">{dailyMinutesPlanned} mins</strong>
              </span>
              <span>•</span>
              <span>
                Completed: <strong className="text-emerald-600">{dailyMinutesDone} mins</strong>
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => openAddTaskModal('custom')}
              className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow transition-all flex items-center gap-2"
            >
              <Plus size={16} /> Add Task
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        {dailyTotal > 0 && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-semibold text-slate-600">
              <span>Daily Completion</span>
              <span>{dailyPercent}%</span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
              <div
                className="bg-emerald-500 h-full rounded-full transition-all duration-500 ease-out"
                style={{ width: `${dailyPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* Task List */}
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-sm">
            Loading scheduled tasks...
          </div>
        ) : tasks.length === 0 ? (
          /* Empty State */
          <div className="py-12 px-4 text-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50">
            <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <CalendarCheck size={24} />
            </div>
            <h4 className="text-base font-bold text-slate-800">No study tasks planned for this day</h4>
            <p className="text-sm text-slate-500 max-w-sm mx-auto mt-1 mb-5">
              High achievers break their study into 2 to 4 small daily targets. Add a test, revision topic, or chapter note!
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                onClick={() => openAddTaskModal('exam')}
                className="px-3.5 py-2 bg-white hover:bg-slate-50 text-blue-600 border border-blue-200 text-xs font-semibold rounded-xl shadow-sm transition-all flex items-center gap-1.5"
              >
                <FileText size={14} /> Schedule an Exam
              </button>
              <button
                onClick={() => openAddTaskModal('course')}
                className="px-3.5 py-2 bg-white hover:bg-slate-50 text-indigo-600 border border-indigo-200 text-xs font-semibold rounded-xl shadow-sm transition-all flex items-center gap-1.5"
              >
                <BookOpen size={14} /> Schedule Course Content
              </button>
              <button
                onClick={() => openAddTaskModal('custom')}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow transition-all flex items-center gap-1.5"
              >
                <Plus size={14} /> Custom Task
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {tasks.map((task) => {
              const isDone = task.status === 'completed';

              return (
                <div
                  key={task.id}
                  className={`group p-4 rounded-2xl border transition-all flex items-start gap-3.5 ${
                    isDone
                      ? 'bg-emerald-50/40 border-emerald-200/80 text-slate-500'
                      : 'bg-white border-slate-200/90 hover:border-blue-300 hover:shadow-sm text-slate-800'
                  }`}
                >
                  {/* Completion Toggle */}
                  <button
                    onClick={() => handleToggleTask(task)}
                    className="mt-0.5 text-slate-400 hover:text-emerald-600 transition-colors flex-shrink-0"
                    title={isDone ? 'Mark as pending' : 'Mark as complete'}
                  >
                    {isDone ? (
                      <CheckCircle2 size={22} className="text-emerald-600 fill-emerald-50" />
                    ) : (
                      <Circle size={22} className="hover:text-slate-600" />
                    )}
                  </button>

                  {/* Task Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      {/* Task Type Badge */}
                      <span
                        className={`text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                          task.task_type === 'exam'
                            ? 'bg-blue-100 text-blue-700'
                            : task.task_type === 'content'
                            ? 'bg-purple-100 text-purple-700'
                            : task.task_type === 'revision'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {task.task_type || 'custom'}
                      </span>

                      {/* Duration */}
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <Clock size={12} />
                        {task.duration_minutes || 30} mins
                      </span>

                      {/* Course / Exam Origin label if available */}
                      {task.course_title && (
                        <span className="text-xs text-slate-400 truncate max-w-[200px]">
                          • {task.course_title}
                        </span>
                      )}
                    </div>

                    <h4
                      className={`text-sm md:text-base font-semibold leading-snug ${
                        isDone ? 'line-through text-slate-400' : 'text-slate-900'
                      }`}
                    >
                      {task.title}
                    </h4>

                    {task.notes && (
                      <p className="text-xs text-slate-500 mt-1 italic">{task.notes}</p>
                    )}
                  </div>

                  {/* Quick Action Button & Rollover / Delete */}
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {/* Direct Take/Study link */}
                    {task.exam_id && (
                      <button
                        onClick={() => router.push(`/student/exam/${task.exam_id}/take`)}
                        className="px-2.5 py-1 text-xs font-semibold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors flex items-center gap-1"
                        title="Open Exam"
                      >
                        <span>Start</span>
                        <ArrowRight size={12} />
                      </button>
                    )}
                    {task.course_id && !task.exam_id && (
                      <button
                        onClick={() => router.push(`/student/course/${task.course_id}`)}
                        className="px-2.5 py-1 text-xs font-semibold text-purple-600 hover:text-purple-800 bg-purple-50 hover:bg-purple-100 rounded-lg transition-colors flex items-center gap-1"
                        title="Open Course"
                      >
                        <span>Open</span>
                        <ArrowRight size={12} />
                      </button>
                    )}

                    {/* Rollover to Tomorrow (if pending) */}
                    {!isDone && (
                      <button
                        onClick={() => handleRolloverTask(task)}
                        className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                        title="Postpone / Move to Tomorrow"
                      >
                        <RotateCcw size={16} />
                      </button>
                    )}

                    {/* Delete Task */}
                    <button
                      onClick={() => handleDeleteTask(task.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                      title="Delete Task"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Tips & 30-Day Guidance Card */}
      <div className="bg-slate-50 rounded-2xl p-5 border border-slate-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center flex-shrink-0">
            <TrendingUp size={20} />
          </div>
          <div>
            <h5 className="text-sm font-bold text-slate-800">
              Why Manual Daily Planning Works
            </h5>
            <p className="text-xs text-slate-500">
              Setting 2 to 4 micro-targets each evening builds habit consistency and improves mock test scores. Rollover incomplete tasks instead of letting them pile up!
            </p>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* MODAL: Set / Edit Target Exam Goal */}
      {/* ======================================================== */}
      {isGoalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 relative">
            <button
              onClick={() => setIsGoalModalOpen(false)}
              className="absolute top-5 right-5 p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X size={20} />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
                <Target size={20} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {goal ? 'Edit Your Exam Target' : 'Set Your Exam Target'}
                </h3>
                <p className="text-xs text-slate-500">
                  Keep your focus aligned to your primary competitive exam.
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveGoal} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Target Exam Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. TNPSC Draughtsman Civil, APPSC AEE 2026"
                  value={goalForm.target_exam_name}
                  onChange={e => setGoalForm({ ...goalForm, target_exam_name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Exam Date (Optional)
                </label>
                <input
                  type="date"
                  value={goalForm.target_exam_date}
                  onChange={e => setGoalForm({ ...goalForm, target_exam_date: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                />
                {goalForm.target_exam_date && (
                  <p className="text-xs text-emerald-600 font-semibold mt-1">
                    {(() => {
                      const target = new Date(goalForm.target_exam_date + 'T00:00:00');
                      const today = new Date();
                      today.setHours(0, 0, 0, 0);
                      const diff = Math.ceil((target - today) / (1000 * 60 * 60 * 24));
                      if (diff > 0) return `🎯 ${diff} days remaining to prepare`;
                      if (diff === 0) return '🎯 Exam is today!';
                      return `⚠️ Exam date passed (${Math.abs(diff)} days ago)`;
                    })()}
                  </p>
                )}
                <div className="flex items-center gap-1.5 mt-2">
                  <span className="text-[11px] text-slate-400 font-medium">Quick:</span>
                  {[
                    { label: '+30d', days: 30 },
                    { label: '+60d', days: 60 },
                    { label: '+90d', days: 90 },
                    { label: '+6m', days: 180 }
                  ].map(p => (
                    <button
                      key={p.days}
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() + p.days);
                        setGoalForm({ ...goalForm, target_exam_date: d.toISOString().split('T')[0] });
                      }}
                      className="px-2 py-0.5 text-[11px] font-semibold bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-600 rounded-md border border-slate-200 transition"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Target Daily Study (Hours)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="16"
                  value={goalForm.daily_target_hours}
                  onChange={e =>
                    setGoalForm({
                      ...goalForm,
                      daily_target_hours: parseFloat(e.target.value) || 3
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsGoalModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingGoal}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm shadow transition-all disabled:opacity-50"
                >
                  {savingGoal ? 'Saving...' : 'Save Target'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: Add Study Task */}
      {/* ======================================================== */}
      {isTaskModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 relative">
            <button
              onClick={() => setIsTaskModalOpen(false)}
              className="absolute top-5 right-5 p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X size={20} />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
                <Plus size={20} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Add Study Target</h3>
                <p className="text-xs text-slate-500">
                  Scheduled for{' '}
                  <span className="font-semibold text-slate-700">{selectedDate}</span>
                </p>
              </div>
            </div>

            {/* Source Tabs */}
            <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-xl mb-4">
              <button
                type="button"
                onClick={() => setTaskTab('custom')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  taskTab === 'custom'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Custom Topic
              </button>
              <button
                type="button"
                onClick={() => setTaskTab('exam')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  taskTab === 'exam'
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                From Exams
              </button>
              <button
                type="button"
                onClick={() => setTaskTab('course')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  taskTab === 'course'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                From Courses
              </button>
            </div>

            <form onSubmit={handleSaveTask} className="space-y-4">
              {/* Tab 1: Custom Task */}
              {taskTab === 'custom' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Task Title / Topic *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Read Surveying Unit 4 notes, Practice 40 MCQs"
                    value={taskForm.title}
                    onChange={e => setTaskForm({ ...taskForm, title: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  />
                </div>
              )}

              {/* Tab 2: Enrolled Exam Picker */}
              {taskTab === 'exam' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                      Select Exam *
                    </label>
                    <select
                      value={taskForm.exam_id}
                      onChange={e => {
                        const ex = quickData.exams.find(x => x.id === parseInt(e.target.value, 10));
                        setTaskForm({
                          ...taskForm,
                          exam_id: ex ? ex.id : '',
                          exam_title: ex ? ex.title : '',
                          title: ex ? `Take: ${ex.title}` : '',
                          duration_minutes: ex?.duration_minutes || 60
                        });
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                      required
                    >
                      <option value="">-- Choose an exam --</option>
                      {quickData.exams.map(ex => (
                        <option key={ex.id} value={ex.id}>
                          {ex.title} ({ex.duration_minutes || 60}m)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                      Display Title
                    </label>
                    <input
                      type="text"
                      value={taskForm.title}
                      onChange={e => setTaskForm({ ...taskForm, title: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                </div>
              )}

              {/* Tab 3: Enrolled Course Picker */}
              {taskTab === 'course' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                      Select Course *
                    </label>
                    <select
                      value={taskForm.course_id}
                      onChange={e => {
                        const cr = quickData.courses.find(x => x.id === parseInt(e.target.value, 10));
                        setTaskForm({
                          ...taskForm,
                          course_id: cr ? cr.id : '',
                          course_title: cr ? cr.title : '',
                          title: cr ? `Study: ${cr.title}` : ''
                        });
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                      required
                    >
                      <option value="">-- Choose a course --</option>
                      {quickData.courses.map(cr => (
                        <option key={cr.id} value={cr.id}>
                          {cr.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                      Chapter / Topic Details
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Chapter 3: Video Lecture 2 & Notes"
                      value={taskForm.title}
                      onChange={e => setTaskForm({ ...taskForm, title: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                </div>
              )}

              {/* Duration Presets */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                  Duration (Minutes)
                </label>
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  {DURATION_PRESETS.map(preset => (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() =>
                        setTaskForm({ ...taskForm, duration_minutes: preset.value })
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        taskForm.duration_minutes === preset.value
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min="5"
                  max="360"
                  step="5"
                  value={taskForm.duration_minutes}
                  onChange={e =>
                    setTaskForm({
                      ...taskForm,
                      duration_minutes: parseInt(e.target.value, 10) || 30
                    })
                  }
                  className="w-28 px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Notes / Focus Tip (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Focus on formulas, make short flashcards"
                  value={taskForm.notes}
                  onChange={e => setTaskForm({ ...taskForm, notes: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsTaskModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTask}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm shadow transition-all disabled:opacity-50"
                >
                  {savingTask ? 'Scheduling...' : 'Schedule Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
