'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
    Activity,
    Users,
    Smartphone,
    Globe,
    Video,
    BookOpen,
    FileText,
    ClipboardCheck,
    Eye,
    Compass,
    RefreshCw,
    Search,
    Clock,
    Pause,
    Play
} from 'lucide-react';
import { useInstitute } from '../../../context/InstituteContext';

const ACTIVITY_META = {
    exam: {
        label: 'Attempting Exam',
        icon: ClipboardCheck,
        badgeClass: 'bg-red-50 text-red-700 border-red-200'
    },
    exam_review: {
        label: 'Reviewing Exam',
        icon: Eye,
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200'
    },
    video: {
        label: 'Watching Video',
        icon: Video,
        badgeClass: 'bg-blue-50 text-blue-700 border-blue-200'
    },
    enotes: {
        label: 'Reading eNotes',
        icon: BookOpen,
        badgeClass: 'bg-purple-50 text-purple-700 border-purple-200'
    },
    pdf: {
        label: 'Viewing PDF',
        icon: FileText,
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200'
    },
    course: {
        label: 'In Course',
        icon: BookOpen,
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200'
    },
    daily_mcq: {
        label: 'Daily MCQ',
        icon: ClipboardCheck,
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200'
    },
    browsing: {
        label: 'Browsing App',
        icon: Compass,
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200'
    }
};

function formatDuration(totalSeconds) {
    const s = Math.max(0, Number(totalSeconds) || 0);
    if (s < 60) return `${s}s`;
    const mins = Math.floor(s / 60);
    const remS = s % 60;
    if (mins < 60) return `${mins}m ${remS}s`;
    const hrs = Math.floor(mins / 60);
    const remM = mins % 60;
    return `${hrs}h ${remM}m`;
}

function formatAgo(secondsAgo) {
    const s = Math.max(0, Number(secondsAgo) || 0);
    if (s < 15) return 'Just now';
    if (s < 60) return `${s}s ago`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    return `${h}h ago`;
}

export default function LiveUsersPage() {
    const { institute } = useInstitute();

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState(null);
    const [autoRefresh, setAutoRefresh] = useState(true);
    const [lastUpdated, setLastUpdated] = useState(null);

    const [summary, setSummary] = useState({
        liveNowCount: 0,
        recentCount: 0,
        webLiveCount: 0,
        mobileLiveCount: 0,
        activityBreakdown: {},
        topCourses: []
    });
    const [courses, setCourses] = useState([]);
    const [users, setUsers] = useState([]);

    const [search, setSearch] = useState('');
    const [activityType, setActivityType] = useState('all');
    const [platform, setPlatform] = useState('all');
    const [courseId, setCourseId] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [windowMinutes, setWindowMinutes] = useState('15');
    const [roleFilter, setRoleFilter] = useState('students');

    const fetchLiveUsers = useCallback(async (isBackground = false) => {
        if (!institute?.id) return;
        if (!isBackground) setLoading(true);
        else setRefreshing(true);

        try {
            const params = new URLSearchParams({
                instituteId: String(institute.id),
                windowMinutes,
                activityType,
                platform,
                status: statusFilter,
                roleFilter
            });
            if (courseId) params.set('courseId', courseId);
            if (search.trim()) params.set('search', search.trim());

            const res = await fetch(`/api/admin/live-users?${params.toString()}`);
            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || `Failed to load live users (HTTP ${res.status})`);
            }

            setSummary(data.summary || {});
            setCourses(data.courses || []);
            setUsers(data.users || []);
            setError(null);
            setLastUpdated(new Date());
        } catch (err) {
            setError(err.message || 'Failed to fetch live users');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [institute?.id, windowMinutes, activityType, platform, statusFilter, roleFilter, courseId, search]);

    useEffect(() => {
        fetchLiveUsers(false);
    }, [fetchLiveUsers]);

    useEffect(() => {
        if (!autoRefresh || !institute?.id) return;

        const timer = setInterval(() => {
            if (typeof document === 'undefined' || document.visibilityState === 'visible') {
                fetchLiveUsers(true);
            }
        }, 15000);

        return () => clearInterval(timer);
    }, [autoRefresh, institute?.id, fetchLiveUsers]);

    const videoNotesPdfCount =
        (summary.activityBreakdown?.video || 0) +
        (summary.activityBreakdown?.enotes || 0) +
        (summary.activityBreakdown?.pdf || 0);

    const examCount =
        (summary.activityBreakdown?.exam || 0) +
        (summary.activityBreakdown?.exam_review || 0);

    return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
            {/* Header */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2.5">
                        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                            Live Active Users
                        </h1>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            LIVE MONITOR
                        </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1">
                        See students actively using mobile app &amp; web right now and which course, eNote, video, PDF, or exam they are on.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    {lastUpdated && (
                        <span className="text-xs text-slate-400 flex items-center gap-1">
                            <Clock size={13} />
                            Updated {lastUpdated.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </span>
                    )}
                    <button
                        type="button"
                        onClick={() => setAutoRefresh((prev) => !prev)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                            autoRefresh
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                    >
                        {autoRefresh ? <Pause size={14} /> : <Play size={14} />}
                        <span>{autoRefresh ? 'Auto-refresh: 15s' : 'Auto-refresh Paused'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => fetchLiveUsers(true)}
                        disabled={refreshing}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                        <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
                        <span>Refresh</span>
                    </button>
                </div>
            </div>

            {/* Summary KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Online Now</span>
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                            <Activity size={17} />
                        </div>
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-2xl font-bold text-slate-900">{summary.liveNowCount || 0}</span>
                        <span className="text-xs text-slate-400">+{summary.recentCount || 0} recent ({windowMinutes}m)</span>
                    </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Mobile vs Web</span>
                        <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                            <Smartphone size={17} />
                        </div>
                    </div>
                    <div className="mt-2 flex items-center gap-4 text-sm font-semibold text-slate-800">
                        <span className="flex items-center gap-1">
                            <Smartphone size={14} className="text-blue-600" />
                            {summary.mobileLiveCount || 0} App
                        </span>
                        <span className="flex items-center gap-1">
                            <Globe size={14} className="text-indigo-600" />
                            {summary.webLiveCount || 0} Web
                        </span>
                    </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Studying Content</span>
                        <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                            <BookOpen size={17} />
                        </div>
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-2xl font-bold text-slate-900">{videoNotesPdfCount}</span>
                        <span className="text-xs text-slate-400">
                            {summary.activityBreakdown?.video || 0} Video · {summary.activityBreakdown?.enotes || 0} eNotes · {summary.activityBreakdown?.pdf || 0} PDF
                        </span>
                    </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">In Live Exams</span>
                        <div className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
                            <ClipboardCheck size={17} />
                        </div>
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-2xl font-bold text-slate-900">{examCount}</span>
                        <span className="text-xs text-slate-400">
                            {summary.activityBreakdown?.exam || 0} Taking · {summary.activityBreakdown?.exam_review || 0} Reviewing
                        </span>
                    </div>
                </div>
            </div>

            {/* Most Active Courses Chips */}
            {summary.topCourses && summary.topCourses.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                        Most Active Courses Right Now
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {summary.topCourses.map((c) => {
                            const selected = String(courseId) === String(c.courseId);
                            return (
                                <button
                                    key={c.courseId}
                                    type="button"
                                    onClick={() => setCourseId(selected ? '' : String(c.courseId))}
                                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                                        selected
                                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50 hover:border-blue-200'
                                    }`}
                                >
                                    <span className="truncate max-w-[260px]">{c.courseTitle}</span>
                                    <span className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${selected ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-700'}`}>
                                        {c.liveCount} live
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Filters Bar */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <div className="relative lg:col-span-2">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search student, email, course, or content..."
                        className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                </div>

                <select
                    value={courseId}
                    onChange={(e) => setCourseId(e.target.value)}
                    className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-700"
                >
                    <option value="">All Courses ({courses.length})</option>
                    {courses.map((c) => (
                        <option key={c.courseId} value={String(c.courseId)}>
                            {c.courseTitle} ({c.liveCount} live)
                        </option>
                    ))}
                </select>

                <select
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value)}
                    className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-700"
                >
                    <option value="all">All Activities</option>
                    <option value="exam">Attempting Exam</option>
                    <option value="exam_review">Reviewing Exam</option>
                    <option value="video">Watching Video</option>
                    <option value="enotes">Reading eNotes</option>
                    <option value="pdf">Viewing PDF</option>
                    <option value="course">Browsing Course</option>
                    <option value="browsing">App / Dashboard</option>
                </select>

                <select
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value)}
                    className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-700"
                >
                    <option value="all">All Platforms</option>
                    <option value="mobile">Mobile App</option>
                    <option value="web">Web Browser</option>
                </select>

                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-700"
                >
                    <option value="all">Live + Recent</option>
                    <option value="live">Live Only (&le; 2m)</option>
                    <option value="recent">Recently Left</option>
                </select>

                <div className="flex gap-2">
                    <select
                        value={windowMinutes}
                        onChange={(e) => setWindowMinutes(e.target.value)}
                        className="flex-1 px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700"
                    >
                        <option value="5">Last 5m</option>
                        <option value="15">Last 15m</option>
                        <option value="60">Last 1h</option>
                    </select>
                    <select
                        value={roleFilter}
                        onChange={(e) => setRoleFilter(e.target.value)}
                        className="flex-1 px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700"
                    >
                        <option value="students">Students</option>
                        <option value="all">All Roles</option>
                    </select>
                </div>
            </div>

            {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm flex items-center justify-between">
                    <span>{error}</span>
                    <button
                        type="button"
                        onClick={() => fetchLiveUsers(false)}
                        className="px-3 py-1 bg-red-600 text-white rounded-lg text-xs font-semibold"
                    >
                        Retry
                    </button>
                </div>
            )}

            {/* Live Users Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                {loading && users.length === 0 ? (
                    <div className="p-12 text-center text-slate-400 text-sm">
                        Loading live student activity...
                    </div>
                ) : users.length === 0 ? (
                    <div className="p-12 text-center">
                        <Users size={34} className="mx-auto text-slate-300 mb-3" />
                        <p className="text-sm font-semibold text-slate-700">No active users match your current filters</p>
                        <p className="text-xs text-slate-400 mt-1">
                            Users appear automatically as soon as they open the mobile app or web portal.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                    <th className="py-3 px-4">Student</th>
                                    <th className="py-3 px-4">Status</th>
                                    <th className="py-3 px-4">Activity</th>
                                    <th className="py-3 px-4">Course &amp; Content / Exam</th>
                                    <th className="py-3 px-4">Platform</th>
                                    <th className="py-3 px-4 text-right">Time on Screen</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-sm">
                                {users.map((u) => {
                                    const meta = ACTIVITY_META[u.activityType] || ACTIVITY_META.browsing;
                                    const Icon = meta.icon;
                                    const itemDetail =
                                        u.contentTitle ||
                                        u.examTitle ||
                                        u.chapterTitle ||
                                        (u.screenPath && u.screenPath !== '/' ? u.screenPath : null);

                                    return (
                                        <tr key={u.memberId} className="hover:bg-slate-50/80 transition-colors">
                                            <td className="py-3.5 px-4">
                                                <Link href={`/members/${u.memberId}`} className="flex items-center gap-3 group">
                                                    <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                                                        {u.member.photoUrl ? (
                                                            <img src={u.member.photoUrl} alt={u.member.name} className="w-full h-full object-cover" />
                                                        ) : (
                                                            u.member.name?.charAt(0)?.toUpperCase() || 'S'
                                                        )}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="font-semibold text-slate-900 group-hover:text-blue-600 truncate max-w-[200px]">
                                                            {u.member.name}
                                                        </div>
                                                        <div className="text-xs text-slate-400 truncate max-w-[220px]">
                                                            {u.member.email || u.member.phone || `ID #${u.memberId}`}
                                                        </div>
                                                    </div>
                                                </Link>
                                            </td>

                                            <td className="py-3.5 px-4 whitespace-nowrap">
                                                {u.isLive ? (
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                                        LIVE · {formatAgo(u.secondsAgo)}
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-500">
                                                        {formatAgo(u.secondsAgo)}
                                                    </span>
                                                )}
                                            </td>

                                            <td className="py-3.5 px-4 whitespace-nowrap">
                                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border ${meta.badgeClass}`}>
                                                    <Icon size={13} />
                                                    <span>{meta.label}</span>
                                                </span>
                                            </td>

                                            <td className="py-3.5 px-4">
                                                <div className="min-w-[220px] max-w-md">
                                                    {u.courseTitle ? (
                                                        <div className="font-semibold text-slate-800 text-xs sm:text-sm truncate">
                                                            {u.courseTitle}
                                                        </div>
                                                    ) : null}
                                                    {itemDetail ? (
                                                        <div className="text-xs text-slate-500 truncate mt-0.5">
                                                            {u.chapterTitle && u.contentTitle ? `${u.chapterTitle} → ${u.contentTitle}` : itemDetail}
                                                        </div>
                                                    ) : (
                                                        <span className="text-xs text-slate-400">—</span>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="py-3.5 px-4 whitespace-nowrap">
                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium capitalize">
                                                    {u.platform === 'web' ? <Globe size={13} className="text-indigo-600" /> : <Smartphone size={13} className="text-blue-600" />}
                                                    <span>{u.platform === 'web' ? 'Web' : `${u.platform} App`}</span>
                                                </span>
                                            </td>

                                            <td className="py-3.5 px-4 text-right whitespace-nowrap text-xs font-semibold text-slate-600">
                                                {formatDuration(u.durationSeconds)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
