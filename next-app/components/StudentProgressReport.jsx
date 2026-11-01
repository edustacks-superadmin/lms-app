'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { ArrowLeft, User, BookOpen, PlayCircle, FileText, Calendar, TrendingUp, Download, Filter, ExternalLink, Trash2, Award } from 'lucide-react';
import { supabase } from '../supabaseClient';
import RecordOfflineAttemptModal from './RecordOfflineAttemptModal';

const StudentProgressReport = ({ studentId: propStudentId }) => {
    const router = useRouter();
    const routeParams = useParams();
    const studentId = propStudentId || routeParams?.id;

    const [loading, setLoading] = useState(true);
    const [student, setStudent] = useState(null);
    const [courses, setCourses] = useState([]);
    const [examAttempts, setExamAttempts] = useState([]);
    const [videoProgress, setVideoProgress] = useState([]);
    const [selectedAttempts, setSelectedAttempts] = useState(new Set());
    const [lastClickedIndex, setLastClickedIndex] = useState(null);
    const [isDeletingAttempts, setIsDeletingAttempts] = useState(false);
    const [offlineModalOpen, setOfflineModalOpen] = useState(false);
    const [stats, setStats] = useState({
        totalCourses: 0,
        completedCourses: 0,
        totalExams: 0,
        averageExamScore: 0,
        totalVideos: 0,
        completedVideos: 0
    });
    const [filterCourse, setFilterCourse] = useState('all');

    useEffect(() => {
        if (studentId) {
            fetchStudentProgress();
        }
    }, [studentId]);

    const fetchStudentProgress = async () => {
        try {
            setLoading(true);

            // Fetch student details
            const { data: studentData, error: studentError } = await supabase
                .from('members')
                .select('*')
                .eq('id', studentId)
                .single();

            if (studentError) {
                console.warn('Error fetching member:', studentError);
            }
            setStudent(studentData);

            // Fetch student's batch memberships
            let studentBatches = [];
            try {
                const { data: batchMemberships } = await supabase
                    .from('batch_members')
                    .select('batch_id')
                    .eq('member_id', studentId);
                studentBatches = (batchMemberships || []).map(bm => bm.batch_id);
            } catch (err) {
                console.warn('Error fetching batch memberships:', err);
            }

            // 1. Fetch manually enrolled courses
            let manualEnrollments = [];
            try {
                const { data, error: enrollmentsError } = await supabase
                    .from('enrollments')
                    .select(`
                        *,
                        courses:course_id (
                            id,
                            title
                        )
                    `)
                    .eq('member_id', studentId);
                if (!enrollmentsError && data) manualEnrollments = data;
            } catch (err) {
                console.warn('Error fetching manual enrollments:', err);
            }

            // 2. Fetch courses from student's batches
            let batchCourses = [];
            if (studentBatches.length > 0) {
                try {
                    const { data: batchCourseLinks } = await supabase
                        .from('batch_courses')
                        .select('course_id')
                        .in('batch_id', studentBatches);

                    if (batchCourseLinks && batchCourseLinks.length > 0) {
                        const courseIds = batchCourseLinks.map(bc => bc.course_id);

                        const { data: courseData } = await supabase
                            .from('courses')
                            .select('id, title')
                            .in('id', courseIds);

                        batchCourses = (courseData || []).map(course => ({
                            courses: course,
                            course_id: course.id,
                            created_at: null,
                            source: 'batch'
                        }));
                    }
                } catch (err) {
                    console.warn('Error fetching batch courses:', err);
                }
            }

            // 3. Fetch courses from product purchases
            let productCourses = [];
            try {
                const { data: purchases } = await supabase
                    .from('purchases')
                    .select(`
                        *,
                        products:product_id (
                            course_id,
                            courses:course_id (
                                id,
                                title
                            )
                        )
                    `)
                    .eq('student_id', studentId)
                    .eq('payment_status', 'paid');

                productCourses = (purchases || [])
                    .filter(p => p.products?.courses)
                    .map(p => ({
                        courses: p.products.courses,
                        course_id: p.products.course_id,
                        created_at: p.created_at,
                        source: 'product'
                    }));
            } catch (err) {
                console.warn('Error fetching purchases:', err);
            }

            // 4. Fetch all exam attempts
            let attemptsWithScores = [];
            let examCourses = [];
            try {
                const { data: attemptsData, error: attemptsError } = await supabase
                    .from('exam_attempts')
                    .select(`
                        *,
                        courses (
                            id,
                            title
                        ),
                        exams (
                            id,
                            title,
                            total_marks,
                            course_id,
                            courses (
                                id,
                                title
                            )
                        )
                    `)
                    .eq('member_id', studentId)
                    .order('id', { ascending: false });

                if (!attemptsError && attemptsData) {
                    // Extract any course associated with these exams or attempts
                    attemptsData.forEach(attempt => {
                        const associatedCourse = attempt.courses || attempt.exams?.courses;
                        const associatedCourseId = attempt.course_id || attempt.exams?.course_id;
                        if (associatedCourseId && associatedCourse) {
                            examCourses.push({
                                courses: associatedCourse,
                                course_id: associatedCourseId,
                                created_at: attempt.submitted_at || attempt.started_at,
                                source: 'exam'
                            });
                        }
                    });

                    // Fetch all answers in a single batch query for maximum speed and complete accuracy
                    const attemptIds = attemptsData.map(a => a.id);
                    const answersByAttempt = {};
                    if (attemptIds.length > 0) {
                        try {
                            const { data: allAnswers } = await supabase
                                .from('exam_answers')
                                .select('attempt_id, is_correct, selected_option_index')
                                .in('attempt_id', attemptIds)
                                .limit(20000);

                            (allAnswers || []).forEach(a => {
                                if (!answersByAttempt[a.attempt_id]) {
                                    answersByAttempt[a.attempt_id] = { totalQuestions: 0, attempted: 0, correct: 0 };
                                }
                                answersByAttempt[a.attempt_id].totalQuestions++;
                                const hasChosen = a.selected_option_index !== null && a.selected_option_index !== undefined && a.selected_option_index >= 0;
                                if (hasChosen) {
                                    answersByAttempt[a.attempt_id].attempted++;
                                }
                                if (a.is_correct) {
                                    answersByAttempt[a.attempt_id].correct++;
                                }
                            });
                        } catch (ansErr) {
                            console.warn('Could not batch load answers:', ansErr);
                        }
                    }

                    attemptsWithScores = attemptsData.map((attempt) => {
                        const aStats = answersByAttempt[attempt.id] || { totalQuestions: 0, attempted: 0, correct: 0 };
                        const totalMarks = attempt.total_marks || attempt.exams?.total_marks || 0;
                        const scoreVal = attempt.score !== null && attempt.score !== undefined ? Number(attempt.score) : 0;

                        let percentage = 0;
                        if (totalMarks > 0) {
                            percentage = Number(((scoreVal / totalMarks) * 100).toFixed(1));
                        } else if (aStats.totalQuestions > 0) {
                            percentage = Number(((aStats.correct / aStats.totalQuestions) * 100).toFixed(1));
                        }

                        // Option 2: Resolve the exact course tagged on attempt, fallback to exam's default course
                        const resolvedCourseTitle = attempt.courses?.title || attempt.exams?.courses?.title || 'N/A';
                        const resolvedCourseId = attempt.course_id || attempt.exams?.course_id || null;

                        return {
                            ...attempt,
                            score: scoreVal,
                            percentage: Math.max(0, percentage),
                            totalMarks,
                            totalQuestions: aStats.totalQuestions,
                            attemptedQuestions: aStats.attempted,
                            correctAnswers: aStats.correct,
                            attemptDate: attempt.submitted_at || attempt.started_at,
                            resolvedCourseTitle,
                            resolvedCourseId
                        };
                    });
                }
            } catch (err) {
                console.warn('Error fetching exam attempts:', err);
            }

            setExamAttempts(attemptsWithScores);

            // Combine and deduplicate courses
            const allEnrollments = [...(manualEnrollments || []), ...batchCourses, ...productCourses, ...examCourses];
            const uniqueCourses = new Map();

            allEnrollments.forEach(enrollment => {
                const courseId = enrollment.courses?.id;
                if (courseId && !uniqueCourses.has(courseId)) {
                    uniqueCourses.set(courseId, enrollment);
                }
            });

            const enrollmentsData = Array.from(uniqueCourses.values());

            // Fetch course progress for each enrollment
            const coursesWithProgress = await Promise.all(
                enrollmentsData.map(async (enrollment) => {
                    let progress = 0;
                    try {
                        const { data: progressData } = await supabase
                            .rpc('calculate_course_progress', {
                                p_member_id: studentId,
                                p_course_id: enrollment.course_id
                            });
                        progress = progressData ?? enrollment.progress ?? 0;
                    } catch (e) {
                        progress = enrollment.progress ?? 0;
                    }

                    return {
                        ...enrollment.courses,
                        enrollment_date: enrollment.enrolled_at || enrollment.created_at,
                        last_accessed: enrollment.last_accessed_at,
                        progress: progress
                    };
                })
            );

            setCourses(coursesWithProgress);

            // Fetch video progress
            let videoData = [];
            try {
                const { data, error: videoError } = await supabase
                    .from('content_progress')
                    .select(`
                        *,
                        chapter_contents:content_id (
                            id,
                            title,
                            type,
                            chapters (
                                name,
                                course_id,
                                courses (
                                    title
                                )
                            )
                        )
                    `)
                    .eq('member_id', studentId)
                    .eq('content_type', 'video');

                if (!videoError && data) {
                    videoData = data;
                }
            } catch (err) {
                console.warn('Error fetching video progress:', err);
            }

            setVideoProgress(videoData);

            // Calculate statistics
            const totalCourses = coursesWithProgress.length;
            const completedCourses = coursesWithProgress.filter(c => c.progress >= 100).length;
            const totalExams = attemptsWithScores.length;
            const averageExamScore = totalExams > 0
                ? (attemptsWithScores.reduce((sum, a) => sum + (a.percentage || 0), 0) / totalExams).toFixed(1)
                : 0;
            const totalVideos = videoData?.length || 0;
            const completedVideos = videoData?.filter(v => v.completed).length || 0;

            setStats({
                totalCourses,
                completedCourses,
                totalExams,
                averageExamScore: parseFloat(averageExamScore),
                totalVideos,
                completedVideos
            });

        } catch (error) {
            console.error('Error fetching student progress:', error);
        } finally {
            setLoading(false);
        }
    };

    const studentDisplayName = student?.display_name || `${student?.first_name || ''} ${student?.last_name || ''}`.trim() || student?.email || 'Student';

    const exportToCSV = () => {
        const headers = ['Type', 'Title', 'Course', 'Score/Progress', 'Date', 'Status'];

        const examRows = examAttempts.map(attempt => [
            'Exam',
            attempt.exams?.title || 'N/A',
            attempt.resolvedCourseTitle || attempt.courses?.title || attempt.exams?.courses?.title || 'N/A',
            `${attempt.percentage}% (${attempt.score}/${attempt.totalMarks || attempt.total_marks || 0})`,
            attempt.attemptDate ? new Date(attempt.attemptDate).toLocaleDateString() : 'N/A',
            attempt.percentage >= 50 ? 'Passed' : 'Failed'
        ]);

        const videoRows = videoProgress.map(video => [
            'Video',
            video.content_title || 'N/A',
            video.chapter_contents?.chapters?.courses?.title || 'N/A',
            `${video.completion_percentage}%`,
            new Date(video.updated_at).toLocaleDateString(),
            video.completed ? 'Completed' : 'In Progress'
        ]);

        const rows = [...examRows, ...videoRows];

        const csvContent = [
            headers.join(','),
            ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${studentDisplayName.replace(/\s+/g, '_')}-progress-report-${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
    };

    const getFilteredData = (data, courseKey) => {
        if (filterCourse === 'all') return data;
        return data.filter(item => {
            if (courseKey === 'exam') {
                const cId = item.resolvedCourseId || item.course_id || item.exams?.course_id;
                return String(cId) === String(filterCourse);
            } else if (courseKey === 'video') {
                return String(item.chapter_contents?.chapters?.course_id) === String(filterCourse);
            }
            return true;
        });
    };

    if (loading) {
        return (
            <div className="p-10 text-center text-slate-500">
                <p>Loading student progress...</p>
            </div>
        );
    }

    const filteredExamAttempts = getFilteredData(examAttempts, 'exam');
    const filteredVideoProgress = getFilteredData(videoProgress, 'video');

    const handleToggleSelectAll = () => {
        if (selectedAttempts.size === filteredExamAttempts.length) {
            setSelectedAttempts(new Set());
            setLastClickedIndex(null);
        } else {
            setSelectedAttempts(new Set(filteredExamAttempts.map(a => a.id)));
            setLastClickedIndex(null);
        }
    };

    const handleToggleAttempt = (id, index, event) => {
        const isShift = event?.shiftKey || false;

        if (isShift && lastClickedIndex !== null && lastClickedIndex !== undefined) {
            const start = Math.min(lastClickedIndex, index);
            const end = Math.max(lastClickedIndex, index);
            const rangeIds = filteredExamAttempts.slice(start, end + 1).map(a => a.id);

            setSelectedAttempts(prev => {
                const next = new Set(prev);
                rangeIds.forEach(rangeId => next.add(rangeId));
                return next;
            });
        } else {
            setSelectedAttempts(prev => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
            });
            setLastClickedIndex(index);
        }
    };

    const handleDeleteAttempts = async (idsToDelete) => {
        const count = idsToDelete.length;
        if (count === 0) return;

        const confirmMessage = count === 1
            ? 'Are you sure you want to delete this exam attempt? This will permanently delete the attempt and all associated answers.'
            : `Are you sure you want to delete ${count} exam attempts? This will permanently delete the attempts and all associated answers.`;

        if (!window.confirm(confirmMessage)) return;

        try {
            setIsDeletingAttempts(true);

            // 1. Delete answers first
            const { error: ansError } = await supabase
                .from('exam_answers')
                .delete()
                .in('attempt_id', idsToDelete);

            if (ansError) console.warn('Error deleting exam_answers:', ansError);

            // 2. Delete attempts
            const { error: attError } = await supabase
                .from('exam_attempts')
                .delete()
                .in('id', idsToDelete);

            if (attError) throw attError;

            // 3. Update local state
            const remainingAttempts = examAttempts.filter(a => !idsToDelete.includes(a.id));
            setExamAttempts(remainingAttempts);
            setSelectedAttempts(new Set());

            // 4. Update statistics
            const totalExams = remainingAttempts.length;
            const averageExamScore = totalExams > 0
                ? (remainingAttempts.reduce((sum, a) => sum + (a.percentage || 0), 0) / totalExams).toFixed(1)
                : 0;

            setStats(prev => ({
                ...prev,
                totalExams,
                averageExamScore: parseFloat(averageExamScore)
            }));

            alert(`Successfully deleted ${count} exam attempt${count > 1 ? 's' : ''}.`);
        } catch (err) {
            console.error('Failed to delete exam attempts:', err);
            alert('Failed to delete exam attempts: ' + (err.message || 'Unknown error'));
        } finally {
            setIsDeletingAttempts(false);
        }
    };

    return (
        <div className="flex-1 p-6 max-w-7xl mx-auto font-sans">
            {/* Breadcrumb */}
            <div className="mb-6 flex items-center gap-2 text-sm">
                <button
                    onClick={() => router.push(`/members/${studentId}`)}
                    className="flex items-center p-0 text-slate-500 hover:text-slate-700 transition-colors border-none bg-transparent cursor-pointer"
                >
                    <ArrowLeft size={18} />
                </button>
                <span className="text-slate-500 cursor-pointer hover:underline" onClick={() => router.push('/members')}>Members</span>
                <span className="text-slate-300">/</span>
                <span className="text-slate-500 cursor-pointer hover:underline" onClick={() => router.push(`/members/${studentId}`)}>{studentDisplayName}</span>
                <span className="text-slate-300">/</span>
                <span className="text-slate-900 font-semibold">Progress Report</span>
            </div>

            {/* Header */}
            <div className="mb-8 flex justify-between items-start">
                <div>
                    <div className="flex items-center gap-3 mb-2">
                        <User size={32} className="text-blue-600" />
                        <h1 className="text-2xl font-bold m-0 text-slate-900">{studentDisplayName}</h1>
                    </div>
                    <p className="text-slate-500 text-sm m-0">{student?.email}</p>
                    <p className="text-slate-400 text-xs mt-1 capitalize">Role: {student?.role || 'Student'}</p>
                </div>
                <div className="flex items-center gap-3">
                    <button
                        onClick={() => setOfflineModalOpen(true)}
                        className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 text-white rounded-lg text-sm font-semibold hover:bg-emerald-700 transition-colors shadow-sm cursor-pointer"
                        title="Record an offline test attempt for this student"
                    >
                        <Award size={18} />
                        Record Offline Score
                    </button>
                    <button
                        onClick={exportToCSV}
                        className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white border-none rounded-lg text-sm font-semibold cursor-pointer hover:bg-blue-700 transition-colors shadow-sm"
                    >
                        <Download size={18} />
                        Export Report
                    </button>
                </div>
            </div>

            {/* Statistics Cards */}
            <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-5 mb-8">
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <div className="flex items-center gap-3 mb-3">
                        <BookOpen size={24} className="text-blue-600" />
                        <div className="text-xs text-slate-500">Enrolled Courses</div>
                    </div>
                    <div className="text-2xl font-bold text-blue-600">{stats.totalCourses}</div>
                    <div className="text-xs text-emerald-500 mt-1">
                        {stats.completedCourses} completed
                    </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <div className="flex items-center gap-3 mb-3">
                        <FileText size={24} className="text-violet-500" />
                        <div className="text-xs text-slate-500">Exam Attempts</div>
                    </div>
                    <div className="text-2xl font-bold text-violet-500">{stats.totalExams}</div>
                    <div className="text-xs text-amber-500 mt-1">
                        Avg: {stats.averageExamScore}%
                    </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <div className="flex items-center gap-3 mb-3">
                        <PlayCircle size={24} className="text-emerald-500" />
                        <div className="text-xs text-slate-500">Videos Watched</div>
                    </div>
                    <div className="text-2xl font-bold text-emerald-500">{stats.totalVideos}</div>
                    <div className="text-xs text-emerald-500 mt-1">
                        {stats.completedVideos} completed
                    </div>
                </div>
            </div>

            {/* Course Filter */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 mb-6 shadow-sm">
                <div className="flex items-center gap-3">
                    <Filter size={18} className="text-slate-500" />
                    <select
                        value={filterCourse}
                        onChange={(e) => setFilterCourse(e.target.value)}
                        className="p-2 px-3 rounded-md border border-slate-200 text-sm outline-none cursor-pointer focus:border-blue-500 transition-colors"
                    >
                        <option value="all">All Courses</option>
                        {courses.map(course => (
                            <option key={course.id} value={course.id}>{course.title}</option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Course Progress */}
            <div className="mb-8">
                <h2 className="text-xl font-semibold mb-4 flex items-center gap-2 text-slate-900">
                    <BookOpen size={20} />
                    Course Progress
                </h2>
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                    {courses.length === 0 ? (
                        <div className="p-10 text-center text-slate-400">
                            No courses enrolled
                        </div>
                    ) : (
                        <table className="w-full border-collapse">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-200">
                                    <th className="p-3 px-4 text-left text-xs font-semibold text-slate-700">Course</th>
                                    <th className="p-3 px-4 text-left text-xs font-semibold text-slate-700">Enrolled</th>
                                    <th className="p-3 px-4 text-left text-xs font-semibold text-slate-700">Progress</th>
                                    <th className="p-3 px-4 text-left text-xs font-semibold text-slate-700">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {courses.map((course) => (
                                    <tr key={course.id} className="border-b border-slate-200 last:border-0 hover:bg-slate-50 transition-colors">
                                        <td className="p-4">
                                            <div className="text-sm font-medium text-slate-900">{course.title}</div>
                                        </td>
                                        <td className="p-4 text-sm text-slate-500">
                                            {course.enrollment_date ? new Date(course.enrollment_date).toLocaleDateString() : '-'}
                                        </td>
                                        <td className="p-4">
                                            <div className="flex items-center gap-2">
                                                <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden max-w-[120px]">
                                                    <div
                                                        className={`h-full rounded-full transition-all duration-300 ${course.progress >= 100 ? 'bg-emerald-500' : 'bg-blue-500'}`}
                                                        style={{ width: `${Math.min(course.progress, 100)}%` }}
                                                    ></div>
                                                </div>
                                                <span className="text-sm font-semibold text-slate-700 min-w-[45px]">
                                                    {course.progress}%
                                                </span>
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            <span className={`px-3 py-1 rounded-full text-xs font-medium ${course.progress >= 100 ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
                                                }`}>
                                                {course.progress >= 100 ? 'Completed' : 'In Progress'}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>

            {/* Exam Attempts */}
            <div className="mb-8">
                <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
                    <h2 className="text-xl font-semibold flex items-center gap-2 text-slate-900 m-0">
                        <FileText size={20} />
                        Exam Attempts {filterCourse !== 'all' ? `(${filteredExamAttempts.length})` : `(${examAttempts.length})`}
                    </h2>
                    {selectedAttempts.size > 0 && (
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-slate-600">
                                {selectedAttempts.size} selected
                            </span>
                            <button
                                onClick={() => {
                                    setSelectedAttempts(new Set());
                                    setLastClickedIndex(null);
                                }}
                                className="px-2.5 py-1 text-xs text-slate-500 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors border-0 cursor-pointer"
                            >
                                Clear
                            </button>
                            <button
                                onClick={() => handleDeleteAttempts(Array.from(selectedAttempts))}
                                disabled={isDeletingAttempts}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer shadow-sm border-0"
                            >
                                <Trash2 size={13} />
                                {isDeletingAttempts ? 'Deleting...' : `Delete Selected (${selectedAttempts.size})`}
                            </button>
                        </div>
                    )}
                </div>
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                    {filteredExamAttempts.length === 0 ? (
                        <div className="p-10 text-center text-slate-400">
                            No exam attempts found
                        </div>
                    ) : (
                        <table className="w-full border-collapse">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-200">
                                    <th className="p-3 px-4 w-10 text-center">
                                        <input
                                            type="checkbox"
                                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer align-middle"
                                            checked={filteredExamAttempts.length > 0 && selectedAttempts.size === filteredExamAttempts.length}
                                            onChange={handleToggleSelectAll}
                                            title="Select all attempts"
                                        />
                                    </th>
                                    <th className="p-3 px-4 text-left text-xs font-semibold text-slate-700">Exam</th>
                                    <th className="p-3 px-4 text-left text-xs font-semibold text-slate-700">Course</th>
                                    <th className="p-3 px-4 text-left text-xs font-semibold text-slate-700">Score</th>
                                    <th className="p-3 px-4 text-left text-xs font-semibold text-slate-700">Date</th>
                                    <th className="p-3 px-4 text-left text-xs font-semibold text-slate-700">Status</th>
                                    <th className="p-3 px-4 text-center text-xs font-semibold text-slate-700">Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredExamAttempts.map((attempt, index) => (
                                    <tr key={attempt.id} className={`border-b border-slate-200 last:border-0 hover:bg-slate-50 transition-colors ${selectedAttempts.has(attempt.id) ? 'bg-blue-50/40' : ''}`}>
                                        <td className="p-4 text-center">
                                            <input
                                                type="checkbox"
                                                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer align-middle"
                                                checked={selectedAttempts.has(attempt.id)}
                                                onChange={() => {}}
                                                onClick={(e) => handleToggleAttempt(attempt.id, index, e)}
                                            />
                                        </td>
                                        <td className="p-4 text-sm font-medium text-slate-900">
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() => router.push(`/exams/result/${attempt.id}`)}
                                                    className="text-left font-medium text-blue-600 hover:text-blue-800 hover:underline bg-transparent border-0 p-0 cursor-pointer"
                                                    title="View detailed question-by-question review"
                                                >
                                                    {attempt.exams?.title || 'N/A'}
                                                </button>
                                                {attempt.answers?._meta?.is_offline && (
                                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                                                        Offline
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="p-4 text-sm text-slate-500">
                                            {attempt.resolvedCourseTitle || attempt.courses?.title || attempt.exams?.courses?.title || 'N/A'}
                                        </td>
                                        <td className="p-4">
                                            <div className={`text-base font-semibold ${attempt.percentage >= 50 ? 'text-emerald-500' : 'text-red-500'}`}>
                                                {attempt.percentage}%
                                            </div>
                                            <div className="text-xs text-slate-500">
                                                {attempt.score} / {attempt.totalMarks || attempt.total_marks || 0} marks • {attempt.correctAnswers}/{attempt.totalQuestions} correct
                                            </div>
                                        </td>
                                        <td className="p-4 text-sm text-slate-500">
                                            {attempt.attemptDate ? new Date(attempt.attemptDate).toLocaleDateString() : '-'}
                                        </td>
                                        <td className="p-4">
                                            <span className={`px-3 py-1 rounded-full text-xs font-medium ${attempt.percentage >= 50 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                                                }`}>
                                                {attempt.percentage >= 50 ? 'Passed' : 'Failed'}
                                            </span>
                                        </td>
                                        <td className="p-4 text-center">
                                            <div className="flex items-center justify-center gap-2">
                                                <button
                                                    onClick={() => router.push(`/exams/result/${attempt.id}`)}
                                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors border border-blue-200 cursor-pointer shadow-sm"
                                                    title="View detailed question-by-question review"
                                                >
                                                    <ExternalLink size={12} />
                                                    Review
                                                </button>
                                                <button
                                                    onClick={() => handleDeleteAttempts([attempt.id])}
                                                    disabled={isDeletingAttempts}
                                                    className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors border-0 bg-transparent cursor-pointer disabled:opacity-50"
                                                    title="Delete this attempt"
                                                >
                                                    <Trash2 size={15} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>

            {/* Video Progress */}
            <div className="mb-8">
                <h2 className="text-xl font-semibold mb-4 flex items-center gap-2 text-slate-900">
                    <PlayCircle size={20} />
                    Video Progress {filterCourse !== 'all' && `(${filteredVideoProgress.length})`}
                </h2>
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                    {filteredVideoProgress.length === 0 ? (
                        <div className="p-10 text-center text-slate-400">
                            No videos watched
                        </div>
                    ) : (
                        <table className="w-full border-collapse">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-200">
                                    <th className="p-3 px-4 text-left text-xs font-semibold text-slate-700">Video</th>
                                    <th className="p-3 px-4 text-left text-xs font-semibold text-slate-700">Course</th>
                                    <th className="p-3 px-4 text-left text-xs font-semibold text-slate-700">Progress</th>
                                    <th className="p-3 px-4 text-left text-xs font-semibold text-slate-700">Last Watched</th>
                                    <th className="p-3 px-4 text-left text-xs font-semibold text-slate-700">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredVideoProgress.map((video) => (
                                    <tr key={video.id} className="border-b border-slate-200 last:border-0 hover:bg-slate-50 transition-colors">
                                        <td className="p-4 text-sm font-medium text-slate-900">
                                            {video.content_title || 'N/A'}
                                        </td>
                                        <td className="p-4 text-sm text-slate-500">
                                            {video.chapter_contents?.chapters?.courses?.title || 'N/A'}
                                        </td>
                                        <td className="p-4">
                                            <div className="flex items-center gap-2">
                                                <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden max-w-[100px]">
                                                    <div
                                                        className={`h-full rounded-full transition-all duration-300 ${video.completed ? 'bg-emerald-500' : 'bg-blue-500'}`}
                                                        style={{ width: `${video.completion_percentage || 0}%` }}
                                                    ></div>
                                                </div>
                                                <span className="text-sm font-semibold text-slate-700 min-w-[45px]">
                                                    {video.completion_percentage || 0}%
                                                </span>
                                            </div>
                                        </td>
                                        <td className="p-4 text-sm text-slate-500">
                                            {video.updated_at ? new Date(video.updated_at).toLocaleDateString() : '-'}
                                        </td>
                                        <td className="p-4">
                                            <span className={`px-3 py-1 rounded-full text-xs font-medium ${video.completed ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                                                }`}>
                                                {video.completed ? 'Completed' : 'In Progress'}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>
            {/* Record Offline Attempt Modal */}
            <RecordOfflineAttemptModal
                isOpen={offlineModalOpen}
                initialMember={student}
                onClose={() => setOfflineModalOpen(false)}
                onSuccess={() => {
                    fetchStudentProgress();
                }}
            />
        </div>
    );
};

export default StudentProgressReport;
