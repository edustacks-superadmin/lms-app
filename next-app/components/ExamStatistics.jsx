'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Search, BarChart3, Download, Eye, ArrowUpDown, ArrowUp, ArrowDown, Trash2, RotateCw, Radio, Clock, CheckCircle2, PauseCircle, Activity, Award } from 'lucide-react';
import { supabase } from '../supabaseClient';
import DeleteConfirmationModal from './DeleteConfirmationModal';
import RecordOfflineAttemptModal from './RecordOfflineAttemptModal';

const ExamStatistics = ({ examId }) => {
    const params = useParams();
    const id = examId || params?.id;
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [exam, setExam] = useState(null);
    const [attempts, setAttempts] = useState([]);
    const [liveSessions, setLiveSessions] = useState([]);
    const [activeTab, setActiveTab] = useState('completed'); // 'completed' | 'live'
    const [searchQuery, setSearchQuery] = useState('');
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [isTerminatingAll, setIsTerminatingAll] = useState(false);
    const [offlineModalOpen, setOfflineModalOpen] = useState(false);
    const [stats, setStats] = useState({
        totalAttempts: 0,
        averageScore: 0,
        passRate: 0,
        highestScore: 0,
        lowestScore: 0
    });

    useEffect(() => {
        fetchExamStatistics();
    }, [id]);

    const fetchExamStatistics = async () => {
        try {
            // Fetch exam details
            const { data: examData, error: examError } = await supabase
                .from('exams')
                .select('*')
                .eq('id', id)
                .single();

            if (examError) throw examError;
            setExam(examData);

            // Fetch all attempts for this exam
            const { data: attemptsData, error: attemptsError } = await supabase
                .from('exam_attempts')
                .select('*')
                .eq('exam_id', id)

                .order('started_at', { ascending: false });

            if (attemptsError) {
                console.error('Error fetching attempts:', attemptsError);
                throw attemptsError;
            }
            console.log('Fetched attempts:', attemptsData);

            // Helper to format member details with all possible fallbacks
            const formatMember = (m) => {
                if (!m) return { full_name: 'Unknown', email: 'N/A', username: 'N/A' };
                const fullName = (m.display_name && m.display_name.trim()) ||
                    [m.first_name, m.last_name].filter(Boolean).map(s => s.trim()).filter(Boolean).join(' ') ||
                    (m.username && m.username.trim()) ||
                    (m.email && m.email.trim()) ||
                    'Student';
                return {
                    ...m,
                    full_name: fullName,
                    email: m.email || 'N/A',
                    username: (m.username && m.username.trim()) || m.email || 'N/A'
                };
            };

            // Collect all unique member IDs from attempts and live sessions
            const attemptMemberIds = (attemptsData || []).map(a => a.member_id).filter(Boolean);

            // Fetch active/live sessions for this exam
            const { data: sessionsData, error: sessionsError } = await supabase
                .from('exam_sessions')
                .select('*')
                .eq('exam_id', id)
                .order('last_saved_at', { ascending: false });

            if (sessionsError) {
                console.error('Error fetching live sessions:', sessionsError);
            }

            // Auto-finalize sessions if exam has ended
            if (examData?.end_date && new Date(examData.end_date) <= new Date() && sessionsData && sessionsData.length > 0) {
                try {
                    const finalizeRes = await fetch('/api/admin/exams/sessions', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ examId: id, action: 'finalize_expired' })
                    });
                    if (finalizeRes.ok) {
                        const finData = await finalizeRes.json();
                        if (finData.count > 0) {
                            return fetchExamStatistics();
                        }
                    }
                } catch (e) {
                    console.error('Auto-finalize expired sessions error:', e);
                }
            }

            const sessionMemberIds = (sessionsData || []).map(s => s.member_id).filter(Boolean);
            const allMemberIds = [...new Set([...attemptMemberIds, ...sessionMemberIds])];

            // Resolve member details
            let memberMap = {};
            if (allMemberIds.length > 0) {
                try {
                    const { data: membersData, error: membersError } = await supabase
                        .from('members')
                        .select('id, display_name, first_name, last_name, email, username')
                        .in('id', allMemberIds);

                    if (!membersError && membersData) {
                        membersData.forEach(m => {
                            memberMap[m.id] = formatMember(m);
                        });
                    }
                } catch (e) {
                    console.error('Client supabase members query error:', e);
                }

                // Check if any member was not found (e.g. cross-institute or RLS restriction)
                const missingIds = allMemberIds.filter(mid => !memberMap[mid]);
                if (missingIds.length > 0) {
                    try {
                        const res = await fetch('/api/admin/members/lookup', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ memberIds: missingIds })
                        });
                        if (res.ok) {
                            const { members } = await res.json();
                            if (members) {
                                Object.assign(memberMap, members);
                            }
                        }
                    } catch (e) {
                        console.error('Admin member lookup fallback failed:', e);
                    }
                }
            }

            // Map members to attempts
            let attemptsWithMembers = (attemptsData || []).map(attempt => {
                const member = memberMap[attempt.member_id] || formatMember(null);
                return {
                    ...attempt,
                    members: member
                };
            });

            // For each attempt, fetch answer statistics
            const attemptsWithStats = await Promise.all(
                attemptsWithMembers.map(async (attempt) => {
                    const { data: answers } = await supabase
                        .from('exam_answers')
                        .select('is_correct, selected_option_index')
                        .eq('attempt_id', attempt.id);

                    const totalQuestions = answers?.length || 0;
                    const answered = answers?.filter(a => a.selected_option_index !== null && a.selected_option_index !== undefined).length || 0;
                    const correctAnswers = answers?.filter(a => a.is_correct).length || 0;
                    const incorrectAnswers = answers?.filter(a => a.selected_option_index !== null && a.selected_option_index !== undefined && !a.is_correct).length || 0;
                    const unattempted = totalQuestions - answered;
                    const percentage = totalQuestions > 0 ? ((correctAnswers / totalQuestions) * 100).toFixed(2) : 0;

                    return {
                        ...attempt,
                        totalQuestions,
                        answered,
                        correctAnswers,
                        incorrectAnswers,
                        percentage
                    };
                })
            );

            setAttempts(attemptsWithStats);
            calculateStats(attemptsWithStats, examData);

            // Map members to live sessions
            const sessionsWithMembers = (sessionsData || []).map(session => {
                const member = memberMap[session.member_id] || formatMember(null);
                const answeredCount = Object.keys(session.answers || {}).length;
                return {
                    ...session,
                    answeredCount,
                    members: member
                };
            });

            setLiveSessions(sessionsWithMembers);

            // If there are 0 completed attempts but active sessions, default to live tab
            if ((!attemptsData || attemptsData.length === 0) && sessionsWithMembers.length > 0) {
                setActiveTab('live');
            }

        } catch (error) {
            console.error('Error fetching exam statistics:', error);
        } finally {
            setLoading(false);
        }
    };

    const calculateStats = (currentAttempts, currentExam) => {
        if (currentAttempts.length > 0) {
            const scores = currentAttempts.map(a => parseFloat(a.percentage));
            const avgScore = (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2);
            const passRate = ((currentAttempts.filter(a => parseFloat(a.percentage) >= (currentExam.passing_marks / currentExam.total_marks * 100)).length / currentAttempts.length) * 100).toFixed(2);

            setStats({
                totalAttempts: currentAttempts.length,
                averageScore: avgScore,
                passRate: passRate,
                highestScore: Math.max(...scores).toFixed(2),
                lowestScore: Math.min(...scores).toFixed(2)
            });
        } else {
            setStats({
                totalAttempts: 0,
                averageScore: 0,
                passRate: 0,
                highestScore: 0,
                lowestScore: 0
            });
        }
    };

    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    const [attemptToDelete, setAttemptToDelete] = useState(null);

    const handleDeleteClick = (attempt) => {
        setAttemptToDelete(attempt);
        setDeleteModalOpen(true);
    };

    // Normalizes UTC ISO strings (even if returned without trailing Z by postgres)
    const parseUtcDate = (timestamp) => {
        if (!timestamp) return null;
        let s = String(timestamp).trim();
        if (!s.endsWith('Z') && !/[+-]\d{2}(:\d{2})?$/.test(s)) {
            s += 'Z';
        }
        const d = new Date(s);
        return isNaN(d.getTime()) ? null : d;
    };

    // Formats any timestamp into Indian Standard Time (IST, UTC+5:30)
    const formatISTDateTime = (timestamp, includeYear = false) => {
        const d = parseUtcDate(timestamp);
        if (!d) return 'N/A';
        return d.toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata',
            day: '2-digit',
            month: 'short',
            ...(includeYear ? { year: 'numeric' } : {}),
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
        });
    };

    const executeDelete = async () => {
        if (!attemptToDelete) return;

        try {
            const res = await fetch(`/api/admin/exams/attempts?attemptId=${attemptToDelete.id}`, {
                method: 'DELETE'
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(data.error || 'Failed to delete attempt');
            }

            // Update local state
            const updatedAttempts = attempts.filter(a => a.id !== attemptToDelete.id);
            setAttempts(updatedAttempts);
            calculateStats(updatedAttempts, exam);

            // Re-fetch to ensure sync
            fetchExamStatistics();

            // Close modal
            setDeleteModalOpen(false);
            setAttemptToDelete(null);

        } catch (error) {
            console.error("Error deleting attempt:", error);
            alert(`Failed to delete attempt: ${error.message}`);
        }
    };

    const handleDeleteSession = async (session) => {
        const studentName = session.members?.full_name || 'this student';
        if (!confirm(`Are you sure you want to end and delete ${studentName}'s active session?`)) {
            return;
        }

        try {
            const res = await fetch(`/api/admin/exams/sessions?sessionId=${session.id}`, {
                method: 'DELETE'
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(data.error || 'Failed to remove session');
            }

            setLiveSessions(prev => prev.filter(s => s.id !== session.id));
        } catch (err) {
            console.error('Error deleting session:', err);
            alert(`Failed to remove session: ${err.message}`);
        }
    };

    const handleTerminateAllSessions = async () => {
        if (!confirm(`Are you sure you want to terminate and evaluate all ${liveSessions.length} live sessions? Their submitted answers will be graded and saved as completed attempts.`)) {
            return;
        }

        setIsTerminatingAll(true);
        try {
            const res = await fetch('/api/admin/exams/sessions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ examId: id, action: 'finalize_all' })
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(data.error || 'Failed to terminate all sessions');
            }

            alert(`Successfully terminated and scored ${data.count || 0} student sessions!`);
            fetchExamStatistics();
        } catch (err) {
            console.error('Error terminating all sessions:', err);
            alert(`Failed: ${err.message}`);
        } finally {
            setIsTerminatingAll(false);
        }
    };

    const formatTimeRemaining = (seconds, examEndDate) => {
        if (examEndDate) {
            const windowSecs = Math.floor((new Date(examEndDate) - new Date()) / 1000);
            if (windowSecs <= 0) return '0m (Ended)';
            if (seconds !== null && seconds !== undefined) {
                seconds = Math.min(seconds, windowSecs);
            }
        }
        if (seconds === null || seconds === undefined || seconds <= 0) return '0m';
        const hrs = Math.floor(seconds / 3600);
        const mins = Math.floor((seconds % 3600) / 60);
        const secs = seconds % 60;
        if (hrs > 0) return `${hrs}h ${mins}m`;
        if (mins > 0) return `${mins}m ${secs}s`;
        return `${secs}s`;
    };

    const formatRelativeTime = (timestamp) => {
        const d = parseUtcDate(timestamp);
        if (!d) return 'N/A';
        const diffMs = Date.now() - d.getTime();
        const diffSec = Math.floor(diffMs / 1000);
        if (diffSec < 45) return 'Just now';
        const diffMin = Math.floor(diffSec / 60);
        if (diffMin < 60) return `${diffMin}m ago`;
        const diffHr = Math.floor(diffMin / 60);
        if (diffHr < 24) return `${diffHr}h ago`;
        return d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' });
    };

    const handleSort = (key) => {
        let direction = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const getSortIcon = (columnKey) => {
        if (sortConfig.key !== columnKey) {
            return <ArrowUpDown size={14} style={{ opacity: 0.3 }} />;
        }
        return sortConfig.direction === 'asc' ? <ArrowUp size={14} /> : <ArrowDown size={14} />;
    };

    const filteredAttempts = attempts.filter(attempt => {
        const searchLower = searchQuery.toLowerCase();
        return (
            attempt.members?.full_name?.toLowerCase().includes(searchLower) ||
            attempt.members?.email?.toLowerCase().includes(searchLower) ||
            attempt.members?.username?.toLowerCase().includes(searchLower)
        );
    });

    const filteredLiveSessions = liveSessions.filter(session => {
        const searchLower = searchQuery.toLowerCase();
        return (
            session.members?.full_name?.toLowerCase().includes(searchLower) ||
            session.members?.email?.toLowerCase().includes(searchLower) ||
            session.members?.username?.toLowerCase().includes(searchLower)
        );
    });

    // Sort filtered attempts
    const sortedAttempts = [...filteredAttempts].sort((a, b) => {
        if (!sortConfig.key) return 0;

        let aValue, bValue;

        switch (sortConfig.key) {
            case 'name':
                aValue = a.members?.full_name || '';
                bValue = b.members?.full_name || '';
                break;
            case 'username':
                aValue = a.members?.username || a.members?.email || '';
                bValue = b.members?.username || b.members?.email || '';
                break;
            case 'answered':
                aValue = a.answered;
                bValue = b.answered;
                break;
            case 'correct':
                aValue = a.correctAnswers;
                bValue = b.correctAnswers;
                break;
            case 'incorrect':
                aValue = a.incorrectAnswers;
                bValue = b.incorrectAnswers;
                break;
            case 'score':
                aValue = a.score || 0;
                bValue = b.score || 0;
                break;
            case 'percentage':
                aValue = parseFloat(a.percentage);
                bValue = parseFloat(b.percentage);
                break;
            case 'startDate':
                aValue = parseUtcDate(a.started_at) || new Date(0);
                bValue = parseUtcDate(b.started_at) || new Date(0);
                break;
            case 'endDate':
                aValue = a.submitted_at ? (parseUtcDate(a.submitted_at) || new Date(0)) : new Date(0);
                bValue = b.submitted_at ? (parseUtcDate(b.submitted_at) || new Date(0)) : new Date(0);
                break;
            default:
                return 0;
        }

        if (typeof aValue === 'string') {
            return sortConfig.direction === 'asc'
                ? aValue.localeCompare(bValue)
                : bValue.localeCompare(aValue);
        }

        return sortConfig.direction === 'asc'
            ? aValue - bValue
            : bValue - aValue;
    });

    const handleExportCSV = () => {
        if (sortedAttempts.length === 0) {
            alert('No data to export');
            return;
        }

        // Define headers
        const headers = [
            'Rank',
            'Name',
            'Username/Email',
            'Answered',
            'Correct',
            'Incorrect',
            'Score',
            'Percentage',
            'Duration'
        ];

        // Helper to calculate duration in milliseconds
        const getDurationMs = (startTime, endTime) => {
            if (!startTime || !endTime) return Infinity; // N/A goes last
            const start = parseUtcDate(startTime);
            const end = parseUtcDate(endTime);
            if (!start || !end) return Infinity;
            const diffMs = end - start;
            return diffMs < 0 ? Infinity : diffMs;
        };

        // Helper to format duration
        const formatDuration = (startTime, endTime) => {
            if (!startTime || !endTime) return 'N/A';
            const start = parseUtcDate(startTime);
            const end = parseUtcDate(endTime);
            if (!start || !end) return 'N/A';
            const diffMs = end - start;
            if (diffMs < 0) return 'N/A';

            const diffSeconds = Math.floor(diffMs / 1000);
            const hours = Math.floor(diffSeconds / 3600);
            const minutes = Math.floor((diffSeconds % 3600) / 60);
            const seconds = diffSeconds % 60;

            if (hours > 0) {
                return `${hours}h ${minutes}m ${seconds}s`;
            } else if (minutes > 0) {
                return `${minutes}m ${seconds}s`;
            } else {
                return `${seconds}s`;
            }
        };

        // Sort by score (highest first), then by duration (shortest first for same score)
        const rankedAttempts = [...sortedAttempts].sort((a, b) => {
            const scoreA = parseFloat(a.score) || 0;
            const scoreB = parseFloat(b.score) || 0;

            // Primary sort: Higher score first
            if (scoreB !== scoreA) {
                return scoreB - scoreA;
            }

            // Secondary sort: Shorter duration first (tiebreaker)
            const durationA = getDurationMs(a.started_at, a.submitted_at);
            const durationB = getDurationMs(b.started_at, b.submitted_at);
            return durationA - durationB;
        });

        // Format data rows with rank
        const rows = rankedAttempts.map((attempt, index) => {
            const name = attempt.members?.full_name || 'N/A';
            const username = attempt.members?.username || attempt.members?.email || 'N/A';
            const duration = formatDuration(attempt.started_at, attempt.submitted_at);

            // Escape quotes and wrap in quotes to handle commas in data
            const escape = (str) => `"${String(str).replace(/"/g, '""')}"`;

            return [
                index + 1, // Rank
                escape(name),
                escape(username),
                attempt.totalQuestions,
                attempt.correctAnswers,
                attempt.incorrectAnswers,
                attempt.score?.toFixed(2) || '0.00',
                `${attempt.percentage}%`,
                escape(duration)
            ].join(',');
        });

        // Combine headers and rows
        const csvContent = [headers.join(','), ...rows].join('\n');

        // Create blob and download link
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `${exam?.title || 'Exam'}_Statistics.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    if (loading) {
        return <div style={{ padding: '40px', textAlign: 'center' }}>Loading statistics...</div>;
    }

    if (!exam) {
        return <div style={{ padding: '40px', textAlign: 'center' }}>Exam not found.</div>;
    }

    return (
        <div style={{ flex: 1, padding: '0', marginTop: '20px' }}>
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', marginBottom: '20px', borderBottom: '1px solid #eee', paddingBottom: '14px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: 1, minWidth: '280px' }}>
                    <button
                        onClick={() => router.back()}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                        <ArrowLeft size={24} color="#333" />
                    </button>
                    <div>
                        <h1 style={{ fontSize: '24px', fontWeight: '400', margin: 0, color: '#1a1a1a' }}>
                            {exam.title} - Statistics
                        </h1>
                        <p style={{ fontSize: '14px', color: '#666', margin: '4px 0 0 0' }}>
                            View all student attempts and results
                        </p>
                    </div>
                </div>
                <button
                    className="btn"
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        background: '#059669',
                        borderColor: '#059669',
                        color: 'white',
                        fontWeight: '600',
                        padding: '9px 16px',
                        borderRadius: '8px',
                        fontSize: '13px',
                        cursor: 'pointer',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
                    }}
                    onClick={() => setOfflineModalOpen(true)}
                    title="Record an offline test score for a student"
                >
                    <Award size={16} /> Record Offline Score
                </button>
            </div>

            {/* Summary Statistics */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                gap: '16px',
                marginBottom: '24px'
            }}>
                <div
                    onClick={() => setActiveTab('live')}
                    style={{
                        background: activeTab === 'live' ? '#f0fdf4' : 'white',
                        padding: '20px',
                        borderRadius: '8px',
                        border: activeTab === 'live' ? '2px solid #22c55e' : '1px solid #e0e0e0',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        boxShadow: activeTab === 'live' ? '0 2px 8px rgba(34, 197, 94, 0.15)' : 'none'
                    }}
                    title="Click to view live test takers"
                >
                    <div style={{ fontSize: '12px', color: '#666', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{
                            display: 'inline-block',
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            backgroundColor: liveSessions.length > 0 ? '#16a34a' : '#9ca3af'
                        }} />
                        Live Test Takers
                    </div>
                    <div style={{ fontSize: '28px', fontWeight: '600', color: liveSessions.length > 0 ? '#16a34a' : '#64748b' }}>
                        {liveSessions.length}
                    </div>
                </div>
                <div
                    onClick={() => setActiveTab('completed')}
                    style={{
                        background: activeTab === 'completed' ? '#f8fafc' : 'white',
                        padding: '20px',
                        borderRadius: '8px',
                        border: activeTab === 'completed' ? '2px solid #3b82f6' : '1px solid #e0e0e0',
                        cursor: 'pointer',
                        transition: 'all 0.2s'
                    }}
                    title="Click to view completed attempts"
                >
                    <div style={{ fontSize: '12px', color: '#666', marginBottom: '8px' }}>Total Attempts</div>
                    <div style={{ fontSize: '28px', fontWeight: '600', color: '#00bfa5' }}>{stats.totalAttempts}</div>
                </div>
                <div style={{ background: 'white', padding: '20px', borderRadius: '8px', border: '1px solid #e0e0e0' }}>
                    <div style={{ fontSize: '12px', color: '#666', marginBottom: '8px' }}>Average Score</div>
                    <div style={{ fontSize: '28px', fontWeight: '600', color: '#2196f3' }}>{stats.averageScore}%</div>
                </div>
                <div style={{ background: 'white', padding: '20px', borderRadius: '8px', border: '1px solid #e0e0e0' }}>
                    <div style={{ fontSize: '12px', color: '#666', marginBottom: '8px' }}>Pass Rate</div>
                    <div style={{ fontSize: '28px', fontWeight: '600', color: '#4caf50' }}>{stats.passRate}%</div>
                </div>
                <div style={{ background: 'white', padding: '20px', borderRadius: '8px', border: '1px solid #e0e0e0' }}>
                    <div style={{ fontSize: '12px', color: '#666', marginBottom: '8px' }}>Highest Score</div>
                    <div style={{ fontSize: '28px', fontWeight: '600', color: '#ff9800' }}>{stats.highestScore}%</div>
                </div>
                <div style={{ background: 'white', padding: '20px', borderRadius: '8px', border: '1px solid #e0e0e0' }}>
                    <div style={{ fontSize: '12px', color: '#666', marginBottom: '8px' }}>Lowest Score</div>
                    <div style={{ fontSize: '28px', fontWeight: '600', color: '#f44336' }}>{stats.lowestScore}%</div>
                </div>
            </div>

            {/* Tab Navigation */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', borderBottom: '1px solid #e5e7eb' }}>
                <button
                    onClick={() => setActiveTab('completed')}
                    style={{
                        padding: '10px 20px',
                        fontSize: '14px',
                        fontWeight: '600',
                        border: 'none',
                        background: 'none',
                        cursor: 'pointer',
                        borderBottom: activeTab === 'completed' ? '2px solid #2563eb' : '2px solid transparent',
                        color: activeTab === 'completed' ? '#2563eb' : '#6b7280',
                        marginBottom: '-1px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                    }}
                >
                    <CheckCircle2 size={16} /> Completed Attempts ({attempts.length})
                </button>
                <button
                    onClick={() => setActiveTab('live')}
                    style={{
                        padding: '10px 20px',
                        fontSize: '14px',
                        fontWeight: '600',
                        border: 'none',
                        background: 'none',
                        cursor: 'pointer',
                        borderBottom: activeTab === 'live' ? '2px solid #16a34a' : '2px solid transparent',
                        color: activeTab === 'live' ? '#16a34a' : '#6b7280',
                        marginBottom: '-1px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                    }}
                >
                    <span style={{
                        display: 'inline-block',
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        backgroundColor: liveSessions.length > 0 ? '#16a34a' : '#9ca3af'
                    }} />
                    Live / Currently Attending ({liveSessions.length})
                </button>
            </div>

            {/* Search Bar & Action Buttons */}
            <div style={{ marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div className="input-group" style={{ width: '400px' }}>
                    <input
                        type="text"
                        placeholder={activeTab === 'live' ? "Search live test takers by name or email..." : "Search by name, email, or username..."}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    <button><Search size={18} /></button>
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                    <button
                        className="btn"
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            background: '#059669',
                            borderColor: '#059669',
                            color: 'white',
                            fontWeight: '600',
                            fontSize: '13px'
                        }}
                        onClick={() => setOfflineModalOpen(true)}
                        title="Record an offline test score for a student"
                    >
                        <Award size={16} /> Record Offline Score
                    </button>
                    <button
                        className="btn btn-outline"
                        style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                        onClick={fetchExamStatistics}
                        disabled={loading}
                    >
                        <RotateCw size={16} className={loading && "animate-spin"} /> Refresh
                    </button>
                    {activeTab === 'live' && liveSessions.length > 0 && (
                        <button
                            className="btn"
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                background: '#dc2626',
                                color: 'white',
                                borderColor: '#dc2626',
                                fontSize: '12px',
                                fontWeight: '600'
                            }}
                            onClick={handleTerminateAllSessions}
                            disabled={isTerminatingAll}
                            title="Force terminate and auto-grade all live sessions immediately"
                        >
                            <Trash2 size={14} />
                            {isTerminatingAll ? 'Terminating...' : `End & Score All (${liveSessions.length})`}
                        </button>
                    )}
                    {activeTab === 'completed' && (
                        <button
                            className="btn btn-outline"
                            style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                            onClick={handleExportCSV}
                        >
                            <Download size={16} /> Export to CSV
                        </button>
                    )}
                </div>
            </div>

            {/* Content Table: Live Sessions vs Completed Attempts */}
            {activeTab === 'live' ? (
                <div style={{
                    background: 'white',
                    borderRadius: '8px',
                    border: '1px solid #e0e0e0',
                    overflowX: 'auto',
                    width: '100%',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
                }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                            <tr style={{ background: '#f0fdf4', borderBottom: '2px solid #bbf7d0' }}>
                                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '13px', fontWeight: '600', color: '#166534' }}>S.no</th>
                                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '13px', fontWeight: '600', color: '#166534' }}>Name</th>
                                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '13px', fontWeight: '600', color: '#166534' }}>Username / Email</th>
                                <th style={{ padding: '12px 16px', textAlign: 'center', fontSize: '13px', fontWeight: '600', color: '#166534' }}>Answered</th>
                                <th style={{ padding: '12px 16px', textAlign: 'center', fontSize: '13px', fontWeight: '600', color: '#166534' }}>Time Remaining</th>
                                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '13px', fontWeight: '600', color: '#166534' }}>Started At (IST)</th>
                                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '13px', fontWeight: '600', color: '#166534' }}>Last Active</th>
                                <th style={{ padding: '12px 16px', textAlign: 'center', fontSize: '13px', fontWeight: '600', color: '#166534' }}>Live Status</th>
                                <th style={{ padding: '12px 16px', textAlign: 'center', fontSize: '13px', fontWeight: '600', color: '#166534' }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredLiveSessions.length === 0 ? (
                                <tr>
                                    <td colSpan="9" style={{ padding: '40px', textAlign: 'center', color: '#666' }}>
                                        {searchQuery ? 'No live sessions match your search.' : 'No students are currently taking this exam.'}
                                    </td>
                                </tr>
                            ) : (
                                filteredLiveSessions.map((session, index) => {
                                    const totalQ = exam?.number_of_questions || 0;
                                    const pct = totalQ > 0 ? Math.round((session.answeredCount / totalQ) * 100) : 0;
                                    return (
                                        <tr key={session.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                                            <td style={{ padding: '12px 16px', fontSize: '14px', color: '#333' }}>{index + 1}</td>
                                            <td style={{ padding: '12px 16px', fontSize: '14px', fontWeight: '500' }}>
                                                {session.member_id ? (
                                                    <Link
                                                        href={'/members/' + session.member_id}
                                                        style={{ color: '#007bff', textDecoration: 'none' }}
                                                        className="hover:underline font-semibold"
                                                        title="View member profile"
                                                    >
                                                        {session.members?.full_name || 'N/A'}
                                                    </Link>
                                                ) : (
                                                    <span style={{ color: '#007bff' }}>{session.members?.full_name || 'N/A'}</span>
                                                )}
                                            </td>
                                            <td style={{ padding: '12px 16px', fontSize: '14px', color: '#666' }}>
                                                {session.members?.email || 'N/A'}
                                            </td>
                                            <td style={{ padding: '12px 16px', fontSize: '14px', textAlign: 'center' }}>
                                                <span style={{ fontWeight: '600', color: '#16a34a' }}>
                                                    {session.answeredCount} {totalQ > 0 ? `/ ${totalQ}` : ''}
                                                </span>
                                                {totalQ > 0 && (
                                                    <span style={{ fontSize: '12px', color: '#666', marginLeft: '6px' }}>
                                                        ({pct}%)
                                                    </span>
                                                )}
                                            </td>
                                            <td style={{ padding: '12px 16px', fontSize: '14px', textAlign: 'center', fontWeight: '500', color: '#d97706' }}>
                                                {formatTimeRemaining(session.time_left, exam?.end_date)}
                                            </td>
                                            <td style={{ padding: '12px 16px', fontSize: '13px', color: '#333', fontWeight: '500' }}>
                                                {formatISTDateTime(session.started_at, false)}
                                            </td>
                                            <td style={{ padding: '12px 16px', fontSize: '13px', color: '#666' }}>
                                                <span style={{
                                                    padding: '2px 8px',
                                                    borderRadius: '6px',
                                                    background: '#f3f4f6',
                                                    fontSize: '12px',
                                                    color: '#374151'
                                                }}>
                                                    {formatRelativeTime(session.last_saved_at)}
                                                </span>
                                            </td>
                                            <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                                                {(() => {
                                                    const isExamEnded = exam?.end_date && new Date(exam.end_date) <= new Date();
                                                    const lastSavedDate = parseUtcDate(session.last_saved_at);
                                                    const lastActiveDiffSec = lastSavedDate ? (Date.now() - lastSavedDate.getTime()) / 1000 : 999999;
                                                    const isInactive = lastActiveDiffSec > 300; // > 5 mins without save

                                                    if (isExamEnded) {
                                                        return (
                                                            <span style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '4px',
                                                                padding: '4px 10px',
                                                                borderRadius: '12px',
                                                                fontSize: '12px',
                                                                fontWeight: '500',
                                                                background: '#fee2e2',
                                                                color: '#b91c1c'
                                                            }}>
                                                                <Clock size={12} /> Exam Ended
                                                            </span>
                                                        );
                                                    }
                                                    if (session.time_left <= 0) {
                                                        return (
                                                            <span style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '4px',
                                                                padding: '4px 10px',
                                                                borderRadius: '12px',
                                                                fontSize: '12px',
                                                                fontWeight: '500',
                                                                background: '#fee2e2',
                                                                color: '#b91c1c'
                                                            }}>
                                                                <Clock size={12} /> Time Expired
                                                            </span>
                                                        );
                                                    }
                                                    if (session.is_paused) {
                                                        return (
                                                            <span style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '4px',
                                                                padding: '4px 10px',
                                                                borderRadius: '12px',
                                                                fontSize: '12px',
                                                                fontWeight: '500',
                                                                background: '#fef3c7',
                                                                color: '#b45309'
                                                            }}>
                                                                <PauseCircle size={12} /> Paused
                                                            </span>
                                                        );
                                                    }
                                                    if (isInactive) {
                                                        return (
                                                            <span style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '4px',
                                                                padding: '4px 10px',
                                                                borderRadius: '12px',
                                                                fontSize: '12px',
                                                                fontWeight: '500',
                                                                background: '#fef3c7',
                                                                color: '#b45309'
                                                            }}>
                                                                <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#d97706' }} />
                                                                Inactive / Left
                                                            </span>
                                                        );
                                                    }
                                                    return (
                                                        <span style={{
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: '4px',
                                                            padding: '4px 10px',
                                                            borderRadius: '12px',
                                                            fontSize: '12px',
                                                            fontWeight: '500',
                                                            background: '#dcfce7',
                                                            color: '#15803d'
                                                        }}>
                                                            <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#16a34a' }} />
                                                            Actively Writing
                                                        </span>
                                                    );
                                                })()}
                                            </td>
                                            <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                                                <div style={{ display: 'flex', justifyContent: 'center', gap: '8px' }}>
                                                    <button
                                                        className="btn btn-outline"
                                                        style={{ padding: '6px 12px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}
                                                        title="View Member"
                                                        onClick={() => router.push(`/members/${session.member_id}`)}
                                                    >
                                                        <Eye size={14} /> Profile
                                                    </button>
                                                    <button
                                                        className="btn btn-outline"
                                                        style={{ padding: '6px 12px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px', color: '#dc2626', borderColor: '#fca5a5' }}
                                                        title="End / Delete Session"
                                                        onClick={() => handleDeleteSession(session)}
                                                    >
                                                        <Trash2 size={14} /> End Session
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            ) : (
            <div style={{
                background: 'white',
                borderRadius: '8px',
                border: '1px solid #e0e0e0',
                overflowX: 'auto',
                width: '100%',
                boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
            }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                        <tr style={{ background: '#f5f5f5', borderBottom: '2px solid #e0e0e0' }}>
                            <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: '13px', fontWeight: '600', color: '#333' }}>S.no</th>
                            <th
                                onClick={() => handleSort('name')}
                                style={{ padding: '12px 16px', textAlign: 'left', fontSize: '13px', fontWeight: '600', color: '#333', cursor: 'pointer', userSelect: 'none' }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    Name {getSortIcon('name')}
                                </div>
                            </th>
                            <th
                                onClick={() => handleSort('username')}
                                style={{ padding: '12px 16px', textAlign: 'left', fontSize: '13px', fontWeight: '600', color: '#333', cursor: 'pointer', userSelect: 'none' }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    Username {getSortIcon('username')}
                                </div>
                            </th>
                            <th
                                onClick={() => handleSort('answered')}
                                style={{ padding: '12px 16px', textAlign: 'center', fontSize: '13px', fontWeight: '600', color: '#333', cursor: 'pointer', userSelect: 'none' }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                                    Answered {getSortIcon('answered')}
                                </div>
                            </th>
                            <th
                                onClick={() => handleSort('correct')}
                                style={{ padding: '12px 16px', textAlign: 'center', fontSize: '13px', fontWeight: '600', color: '#333', cursor: 'pointer', userSelect: 'none' }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                                    Correct {getSortIcon('correct')}
                                </div>
                            </th>
                            <th
                                onClick={() => handleSort('incorrect')}
                                style={{ padding: '12px 16px', textAlign: 'center', fontSize: '13px', fontWeight: '600', color: '#333', cursor: 'pointer', userSelect: 'none' }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                                    Incorrect {getSortIcon('incorrect')}
                                </div>
                            </th>
                            <th
                                onClick={() => handleSort('score')}
                                style={{ padding: '12px 16px', textAlign: 'center', fontSize: '13px', fontWeight: '600', color: '#333', cursor: 'pointer', userSelect: 'none' }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                                    Score {getSortIcon('score')}
                                </div>
                            </th>
                            <th
                                onClick={() => handleSort('percentage')}
                                style={{ padding: '12px 16px', textAlign: 'center', fontSize: '13px', fontWeight: '600', color: '#333', cursor: 'pointer', userSelect: 'none' }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                                    Percentage {getSortIcon('percentage')}
                                </div>
                            </th>
                            <th
                                onClick={() => handleSort('startDate')}
                                style={{ padding: '12px 16px', textAlign: 'left', fontSize: '13px', fontWeight: '600', color: '#333', cursor: 'pointer', userSelect: 'none' }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    Start Date (IST) {getSortIcon('startDate')}
                                </div>
                            </th>
                            <th
                                onClick={() => handleSort('endDate')}
                                style={{ padding: '12px 16px', textAlign: 'left', fontSize: '13px', fontWeight: '600', color: '#333', cursor: 'pointer', userSelect: 'none' }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    Submitted Date (IST) {getSortIcon('endDate')}
                                </div>
                            </th>
                            <th style={{ padding: '12px 16px', textAlign: 'center', fontSize: '13px', fontWeight: '600', color: '#333' }}>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {sortedAttempts.length === 0 ? (
                            <tr>
                                <td colSpan="11" style={{ padding: '40px', textAlign: 'center', color: '#666' }}>
                                    {searchQuery ? 'No attempts match your search.' : 'No attempts yet.'}
                                </td>
                            </tr>
                        ) : (
                            sortedAttempts.map((attempt, index) => (
                                <tr key={attempt.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                                    <td style={{ padding: '12px 16px', fontSize: '14px', color: '#333' }}>{index + 1}</td>
                                    <td style={{ padding: '12px 16px', fontSize: '14px', fontWeight: '500' }}>
                                        {attempt.member_id ? (
                                            <Link
                                                href={'/members/' + attempt.member_id}
                                                style={{ color: '#007bff', textDecoration: 'none' }}
                                                className="hover:underline font-semibold"
                                                title="View member profile"
                                            >
                                                {attempt.members?.full_name || 'N/A'}
                                            </Link>
                                        ) : (
                                            <span style={{ color: '#007bff' }}>{attempt.members?.full_name || 'N/A'}</span>
                                        )}
                                    </td>
                                    <td style={{ padding: '12px 16px', fontSize: '14px', color: '#666' }}>
                                        {attempt.member_id ? (
                                            <Link
                                                href={'/members/' + attempt.member_id}
                                                style={{ color: '#666', textDecoration: 'none' }}
                                                className="hover:underline hover:text-blue-600"
                                                title="View member profile"
                                            >
                                                {attempt.members?.username || attempt.members?.email || 'N/A'}
                                            </Link>
                                        ) : (
                                            attempt.members?.username || attempt.members?.email || 'N/A'
                                        )}
                                    </td>
                                    <td style={{ padding: '12px 16px', fontSize: '14px', color: '#333', textAlign: 'center' }}>
                                        {attempt.answered} / {attempt.totalQuestions}
                                    </td>
                                    <td style={{ padding: '12px 16px', fontSize: '14px', color: '#4caf50', textAlign: 'center', fontWeight: '500' }}>
                                        {attempt.correctAnswers}
                                    </td>
                                    <td style={{ padding: '12px 16px', fontSize: '14px', color: '#f44336', textAlign: 'center', fontWeight: '500' }}>
                                        {attempt.incorrectAnswers}
                                    </td>
                                    <td style={{ padding: '12px 16px', fontSize: '14px', color: '#333', textAlign: 'center' }}>
                                        {attempt.score?.toFixed(2) || '0.00'}
                                    </td>
                                    <td style={{ padding: '12px 16px', fontSize: '14px', textAlign: 'center' }}>
                                        <span style={{
                                            padding: '4px 12px',
                                            borderRadius: '12px',
                                            fontSize: '13px',
                                            fontWeight: '500',
                                            background: parseFloat(attempt.percentage) >= 50 ? '#e8f5e9' : '#ffebee',
                                            color: parseFloat(attempt.percentage) >= 50 ? '#4caf50' : '#f44336'
                                        }}>
                                            {attempt.percentage}%
                                        </span>
                                    </td>
                                    <td style={{ padding: '12px 16px', fontSize: '13px', color: '#333' }}>
                                        {formatISTDateTime(attempt.started_at, true)}
                                    </td>
                                    <td style={{ padding: '12px 16px', fontSize: '13px', color: '#666' }}>
                                        {attempt.submitted_at ? formatISTDateTime(attempt.submitted_at, true) : 'In Progress'}
                                    </td>
                                    <td style={{ padding: '12px 16px', textAlign: 'center', minWidth: '150px' }}>
                                        <div style={{ display: 'flex', justifyContent: 'center', gap: '8px' }}>
                                            <button
                                                className="btn btn-outline"
                                                style={{ padding: '6px 12px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}
                                                title="View Details"
                                                onClick={() => router.push(`/exams/result/${attempt.id}`)}
                                            >
                                                <Eye size={14} /> View
                                            </button>
                                            <button
                                                className="btn btn-outline"
                                                style={{ padding: '6px 12px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px', color: '#f44336', borderColor: '#f44336' }}
                                                title="Delete Attempt"
                                                onClick={() => handleDeleteClick(attempt)}
                                            >
                                                <Trash2 size={14} /> Delete
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
            )}


            <DeleteConfirmationModal
                isOpen={deleteModalOpen}
                onClose={() => {
                    setDeleteModalOpen(false);
                    setAttemptToDelete(null);
                }}
                onConfirm={executeDelete}
                title="Delete Attempt"
                message="Are you sure you want to delete this student's attempt? This will permanently remove their score and answers. This action cannot be undone."
                itemName={attemptToDelete?.members?.full_name ? `${attemptToDelete.members.full_name}'s Attempt` : 'Selected Attempt'}
                confirmText="Delete Attempt"
                cancelText="Keep Attempt"
            />

            {/* Record Offline Attempt Modal */}
            <RecordOfflineAttemptModal
                isOpen={offlineModalOpen}
                initialExam={exam}
                onClose={() => setOfflineModalOpen(false)}
                onSuccess={() => {
                    fetchExamStatistics();
                }}
            />
        </div >
    );
};

export default ExamStatistics;
