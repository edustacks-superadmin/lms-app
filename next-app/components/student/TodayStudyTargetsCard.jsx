'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  CalendarCheck,
  CheckCircle2,
  Circle,
  Plus,
  ArrowRight,
  Flame,
  Target,
  Clock
} from 'lucide-react';

export default function TodayStudyTargetsCard() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [tasks, setTasks] = useState([]);
  const [todaySummary, setTodaySummary] = useState(null);
  const [goal, setGoal] = useState(null);
  const [daysRemaining, setDaysRemaining] = useState(null);

  useEffect(() => {
    loadTodayData();
  }, []);

  const loadTodayData = async () => {
    try {
      const todayStr = new Date().toISOString().split('T')[0];
      const [tasksRes, goalRes] = await Promise.all([
        fetch(`/api/student/study-planner/tasks?date=${todayStr}`),
        fetch('/api/student/study-planner/goals')
      ]);

      if (tasksRes.ok) {
        const tData = await tasksRes.json();
        setTasks(tData.tasks || []);
        setTodaySummary(tData.todaySummary || null);
      }

      if (goalRes.ok) {
        const gData = await goalRes.json();
        setGoal(gData.goal || null);
        setDaysRemaining(gData.daysRemaining);
      }
    } catch (err) {
      console.error('Error loading today study targets:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleTask = async (task) => {
    const newStatus = task.status === 'completed' ? 'pending' : 'completed';
    setTasks(prev =>
      prev.map(t => (t.id === task.id ? { ...t, status: newStatus } : t))
    );

    try {
      await fetch('/api/student/study-planner/tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: task.id, status: newStatus })
      });
      loadTodayData();
    } catch (err) {
      console.error('Failed to toggle task:', err);
    }
  };

  if (loading) {
    return null; // Don't flash loading spinner on dashboard
  }

  const completedCount = tasks.filter(t => t.status === 'completed').length;
  const totalCount = tasks.length;
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm relative overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
            <CalendarCheck size={18} strokeWidth={2.5} />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <span>Today's Study Targets</span>
              {goal && (
                <span className="hidden sm:inline-block text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                  🎯 {goal.target_exam_name}
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500">
              {totalCount > 0
                ? `${completedCount} of ${totalCount} targets completed (${percent}%)`
                : 'Plan 2 to 3 micro-targets to stay consistent'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {todaySummary?.streak > 0 && (
            <div className="flex items-center gap-1 px-2.5 py-1 bg-amber-50 text-amber-700 rounded-lg text-xs font-bold border border-amber-200/60">
              <Flame size={13} className="text-orange-500" />
              <span>{todaySummary.streak}d Streak</span>
            </div>
          )}

          <button
            onClick={() => router.push('/student/planner')}
            className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 transition-colors"
          >
            <span>Open Planner</span>
            <ArrowRight size={13} />
          </button>
        </div>
      </div>

      {/* Progress Bar (if tasks exist) */}
      {totalCount > 0 && (
        <div className="w-full bg-slate-100 rounded-full h-2 mb-3.5 overflow-hidden">
          <div
            className="bg-emerald-500 h-full rounded-full transition-all duration-500 ease-out"
            style={{ width: `${percent}%` }}
          />
        </div>
      )}

      {/* Tasks Mini Checklist */}
      {totalCount > 0 ? (
        <div className="space-y-2">
          {tasks.slice(0, 3).map(task => {
            const isDone = task.status === 'completed';
            return (
              <div
                key={task.id}
                className={`flex items-center justify-between p-2.5 rounded-xl border text-xs transition-all ${
                  isDone
                    ? 'bg-emerald-50/30 border-emerald-200/60 text-slate-400'
                    : 'bg-slate-50/70 border-slate-200/80 hover:bg-slate-50 text-slate-800'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    onClick={() => handleToggleTask(task)}
                    className="text-slate-400 hover:text-emerald-600 flex-shrink-0"
                  >
                    {isDone ? (
                      <CheckCircle2 size={18} className="text-emerald-600 fill-emerald-50" />
                    ) : (
                      <Circle size={18} />
                    )}
                  </button>
                  <span
                    className={`font-medium truncate ${
                      isDone ? 'line-through text-slate-400' : 'text-slate-800'
                    }`}
                  >
                    {task.title}
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                  <span className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Clock size={11} />
                    {task.duration_minutes || 30}m
                  </span>
                  {task.exam_id && (
                    <button
                      onClick={() => router.push(`/student/exam/${task.exam_id}/take`)}
                      className="px-2 py-0.5 bg-blue-600 text-white rounded text-[11px] font-semibold hover:bg-blue-700"
                    >
                      Start
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {tasks.length > 3 && (
            <p className="text-center text-[11px] text-slate-400 pt-1">
              +{tasks.length - 3} more tasks in Study Planner
            </p>
          )}
        </div>
      ) : (
        /* Empty Prompt */
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 bg-blue-50/50 rounded-xl border border-blue-100">
          <p className="text-xs text-slate-600">
            You haven't scheduled any study tasks for today yet.
          </p>
          <button
            onClick={() => router.push('/student/planner')}
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-sm flex items-center gap-1.5 transition-all flex-shrink-0"
          >
            <Plus size={13} /> Set Today's Tasks
          </button>
        </div>
      )}
    </div>
  );
}
