'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter, useSearchParams, usePathname } from 'next/navigation';
import { 
    CheckCircle, XCircle, AlertTriangle, ArrowLeft, RotateCcw, Award, ChevronLeft, Bookmark, Flag, X,
    Printer, Share2, Copy, Check, Trash2, User, Edit, RefreshCw, ChevronDown, Lock, Sparkles
} from 'lucide-react';
import MathText from './MathText';
import ReviewPdfModal from './ReviewPdfModal';
import ExamAiAnalysisModal from './ExamAiAnalysisModal';
import SegmentedSemiCircleGauge from './SegmentedSemiCircleGauge';
import { supabase } from '../supabaseClient';
import { isNatQuestion, evaluateNatAnswer, formatNatAnswerDisplay } from '../utils/natEvaluator';
import { useAuth } from '../context/AuthContext';
import { useExams } from '../context/ExamContext';
import { orderExamItems } from '../lib/examQuestionOrder';
import { checkExamPlatformAccess } from '../lib/platformAccess';
import PlatformAccessDenied from './PlatformAccessDenied';

const ExamResults = ({ attemptId: propAttemptId, examId: propExamId }) => {
    const params = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const pathname = usePathname();
    const courseId = searchParams?.get('courseId');
    const attemptId = propAttemptId || searchParams?.get('attemptId');
    const id = propExamId || params?.id;
    const { user, role } = useAuth();

    const currentQuery = searchParams?.toString() ? `?${searchParams.toString()}` : '';
    const currentUrl = `${pathname}${currentQuery}`;
    const isStaffOrAdmin = role === 'admin' || role?.includes('admin') || role === 'instructor' || role === 'staff';
    const isAdmin = isStaffOrAdmin;

    const [loading, setLoading] = useState(true);
    const [platformAccessDenied, setPlatformAccessDenied] = useState(null);
    const [exam, setExam] = useState(null);
    const [resultData, setResultData] = useState(null);
    const [questions, setQuestions] = useState([]);
    const [filter, setFilter] = useState('all'); // all, correct, incorrect, unanswered
    const [bookmarks, setBookmarks] = useState(new Set());
    const [showReportModal, setShowReportModal] = useState(false);
    const [reportType, setReportType] = useState('flag');
    const [reportComment, setReportComment] = useState('');
    const [reporting, setReporting] = useState(false);
    const [reportingQuestionId, setReportingQuestionId] = useState(null);

    // Actions Dropdown & Modal States
    const [showActionsDropdown, setShowActionsDropdown] = useState(false);
    const [showPdfModal, setShowPdfModal] = useState(false);
    const [showAiModal, setShowAiModal] = useState(false);
    const [copiedLink, setCopiedLink] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [isRegrading, setIsRegrading] = useState(false);
    const [regradeNotice, setRegradeNotice] = useState(null);
    const [mcqZoom, setMcqZoom] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = parseInt(localStorage.getItem('exam_results_mcq_zoom') || '100', 10);
            if (!isNaN(saved) && saved >= 80 && saved <= 160) return saved;
        }
        return 100;
    });

    const updateMcqZoom = (next) => {
        const clamped = Math.min(160, Math.max(80, next));
        setMcqZoom(clamped);
        if (typeof window !== 'undefined') {
            localStorage.setItem('exam_results_mcq_zoom', String(clamped));
        }
    };

    // Disable copy/paste and right-click
    useEffect(() => {
        const handlePrevent = (e) => {
            e.preventDefault();
            return false;
        };

        document.addEventListener('contextmenu', handlePrevent);
        document.addEventListener('copy', handlePrevent);
        document.addEventListener('cut', handlePrevent);
        document.addEventListener('paste', handlePrevent);
        document.addEventListener('selectstart', handlePrevent);

        return () => {
            document.removeEventListener('contextmenu', handlePrevent);
            document.removeEventListener('copy', handlePrevent);
            document.removeEventListener('cut', handlePrevent);
            document.removeEventListener('paste', handlePrevent);
            document.removeEventListener('selectstart', handlePrevent);
        };
    }, []);

    const fetchResults = useCallback(async () => {
            try {
                let currentExamId = id;
                let currentAttempt = null;

                if (attemptId) {
                    // Admin Mode: Fetch specific attempt
                    const { data: attempt, error: attemptError } = await supabase
                        .from('exam_attempts')
                        .select('*, exams(*)')
                        .eq('id', attemptId)
                        .single();

                    if (attemptError) throw attemptError;
                    currentAttempt = attempt;
                    currentExamId = attempt.exam_id;

                    // If exam details are joined, use them, otherwise fetch
                    if (!attempt.exams) {
                        const { data: examData } = await supabase
                            .from('exams')
                            .select('*')
                            .eq('id', currentExamId)
                            .single();
                        currentAttempt.exams = examData;
                    }

                } else {
                    // Student Mode: Fetch Exam & Latest Attempt
                    const { data: examData } = await supabase
                        .from('exams')
                        .select('*')
                        .eq('id', id)
                        .single();

                    if (!examData) throw new Error("Exam not found");

                    const platformAccess = await checkExamPlatformAccess(supabase, id, examData.course_id);
                    if (!platformAccess.accessible) {
                        setPlatformAccessDenied(platformAccess);
                        setLoading(false);
                        return;
                    }

                    // Resolve member_id
                    const { data: memberData, error: memberError } = await supabase
                        .from('members')
                        .select('id')
                        .eq('auth_user_id', user.id)
                        .single();

                    if (memberError || !memberData) throw new Error("Student profile not found");
                    const memberId = memberData.id;

                    const { data: attempt, error: attemptError } = await supabase
                        .from('exam_attempts')
                        .select('*')
                        .eq('exam_id', id)
                        .eq('member_id', memberId) // Use member_id
                        .order('started_at', { ascending: false })
                        .limit(1)
                        .single();

                    if (attemptError) throw attemptError;
                    currentAttempt = attempt;
                    currentAttempt.exams = examData;
                }

                const exam = currentAttempt.exams;
                if (!exam) throw new Error("Exam details not found");
                setExam(exam);

                // Fetch Student Details (for Admin Mode or correct display)
                let studentName = 'Student';
                if (currentAttempt.member_id) {
                    const { data: memberData } = await supabase
                        .from('members')
                        .select('display_name, first_name, last_name, email, username')
                        .eq('id', currentAttempt.member_id)
                        .maybeSingle();

                    if (memberData) {
                        studentName = memberData.display_name ||
                            [memberData.first_name, memberData.last_name].filter(Boolean).join(' ') ||
                            memberData.username ||
                            memberData.email ||
                            'Student';
                    }
                } else if (currentAttempt.user_id) {
                    const { data: memberData } = await supabase
                        .from('members')
                        .select('display_name, first_name, last_name, email, username')
                        .eq('auth_user_id', currentAttempt.user_id)
                        .maybeSingle();

                    if (memberData) {
                        studentName = memberData.display_name ||
                            [memberData.first_name, memberData.last_name].filter(Boolean).join(' ') ||
                            memberData.username ||
                            memberData.email ||
                            'Student';
                    } else if (user?.id === currentAttempt.user_id) {
                        studentName = user?.user_metadata?.full_name || user?.email || 'Student';
                    }
                }

                // 3. Fetch Answers (ordered by id ASC to preserve submission order for legacy randomized mobile attempts)
                const { data: answersData, error: answersError } = await supabase
                    .from('exam_answers')
                    .select('*')
                    .eq('attempt_id', currentAttempt.id)
                    .order('id', { ascending: true });

                const answers = answersData || [];

                // 4. Fetch Questions with Options
                const { data: eqData, error: eqError } = await supabase
                    .from('exam_questions')
                    .select('*')
                    .eq('exam_id', currentExamId)
                    .order('order', { ascending: true })
                    .order('id', { ascending: true });

                if (eqError) throw eqError;

                let qData = [];
                if (eqData && eqData.length > 0) {
                    const questionIds = eqData.map(eq => eq.question_id).filter(Boolean);
                    if (questionIds.length > 0) {
                        const { data: questions, error: qError } = await supabase
                            .from('questions')
                            .select(`
                                id,
                                question_text,
                                question_type,
                                answer,
                                explanation,
                                subjects (name),
                                question_options (
                                    id,
                                    option_label,
                                    option_text,
                                    is_correct
                                )
                            `)
                            .in('id', questionIds);

                        if (qError) throw qError;

                        qData = eqData.map(eq => ({
                            ...eq,
                            questions: questions.find(q => q.id === eq.question_id)
                        }));
                    } else {
                        qData = eqData;
                    }
                } else {
                    // Fallback: If exam_questions has no records, derive question IDs from answers or attempt.answers
                    let questionIds = [];
                    if (answers && answers.length > 0) {
                        questionIds = answers.map(a => a.question_id).filter(Boolean);
                    } else if (currentAttempt.answers && typeof currentAttempt.answers === 'object') {
                        questionIds = Object.keys(currentAttempt.answers).map(Number).filter(Boolean);
                    }

                    if (questionIds.length > 0) {
                        const { data: questions, error: qError } = await supabase
                            .from('questions')
                            .select(`
                                id,
                                question_text,
                                question_type,
                                answer,
                                explanation,
                                subjects (name),
                                question_options (
                                    id,
                                    option_label,
                                    option_text,
                                    is_correct
                                )
                            `)
                            .in('id', questionIds);

                        if (qError) throw qError;

                        qData = questionIds.map((qId, idx) => ({
                            id: qId,
                            exam_id: currentExamId,
                            question_id: qId,
                            order: idx + 1,
                            marks: exam?.marks_per_question || 1,
                            questions: (questions || []).find(q => q.id === qId)
                        }));
                    }
                }

                // Restore exact question order shown during the attempt
                qData = orderExamItems(qData, {
                    questionOrder: currentAttempt.question_order,
                    answers,
                    randomizeQuestions: Boolean(exam?.randomize_questions),
                    getQuestionId: (item) => item?.question_id ?? item?.questions?.id
                });

                // Fetch Question Peer Stats
                let questionStats = {};
                let peerStatsMap = {};
                let peerTotalAttempts = 0;
                if (currentExamId) {
                    try {
                        const peerRes = await fetch(`/api/exams/${currentExamId}/peer-stats`);
                        if (peerRes.ok) {
                            const peerJson = await peerRes.json();
                            if (peerJson.success && peerJson.stats) {
                                peerStatsMap = peerJson.stats;
                                peerTotalAttempts = peerJson.totalAttempts || 0;
                                Object.keys(peerJson.stats).forEach(qId => {
                                    questionStats[qId] = peerJson.stats[qId].accuracyPct;
                                });
                            }
                        }
                    } catch (err) {
                        console.warn("Failed to fetch peer stats:", err);
                    }
                }

                // Process Data
                const processedQuestions = (qData || []).map(item => {
                    const q = item.questions;
                    if (!q) return null; // Skip if question data is missing

                    const answer = answers.find(a => a.question_id === q.id);
                    const isNat = isNatQuestion(q);

                    // Sort options by label
                    const sortedOptions = (q.question_options || []).sort((a, b) =>
                        (a.option_label || '').localeCompare(b.option_label || '')
                    );

                    const optionTexts = sortedOptions.map(opt => opt.option_text);
                    const correctIndex = sortedOptions.findIndex(opt => opt.is_correct);

                    const userOptionIndex = (answer && answer.selected_option_index !== null && answer.selected_option_index !== undefined)
                        ? answer.selected_option_index
                        : (currentAttempt.answers && currentAttempt.answers[q.id] !== undefined ? currentAttempt.answers[q.id] : null);

                    let status = 'unanswered';
                    if (userOptionIndex !== null && userOptionIndex !== undefined && String(userOptionIndex).trim() !== '') {
                        if (answer && answer.is_correct !== null && answer.is_correct !== undefined) {
                            status = answer.is_correct ? 'correct' : 'incorrect';
                        } else if (isNat) {
                            status = evaluateNatAnswer(userOptionIndex, q) ? 'correct' : 'incorrect';
                        } else {
                            status = userOptionIndex === correctIndex ? 'correct' : 'incorrect';
                        }
                    }

                    return {
                        id: item.id, // Use exam_question_id for reports/bookmarks
                        questionId: q.id, // Keep global id if needed
                        question: q.question_text,
                        question_type: q.question_type,
                        answer: q.answer,
                        isNat: isNat,
                        correctNatDisplay: isNat ? formatNatAnswerDisplay(q) : null,
                        explanation: q.explanation,
                        options: optionTexts,
                        correctOption: correctIndex,
                        userOption: userOptionIndex,
                        status: status,
                        marks: item.marks,
                        subject: q.subjects?.name,
                        percentageCorrect: questionStats[q.id],
                        peerStat: peerStatsMap[q.id] || null,
                        peerTotalAttempts: peerTotalAttempts
                    };
                }).filter(Boolean); // Remove nulls

                const totalMarks = currentAttempt.total_marks || exam.total_marks || null;
                const scoreVal = currentAttempt.score !== null && currentAttempt.score !== undefined ? currentAttempt.score : 0;
                const percentageVal = totalMarks ? ((scoreVal / totalMarks) * 100).toFixed(2) + '%' : 'N/A';

                setResultData({
                    attemptId: currentAttempt.id,
                    examId: currentAttempt.exam_id,
                    memberId: currentAttempt.member_id,
                    name: studentName,
                    takenOn: currentAttempt.started_at ? new Date(currentAttempt.started_at).toLocaleString('en-GB', {
                        day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
                    }) : 'N/A',
                    duration: `${exam.duration_minutes} mins`,
                    totalQuestions: processedQuestions.length,
                    marksPerQuestion: processedQuestions.length > 0 ? processedQuestions[0].marks : 0,
                    totalCorrect: processedQuestions.filter(q => q.status === 'correct').length,
                    totalWrong: processedQuestions.filter(q => q.status === 'incorrect').length,
                    score: scoreVal,
                    totalMarks: totalMarks,
                    percentage: percentageVal,
                    rank: "N/A",
                    gradingStatus: currentAttempt.status === 'completed' ? 'Completed' : 'Pending',
                    examTitle: exam.title,
                    showAnswers: exam.show_answers !== false
                });

                setQuestions(processedQuestions);

            } catch (error) {
                console.error("Error fetching results:", error);
                alert("Error loading results. Please check console.");
            } finally {
                setLoading(false);
            }
    }, [id, attemptId, user]);

    useEffect(() => {
        if ((user && id) || attemptId) {
            fetchResults();
        }
    }, [fetchResults, id, attemptId, user]);

    // Fetch Bookmarks
    useEffect(() => {
        const fetchBookmarks = async () => {
            if (!user || questions.length === 0) return;
            try {
                const qIds = questions.map(q => q.id);
                const { data, error } = await supabase
                    .from('question_bookmarks')
                    .select('question_id')
                    .eq('user_id', user.id)
                    .in('question_id', qIds);

                if (error) {
                    console.warn('Error fetching bookmarks:', error);
                    return;
                }

                if (data) {
                    setBookmarks(new Set(data.map(b => b.question_id)));
                }
            } catch (err) {
                console.error('Error in fetchBookmarks:', err);
            }
        };
        fetchBookmarks();
    }, [user, questions]);

    const toggleBookmark = async (questionId) => {
        const isBookmarked = bookmarks.has(questionId);

        setBookmarks(prev => {
            const newSet = new Set(prev);
            if (isBookmarked) newSet.delete(questionId);
            else newSet.add(questionId);
            return newSet;
        });

        try {
            if (isBookmarked) {
                await supabase
                    .from('question_bookmarks')
                    .delete()
                    .eq('user_id', user.id)
                    .eq('question_id', questionId);
            } else {
                // Check if already exists to avoid 409 Conflict
                const { data: existing } = await supabase
                    .from('question_bookmarks')
                    .select('id')
                    .eq('user_id', user.id)
                    .eq('question_id', questionId)
                    .maybeSingle();

                if (!existing) {
                    try {
                        const { error } = await supabase
                            .from('question_bookmarks')
                            .insert({ user_id: user.id, question_id: questionId });

                        // If error is 409 Conflict, ignore it (treat as success)
                        if (error && error.code !== '23505' && error.status !== 409) {
                            throw error;
                        }
                    } catch (insertError) {
                        // Double check for conflict in catch block just in case
                        if (insertError.code !== '23505' && insertError.status !== 409 && !insertError.message?.includes('Conflict')) {
                            throw insertError;
                        }
                    }
                }
            }
        } catch (err) {
            console.error('Error toggling bookmark:', err);
            setBookmarks(prev => {
                const newSet = new Set(prev);
                if (isBookmarked) newSet.add(questionId);
                else newSet.delete(questionId);
                return newSet;
            });
            alert('Failed to update bookmark.');
        }
    };

    const openReportModal = (qId) => {
        setReportingQuestionId(qId);
        setShowReportModal(true);
    };

    const handleReportSubmit = async () => {
        if (!reportComment.trim()) {
            alert('Please enter a comment.');
            return;
        }
        setReporting(true);
        try {
            const res = await fetch('/api/student/questions/report', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    questionId: reportingQuestionId,
                    reportType: reportType,
                    comment: reportComment,
                    memberId: user?.member_id || (typeof user?.id === 'number' ? user.id : undefined),
                    userId: user?.id,
                    email: user?.email
                })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to submit report');

            alert('Report submitted successfully! Our system will review and resolve it.');
            setShowReportModal(false);
            setReportComment('');
            setReportType('flag');
            setReportingQuestionId(null);
        } catch (err) {
            console.error('Error submitting report:', err);
            alert(`Error submitting report: ${err.message}`);
        } finally {
            setReporting(false);
        }
    };

    // Action Handlers
    const handlePrint = () => {
        setShowActionsDropdown(false);
        setFilter('all');
        setTimeout(() => {
            window.print();
        }, 150);
    };

    const handleShareWhatsApp = () => {
        setShowActionsDropdown(false);
        if (!resultData) return;
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        const reviewUrl = `${origin}/exams/result/${resultData.attemptId}`;

        const message = 
`📊 *Exam Result — Mahesh IES Academy*
👤 *Student:* ${resultData.name}
📝 *Exam:* ${resultData.examTitle}
🎯 *Score:* ${resultData.score} / ${resultData.totalMarks || 10} (${resultData.percentage})
✅ *Correct:* ${resultData.totalCorrect}
❌ *Incorrect:* ${resultData.totalWrong}
⏳ *Duration:* ${resultData.duration}

🔍 *Review Detailed Answers:*
${reviewUrl}`;

        const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
        window.open(whatsappUrl, '_blank');
    };

    const handleCopyLink = async () => {
        if (!resultData) return;
        try {
            const origin = typeof window !== 'undefined' ? window.location.origin : '';
            const reviewUrl = `${origin}/exams/result/${resultData.attemptId}`;
            await navigator.clipboard.writeText(reviewUrl);
            setCopiedLink(true);
            setTimeout(() => setCopiedLink(false), 2500);
            setShowActionsDropdown(false);
        } catch (err) {
            console.error('Failed to copy link:', err);
        }
    };

    const handleViewStudentProfile = () => {
        setShowActionsDropdown(false);
        if (resultData?.memberId) {
            router.push(`/members/${resultData.memberId}/progress`);
        } else {
            alert('Student profile ID not linked to this attempt.');
        }
    };

    const handleEditExam = () => {
        setShowActionsDropdown(false);
        if (resultData?.examId) {
            router.push(`/exams/edit/${resultData.examId}`);
        } else {
            router.push('/exams');
        }
    };

    const handleRegrade = async () => {
        if (!resultData?.attemptId || !resultData?.examId) return;
        setIsRegrading(true);
        setShowActionsDropdown(false);
        try {
            // 1. Fetch exam questions links & question options
            const { data: qLinks, error: linkErr } = await supabase
                .from('exam_questions')
                .select('question_id, marks')
                .eq('exam_id', resultData.examId);
            if (linkErr) throw linkErr;

            const questionIds = (qLinks || []).map(q => q.question_id);
            const marksMap = {};
            (qLinks || []).forEach(q => {
                marksMap[q.question_id] = q.marks || 1;
            });

            const optChunks = [];
            for (let i = 0; i < questionIds.length; i += 150) {
                optChunks.push(questionIds.slice(i, i + 150));
            }
            const optResults = await Promise.all(
                optChunks.map(async (chunkIds) => {
                    const { data, error: optErr } = await supabase
                        .from('question_options')
                        .select('question_id, option_label, is_correct')
                        .in('question_id', chunkIds)
                        .range(0, 999);
                    if (optErr) throw optErr;
                    return data || [];
                })
            );
            const optionsData = optResults.flat();

            // Group options by question_id and find correct index (alphabetically sorted by option_label)
            const correctIdxMap = {};
            const optionsByQ = {};
            (optionsData || []).forEach(opt => {
                if (!optionsByQ[opt.question_id]) optionsByQ[opt.question_id] = [];
                optionsByQ[opt.question_id].push(opt);
            });

            Object.keys(optionsByQ).forEach(qId => {
                const sorted = optionsByQ[qId].sort((a, b) => (a.option_label || '').localeCompare(b.option_label || ''));
                const cIdx = sorted.findIndex(o => o.is_correct);
                correctIdxMap[qId] = cIdx;
            });

            // 2. Fetch Exam Metadata for negative marks
            const { data: examMeta } = await supabase
                .from('exams')
                .select('negative_marking_enabled, negative_marks_per_question')
                .eq('id', resultData.examId)
                .single();

            const negativeEnabled = Boolean(examMeta?.negative_marking_enabled);
            const negativeMarks = Number(examMeta?.negative_marks_per_question) || 0;

            // 3. Fetch existing exam_answers
            const { data: existingAnswers, error: ansErr } = await supabase
                .from('exam_answers')
                .select('id, question_id, selected_option_index')
                .eq('attempt_id', resultData.attemptId);
            if (ansErr) throw ansErr;

            let newScore = 0;
            let updatePromises = [];

            (existingAnswers || []).forEach(ans => {
                const selIdx = ans.selected_option_index;
                const correctIdx = correctIdxMap[ans.question_id];
                const qMarks = marksMap[ans.question_id] || 1;
                const isAttempted = selIdx !== null && selIdx !== undefined;
                const isCorrect = isAttempted && selIdx === correctIdx;

                if (isAttempted) {
                    if (isCorrect) {
                        newScore += qMarks;
                    } else if (negativeEnabled) {
                        newScore -= negativeMarks;
                    }
                }

                // Update is_correct on exam_answers
                updatePromises.push(
                    supabase
                        .from('exam_answers')
                        .update({ is_correct: isCorrect })
                        .eq('id', ans.id)
                );
            });

            await Promise.all(updatePromises);

            newScore = Math.max(0, Math.round(newScore * 100) / 100);

            // 4. Update exam_attempts
            await supabase
                .from('exam_attempts')
                .update({ score: newScore })
                .eq('id', resultData.attemptId);

            // 5. Refetch results
            await fetchResults();

            setRegradeNotice(`Exam re-graded successfully! Updated score: ${newScore}`);
            setTimeout(() => setRegradeNotice(null), 4000);
        } catch (err) {
            console.error('Error during re-grading:', err);
            alert('Failed to re-grade attempt: ' + err.message);
        } finally {
            setIsRegrading(false);
        }
    };

    const handleConfirmDelete = async () => {
        if (!resultData?.attemptId) return;
        setIsDeleting(true);
        try {
            const { error: answersError } = await supabase
                .from('exam_answers')
                .delete()
                .eq('attempt_id', resultData.attemptId);
            if (answersError) console.error('Error deleting answers:', answersError);

            const { error: attemptError } = await supabase
                .from('exam_attempts')
                .delete()
                .eq('id', resultData.attemptId);
            if (attemptError) throw attemptError;

            setShowDeleteModal(false);
            if (resultData.memberId) {
                router.push(`/members/${resultData.memberId}/progress`);
            } else {
                router.push('/exams');
            }
        } catch (err) {
            console.error('Error deleting attempt:', err);
            alert('Failed to delete attempt: ' + err.message);
            setIsDeleting(false);
        }
    };

    const filteredQuestions = questions.filter(q => {
        if (filter === 'all') return true;
        return q.status === filter;
    });

    if (loading) return <div className="p-5 text-center">Loading Results...</div>;
    if (platformAccessDenied) {
        return (
            <PlatformAccessDenied
                courseTitle={platformAccessDenied.courseTitle}
                onBack={() => router.push(courseId ? `/student/course/${courseId}` : '/student/exams')}
            />
        );
    }
    if (!resultData) return <div className="p-5 text-center">No results found.</div>;

    return (
        <div className="font-sans bg-gray-50 select-none pb-12">
            <style>{`
                @media print {
                    .no-print {
                        display: none !important;
                    }
                    body, html {
                        background-color: #ffffff !important;
                    }
                    .print-break-inside-avoid {
                        break-inside: avoid;
                        page-break-inside: avoid;
                    }
                }
            `}</style>

            <div className="flex justify-between items-center gap-2 w-full mb-4 no-print">
                <button
                    onClick={() => {
                        if (typeof window !== 'undefined' && window.history.length > 1) {
                            router.back();
                        } else if (courseId) {
                            router.push(`/student/course/${courseId}`);
                        } else if (user?.role === 'admin') {
                            router.push('/exams');
                        } else {
                            router.push('/student/dashboard');
                        }
                    }}
                    className="px-4 py-2 bg-blue-600 text-white border-none rounded-lg font-semibold cursor-pointer flex items-center justify-center gap-1.5 transition-colors hover:bg-blue-700 text-sm shadow-sm"
                >
                    <ChevronLeft size={16} /> Back
                </button>

                <button
                    onClick={() => setShowAiModal(true)}
                    className="px-4 py-2 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-sm font-semibold flex items-center gap-1.5 border-none cursor-pointer shadow-sm transition-all"
                >
                    <Sparkles size={16} />
                    <span>Analyze with AI</span>
                </button>
            </div>

            {regradeNotice && (
                <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg flex items-center gap-2 text-sm font-medium shadow-sm no-print">
                    <CheckCircle size={18} className="text-emerald-600 shrink-0" />
                    <span>{regradeNotice}</span>
                </div>
            )}

            <div className="flex justify-between items-center mb-5">
                <h1 className="text-2xl text-gray-800 m-0 font-bold">{resultData.examTitle}</h1>
                
                {/* Actions Dropdown */}
                {isStaffOrAdmin && (
                <div className="relative inline-block text-left no-print">
                    <button
                        onClick={() => setShowActionsDropdown(!showActionsDropdown)}
                        className="px-3.5 py-1.5 border border-gray-300 rounded-lg bg-white cursor-pointer hover:bg-gray-50 text-sm font-medium text-gray-700 flex items-center gap-1.5 shadow-sm transition-colors"
                    >
                        <span>Actions</span>
                        <ChevronDown size={14} className={`transition-transform duration-200 ${showActionsDropdown ? 'rotate-180' : ''}`} />
                    </button>

                    {showActionsDropdown && (
                        <>
                            <div
                                className="fixed inset-0 z-20 cursor-default"
                                onClick={() => setShowActionsDropdown(false)}
                            />

                            <div className="absolute right-0 mt-2 w-64 bg-white rounded-xl shadow-xl border border-gray-100 py-1.5 z-30 animate-in fade-in zoom-in-95 duration-100">
                                <div className="px-3 py-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                                    Export & Share
                                </div>

                                {(isStaffOrAdmin || exam?.show_answers !== false) && (
                                    <button
                                        onClick={() => {
                                            setShowActionsDropdown(false);
                                            setShowPdfModal(true);
                                        }}
                                        className="w-full text-left px-3.5 py-2 text-xs text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                                    >
                                        <Printer size={15} className="text-gray-500" />
                                        <div>
                                            <div className="font-semibold text-gray-800">Get Review PDF</div>
                                            <div className="text-[10px] text-gray-400">Customizable questions & answers PDF</div>
                                        </div>
                                    </button>
                                )}

                                <button
                                    onClick={handleShareWhatsApp}
                                    className="w-full text-left px-3.5 py-2 text-xs text-gray-700 hover:bg-emerald-50 hover:text-emerald-800 flex items-center gap-2.5 transition-colors group cursor-pointer"
                                >
                                    <Share2 size={15} className="text-emerald-600" />
                                    <div>
                                        <div className="font-semibold text-emerald-700">Share via WhatsApp</div>
                                        <div className="text-[10px] text-gray-400">Send report card to student/parent</div>
                                    </div>
                                </button>

                                <button
                                    onClick={handleCopyLink}
                                    className="w-full text-left px-3.5 py-2 text-xs text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                                >
                                    {copiedLink ? <Check size={15} className="text-green-600" /> : <Copy size={15} className="text-gray-500" />}
                                    <div>
                                        <div className="font-semibold text-gray-800">{copiedLink ? 'Link Copied!' : 'Copy Review Link'}</div>
                                        <div className="text-[10px] text-gray-400">Direct URL to this attempt</div>
                                    </div>
                                </button>

                                <div className="border-t border-gray-100 my-1" />
                                <div className="px-3 py-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                                    Student & Exam
                                </div>

                                {resultData.memberId && (
                                    <button
                                        onClick={handleViewStudentProfile}
                                        className="w-full text-left px-3.5 py-2 text-xs text-gray-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2.5 transition-colors cursor-pointer"
                                    >
                                        <User size={15} className="text-blue-600" />
                                        <div>
                                            <div className="font-semibold text-gray-800">View Student Progress</div>
                                            <div className="text-[10px] text-gray-400">{resultData.name}’s all tests & lessons</div>
                                        </div>
                                    </button>
                                )}

                                <button
                                    onClick={handleEditExam}
                                    className="w-full text-left px-3.5 py-2 text-xs text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                                >
                                    <Edit size={15} className="text-gray-500" />
                                    <div>
                                        <div className="font-semibold text-gray-800">Edit This Exam</div>
                                        <div className="text-[10px] text-gray-400">Update questions or answer keys</div>
                                    </div>
                                </button>

                                <div className="border-t border-gray-100 my-1" />
                                <div className="px-3 py-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                                    Evaluation & Retake
                                </div>

                                <button
                                    onClick={handleRegrade}
                                    disabled={isRegrading}
                                    className="w-full text-left px-3.5 py-2 text-xs text-gray-700 hover:bg-amber-50 hover:text-amber-800 flex items-center gap-2.5 transition-colors disabled:opacity-50 cursor-pointer"
                                >
                                    <RefreshCw size={15} className={`text-amber-600 ${isRegrading ? 'animate-spin' : ''}`} />
                                    <div>
                                        <div className="font-semibold text-amber-700">{isRegrading ? 'Re-calculating...' : 'Re-grade Score'}</div>
                                        <div className="text-[10px] text-gray-400">Recompute with updated answer keys</div>
                                    </div>
                                </button>

                                <button
                                    onClick={() => {
                                        setShowActionsDropdown(false);
                                        setShowDeleteModal(true);
                                    }}
                                    className="w-full text-left px-3.5 py-2 text-xs text-red-600 hover:bg-red-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                                >
                                    <Trash2 size={15} className="text-red-500" />
                                    <div>
                                        <div className="font-semibold">Delete Attempt</div>
                                        <div className="text-[10px] text-red-400">Reset retake for this student</div>
                                    </div>
                                </button>
                            </div>
                        </>
                    )}
                </div>
                )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-5 items-stretch">
                <div className="lg:col-span-7 bg-white border border-gray-200 rounded-xl p-0 overflow-hidden">
                    <table className="w-full border-collapse">
                    <tbody>
                        <tr className="border-b border-gray-100">
                            <td className="text-left px-4 py-3 text-gray-800 font-bold w-2/5 text-sm">Name</td>
                            <td className="text-left px-4 py-3 text-blue-600 font-medium text-sm">{resultData.name}</td>
                        </tr>
                        <tr className="border-b border-gray-100">
                            <td className="text-left px-4 py-3 text-gray-800 font-bold w-2/5 text-sm">Taken On</td>
                            <td className="text-left px-4 py-3 text-gray-600 text-sm">{resultData.takenOn}</td>
                        </tr>
                        <tr className="border-b border-gray-100">
                            <td className="text-left px-4 py-3 text-gray-800 font-bold w-2/5 text-sm">Total Duration</td>
                            <td className="text-left px-4 py-3 text-gray-600 text-sm">{resultData.duration}</td>
                        </tr>
                        <tr className="border-b border-gray-100">
                            <td className="text-left px-4 py-3 text-gray-800 font-bold w-2/5 text-sm">Total Questions</td>
                            <td className="text-left px-4 py-3 text-gray-600 text-sm">{resultData.totalQuestions}</td>
                        </tr>
                        <tr className="border-b border-gray-100">
                            <td className="text-left px-4 py-3 text-gray-800 font-bold w-2/5 text-sm">Marks Per Question</td>
                            <td className="text-left px-4 py-3 text-gray-600 text-sm">{resultData.marksPerQuestion}</td>
                        </tr>
                        <tr className="border-b border-gray-100">
                            <td className="text-left px-4 py-3 text-gray-800 font-bold w-2/5 text-sm">Total Correct Answers</td>
                            <td className="text-left px-4 py-3 text-gray-600 text-sm">{resultData.totalCorrect}</td>
                        </tr>
                        <tr className="border-b border-gray-100">
                            <td className="text-left px-4 py-3 text-gray-800 font-bold w-2/5 text-sm">Total Wrong Answers</td>
                            <td className="text-left px-4 py-3 text-gray-600 text-sm">{resultData.totalWrong}</td>
                        </tr>
                        <tr className="border-b border-gray-100">
                            <td className="text-left px-4 py-3 text-gray-800 font-bold w-2/5 text-sm">Score</td>
                            <td className="text-left px-4 py-3 text-gray-600 text-sm flex items-center gap-2">
                                <span className="font-bold text-gray-900">{resultData.score}</span>
                                {resultData.totalMarks ? <span className="text-gray-500">/ {resultData.totalMarks}</span> : ''}
                                {resultData.percentage !== 'N/A' && (
                                    <span className="px-2 py-0.5 rounded text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                        {resultData.percentage}
                                    </span>
                                )}
                            </td>
                        </tr>
                        <tr className="border-b border-gray-100">
                            <td className="text-left px-4 py-3 text-gray-800 font-bold w-2/5 text-sm">Rank</td>
                            <td className="text-left px-4 py-3 text-gray-600 text-sm">{resultData.rank}</td>
                        </tr>
                        <tr>
                            <td className="text-left px-4 py-3 text-gray-800 font-bold w-2/5 text-sm">Grading Status</td>
                            <td className="text-left px-4 py-3 text-gray-600 text-sm flex items-center gap-2">
                                <CheckCircle size={20} className="text-green-500" /> {resultData.gradingStatus}
                            </td>
                        </tr>
                        </tbody>
                    </table>
                </div>

                <div className="lg:col-span-5 no-print">
                    <SegmentedSemiCircleGauge
                        totalQuestions={resultData.totalQuestions}
                        totalCorrect={resultData.totalCorrect}
                        totalWrong={resultData.totalWrong}
                        score={resultData.score}
                        totalMarks={resultData.totalMarks}
                        percentage={resultData.percentage}
                        activeFilter={filter}
                        onSelectFilter={setFilter}
                    />
                </div>
            </div>

            {!isStaffOrAdmin && exam?.show_answers === false ? (
                <div className="bg-white rounded-xl border border-amber-200 p-8 text-center my-6 shadow-sm no-print">
                    <div className="w-14 h-14 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-3 border border-amber-200">
                        <Lock size={26} />
                    </div>
                    <h3 className="text-lg font-bold text-slate-800 mb-1">Answers and Solutions Hidden</h3>
                    <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
                        The administrator has disabled viewing questions, correct answers, and detailed solutions for this exam.
                    </p>
                </div>
            ) : (
                <>
                    <div className="flex gap-2 mb-5 justify-between items-center flex-wrap no-print">
                {exam?.allow_mistake_practice !== false && resultData.totalWrong > 0 && (
                    <button
                        onClick={() => {
                            const mistakeIds = questions.filter(q => q.status === 'incorrect').map(q => q.id);
                            router.push(`/exams/${exam?.id || resultData?.examId || id}/take?mode=mistakes&mistakeIds=${mistakeIds.join(',')}`);
                        }}
                        className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
                    >
                        <span>🎯 Re-Attempt Mistakes ({resultData.totalWrong})</span>
                    </button>
                )}
                <div className="flex gap-2 ml-auto flex-wrap items-center">
                    <div className="inline-flex items-center border border-gray-300 rounded bg-white overflow-hidden mr-1" title="Zoom MCQs">
                        <button
                            type="button"
                            onClick={() => updateMcqZoom(mcqZoom - 10)}
                            disabled={mcqZoom <= 80}
                            className="px-2 py-1.5 text-xs font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
                            title="Zoom Out"
                        >
                            A-
                        </button>
                        <button
                            type="button"
                            onClick={() => updateMcqZoom(100)}
                            className="px-2 py-1.5 text-[11px] font-semibold text-gray-600 border-x border-gray-200 hover:bg-gray-100 cursor-pointer min-w-[44px]"
                            title="Reset Zoom"
                        >
                            {mcqZoom}%
                        </button>
                        <button
                            type="button"
                            onClick={() => updateMcqZoom(mcqZoom + 10)}
                            disabled={mcqZoom >= 160}
                            className="px-2 py-1.5 text-xs font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
                            title="Zoom In"
                        >
                            A+
                        </button>
                    </div>
                    <button
                        className={`px-3 py-1.5 border rounded text-xs cursor-pointer flex items-center gap-1.5 transition-colors
                            ${filter === 'all'
                                ? 'bg-gray-300 border-gray-400 text-gray-900 font-medium'
                                : 'bg-gray-100 border-gray-300 text-gray-700 hover:bg-gray-200'}`}
                        onClick={() => setFilter('all')}
                    >
                        All
                    </button>
                <button
                    className={`px-3 py-1.5 border rounded text-xs cursor-pointer flex items-center gap-1.5 transition-colors
                        ${filter === 'incorrect'
                            ? 'bg-gray-300 border-gray-400 text-gray-900 font-medium'
                            : 'bg-gray-100 border-gray-300 text-gray-700 hover:bg-gray-200'}`}
                    onClick={() => setFilter('incorrect')}
                >
                    <span className="bg-red-500 text-white rounded-full w-4 h-4 flex items-center justify-center text-[10px]">{resultData.totalWrong}</span> Incorrect
                </button>
                <button
                    className={`px-3 py-1.5 border rounded text-xs cursor-pointer flex items-center gap-1.5 transition-colors
                        ${filter === 'unanswered'
                            ? 'bg-gray-300 border-gray-400 text-gray-900 font-medium'
                            : 'bg-gray-100 border-gray-300 text-gray-700 hover:bg-gray-200'}`}
                    onClick={() => setFilter('unanswered')}
                >
                    <span className="bg-orange-500 text-white rounded-full w-4 h-4 flex items-center justify-center text-[10px]">{resultData.totalQuestions - resultData.totalCorrect - resultData.totalWrong}</span> Unanswered
                </button>
                <button
                    className={`px-3 py-1.5 border rounded text-xs cursor-pointer flex items-center gap-1.5 transition-colors
                        ${filter === 'correct'
                            ? 'bg-gray-300 border-gray-400 text-gray-900 font-medium'
                            : 'bg-gray-100 border-gray-300 text-gray-700 hover:bg-gray-200'}`}
                    onClick={() => setFilter('correct')}
                >
                    <span className="bg-green-500 text-white rounded-full w-4 h-4 flex items-center justify-center text-[10px]">{resultData.totalCorrect}</span> Correct
                </button>
                </div>
            </div>

            <div style={mcqZoom !== 100 ? { zoom: mcqZoom / 100 } : undefined}>
                {filteredQuestions.map((q, idx) => (
                    <div key={q.id} className="bg-white p-5 border border-gray-200 rounded mb-4 shadow-sm">
                        <div className="flex justify-between items-start mb-3">
                            <div className="text-sm text-gray-800 leading-relaxed flex-1 mr-4">
                                <div className="flex flex-wrap items-center gap-2 mb-1.5 font-normal">
                                    <span className="text-xs font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                                        #{idx + 1}
                                    </span>
                                    {q.questionId && (
                                        isAdmin ? (
                                            <a
                                                href={`/questions/edit/${q.questionId}?returnUrl=${encodeURIComponent(currentUrl)}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-slate-100 text-slate-700 hover:text-blue-600 hover:bg-blue-50 border border-slate-200 hover:border-blue-200 transition-colors"
                                                title="Click to edit Question in new tab"
                                            >
                                                ID: #{q.questionId}
                                            </a>
                                        ) : (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                                ID: #{q.questionId}
                                            </span>
                                        )
                                    )}
                                </div>
                                <div className="font-bold">
                                    <MathText formatQuestion>{q.question}</MathText>
                                </div>
                                {q.peerStat && q.peerTotalAttempts > 0 && (
                                    <div className="flex flex-wrap items-center gap-2 mt-2 font-normal">
                                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${
                                            q.peerStat.accuracyPct >= 70
                                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                : q.peerStat.accuracyPct < 45
                                                    ? 'bg-purple-50 text-purple-700 border-purple-200'
                                                    : 'bg-blue-50 text-blue-700 border-blue-200'
                                        }`}>
                                            🎯 {q.peerStat.accuracyPct}% Peer Accuracy
                                        </span>
                                        {q.status === 'incorrect' && q.peerStat.accuracyPct >= 70 && (
                                            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-300">
                                                ⚠️ Silly Mistake Alert
                                            </span>
                                        )}
                                        {q.status === 'correct' && q.peerStat.accuracyPct < 45 && (
                                            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200">
                                                🏆 Rank Decider
                                            </span>
                                        )}
                                        {q.status === 'unanswered' && q.peerStat.accuracyPct >= 75 && (
                                            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-sky-800 border border-sky-200">
                                                💡 Missed Easy Q
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0 no-print">
                                {isAdmin && q.questionId && (
                                    <a
                                        href={`/questions/edit/${q.questionId}?returnUrl=${encodeURIComponent(currentUrl)}`}
                                        onClick={(e) => {
                                            if (e.ctrlKey || e.metaKey || e.button === 1) return;
                                            e.preventDefault();
                                            router.push(`/questions/edit/${q.questionId}?returnUrl=${encodeURIComponent(currentUrl)}`);
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-blue-600 hover:text-blue-700 font-medium bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors cursor-pointer"
                                        title="Edit Question (Ctrl+Click to open in new tab)"
                                    >
                                        <Edit size={13} />
                                        <span>Edit</span>
                                    </a>
                                )}
                                <button
                                    onClick={() => toggleBookmark(q.questionId)}
                                    className="bg-transparent border-none cursor-pointer p-1 rounded hover:bg-gray-100 transition-colors"
                                    title={bookmarks.has(q.questionId) ? "Remove Bookmark" : "Bookmark Question"}
                                >
                                    <Bookmark
                                        size={20}
                                        fill={bookmarks.has(q.questionId) ? "#FFD700" : "none"}
                                        color={bookmarks.has(q.questionId) ? "#FFD700" : "#ccc"}
                                    />
                                </button>
                                <button
                                    onClick={() => openReportModal(q.questionId)}
                                    className="bg-transparent border-none cursor-pointer text-red-400 hover:text-red-500 p-1 rounded hover:bg-gray-100 transition-colors"
                                    title="Report"
                                >
                                    <Flag size={18} />
                                </button>
                            </div>
                        </div>

                        {q.isNat ? (
                            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3 mb-3">
                                <div className="flex items-center justify-between">
                                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-purple-100 text-purple-800 border border-purple-200">
                                        Numerical Answer Type (NAT)
                                    </span>
                                    <span className="text-[11px] text-slate-500 font-medium">
                                        No Negative Marks
                                    </span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                                    <div className={`p-3 rounded-lg border ${
                                        q.status === 'correct'
                                            ? 'bg-green-50 border-green-300 text-green-900'
                                            : q.status === 'incorrect'
                                            ? 'bg-red-50 border-red-300 text-red-900'
                                            : 'bg-white border-slate-200 text-slate-700'
                                    }`}>
                                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                                            Your Answer
                                        </div>
                                        <div className="text-base font-bold font-mono">
                                            {q.userOption !== null && q.userOption !== undefined && String(q.userOption).trim() !== ''
                                                ? String(q.userOption)
                                                : <span className="text-slate-400 font-normal italic text-sm">Not Attempted</span>}
                                        </div>
                                    </div>
                                    <div className="p-3 rounded-lg border bg-emerald-50 border-emerald-300 text-emerald-900">
                                        <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 mb-1">
                                            Accepted Answer / Range
                                        </div>
                                        <div className="text-base font-bold font-mono">
                                            {q.correctNatDisplay || formatNatAnswerDisplay(q)}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="list-none p-0 m-0">
                                {q.options && q.options.map((opt, i) => {
                                    const isSelected = q.userOption === i;
                                    const isCorrect = q.correctOption === i;
                                    const optPct = (q.peerStat && q.peerStat.breakdown) ? q.peerStat.breakdown[i] : null;

                                    let itemClasses = "relative overflow-hidden px-3 py-2 mb-2 rounded text-[13px] flex items-center gap-2 border transition-all ";

                                    if (isSelected && isCorrect) {
                                        itemClasses += "bg-green-50 border-green-200 text-green-800";
                                    } else if (isSelected && !isCorrect) {
                                        itemClasses += "bg-red-50 border-red-200 text-red-800";
                                    } else if (isCorrect) {
                                        itemClasses += "bg-green-50 border-green-200 text-green-800 opacity-90";
                                    } else {
                                        itemClasses += "bg-white border-gray-200 hover:bg-gray-50";
                                    }

                                    return (
                                        <div key={i} className={itemClasses}>
                                            {/* Percentage fill bar */}
                                            {optPct !== null && optPct > 0 && (
                                                <div
                                                    className="absolute left-0 top-0 bottom-0 pointer-events-none rounded transition-all"
                                                    style={{
                                                        width: `${Math.min(100, Math.max(0, optPct))}%`,
                                                        backgroundColor: isCorrect ? '#10b981' : isSelected ? '#ef4444' : '#64748b',
                                                        opacity: isCorrect ? 0.16 : isSelected ? 0.14 : 0.08
                                                    }}
                                                />
                                            )}

                                            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-colors z-10 shrink-0
                                                ${isSelected
                                                    ? (isCorrect ? 'bg-green-500 text-white' : 'bg-red-500 text-white')
                                                    : 'bg-gray-200 text-gray-600'
                                                }`}
                                            >
                                                {String.fromCharCode(97 + i)}
                                            </span>
                                            <span className={`z-10 flex-1 ${isSelected ? 'font-bold' : ''}`}>
                                                <MathText>{opt}</MathText>
                                            </span>
                                            {isSelected && <span className={`text-[10px] ml-auto font-medium z-10 shrink-0 ${isCorrect ? 'text-green-600' : 'text-red-600'}`}>(Your Answer)</span>}
                                            {!isSelected && isCorrect && <span className="text-[10px] ml-auto text-green-600 font-medium z-10 shrink-0">(Correct Answer)</span>}

                                            {optPct !== null && (
                                                <span className="text-[11px] font-semibold text-gray-500 ml-2 z-10 shrink-0 bg-white/70 px-1.5 py-0.5 rounded border border-gray-200/60">
                                                    Peers: <strong className={isCorrect ? 'text-green-700' : isSelected ? 'text-red-700' : 'text-gray-700'}>{optPct}%</strong>
                                                </span>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {/* Subject Info */}
                        {
                            q.subject && (
                                <div className="mt-3 text-[13px] text-gray-600">
                                    <strong>Subject:</strong> {q.subject}
                                </div>
                            )
                        }

                        {/* Explanation */}
                        {
                            q.explanation && (
                                <div className="mt-4 p-3 bg-blue-50 border-l-4 border-blue-500 rounded-r">
                                    <div className="text-xs font-bold text-blue-700 mb-1">
                                        Explanation:
                                    </div>
                                    <div className="text-[13px] text-gray-800 leading-relaxed">
                                        <MathText>{q.explanation}</MathText>
                                    </div>
                                </div>
                            )
                        }

                        {/* Cohort Performance Card */}
                        {q.peerStat && q.peerTotalAttempts > 0 && (
                            <div className="mt-4 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                                <div className="flex items-center justify-between mb-1.5">
                                    <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                                        👥 Cohort Performance ({q.peerStat.totalAttempts} students attempted)
                                    </span>
                                    <span className="font-bold text-slate-800">
                                        {q.peerStat.accuracyPct}% got it right
                                    </span>
                                </div>
                                <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden flex mb-2">
                                    <div
                                        className={`h-full rounded-full ${
                                            q.peerStat.accuracyPct >= 70 ? 'bg-emerald-500' : q.peerStat.accuracyPct < 45 ? 'bg-purple-500' : 'bg-blue-500'
                                        }`}
                                        style={{ width: `${Math.min(100, Math.max(0, q.peerStat.accuracyPct))}%` }}
                                    />
                                </div>
                                <p className="m-0 text-slate-600 font-medium leading-relaxed">
                                    {q.status === 'incorrect' && q.peerStat.accuracyPct >= 70
                                        ? '⚠️ Silly Mistake Alert: Over ' + Math.round(q.peerStat.accuracyPct) + '% of students answered this correctly. Review this question to secure high-accuracy marks.'
                                        : q.status === 'correct' && q.peerStat.accuracyPct < 45
                                        ? '🏆 Rank Decider: Only ' + Math.round(q.peerStat.accuracyPct) + '% of students got this right! Your correct answer gives you a strong competitive advantage.'
                                        : q.status === 'unanswered' && q.peerStat.accuracyPct >= 75
                                        ? '💡 Missed Opportunity: ' + Math.round(q.peerStat.accuracyPct) + '% of peers solved this easily. Try not to leave easy scoring questions unattempted.'
                                        : q.status === 'correct'
                                        ? '✅ Solid Job: You solved this correctly alongside ' + Math.round(q.peerStat.accuracyPct) + '% of students.'
                                        : '📖 Cohort Difficulty: ' + (100 - Math.round(q.peerStat.accuracyPct)) + '% of students found this question tricky or missed it.'}
                                </p>
                            </div>
                        )}
                    </div>
                ))
                }
            </div>
            </>
            )}

            {/* Delete Attempt Modal */}
            {showDeleteModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999] no-print">
                    <div className="bg-white p-6 rounded-xl w-[420px] shadow-2xl relative font-sans">
                        <div className="flex items-center gap-3 text-red-600 mb-3">
                            <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                                <Trash2 size={20} />
                            </div>
                            <div>
                                <h3 className="m-0 text-base font-bold text-gray-900">Delete Exam Attempt?</h3>
                                <p className="text-xs text-gray-500 m-0">Attempt #{resultData.attemptId}</p>
                            </div>
                        </div>

                        <p className="text-sm text-gray-600 mb-5 leading-relaxed">
                            Are you sure you want to delete this attempt for <strong>{resultData.name}</strong>? All submitted answers and marks will be permanently removed, resetting the student&apos;s attempt quota for this exam.
                        </p>

                        <div className="flex gap-2.5 justify-end">
                            <button
                                onClick={() => setShowDeleteModal(false)}
                                disabled={isDeleting}
                                className="px-4 py-2 border border-gray-300 rounded-lg bg-white text-gray-700 font-medium text-sm hover:bg-gray-50 transition-colors cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleConfirmDelete}
                                disabled={isDeleting}
                                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold text-sm transition-colors flex items-center gap-2 shadow-sm disabled:opacity-60 cursor-pointer"
                            >
                                {isDeleting ? <RefreshCw className="animate-spin" size={15} /> : <Trash2 size={15} />}
                                {isDeleting ? 'Deleting...' : 'Delete Attempt'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Get Review PDF Modal (Testpress-style) */}
            <ReviewPdfModal
                isOpen={showPdfModal}
                onClose={() => setShowPdfModal(false)}
                attemptId={resultData?.attemptId || attemptId}
                examTitle={resultData?.examTitle}
                studentName={resultData?.name}
                counts={{
                    correct: resultData?.totalCorrect || 0,
                    incorrect: resultData?.totalWrong || 0,
                    unanswered: Math.max(0, (resultData?.totalQuestions || 0) - (resultData?.totalCorrect || 0) - (resultData?.totalWrong || 0)),
                    total: resultData?.totalQuestions || 0
                }}
            />

            <ExamAiAnalysisModal
                isOpen={showAiModal}
                onClose={() => setShowAiModal(false)}
                attemptId={resultData?.attemptId || attemptId}
                examId={id}
                examTitle={resultData?.examTitle}
            />

            {/* Report Modal */}
            {
                showReportModal && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999]">
                        <div className="bg-white p-6 rounded-lg w-[400px] shadow-lg relative font-sans">
                            <button
                                onClick={() => setShowReportModal(false)}
                                className="absolute top-3 right-3 bg-transparent border-none cursor-pointer text-gray-500 hover:text-gray-700"
                            >
                                <X size={20} />
                            </button>

                            <h3 className="m-0 mb-4 text-lg text-gray-800 font-bold">Report Issue</h3>

                            <div className="mb-4">
                                <label className="block mb-2 text-sm font-bold text-gray-700">Issue Type</label>
                                <select
                                    value={reportType}
                                    onChange={(e) => setReportType(e.target.value)}
                                    className="w-full p-2 rounded border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                >
                                    <option value="flag">Flag Content (Inappropriate/Irrelevant)</option>
                                    <option value="error">Question Error (Wrong answer/Typo)</option>
                                    <option value="feedback">General Feedback</option>
                                </select>
                            </div>

                            <div className="mb-5">
                                <label className="block mb-2 text-sm font-bold text-gray-700">Details</label>
                                <textarea
                                    value={reportComment}
                                    onChange={(e) => setReportComment(e.target.value)}
                                    placeholder="Describe the issue..."
                                    className="w-full p-2 rounded border border-gray-300 min-h-[80px] resize-y focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>

                            <div className="flex gap-3 justify-end">
                                <button
                                    onClick={() => setShowReportModal(false)}
                                    className="px-4 py-2 border border-gray-300 rounded bg-white cursor-pointer hover:bg-gray-50 text-gray-700 font-medium text-sm transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleReportSubmit}
                                    disabled={reporting}
                                    className={`px-4 py-2 border-none rounded bg-red-500 text-white cursor-pointer font-bold text-sm hover:bg-red-600 transition-colors ${reporting ? 'opacity-70 cursor-not-allowed' : ''}`}
                                >
                                    {reporting ? 'Submitting...' : 'Submit Report'}
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }
        </div >
    );
};

export default ExamResults;
