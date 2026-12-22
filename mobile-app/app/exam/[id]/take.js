
import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { View, Text, ActivityIndicator, Alert, SafeAreaView, TouchableOpacity, ScrollView, useWindowDimensions, Modal, BackHandler, TextInput } from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { supabase } from '../../../lib/supabase';
import { getApiUrl } from '../../../config/organization';
import { Ionicons } from '@expo/vector-icons';
import MathWebView from '../../../components/MathWebView';
import QuestionPager from '../../../components/QuestionPager';
import SubmissionModal from '../../../components/SubmissionModal';
import ConfirmationModal from '../../../components/ConfirmationModal';
import * as Haptics from 'expo-haptics';
import * as ScreenCapture from 'expo-screen-capture';
import { isScreenshotProtectionEnabled } from '../../../lib/configService';
import Animated, { useSharedValue, useAnimatedStyle, withSpring, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { filterBilingualQuestion, filterBilingualOption, filterBilingualExplanation, isExamBilingual, hasTeluguText } from '../../../utils/bilingualHelper';
import { orderExamItems } from '../../../lib/examQuestionOrder';

// Helper: Shuffle Array
const shuffleArray = (array) => {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
};

// Helper: Format Seconds to MM:SS
const formatTime = (seconds) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h > 0 ? h + ':' : ''}${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')} `;
};

// Helper: Option Card Component with Animation and Haptics
const OptionCard = React.memo(({ item, index, isLast, isSelectedOption, handleOptionSelect, quizMode, isTablet, fontSize, bilingualMode, disabled, deferWebView = false }) => {
    const scale = useSharedValue(1);
    const translateX = useSharedValue(0);

    const animatedStyle = useAnimatedStyle(() => {
        return {
            transform: [{ scale: scale.value }, { translateX: translateX.value }]
        };
    });

    // Trigger animation on selection
    useEffect(() => {
        // Only run animation if THIS option is selected
        if (quizMode && isSelectedOption === index) {
            const isCorrectOption = index === item.correctAnswerIndex;
            if (isCorrectOption) {
                scale.value = withSequence(withSpring(1.05), withSpring(1));
            } else {
                translateX.value = withSequence(
                    withTiming(-10, { duration: 50 }),
                    withTiming(10, { duration: 50 }),
                    withTiming(0, { duration: 50 })
                );
            }
        }
    }, [isSelectedOption, quizMode]); // Removed item from dependency to reduce checks

    const isSelected = isSelectedOption === index;
    const optionLetter = String.fromCharCode(65 + index); // 0 -> A, 1 -> B, 2 -> C, 3 -> D

    let bgColor = 'bg-white';
    let badgeBorder = 'border-slate-300';
    let badgeBg = 'bg-slate-100';
    let badgeTextColor = 'text-slate-700';

    // Logic for styling
    if (quizMode && isSelectedOption !== undefined) {
        const isCorrectOption = index === item.correctAnswerIndex;
        const isSelectedWrong = isSelected && !isCorrectOption;

        if (isCorrectOption) {
            bgColor = 'bg-emerald-50';
            badgeBorder = 'border-emerald-600';
            badgeBg = 'bg-emerald-600';
            badgeTextColor = 'text-white';
        } else if (isSelectedWrong) {
            bgColor = 'bg-rose-50';
            badgeBorder = 'border-rose-600';
            badgeBg = 'bg-rose-600';
            badgeTextColor = 'text-white';
        } else {
            bgColor = 'bg-white';
            badgeBorder = 'border-slate-200';
            badgeBg = 'bg-slate-50';
            badgeTextColor = 'text-slate-400';
        }
    } else {
        // Standard Exam Mode
        if (isSelected) {
            bgColor = 'bg-blue-50/70';
            badgeBorder = 'border-blue-600';
            badgeBg = 'bg-blue-600';
            badgeTextColor = 'text-white';
        } else {
            bgColor = 'bg-white';
            badgeBorder = 'border-slate-300';
            badgeBg = 'bg-slate-100';
            badgeTextColor = 'text-slate-700';
        }
    }

    const selectOption = () => {
        handleOptionSelect(item.id, index, item.correctAnswerIndex);
    };

    return (
        <Animated.View style={animatedStyle}>
            <TouchableOpacity
                activeOpacity={0.7}
                delayPressIn={0}
                onPress={selectOption}
                disabled={disabled}
                className={`flex-row items-center ${isTablet ? 'py-4 px-6' : 'py-3.5 px-4'} ${bgColor} ${!isLast ? 'border-b border-slate-100' : ''} ${disabled ? 'opacity-70' : ''}`}
            >
                <View className={`${isTablet ? 'w-8 h-8 mr-4' : 'w-7 h-7 mr-3.5'} rounded-full border items-center justify-center ${badgeBorder} ${badgeBg}`}>
                    <Text className={`${isTablet ? 'text-sm' : 'text-xs'} font-bold ${badgeTextColor}`}>
                        {optionLetter}
                    </Text>
                </View>
                <View className="flex-1" pointerEvents="none">
                    <MathWebView
                        content={filterBilingualOption(item.options[index] || '', bilingualMode)}
                        fontSize={fontSize}
                        isOption={true}
                        align="left"
                        style={{ minHeight: 20 }}
                        deferWebView={deferWebView}
                    />
                </View>
            </TouchableOpacity>
        </Animated.View>
    );
}, (prevProps, nextProps) => {
    // Custom comparison for performance
    return (
        prevProps.isSelectedOption === nextProps.isSelectedOption &&
        prevProps.quizMode === nextProps.quizMode &&
        prevProps.index === nextProps.index &&
        prevProps.item.id === nextProps.item.id &&
        prevProps.isLast === nextProps.isLast &&
        prevProps.fontSize === nextProps.fontSize &&
        prevProps.isTablet === nextProps.isTablet &&
        prevProps.bilingualMode === nextProps.bilingualMode &&
        prevProps.disabled === nextProps.disabled &&
        prevProps.deferWebView === nextProps.deferWebView
    );
});



export default function NativeExamScreen() {
    const { id, courseId, quizMode: quizModeParam, mode, mistakeIds } = useLocalSearchParams();
    const router = useRouter();
    const isMistakeMode = mode === 'mistakes';
    const { width, height: windowHeight } = useWindowDimensions();
    const isTablet = Math.min(width, windowHeight) >= 600 || width >= 768;
    const insets = useSafeAreaInsets();

    // Bilingual display mode: 'both' | 'en' | 'te'
    const [bilingualMode, setBilingualMode] = useState('both');

    useEffect(() => {
        AsyncStorage.getItem('exam_bilingual_mode').then(val => {
            if (val && ['both', 'en', 'te'].includes(val)) {
                setBilingualMode(val);
            }
        }).catch(() => {});
    }, []);

    const updateBilingualMode = async (nextMode) => {
        setBilingualMode(nextMode);
        try {
            await AsyncStorage.setItem('exam_bilingual_mode', nextMode);
        } catch (e) {}
    };

    // Auto-detect if current exam has any bilingual questions
    const isBilingualExam = useMemo(() => isExamBilingual(questions), [questions]);

    // Per-question language override: { [questionId]: 'both' | 'en' | 'te' }
    const [questionLanguageOverrides, setQuestionLanguageOverrides] = useState({});

    const toggleQuestionLanguage = (questionId, currentMode) => {
        const next = currentMode === 'both' ? 'en' : (currentMode === 'en' ? 'te' : 'both');
        setQuestionLanguageOverrides(prev => ({ ...prev, [questionId]: next }));
    };

    // Palette filter state: 'all' | 'answered' | 'review' | 'skipped'
    const [paletteFilter, setPaletteFilter] = useState('all');

    // Font size state: 'normal' | 'large' | 'xl'
    const [fontSizeLevel, setFontSizeLevel] = useState('normal');
    const [showFontSizeModal, setShowFontSizeModal] = useState(false);

    useEffect(() => {
        AsyncStorage.getItem('exam_font_size_preference_v1').then(val => {
            if (val && ['normal', 'large', 'xl'].includes(val)) {
                setFontSizeLevel(val);
            }
        }).catch(() => {});
    }, []);

    const updateFontSize = async (level) => {
        setFontSizeLevel(level);
        try {
            await AsyncStorage.setItem('exam_font_size_preference_v1', level);
        } catch (e) {}
    };

    const fontSizes = useMemo(() => {
        if (isTablet) {
            switch (fontSizeLevel) {
                case 'large':
                    return { question: 25, option: 23, explanation: 23 };
                case 'xl':
                    return { question: 28, option: 26, explanation: 26 };
                case 'normal':
                default:
                    return { question: 22, option: 20, explanation: 20 };
            }
        } else {
            switch (fontSizeLevel) {
                case 'large':
                    return { question: 19, option: 18, explanation: 18 };
                case 'xl':
                    return { question: 22, option: 21, explanation: 21 };
                case 'normal':
                default:
                    return { question: 17, option: 16, explanation: 16 };
            }
        }
    }, [isTablet, fontSizeLevel]);

    // Data State
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [exam, setExam] = useState(null);
    const [questions, setQuestions] = useState([]);
    const [user, setUser] = useState(null);
    const [memberData, setMemberData] = useState(null);

    // Exam State
    const [currentIndex, setCurrentIndex] = useState(0);
    const [answers, setAnswers] = useState({}); // { questionId: optionIndex }
    const [marked, setMarked] = useState(new Set()); // Set of question INDICES
    const [timeLeft, setTimeLeft] = useState(0);
    const [showPalette, setShowPalette] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const lastTapRef = useRef({ time: 0, questionId: null, optionIndex: null });
    const enrollmentCycleRef = useRef(null);
    const hasAutoSubmittedRef = useRef(false);
    const hasSubmittedRef = useRef(false);
    const answersRef = useRef({});
    const questionsRef = useRef([]);
    const examRef = useRef(null);
    const memberDataRef = useRef(null);
    const sessionReadyRef = useRef(false);
    const pendingRestoreIndexRef = useRef(null);
    const userRef = useRef(null);
    const handleSubmitRef = useRef(null);

    // Keep mutable refs in sync with state on every render to eliminate stale closure bugs
    useEffect(() => { answersRef.current = answers; }, [answers]);
    useEffect(() => { questionsRef.current = questions; }, [questions]);
    useEffect(() => { examRef.current = exam; }, [exam]);
    useEffect(() => { memberDataRef.current = memberData; }, [memberData]);
    useEffect(() => { userRef.current = user; }, [user]);

    // Math Equation Horizontal Scroll Locking
    const [isMathScrolling, setIsMathScrolling] = useState(false);
    const mathScrollTimeoutRef = useRef(null);
    const handleMathScrollStatusChange = useCallback((active) => {
        if (mathScrollTimeoutRef.current) {
            clearTimeout(mathScrollTimeoutRef.current);
            mathScrollTimeoutRef.current = null;
        }
        pagerRef.current?.setScrollEnabledImperative?.(!active);
        if (active) {
            setIsMathScrolling(true);
            mathScrollTimeoutRef.current = setTimeout(() => {
                setIsMathScrolling(false);
                pagerRef.current?.setScrollEnabledImperative?.(true);
            }, 5000);
        } else {
            setIsMathScrolling(false);
        }
    }, []);
    const [quizMode, setQuizMode] = useState(quizModeParam === 'true'); // Initialize from param
    const [showModeSelect, setShowModeSelect] = useState(false);

    // Quiz Mode Instant Bookmark & Report State
    const [bookmarks, setBookmarks] = useState(new Set());
    const [reportedQuestions, setReportedQuestions] = useState(new Set());
    const [reportModalVisible, setReportModalVisible] = useState(false);
    const [reportQuestionId, setReportQuestionId] = useState(null);
    const [reportText, setReportText] = useState('');
    const reportOptions = [
        'Wrong Answer Key',
        'Incorrect / Unclear Explanation',
        'Typo / Wrong Question or Options',
        'Missing / Broken Image',
        'Other Issue'
    ];
    const [reportType, setReportType] = useState(reportOptions[0]);
    const [showReportTypeDropdown, setShowReportTypeDropdown] = useState(false);
    const [submittingReport, setSubmittingReport] = useState(false);

    // Result Modal State
    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [finalScore, setFinalScore] = useState(0);
    const [submissionStats, setSubmissionStats] = useState(null);
    const [examStartTime, setExamStartTime] = useState(null); // Track when exam actually started

    // Confirmation Modal State
    const [confirmVisible, setConfirmVisible] = useState(false);
    const [confirmConfig, setConfirmConfig] = useState({
        title: '',
        message: '',
        onConfirm: () => { },
        type: 'warning'
    });

    // Screenshot Protection for Exam
    useEffect(() => {
        let isMounted = true;
        const initProtection = async () => {
            try {
                const shouldBlock = await isScreenshotProtectionEnabled('exam');
                if (!__DEV__ && shouldBlock && isMounted) {
                    await ScreenCapture.preventScreenCaptureAsync();
                }
            } catch (e) {
                console.warn('Error setting screen capture protection:', e);
            }
        };
        initProtection();

        return () => {
            isMounted = false;
            isScreenshotProtectionEnabled('global').then(isGlobal => {
                if (!isGlobal) {
                    ScreenCapture.allowScreenCaptureAsync().catch(() => {});
                }
            });
        };
    }, []);

    // Prevent Back Button - Ask to Pause
    useEffect(() => {
        const backAction = () => {
            Alert.alert(
                "Are you sure?",
                "Want to Pause the exam & resume later before the end date.",
                [
                    {
                        text: "CANCEL",
                        onPress: () => null,
                        style: "cancel"
                    },
                    {
                        text: "YES, PAUSE!",
                        onPress: async () => {
                            // Save session before exiting
                            setIsPaused(true);
                            await saveSession();
                            router.back();
                        }
                    }
                ]
            );
            return true;
        };

        const backHandler = BackHandler.addEventListener("hardwareBackPress", backAction);
        return () => backHandler.remove();
    }, []);

    useEffect(() => {
        checkExistingSession();
    }, [id]);

    // Timer Logic with Pause Support (do not tick while Mode Selection modal is open)
    useEffect(() => {
        if (!exam || isPaused || showModeSelect) return;

        const timer = setInterval(() => {
            setTimeLeft((prev) => {
                // Hard close when exam end_date is reached
                if (exam?.end_date && new Date() >= new Date(exam.end_date)) {
                    clearInterval(timer);
                    if (!hasAutoSubmittedRef.current) {
                        hasAutoSubmittedRef.current = true;
                        setTimeout(() => {
                            if (handleSubmitRef.current) {
                                handleSubmitRef.current(true);
                            } else {
                                handleSubmit(true);
                            }
                        }, 0);
                    }
                    return 0;
                }

                if (prev <= 1) {
                    clearInterval(timer);
                    if (!hasAutoSubmittedRef.current) {
                        hasAutoSubmittedRef.current = true;
                        setTimeout(() => {
                            if (handleSubmitRef.current) {
                                handleSubmitRef.current(true);
                            } else {
                                handleSubmit(true);
                            }
                        }, 0);
                    }
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(timer);
    }, [exam, isPaused, showModeSelect]);

    // Fallback: If time expired (e.g. restored session with 0s remaining), auto submit
    useEffect(() => {
        if (exam && timeLeft <= 0 && examStartTime && !hasAutoSubmittedRef.current && !submitting && !showSuccessModal) {
            hasAutoSubmittedRef.current = true;
            setTimeout(() => {
                if (handleSubmitRef.current) {
                    handleSubmitRef.current(true);
                } else {
                    handleSubmit(true);
                }
            }, 100);
        }
    }, [exam, timeLeft, examStartTime, submitting, showSuccessModal]);

    // ===== SESSION PERSISTENCE FUNCTIONS =====

    const checkExistingSession = async () => {
        try {
            // For Mistake Practice mode, do not restore previous full exam sessions
            if (isMistakeMode) {
                fetchExamData(true);
                return;
            }

            const { data: { user: currentUser } } = await supabase.auth.getUser();
            if (!currentUser) {
                fetchExamData();
                return;
            }
            setUser(currentUser);

            // Get member_id
            const { data: member } = await supabase
                .from('members')
                .select('id')
                .eq('auth_user_id', currentUser.id)
                .maybeSingle();

            if (!member) {
                fetchExamData();
                return;
            }
            setMemberData(member);

            // Check for existing session
            const { data: session, error } = await supabase
                .from('exam_sessions')
                .select('*')
                .eq('exam_id', id)
                .eq('member_id', member.id)
                .gt('expires_at', new Date().toISOString())
                .maybeSingle();

            if (error) {
                console.error('Session check error:', error);
                fetchExamData();
                return;
            }

            if (session) {
                // Show resume dialog
                const answeredCount = Object.keys(session.answers || {}).length;
                const startedDate = new Date(session.started_at).toLocaleString();

                Alert.alert(
                    '📝 Resume Exam?',
                    `You have an exam in progress.\n\n` +
                    `Started: ${startedDate}\n` +
                    `Answered: ${answeredCount} questions\n` +
                    `Time Left: ${formatTime(session.time_left)}`,
                    [
                        {
                            text: 'Start Fresh',
                            onPress: async () => {
                                await deleteSession(member.id);
                                const shouldSkip = quizModeParam !== undefined;
                                await fetchExamData(shouldSkip, currentUser, member);
                                sessionReadyRef.current = true;
                            },
                            style: 'destructive'
                        },
                        {
                            text: 'Resume',
                            onPress: () => restoreSession(session, currentUser, member)
                        }
                    ],
                    { cancelable: false }
                );
            } else {
                const shouldSkip = quizModeParam !== undefined;
                await fetchExamData(shouldSkip, currentUser, member);
                sessionReadyRef.current = true;
            }
        } catch (error) {
            console.error('Error checking session:', error);
            const shouldSkip = quizModeParam !== undefined;
            await fetchExamData(shouldSkip);
            sessionReadyRef.current = true;
        }
    };

    const saveSession = async () => {
        if (!sessionReadyRef.current || !exam || !memberData || submitting || loading || showSuccessModal) return;

        try {
            // Check if attempt has already been submitted (by admin End Session or auto-submit)
            const { data: alreadySubmitted } = await supabase
                .from('exam_attempts')
                .select('id')
                .eq('exam_id', parseInt(id))
                .eq('member_id', memberData.id)
                .not('submitted_at', 'is', null)
                .limit(1)
                .maybeSingle();

            if (alreadySubmitted) {
                return; // Do not resurrect session if attempt is submitted
            }

            const sessionData = {
                exam_id: parseInt(id),
                member_id: memberData.id,
                answers: (answersRef.current && Object.keys(answersRef.current).length > 0) ? answersRef.current : answers,
                question_order: ((questionsRef.current && questionsRef.current.length > 0) ? questionsRef.current : questions).map(q => q.id),
                marked_questions: Array.from(marked),
                current_question_index: currentIndex,
                time_left: timeLeft,
                is_paused: isPaused,
                is_quiz_mode: quizMode,
                last_saved_at: new Date().toISOString(),
                expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
            };

            const { error } = await supabase
                .from('exam_sessions')
                .upsert(sessionData, {
                    onConflict: 'exam_id,member_id'
                });

            if (error) throw error;
            console.log('✅ Session saved');
        } catch (error) {
            console.error('Error saving session:', error);
        }
    };

    const restoreSession = async (session, existingUser = null, existingMember = null) => {
        try {
            // Restore state
            const restoredAnswers = session.answers || {};
            setAnswers(restoredAnswers);
            answersRef.current = restoredAnswers;
            setMarked(new Set(session.marked_questions || []));
            const restoredIdx = Number(session.current_question_index || 0);
            pendingRestoreIndexRef.current = restoredIdx;
            setCurrentIndex(restoredIdx);
            setTimeLeft(session.time_left);
            setIsPaused(session.is_paused);
            setQuizMode(session.is_quiz_mode || false);

            // Preserve original start time from session
            if (session.started_at) {
                setExamStartTime(session.started_at);
            }

            // Fetch exam data
            await fetchExamData(true, existingUser, existingMember, session.question_order || null);
            sessionReadyRef.current = true;

            console.log('✅ Session restored');
        } catch (error) {
            console.error('Error restoring session:', error);
            Alert.alert('Error', 'Failed to restore session. Starting fresh.');
            fetchExamData(false, existingUser, existingMember);
        }
    };

    const deleteSession = async (memberId) => {
        try {
            const { error } = await supabase
                .from('exam_sessions')
                .delete()
                .eq('exam_id', id)
                .eq('member_id', memberId);

            if (error) throw error;
            console.log('🗑️ Session deleted');
        } catch (error) {
            console.error('Error deleting session:', error);
        }
    };

    // Jump QuestionPager to restored index once questions finish loading
    useEffect(() => {
        if (!loading && questions.length > 0 && pendingRestoreIndexRef.current !== null) {
            const targetIdx = Math.min(Math.max(0, pendingRestoreIndexRef.current), questions.length - 1);
            pendingRestoreIndexRef.current = null;
            setCurrentIndex(targetIdx);
            requestAnimationFrame(() => {
                pagerRef.current?.goToPage(targetIdx, false);
            });
        }
    }, [loading, questions.length]);

    // Auto-save on state changes (debounced)
    const saveTimeoutRef = useRef(null);
    useEffect(() => {
        if (exam && memberData && !loading) {
            if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
            saveTimeoutRef.current = setTimeout(() => {
                saveSession();
            }, 2000); // Save 2 seconds after last change
        }
    }, [answers, marked, currentIndex]);

    // Periodic save while exam is running
    useEffect(() => {
        if (!isPaused && exam && memberData && !loading) {
            const saveInterval = setInterval(() => {
                saveSession();
            }, 15000); // Every 15 seconds

            return () => clearInterval(saveInterval);
        }
    }, [isPaused, exam, memberData, loading, timeLeft]);

    // Save on pause
    useEffect(() => {
        if (isPaused && exam && memberData) {
            saveSession();
        }
    }, [isPaused]);

    // Live monitor: detect if admin ends and auto-submits session from dashboard
    useEffect(() => {
        if (!exam || !memberData || loading || showSuccessModal || submitting) return;

        const checkEndedInterval = setInterval(async () => {
            if (hasSubmittedRef.current) return;
            try {
                const examIdNum = parseInt(id, 10);
                if (isNaN(examIdNum)) return;

                const { data: submittedAttempt } = await supabase
                    .from('exam_attempts')
                    .select('id, score, total_marks, answers')
                    .eq('exam_id', examIdNum)
                    .eq('member_id', memberData.id)
                    .not('submitted_at', 'is', null)
                    .order('id', { ascending: false })
                    .limit(1)
                    .maybeSingle();

                if (submittedAttempt && !hasSubmittedRef.current) {
                    hasSubmittedRef.current = true;
                    console.log('⚡ Session was auto-submitted by administrator:', submittedAttempt.id);
                    setTimeLeft(0);
                    setIsPaused(true);
                    setSubmitting(false);

                    const curQuestions = questionsRef.current && questionsRef.current.length > 0
                        ? questionsRef.current
                        : questions || [];
                    const userAnswers = submittedAttempt.answers || answersRef.current || {};
                    let correct = 0;
                    let incorrect = 0;
                    let unattempted = 0;

                    curQuestions.forEach(q => {
                        const sIdx = userAnswers[q.id] !== undefined ? userAnswers[q.id] : userAnswers[String(q.id)];
                        const isAttempted = sIdx !== undefined && sIdx !== null;
                        if (!isAttempted) {
                            unattempted++;
                        } else {
                            const isCorrect = (q.correctAnswerIndex !== undefined && q.correctAnswerIndex !== -1)
                                ? sIdx === q.correctAnswerIndex
                                : Boolean(q.options && typeof q.options[sIdx] === 'object' && q.options[sIdx]?.is_correct);
                            if (isCorrect) {
                                correct++;
                            } else {
                                incorrect++;
                            }
                        }
                    });

                    setFinalScore(parseFloat(submittedAttempt.score) || 0);
                    setSubmissionStats({
                        correct,
                        incorrect,
                        unattempted
                    });
                    setShowSuccessModal(true);
                }
            } catch (err) {
                // Silently ignore transient network glitches
            }
        }, 5000);

        return () => clearInterval(checkEndedInterval);
    }, [exam, memberData, loading, showSuccessModal, submitting, id]);

    // ===== END SESSION FUNCTIONS =====

    const fetchExamData = async (skipModeSelect = false, existingUser = null, existingMember = null, restoredQuestionOrder = null) => {
        try {
            // 1. Get User (reuse if passed from checkExistingSession)
            let currentUser = existingUser || user;
            if (!currentUser) {
                const { data: { user: fetchedUser } } = await supabase.auth.getUser();
                currentUser = fetchedUser;
            }
            if (!currentUser) throw new Error("User not found");
            if (!user) setUser(currentUser);

            // 2. Fetch Exam Details
            const { data: examData, error: examError } = await supabase
                .from('exams')
                .select('*, enable_instant_feedback, allow_mode_toggle')
                .eq('id', id)
                .single();

            if (examError) throw examError;
            setExam(examData);
            let initialSeconds = examData.duration_minutes * 60;
            if (examData.end_date) {
                const windowRemainingSeconds = Math.floor((new Date(examData.end_date) - new Date()) / 1000);
                if (windowRemainingSeconds > 0) {
                    initialSeconds = Math.min(initialSeconds, windowRemainingSeconds);
                }
            }
            setTimeLeft(initialSeconds);

            // Guard: Timing Verification (start_date and end_date)
            const nowTime = new Date();
            if (examData.start_date && new Date(examData.start_date) > nowTime) {
                const formattedStartTime = new Date(examData.start_date).toLocaleString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true
                });
                Alert.alert(
                    "⏳ Exam Not Started Yet",
                    `This exam is scheduled to open on ${formattedStartTime}. You cannot start this exam before the opening time.`,
                    [{ text: "OK", onPress: () => router.back() }]
                );
                setLoading(false);
                return;
            }

            if (examData.end_date && new Date(examData.end_date) < nowTime) {
                Alert.alert(
                    "🔒 Exam Ended",
                    "This exam has already ended and is no longer available to take.",
                    [{ text: "OK", onPress: () => router.back() }]
                );
                setLoading(false);
                return;
            }

            // Guard: If admin disabled mistake practice for this exam
            if (isMistakeMode && examData.allow_mistake_practice === false) {
                Alert.alert(
                    "Practice Disabled",
                    "The administrator has disabled mistake practice for this exam.",
                    [{ text: "OK", onPress: () => router.back() }]
                );
                setLoading(false);
                return;
            }

            // 2.5 Check Attempt Limit
            // Get student's member_id (reuse if passed from checkExistingSession)
            let activeMember = existingMember || memberData;
            if (!activeMember) {
                const { data: mData } = await supabase
                    .from('members')
                    .select('id')
                    .eq('auth_user_id', currentUser.id)
                    .maybeSingle();
                activeMember = mData;

                if (!activeMember && currentUser.email) {
                    const { data: emailMember } = await supabase
                        .from('members')
                        .select('id')
                        .eq('email', currentUser.email)
                        .maybeSingle();
                    activeMember = emailMember;
                }
            }

            if (activeMember && !memberData) {
                setMemberData(activeMember);
            }

            if (activeMember) {
                // Fetch enrollment to verify access validity and enable cycle-aware attempt counting
                let activeCourseId = courseId;
                if (!activeCourseId) {
                    const { data: contentItem } = await supabase
                        .from('chapter_contents')
                        .select('chapters(course_id)')
                        .eq('exam_id', id)
                        .maybeSingle();
                    activeCourseId = contentItem?.chapters?.course_id;
                }

                let enrollment = null;
                if (activeCourseId) {
                    const { data: enrollData } = await supabase
                        .from('enrollments')
                        .select('id, enrolled_at, expires_at, status')
                        .eq('member_id', activeMember.id)
                        .eq('course_id', activeCourseId)
                        .maybeSingle();
                    enrollment = enrollData;
                }

                if (enrollment) {
                    enrollmentCycleRef.current = enrollment;
                    // Check if access is expired
                    if (enrollment.expires_at && new Date(enrollment.expires_at) < new Date()) {
                        Alert.alert(
                            '🔒 Access Expired',
                            'Your validity for this course/test series has expired. Please repurchase to renew your access.',
                            [{ text: 'Go Back', onPress: () => router.back() }]
                        );
                        return;
                    }
                }

                // Count previous attempts in current cycle
                let attemptsQuery = supabase
                    .from('exam_attempts')
                    .select('*', { count: 'exact', head: true })
                    .eq('exam_id', id)
                    .eq('member_id', activeMember.id)
                    .not('submitted_at', 'is', null);

                if (enrollment?.enrolled_at) {
                    attemptsQuery = attemptsQuery.gte('started_at', enrollment.enrolled_at);
                }

                const { count: previousAttempts, error: countError } = await attemptsQuery;

                if (!isMistakeMode && !countError && examData.max_attempts > 0) {
                    // Check if limit reached for current cycle
                    if (previousAttempts >= examData.max_attempts) {
                        const attemptWord = examData.max_attempts === 1 ? 'attempt' : 'attempts';
                        Alert.alert(
                            '🚫 All Attempts Used',
                            `You've completed all ${examData.max_attempts} ${attemptWord} for this exam in your current enrollment cycle.\n\n📊 Would you like to view your previous results instead?`,
                            [
                                { text: 'View Results', onPress: () => router.push(`/exam/${id}/review`) },
                                { text: 'Go Back', onPress: () => router.back(), style: 'cancel' }
                            ],
                            { cancelable: false }
                        );
                        return;
                    }
                }
            }


            // 3. Fetch Questions (Application-side Join)
            // A. Get links with range pagination (avoids 1,000-row PostgREST cap)
            let qLinks = [];
            let linkOffset = 0;
            while (true) {
                const { data: linkBatch, error: linkError } = await supabase
                    .from('exam_questions')
                    .select('question_id, marks, section_id, is_mandatory')
                    .eq('exam_id', id)
                    .order('order', { ascending: true })
                    .order('id', { ascending: true })
                    .range(linkOffset, linkOffset + 999);

                if (linkError) throw linkError;
                if (!linkBatch || linkBatch.length === 0) break;
                qLinks = qLinks.concat(linkBatch);
                if (linkBatch.length < 1000) break;
                linkOffset += 1000;
            }

            if (qLinks.length === 0) {
                setQuestions([]);
                setLoading(false);
                return;
            }

            // B & C. Fetch questions & options in parallel chunks of 150 IDs
            // (prevents Supabase 1,000-row truncation on question_options after 250 questions)
            const questionIds = qLinks.map(link => link.question_id);
            const CHUNK_SIZE = 150;
            const idChunks = [];
            for (let i = 0; i < questionIds.length; i += CHUNK_SIZE) {
                idChunks.push(questionIds.slice(i, i + CHUNK_SIZE));
            }

            const chunkResults = await Promise.all(
                idChunks.map(async (chunkIds) => {
                    const [questionsRes, optionsRes] = await Promise.all([
                        supabase
                            .from('questions')
                            .select('id, question_text, question_type, explanation')
                            .in('id', chunkIds),
                        supabase
                            .from('question_options')
                            .select('id, question_id, option_text, option_label, is_correct')
                            .in('question_id', chunkIds)
                            .range(0, 999)
                    ]);
                    if (questionsRes.error) throw questionsRes.error;
                    if (optionsRes.error) throw optionsRes.error;
                    return {
                        questions: questionsRes.data || [],
                        options: optionsRes.data || []
                    };
                })
            );

            const questionsData = chunkResults.flatMap(r => r.questions);
            const optionsData = chunkResults.flatMap(r => r.options);

            // D. Map options to questions
            const optionsMap = {}; // question_id -> [options]
            (optionsData || []).forEach(opt => {
                if (!optionsMap[opt.question_id]) optionsMap[opt.question_id] = [];
                optionsMap[opt.question_id].push(opt);
            });

            // E. Map questions back to order and attach options
            const questionMap = new Map((questionsData || []).map(q => {
                q.options = optionsMap[q.id] || [];
                return [q.id, q];
            }));

            // 5. Format & Randomize
            let formattedQuestions = (qLinks || []).map(link => {
                const q = questionMap.get(link.question_id);
                if (!q) return null;

                const sortedOptions = (q.options || []).sort((a, b) =>
                    (a.option_label || '').localeCompare(b.option_label || '')
                );

                return {
                    id: q.id,
                    question: q.question_text,
                    options: sortedOptions.map(opt => opt.option_text),
                    marks: link.marks || 1,
                    marks: link.marks || 1,
                    correctAnswerIndex: sortedOptions.findIndex(opt => opt.is_correct),
                    section_id: link.section_id,
                    is_mandatory: link.is_mandatory !== false,
                    explanation: q.explanation // Add explanation
                };
            }).filter(q => q !== null);

            // Preserve resumed session order when available; otherwise randomize if configured
            if (Array.isArray(restoredQuestionOrder) && restoredQuestionOrder.length > 0) {
                formattedQuestions = orderExamItems(formattedQuestions, {
                    questionOrder: restoredQuestionOrder,
                    getQuestionId: (q) => q.id
                });
            } else if (examData.randomize_questions) {
                if (examData.sections && examData.sections.length > 0) {
                    const grouped = {};
                    formattedQuestions.forEach(q => {
                        const secId = q.section_id || 'default';
                        if (!grouped[secId]) grouped[secId] = [];
                        grouped[secId].push(q);
                    });
                    formattedQuestions = [];
                    examData.sections.forEach(sec => {
                        if (grouped[sec.id]) formattedQuestions.push(...shuffleArray(grouped[sec.id]));
                    });
                    if (grouped['default']) formattedQuestions.push(...shuffleArray(grouped['default']));
                } else {
                    formattedQuestions = shuffleArray(formattedQuestions);
                }
            }

            // In Mistake Practice Mode, filter to only the mistake question IDs
            if (isMistakeMode && mistakeIds) {
                const mistakeSet = new Set(String(mistakeIds).split(',').map(s => parseInt(s.trim(), 10)).filter(Boolean));
                formattedQuestions = formattedQuestions.filter(q => mistakeSet.has(q.id));
                const mistakeMinutes = Math.min(examData.duration_minutes || 60, Math.max(10, formattedQuestions.length * 2));
                setTimeLeft(mistakeMinutes * 60);
                setQuizMode(true); // Instant feedback for mistake practice
            } else if (!restoredQuestionOrder) {
                let initialSeconds = examData.duration_minutes * 60;
                if (examData.end_date) {
                    const windowRemainingSeconds = Math.floor((new Date(examData.end_date) - new Date()) / 1000);
                    if (windowRemainingSeconds > 0) {
                        initialSeconds = Math.min(initialSeconds, windowRemainingSeconds);
                    }
                }
                setTimeLeft(initialSeconds);
            }

            setQuestions(formattedQuestions);

            // Determine Mode (only if not already set by mistake mode)
            if (!isMistakeMode) {
                if (examData.allow_mode_toggle) {
                    if (quizModeParam !== undefined && quizModeParam !== '') {
                        setQuizMode(quizModeParam === 'true' || quizModeParam === true);
                    } else {
                        setShowModeSelect(true);
                    }
                } else {
                    setQuizMode(Boolean(examData.enable_instant_feedback));
                }
            }

        } catch (error) {
            console.error(error);
            Alert.alert("Error", "Failed to load exam: " + error.message);
            router.back();
        } finally {
            setLoading(false);
            // Set exam start time when exam is first loaded
            if (!examStartTime) {
                setExamStartTime(new Date().toISOString());
            }
        }
    };

    const finalizeSubmit = async (isAuto = false) => {
        if (submitting || hasSubmittedRef.current) return;
        hasSubmittedRef.current = true;
        setSubmitting(true);
        setShowSuccessModal(false); // Ensure success modal is closed initially

        try {
            // 0. Use latest state from refs to prevent stale closure bugs during auto-submit
            const currentAnswers = (answersRef.current && Object.keys(answersRef.current).length > 0)
                ? answersRef.current
                : answers;

            const currentQuestions = (questionsRef.current && questionsRef.current.length > 0)
                ? questionsRef.current
                : questions;

            const currentExam = examRef.current || exam;
            const currentUser = userRef.current || user;
            let activeMember = memberDataRef.current || memberData;

            // 1. Get Member ID
            if (!activeMember && currentUser) {
                let { data: fetchedMember } = await supabase.from('members').select('id').eq('auth_user_id', currentUser.id).single();
                if (!fetchedMember && currentUser.email) {
                    const { data: emailMember } = await supabase.from('members').select('id').eq('email', currentUser.email).single();
                    fetchedMember = emailMember;
                }
                activeMember = fetchedMember;
            }
            if (!activeMember) throw new Error("Student profile not found.");

            // 2. Calculate Score
            let score = 0;
            let correctCount = 0;
            let incorrectCount = 0;
            let unattemptedCount = 0;

            const answerRecords = currentQuestions.map(q => {
                const selectedIdx = currentAnswers[q.id] !== undefined
                    ? currentAnswers[q.id]
                    : currentAnswers[String(q.id)];
                const isAttempted = selectedIdx !== undefined && selectedIdx !== null;
                const isCorrect = isAttempted && selectedIdx === q.correctAnswerIndex;
                if (!isAttempted) {
                    unattemptedCount++;
                } else if (isCorrect) {
                    correctCount++;
                    score += (q.marks || 1);
                } else {
                    incorrectCount++;
                    if (currentExam?.negative_marking_enabled) {
                        score -= (currentExam.negative_marks_per_question || 0);
                    }
                }
                return {
                    question_id: q.id,
                    selected_option_index: selectedIdx,
                    is_correct: isCorrect
                };
            });
            score = Math.max(0, Math.round(score * 100) / 100);
            setSubmissionStats({
                correct: correctCount,
                incorrect: incorrectCount,
                unattempted: unattemptedCount
            });

            // 2.5. Count previous attempts in current cycle to get correct attempt_number
            let attemptCountQuery = supabase
                .from('exam_attempts')
                .select('*', { count: 'exact', head: true })
                .eq('exam_id', id)
                .eq('member_id', activeMember.id)
                .not('submitted_at', 'is', null);

            if (enrollmentCycleRef.current?.enrolled_at) {
                attemptCountQuery = attemptCountQuery.gte('started_at', enrollmentCycleRef.current.enrolled_at);
            }

            const { count: previousAttempts } = await attemptCountQuery;

            const currentAttemptNumber = (previousAttempts || 0) + 1;

            // 3. Create Attempt
            const examIdNum = parseInt(id, 10);
            const targetCourseId = courseId ? parseInt(courseId, 10) : (currentExam?.course_id ? parseInt(currentExam.course_id, 10) : null);
            const { data: attempt, error: attemptError } = await supabase
                .from('exam_attempts')
                .insert([{
                    exam_id: !isNaN(examIdNum) ? examIdNum : id,
                    course_id: targetCourseId && !isNaN(targetCourseId) ? targetCourseId : null,
                    member_id: activeMember.id,
                    attempt_number: currentAttemptNumber,
                    score: score,
                    total_marks: currentQuestions.reduce((sum, q) => sum + (q.marks || 1), 0),
                    status: 'completed',
                    started_at: examStartTime || new Date().toISOString(),
                    submitted_at: new Date().toISOString(),
                    answers: currentAnswers,
                    question_order: currentQuestions.map(q => q.id),
                    is_auto_submitted: isAuto,
                    is_quiz_mode: quizMode
                }])
                .select()
                .single();

            if (attemptError) throw attemptError;

            // 4. Insert Detailed Answers
            const answersToInsert = answerRecords.map(a => ({
                attempt_id: attempt.id,
                question_id: a.question_id,
                selected_option_index: a.selected_option_index !== undefined ? a.selected_option_index : null,
                is_correct: a.is_correct
            }));
            const { error: answersError } = await supabase.from('exam_answers').insert(answersToInsert);

            if (answersError) {
                console.error("Detailed Answers Insertion Failed:", answersError);
                // Don't throw here, attempt is already created. Just log.
            }

            // 5. Update Progress (if part of a course)
            if (courseId) {
                const totalExamMarks = currentExam?.total_marks || currentQuestions.reduce((sum, q) => sum + (q.marks || 1), 0) || 1;
                await supabase.from('content_progress').upsert({
                    member_id: activeMember.id,
                    course_id: courseId,
                    content_id: id,
                    content_type: 'exam',
                    completed: true,
                    completion_percentage: Math.round((score / totalExamMarks) * 100) || 0,
                    completed_at: new Date().toISOString()
                }, { onConflict: 'member_id,content_id,content_type' });
            }

            // DELETE SESSION after successful submission
            if (activeMember) {
                await deleteSession(activeMember.id);
            }

            // Show Custom Success Modal
            setFinalScore(score);
            setShowSuccessModal(true);

        } catch (error) {
            console.error(error);
            const isFkError = error?.message?.includes('foreign key constraint') || error?.code === '23503';
            const friendlyMsg = isFkError
                ? "This exam is no longer available on the server or was updated by the instructor."
                : (error.message || "An unexpected error occurred during submission.");

            Alert.alert(
                "Submission Failed",
                friendlyMsg,
                [
                    {
                        text: "Exit Exam",
                        onPress: () => router.back()
                    },
                    {
                        text: "Try Again",
                        onPress: () => setSubmitting(false)
                    }
                ]
            );
            hasSubmittedRef.current = false;
            setSubmitting(false); // Only reset if failed
        }
    };

    const handleSubmit = async (isAuto = false) => {
        if (submitting) return;

        if (isAuto) {
            finalizeSubmit(true);
            return;
        }

        const currentAns = answersRef.current || answers;
        const currentQs = questionsRef.current?.length > 0 ? questionsRef.current : questions;
        const unAnswered = currentQs.length - Object.keys(currentAns).length;

        // Show Confirmation Modal
        setConfirmConfig({
            title: "Submit Exam",
            message: `You have ${unAnswered} unanswered questions. Are you ready to submit?`,
            onConfirm: () => {
                setConfirmVisible(false);
                finalizeSubmit(false);
            },
            type: 'warning'
        });
        setConfirmVisible(true);
    };

    useEffect(() => {
        handleSubmitRef.current = handleSubmit;
    });

    const pagerRef = useRef(null);

    // Manual Navigation
    const scrollToQuestion = useCallback((index, animated = true) => {
        if (index < 0 || index >= questions.length) return;
        pagerRef.current?.goToPage(index, animated);
    }, [questions.length]);

    const stepQuestion = useCallback((delta) => {
        pagerRef.current?.stepPage(delta);
    }, []);

    // Safe Haptics Helper - now defined outside render loop
    const triggerHaptics = async (type) => {
        try {
            if (type === 'success') {
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            } else if (type === 'error') {
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            } else if (type === 'warning') {
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            } else if (type === 'selection') {
                await Haptics.selectionAsync();
            }
        } catch (error) {
            // Haptics not supported on some devices/emulators, safe to ignore
        }
    };

    const handleOptionSelect = React.useCallback((questionId, optionIndex, correctAnswerIndex) => {
        // Prevent answering if time is up or exam is submitting
        if (timeLeft <= 0 || submitting) {
            return;
        }

        // If Instant Feedback is enabled, prevent changing answer after selection
        if (quizMode && answers[questionId] !== undefined) {
            return;
        }

        const now = Date.now();
        const lastTap = lastTapRef.current;
        const DOUBLE_TAP_WINDOW = 500; // 500ms double tap window

        const isDoubleTap =
            lastTap.questionId === questionId &&
            lastTap.optionIndex === optionIndex &&
            (now - lastTap.time) < DOUBLE_TAP_WINDOW;

        if (isDoubleTap) {
            // Reset tap ref to prevent 3rd tap from re-triggering clear
            lastTapRef.current = { time: 0, questionId: null, optionIndex: null };

            // Double tap detected: Clear response
            setAnswers(prev => {
                if (quizMode && prev[questionId] !== undefined) {
                    return prev;
                }
                const updated = { ...prev };
                delete updated[questionId];
                answersRef.current = updated;
                return updated;
            });

            triggerHaptics('warning');
            return;
        }

        // Record current tap
        lastTapRef.current = { time: now, questionId, optionIndex };

        setAnswers(prev => {
            // If Instant Feedback is enabled, prevent changing answer after selection
            if (quizMode && prev[questionId] !== undefined) {
                return prev;
            }

            // Haptic Logic
            if (quizMode) {
                const isCorrect = optionIndex === correctAnswerIndex;
                if (isCorrect) {
                    // Correct: Success Haptics
                    triggerHaptics('success');
                } else {
                    // Incorrect: Error Haptics
                    triggerHaptics('error');
                }
            } else {
                // Standard Mode: Selection Haptic
                triggerHaptics('selection');
            }

            const updated = { ...prev, [questionId]: optionIndex };
            answersRef.current = updated;
            return updated;
        });
    }, [quizMode, answers, timeLeft, submitting]);

    const toggleMarkReview = () => {
        setMarked(prev => {
            const next = new Set(prev);
            if (next.has(currentIndex)) next.delete(currentIndex);
            else next.add(currentIndex);
            return next;
        });
    };

    const isTimeExpired = timeLeft <= 0;

    // Fetch existing bookmarks for Quiz Mode instant bookmarking
    useEffect(() => {
        if (!quizMode || questions.length === 0) return;
        let active = true;
        (async () => {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) return;
                let { data: memberData } = await supabase.from('members').select('id').eq('auth_user_id', user.id).maybeSingle();
                if (!memberData && user.email) {
                    const { data: emailMember } = await supabase.from('members').select('id').eq('email', user.email).maybeSingle();
                    memberData = emailMember;
                }
                if (!memberData) return;
                const qIds = questions.map(q => q.id);
                const { data } = await supabase
                    .from('bookmarks')
                    .select('question_id')
                    .eq('member_id', memberData.id)
                    .in('question_id', qIds);
                if (active && data) {
                    setBookmarks(new Set(data.map(b => b.question_id)));
                }
            } catch (err) {
                console.warn('[QuizMode] Bookmark load error:', err?.message);
            }
        })();
        return () => { active = false; };
    }, [quizMode, questions]);

    const toggleBookmark = useCallback(async (questionId) => {
        const wasBookmarked = bookmarks.has(questionId);
        setBookmarks(prev => {
            const next = new Set(prev);
            if (wasBookmarked) next.delete(questionId);
            else next.add(questionId);
            return next;
        });
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            let { data: memberData } = await supabase.from('members').select('id, institute_id').eq('auth_user_id', user.id).maybeSingle();
            if (!memberData && user.email) {
                const { data: emailMember } = await supabase.from('members').select('id, institute_id').eq('email', user.email).maybeSingle();
                memberData = emailMember;
            }
            if (!memberData) return;
            if (wasBookmarked) {
                const { error } = await supabase
                    .from('bookmarks')
                    .delete()
                    .eq('member_id', memberData.id)
                    .eq('question_id', questionId);
                if (error) throw error;
            } else {
                const { error } = await supabase
                    .from('bookmarks')
                    .insert({
                        member_id: memberData.id,
                        question_id: questionId,
                        institute_id: memberData.institute_id
                    });
                if (error) throw error;
            }
        } catch (err) {
            console.error('[QuizMode] Bookmark toggle error:', err);
            Alert.alert('Error', 'Failed to update bookmark.');
            setBookmarks(prev => {
                const next = new Set(prev);
                if (wasBookmarked) next.add(questionId);
                else next.delete(questionId);
                return next;
            });
        }
    }, [bookmarks]);

    const openReportModal = useCallback((questionId) => {
        setReportQuestionId(questionId);
        setReportText('');
        setReportType(reportOptions[0]);
        setShowReportTypeDropdown(false);
        setReportModalVisible(true);
    }, []);

    const submitReport = async () => {
        if (!reportQuestionId) return;
        try {
            setSubmittingReport(true);
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Please log in to submit a report.');
            let { data: memberData } = await supabase.from('members').select('id, institute_id').eq('auth_user_id', user.id).maybeSingle();
            if (!memberData && user.email) {
                const { data: emailMember } = await supabase.from('members').select('id, institute_id').eq('email', user.email).maybeSingle();
                memberData = emailMember;
            }
            if (!memberData) throw new Error('Member profile not found.');

            let apiSuccess = false;
            try {
                const response = await fetch(getApiUrl('/api/student/questions/report'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        questionId: reportQuestionId,
                        reportType: reportType,
                        comment: reportText,
                        memberId: memberData.id,
                        userId: user.id,
                        email: user.email
                    })
                });
                if (response.ok) apiSuccess = true;
            } catch (_) {}

            if (!apiSuccess) {
                const { error } = await supabase.from('question_reports').insert({
                    user_id: memberData.id,
                    question_id: reportQuestionId,
                    report_type: reportType,
                    comment: reportText,
                    status: 'open',
                    institute_id: memberData.institute_id
                });
                if (error) throw error;
            }

            setReportedQuestions(prev => new Set(prev).add(reportQuestionId));
            Alert.alert('Reported', 'Thank you! Your report has been submitted for review.');
            setReportModalVisible(false);
            setReportText('');
        } catch (err) {
            console.error('[QuizMode] Report error:', err);
            Alert.alert('Error', err.message || 'Failed to submit report.');
        } finally {
            setSubmittingReport(false);
        }
    };

    const renderQuestionItem = useCallback(({ item, index, deferWebView = false }) => {
        const isSelectedOption = answers[item.id];
        const effectiveMode = questionLanguageOverrides[item.id] || bilingualMode;
        const itemHasTelugu = hasTeluguText(item.question) || (item.options && item.options.some(opt => hasTeluguText(opt)));

        return (
            <ScrollView
                className="flex-1 py-2"
                contentContainerStyle={{ paddingBottom: 150 }} // Add extra padding for Bottom Bar
                nestedScrollEnabled={true}
            >
                {/* Question metadata */}
                <View className="flex-row justify-between items-center mb-2 px-4">
                    <View className="flex-row items-center gap-2">
                        <Text className="text-gray-500 text-xs font-bold">Question {index + 1} of {questions.length}</Text>

                    </View>
                    <View className="flex-row items-center gap-2">
                        <Text className="text-green-600 text-xs font-bold">+{item.marks} {item.marks === 1 ? 'Mark' : 'Marks'}</Text>
                        {exam?.negative_marking_enabled && (
                            <View className="bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                                <Text className="text-rose-600 text-[10px] font-bold">-{exam.negative_marks_per_question} Neg</Text>
                            </View>
                        )}
                        {quizMode && (
                            <TouchableOpacity
                                onPress={() => toggleBookmark(item.id)}
                                className={`flex-row items-center px-2 py-1 rounded-full border ${bookmarks.has(item.id) ? 'bg-amber-50 border-amber-300' : 'bg-white border-slate-200'}`}
                            >
                                <Ionicons
                                    name={bookmarks.has(item.id) ? 'bookmark' : 'bookmark-outline'}
                                    size={13}
                                    color={bookmarks.has(item.id) ? '#d97706' : '#64748b'}
                                />
                                <Text className={`text-[11px] font-bold ml-1 ${bookmarks.has(item.id) ? 'text-amber-700' : 'text-slate-600'}`}>
                                    {bookmarks.has(item.id) ? 'Saved' : 'Save'}
                                </Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </View>

                {/* Unified Question & Options with dividing line - Edge-to-edge (no wasted surrounding padding) */}
                <View className="bg-white border-y border-slate-200">
                    {/* Question Section */}
                    <View className="px-4 py-3">
                        <MathWebView
                            content={filterBilingualQuestion(item.question, effectiveMode)}
                            isQuestion={true}
                            fontSize={fontSizes.question}
                            style={{ minHeight: 24 }}
                            onScrollStatusChange={handleMathScrollStatusChange}
                            deferWebView={deferWebView}
                        />
                    </View>

                    {/* Line between Question and Options */}
                    <View className="h-px bg-slate-200" />

                    {/* Options list with line between each */}
                    <View>
                        {item.options.map((opt, idx) => {
                            const hasExplanationBelow = quizMode && isSelectedOption !== undefined;
                            return (
                                <OptionCard
                                    key={idx}
                                    item={item}
                                    index={idx}
                                    isLast={!hasExplanationBelow && idx === item.options.length - 1}
                                    isSelectedOption={isSelectedOption}
                                    handleOptionSelect={handleOptionSelect}
                                    quizMode={quizMode}
                                    isTablet={isTablet}
                                    fontSize={fontSizes.option}
                                    bilingualMode={effectiveMode}
                                    disabled={isTimeExpired || submitting}
                                    deferWebView={deferWebView}
                                />
                            );
                        })}
                    </View>

                    {/* Explanation & Instant Report Box (Quiz Mode Only) - seamlessly attached inside container */}
                    {quizMode && isSelectedOption !== undefined && (
                        <View className="bg-blue-50/60 px-4 py-3 border-t border-slate-100">
                            <View className="flex-row items-center justify-between mb-1.5">
                                <View className="flex-row items-center">
                                    <Ionicons name="information-circle" size={16} color="#2563EB" />
                                    <Text className="text-blue-700 font-bold ml-1.5 text-xs uppercase tracking-wider">Explanation</Text>
                                </View>
                                <View className="flex-row items-center gap-2">
                                    <TouchableOpacity
                                        onPress={() => openReportModal(item.id)}
                                        className={`flex-row items-center px-2.5 py-1 rounded-full border ${reportedQuestions.has(item.id) ? 'bg-emerald-50 border-emerald-300' : 'bg-white border-rose-200'}`}
                                    >
                                        <Ionicons
                                            name={reportedQuestions.has(item.id) ? 'checkmark-circle' : 'flag-outline'}
                                            size={12}
                                            color={reportedQuestions.has(item.id) ? '#059669' : '#e11d48'}
                                        />
                                        <Text className={`text-[11px] font-bold ml-1 ${reportedQuestions.has(item.id) ? 'text-emerald-700' : 'text-rose-600'}`}>
                                            {reportedQuestions.has(item.id) ? 'Reported' : 'Report Issue'}
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                            {item.explanation ? (
                                <MathWebView
                                    content={filterBilingualExplanation(item.explanation, effectiveMode)}
                                    fontSize={fontSizes.explanation}
                                    style={{ minHeight: 20, backgroundColor: 'transparent' }}
                                    onScrollStatusChange={handleMathScrollStatusChange}
                                    deferWebView={deferWebView}
                                />
                            ) : (
                                <Text className="text-slate-500 text-xs italic">No explanation provided for this question.</Text>
                            )}
                        </View>
                    )}
                </View>

                {/* Helpful Clear Response Tip when an option is selected */}
                {!quizMode && isSelectedOption !== undefined && (
                    <View className="flex-row items-center justify-center mt-3 px-4 opacity-70">
                        <Ionicons name="information-circle-outline" size={13} color="#94a3b8" />
                        <Text className="text-slate-400 text-[11px] font-medium ml-1">
                            Double tap selected option to clear response
                        </Text>
                    </View>
                )}
            </ScrollView>
        );
    }, [answers, questionLanguageOverrides, bilingualMode, fontSizes, quizMode, isTablet, exam, questions.length, isTimeExpired, submitting, handleOptionSelect, handleMathScrollStatusChange, bookmarks, reportedQuestions, toggleBookmark, openReportModal]);

    if (loading) {
        return (
            <View className="flex-1 justify-center items-center bg-white">
                <ActivityIndicator size="large" color="#2563EB" />
            </View>
        );
    }


    return (
        <SafeAreaView className="flex-1 bg-gray-50">
            <Stack.Screen options={{ headerShown: false }} />



            {/* Custom Header (Replaces Stack Header for better control/Palette) */}
            <View className="bg-slate-800 pt-12 pb-4 px-4 flex-row justify-between items-center shadow-md">
                <TouchableOpacity onPress={() => setShowPalette(true)} className="p-2">
                    <Ionicons name="grid-outline" size={24} color="white" />
                </TouchableOpacity>
                <Text className="text-white font-bold text-lg" numberOfLines={1} style={{ maxWidth: '50%' }}>
                    {exam?.title}
                </Text>
                <View className="flex-row items-center gap-2">
                    <TouchableOpacity onPress={() => setIsPaused(!isPaused)} className="p-1">
                        <Ionicons name={isPaused ? "play" : "pause"} size={22} color="white" />
                    </TouchableOpacity>
                    <View className="bg-slate-700 px-2 py-1 rounded border border-slate-600">
                        <Text className="text-white font-mono font-bold">{formatTime(timeLeft)}</Text>
                    </View>
                </View>
            </View>

            {/* Sub-Header: Submit, Language Toggle & Text Size */}
            <View className="flex-row justify-between items-center px-4 py-2 bg-blue-50 border-b border-blue-100">
                <View className="flex-row items-center gap-1.5">
                    {isMistakeMode && (
                        <View className="bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300">
                            <Text className="text-amber-800 text-[10px] font-bold">🎯 MISTAKES</Text>
                        </View>
                    )}
                    <Text className="text-blue-800 text-xs font-semibold">
                        {Object.keys(answers).length}/{questions.length}
                    </Text>
                </View>

                {/* Center: Bilingual Language Segmented Toggle - Only shown for exams with bilingual questions */}
                {isBilingualExam && (
                    <View className="flex-row bg-white rounded-lg p-0.5 border border-blue-200 shadow-sm">
                        {[
                            { key: 'both', label: 'Both' },
                            { key: 'en', label: 'Eng' },
                            { key: 'te', label: 'తెలుగు' }
                        ].map(item => (
                            <TouchableOpacity
                                key={item.key}
                                onPress={() => updateBilingualMode(item.key)}
                                className={`px-2.5 py-0.5 rounded ${bilingualMode === item.key ? 'bg-blue-600' : 'bg-transparent'}`}
                            >
                                <Text className={`text-[11px] font-bold ${bilingualMode === item.key ? 'text-white' : 'text-slate-600'}`}>
                                    {item.label}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                )}

                <View className="flex-row items-center gap-2">
                    <TouchableOpacity
                        onPress={() => setShowFontSizeModal(true)}
                        className="px-2 py-1 rounded-lg bg-white border border-blue-200"
                    >
                        <Text className="text-blue-600 font-bold text-xs">A±</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={() => handleSubmit(false)}
                        disabled={submitting}
                        className="bg-blue-600 px-3.5 py-1.5 rounded-full"
                    >
                        {submitting ? (
                            <ActivityIndicator color="white" size="small" />
                        ) : (
                            <Text className="text-white font-bold text-xs">SUBMIT</Text>
                        )}
                    </TouchableOpacity>
                </View>
            </View>

            {/* Pause Overlay */}
            {isPaused && (
                <View className="absolute top-0 left-0 right-0 bottom-0 bg-black/95 z-50 items-center justify-center">
                    <View className="items-center px-8">
                        <Ionicons name="pause-circle" size={80} color="#94a3b8" />
                        <Text className="text-white text-2xl font-bold mt-6 mb-2">Exam Paused</Text>
                        <Text className="text-slate-400 text-center text-sm mb-8 leading-6">
                            Your timer is paused. Your answers have been saved.{"\n"}
                            Tap "Resume" when ready to continue.
                        </Text>
                        <TouchableOpacity
                            onPress={() => setIsPaused(false)}
                            className="bg-green-600 px-8 py-4 rounded-xl flex-row items-center gap-3"
                            style={{ shadowColor: '#16a34a', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8 }}
                        >
                            <Ionicons name="play" size={20} color="white" />
                            <Text className="text-white font-bold text-lg">Resume Exam</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            {/* Main Content: Native Pager for reliable 1-page swipe & bounded WebView window */}
            <QuestionPager
                ref={pagerRef}
                pagerKey={`take-${id}-${questions.length}`}
                data={questions}
                keyExtractor={item => String(item.id)}
                currentIndex={currentIndex}
                onIndexChange={setCurrentIndex}
                scrollEnabled={!isMathScrolling}
                renderPage={renderQuestionItem}
                onProgrammaticNavigate={() => handleMathScrollStatusChange(false)}
            />

            {/* Bottom Bar: Navigation Palette */}
            <View
                className="absolute bottom-0 left-0 right-0 bg-white border-t border-gray-100 px-4 pt-3 flex-row justify-between items-center shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] z-50"
                style={{ paddingBottom: Math.max(insets.bottom, 12) + 8 }}
            >
                <TouchableOpacity
                    disabled={currentIndex === 0}
                    onPress={() => stepQuestion(-1)}
                    className={`flex-row items-center px-4 py-3 rounded-xl border ${currentIndex === 0 ? 'border-gray-200 bg-gray-50' : 'border-blue-200 bg-blue-50'}`}
                >
                    <Ionicons name="arrow-back" size={20} color={currentIndex === 0 ? "#cbd5e1" : "#2563EB"} />
                    <Text className={`font-semibold ml-2 ${currentIndex === 0 ? 'text-gray-400' : 'text-blue-600'}`}>Prev</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={toggleMarkReview}
                    className="flex-row items-center justify-center mx-2"
                >
                    <View className={`px-4 py-3 rounded-xl border flex-row items-center gap-2 ${marked.has(currentIndex) ? 'bg-purple-100 border-purple-200' : 'bg-gray-50 border-gray-200'}`}>
                        <Ionicons
                            name={marked.has(currentIndex) ? "bookmark" : "bookmark-outline"}
                            size={18}
                            color={marked.has(currentIndex) ? "#9333ea" : "#64748b"}
                        />
                        <Text className={`font-semibold text-sm ${marked.has(currentIndex) ? 'text-purple-700' : 'text-slate-500'}`}>
                            {marked.has(currentIndex) ? "Reviewing" : "Review"}
                        </Text>
                    </View>
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={() => {
                        if (currentIndex < questions.length - 1) {
                            stepQuestion(1);
                        } else {
                            handleSubmit();
                        }
                    }}
                    className={`flex-row items-center px-4 py-3 rounded-xl ${currentIndex === questions.length - 1 ? 'bg-green-600 shadow-md shadow-green-300' : 'bg-blue-600 shadow-md shadow-blue-300'}`}
                >
                    <Text className="font-bold text-white mr-2">
                        {currentIndex === questions.length - 1 ? 'Submit' : 'Next'}
                    </Text>
                    <Ionicons
                        name={currentIndex === questions.length - 1 ? "checkmark-circle" : "arrow-forward"}
                        size={20}
                        color="white"
                    />
                </TouchableOpacity>
            </View>

            {/* Mode Selection Modal */}
            <Modal
                visible={showModeSelect}
                transparent={true}
                animationType="fade"
                onRequestClose={() => {
                    setShowModeSelect(false);
                    if (router.canGoBack()) router.back();
                    else router.replace('/(drawer)/home');
                }}
            >
                <View className="flex-1 bg-black/80 justify-center items-center px-6">
                    <View className="bg-white rounded-2xl p-6 w-full max-w-sm">
                        <Text className="text-xl font-bold text-slate-800 mb-2 text-center">Choose Exam Mode</Text>
                        <Text className="text-slate-500 text-center mb-6">
                            How would you like to take this exam?
                        </Text>

                        <TouchableOpacity
                            onPress={() => {
                                setQuizMode(false);
                                setShowModeSelect(false);
                            }}
                            className="bg-blue-600 p-4 rounded-xl mb-3 flex-row items-center"
                        >
                            <View className="w-10 h-10 rounded-full bg-blue-500 items-center justify-center mr-4">
                                <Ionicons name="document-text" size={20} color="white" />
                            </View>
                            <View className="flex-1">
                                <Text className="text-white font-bold text-lg">Exam Mode</Text>
                                <Text className="text-blue-100 text-xs">Standard format. Submit at the end to see results.</Text>
                            </View>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => {
                                setQuizMode(true);
                                setShowModeSelect(false);
                            }}
                            className="bg-purple-600 p-4 rounded-xl flex-row items-center mb-3"
                        >
                            <View className="w-10 h-10 rounded-full bg-purple-500 items-center justify-center mr-4">
                                <Ionicons name="flash" size={20} color="white" />
                            </View>
                            <View className="flex-1">
                                <Text className="text-white font-bold text-lg">Quiz Mode</Text>
                                <Text className="text-purple-100 text-xs">Immediate feedback. Answers are locked once selected.</Text>
                            </View>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => {
                                setShowModeSelect(false);
                                if (router.canGoBack()) router.back();
                                else router.replace('/(drawer)/home');
                            }}
                            className="py-3 rounded-xl border border-slate-200 bg-slate-50 items-center justify-center flex-row"
                        >
                            <Ionicons name="arrow-back" size={16} color="#475569" style={{ marginRight: 6 }} />
                            <Text className="text-slate-600 font-bold text-sm">Go Back</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>


            {/* Text Size Modal */}
            <Modal
                visible={showFontSizeModal}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setShowFontSizeModal(false)}
            >
                <TouchableOpacity
                    activeOpacity={1}
                    onPress={() => setShowFontSizeModal(false)}
                    className="flex-1 bg-black/60 justify-center items-center px-4"
                >
                    <TouchableOpacity activeOpacity={1} className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-xl">
                        <View className="flex-row justify-between items-center mb-3">
                            <View className="flex-row items-center gap-2">
                                <Ionicons name="text" size={22} color="#2563EB" />
                                <Text className="text-lg font-bold text-slate-800">Reading Text Size</Text>
                            </View>
                            <TouchableOpacity onPress={() => setShowFontSizeModal(false)} className="p-1 rounded-full bg-slate-100">
                                <Ionicons name="close" size={18} color="#64748b" />
                            </TouchableOpacity>
                        </View>

                        <Text className="text-xs text-slate-500 mb-5">
                            {isTablet ? 'Optimized for tablets. Choose your preferred text scale:' : 'Choose your preferred text size for questions & options:'}
                        </Text>

                        <View className="flex-row gap-2.5 mb-5">
                            {[
                                { key: 'normal', label: 'Default', sizeLabel: isTablet ? '20px' : '16px' },
                                { key: 'large', label: 'Large', sizeLabel: isTablet ? '23px' : '18px' },
                                { key: 'xl', label: 'Extra Large', sizeLabel: isTablet ? '26px' : '21px' },
                            ].map((opt) => (
                                <TouchableOpacity
                                    key={opt.key}
                                    onPress={() => updateFontSize(opt.key)}
                                    className={`flex-1 py-3 px-2 rounded-xl items-center border-2 ${
                                        fontSizeLevel === opt.key
                                            ? 'bg-blue-50 border-blue-600'
                                            : 'bg-slate-50 border-slate-200'
                                    }`}
                                >
                                    <Text className={`font-bold text-base mb-0.5 ${fontSizeLevel === opt.key ? 'text-blue-700' : 'text-slate-700'}`}>
                                        {opt.key === 'normal' ? 'A' : opt.key === 'large' ? 'A+' : 'A++'}
                                    </Text>
                                    <Text className={`text-[11px] font-semibold ${fontSizeLevel === opt.key ? 'text-blue-700' : 'text-slate-500'}`}>
                                        {opt.label}
                                    </Text>
                                    <Text className="text-[10px] text-slate-400 mt-0.5">
                                        {opt.sizeLabel}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <TouchableOpacity
                            onPress={() => setShowFontSizeModal(false)}
                            className="bg-blue-600 py-3 rounded-xl items-center"
                        >
                            <Text className="text-white font-bold text-sm">Done</Text>
                        </TouchableOpacity>
                    </TouchableOpacity>
                </TouchableOpacity>
            </Modal>

            {/* Question Palette Modal */}
            <Modal
                visible={showPalette}
                animationType="fade"
                presentationStyle="pageSheet"
                onRequestClose={() => setShowPalette(false)}
            >
                <View className="flex-1 bg-white">
                    <View className="px-4 pb-4 pt-12 border-b border-gray-200 flex-row justify-between items-center bg-gray-50">
                        <Text className="font-bold text-lg text-slate-800">Question Palette</Text>
                        <TouchableOpacity onPress={() => setShowPalette(false)} className="p-2 bg-gray-200 rounded-full">
                            <Ionicons name="close" size={20} color="#333" />
                        </TouchableOpacity>
                    </View>

                    {/* Legend / Status Filter Chips */}
                    <View className="flex-row gap-2 p-3 border-b border-gray-100 justify-center bg-white flex-wrap">
                        {(() => {
                            let quizCorrect = 0;
                            let quizIncorrect = 0;
                            if (quizMode) {
                                questions.forEach(q => {
                                    const a = answers[q.id];
                                    if (a !== undefined) {
                                        if (a === q.correctAnswerIndex) quizCorrect++;
                                        else quizIncorrect++;
                                    }
                                });
                            }

                            const filterTabs = quizMode ? [
                                { key: 'all', label: `All (${questions.length})`, activeBg: 'bg-slate-800', inactiveBg: 'bg-slate-100 text-slate-700' },
                                { key: 'correct', label: `Correct (${quizCorrect})`, activeBg: 'bg-emerald-600', inactiveBg: 'bg-emerald-50 text-emerald-800 border border-emerald-200' },
                                { key: 'incorrect', label: `Incorrect (${quizIncorrect})`, activeBg: 'bg-rose-600', inactiveBg: 'bg-rose-50 text-rose-800 border border-rose-200' },
                                { key: 'skipped', label: `Skipped (${Math.max(0, questions.length - Object.keys(answers).length)})`, activeBg: 'bg-gray-700', inactiveBg: 'bg-gray-100 text-gray-700 border border-gray-200' },
                                { key: 'review', label: `Review (${marked.size})`, activeBg: 'bg-purple-600', inactiveBg: 'bg-purple-50 text-purple-800 border border-purple-200' }
                            ] : [
                                { key: 'all', label: `All (${questions.length})`, activeBg: 'bg-slate-800', inactiveBg: 'bg-slate-100 text-slate-700' },
                                { key: 'answered', label: `Answered (${Object.keys(answers).length})`, activeBg: 'bg-emerald-600', inactiveBg: 'bg-emerald-50 text-emerald-800 border border-emerald-200' },
                                { key: 'review', label: `Review (${marked.size})`, activeBg: 'bg-purple-600', inactiveBg: 'bg-purple-50 text-purple-800 border border-purple-200' },
                                { key: 'skipped', label: `Skipped (${Math.max(0, questions.length - Object.keys(answers).length)})`, activeBg: 'bg-gray-700', inactiveBg: 'bg-gray-100 text-gray-700 border border-gray-200' }
                            ];

                            return filterTabs.map(tab => {
                                const isActive = paletteFilter === tab.key;
                                return (
                                    <TouchableOpacity
                                        key={tab.key}
                                        onPress={() => setPaletteFilter(tab.key)}
                                        className={`px-3 py-1.5 rounded-full ${isActive ? tab.activeBg : tab.inactiveBg}`}
                                    >
                                        <Text className={`text-xs font-bold ${isActive ? 'text-white' : ''}`}>
                                            {tab.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            });
                        })()}
                    </View>

                    <ScrollView className="flex-1 p-4">
                        <View className="flex-row flex-wrap gap-3 justify-center">
                            {questions.map((q, idx) => {
                                const isAnswered = answers[q.id] !== undefined;
                                const isReview = marked.has(idx);
                                const isSkipped = !isAnswered;
                                const isCurrent = currentIndex === idx;
                                const isCorrect = isAnswered && answers[q.id] === q.correctAnswerIndex;
                                const isIncorrect = isAnswered && answers[q.id] !== q.correctAnswerIndex;

                                if (quizMode) {
                                    if (paletteFilter === 'correct' && !isCorrect) return null;
                                    if (paletteFilter === 'incorrect' && !isIncorrect) return null;
                                    if (paletteFilter === 'review' && !isReview) return null;
                                    if (paletteFilter === 'skipped' && !isSkipped) return null;
                                } else {
                                    if (paletteFilter === 'answered' && !isAnswered) return null;
                                    if (paletteFilter === 'review' && !isReview) return null;
                                    if (paletteFilter === 'skipped' && !isSkipped) return null;
                                }

                                let bgColor = 'bg-gray-100';
                                let textColor = 'text-gray-600';
                                let borderColor = 'border-transparent';

                                if (quizMode) {
                                    if (isReview) {
                                        bgColor = 'bg-purple-100';
                                        textColor = 'text-purple-700';
                                        borderColor = 'border-purple-300';
                                    } else if (isCorrect) {
                                        bgColor = 'bg-emerald-100';
                                        textColor = 'text-emerald-700';
                                        borderColor = 'border-emerald-300';
                                    } else if (isIncorrect) {
                                        bgColor = 'bg-rose-100';
                                        textColor = 'text-rose-700';
                                        borderColor = 'border-rose-300';
                                    }
                                } else {
                                    if (isReview) {
                                        bgColor = 'bg-purple-100';
                                        textColor = 'text-purple-700';
                                        borderColor = 'border-purple-300';
                                    } else if (isAnswered) {
                                        bgColor = 'bg-green-100';
                                        textColor = 'text-green-700';
                                        borderColor = 'border-green-300';
                                    }
                                }

                                if (isCurrent) {
                                    borderColor = 'border-blue-600';
                                }

                                return (
                                    <TouchableOpacity
                                        key={idx}
                                        onPress={() => {
                                            setShowPalette(false);
                                            setTimeout(() => {
                                                scrollToQuestion(idx, false);
                                            }, 50);
                                        }}
                                        className={`w-12 h-12 rounded-xl items-center justify-center border-2 relative ${bgColor} ${borderColor}`}
                                    >
                                        <Text className={`font-bold ${textColor}`}>{idx + 1}</Text>
                                        {quizMode && isCorrect && (
                                            <Ionicons name="checkmark-circle" size={13} color="#059669" style={{ position: 'absolute', top: 2, right: 2 }} />
                                        )}
                                        {quizMode && isIncorrect && (
                                            <Ionicons name="close-circle" size={13} color="#e11d48" style={{ position: 'absolute', top: 2, right: 2 }} />
                                        )}
                                        {isReview && (
                                            <Ionicons name="bookmark" size={11} color="#9333ea" style={{ position: 'absolute', top: 2, left: 2 }} />
                                        )}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </ScrollView>
                </View>
            </Modal>
            {/* Submitting / Time's Up Loading Overlay */}
            <Modal visible={submitting && !showSuccessModal} transparent={true} animationType="fade">
                <View className="flex-1 justify-center items-center px-6" style={{ backgroundColor: 'rgba(15, 23, 42, 0.75)' }}>
                    <View className="bg-white rounded-2xl p-6 items-center shadow-2xl w-full max-w-xs">
                        <ActivityIndicator size="large" color="#2563EB" />
                        <Text className="text-slate-800 font-bold text-base mt-4 text-center">
                            {timeLeft <= 0 ? "Time's Up!" : "Submitting Exam..."}
                        </Text>
                        <Text className="text-slate-500 text-xs text-center mt-1 leading-relaxed">
                            Please wait while we evaluate your answers and prepare your score card...
                        </Text>
                    </View>
                </View>
            </Modal>

            {/* Confirmation Modal */}
            <ConfirmationModal
                visible={confirmVisible}
                title={confirmConfig.title}
                message={confirmConfig.message}
                onConfirm={confirmConfig.onConfirm}
                onCancel={() => setConfirmVisible(false)}
                type={confirmConfig.type}
            />
            {/* Success Modal */}
            <SubmissionModal
                visible={showSuccessModal}
                score={finalScore}
                totalMarks={questions.reduce((sum, q) => sum + (q.marks || 1), 0)}
                stats={submissionStats}
                showAnswers={exam?.show_answers !== false}
                onReview={() => {
                    setShowSuccessModal(false);
                    router.replace({ pathname: `/exam/${id}/review`, params: { id: id } });
                }}
                onGoBack={() => {
                    setShowSuccessModal(false);
                    router.back();
                }}
            />
            {/* Instant Report Issue Modal (Quiz Mode) */}
            <Modal
                visible={reportModalVisible}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setReportModalVisible(false)}
            >
                <View className="flex-1 justify-center items-center bg-black/50 px-4">
                    <View className="bg-white rounded-2xl p-6 w-full max-w-sm">
                        <View className="flex-row justify-between items-center mb-4">
                            <Text className="text-lg font-bold text-slate-800">Report Issue</Text>
                            <TouchableOpacity onPress={() => setReportModalVisible(false)}>
                                <Ionicons name="close" size={24} color="#94a3b8" />
                            </TouchableOpacity>
                        </View>

                        <Text className="text-sm font-bold text-slate-800 mb-2">Issue Type</Text>
                        <View className="relative z-10 mb-4">
                            <TouchableOpacity
                                onPress={() => setShowReportTypeDropdown(!showReportTypeDropdown)}
                                className="flex-row justify-between items-center border border-gray-300 rounded-lg p-3 bg-white"
                            >
                                <Text className="text-slate-700 text-sm" numberOfLines={1}>{reportType}</Text>
                                <Ionicons name={showReportTypeDropdown ? 'chevron-up' : 'chevron-down'} size={16} color="#64748b" />
                            </TouchableOpacity>

                            {showReportTypeDropdown && (
                                <View className="absolute top-full left-0 right-0 bg-white border border-gray-200 rounded-lg mt-1 shadow-lg overflow-hidden">
                                    {reportOptions.map((option, idx) => (
                                        <TouchableOpacity
                                            key={idx}
                                            onPress={() => {
                                                setReportType(option);
                                                setShowReportTypeDropdown(false);
                                            }}
                                            className={`p-3 border-b border-gray-100 ${option === reportType ? 'bg-blue-50' : 'bg-white'}`}
                                        >
                                            <Text className={`text-sm ${option === reportType ? 'text-blue-700 font-medium' : 'text-slate-700'}`}>
                                                {option}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            )}
                        </View>

                        <Text className="text-sm font-bold text-slate-800 mb-2">Details</Text>
                        <TextInput
                            className="bg-white border border-gray-300 rounded-lg p-3 h-24 text-start mb-6"
                            multiline
                            textAlignVertical="top"
                            placeholder="Describe the issue..."
                            value={reportText}
                            onChangeText={setReportText}
                        />

                        <View className="flex-row justify-end gap-3">
                            <TouchableOpacity
                                disabled={submittingReport}
                                onPress={() => setReportModalVisible(false)}
                                className="px-5 py-2.5 rounded-lg border border-gray-300 bg-white"
                            >
                                <Text className="text-slate-700 font-medium">Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                disabled={submittingReport}
                                onPress={submitReport}
                                className="px-5 py-2.5 rounded-lg bg-red-500"
                            >
                                {submittingReport ? (
                                    <ActivityIndicator size="small" color="white" />
                                ) : (
                                    <Text className="text-white font-bold">Submit Report</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}
