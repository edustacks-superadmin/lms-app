
import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { View, Text, ActivityIndicator, Alert, SafeAreaView, TouchableOpacity, ScrollView, useWindowDimensions, Modal, BackHandler, TextInput, Linking, Share } from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { supabase } from '../../../lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import MathWebView from '../../../components/MathWebView';
import QuestionPager from '../../../components/QuestionPager';
import PerformanceBreakdownSheet from '../../../components/PerformanceBreakdownSheet';
import ExamAiAnalysisSheet from '../../../components/ExamAiAnalysisSheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ScreenCapture from 'expo-screen-capture';
import { isScreenshotProtectionEnabled } from '../../../lib/configService';
import { filterBilingualQuestion, filterBilingualOption, filterBilingualExplanation, isExamBilingual, hasTeluguText } from '../../../utils/bilingualHelper';
import { getApiUrl, ORG_CONFIG } from '../../../config/organization';
import { orderExamItems } from '../../../lib/examQuestionOrder';
import { buildGoogleQuestionQuery, buildQuestionWebSlug } from '../../../utils/ebookletHelpers';
import { trackGoogleTopicTap } from '../../../lib/confusionTracker';

export default function ExamReviewScreen() {
    const { id } = useLocalSearchParams();
        const router = useRouter();
    const { width, height: windowHeight } = useWindowDimensions();
    const isTablet = Math.min(width, windowHeight) >= 600 || width >= 768;
    const insets = useSafeAreaInsets();

    // Font size state: 'normal' | 'large' | 'xl'
    const [fontSizeLevel, setFontSizeLevel] = useState('normal');
    const [showFontSizeModal, setShowFontSizeModal] = useState(false);
    const [showBreakdownModal, setShowBreakdownModal] = useState(false);
    const [showAiAnalysisModal, setShowAiAnalysisModal] = useState(false);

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

    const [loading, setLoading] = useState(true);
    const [isReviewDisabled, setIsReviewDisabled] = useState(false);
    const [exam, setExam] = useState(null);
    const [questions, setQuestions] = useState([]);
    const [attempt, setAttempt] = useState(null);
    const [userAnswers, setUserAnswers] = useState({}); // { questionId: { optionIndex, isCorrect } }
    const [peerStats, setPeerStats] = useState({});
    const [peerTotalAttempts, setPeerTotalAttempts] = useState(0);

    const reviewStats = useMemo(() => {
        let correct = 0;
        let incorrect = 0;
        let unattempted = 0;

        questions.forEach(q => {
            const ans = userAnswers[q.id];
            const isAttempted = ans?.selected_option_index !== undefined && ans?.selected_option_index !== null;
            if (!isAttempted) {
                unattempted++;
            } else if (ans.is_correct) {
                correct++;
            } else {
                incorrect++;
            }
        });

        return { correct, incorrect, unattempted };
    }, [questions, userAnswers]);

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

    // Palette filter state: 'all' | 'correct' | 'incorrect' | 'unattempted' | 'bookmarked'
    const [paletteFilter, setPaletteFilter] = useState('all');

    // Active review filter stepping: 'all' | 'incorrect' | 'unattempted' | 'correct' | 'bookmarked'
    const [activeFilter, setActiveFilter] = useState('all');
    const [bookmarks, setBookmarks] = useState(new Set());

    const matchesReviewFilter = useCallback((q, filterKey) => {
        if (filterKey === 'bookmarked') return bookmarks.has(q.id);
        const ans = userAnswers[q.id];
        const isAttempted = ans?.selected_option_index !== undefined && ans?.selected_option_index !== null;
        if (filterKey === 'correct') return isAttempted && !!ans.is_correct;
        if (filterKey === 'incorrect') return isAttempted && !ans.is_correct;
        if (filterKey === 'unattempted') return !isAttempted;
        return true;
    }, [bookmarks, userAnswers]);

    const bookmarkedCount = useMemo(
        () => questions.reduce((acc, q) => acc + (bookmarks.has(q.id) ? 1 : 0), 0),
        [questions, bookmarks]
    );

    const numberedQuestions = useMemo(
        () => questions.map((q, idx) => ({ ...q, _originalNumber: idx + 1, _originalIndex: idx })),
        [questions]
    );

    const filteredQuestions = useMemo(() => {
        if (activeFilter === 'all') return numberedQuestions;
        return numberedQuestions.filter(q => matchesReviewFilter(q, activeFilter));
    }, [numberedQuestions, activeFilter, matchesReviewFilter]);

    const selectFilter = (nextFilter) => {
        setCurrentIndex(0);
        setActiveFilter(nextFilter);
    };

    // Handle Practice Mistakes
    const handlePracticeMistakes = () => {
        const mistakeIds = questions
            .filter(q => userAnswers[q.id]?.selected_option_index !== undefined && !userAnswers[q.id]?.is_correct)
            .map(q => q.id);

        if (mistakeIds.length === 0) {
            Alert.alert("Awesome Job!", "You don't have any incorrect answers to practice!");
            return;
        }

        router.push({
            pathname: `/exam/${id}/take`,
            params: {
                mode: 'mistakes',
                mistakeIds: mistakeIds.join(','),
                courseId: exam?.course_id || ''
            }
        });
    };

    const [currentIndex, setCurrentIndex] = useState(0);
    const pagerRef = useRef(null);
    const [showPalette, setShowPalette] = useState(false);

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

    const { attemptId } = useLocalSearchParams();

    // Screenshot Protection for Exam Review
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

    // Reporting State
    const [reportModalVisible, setReportModalVisible] = useState(false);
    const [reportText, setReportText] = useState('');
    const [reportQuestionId, setReportQuestionId] = useState(null);

    const [submittingReport, setSubmittingReport] = useState(false);

    // Report Type State
    const [reportType, setReportType] = useState('Flag Content (Inappropriate/Irrelevant)');
    const [showReportTypeDropdown, setShowReportTypeDropdown] = useState(false);
    const reportOptions = [
        "Flag Content (Inappropriate/Irrelevant)",
        "Question Error (Wrong answer/Typo)",
        "General Feedback"
    ];

    useEffect(() => {
        if (id) {
            fetchReviewData();
        }
    }, [id, attemptId]);

    const fetchReviewData = async () => {
        try {
            // 1. Fetch User, Exam Details, and Question Links IN PARALLEL
            const [userRes, examRes, qLinksRes] = await Promise.all([
                supabase.auth.getUser(),
                supabase.from('exams').select('*').eq('id', id).single(),
                supabase.from('exam_questions')
                    .select('question_id, marks, section_id, is_mandatory')
                    .eq('exam_id', id)
                    .order('order', { ascending: true })
                    .order('id', { ascending: true })
            ]);

            const user = userRes?.data?.user;
            if (!user) throw new Error("User not found");

            if (examRes.error) throw examRes.error;
            setExam(examRes.data);

            // Guard: If admin disabled "Show Answers", block review
            if (examRes.data && (examRes.data.show_answers === false || examRes.data.show_answers === 0 || examRes.data.show_answers === 'false')) {
                setIsReviewDisabled(true);
                setLoading(false);
                return;
            }

            if (qLinksRes.error) throw qLinksRes.error;
            const qLinks = qLinksRes.data || [];

            if (qLinks.length === 0) {
                setQuestions([]);
                setLoading(false);
                return;
            }

            const questionIds = qLinks.map(link => link.question_id);

            // 2. Fetch Member Data
            let { data: memberData } = await supabase.from('members').select('id').eq('auth_user_id', user.id).single();
            if (!memberData) {
                const { data: emailMember } = await supabase.from('members').select('id').eq('email', user.email).single();
                memberData = emailMember;
            }

            // 3. Fetch Attempt
            let attemptData;
            if (attemptId) {
                // Fetch specific attempt
                const { data, error } = await supabase
                    .from('exam_attempts')
                    .select('*')
                    .eq('id', attemptId)
                    .single();

                if (error) throw error;
                attemptData = data;
            } else {
                // Fetch Latest Attempt (Default)
                if (memberData) {
                    const { data, error } = await supabase
                        .from('exam_attempts')
                        .select('*')
                        .eq('exam_id', id)
                        .eq('member_id', memberData.id)
                        .order('submitted_at', { ascending: false })
                        .limit(1)
                        .single();

                    if (!error && data) {
                        attemptData = data;
                    }
                }
            }

            if (!attemptData) {
                console.warn("Review: No attempt data found for exam_id:", id, "member_id:", memberData?.id, "attemptId:", attemptId);
                throw new Error("No attempt found. Please take the exam first.");
            }

            setAttempt(attemptData);

            // 4. Fetch Answers, Questions, Options, and Bookmarks in parallel (chunked by 150 IDs to prevent Supabase 1,000-row truncation on question_options after 250 questions)
            const CHUNK_SIZE = 150;
            const idChunks = [];
            for (let i = 0; i < questionIds.length; i += CHUNK_SIZE) {
                idChunks.push(questionIds.slice(i, i + CHUNK_SIZE));
            }

            const [answersRes, chunkResults] = await Promise.all([
                supabase
                    .from('exam_answers')
                    .select('question_id, selected_option_index, is_correct')
                    .eq('attempt_id', attemptData.id)
                    .order('id', { ascending: true })
                    .range(0, Math.max(999, questionIds.length)),
                Promise.all(idChunks.map(async (chunkIds) => {
                    const [questionsRes, optionsRes, bookmarkRes] = await Promise.all([
                        supabase
                            .from('questions')
                            .select('id, question_text, question_type, explanation, subject_id')
                            .in('id', chunkIds),
                        supabase
                            .from('question_options')
                            .select('id, question_id, option_text, option_label, is_correct')
                            .in('question_id', chunkIds)
                            .range(0, 999),
                        memberData ? supabase
                            .from('bookmarks')
                            .select('question_id')
                            .eq('member_id', memberData.id)
                            .in('question_id', chunkIds) : Promise.resolve({ data: [] })
                    ]);
                    if (questionsRes.error) throw questionsRes.error;
                    if (optionsRes.error) throw optionsRes.error;
                    return {
                        questions: questionsRes.data || [],
                        options: optionsRes.data || [],
                        bookmarks: bookmarkRes?.data || []
                    };
                }))
            ]);

            if (answersRes.error) throw answersRes.error;

            const answerData = answersRes.data || [];
            const questionsData = chunkResults.flatMap(r => r.questions);
            const optionsData = chunkResults.flatMap(r => r.options);
            const bookmarkData = chunkResults.flatMap(r => r.bookmarks);

            if (bookmarkData && bookmarkData.length > 0) {
                setBookmarks(new Set(bookmarkData.map(b => b.question_id)));
            }

            // Map answers for easy lookup
            const answerMap = {};
            answerData.forEach(ans => {
                answerMap[ans.question_id] = {
                    selected_option_index: ans.selected_option_index,
                    is_correct: ans.is_correct
                };
            });
            setUserAnswers(answerMap);

            // D. Map options
            const optionsMap = {};
            (optionsData || []).forEach(opt => {
                if (!optionsMap[opt.question_id]) optionsMap[opt.question_id] = [];
                optionsMap[opt.question_id].push(opt);
            });

            // Fallback: If exam_answers table is empty or has nulls, recover answers from attemptData.answers JSON
            if (attemptData.answers && typeof attemptData.answers === 'object') {
                let recovered = false;
                Object.entries(attemptData.answers).forEach(([qIdStr, optIdx]) => {
                    const qId = parseInt(qIdStr, 10);
                    if (optIdx !== null && optIdx !== undefined) {
                        const existing = answerMap[qId];
                        if (!existing || existing.selected_option_index === null || existing.selected_option_index === undefined) {
                            const qOpts = optionsMap[qId] || [];
                            const sortedOpts = qOpts.slice().sort((a, b) => (a.option_label || '').localeCompare(b.option_label || ''));
                            const isCorrect = sortedOpts[optIdx]?.is_correct || false;
                            answerMap[qId] = {
                                selected_option_index: optIdx,
                                is_correct: isCorrect
                            };
                            recovered = true;
                        }
                    }
                });
                if (recovered) {
                    setUserAnswers({ ...answerMap });
                }
            }

            // D.1 Fetch Subjects
            const subjectIds = [...new Set(questionsData.map(q => q.subject_id).filter(Boolean))];
            let subjectMap = {};
            if (subjectIds.length > 0) {
                const { data: subjectsData } = await supabase
                    .from('subjects')
                    .select('id, name, parent_id')
                    .in('id', subjectIds);

                if (subjectsData) {
                    // Get Parent Ids
                    const parentIds = [...new Set(subjectsData.map(s => s.parent_id).filter(Boolean))];
                    let parentMap = {};
                    if (parentIds.length > 0) {
                        const { data: parentsData } = await supabase.from('subjects').select('id, name').in('id', parentIds);
                        (parentsData || []).forEach(p => parentMap[p.id] = p.name);
                    }

                    subjectsData.forEach(s => {
                        subjectMap[s.id] = {
                            name: s.name,
                            parentName: s.parent_id ? parentMap[s.parent_id] : null
                        };
                    });
                }
            }

            // E. Build Question Objects
            const questionMap = new Map((questionsData || []).map(q => {
                q.options = optionsMap[q.id] || [];
                q.subjectInfo = q.subject_id ? subjectMap[q.subject_id] : null;
                return [q.id, q];
            }));

            // F. Reconstruct exact question order shown during the attempt
            const orderedLinks = orderExamItems(qLinks || [], {
                questionOrder: attemptData?.question_order,
                answers: answerData,
                randomizeQuestions: Boolean(examRes.data?.randomize_questions),
                getQuestionId: (link) => link?.question_id
            });

            let formattedQuestions = orderedLinks.map(link => {
                const q = questionMap.get(link.question_id);
                if (!q) return null;

                const sortedOptions = (q.options || []).sort((a, b) =>
                    (a.option_label || '').localeCompare(b.option_label || '')
                );

                return {
                    id: q.id,
                    question: q.question_text,
                    options: sortedOptions.map(opt => ({
                        text: opt.option_text,
                        isCorrect: opt.is_correct
                    })),
                    marks: link.marks || 1,
                    correctAnswerIndex: sortedOptions.findIndex(opt => opt.is_correct),
                    explanation: q.explanation,
                    subjectInfo: q.subjectInfo
                };
            }).filter(q => q !== null);

            setQuestions(formattedQuestions);

            // Fetch live peer stats for this exam
            try {
                const peerRes = await fetch(getApiUrl(`/api/exams/${id}/peer-stats`));
                if (peerRes.ok) {
                    const peerJson = await peerRes.json();
                    if (peerJson.success && peerJson.stats) {
                        setPeerStats(peerJson.stats);
                        setPeerTotalAttempts(peerJson.totalAttempts || 0);
                    }
                }
            } catch (peerErr) {
                console.warn('[Review] Failed to fetch peer statistics:', peerErr?.message);
            }

        } catch (error) {
            console.error('Review Fetch Error FULL:', JSON.stringify(error, null, 2)); // Detailed Log
            console.error('Review Fetch Error Message:', error.message);
            Alert.alert("Error", `Failed to load review details: ${error.message || 'Unknown error'}`);
            router.back();
        } finally {
            setLoading(false);
        }
    };

    const scrollToQuestion = useCallback((index, animated = true) => {
        if (index < 0 || index >= filteredQuestions.length) return;
        pagerRef.current?.goToPage(index, animated);
    }, [filteredQuestions.length]);

    const stepQuestion = useCallback((delta) => {
        pagerRef.current?.stepPage(delta);
    }, []);

    useEffect(() => {
        if (filteredQuestions.length === 0) {
            if (currentIndex !== 0) setCurrentIndex(0);
        } else if (currentIndex >= filteredQuestions.length) {
            setCurrentIndex(filteredQuestions.length - 1);
        }
    }, [filteredQuestions.length]);

    const toggleBookmark = async (questionId) => {
        // Optimistic Update
        setBookmarks(prev => {
            const next = new Set(prev);
            if (next.has(questionId)) next.delete(questionId);
            else next.add(questionId);
            return next;
        });

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            let { data: memberData } = await supabase.from('members').select('id, institute_id').eq('auth_user_id', user.id).single();
            if (!memberData) {
                const { data: emailMember } = await supabase.from('members').select('id, institute_id').eq('email', user.email).single();
                memberData = emailMember;
            }

            if (!memberData) return;

            // Check if we were adding or removing based on the *previous* state used for optimistic update
            // Since we already flipped the state, we can check if the NEW state has it.
            // Wait, accessing state inside async might be stale, but 'bookmarks' is from closure? 
            // Better to rely on the fact that if we just added it, we want to insert.

            // Re-check intended action:
            // If it WAS in the set (before our optimistic flip), we removed it.
            // To do this robustly without relying on potentially stale `bookmarks` closure:
            // We can check the DB or just trust the UI state flow.

            // Simpler: Just check if the record exists and flip it? No, that's two calls.
            // Let's rely on the optimistic logic:

            // We need to know if we are INSERTING or DELETING.
            // We can check if the row exists in DB? No too slow.

            // Let's use the 'bookmarks' state from the closure *at the time of function call*.
            const isBookmarked = bookmarks.has(questionId);

            if (isBookmarked) {
                // If it WAS bookmarked, we are removing it.
                const { error } = await supabase
                    .from('bookmarks')
                    .delete()
                    .eq('member_id', memberData.id)
                    .eq('question_id', questionId);
                if (error) throw error;
            } else {
                // If it was NOT bookmarked, we are adding it.
                const { error } = await supabase
                    .from('bookmarks')
                    .insert({
                        member_id: memberData.id,
                        question_id: questionId,
                        institute_id: memberData.institute_id
                    });
                if (error) throw error;
            }

        } catch (error) {
            console.error("Bookmark Error", error);
            Alert.alert("Error", "Failed to save bookmark.");
            // Revert state
            setBookmarks(prev => {
                const next = new Set(prev);
                if (next.has(questionId)) next.delete(questionId);
                else next.add(questionId);
                return next;
            });
        }
    };

    const reportQuestion = (questionId) => {
        setReportQuestionId(questionId);
        setReportText('');
        setReportType(reportOptions[0]);
        setShowReportTypeDropdown(false);
        setReportModalVisible(true);
    };

    const submitReport = async () => {


        try {
            setSubmittingReport(true);
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            let { data: memberData } = await supabase.from('members').select('id, institute_id').eq('auth_user_id', user.id).single();
            if (!memberData) {
                const { data: emailMember } = await supabase.from('members').select('id, institute_id').eq('email', user.email).single();
                memberData = emailMember;
            }
            if (!memberData) throw new Error("Member not found");

            // Submit report via API endpoint (triggers automatic AI resolution and links exact member profile)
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
                if (response.ok) {
                    apiSuccess = true;
                }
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

            Alert.alert("Success", "Report submitted successfully. We will review it shortly.");
            setReportModalVisible(false);
            setReportText('');

        } catch (error) {
            console.error("Report Error:", error);
            Alert.alert("Error", error.message || "Failed to submit report.");
        } finally {
            setSubmittingReport(false);
        }
    };

    const handleGoogleSearch = useCallback((item, effectiveMode) => {
        const questionText = filterBilingualQuestion(item.question, effectiveMode);
        const options = (item.options || []).map((opt, idx) => ({
            text: filterBilingualOption(opt.text, effectiveMode),
            label: String.fromCharCode(65 + idx),
        }));
        const q = buildGoogleQuestionQuery(questionText, options);
        if (!q) {
            Alert.alert('Nothing to Search', 'No searchable text found for this question.');
            return;
        }
        trackGoogleTopicTap({
            topic: item.subject || item.topic || item.parent_subject,
            fallbackText: q,
            questionId: item.id,
        });
        const url = `https://www.google.com/search?q=${encodeURIComponent(q)}`;
        Linking.openURL(url).catch(() => {
            Alert.alert('Unable to Open Browser', 'Could not open Google Search on this device.');
        });
    }, []);

    const handleShareQuestion = useCallback(async (item, effectiveMode) => {
        const questionText = filterBilingualQuestion(item.question, effectiveMode);
        const slug = buildQuestionWebSlug(questionText, item.id);
        const url = `${ORG_CONFIG.webUrl}/question-answer/${slug}`;
        try {
            await Share.share({
                message: `Check out this question and detailed solution on ${ORG_CONFIG.name}:\n${url}`,
                url,
            });
        } catch {
            // User dismissed share sheet
        }
    }, []);

    const renderQuestionItem = useCallback(({ item, index, deferWebView = false }) => {
        const userAnswer = userAnswers[item.id];
        const selectedIndex = userAnswer?.selected_option_index;
        const isCorrect = userAnswer?.is_correct;
        const isBookmarked = bookmarks.has(item.id);
        const effectiveMode = questionLanguageOverrides[item.id] || bilingualMode;
        const itemHasTelugu = hasTeluguText(item.question) || (item.options && item.options.some(opt => hasTeluguText(opt.text || opt)));

        let statusColor = 'text-gray-500';
        let statusText = 'Not Attempted';
        if (selectedIndex !== undefined && selectedIndex !== null) {
            statusText = isCorrect ? 'Correct' : 'Incorrect';
            statusColor = isCorrect ? 'text-green-600' : 'text-red-600';
        }

        // Live Peer Statistics & Diagnostics (require >= 5 student attempts to avoid small-sample noise)
        const MIN_COHORT_SAMPLE = 5;
        const qStat = peerStats[item.id];
        const rawPeerAttempts = qStat?.totalAttempts || 0;
        const hasMeaningfulPeerStats = !!(qStat && peerTotalAttempts >= MIN_COHORT_SAMPLE && rawPeerAttempts >= MIN_COHORT_SAMPLE);
        const hasLowSamplePeers = !!(qStat && rawPeerAttempts > 0 && !hasMeaningfulPeerStats);
        const isAttempted = selectedIndex !== undefined && selectedIndex !== null;
        const isSillyMistake = hasMeaningfulPeerStats && isAttempted && !isCorrect && qStat.accuracyPct >= 70;
        const isRankMaker = hasMeaningfulPeerStats && isAttempted && isCorrect && qStat.accuracyPct < 45;
        const isMissedEasy = hasMeaningfulPeerStats && !isAttempted && qStat.accuracyPct >= 75;

        return (
            <ScrollView
                className="flex-1 py-2"
                contentContainerStyle={{ paddingBottom: 100 }}
                nestedScrollEnabled={true}
            >


                {/* Metadata & Actions */}
                <View className="flex-row justify-between items-center mb-1.5 px-4">
                    <View className="flex-row items-center gap-2">
                        <View>
                            <View className="flex-row items-center gap-2">
                                <Text className="text-gray-500 text-xs font-bold">Q {item._originalNumber || index + 1}</Text>
                                <View style={{ backgroundColor: '#f1f5f9', paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 6, borderWidth: 1, borderColor: '#e2e8f0' }}>
                                    <Text style={{ fontSize: 10, fontWeight: '700', color: '#475569' }}>ID: #{item.id}</Text>
                                </View>
                            </View>
                            <View className="flex-row items-center gap-1.5 mt-0.5">
                                <Text className={`text-xs font-bold ${statusColor}`}>{statusText}</Text>
                                {statusText === 'Correct' && (
                                    <Text className="text-green-600 text-[10px] font-bold bg-green-50 px-1.5 py-0.5 rounded border border-green-200">
                                        +{item.marks}
                                    </Text>
                                )}
                                {statusText === 'Incorrect' && exam?.negative_marking_enabled && (
                                    <Text className="text-rose-600 text-[10px] font-bold bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                                        -{exam.negative_marks_per_question}
                                    </Text>
                                )}
                            </View>
                        </View>

                    </View>

                    <View className="flex-row items-center gap-3">
                        <TouchableOpacity
                            onPress={() => handleGoogleSearch(item, effectiveMode)}
                            className="flex-row items-center gap-1"
                            accessibilityLabel="Search question on Google"
                        >
                            <Ionicons name="logo-google" size={15} color="#475569" />
                            <Text className="text-xs text-slate-600">Google</Text>
                        </TouchableOpacity>

                        <TouchableOpacity onPress={() => reportQuestion(item.id)} className="flex-row items-center gap-1">
                            <Ionicons name="flag-outline" size={16} color="#ef4444" />
                            <Text className="text-xs text-red-500">Report</Text>
                        </TouchableOpacity>

                        <TouchableOpacity onPress={() => toggleBookmark(item.id)} className="flex-row items-center gap-1">
                            <Ionicons name={isBookmarked ? "bookmark" : "bookmark-outline"} size={16} color={isBookmarked ? "#2563EB" : "#64748b"} />
                            <Text className={`text-xs ${isBookmarked ? 'text-blue-600' : 'text-slate-500'}`}>Save</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Concise Diagnostic Tag (percentage lives in Cohort Card below to avoid repetition) */}
                {(isSillyMistake || isRankMaker || isMissedEasy) && (
                    <View className="flex-row flex-wrap items-center gap-1.5 px-4 mb-2">
                        {isSillyMistake && (
                            <View className="flex-row items-center px-2 py-0.5 rounded-full bg-amber-50 border border-amber-300">
                                <Ionicons name="warning" size={12} color="#d97706" />
                                <Text className="text-[11px] font-bold text-amber-800 ml-1">Silly Mistake</Text>
                            </View>
                        )}

                        {isRankMaker && (
                            <View className="flex-row items-center px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200">
                                <Ionicons name="trophy" size={12} color="#4f46e5" />
                                <Text className="text-[11px] font-bold text-indigo-800 ml-1">Rank Decider</Text>
                            </View>
                        )}

                        {isMissedEasy && (
                            <View className="flex-row items-center px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200">
                                <Ionicons name="bulb-outline" size={12} color="#0284c7" />
                                <Text className="text-[11px] font-bold text-sky-800 ml-1">Missed Easy Q</Text>
                            </View>
                        )}
                    </View>
                )}

                {/* Unified Question, Options & Explanation Container - Edge-to-edge */}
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
                            // Determine Style
                            // 1. Is this the CORRECT answer?
                            const isTheCorrectAnswer = opt.isCorrect;
                            // 2. Did the user SELECT this?
                            const isSelectedByUser = selectedIndex === idx;
                            const isLast = idx === item.options.length - 1;
                            const hasExplanationBelow = !!item.explanation;
                            const optionLetter = String.fromCharCode(65 + idx);

                            // Peer selection percentage for this option (suppressed below MIN_COHORT_SAMPLE attempts)
                            const optPct = (hasMeaningfulPeerStats && qStat.breakdown) ? qStat.breakdown[idx] : null;

                            let bgClass = 'bg-white';
                            let badgeBg = 'bg-slate-100 border-slate-300';
                            let badgeText = 'text-slate-700';
                            let rightBadge = null;

                            if (isTheCorrectAnswer) {
                                bgClass = 'bg-emerald-50';
                                badgeBg = 'bg-emerald-600 border-emerald-600';
                                badgeText = 'text-white';
                                rightBadge = (
                                    <View className="flex-row items-center bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-200">
                                        <Ionicons name="checkmark-circle" size={isTablet ? 16 : 14} color="#16a34a" />
                                        <Text className="text-[11px] font-bold text-emerald-800 ml-1">Correct</Text>
                                    </View>
                                );
                            }

                            if (isSelectedByUser) {
                                if (isTheCorrectAnswer) {
                                    // Correctly selected
                                    bgClass = 'bg-emerald-100/70';
                                } else {
                                    // Wrongly selected
                                    bgClass = 'bg-rose-50';
                                    badgeBg = 'bg-rose-600 border-rose-600';
                                    badgeText = 'text-white';
                                    rightBadge = (
                                        <View className="flex-row items-center bg-rose-100 px-2 py-0.5 rounded-full border border-rose-200">
                                            <Ionicons name="close-circle" size={isTablet ? 16 : 14} color="#dc2626" />
                                            <Text className="text-[11px] font-bold text-rose-800 ml-1">Your Choice</Text>
                                        </View>
                                    );
                                }
                            }

                            return (
                                <View
                                    key={idx}
                                    style={{ position: 'relative', overflow: 'hidden' }}
                                    className={`flex-row items-center ${isTablet ? 'py-4 px-6' : 'py-3.5 px-4'} ${bgClass} ${(!hasExplanationBelow && isLast) ? '' : 'border-b border-slate-100'}`}
                                >
                                    {/* Peer selection percentage visual fill bar */}
                                    {optPct !== null && optPct > 0 && (
                                        <View
                                            style={{
                                                position: 'absolute',
                                                left: 0,
                                                top: 0,
                                                bottom: 0,
                                                width: `${Math.min(100, Math.max(0, optPct))}%`,
                                                backgroundColor: isTheCorrectAnswer ? '#10b981' : isSelectedByUser ? '#f43f5e' : '#64748b',
                                                opacity: isTheCorrectAnswer ? 0.16 : isSelectedByUser ? 0.15 : 0.08,
                                            }}
                                            pointerEvents="none"
                                        />
                                    )}

                                    <View className={`${isTablet ? 'w-8 h-8 mr-4' : 'w-7 h-7 mr-3.5'} rounded-full border items-center justify-center ${badgeBg} z-10`}>
                                        <Text className={`${isTablet ? 'text-sm' : 'text-xs'} font-bold ${badgeText}`}>
                                            {optionLetter}
                                        </Text>
                                    </View>
                                    <View className="flex-1 z-10">
                                        <View>
                                            <MathWebView
                                                content={filterBilingualOption(opt.text, effectiveMode)}
                                                fontSize={fontSizes.option}
                                                isOption={true}
                                                align="left"
                                                style={{ minHeight: 20 }}
                                                onScrollStatusChange={handleMathScrollStatusChange}
                                                deferWebView={deferWebView}
                                            />
                                        </View>
                                    </View>

                                    {/* Right status badge & Peer percentage */}
                                    <View className="items-end justify-center ml-2 z-10">
                                        {rightBadge}
                                        {optPct !== null && (
                                            <View className={`flex-row items-center ${rightBadge ? 'mt-1' : ''}`}>
                                                <Text className="text-[10px] font-semibold text-slate-400 mr-1">Peers:</Text>
                                                <Text className={`text-[11px] font-bold ${
                                                    isTheCorrectAnswer
                                                        ? 'text-emerald-700'
                                                        : isSelectedByUser
                                                            ? 'text-rose-700'
                                                            : 'text-slate-600'
                                                }`}>
                                                    {optPct}%
                                                </Text>
                                            </View>
                                        )}
                                    </View>
                                </View>
                            );
                        })}
                    </View>

                    {/* Explanation Section - Seamlessly integrated directly under options with a dividing line */}
                    {item.explanation && (
                        <View className="bg-blue-50/60 px-4 py-3">
                            <View className="flex-row items-center mb-1">
                                <Ionicons name="information-circle" size={16} color="#2563EB" />
                                <Text className="font-bold text-blue-800 ml-1.5 text-xs uppercase tracking-wider">Explanation</Text>
                            </View>
                            <MathWebView
                                content={filterBilingualExplanation(item.explanation, effectiveMode)}
                                fontSize={fontSizes.explanation}
                                style={{ minHeight: 20 }}
                                onScrollStatusChange={handleMathScrollStatusChange}
                                deferWebView={deferWebView}
                            />
                        </View>
                    )}

                    {/* Cohort Insights Card (shown when sample >= MIN_COHORT_SAMPLE; low-sample shows quiet note) */}
                    {hasMeaningfulPeerStats && (
                        <View className="bg-slate-50/90 border-t border-slate-200 px-4 py-3">
                            <View className="flex-row items-center justify-between">
                                <View className="flex-row items-center gap-1.5">
                                    <Ionicons name="people" size={14} color="#475569" />
                                    <Text className="text-xs font-bold text-slate-700">Peer Cohort Performance</Text>
                                    <Text className="text-[10px] text-slate-400 font-medium">({qStat.totalAttempts} students)</Text>
                                </View>
                                <View className="flex-row items-center gap-1">
                                    <Text className={`text-xs font-bold ${
                                        qStat.accuracyPct >= 70 ? 'text-emerald-700' : qStat.accuracyPct < 45 ? 'text-purple-700' : 'text-blue-700'
                                    }`}>
                                        {qStat.accuracyPct}%
                                    </Text>
                                    <Text className="text-[10px] text-slate-500">got right</Text>
                                </View>
                            </View>

                            {/* Accuracy Progress Track */}
                            <View className="h-1.5 w-full bg-slate-200 rounded-full mt-2 overflow-hidden flex-row">
                                <View
                                    style={{ width: `${Math.min(100, Math.max(0, qStat.accuracyPct))}%` }}
                                    className={`h-full rounded-full ${
                                        qStat.accuracyPct >= 70 ? 'bg-emerald-500' : qStat.accuracyPct < 45 ? 'bg-purple-500' : 'bg-blue-500'
                                    }`}
                                />
                            </View>

                            {/* Concise Actionable Insight (non-repetitive) */}
                            <Text className="text-[11px] text-slate-600 mt-2 font-medium leading-4">
                                {isSillyMistake
                                    ? 'Over ' + Math.round(qStat.accuracyPct) + '% of students solved this correctly. Revisit this concept to avoid losing marks on high-accuracy questions.'
                                    : isRankMaker
                                    ? 'Only ' + Math.round(qStat.accuracyPct) + '% of students cracked this! Solving this gives you a strong competitive edge.'
                                    : isMissedEasy
                                    ? Math.round(qStat.accuracyPct) + '% of students scored here. Try not to skip high-accuracy questions during pacing.'
                                    : isCorrect
                                    ? 'Solid Performance: You solved this alongside ' + Math.round(qStat.accuracyPct) + '% of peers.'
                                    : 'Cohort Difficulty: ' + (100 - Math.round(qStat.accuracyPct)) + '% of students found this challenging or answered incorrectly.'}
                            </Text>
                        </View>
                    )}

                    {hasLowSamplePeers && (
                        <View className="bg-slate-50/70 border-t border-slate-200 px-4 py-2 flex-row items-center gap-1.5">
                            <Ionicons name="people-outline" size={13} color="#94a3b8" />
                            <Text className="text-[11px] text-slate-400 font-medium">
                                Peer insights unlock after {MIN_COHORT_SAMPLE} student attempts ({rawPeerAttempts}/{MIN_COHORT_SAMPLE})
                            </Text>
                        </View>
                    )}
                </View>

                {/* Subject Info */}
                {item.subjectInfo && (
                    <View className="mt-2.5 mx-4 pb-2">
                        <Text className="text-gray-400 text-[11px] font-semibold uppercase tracking-wider">Subject</Text>
                        <Text className="text-slate-700 text-sm font-medium mt-0.5">
                            {item.subjectInfo.parentName ? `${item.subjectInfo.parentName} > ` : ''}
                            <Text className="text-blue-600 font-semibold">{item.subjectInfo.name}</Text>
                        </Text>
                    </View>
                )}
            </ScrollView>
        );
    }, [userAnswers, bookmarks, questionLanguageOverrides, bilingualMode, fontSizes, peerStats, peerTotalAttempts, isTablet, exam, handleMathScrollStatusChange]);

    if (loading) {
        return (
            <View className="flex-1 justify-center items-center bg-white">
                <ActivityIndicator size="large" color="#2563EB" />
            </View>
        );
    }

    if (isReviewDisabled) {
        return (
            <SafeAreaView className="flex-1 bg-white justify-center items-center px-6">
                <Stack.Screen options={{ headerShown: false }} />
                <View className="w-20 h-20 rounded-full bg-amber-50 items-center justify-center mb-4 border border-amber-200">
                    <Ionicons name="lock-closed" size={36} color="#d97706" />
                </View>
                <Text className="text-xl font-bold text-slate-800 text-center mb-2">Review Not Available</Text>
                <Text className="text-sm text-slate-500 text-center mb-6 leading-relaxed max-w-xs">
                    The administrator has disabled viewing question answers and solutions for this exam.
                </Text>
                <TouchableOpacity
                    onPress={() => router.back()}
                    className="px-6 py-3 rounded-xl bg-blue-600 shadow-sm"
                >
                    <Text className="text-white font-bold text-sm">Go Back</Text>
                </TouchableOpacity>
            </SafeAreaView>
        );
    }

    const currentItem = filteredQuestions[currentIndex] || null;
    const currentAnswer = currentItem ? userAnswers[currentItem.id] : null;
    const isCurrentAttempted = currentAnswer?.selected_option_index !== undefined && currentAnswer?.selected_option_index !== null;
    const currentStatusBadge = !currentItem
        ? null
        : isCurrentAttempted
            ? (currentAnswer.is_correct
                ? { label: 'Correct', icon: 'checkmark-circle', color: '#15803d', bg: '#dcfce7', border: '#bbf7d0' }
                : { label: 'Wrong', icon: 'close-circle', color: '#b91c1c', bg: '#fee2e2', border: '#fecaca' })
            : { label: 'Skipped', icon: 'ellipse-outline', color: '#475569', bg: '#f1f5f9', border: '#e2e8f0' };

    const reviewFilterTabs = [
        { key: 'all', label: 'All', count: questions.length, activeBg: 'bg-slate-800 border-slate-800', inactiveBg: 'bg-slate-100 border-slate-200', inactiveText: 'text-slate-700' },
        { key: 'incorrect', label: 'Wrong', count: reviewStats.incorrect, activeBg: 'bg-rose-600 border-rose-600', inactiveBg: 'bg-rose-50 border-rose-200', inactiveText: 'text-rose-700' },
        { key: 'unattempted', label: 'Skipped', count: reviewStats.unattempted, activeBg: 'bg-slate-600 border-slate-600', inactiveBg: 'bg-slate-100 border-slate-200', inactiveText: 'text-slate-600' },
        { key: 'correct', label: 'Correct', count: reviewStats.correct, activeBg: 'bg-emerald-600 border-emerald-600', inactiveBg: 'bg-emerald-50 border-emerald-200', inactiveText: 'text-emerald-700' },
        { key: 'bookmarked', label: 'Saved', count: bookmarkedCount, activeBg: 'bg-blue-600 border-blue-600', inactiveBg: 'bg-blue-50 border-blue-200', inactiveText: 'text-blue-700' },
    ];

    return (
        <SafeAreaView className="flex-1 bg-gray-50">
            <Stack.Screen options={{ headerShown: false }} />

            {/* Single Compact Header - Zero redundant sub-header */}
            <View className="bg-white pt-12 pb-2 px-4 flex-row justify-between items-center z-10 border-b border-slate-100">
                <View className="flex-row items-center gap-2">
                    <TouchableOpacity onPress={() => router.back()} className="p-1 -ml-1">
                        <Ionicons name="arrow-back" size={24} color="#333" />
                    </TouchableOpacity>
                    {attempt && (
                        <>
                            <TouchableOpacity
                                onPress={() => setShowBreakdownModal(true)}
                                activeOpacity={0.7}
                                className="bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200 flex-row items-center gap-1"
                            >
                                <Text className="text-xs text-slate-700 font-bold">
                                    Score: {parseFloat(Number(attempt.score || 0).toFixed(2))}/{attempt.total_marks}
                                </Text>
                                <Ionicons name="chevron-down" size={12} color="#64748b" />
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => setShowAiAnalysisModal(true)}
                                activeOpacity={0.7}
                                className="bg-indigo-600 px-2.5 py-1 rounded-md flex-row items-center gap-1"
                            >
                                <Ionicons name="sparkles" size={12} color="#ffffff" />
                                <Text className="text-xs text-white font-bold">AI</Text>
                            </TouchableOpacity>
                        </>
                    )}
                </View>

                {/* Center: Bilingual Language Segmented Toggle - Only shown when exam is bilingual */}
                {isBilingualExam && (
                    <View className="flex-row bg-slate-100 rounded-lg p-0.5 border border-slate-200">
                        {[
                            { key: 'both', label: 'Both' },
                            { key: 'en', label: 'Eng' },
                            { key: 'te', label: 'తెలుగు' }
                        ].map(item => (
                            <TouchableOpacity
                                key={item.key}
                                onPress={() => updateBilingualMode(item.key)}
                                className={`px-2.5 py-1 rounded ${bilingualMode === item.key ? 'bg-blue-600' : 'bg-transparent'}`}
                            >
                                <Text className={`text-[11px] font-bold ${bilingualMode === item.key ? 'text-white' : 'text-slate-600'}`}>
                                    {item.label}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                )}

                {/* Right: Actions */}
                <View className="flex-row items-center gap-1.5">
                    {exam?.allow_mistake_practice !== false && reviewStats.incorrect > 0 && (
                        <TouchableOpacity
                            onPress={handlePracticeMistakes}
                            className="bg-amber-500 px-2.5 py-1 rounded-md flex-row items-center gap-1 shadow-sm"
                        >
                            <Ionicons name="flash" size={12} color="white" />
                            <Text className="text-white font-bold text-xs">Mistakes ({reviewStats.incorrect})</Text>
                        </TouchableOpacity>
                    )}
                    <TouchableOpacity onPress={() => setShowFontSizeModal(true)} className="px-2 py-1 bg-slate-100 rounded border border-slate-200">
                        <Text className="text-blue-600 font-bold text-xs">A±</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={() => {
                            setPaletteFilter(activeFilter);
                            setShowPalette(true);
                        }}
                        className="p-1.5"
                    >
                        <Ionicons name="grid-outline" size={22} color="#333" />
                    </TouchableOpacity>
                </View>
            </View>

            {/* Compact Filter Stepping Strip */}
            <View className="bg-white border-b border-slate-200">
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 7, gap: 6, alignItems: 'center' }}
                >
                    {reviewFilterTabs.map(tab => {
                        const isActive = activeFilter === tab.key;
                        return (
                            <TouchableOpacity
                                key={tab.key}
                                onPress={() => selectFilter(tab.key)}
                                className={`px-2.5 py-1 rounded-full border flex-row items-center ${isActive ? tab.activeBg : tab.inactiveBg}`}
                            >
                                <Text className={`text-[11px] font-bold ${isActive ? 'text-white' : tab.inactiveText}`}>
                                    {tab.label} ({tab.count})
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>

            {/* List */}
            {filteredQuestions.length === 0 ? (
                <View className="flex-1 items-center justify-center px-8 pb-20">
                    <View className="w-14 h-14 rounded-full bg-slate-100 items-center justify-center mb-3">
                        <Ionicons name={activeFilter === 'bookmarked' ? 'bookmark-outline' : 'funnel-outline'} size={26} color="#64748b" />
                    </View>
                    <Text className="text-base font-bold text-slate-700 text-center">
                        No questions in this filter
                    </Text>
                    <Text className="text-xs text-slate-500 text-center mt-1 mb-4">
                        {activeFilter === 'bookmarked'
                            ? 'Tap Save on any question while reviewing to collect it here.'
                            : 'Switch back to All to inspect every question in this test.'}
                    </Text>
                    <TouchableOpacity
                        onPress={() => selectFilter('all')}
                        className="bg-blue-600 px-4 py-2 rounded-full"
                    >
                        <Text className="text-white text-xs font-bold">Show All Questions ({questions.length})</Text>
                    </TouchableOpacity>
                </View>
            ) : (
                <QuestionPager
                    ref={pagerRef}
                    pagerKey={`review-${activeFilter}-${filteredQuestions.length}`}
                    data={filteredQuestions}
                    keyExtractor={item => String(item.id)}
                    currentIndex={currentIndex}
                    onIndexChange={setCurrentIndex}
                    scrollEnabled={!isMathScrolling}
                    renderPage={renderQuestionItem}
                    onProgrammaticNavigate={() => handleMathScrollStatusChange(false)}
                />
            )}

            {/* Footer Navigation with Thumb-Zone Palette Trigger & Sticky Status */}
            <View
                className="absolute bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-4 pt-3 flex-row justify-between items-center shadow-lg"
                style={{ paddingBottom: Math.max(insets.bottom, 12) + 6 }}
            >
                <TouchableOpacity
                    disabled={currentIndex === 0 || filteredQuestions.length === 0}
                    onPress={() => stepQuestion(-1)}
                    className={`w-11 h-11 items-center justify-center rounded-full border ${currentIndex === 0 || filteredQuestions.length === 0 ? 'border-gray-200 bg-gray-50' : 'border-blue-200 bg-blue-50'}`}
                >
                    <Ionicons name="arrow-back" size={22} color={currentIndex === 0 || filteredQuestions.length === 0 ? "#cbd5e1" : "#2563EB"} />
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={() => {
                        setPaletteFilter(activeFilter);
                        setShowPalette(true);
                    }}
                    activeOpacity={0.75}
                    className="flex-row items-center gap-2 px-3 py-2 rounded-full bg-slate-100 border border-slate-200"
                >
                    {currentStatusBadge && (
                        <View
                            style={{
                                backgroundColor: currentStatusBadge.bg,
                                borderColor: currentStatusBadge.border,
                                borderWidth: 1,
                            }}
                            className="flex-row items-center px-2 py-0.5 rounded-full gap-1"
                        >
                            <Ionicons name={currentStatusBadge.icon} size={12} color={currentStatusBadge.color} />
                            <Text style={{ color: currentStatusBadge.color, fontSize: 11, fontWeight: '700' }}>
                                {currentStatusBadge.label}
                            </Text>
                        </View>
                    )}

                    <Text className="font-bold text-xs text-slate-700">
                        {filteredQuestions.length > 0 ? `${currentIndex + 1} / ${filteredQuestions.length}` : '0 / 0'}
                        {activeFilter !== 'all' && currentItem ? ` · Q${currentItem._originalNumber}` : ''}
                    </Text>

                    <Ionicons name="grid-outline" size={14} color="#475569" />
                </TouchableOpacity>

                <TouchableOpacity
                    disabled={currentIndex >= filteredQuestions.length - 1 || filteredQuestions.length === 0}
                    onPress={() => stepQuestion(1)}
                    className={`w-11 h-11 items-center justify-center rounded-full ${currentIndex >= filteredQuestions.length - 1 || filteredQuestions.length === 0 ? 'bg-gray-100' : 'bg-blue-600 shadow-md shadow-blue-300'}`}
                >
                    <Ionicons name="arrow-forward" size={22} color={currentIndex >= filteredQuestions.length - 1 || filteredQuestions.length === 0 ? "#cbd5e1" : "white"} />
                </TouchableOpacity>
            </View>

            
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

            {/* Palette */}
            <Modal
                visible={showPalette}
                animationType="fade"
                presentationStyle="pageSheet"
                onRequestClose={() => setShowPalette(false)}
            >
                <View className="flex-1 bg-white">
                    <View className="px-4 pb-4 pt-12 border-b border-gray-200 flex-row justify-between items-center bg-gray-50">
                        <Text className="font-bold text-lg text-slate-800">Review Key</Text>
                        <TouchableOpacity onPress={() => setShowPalette(false)} className="p-2 bg-gray-200 rounded-full">
                            <Ionicons name="close" size={20} color="#333" />
                        </TouchableOpacity>
                    </View>

                    {/* Interactive Filter Chips */}
                    <View className="flex-row gap-2 p-3 border-b border-gray-100 justify-center bg-white flex-wrap">
                        {[
                            { key: 'all', label: `All (${questions.length})`, activeBg: 'bg-slate-800', inactiveBg: 'bg-slate-100 text-slate-700' },
                            { key: 'correct', label: `Correct (${reviewStats.correct})`, activeBg: 'bg-green-600', inactiveBg: 'bg-green-50 text-green-800 border border-green-200' },
                            { key: 'incorrect', label: `Incorrect (${reviewStats.incorrect})`, activeBg: 'bg-red-600', inactiveBg: 'bg-red-50 text-red-800 border border-red-200' },
                            { key: 'unattempted', label: `Skipped (${reviewStats.unattempted})`, activeBg: 'bg-gray-700', inactiveBg: 'bg-gray-100 text-gray-700 border border-gray-200' },
                            { key: 'bookmarked', label: `Saved (${bookmarkedCount})`, activeBg: 'bg-blue-600', inactiveBg: 'bg-blue-50 text-blue-800 border border-blue-200' }
                        ].map(tab => {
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
                        })}
                    </View>

                    <ScrollView className="flex-1 p-4">
                        <View className="flex-row flex-wrap gap-3 justify-center">
                            {questions.map((q, idx) => {
                                const ans = userAnswers[q.id];
                                const isAttempted = ans?.selected_option_index !== undefined && ans?.selected_option_index !== null;
                                const isCorrect = ans?.is_correct;
                                const isSaved = bookmarks.has(q.id);
                                const isCurrent = currentItem?._originalIndex === idx;

                                // Filter check
                                if (!matchesReviewFilter(q, paletteFilter)) return null;

                                let bgColor = 'bg-gray-100';
                                let textColor = 'text-gray-600';

                                if (isAttempted) {
                                    if (isCorrect) {
                                        bgColor = 'bg-green-100'; textColor = 'text-green-700';
                                    } else {
                                        bgColor = 'bg-red-100'; textColor = 'text-red-700';
                                    }
                                }

                                return (
                                    <TouchableOpacity
                                        key={idx}
                                        onPress={() => {
                                            const nextFilter = matchesReviewFilter(q, paletteFilter) ? paletteFilter : 'all';
                                            const nextList = nextFilter === 'all'
                                                ? numberedQuestions
                                                : numberedQuestions.filter(fq => matchesReviewFilter(fq, nextFilter));
                                            const targetIdx = Math.max(0, nextList.findIndex(fq => fq.id === q.id));
                                            setShowPalette(false);
                                            if (nextFilter !== activeFilter) {
                                                setCurrentIndex(targetIdx);
                                                setActiveFilter(nextFilter);
                                            } else {
                                                setTimeout(() => {
                                                    scrollToQuestion(targetIdx, false);
                                                }, 50);
                                            }
                                        }}
                                        style={{ position: 'relative' }}
                                        className={`w-12 h-12 rounded-xl items-center justify-center border-2 ${isCurrent ? 'border-blue-600' : 'border-transparent'} ${bgColor}`}
                                    >
                                        <Text className={`font-bold ${textColor}`}>{idx + 1}</Text>
                                        {isSaved && (
                                            <View
                                                style={{
                                                    position: 'absolute',
                                                    top: 3,
                                                    right: 3,
                                                    width: 6,
                                                    height: 6,
                                                    borderRadius: 3,
                                                    backgroundColor: '#2563EB',
                                                }}
                                            />
                                        )}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </ScrollView>

                    {/* Bottom Action: Practice Mistakes */}
                    {exam?.allow_mistake_practice !== false && reviewStats.incorrect > 0 && (
                        <View className="p-4 border-t border-gray-200 bg-white">
                            <TouchableOpacity
                                onPress={() => {
                                    setShowPalette(false);
                                    handlePracticeMistakes();
                                }}
                                className="bg-amber-600 py-3.5 rounded-xl flex-row items-center justify-center gap-2 shadow-sm"
                            >
                                <Ionicons name="flash" size={18} color="white" />
                                <Text className="text-white font-bold text-sm">
                                    Practice All {reviewStats.incorrect} Mistakes
                                </Text>
                            </TouchableOpacity>
                        </View>
                    )}
                </View>
            </Modal>
            {/* Report Modal */}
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

                        {/* Issue Type Selector */}
                        <Text className="text-sm font-bold text-slate-800 mb-2">Issue Type</Text>
                        <View className="relative z-10 mb-4">
                            <TouchableOpacity
                                onPress={() => setShowReportTypeDropdown(!showReportTypeDropdown)}
                                className="flex-row justify-between items-center border border-gray-300 rounded-lg p-3 bg-white"
                            >
                                <Text className="text-slate-700 text-sm" numberOfLines={1}>{reportType}</Text>
                                <Ionicons name={showReportTypeDropdown ? "chevron-up" : "chevron-down"} size={16} color="#64748b" />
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

            <PerformanceBreakdownSheet
                visible={showBreakdownModal}
                onClose={() => setShowBreakdownModal(false)}
                totalQuestions={questions.length}
                correct={reviewStats.correct}
                incorrect={reviewStats.incorrect}
                unattempted={reviewStats.unattempted}
                score={attempt?.score || 0}
                totalMarks={attempt?.total_marks || 0}
                activeFilter={activeFilter}
                onSelectFilter={setActiveFilter}
                courseId={exam?.course_id}
                weakSubjects={(() => {
                    const map = {};
                    questions.forEach((q) => {
                        const subj = q.subject || q.parent_subject || 'General';
                        const ua = userAnswers[q.id];
                        const attempted = ua?.selected_option_index !== null && ua?.selected_option_index !== undefined;
                        if (!map[subj]) map[subj] = { total: 0, correct: 0 };
                        map[subj].total++;
                        if (attempted && ua?.is_correct) map[subj].correct++;
                    });
                    return Object.entries(map)
                        .map(([name, s]) => ({
                            name: name.length > 26 ? `${name.slice(0, 24)}…` : name,
                            accuracy: s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0,
                        }))
                        .filter((s) => s.accuracy < 70)
                        .sort((a, b) => a.accuracy - b.accuracy)
                        .slice(0, 2);
                })()}
            />

            <ExamAiAnalysisSheet
                visible={showAiAnalysisModal}
                onClose={() => setShowAiAnalysisModal(false)}
                attemptId={attempt?.id}
                examId={id}
                examTitle={exam?.title}
            />
        </SafeAreaView>
    );
}
