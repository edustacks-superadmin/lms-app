'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
    Calendar,
    Target,
    CheckCircle2,
    Clock,
    TrendingUp,
    Search,
    Filter,
    Download,
    RefreshCw,
    User,
    ChevronRight,
    ArrowLeft,
    AlertCircle,
    BookOpen,
    ClipboardList,
    X,
    Flame,
    Award,
    ExternalLink
} from 'lucide-react';
import { useInstitute } from '../../../context/InstituteContext';

export default function StudyPlannerAdminPage() {
    const { institute } = useInstitute();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [summary, setSummary] = useState(null);
    const [students, setStudents] = useState([]);
    const [search, setSearch] = useState('');
    const [examFilter, setExamFilter] = useState('all');
    const [healthFilter, setHealthFilter] = useState('all');

    // Selected student drawer modal
    const [selectedStudentId, setSelectedStudentId] = useState(null);
    const [studentDetail, setStudentDetail] = useState(null);
    const [loadingStudentDetail, setLoadingStudentDetail] = useState(false);

    // Fetch Admin Study Planner Data
    const fetchData = useCallback(async () => {
        try {
            setLoading(true);
            const res = await fetch('/api/admin/study-planner');
            const data = await res.json();
            if (data.success) {
                setSummary(data.summary);
                setStudents(data.students || []);
            }
        } catch (err) {
            console.error('Error fetching admin study planner data:', err);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleRefresh = () => {
        setRefreshing(true);
        fetchData();
    };

    // Load full details for a student drawer
    const handleOpenStudentDrawer = async (memberId) => {
        setSelectedStudentId(memberId);
        setLoadingStudentDetail(true);
        try {
            const res = await fetch(`/api/admin/study-planner?memberId=${memberId}`);
            const data = await res.json();
            if (data.success) {
                setStudentDetail(data.student);
            }
        } catch (err) {
            console.error('Error fetching student detail:', err);
        } finally {
            setLoadingStudentDetail(false);
        }
    };

    const handleCloseDrawer = () => {
        setSelectedStudentId(null);
        setStudentDetail(null);
    };

    // Close on Escape key
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                handleCloseDrawer();
            }
        };
        if (selectedStudentId) {
            window.addEventListener('keydown', handleKeyDown);
        }
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedStudentId]);

    // Export to CSV
    const handleExportCSV = () => {
        if (!students.length) return;

        const headers = [
            'Student ID',
            'Name',
            'Email',
            'Phone',
            'Target Exam',
            'Target Date',
            'Days Remaining',
            'Daily Target Hours',
            'Total Tasks',
            'Completed Tasks',
            'Pending Tasks',
            'Completion Rate (%)',
            'Discipline Status',
            'Last Activity'
        ];

        const rows = students.map(s => [
            s.memberId,
            `"${(s.name || '').replace(/"/g, '""')}"`,
            s.email || '',
            s.phone || '',
            `"${(s.targetExamName || '').replace(/"/g, '""')}"`,
            s.targetExamDate || 'N/A',
            s.daysLeft !== null ? s.daysLeft : 'N/A',
            s.dailyTargetHours || 3.0,
            s.totalTasks,
            s.completedTasks,
            s.pendingTasks,
            `${s.completionRate}%`,
            `"${s.healthStatus}"`,
            s.lastActivity ? new Date(s.lastActivity).toLocaleDateString() : 'N/A'
        ]);

        const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement('a');
        link.setAttribute('href', encodedUri);
        link.setAttribute('download', `study_planner_report_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    // Filtered Students
    const filteredStudents = useMemo(() => {
        return students.filter(s => {
            const matchesSearch = !search ||
                s.name.toLowerCase().includes(search.toLowerCase()) ||
                (s.email && s.email.toLowerCase().includes(search.toLowerCase())) ||
                (s.phone && s.phone.includes(search)) ||
                s.targetExamName.toLowerCase().includes(search.toLowerCase());

            const matchesExam = examFilter === 'all' ||
                s.targetExamName.toLowerCase() === examFilter.toLowerCase();

            const matchesHealth = healthFilter === 'all' ||
                (healthFilter === 'disciplined' && s.completionRate >= 70) ||
                (healthFilter === 'in_progress' && s.completionRate >= 30 && s.completionRate < 70) ||
                (healthFilter === 'needs_followup' && (s.completionRate < 30 || s.totalTasks === 0));

            return matchesSearch && matchesExam && matchesHealth;
        });
    }, [students, search, examFilter, healthFilter]);

    // Unique exams for filter dropdown
    const uniqueExams = useMemo(() => {
        const exams = new Set();
        students.forEach(s => {
            if (s.targetExamName && s.targetExamName !== 'No Target Exam Set') {
                exams.add(s.targetExamName);
            }
        });
        return Array.from(exams);
    }, [students]);

    return (
        <div className="min-h-screen bg-slate-50/70 p-4 md:p-8">
            <div className="max-w-7xl mx-auto space-y-6">

                {/* Top Header */}
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                    <div className="flex items-center gap-3">
                        <Link
                            href="/members"
                            className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition"
                        >
                            <ArrowLeft size={20} />
                        </Link>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                                    Study Planner Monitoring Hub
                                </h1>
                                <span className="px-2 py-0.5 text-xs font-bold bg-blue-50 text-blue-700 rounded-md border border-blue-200">
                                    LIVE ANALYTICS
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Track student target exams, preparation horizons, daily study discipline, and task completion rates.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                        <button
                            onClick={handleRefresh}
                            disabled={refreshing}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
                        >
                            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
                            Refresh
                        </button>
                        <button
                            onClick={handleExportCSV}
                            disabled={!students.length}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition"
                        >
                            <Download size={14} />
                            Export CSV
                        </button>
                    </div>
                </div>

                {loading ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-16 text-center">
                        <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                        <p className="text-sm font-semibold text-slate-600">Loading student study plans & analytics...</p>
                    </div>
                ) : (
                    <>
                        {/* Executive KPI Cards */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            {/* KPI 1 */}
                            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                        Students with Plan
                                    </span>
                                    <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                                        <Target size={18} />
                                    </div>
                                </div>
                                <div className="mt-3 flex items-baseline gap-2">
                                    <span className="text-2xl font-black text-slate-900">
                                        {summary?.totalActiveStudentsWithPlans || 0}
                                    </span>
                                    <span className="text-xs text-slate-400 font-medium">active targets</span>
                                </div>
                                <p className="text-[11px] text-slate-500 mt-1">
                                    Target exams configured by students
                                </p>
                            </div>

                            {/* KPI 2 */}
                            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                        Tasks Scheduled
                                    </span>
                                    <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                                        <ClipboardList size={18} />
                                    </div>
                                </div>
                                <div className="mt-3 flex items-baseline gap-2">
                                    <span className="text-2xl font-black text-slate-900">
                                        {summary?.totalTasksScheduled || 0}
                                    </span>
                                    <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100">
                                        {summary?.totalTasksCompleted || 0} done
                                    </span>
                                </div>
                                <p className="text-[11px] text-slate-500 mt-1">
                                    {summary?.totalTasksPending || 0} tasks currently pending
                                </p>
                            </div>

                            {/* KPI 3 */}
                            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                        Task Completion
                                    </span>
                                    <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                                        <CheckCircle2 size={18} />
                                    </div>
                                </div>
                                <div className="mt-3 flex items-baseline gap-2">
                                    <span className="text-2xl font-black text-slate-900">
                                        {summary?.overallCompletionRate || 0}%
                                    </span>
                                    <span className="text-xs text-slate-400 font-medium">completion rate</span>
                                </div>
                                <div className="w-full bg-slate-100 h-1.5 rounded-full mt-2 overflow-hidden">
                                    <div
                                        className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                                        style={{ width: `${Math.min(summary?.overallCompletionRate || 0, 100)}%` }}
                                    />
                                </div>
                            </div>

                            {/* KPI 4 */}
                            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                        Total Hours Logged
                                    </span>
                                    <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                                        <Clock size={18} />
                                    </div>
                                </div>
                                <div className="mt-3 flex items-baseline gap-2">
                                    <span className="text-2xl font-black text-slate-900">
                                        {summary?.totalHoursCompleted || 0}
                                    </span>
                                    <span className="text-xs text-slate-400 font-medium">
                                        / {summary?.totalHoursScheduled || 0} hrs planned
                                    </span>
                                </div>
                                <p className="text-[11px] text-slate-500 mt-1">
                                    Cumulative study commitment
                                </p>
                            </div>
                        </div>

                        {/* Top Target Exams & Timeline Horizon Breakdown */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            {/* Left: Top Target Exams Distribution */}
                            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                                <div className="flex items-center justify-between mb-4">
                                    <div>
                                        <h2 className="text-sm font-bold text-slate-900">Top Target Exams Chosen by Students</h2>
                                        <p className="text-xs text-slate-500">Most popular exams students are preparing for right now</p>
                                    </div>
                                    <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md">
                                        {summary?.topTargetExams?.length || 0} Exams
                                    </span>
                                </div>

                                {summary?.topTargetExams?.length === 0 ? (
                                    <p className="text-xs text-slate-400 py-6 text-center">No exam targets set yet by students.</p>
                                ) : (
                                    <div className="space-y-3">
                                        {summary?.topTargetExams?.map((exam, idx) => (
                                            <div key={idx} className="space-y-1">
                                                <div className="flex items-center justify-between text-xs">
                                                    <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                                                        <span className="w-4 h-4 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold inline-flex items-center justify-center">
                                                            {idx + 1}
                                                        </span>
                                                        {exam.name}
                                                    </span>
                                                    <span className="text-slate-500 font-bold">
                                                        {exam.count} student{exam.count > 1 ? 's' : ''} ({exam.percentage}%)
                                                    </span>
                                                </div>
                                                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                                                    <div
                                                        className="bg-blue-600 h-full rounded-full transition-all duration-500"
                                                        style={{ width: `${Math.max(exam.percentage, 8)}%` }}
                                                    />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Right: Exam Deadlines Horizon */}
                            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                                <div className="flex items-center justify-between mb-4">
                                    <div>
                                        <h2 className="text-sm font-bold text-slate-900">Exam Countdown Horizons</h2>
                                        <p className="text-xs text-slate-500">How soon students are taking their target exams</p>
                                    </div>
                                    <Calendar size={18} className="text-slate-400" />
                                </div>

                                <div className="grid grid-cols-2 gap-3 mt-2">
                                    <div className="bg-red-50/70 border border-red-200/60 rounded-xl p-3.5">
                                        <div className="text-xs font-bold text-red-700 flex items-center gap-1">
                                            🔥 &lt; 15 Days (Urgent)
                                        </div>
                                        <div className="text-2xl font-black text-red-900 mt-1">
                                            {summary?.deadlineHorizons?.immediate || 0}
                                        </div>
                                        <p className="text-[11px] text-red-600 mt-0.5">Students in final revision mode</p>
                                    </div>

                                    <div className="bg-amber-50/70 border border-amber-200/60 rounded-xl p-3.5">
                                        <div className="text-xs font-bold text-amber-700 flex items-center gap-1">
                                            ⏰ 15 – 30 Days
                                        </div>
                                        <div className="text-2xl font-black text-amber-900 mt-1">
                                            {summary?.deadlineHorizons?.near || 0}
                                        </div>
                                        <p className="text-[11px] text-amber-600 mt-0.5">Mock tests & formula prep</p>
                                    </div>

                                    <div className="bg-blue-50/70 border border-blue-200/60 rounded-xl p-3.5">
                                        <div className="text-xs font-bold text-blue-700 flex items-center gap-1">
                                            📅 30 – 60 Days
                                        </div>
                                        <div className="text-2xl font-black text-blue-900 mt-1">
                                            {summary?.deadlineHorizons?.medium || 0}
                                        </div>
                                        <p className="text-[11px] text-blue-600 mt-0.5">Active syllabus coverage</p>
                                    </div>

                                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                                        <div className="text-xs font-bold text-slate-700 flex items-center gap-1">
                                            🌱 &gt; 60 Days / Unset
                                        </div>
                                        <div className="text-2xl font-black text-slate-800 mt-1">
                                            {(summary?.deadlineHorizons?.far || 0) + (summary?.deadlineHorizons?.unset || 0)}
                                        </div>
                                        <p className="text-[11px] text-slate-500 mt-0.5">Long-term preparation</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Search & Filter Bar */}
                        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between">
                            <div className="relative flex-1 w-full">
                                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="Search by student name, email, phone, or target exam..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-800 placeholder-slate-400"
                                />
                            </div>

                            <div className="flex items-center gap-2 w-full md:w-auto">
                                {/* Exam Filter */}
                                <select
                                    value={examFilter}
                                    onChange={(e) => setExamFilter(e.target.value)}
                                    className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none"
                                >
                                    <option value="all">All Target Exams ({students.length})</option>
                                    {uniqueExams.map(ex => (
                                        <option key={ex} value={ex}>{ex}</option>
                                    ))}
                                </select>

                                {/* Health Filter */}
                                <select
                                    value={healthFilter}
                                    onChange={(e) => setHealthFilter(e.target.value)}
                                    className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none"
                                >
                                    <option value="all">All Discipline Levels</option>
                                    <option value="disciplined">Disciplined (&ge;70%)</option>
                                    <option value="in_progress">In Progress (30-70%)</option>
                                    <option value="needs_followup">Needs Follow-up (&lt;30%)</option>
                                </select>
                            </div>
                        </div>

                        {/* Student Study Plans Roster Table */}
                        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                                <h3 className="text-sm font-bold text-slate-900">
                                    Student Study Plans ({filteredStudents.length})
                                </h3>
                                <span className="text-xs text-slate-400">Click any row to inspect individual tasks</span>
                            </div>

                            {filteredStudents.length === 0 ? (
                                <div className="p-12 text-center">
                                    <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400 mb-2">
                                        <Search size={22} />
                                    </div>
                                    <p className="text-sm font-bold text-slate-700">No student study plans found</p>
                                    <p className="text-xs text-slate-400 mt-1">Try adjusting your search terms or filters.</p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs text-slate-600">
                                        <thead className="bg-slate-50/70 border-b border-slate-200/60 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                                            <tr>
                                                <th className="py-3 px-4">Student</th>
                                                <th className="py-3 px-4">Primary Target Exam</th>
                                                <th className="py-3 px-4">Target Date</th>
                                                <th className="py-3 px-4">Daily Goal</th>
                                                <th className="py-3 px-4">Task Completion</th>
                                                <th className="py-3 px-4">Discipline Status</th>
                                                <th className="py-3 px-4 text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {filteredStudents.map((s) => (
                                                <tr
                                                    key={s.memberId}
                                                    onClick={() => handleOpenStudentDrawer(s.memberId)}
                                                    className="hover:bg-slate-50/80 transition cursor-pointer"
                                                >
                                                    {/* Student Info */}
                                                    <td className="py-3 px-4">
                                                        <div className="flex items-center gap-2.5">
                                                            <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0">
                                                                {s.name ? s.name.charAt(0).toUpperCase() : 'S'}
                                                            </div>
                                                            <div>
                                                                <div className="font-bold text-slate-900 hover:text-blue-600 transition">
                                                                    {s.name}
                                                                </div>
                                                                <div className="text-[11px] text-slate-400">{s.email || s.phone || 'No email'}</div>
                                                            </div>
                                                        </div>
                                                    </td>

                                                    {/* Target Exam */}
                                                    <td className="py-3 px-4">
                                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200/60">
                                                            <Target size={12} />
                                                            {s.targetExamName}
                                                        </span>
                                                    </td>

                                                    {/* Target Date & Countdown */}
                                                    <td className="py-3 px-4 whitespace-nowrap">
                                                        {s.targetExamDate ? (
                                                            <div>
                                                                <div className="font-semibold text-slate-800">
                                                                    {new Date(s.targetExamDate + 'T00:00:00').toLocaleDateString('en-IN', {
                                                                        day: 'numeric',
                                                                        month: 'short',
                                                                        year: 'numeric'
                                                                    })}
                                                                </div>
                                                                <div className="text-[11px] font-bold text-emerald-600 mt-0.5">
                                                                    {s.daysLeft !== null && s.daysLeft >= 0 ? (
                                                                        `🎯 ${s.daysLeft} days left`
                                                                    ) : (
                                                                        <span className="text-slate-400">Exam date passed</span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <span className="text-slate-400">Not specified</span>
                                                        )}
                                                    </td>

                                                    {/* Daily Goal */}
                                                    <td className="py-3 px-4 whitespace-nowrap font-medium text-slate-700">
                                                        <span className="font-bold text-slate-900">{s.dailyTargetHours}</span> hrs/day
                                                    </td>

                                                    {/* Tasks Progress Bar */}
                                                    <td className="py-3 px-4">
                                                        <div className="w-32">
                                                            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 mb-1">
                                                                <span>{s.completedTasks}/{s.totalTasks} tasks</span>
                                                                <span>{s.completionRate}%</span>
                                                            </div>
                                                            <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                                                                <div
                                                                    className={`h-full rounded-full ${
                                                                        s.completionRate >= 70 ? 'bg-emerald-500' :
                                                                        s.completionRate >= 35 ? 'bg-blue-500' : 'bg-amber-500'
                                                                    }`}
                                                                    style={{ width: `${s.completionRate}%` }}
                                                                />
                                                            </div>
                                                        </div>
                                                    </td>

                                                    {/* Discipline Status */}
                                                    <td className="py-3 px-4 whitespace-nowrap">
                                                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                                                            s.healthColor === 'emerald' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                                                            s.healthColor === 'blue' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                                                            s.healthColor === 'rose' ? 'bg-rose-50 text-rose-700 border-rose-200' :
                                                            'bg-amber-50 text-amber-700 border-amber-200'
                                                        }`}>
                                                            {s.healthStatus}
                                                        </span>
                                                    </td>

                                                    {/* Action */}
                                                    <td className="py-3 px-4 text-right whitespace-nowrap">
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleOpenStudentDrawer(s.memberId);
                                                            }}
                                                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-blue-600 hover:text-white hover:bg-blue-600 border border-blue-200 transition"
                                                        >
                                                            Inspect Plan
                                                            <ChevronRight size={13} />
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </>
                )}

            </div>

            {/* Student Task History Drawer / Modal */}
            {selectedStudentId && (
                <div
                    className="fixed inset-0 z-[120] bg-slate-900/60 backdrop-blur-xs flex justify-end animate-in fade-in duration-150 cursor-pointer"
                    onClick={handleCloseDrawer}
                >
                    <div
                        className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-200 cursor-default"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Drawer Header */}
                        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50 sticky top-0 z-10 shadow-xs">
                            <div>
                                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                                    <span>Student Study Schedule</span>
                                </h3>
                                <p className="text-xs text-slate-500">Live planned tasks, durations, and notes</p>
                            </div>
                            <button
                                onClick={handleCloseDrawer}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs shadow-xs transition"
                            >
                                <X size={16} />
                                <span>Close (Esc)</span>
                            </button>
                        </div>

                        {loadingStudentDetail ? (
                            <div className="flex-1 flex flex-col items-center justify-center">
                                <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-2" />
                                <p className="text-xs text-slate-500 font-semibold">Loading student tasks...</p>
                            </div>
                        ) : studentDetail ? (
                            <div className="flex-1 overflow-y-auto p-5 space-y-5">
                                {/* Student Profile Summary Card */}
                                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-sm">
                                            {studentDetail.member?.first_name ? studentDetail.member.first_name.charAt(0).toUpperCase() : 'S'}
                                        </div>
                                        <div>
                                            <div className="font-bold text-slate-900 text-sm">
                                                {studentDetail.member?.display_name || `${studentDetail.member?.first_name || ''} ${studentDetail.member?.last_name || ''}`.trim() || 'Student'}
                                            </div>
                                            <div className="text-xs text-slate-500">{studentDetail.member?.email}</div>
                                            {studentDetail.member?.phone_number && (
                                                <div className="text-[11px] text-slate-400">📞 {studentDetail.member.phone_number}</div>
                                            )}
                                        </div>
                                    </div>

                                    <Link
                                        href={`/members/${studentDetail.member?.id}`}
                                        target="_blank"
                                        className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1"
                                    >
                                        Full Profile
                                        <ExternalLink size={12} />
                                    </Link>
                                </div>

                                {/* Active Goal Pill Banner */}
                                {studentDetail.activeGoal ? (
                                    <div className="bg-linear-to-r from-blue-600 to-indigo-700 text-white rounded-xl p-4 shadow-xs">
                                        <div className="flex items-center justify-between text-xs font-semibold text-blue-200 uppercase tracking-wider mb-1">
                                            <span>Primary Target Exam</span>
                                            <span>🎯 {studentDetail.activeGoal.daily_target_hours || 3.0} hrs/day</span>
                                        </div>
                                        <div className="text-lg font-black text-white">
                                            {studentDetail.activeGoal.target_exam_name}
                                        </div>
                                        {studentDetail.activeGoal.target_exam_date && (
                                            <div className="text-xs text-blue-100 mt-1 flex items-center gap-1.5">
                                                <Calendar size={13} />
                                                <span>Exam Date: {new Date(studentDetail.activeGoal.target_exam_date).toLocaleDateString()}</span>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-800 font-medium">
                                        Student has not set an active target exam yet.
                                    </div>
                                )}

                                {/* Scheduled Tasks List */}
                                <div>
                                    <div className="flex items-center justify-between mb-3">
                                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                                            Tasks Timeline ({studentDetail.tasks?.length || 0})
                                        </h4>
                                        <span className="text-xs font-semibold text-emerald-600">
                                            {studentDetail.tasks?.filter(t => t.status === 'completed').length || 0} completed
                                        </span>
                                    </div>

                                    {studentDetail.tasks?.length === 0 ? (
                                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-400">
                                            No study tasks scheduled yet by this student.
                                        </div>
                                    ) : (
                                        <div className="space-y-2.5">
                                            {studentDetail.tasks?.map((task) => (
                                                <div
                                                    key={task.id}
                                                    className={`p-3.5 rounded-xl border transition ${
                                                        task.status === 'completed'
                                                            ? 'bg-emerald-50/50 border-emerald-200'
                                                            : 'bg-white border-slate-200'
                                                    }`}
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="flex items-start gap-2.5">
                                                            <div className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                                                                task.status === 'completed'
                                                                    ? 'bg-emerald-600 text-white'
                                                                    : 'bg-slate-200 text-slate-500'
                                                            }`}>
                                                                {task.status === 'completed' ? (
                                                                    <CheckCircle2 size={13} />
                                                                ) : (
                                                                    <Clock size={12} />
                                                                )}
                                                            </div>
                                                            <div>
                                                                <div className={`text-xs font-bold ${
                                                                    task.status === 'completed'
                                                                        ? 'text-emerald-950 line-through opacity-80'
                                                                        : 'text-slate-900'
                                                                }`}>
                                                                    {task.title}
                                                                </div>
                                                                <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                                                                    <span>📅 {task.scheduled_date ? new Date(task.scheduled_date).toLocaleDateString() : 'No date'}</span>
                                                                    <span>•</span>
                                                                    <span>⏱️ {task.duration_minutes || 30} mins</span>
                                                                    {task.task_type && task.task_type !== 'custom' && (
                                                                        <>
                                                                            <span>•</span>
                                                                            <span className="uppercase font-semibold text-blue-600">{task.task_type}</span>
                                                                        </>
                                                                    )}
                                                                </div>
                                                                {task.notes && (
                                                                    <p className="text-[11px] text-slate-600 italic mt-1.5 bg-slate-100/70 p-2 rounded-md">
                                                                        "{task.notes}"
                                                                    </p>
                                                                )}
                                                            </div>
                                                        </div>

                                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                                            task.status === 'completed'
                                                                ? 'bg-emerald-100 text-emerald-800'
                                                                : 'bg-slate-100 text-slate-600'
                                                        }`}>
                                                            {task.status === 'completed' ? 'Done' : 'Pending'}
                                                        </span>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        ) : null}

                        {/* Drawer Sticky Bottom Bar */}
                        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between sticky bottom-0 z-10">
                            <span className="text-[11px] text-slate-500 font-medium">Click outside or press Esc to close</span>
                            <button
                                onClick={handleCloseDrawer}
                                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition"
                            >
                                Done & Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
