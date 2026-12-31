'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '../supabaseClient';
import { useAuth } from '../context/AuthContext';
import { useExams } from '../context/ExamContext';
import { getQuestionBookmarkIds, toggleQuestionBookmark } from '../app/actions/bookmark';
import MathText from './MathText';
import MobileExamUI from './MobileExamUI';
import {
    Clock,
    AlertCircle,
    FileText,
    ChevronLeft,
    ChevronRight,
    Menu,
    X,
    Check,
    Flag,
    Bookmark,
    Info,
    Play,
    Pause,
    ArrowRight,
    ArrowLeft,
    History,
    HelpCircle,
    AlertTriangle,
    Zap
} from 'lucide-react';
import { getExamById, getExamSections, getStudentExamQuestions } from '../app/actions/exam';
import { isNatQuestion, evaluateNatAnswer, formatNatAnswerDisplay } from '../utils/natEvaluator';
import { orderExamItems } from '../lib/examQuestionOrder';
import { getRegionalLanguageLabel, filterBilingualQuestion, filterBilingualOption, filterBilingualExplanation } from '../utils/bilingualHelper';
import { checkExamPlatformAccess } from '../lib/platformAccess';
import PlatformAccessDenied from './PlatformAccessDenied';

const TakeExam = () => {
    const { id } = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const courseId = searchParams?.get('courseId');
    const mode = searchParams?.get('mode');
    const mistakeIds = searchParams?.get('mistakeIds');
    const isMistakeMode = mode === 'mistakes';
    const [chosenMode, setChosenMode] = useState(mode || null);
    const { user } = useAuth();
    const { canTakeExam, getStudentAttempts } = useExams();

    const [exam, setExam] = useState(null);
    const [questions, setQuestions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [canAttempt, setCanAttempt] = useState(null); // null = checking, true = can take, false = blocked
    const [platformAccessDenied, setPlatformAccessDenied] = useState(null);
    const [attemptError, setAttemptError] = useState('');
    const [previousAttempts, setPreviousAttempts] = useState([]);
    const [timeLeft, setTimeLeft] = useState(0);
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
    const [answers, setAnswers] = useState({}); // { qId: optionIndex }
    const [markedForReview, setMarkedForReview] = useState(new Set());
    const [visited, setVisited] = useState(new Set([0])); // Track visited question INDICES
    const [showSubmitModal, setShowSubmitModal] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [bookmarks, setBookmarks] = useState(new Set());
    const [showReportModal, setShowReportModal] = useState(false);
    const [reportType, setReportType] = useState('flag');
    const [reportComment, setReportComment] = useState('');
    const [reporting, setReporting] = useState(false);
    const [reportFeedback, setReportFeedback] = useState(null);
    const [submitError, setSubmitError] = useState('');

    // Enhancement features state
    const [tabSwitchCount, setTabSwitchCount] = useState(0);
    const [isAutoSubmitted, setIsAutoSubmitted] = useState(false);

    // Section state
    const [sections, setSections] = useState([]);
    const [currentSection, setCurrentSection] = useState(0);

    const [showAnswer, setShowAnswer] = useState(false);
    const [reportedQuestions, setReportedQuestions] = useState(new Set());
    const [isMobile, setIsMobile] = useState(false);
    const [showSidebar, setShowSidebar] = useState(false);
    const [isPaused, setIsPaused] = useState(false);

    // Text Resizer & Bilingual Language Mode State
    const [fontSize, setFontSize] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('exam_font_size');
            if (saved === 'small' || saved === 'medium' || saved === 'large') return saved;
        }
        return 'medium';
    });
    const updateFontSize = (sz) => {
        setFontSize(sz);
        if (typeof window !== 'undefined') localStorage.setItem('exam_font_size', sz);
    };

    const [bilingualMode, setBilingualMode] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('exam_bilingual_mode_web');
            if (saved === 'both' || saved === 'en' || saved === 'regional') return saved;
        }
        return 'both';
    });
    const updateBilingualMode = (modeVal) => {
        setBilingualMode(modeVal);
        if (typeof window !== 'undefined') localStorage.setItem('exam_bilingual_mode_web', modeVal);
    };
    const regionalLangLabel = React.useMemo(() => getRegionalLanguageLabel(questions), [questions]);

    // Exam Session Save & Resume State
    const [pendingSession, setPendingSession] = useState(null);
    const loadedExamIdRef = useRef(null);
    const sessionReadyRef = useRef(false);
    const hasCheckedSessionRef = useRef(false);
    const saveTimerRef = useRef(null);
    const latestSessionStateRef = useRef({});

    useEffect(() => {
        if (typeof window !== 'undefined') {
            setIsMobile(window.innerWidth < 768);
            const handleResize = () => {
                setIsMobile(window.innerWidth < 768);
                if (window.innerWidth >= 768) {
                    setShowSidebar(false);
                }
            };
            window.addEventListener('resize', handleResize);
            return () => window.removeEventListener('resize', handleResize);
        }
    }, []);

    // Utility function to shuffle array
    const shuffleArray = (array) => {
        const shuffled = [...array];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        return shuffled;
    };

    // Fetch Exam Data (once per exam ID; must never re-run mid-exam on auth token refresh)
    useEffect(() => {
        const fetchExamData = async () => {
            if (!id || loadedExamIdRef.current === id) return;
            loadedExamIdRef.current = id;
            try {
                // -- Auto-Login for Mobile WebView --
                const token = searchParams?.get('token');
                if (token && !user) {
                    console.log("Found mobile token, attempting auto-login...");
                    const { error: authError } = await supabase.auth.setSession({
                        access_token: token,
                        refresh_token: token
                    });
                    if (authError) console.error("Auto-login failed:", authError);
                }
                // -----------------------------------

                // 1. Fetch Exam Details
                const examData = await getExamById(id);
                if (!examData) {
                    throw new Error(`Exam with ID ${id} not found`);
                }
                setExam(examData);

                const platformAccess = await checkExamPlatformAccess(supabase, id, examData.course_id);
                if (!platformAccess.accessible) {
                    setPlatformAccessDenied(platformAccess);
                    setLoading(false);
                    return;
                }
                const now = new Date();
                let initialSeconds = examData.duration_minutes * 60;
                if (examData.end_date) {
                    const windowRemainingSeconds = Math.floor((new Date(examData.end_date) - now) / 1000);
                    if (windowRemainingSeconds > 0) {
                        initialSeconds = Math.min(initialSeconds, windowRemainingSeconds);
                    }
                }
                setTimeLeft(initialSeconds);

                // Guard: Timing Verification (start_date and end_date)
                if (examData.start_date && new Date(examData.start_date) > now) {
                    const formattedStartTime = new Date(examData.start_date).toLocaleString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true
                    });
                    setAttemptError(`This exam is scheduled to open on ${formattedStartTime}. You cannot start this exam before the opening time.`);
                    setCanAttempt(false);
                    setLoading(false);
                    return;
                }

                if (examData.end_date && new Date(examData.end_date) < now) {
                    const formattedEndTime = new Date(examData.end_date).toLocaleString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true
                    });
                    setAttemptError(`This exam has ended on ${formattedEndTime}.`);
                    setCanAttempt(false);
                    setLoading(false);
                    return;
                }

                // Guard: If admin disabled mistake practice for this exam
                if (isMistakeMode && examData.allow_mistake_practice === false) {
                    setAttemptError('Mistake practice has been disabled for this exam by the administrator.');
                    setCanAttempt(false);
                    setLoading(false);
                    return;
                }

                // 2. Fetch sections
                const sectionsData = await getExamSections(id);
                setSections(sectionsData || []);

                // 3. Fetch Questions with options (include answers & explanations if quiz mode or toggleable)
                const isQuizRequested = (mode === 'quiz') || (chosenMode === 'quiz') || examData.allow_mode_toggle || examData.enable_instant_feedback;
                const qData = await getStudentExamQuestions(id, isQuizRequested);
                console.log("Fetched qData with options:", qData);

                if (!qData || qData.length === 0) {
                    console.warn("No questions found for this exam");
                    setQuestions([]);
                    return;
                }

                // Format questions
                const formattedQuestions = qData.map(item => {
                    const q = item.questions;
                    if (!q) return null;

                    // Options are already sorted by label in server action, but helper returns objects.
                    const optionsArray = (q.options || []).slice().sort((a, b) => {
                        if (a.option_order != null && b.option_order != null && a.option_order !== b.option_order) {
                            return Number(a.option_order) - Number(b.option_order);
                        }
                        const labelA = (a.option_label || '').toLowerCase();
                        const labelB = (b.option_label || '').toLowerCase();
                        return labelA.localeCompare(labelB);
                    });
                    const optionTexts = optionsArray.map(opt => opt.option_text);
                    let correctOptionIdx = q.correctAnswerIndex;
                    if (optionsArray.some(opt => opt.is_correct !== undefined)) {
                        const foundIdx = optionsArray.findIndex(opt => opt.is_correct);
                        if (foundIdx !== -1) correctOptionIdx = foundIdx;
                    }
                    return {
                        id: q.id,
                        question: q.question_text,
                        question_type: q.question_type,
                        answer: q.answer,
                        options: optionTexts,
                        correctAnswerIndex: correctOptionIdx,
                        explanation: q.explanation,
                        marks: item.marks,
                        section_id: item.section_id,
                        is_mandatory: item.is_mandatory === true,
                    };
                }).filter(Boolean);

                // Apply randomization if enabled
                let finalQuestions = formattedQuestions;

                // Randomize question order
                if (examData.randomize_questions) {
                    if (sectionsData && sectionsData.length > 0) {
                        // Group by section and randomize within each, preserving section_order
                        const grouped = {};
                        finalQuestions.forEach(q => {
                            const sectionId = q.section_id || 'unsectioned';
                            if (!grouped[sectionId]) grouped[sectionId] = [];
                            grouped[sectionId].push(q);
                        });

                        finalQuestions = [];
                        sectionsData.forEach(sec => {
                            if (grouped[sec.id]) {
                                finalQuestions.push(...shuffleArray(grouped[sec.id]));
                            }
                        });
                        if (grouped['unsectioned']) {
                            finalQuestions.push(...shuffleArray(grouped['unsectioned']));
                        }
                    } else {
                        finalQuestions = shuffleArray(finalQuestions);
                    }
                }

                // Randomize options within each question
                if (examData.randomize_options) {
                    finalQuestions = finalQuestions.map(q => {
                        const optionsWithIndex = q.options.map((opt, idx) => ({ text: opt, originalIndex: idx }));
                        const shuffledOptions = shuffleArray(optionsWithIndex);
                        const newCorrectIdx = q.correctAnswerIndex != null
                            ? shuffledOptions.findIndex(opt => opt.originalIndex === q.correctAnswerIndex)
                            : null;
                        return {
                            ...q,
                            options: shuffledOptions.map(opt => opt.text),
                            optionIndexMap: shuffledOptions.map(opt => opt.originalIndex),
                            correctAnswerIndex: newCorrectIdx !== -1 && newCorrectIdx != null ? newCorrectIdx : q.correctAnswerIndex
                        };
                    });
                }

                if (isMistakeMode && mistakeIds) {
                    const mistakeSet = new Set(String(mistakeIds).split(',').map(s => parseInt(s.trim(), 10)).filter(Boolean));
                    finalQuestions = finalQuestions.filter(q => mistakeSet.has(q.id));
                    const mistakeMinutes = Math.min(examData.duration_minutes || 60, Math.max(10, finalQuestions.length * 2));
                    setTimeLeft(mistakeMinutes * 60);
                }

                setQuestions(finalQuestions);

            } catch (error) {
                loadedExamIdRef.current = null;
                console.error("Error fetching exam:", error);
                alert(`Error loading exam: ${error.message}`);
            } finally {
                setLoading(false);
            }
        };

        fetchExamData();
    }, [id]);

    // Check Attempt Eligibility
    useEffect(() => {
        const checkEligibility = async () => {
            if (!exam || !user) return;
            if (isMistakeMode) {
                setCanAttempt(true);
                return;
            }

            try {
                // Check if student can take exam
                const eligibility = await canTakeExam(id, user.id);
                setCanAttempt(eligibility.canTake);

                if (!eligibility.canTake) {
                    setAttemptError(eligibility.reason);
                }

                // Fetch previous attempts for display
                const attempts = await getStudentAttempts(id, user.id);
                setPreviousAttempts(attempts);

            } catch (error) {
                console.error('Error checking eligibility:', error);
                setCanAttempt(true); // Default to allowing if check fails
            }
        };

        checkEligibility();
    }, [exam?.id, user?.id, id]);

    // Check for existing paused/in-progress exam session (cross-device resume)
    useEffect(() => {
        if (hasCheckedSessionRef.current) return;
        if (loading || !exam || !user || questions.length === 0) return;
        if (isMistakeMode) {
            hasCheckedSessionRef.current = true;
            sessionReadyRef.current = true;
            return;
        }
        if (canAttempt === false) return;
        if (canAttempt === null) return;

        hasCheckedSessionRef.current = true;

        (async () => {
            const draftKey = `exam_session_draft_${id}_${user.id}`;
            let localDraft = null;
            try {
                const raw = localStorage.getItem(draftKey);
                if (raw) localDraft = JSON.parse(raw);
            } catch {}

            let serverSession = null;
            try {
                const res = await fetch(`/api/student/exam/session?examId=${id}`);
                if (res.ok) {
                    const data = await res.json();
                    serverSession = data?.session || null;
                }
            } catch (err) {
                console.error('Error checking exam session:', err);
            }

            const countAns = (sess) => (sess?.answers && typeof sess.answers === 'object' ? Object.keys(sess.answers).length : 0);
            let s = serverSession;
            if (localDraft && (!s || countAns(localDraft) > countAns(s) || (countAns(localDraft) === countAns(s) && (localDraft.savedAt || 0) > new Date(s.last_saved_at || 0).getTime()))) {
                s = localDraft;
            }

            if (s) {
                const ansCount = countAns(s);
                const qIdx = Number(s.current_question_index || 0);
                const fullDuration = (exam.duration_minutes || 60) * 60;
                const hasProgress = ansCount > 0 || qIdx > 0 || (Number(s.time_left || 0) > 0 && Number(s.time_left) < fullDuration - 5);
                if (hasProgress) {
                    setPendingSession(s);
                    setIsPaused(true);
                    return;
                }
            }
            sessionReadyRef.current = true;
        })();
    }, [loading, exam, user, questions.length, isMistakeMode, canAttempt, id]);

    const handleResumeSession = () => {
        if (!pendingSession) return;
        const s = pendingSession;

        // Reorder questions to match saved question_order if present
        let restoredQuestions = questions;
        if (Array.isArray(s.question_order) && s.question_order.length > 0) {
            restoredQuestions = orderExamItems(questions, {
                questionOrder: s.question_order,
                getQuestionId: (q) => q.id,
            });
            setQuestions(restoredQuestions);
        }

        const restoredAnswers = s.answers && typeof s.answers === 'object' ? s.answers : {};
        const restoredMarked = new Set(Array.isArray(s.marked_questions) ? s.marked_questions : []);
        const targetIdx = Math.min(Math.max(0, Number(s.current_question_index || 0)), Math.max(0, restoredQuestions.length - 1));

        setAnswers(restoredAnswers);
        setMarkedForReview(restoredMarked);
        setCurrentQuestionIndex(targetIdx);
        setVisited(prev => {
            const next = new Set(prev);
            next.add(targetIdx);
            restoredQuestions.forEach((q, idx) => {
                if (restoredAnswers[q.id] !== undefined) next.add(idx);
            });
            return next;
        });
        if (typeof s.time_left === 'number' && s.time_left > 0) {
            setTimeLeft(s.time_left);
        }
        if (typeof s.is_quiz_mode === 'boolean' && exam?.allow_mode_toggle) {
            setChosenMode(s.is_quiz_mode ? 'quiz' : 'exam');
        }

        setIsPaused(false);
        setPendingSession(null);
        sessionReadyRef.current = true;
    };

    const handleStartFreshSession = async () => {
        setPendingSession(null);
        setIsPaused(false);
        sessionReadyRef.current = true;
        if (user?.id) {
            try { localStorage.removeItem(`exam_session_draft_${id}_${user.id}`); } catch {}
        }
        try {
            await fetch(`/api/student/exam/session?examId=${id}`, { method: 'DELETE' });
        } catch {}
    };

    const saveExamSession = useCallback(async (keepalive = false) => {
        if (!sessionReadyRef.current || isMistakeMode || submitting || loading || pendingSession || canAttempt === false) return;
        const st = latestSessionStateRef.current;
        if (!st || !st.questionOrder || st.questionOrder.length === 0) return;
        try {
            await fetch('/api/student/exam/session', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    examId: Number(id),
                    answers: st.answers,
                    questionOrder: st.questionOrder,
                    markedQuestions: st.markedQuestions,
                    currentQuestionIndex: st.currentQuestionIndex,
                    timeLeft: st.timeLeft,
                    isPaused: st.isPaused,
                    isQuizMode: st.isQuizMode,
                }),
                keepalive,
            });
        } catch {}
    }, [id, isMistakeMode, submitting, loading, pendingSession, canAttempt]);

    // Fetch Bookmarks
    useEffect(() => {
        const fetchBookmarks = async () => {
            if (!user || questions.length === 0) return;
            try {
                const bookmarkedIds = await getQuestionBookmarkIds(
                    { authUserId: user.id, memberId: user.member_id, email: user.email },
                    questions.map(q => q.id)
                );
                setBookmarks(new Set(bookmarkedIds));
            } catch (err) {
                console.error('Error fetching bookmarks:', err);
            }
        };
        fetchBookmarks();
    }, [user?.id, questions]);

    // Exam monitoring effects (Tab Switch, Copy Paste, Timer)
    useEffect(() => {
        if (!exam?.detect_tab_switch) return;
        const handleVisibilityChange = () => {
            if (document.hidden && !submitting) {
                setTabSwitchCount(prev => prev + 1);
            }
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
    }, [exam, submitting]);

    useEffect(() => {
        if (!exam?.restrict_copy_paste) return;
        const preventCopyPaste = (e) => e.preventDefault();
        document.addEventListener('copy', preventCopyPaste);
        document.addEventListener('paste', preventCopyPaste);
        document.addEventListener('cut', preventCopyPaste);
        return () => {
            document.removeEventListener('copy', preventCopyPaste);
            document.removeEventListener('paste', preventCopyPaste);
            document.removeEventListener('cut', preventCopyPaste);
        };
    }, [exam]);

    useEffect(() => {
        if (!exam || timeLeft <= 0 || isPaused) return;
        const timer = setInterval(() => {
            setTimeLeft((prev) => {
                if (exam?.end_date && new Date() >= new Date(exam.end_date)) {
                    clearInterval(timer);
                    if (exam.auto_submit_on_timeout) {
                        setIsAutoSubmitted(true);
                        handleSubmit();
                    }
                    return 0;
                }
                if (prev <= 1) {
                    clearInterval(timer);
                    if (exam.auto_submit_on_timeout) {
                        setIsAutoSubmitted(true);
                        handleSubmit();
                    }
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
        return () => clearInterval(timer);
    }, [exam, timeLeft, isPaused]);

    const formatTime = (seconds) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        return `${h > 0 ? h + ':' : ''}${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    const handleAnswer = (optionIndex) => {
        const currentQ = questions[currentQuestionIndex];
        if (!currentQ) return;
        if (isQuizMode && !isNatQuestion(currentQ) && answers[currentQ.id] !== undefined) {
            return;
        }
        setAnswers(prev => ({
            ...prev,
            [currentQ.id]: optionIndex
        }));
        if (isQuizMode) {
            setShowAnswer(true);
        }
    };

    const handleNext = (save = true) => {
        setShowAnswer(false);
        const nextIndex = Math.min(questions.length - 1, currentQuestionIndex + 1);
        setCurrentQuestionIndex(nextIndex);
        setVisited(prev => new Set(prev).add(nextIndex));
    };

    const handleMarkForReview = () => {
        const currentId = questions[currentQuestionIndex].id;
        setMarkedForReview(prev => {
            const newSet = new Set(prev);
            newSet.add(currentId);
            return newSet;
        });
        handleNext(false);
    };

    const clearResponse = () => {
        const currentQ = questions[currentQuestionIndex];
        if (!currentQ) return;
        if (isQuizMode && !isNatQuestion(currentQ) && answers[currentQ.id] !== undefined) {
            return;
        }
        const currentId = currentQ.id;
        setAnswers(prev => {
            const newAnswers = { ...prev };
            delete newAnswers[currentId];
            return newAnswers;
        });
    };

    const toggleBookmark = async () => {
        const currentId = questions[currentQuestionIndex].id;
        const isBookmarked = bookmarks.has(currentId);
        setBookmarks(prev => {
            const newSet = new Set(prev);
            if (isBookmarked) newSet.delete(currentId);
            else newSet.add(currentId);
            return newSet;
        });

        try {
            const res = await toggleQuestionBookmark(
                { authUserId: user.id, memberId: user.member_id, email: user.email },
                currentId,
                !isBookmarked
            );
            if (!res?.success) {
                throw new Error(res?.error || 'Bookmark error');
            }
        } catch (err) {
            console.error('Bookmark error', err);
            setBookmarks(prev => {
                const newSet = new Set(prev);
                if (isBookmarked) newSet.add(currentId);
                else newSet.delete(currentId);
                return newSet;
            });
        }
    };

    const getUnansweredMandatory = () => {
        return questions.filter(q => q.is_mandatory && answers[q.id] === undefined);
    };

    const getSectionProgress = (sectionId) => {
        const sectionQuestions = questions.filter(q => q.section_id === sectionId);
        const answered = sectionQuestions.filter(q => answers[q.id] !== undefined).length;
        return { total: sectionQuestions.length, answered };
    };

    const handleReportSubmit = async () => {
        setReporting(true);
        setReportFeedback(null);
        try {
            const res = await fetch('/api/student/questions/report', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    questionId: questions[currentQuestionIndex].id,
                    reportType: reportType,
                    comment: reportComment.trim(),
                    memberId: user?.member_id || (typeof user?.id === 'number' ? user.id : undefined),
                    userId: user?.id,
                    email: user?.email
                })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to submit report');

            setReportedQuestions(prev => new Set(prev).add(questions[currentQuestionIndex].id));
            setReportComment('');
            setReportFeedback({ ok: true, text: 'Report submitted! Our team will review it.' });
            setTimeout(() => {
                setShowReportModal(false);
                setReportFeedback(null);
            }, 1000);
        } catch (err) {
            console.error(err);
            setReportFeedback({ ok: false, text: err.message || 'Failed to submit report' });
        } finally {
            setReporting(false);
        }
    };

    const getQuestionStatus = (qId, index) => {
        const isAnswered = answers[qId] !== undefined && answers[qId] !== null && String(answers[qId]).trim() !== '';
        const isMarked = markedForReview.has(qId);
        const isVisited = visited.has(index);

        if (isQuizMode) {
            if (isAnswered) {
                const q = questions[index];
                const isCorrect = q && (isNatQuestion(q) ? evaluateNatAnswer(answers[qId], q) : answers[qId] === q.correctAnswerIndex);
                if (isMarked) return isCorrect ? 'quiz-correct-marked' : 'quiz-incorrect-marked';
                return isCorrect ? 'quiz-correct' : 'quiz-incorrect';
            }
            if (isMarked) return 'marked';
            return 'not-visited';
        }

        if (isAnswered && isMarked) return 'answered-marked';
        if (isMarked) return 'marked';
        if (isAnswered) return 'answered';
        if (!isVisited) return 'not-visited';
        return 'not-answered';
    };

    const handleSubmit = async () => {
        if (submitting) return;
        setSubmitting(true);
        setSubmitError('');
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);
        try {
            // Map student selections back to the original option order (if options were shuffled)
            const submittedAnswers = {};
            questions.forEach(q => {
                const selectedUiIdx = answers[q.id];
                if (selectedUiIdx !== undefined && selectedUiIdx !== null && String(selectedUiIdx).trim() !== '') {
                    if (isNatQuestion(q)) {
                        submittedAnswers[q.id] = String(selectedUiIdx).trim();
                    } else {
                        submittedAnswers[q.id] = q.optionIndexMap ? q.optionIndexMap[selectedUiIdx] : selectedUiIdx;
                    }
                }
            });

            // Submit via REST API route (immune to Server Action deployment hash mismatches)
            const submitRes = await fetch('/api/student/exam/submit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal,
                body: JSON.stringify({
                    examId: id,
                    answers: submittedAnswers,
                    tabSwitches: tabSwitchCount,
                    isAutoSubmitted: isAutoSubmitted,
                    courseId: courseId || null,
                    questionOrder: questions.map(q => q.id)
                })
            });
            const result = await submitRes.json().catch(() => ({}));

            if (!submitRes.ok || !result || !result.success) {
                throw new Error(result?.error || 'Failed to submit exam');
            }

            sessionReadyRef.current = false;
            if (user?.id) {
                try { localStorage.removeItem(`exam_session_draft_${id}_${user.id}`); } catch {}
            }
            fetch(`/api/student/exam/session?examId=${id}`, { method: 'DELETE', keepalive: true }).catch(() => {});

            setShowSubmitModal(false);
            router.push(`/student/exam/${id}/results?courseId=${courseId || ''}`);
        } catch (error) {
            console.error("Submission error:", error);
            if (error?.name === 'AbortError') {
                setSubmitError('Submission timed out. Please check your internet connection and try again.');
            } else {
                setSubmitError(error.message || 'Failed to submit exam');
            }
        } finally {
            clearTimeout(timeoutId);
            setSubmitting(false);
        }
    };

    useEffect(() => {
        if (showSubmitModal && id) {
            router.prefetch(`/student/exam/${id}/results?courseId=${courseId || ''}`);
        }
    }, [showSubmitModal, id, courseId, router]);

    const stats = {
        answered: Object.keys(answers).length,
        notAnswered: visited.size - Object.keys(answers).length,
        notVisited: questions.length - visited.size,
        marked: markedForReview.size,
    };

    // Quiz Mode Logic (declared before quiz stats / render checks to avoid TDZ)
    const isQuizMode = chosenMode === 'quiz' || (!chosenMode && !exam?.allow_mode_toggle && (exam?.enable_instant_feedback || exam?.type === 'practice' || exam?.settings?.show_answers_immediately));

    // Keep latest session snapshot for debounced, periodic, and pagehide saves
    useEffect(() => {
        latestSessionStateRef.current = {
            answers,
            questionOrder: questions.map(q => q.id),
            markedQuestions: Array.from(markedForReview),
            currentQuestionIndex,
            timeLeft,
            isPaused,
            isQuizMode,
        };
    }, [answers, questions, markedForReview, currentQuestionIndex, timeLeft, isPaused, isQuizMode]);

    // Debounced save + instant localStorage backup whenever student answers, navigates, or marks a question
    useEffect(() => {
        if (!sessionReadyRef.current || loading || pendingSession || isMistakeMode || submitting) return;
        const st = latestSessionStateRef.current;
        if (user?.id && st?.questionOrder?.length > 0) {
            try {
                localStorage.setItem(`exam_session_draft_${id}_${user.id}`, JSON.stringify({
                    answers: st.answers,
                    question_order: st.questionOrder,
                    marked_questions: st.markedQuestions,
                    current_question_index: st.currentQuestionIndex,
                    time_left: st.timeLeft,
                    is_paused: st.isPaused,
                    is_quiz_mode: st.isQuizMode,
                    savedAt: Date.now(),
                    last_saved_at: new Date().toISOString(),
                }));
            } catch {}
        }
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => {
            saveExamSession(false);
        }, 800);
        return () => {
            if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        };
    }, [answers, markedForReview, currentQuestionIndex, isPaused, chosenMode, loading, pendingSession, isMistakeMode, submitting, saveExamSession, id, user?.id]);

    // Periodic 15s save + flush on tab hide / close / SPA route unmount
    useEffect(() => {
        const interval = setInterval(() => {
            if (!isPaused) saveExamSession(false);
        }, 15000);
        const handleVisibility = () => {
            if (document.visibilityState === 'hidden') {
                saveExamSession(true);
            }
        };
        const handlePageExit = () => {
            saveExamSession(true);
        };
        document.addEventListener('visibilitychange', handleVisibility);
        window.addEventListener('beforeunload', handlePageExit);
        window.addEventListener('pagehide', handlePageExit);
        return () => {
            clearInterval(interval);
            document.removeEventListener('visibilitychange', handleVisibility);
            window.removeEventListener('beforeunload', handlePageExit);
            window.removeEventListener('pagehide', handlePageExit);
            saveExamSession(true);
        };
    }, [isPaused, saveExamSession]);
    const handleCheckAnswer = () => setShowAnswer(true);

    let quizCorrectCount = 0;
    let quizIncorrectCount = 0;
    if (isQuizMode) {
        questions.forEach(q => {
            const userAns = answers[q.id];
            if (userAns !== undefined && userAns !== null && String(userAns).trim() !== '') {
                if (isNatQuestion(q)) {
                    if (evaluateNatAnswer(userAns, q)) quizCorrectCount++;
                    else quizIncorrectCount++;
                } else {
                    if (userAns === q.correctAnswerIndex) quizCorrectCount++;
                    else quizIncorrectCount++;
                }
            }
        });
    }

    const quizStats = {
        correct: quizCorrectCount,
        incorrect: quizIncorrectCount,
        unanswered: Math.max(0, questions.length - Object.keys(answers).length),
        marked: markedForReview.size,
    };

    // Desktop keyboard shortcuts: 1-4 / A-D to select option, Left/Right/Enter to navigate
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const handleKeyDown = (e) => {
            if (isMobile || loading || isPaused || showReportModal || showSubmitModal || pendingSession) return;
            const tag = (e.target?.tagName || '').toLowerCase();
            if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
            const curQ = questions[currentQuestionIndex];
            if (!curQ) return;

            if (!isNatQuestion(curQ) && curQ.options?.length) {
                const keyMap = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };
                const optIdx = keyMap[e.key.toLowerCase()];
                if (optIdx !== undefined && optIdx < curQ.options.length) {
                    e.preventDefault();
                    handleAnswer(optIdx);
                    return;
                }
            }

            if (e.key === 'ArrowLeft') {
                e.preventDefault();
                const prev = Math.max(0, currentQuestionIndex - 1);
                setCurrentQuestionIndex(prev);
                setVisited(s => new Set(s).add(prev));
            } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
                e.preventDefault();
                handleNext(true);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    });

    // --- RENDER ---
    if (loading) return (
        <div className="flex items-center justify-center h-screen bg-slate-50">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-600"></div>
        </div>
    );

    if (platformAccessDenied) {
        return (
            <PlatformAccessDenied
                courseTitle={platformAccessDenied.courseTitle}
                onBack={() => router.push(courseId ? `/student/course/${courseId}` : '/student/exams')}
            />
        );
    }

    if (!exam) return (
        <div className="flex flex-col items-center justify-center h-screen bg-slate-50 text-slate-500">
            <Info size={48} className="mb-4 text-slate-300" />
            <p className="text-lg font-medium">Exam not found</p>
        </div>
    );

    if (questions.length === 0) return (
        <div className="flex flex-col items-center justify-center h-screen bg-slate-50 text-slate-500">
            <FileText size={48} className="mb-4 text-slate-300" />
            <p className="text-lg font-medium">No questions in this exam</p>
        </div>
    );

    if (canAttempt === false) {
        return (
            <div className="max-w-3xl mx-auto mt-10 p-6">
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 mb-8 flex items-start gap-4">
                    <div className="p-2 bg-amber-100/50 rounded-lg text-amber-600 shrink-0"><AlertCircle size={24} /></div>
                    <div>
                        <h2 className="text-lg font-bold text-amber-800 mb-2">Cannot Start Exam</h2>
                        <p className="text-amber-800/80">{attemptError}</p>
                    </div>
                </div>
                {previousAttempts.length > 0 && (
                    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                        <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
                            <History size={20} className="text-slate-400" /> Your Previous Attempts
                        </h3>
                        <div className="space-y-3">
                            {previousAttempts.map((attempt, idx) => (
                                <div
                                    key={attempt.id}
                                    onClick={() => router.push(`/student/exam/${id}/results`)}
                                    className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-100 hover:bg-blue-50 hover:border-blue-200 cursor-pointer transition-all group"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="font-bold text-slate-500 group-hover:text-blue-600">#{attempt.attempt_number || idx + 1}</div>
                                        <div className="text-sm text-slate-500">{new Date(attempt.submitted_at || attempt.started_at).toLocaleString()}</div>
                                    </div>
                                    {attempt.score !== null && (
                                        <div className="text-right flex items-center gap-4">
                                            <div className="font-bold text-slate-900">{parseFloat(Number(attempt.score || 0).toFixed(2))} <span className="text-slate-400 font-normal">/ {attempt.total_marks}</span></div>
                                            <ChevronRight size={16} className="text-slate-300 group-hover:text-blue-500" />
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
                <button onClick={() => router.push(courseId ? `/student/course/${courseId}` : '/student/dashboard')} className="mt-8 px-6 py-3 bg-blue-600 text-white rounded-xl font-medium hover:bg-blue-700 transition-colors flex items-center gap-2 mx-auto shadow-sm">
                    <ArrowLeft size={18} /> Back to {courseId ? 'Course' : 'Dashboard'}
                </button>
            </div>
        );
    }

    const getDataTextSizeClass = () => {
        switch (fontSize) {
            case 'small': return 'text-sm';
            case 'large': return 'text-xl';
            default: return 'text-[16px]';
        }
    };

    // Resume Exam Modal if an active paused/in-progress session exists
    if (pendingSession) {
        const ansCount = pendingSession.answers && typeof pendingSession.answers === 'object' ? Object.keys(pendingSession.answers).length : 0;
        const lastQNum = Number(pendingSession.current_question_index || 0) + 1;
        return (
            <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-100">
                    <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
                        <Clock size={24} />
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 mb-1">Resume Exam?</h2>
                    <p className="text-sm text-slate-500 mb-4">
                        You have an unfinished attempt saved for this exam.
                    </p>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-sm mb-6">
                        <div className="flex justify-between">
                            <span className="text-slate-500">Started</span>
                            <span className="font-semibold text-slate-800">{new Date(pendingSession.started_at).toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-slate-500">Last Question</span>
                            <span className="font-semibold text-blue-700">Question #{lastQNum}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-slate-500">Answered</span>
                            <span className="font-semibold text-slate-800">{ansCount} / {questions.length}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-slate-500">Time Left</span>
                            <span className="font-semibold text-emerald-700">{formatTime(pendingSession.time_left || 0)}</span>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={handleStartFreshSession}
                            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-50 cursor-pointer"
                        >
                            Start Fresh
                        </button>
                        <button
                            type="button"
                            onClick={handleResumeSession}
                            className="flex-1 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm cursor-pointer shadow-sm"
                        >
                            Resume
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // Mode Selection Modal if allow_mode_toggle is enabled and mode was not chosen yet
    if (exam?.allow_mode_toggle && !chosenMode && !isMistakeMode) {
        return (
            <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-100">
                    <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
                        <Zap size={24} />
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 mb-1">Choose Your Test Mode</h2>
                    <p className="text-sm text-slate-500 mb-6">
                        This test supports multiple modes. Please select how you want to attempt it:
                    </p>
                    <div className="space-y-3 mb-2">
                        <button
                            type="button"
                            onClick={() => setChosenMode('exam')}
                            className="w-full p-4 rounded-xl border-2 border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 text-left transition-all group"
                        >
                            <div className="flex items-center justify-between mb-1">
                                <span className="font-bold text-slate-900 group-hover:text-blue-600 text-sm">
                                    📝 Exam Mode (Standard)
                                </span>
                                <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-medium">Timed</span>
                            </div>
                            <p className="text-xs text-slate-500">
                                Standard exam simulation. Submit at the end to view score, analytics, and answers.
                            </p>
                        </button>
                        <button
                            type="button"
                            onClick={() => setChosenMode('quiz')}
                            className="w-full p-4 rounded-xl border-2 border-slate-200 hover:border-indigo-500 hover:bg-indigo-50/50 text-left transition-all group"
                        >
                            <div className="flex items-center justify-between mb-1">
                                <span className="font-bold text-slate-900 group-hover:text-indigo-600 text-sm">
                                    ⚡ Quiz Mode (Instant Feedback)
                                </span>
                                <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded font-medium">Practice</span>
                            </div>
                            <p className="text-xs text-slate-500">
                                Learn as you go. View correct answers and detailed explanations immediately after answering.
                            </p>
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    if (isMobile) {
        return (
            <MobileExamUI
                exam={exam}
                questions={questions}
                currentQuestionIndex={currentQuestionIndex}
                setCurrentQuestionIndex={setCurrentQuestionIndex}
                answers={answers}
                handleAnswer={handleAnswer}
                handleNext={handleNext}
                handleMarkForReview={handleMarkForReview}
                clearResponse={clearResponse}
                timeLeft={timeLeft}
                formatTime={formatTime}
                showSubmitModal={showSubmitModal}
                setShowSubmitModal={setShowSubmitModal}
                handleSubmit={handleSubmit}
                submitting={submitting}
                stats={stats}
                quizStats={quizStats}
                showSidebar={showSidebar}
                setShowSidebar={setShowSidebar}
                getQuestionStatus={getQuestionStatus}
                bookmarks={bookmarks}
                toggleBookmark={toggleBookmark}
                reportedQuestions={reportedQuestions}
                showReportModal={showReportModal}
                setShowReportModal={setShowReportModal}
                setVisited={setVisited}
                setAnswers={setAnswers}
                setShowAnswer={setShowAnswer}
                showAnswer={showAnswer}
                isQuizMode={isQuizMode}
                handleCheckAnswer={handleCheckAnswer}
                reportType={reportType}
                setReportType={setReportType}
                reportComment={reportComment}
                setReportComment={setReportComment}
                handleReportSubmit={handleReportSubmit}
                reporting={reporting}
                getUnansweredMandatory={getUnansweredMandatory}
                isPaused={isPaused}
                setIsPaused={setIsPaused}
                fontSize={fontSize}
            />
        );
    }

    return (
        <div className="flex flex-col h-screen bg-white font-sans text-sm text-slate-900">
            {/* Top Bar */}
            <header className="bg-slate-900 text-white px-6 h-16 flex justify-between items-center shadow-md shrink-0 z-20">
                <div className="font-bold text-lg truncate max-w-md">{exam.title}</div>
                <div className="flex items-center gap-4">
                    {/* Bilingual Language Toggle */}
                    {regionalLangLabel && (
                        <div className="flex items-center gap-1 bg-slate-800 rounded-lg p-1 border border-slate-700" title="Switch display language">
                            {[
                                { key: 'both', label: 'Both' },
                                { key: 'en', label: 'EN' },
                                { key: 'regional', label: regionalLangLabel },
                            ].map((opt) => (
                                <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => updateBilingualMode(opt.key)}
                                    className={`px-2.5 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                                        bilingualMode === opt.key
                                            ? 'bg-emerald-600 text-white shadow-sm'
                                            : 'text-slate-400 hover:text-white hover:bg-slate-700'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Text Resizer */}
                    <div className="flex items-center gap-1 bg-slate-800 rounded-lg p-1 border border-slate-700">
                        <button onClick={() => updateFontSize('small')} className={`px-3 py-1 rounded text-xs font-bold transition-all cursor-pointer ${fontSize === 'small' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white hover:bg-slate-700'}`}>A-</button>
                        <button onClick={() => updateFontSize('medium')} className={`px-3 py-1 rounded text-sm font-bold transition-all cursor-pointer ${fontSize === 'medium' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white hover:bg-slate-700'}`}>A</button>
                        <button onClick={() => updateFontSize('large')} className={`px-3 py-1 rounded text-base font-bold transition-all cursor-pointer ${fontSize === 'large' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white hover:bg-slate-700'}`}>A+</button>
                    </div>

                    <div className="h-6 w-px bg-slate-700"></div>

                    <div className="flex items-center gap-4">
                        <button className="flex items-center gap-2 text-slate-300 hover:text-white transition-colors text-sm font-medium">
                            <div className="p-1.5 bg-slate-800 rounded-md text-emerald-400"><FileText size={16} /></div> Question Paper
                        </button>
                        <button className="flex items-center gap-2 text-slate-300 hover:text-white transition-colors text-sm font-medium">
                            <div className="p-1.5 bg-slate-800 rounded-md text-blue-400"><Info size={16} /></div> Instructions
                        </button>
                    </div>
                </div>
            </header>

            {/* Info Bar */}
            <div className="bg-white border-b border-gray-200 px-6 h-14 flex justify-between items-center shrink-0 z-10 shadow-sm">
                <div className="flex items-center gap-2">
                    <span className="text-slate-500 font-medium uppercase text-xs tracking-wider">Section</span>
                    <span className="font-bold text-slate-800">{sections.length > 0 ? sections[currentSection].section_name : 'General'}</span>
                </div>
                <div className="flex items-center gap-4">
                    <span className="text-slate-500 font-medium text-sm">Time Left:</span>
                    <div className={`font-mono text-lg font-bold px-3 py-0.5 rounded ${timeLeft < 300 ? 'bg-red-50 text-red-600 border border-red-100' : 'bg-slate-100 text-slate-700 border border-slate-200'}`}>{formatTime(timeLeft)}</div>
                    <button onClick={() => setIsPaused(!isPaused)} className={`px-4 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm ${isPaused ? 'bg-emerald-500 hover:bg-emerald-600 text-white' : 'bg-amber-500 hover:bg-amber-600 text-white'}`}>
                        {isPaused ? <><ChevronRight size={14} /> Resume</> : <><Pause size={14} /> Pause</>}
                    </button>
                </div>
            </div>

            {/* Warning Banners */}
            {tabSwitchCount > 0 && exam.detect_tab_switch && (
                <div className="bg-amber-50 border border-amber-200 text-amber-800 px-6 py-2 text-sm flex items-center gap-2 animate-pulse">
                    <AlertCircle size={16} /> <span className="font-medium">Tab switch warning:</span> You have switched tabs <strong>{tabSwitchCount}</strong> times.
                </div>
            )}
            {exam.negative_marking_enabled && (
                <div className="bg-blue-50 border border-blue-100 text-blue-800 px-6 py-2 text-sm flex items-center gap-2">
                    <Info size={16} /> <span className="font-medium">Negative Marking:</span> -{exam.negative_marks_per_question} marks for each incorrect answer.
                </div>
            )}

            {/* Section Tabs */}
            {sections.length > 0 && (
                <div className="bg-white border-b border-gray-200 px-6 flex items-end h-11 gap-1 overflow-x-auto shrink-0 scrollbar-hide">
                    {sections.map((section, idx) => {
                        const progress = getSectionProgress(section.id);
                        const isActive = currentSection === idx;
                        return (
                            <button key={section.id} onClick={() => setCurrentSection(idx)} className={`px-5 py-2.5 rounded-t-lg text-sm font-medium border-t border-l border-r transition-all flex items-center gap-2 min-w-fit ${isActive ? 'bg-blue-50 border-blue-100 text-blue-700 border-b-transparent relative top-px z-10' : 'bg-white border-transparent text-slate-500 hover:bg-slate-50 hover:text-slate-700'}`}>
                                {section.section_name}
                                <span className={`text-xs px-1.5 py-0.5 rounded-full ${isActive ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'}`}>{progress.answered}/{progress.total}</span>
                            </button>
                        );
                    })}
                </div>
            )}

            {/* Section Instructions */}
            {sections.length > 0 && sections[currentSection]?.instructions && (
                <div className="bg-slate-50 border-b border-slate-200 px-6 py-3 text-sm text-slate-600 shrink-0">
                    <span className="font-bold text-slate-800 mr-2">Instructions:</span>{sections[currentSection].instructions}
                    {sections[currentSection].total_marks && <span className="ml-3 text-slate-400 font-medium">(Total: {sections[currentSection].total_marks} marks)</span>}
                </div>
            )}

            {/* Main Content */}
            <div className="flex flex-1 overflow-hidden relative">
                <main className="flex-1 flex flex-col md:border-r border-gray-200 relative overflow-hidden bg-white">
                    {isPaused && (
                        <div className="absolute inset-0 bg-slate-900/90 z-50 flex flex-col items-center justify-center p-8 backdrop-blur-sm">
                            <div className="text-6xl mb-6">⏸</div>
                            <h2 className="text-3xl font-bold text-white mb-2">Exam Paused</h2>
                            <button onClick={() => setIsPaused(false)} className="px-8 py-4 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-bold text-lg flex items-center gap-3 shadow-lg hover:scale-105 mt-8"><ChevronRight size={24} /> Resume Exam</button>
                        </div>
                    )}

                    <div className="flex-1 overflow-y-auto p-6 lg:px-10 lg:py-8">
                        <div className="border-b border-slate-100 pb-4 mb-6 flex justify-between items-start">
                            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-3">
                                Question {currentQuestionIndex + 1}
                                <span className="text-sm font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded">{questions[currentQuestionIndex].marks || 1} Marks</span>
                            </h3>
                            <div className="flex items-center gap-3">
                                <button onClick={toggleBookmark} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${bookmarks.has(questions[currentQuestionIndex]?.id) ? 'bg-amber-50 text-amber-600 border border-amber-200' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50 border border-slate-200'}`}>
                                    <Bookmark size={16} className={bookmarks.has(questions[currentQuestionIndex]?.id) ? 'fill-amber-500' : ''} /> {bookmarks.has(questions[currentQuestionIndex]?.id) ? 'Bookmarked' : 'Bookmark'}
                                </button>
                                <button onClick={() => setShowReportModal(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 transition-colors cursor-pointer"><Flag size={16} /> Report</button>
                            </div>
                        </div>

                        <div className={isQuizMode && answers[questions[currentQuestionIndex].id] !== undefined ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start' : 'max-w-4xl'}>
                            <div className={isQuizMode && answers[questions[currentQuestionIndex].id] !== undefined ? 'lg:col-span-7' : ''}>
                                <div className={`mb-6 leading-relaxed text-slate-800 ${getDataTextSizeClass()}`}>
                                    <MathText formatQuestion>{filterBilingualQuestion(questions[currentQuestionIndex].question, bilingualMode)}</MathText>
                                </div>

                        {isNatQuestion(questions[currentQuestionIndex]) ? (
                            <div className="max-w-xl p-6 bg-slate-50 border border-slate-200 rounded-2xl shadow-sm space-y-4">
                                <div className="flex items-center justify-between">
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-purple-100 text-purple-800 border border-purple-200">
                                        Numerical Answer Type (NAT)
                                    </span>
                                    <span className="text-xs text-slate-500 font-medium bg-white px-2.5 py-1 rounded-md border border-slate-200">
                                        No Negative Marks
                                    </span>
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold text-slate-700 mb-2">
                                        Enter your numerical answer:
                                    </label>
                                    <div className="flex items-center gap-3">
                                        <input
                                            type="text"
                                            inputMode="decimal"
                                            placeholder="e.g. 15.5 or -2.4"
                                            value={answers[questions[currentQuestionIndex].id] ?? ''}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                if (val === '' || /^-?\d*\.?\d*$/.test(val)) {
                                                    handleAnswer(val);
                                                }
                                            }}
                                            className="w-full max-w-xs px-4 py-3 text-xl font-mono font-bold text-slate-900 bg-white border-2 border-slate-300 rounded-xl focus:border-blue-600 focus:outline-none shadow-sm transition-all"
                                        />
                                        {answers[questions[currentQuestionIndex].id] !== undefined && answers[questions[currentQuestionIndex].id] !== '' && (
                                            <button
                                                type="button"
                                                onClick={clearResponse}
                                                className="px-3.5 py-2.5 text-xs font-semibold text-slate-600 hover:text-rose-600 border border-slate-300 rounded-lg bg-white hover:bg-rose-50 hover:border-rose-300 transition-colors"
                                            >
                                                Clear
                                            </button>
                                        )}
                                    </div>
                                    <p className="text-xs text-slate-500 mt-2">
                                        Type the numerical value using decimal format (e.g. 29.5).
                                    </p>
                                </div>

                                {isQuizMode && answers[questions[currentQuestionIndex].id] !== undefined && answers[questions[currentQuestionIndex].id] !== '' && (
                                    <div className={`p-4 rounded-xl border ${
                                        evaluateNatAnswer(answers[questions[currentQuestionIndex].id], questions[currentQuestionIndex])
                                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                            : 'bg-rose-50 border-rose-300 text-rose-900'
                                    }`}>
                                        <div className="font-bold text-sm mb-1">
                                            {evaluateNatAnswer(answers[questions[currentQuestionIndex].id], questions[currentQuestionIndex])
                                                ? '✓ Correct Answer!'
                                                : '✗ Incorrect Answer'}
                                        </div>
                                        <div className="text-xs">
                                            Accepted Answer: <strong className="font-mono">{formatNatAnswerDisplay(questions[currentQuestionIndex])}</strong>
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {questions[currentQuestionIndex].options && questions[currentQuestionIndex].options.map((option, idx) => {
                                    const qId = questions[currentQuestionIndex].id;
                                    const isSelected = answers[qId] === idx;
                                    const isAnswered = answers[qId] !== undefined;
                                    const isCorrect = idx === questions[currentQuestionIndex].correctAnswerIndex;

                                    let borderClass = 'border-slate-200 hover:border-blue-300 hover:bg-slate-50';
                                    let radioColor = 'border-slate-300 bg-white';
                                    let textColor = 'text-slate-700';

                                    if (isQuizMode && isAnswered) {
                                        if (isCorrect) {
                                            borderClass = 'border-emerald-500 bg-emerald-50/70 text-emerald-900 shadow-sm';
                                            radioColor = 'border-emerald-600 bg-emerald-600';
                                            textColor = 'text-emerald-900 font-medium';
                                        } else if (isSelected) {
                                            borderClass = 'border-rose-500 bg-rose-50/70 text-rose-900 shadow-sm';
                                            radioColor = 'border-rose-600 bg-rose-600';
                                            textColor = 'text-rose-900 font-medium';
                                        }
                                    } else if (isSelected) {
                                        borderClass = 'border-blue-500 bg-blue-50/50 shadow-sm';
                                        radioColor = 'border-blue-600 bg-blue-600';
                                    }

                                    const isLockedInQuiz = isQuizMode && isAnswered;
                                    return (
                                        <label key={idx} className={`flex items-start p-4 rounded-xl border-2 transition-all ${isLockedInQuiz ? 'cursor-default' : 'cursor-pointer'} ${borderClass}`}>
                                            <div className="pt-1 shrink-0 mr-4">
                                                <div className={`w-5 h-5 rounded-full border flex items-center justify-center ${radioColor}`}>
                                                    {isSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                                                </div>
                                                <input
                                                    type="radio"
                                                    name={`q-${qId}`}
                                                    className="hidden"
                                                    checked={isSelected}
                                                    disabled={isLockedInQuiz}
                                                    onChange={() => { if (!isLockedInQuiz) handleAnswer(idx); }}
                                                />
                                            </div>
                                            <span className={`${getDataTextSizeClass()} ${textColor}`}><MathText>{filterBilingualOption(option, bilingualMode)}</MathText></span>
                                        </label>
                                    );
                                })}
                            </div>
                        )}
                            </div>

                        {/* Quiz Mode Explanation Side-by-Side on Desktop */}
                        {isQuizMode && answers[questions[currentQuestionIndex].id] !== undefined && (
                            <div className="lg:col-span-5 lg:sticky lg:top-2 p-5 bg-amber-50/90 rounded-xl border border-amber-200 animate-in fade-in duration-200 max-h-[calc(100vh-250px)] overflow-y-auto">
                                <h4 className="flex items-center gap-2 font-bold text-amber-800 text-sm uppercase tracking-wide mb-3">
                                    <HelpCircle size={16} /> Explanation
                                </h4>
                                <div className={`${getDataTextSizeClass()} text-amber-950/90 leading-relaxed`}>
                                    <MathText>{filterBilingualExplanation(questions[currentQuestionIndex].explanation || "No explanation provided for this question.", bilingualMode)}</MathText>
                                </div>
                            </div>
                        )}
                        </div>
                    </div>

                    <div className="border-t border-gray-200 bg-slate-50 p-4 px-8 flex justify-between items-center shrink-0">
                        <div className="flex gap-3">
                            <button onClick={handleMarkForReview} className="px-4 py-2 bg-white border border-gray-300 text-slate-700 font-medium rounded-lg hover:bg-slate-50 transition-all shadow-sm text-sm">Mark for Review & Next</button>
                            {!isQuizMode && (
                                <button onClick={clearResponse} className="px-4 py-2 text-slate-500 hover:text-rose-600 font-medium text-sm transition-colors">Clear Response</button>
                            )}
                        </div>
                        <div className="flex gap-3">
                            <button onClick={() => { const prev = Math.max(0, currentQuestionIndex - 1); setCurrentQuestionIndex(prev); setVisited(s => new Set(s).add(prev)); }} disabled={currentQuestionIndex === 0} className={`px-4 py-2 rounded-lg font-medium text-sm flex items-center gap-2 transition-all ${currentQuestionIndex === 0 ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : 'bg-white border border-gray-300 text-slate-700 hover:bg-slate-50 hover:text-blue-600 shadow-sm'}`}><ChevronLeft size={16} /> Previous</button>
                            <button onClick={() => handleNext(true)} className="px-6 py-2 bg-blue-600 text-white rounded-lg font-bold text-sm hover:bg-blue-700 shadow-lg shadow-blue-600/20 transition-all flex items-center gap-2">Save & Next <ArrowRight size={16} /></button>
                        </div>
                    </div>
                </main>

                <aside className="w-[320px] flex flex-col bg-slate-50 border-l border-gray-200 shrink-0">
                    <div className="p-4 border-b border-gray-200 flex items-center gap-3 bg-white">
                        <div className="w-10 h-10 rounded-full bg-slate-200 overflow-hidden shrink-0 border border-slate-300">
                            <img src={user?.user_metadata?.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.email || 'Student')}&background=random`} alt="Profile" className="w-full h-full object-cover" />
                        </div>
                        <div className="overflow-hidden">
                            <div className="font-bold text-slate-900 truncate text-sm">{user?.user_metadata?.full_name || user?.email || "Student"}</div>
                            <div className="text-xs text-slate-500 truncate">Student ID: {user?.id?.slice(0, 8)}</div>
                        </div>
                    </div>

                    {isQuizMode ? (
                        <div className="p-4 grid grid-cols-2 gap-2 border-b border-gray-200 bg-white text-xs text-slate-600">
                            <div className="flex items-center gap-2"><span className="w-6 h-6 rounded flex items-center justify-center bg-emerald-500 text-white font-bold">{quizStats.correct}</span> Correct</div>
                            <div className="flex items-center gap-2"><span className="w-6 h-6 rounded flex items-center justify-center bg-rose-500 text-white font-bold">{quizStats.incorrect}</span> Incorrect</div>
                            <div className="flex items-center gap-2"><span className="w-6 h-6 rounded flex items-center justify-center bg-slate-100 border border-slate-300 text-slate-500 font-bold">{quizStats.unanswered}</span> Unanswered</div>
                            <div className="flex items-center gap-2"><span className="w-6 h-6 rounded-full flex items-center justify-center bg-purple-600 text-white font-bold">{quizStats.marked}</span> Marked Review</div>
                        </div>
                    ) : (
                        <div className="p-4 grid grid-cols-2 gap-2 border-b border-gray-200 bg-white text-xs text-slate-600">
                            <div className="flex items-center gap-2"><span className="w-6 h-6 rounded flex items-center justify-center bg-emerald-500 text-white font-bold">{stats.answered}</span> Answered</div>
                            <div className="flex items-center gap-2"><span className="w-6 h-6 rounded flex items-center justify-center bg-rose-500 text-white font-bold">{stats.notAnswered}</span> Not Answered</div>
                            <div className="flex items-center gap-2"><span className="w-6 h-6 rounded flex items-center justify-center bg-slate-100 border border-slate-300 text-slate-500 font-bold">{stats.notVisited}</span> Not Visited</div>
                            <div className="flex items-center gap-2"><span className="w-6 h-6 rounded-full flex items-center justify-center bg-purple-600 text-white font-bold">{stats.marked}</span> Marked Review</div>
                        </div>
                    )}

                    <div className="bg-slate-100 px-4 py-2 border-b border-gray-200 text-xs font-bold text-slate-500 uppercase tracking-wider flex justify-between items-center">
                        <span>{isQuizMode ? '⚡ Quiz Palette' : 'Question Palette'}</span>
                        <span className="bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full text-[10px]">{questions.length} Qs</span>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
                        <div className="grid grid-cols-5 gap-2">
                            {questions.map((q, idx) => {
                                const status = getQuestionStatus(q.id, idx);
                                let btnClasses = "h-9 w-full flex items-center justify-center text-xs font-bold transition-all relative rounded ";
                                if (status === 'quiz-correct') btnClasses += "bg-emerald-500 text-white border border-emerald-600 hover:bg-emerald-600 shadow-xs";
                                else if (status === 'quiz-incorrect') btnClasses += "bg-rose-500 text-white border border-rose-600 hover:bg-rose-600 shadow-xs";
                                else if (status === 'quiz-correct-marked') btnClasses += "bg-purple-600 text-white border border-purple-700 rounded-full hover:bg-purple-700 ring-2 ring-emerald-400 ring-offset-1";
                                else if (status === 'quiz-incorrect-marked') btnClasses += "bg-purple-600 text-white border border-purple-700 rounded-full hover:bg-purple-700 ring-2 ring-rose-400 ring-offset-1";
                                else if (status === 'answered') btnClasses += "bg-emerald-500 text-white border border-emerald-600 hover:bg-emerald-600";
                                else if (status === 'not-answered') btnClasses += "bg-rose-500 text-white border border-rose-600 hover:bg-rose-600";
                                else if (status === 'marked') btnClasses += "bg-purple-600 text-white border border-purple-700 rounded-full hover:bg-purple-700";
                                else if (status === 'answered-marked') btnClasses += "bg-purple-600 text-white border border-purple-700 rounded-full hover:bg-purple-700 ring-2 ring-emerald-400 ring-offset-1";
                                else btnClasses += "bg-white text-slate-700 border border-slate-300 hover:border-blue-400 hover:text-blue-600";
                                if (currentQuestionIndex === idx) btnClasses += " ring-2 ring-blue-500 ring-offset-2 z-10";

                                return (
                                    <button key={q.id} onClick={() => { setCurrentQuestionIndex(idx); setVisited(s => new Set(s).add(idx)); }} className={btnClasses}>
                                        {idx + 1}
                                        {(status === 'answered-marked' || status === 'quiz-correct-marked') && (
                                            <div className="absolute -bottom-1 -right-1 w-3 h-3 bg-emerald-500 border-2 border-white rounded-full"></div>
                                        )}
                                        {status === 'quiz-incorrect-marked' && (
                                            <div className="absolute -bottom-1 -right-1 w-3 h-3 bg-rose-500 border-2 border-white rounded-full"></div>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="p-4 bg-white border-t border-gray-200">
                        <button className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-sm shadow-md transition-all flex justify-center items-center gap-2" onClick={() => setShowSubmitModal(true)}>Submit Exam <Check size={16} /></button>
                    </div>
                </aside>
            </div>

            {/* Modals omitted for brevity, logic exists in main code (Submit/Report) */}
            {showSubmitModal && (
                <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-md animate-scale-in">
                        <div className="flex items-center gap-3 mb-6">
                            <div className="p-3 bg-blue-50 rounded-full text-blue-600"><HelpCircle size={28} /></div>
                            <h3 className="text-xl font-bold text-slate-900">Submit Exam?</h3>
                        </div>
                        <div className="grid grid-cols-2 gap-4 mb-6">
                            <div className="bg-slate-50 p-3 rounded-lg border border-slate-100"><div className="text-sm text-slate-500">Answered</div><div className="text-xl font-bold text-emerald-600">{stats.answered}</div></div>
                            <div className="bg-slate-50 p-3 rounded-lg border border-slate-100"><div className="text-sm text-slate-500">Not Answered</div><div className="text-xl font-bold text-rose-500">{stats.notAnswered}</div></div>
                            <div className="bg-slate-50 p-3 rounded-lg border border-slate-100"><div className="text-sm text-slate-500">Marked</div><div className="text-xl font-bold text-purple-600">{stats.marked}</div></div>
                            <div className="bg-slate-50 p-3 rounded-lg border border-slate-100"><div className="text-sm text-slate-500">Not Visited</div><div className="text-xl font-bold text-slate-600">{stats.notVisited}</div></div>
                        </div>
                        {getUnansweredMandatory().length > 0 && <div className="mb-6 bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl flex items-start gap-3"><AlertTriangle size={20} /> <span className="text-sm">You have {getUnansweredMandatory().length} mandatory question(s) remaining.</span></div>}
                        {submitError && <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-lg text-xs font-medium">{submitError}</div>}
                        <div className="flex gap-3 justify-end">
                            <button onClick={() => setShowSubmitModal(false)} className="px-5 py-2.5 rounded-xl text-slate-600 font-medium hover:bg-slate-100">Cancel</button>
                            <button onClick={handleSubmit} disabled={submitting} className="px-6 py-2.5 rounded-xl bg-blue-600 text-white font-bold hover:bg-blue-700 shadow-lg">{submitting ? 'Submitting...' : 'Yes, Submit'}</button>
                        </div>
                    </div>
                </div>
            )}

            {showReportModal && (
                <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 relative">
                        <button onClick={() => setShowReportModal(false)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"><X size={20} /></button>
                        <h3 className="text-lg font-bold text-slate-900 mb-6 flex items-center gap-2"><Flag size={20} className="text-rose-500" /> Report Issue</h3>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-2">Issue Type</label>
                                <select value={reportType} onChange={(e) => setReportType(e.target.value)} className="w-full p-3 rounded-lg border border-gray-300 outline-none"><option value="flag">Flag Content</option><option value="error">Question Error</option><option value="feedback">Feedback</option></select>
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-700 mb-2">Details (optional)</label>
                                <textarea
                                    autoFocus
                                    value={reportComment}
                                    onChange={(e) => setReportComment(e.target.value)}
                                    onKeyDown={(e) => e.stopPropagation()}
                                    placeholder="Describe the issue (optional)..."
                                    style={{ userSelect: 'text', WebkitUserSelect: 'text' }}
                                    className="w-full p-3 rounded-lg border border-gray-300 min-h-[100px] text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                                />
                            </div>
                            {reportFeedback && (
                                <div className={`text-xs font-semibold px-3 py-2 rounded-lg ${reportFeedback.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                                    {reportFeedback.text}
                                </div>
                            )}
                        </div>
                        <div className="flex gap-3 justify-end mt-8">
                            <button onClick={() => setShowReportModal(false)} className="px-4 py-2 rounded-lg text-slate-600 font-medium hover:bg-slate-100">Cancel</button>
                            <button onClick={handleReportSubmit} disabled={reporting} className="px-6 py-2 rounded-lg bg-rose-500 text-white font-bold hover:bg-rose-600">{reporting ? 'Submitting...' : 'Submit Report'}</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default TakeExam;
