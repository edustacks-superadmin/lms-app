import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import {
    View,
    Text,
    ActivityIndicator,
    FlatList,
    TouchableOpacity,
    SafeAreaView,
    Dimensions,
    Modal,
    TextInput,
    Alert,
    ScrollView,
    Animated,
    StyleSheet,
    Platform,
    RefreshControl
} from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import MathWebView from '../../components/MathWebView';
import { getApiUrl, ORG_CONFIG } from '../../config/organization';

const { width } = Dimensions.get('window');

// Strips basic HTML formatting tags to extract clean text for native preview
const stripSimpleHtml = (html) => {
    if (!html || typeof html !== 'string') return '';
    return html
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<\/p>\s*<p[^>]*>/gi, ' ')
        .replace(/<\/div>\s*<div[^>]*>/gi, ' ')
        .replace(/<\/(?:p|div)>\s*/gi, ' ')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, ' ')
        .trim();
};

// Strips leading "Explanation:" header to prevent duplicate display
const stripExplanationHeader = (text) => {
    if (!text || typeof text !== 'string') return text;
    return text
        .replace(/^\s*<p[^>]*>\s*<(?:strong|b)>\s*Explanation\s*[:\-]?\s*<\/(?:strong|b)>\s*(?:<br\s*\/?>)?\s*/i, '<p>')
        .replace(/^\s*<p[^>]*>\s*<(?:strong|b)>\s*Explanation\s*[:\-]?\s*<\/(?:strong|b)>\s*<\/p>\s*/i, '')
        .replace(/^\s*<p[^>]*>\s*Explanation\s*[:\-]?\s*<\/p>\s*/i, '')
        .replace(/^\s*(?:\*\*)?Explanation\s*[:\-]?(?:\*\*)?\s*(?:<br\s*\/?>)?\s*/i, '')
        .trim();
};

export default function BookmarksScreen() {
    const router = useRouter();

    // Active Hub Tab: 'questions' | 'daily' | 'enotes'
    const [activeTab, setActiveTab] = useState('questions');

    // Member Info State
    const [memberInfo, setMemberInfo] = useState(null);

    // ==========================================
    // TAB 1: MCQ & Exam Questions State
    // ==========================================
    const [loadingQuestions, setLoadingQuestions] = useState(true);
    const [questions, setQuestions] = useState([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedSubjectId, setSelectedSubjectId] = useState('all');
    const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'oldest' | 'subject'
    const [expandedQuestionIds, setExpandedQuestionIds] = useState(new Set());

    // ==========================================
    // TAB 2: Daily Practice State
    // ==========================================
    const [loadingDaily, setLoadingDaily] = useState(false);
    const [dailyBookmarks, setDailyBookmarks] = useState([]);
    const [dailyFilter, setDailyFilter] = useState('all'); // 'all' | 'question' | 'ca'
    const [expandedDailyIds, setExpandedDailyIds] = useState(new Set());

    // ==========================================
    // TAB 3: ENotes & Reads State
    // ==========================================
    const [loadingDocs, setLoadingDocs] = useState(false);
    const [docBookmarks, setDocBookmarks] = useState([]);
    const [refreshing, setRefreshing] = useState(false);

    // ==========================================
    // Global Undo Snackbar State
    // ==========================================
    const [undoSnackbar, setUndoSnackbar] = useState(null); // { type, item, timerId }
    const snackbarFadeAnim = useRef(new Animated.Value(0)).current;

    // ==========================================
    // Reporting Modal State
    // ==========================================
    const [reportModalVisible, setReportModalVisible] = useState(false);
    const [reportText, setReportText] = useState('');
    const [reportQuestionId, setReportQuestionId] = useState(null);
    const [submittingReport, setSubmittingReport] = useState(false);
    const [reportType, setReportType] = useState('Flag Content (Inappropriate/Irrelevant)');
    const [showReportTypeDropdown, setShowReportTypeDropdown] = useState(false);
    const reportOptions = [
        "Flag Content (Inappropriate/Irrelevant)",
        "Question Error (Wrong answer/Typo)",
        "General Feedback"
    ];

    // Initialize all tabs on mount
    useEffect(() => {
        initializeHub();
        return () => {
            if (undoSnackbar?.timerId) clearTimeout(undoSnackbar.timerId);
        };
    }, []);

    const initializeHub = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            let { data: memberData } = await supabase
                .from('members')
                .select('id, institute_id')
                .eq('auth_user_id', user.id)
                .single();

            if (!memberData) {
                const { data: emailMember } = await supabase
                    .from('members')
                    .select('id, institute_id')
                    .eq('email', user.email)
                    .single();
                memberData = emailMember;
            }

            if (memberData) {
                setMemberInfo(memberData);
                fetchQuestionBookmarks(memberData.id);
                fetchDailyBookmarks(memberData.id, memberData.institute_id || ORG_CONFIG.id || 10);
            }
            fetchDocBookmarks();
        } catch (e) {
            console.error("Hub init error:", e);
        }
    };

    // ==========================================
    // 1. Fetch MCQs & PYQs
    // ==========================================
    const fetchQuestionBookmarks = async (memberId) => {
        try {
            setLoadingQuestions(true);
            const { data: bookmarkData, error: bmError } = await supabase
                .from('bookmarks')
                .select('question_id, created_at')
                .eq('member_id', memberId)
                .order('created_at', { ascending: false });

            if (bmError) throw bmError;

            if (!bookmarkData || bookmarkData.length === 0) {
                setQuestions([]);
                setLoadingQuestions(false);
                return;
            }

            const bookmarkMap = new Map();
            bookmarkData.forEach(b => bookmarkMap.set(b.question_id, b.created_at));
            const questionIds = bookmarkData.map(b => b.question_id);

            const CHUNK_SIZE = 150;
            const idChunks = [];
            for (let i = 0; i < questionIds.length; i += CHUNK_SIZE) {
                idChunks.push(questionIds.slice(i, i + CHUNK_SIZE));
            }
            const chunkResults = await Promise.all(idChunks.map(async (chunkIds) => {
                const [qRes, optRes] = await Promise.all([
                    supabase
                        .from('questions')
                        .select('id, question_text, explanation, subject_id')
                        .in('id', chunkIds),
                    supabase
                        .from('question_options')
                        .select('id, question_id, option_text, is_correct, option_label')
                        .in('question_id', chunkIds)
                        .range(0, 999)
                ]);
                if (qRes.error) throw qRes.error;
                if (optRes.error) throw optRes.error;
                return { questions: qRes.data || [], options: optRes.data || [] };
            }));
            const questionsData = chunkResults.flatMap(r => r.questions);
            const optionsData = chunkResults.flatMap(r => r.options);

            const optionsMap = {};
            (optionsData || []).forEach(opt => {
                if (!optionsMap[opt.question_id]) optionsMap[opt.question_id] = [];
                optionsMap[opt.question_id].push(opt);
            });

            const subjectIds = [...new Set((questionsData || []).map(q => q.subject_id).filter(Boolean))];
            let subjectMap = {};
            if (subjectIds.length > 0) {
                const { data: subjectsData } = await supabase
                    .from('subjects')
                    .select('id, name, parent_id')
                    .in('id', subjectIds);

                if (subjectsData) {
                    const parentIds = [...new Set(subjectsData.map(s => s.parent_id).filter(Boolean))];
                    let parentMap = {};
                    if (parentIds.length > 0) {
                        const { data: parentsData } = await supabase
                            .from('subjects')
                            .select('id, name')
                            .in('id', parentIds);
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

            const formatted = (questionsData || []).map(q => {
                const opts = optionsMap[q.id] || [];
                opts.sort((a, b) => (a.option_label || '').localeCompare(b.option_label || ''));

                return {
                    ...q,
                    bookmarkedAt: bookmarkMap.get(q.id) || null,
                    options: opts,
                    subjectInfo: q.subject_id ? subjectMap[q.subject_id] : null
                };
            });

            const ordered = questionIds
                .map(id => formatted.find(q => q.id === id))
                .filter(Boolean);

            setQuestions(ordered);
            if (ordered.length > 0) {
                setExpandedQuestionIds(new Set([ordered[0].id]));
            }
        } catch (error) {
            console.error("Error fetching question bookmarks:", error);
        } finally {
            setLoadingQuestions(false);
        }
    };

    // ==========================================
    // 2. Fetch Daily Practice Bookmarks
    // ==========================================
    const fetchDailyBookmarks = async (memberId, instituteId) => {
        try {
            setLoadingDaily(true);
            const url = getApiUrl(`/api/daily-content/bookmark?memberId=${memberId}&instituteId=${instituteId}`);
            const res = await fetch(url);
            const data = await res.json();
            if (data.success && Array.isArray(data.bookmarks)) {
                setDailyBookmarks(data.bookmarks);
            }
        } catch (err) {
            console.error("Error fetching daily bookmarks:", err);
        } finally {
            setLoadingDaily(false);
        }
    };

    // ==========================================
    // 3. Fetch ENotes & PDF Reading Bookmarks
    // ==========================================
    const fetchDocBookmarks = async () => {
        try {
            setLoadingDocs(true);
            const allKeys = await AsyncStorage.getAllKeys();
            const metaKeys = allKeys.filter(k => k.startsWith('pdf_meta_'));

            if (metaKeys.length === 0) {
                // Fallback check for raw pdf_bookmark_* keys
                const bookmarkKeys = allKeys.filter(k => k.startsWith('pdf_bookmark_'));
                if (bookmarkKeys.length > 0) {
                    const pairs = await AsyncStorage.multiGet(bookmarkKeys);
                    const fallbackList = pairs.map(([key, val]) => {
                        const fileKey = key.replace('pdf_bookmark_', '');
                        return {
                            fileKey,
                            title: fileKey.replace(/_/g, ' '),
                            page: parseInt(val, 10) || 1,
                            totalPages: null,
                            updatedAt: null
                        };
                    });
                    setDocBookmarks(fallbackList);
                } else {
                    setDocBookmarks([]);
                }
                setLoadingDocs(false);
                return;
            }

            const pairs = await AsyncStorage.multiGet(metaKeys);
            const docs = pairs
                .map(([_, jsonStr]) => {
                    try {
                        return JSON.parse(jsonStr);
                    } catch (e) {
                        return null;
                    }
                })
                .filter(Boolean)
                .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));

            setDocBookmarks(docs);
        } catch (err) {
            console.error("Error fetching doc bookmarks:", err);
        } finally {
            setLoadingDocs(false);
        }
    };

    // ==========================================
    // Unified Pull-to-Refresh & Header Refresh
    // ==========================================
    const handleRefresh = async () => {
        setRefreshing(true);
        try {
            let mInfo = memberInfo;
            if (!mInfo) {
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                    const { data } = await supabase
                        .from('members')
                        .select('id, institute_id')
                        .eq('user_id', user.id)
                        .single();
                    mInfo = data;
                    if (!mInfo) {
                        const { data: emailMember } = await supabase
                            .from('members')
                            .select('id, institute_id')
                            .eq('email', user.email)
                            .single();
                        mInfo = emailMember;
                    }
                    if (mInfo) setMemberInfo(mInfo);
                }
            }

            const promises = [fetchDocBookmarks()];
            if (mInfo) {
                promises.push(fetchQuestionBookmarks(mInfo.id));
                promises.push(fetchDailyBookmarks(mInfo.id, mInfo.institute_id || ORG_CONFIG.id || 10));
            }
            await Promise.allSettled(promises);
        } catch (err) {
            console.error("Refresh bookmarks error:", err);
        } finally {
            setRefreshing(false);
        }
    };

    // ==========================================
    // Handlers for Tab 1: MCQs
    // ==========================================
    const toggleExpand = useCallback((questionId) => {
        setExpandedQuestionIds(prev => {
            const next = new Set(prev);
            if (next.has(questionId)) next.delete(questionId);
            else next.add(questionId);
            return next;
        });
    }, []);

    const toggleExpandAll = useCallback(() => {
        setExpandedQuestionIds(prev => {
            if (prev.size === filteredAndSortedQuestions.length) {
                return new Set();
            } else {
                return new Set(filteredAndSortedQuestions.map(q => q.id));
            }
        });
    }, [filteredAndSortedQuestions]);

    const handleRemoveQuestionBookmark = (question) => {
        if (undoSnackbar?.timerId) clearTimeout(undoSnackbar.timerId);

        setQuestions(prev => prev.filter(q => q.id !== question.id));

        const timerId = setTimeout(async () => {
            try {
                if (memberInfo?.id) {
                    await supabase
                        .from('bookmarks')
                        .delete()
                        .eq('member_id', memberInfo.id)
                        .eq('question_id', question.id);
                }
            } catch (err) {
                console.error("Failed to delete question bookmark:", err);
            } finally {
                setUndoSnackbar(null);
            }
        }, 4000);

        setUndoSnackbar({ type: 'question', item: question, timerId });
        Animated.timing(snackbarFadeAnim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    };

    // ==========================================
    // Handlers for Tab 2: Daily Practice
    // ==========================================
    const toggleExpandDaily = useCallback((id) => {
        setExpandedDailyIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }, []);

    const handleRemoveDailyBookmark = async (item) => {
        try {
            setDailyBookmarks(prev => prev.filter(b => b.contentId !== item.contentId));

            const res = await fetch(getApiUrl('/api/daily-content/bookmark'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contentId: item.contentId,
                    memberId: memberInfo?.id,
                    instituteId: memberInfo?.institute_id || ORG_CONFIG.id || 10,
                    action: 'remove'
                })
            });
            await res.json();
        } catch (err) {
            console.error("Remove daily bookmark error:", err);
        }
    };

    // ==========================================
    // Handlers for Tab 3: ENotes & Reads
    // ==========================================
    const handleRemoveDocBookmark = async (doc) => {
        try {
            setDocBookmarks(prev => prev.filter(d => d.fileKey !== doc.fileKey));
            await AsyncStorage.removeItem(`pdf_meta_${doc.fileKey}`);
            await AsyncStorage.removeItem(`pdf_bookmark_${doc.fileKey}`);
        } catch (err) {
            console.error("Remove doc bookmark error:", err);
        }
    };

    const handleResumeDoc = (doc) => {
        if (doc.contentId) {
            router.push(`/course/content/${doc.contentId}`);
        } else {
            Alert.alert("Resume Reading", `Open this material in your course to resume at page ${doc.page}.`);
        }
    };

    // Undo Global Handler
    const handleUndo = () => {
        if (!undoSnackbar) return;
        clearTimeout(undoSnackbar.timerId);

        if (undoSnackbar.type === 'question') {
            setQuestions(prev => [undoSnackbar.item, ...prev]);
        }

        Animated.timing(snackbarFadeAnim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => {
            setUndoSnackbar(null);
        });
    };

    // Report Handlers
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
            if (!memberInfo?.id) throw new Error("Member not found");

            let apiSuccess = false;
            try {
                const response = await fetch(getApiUrl('/api/student/questions/report'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        questionId: reportQuestionId,
                        reportType: reportType,
                        comment: reportText,
                        memberId: memberInfo.id,
                        userId: memberInfo.auth_user_id,
                        email: memberInfo.email
                    })
                });
                if (response.ok) {
                    apiSuccess = true;
                }
            } catch (_) {}

            if (!apiSuccess) {
                const { error } = await supabase.from('question_reports').insert({
                    user_id: memberInfo.id,
                    question_id: reportQuestionId,
                    report_type: reportType,
                    comment: reportText,
                    status: 'open',
                    institute_id: memberInfo.institute_id
                });
                if (error) throw error;
            }

            Alert.alert("Success", "Report submitted successfully. We will review it shortly.");
            setReportModalVisible(false);
            setReportText('');
        } catch (error) {
            Alert.alert("Error", error.message || "Failed to submit report.");
        } finally {
            setSubmittingReport(false);
        }
    };

    // Subject Filter Badges for MCQs
    const subjectList = useMemo(() => {
        const counts = new Map();
        questions.forEach(q => {
            const key = q.subject_id ? String(q.subject_id) : 'other';
            const name = q.subjectInfo?.name || 'General';
            if (!counts.has(key)) {
                counts.set(key, { id: key, name, count: 0 });
            }
            counts.get(key).count += 1;
        });
        return Array.from(counts.values()).sort((a, b) => b.count - a.count);
    }, [questions]);

    // Filtered & Sorted MCQs
    const filteredAndSortedQuestions = useMemo(() => {
        let result = questions;

        if (selectedSubjectId !== 'all') {
            result = result.filter(q => {
                if (selectedSubjectId === 'other') return !q.subject_id;
                return String(q.subject_id) === String(selectedSubjectId);
            });
        }

        if (searchQuery.trim()) {
            const query = searchQuery.trim().toLowerCase();
            result = result.filter(q => {
                const textMatch = (q.question_text || '').toLowerCase().includes(query);
                const subjectMatch = (q.subjectInfo?.name || '').toLowerCase().includes(query);
                const parentSubjectMatch = (q.subjectInfo?.parentName || '').toLowerCase().includes(query);
                const explMatch = (q.explanation || '').toLowerCase().includes(query);
                return textMatch || subjectMatch || parentSubjectMatch || explMatch;
            });
        }

        result = [...result].sort((a, b) => {
            if (sortBy === 'oldest') {
                return (new Date(a.bookmarkedAt || 0)) - (new Date(b.bookmarkedAt || 0));
            } else if (sortBy === 'subject') {
                const subA = (a.subjectInfo?.name || 'Z').toLowerCase();
                const subB = (b.subjectInfo?.name || 'Z').toLowerCase();
                return subA.localeCompare(subB);
            }
            return (new Date(b.bookmarkedAt || 0)) - (new Date(a.bookmarkedAt || 0));
        });

        return result;
    }, [questions, selectedSubjectId, searchQuery, sortBy]);

    // Filtered Daily Bookmarks
    const filteredDailyBookmarks = useMemo(() => {
        if (dailyFilter === 'all') return dailyBookmarks;
        return dailyBookmarks.filter(b => {
            if (dailyFilter === 'question') return b.type === 'daily_mcq' || b.type === 'question';
            if (dailyFilter === 'ca') return b.type === 'current_affairs';
            return true;
        });
    }, [dailyBookmarks, dailyFilter]);

    // ==========================================
    // RENDER: Tab 1 (MCQs)
    // ==========================================
    const renderQuestionItem = ({ item, index }) => {
        const isExpanded = expandedQuestionIds.has(item.id);
        const subjectLabel = item.subjectInfo?.name || 'General';
        const cleanPreview = stripSimpleHtml(item.question_text);

        return (
            <View style={styles.cardContainer}>
                <View style={styles.cardHeader}>
                    <View style={styles.badgeRow}>
                        <View style={styles.indexBadge}>
                            <Text style={styles.indexText}>#{index + 1}</Text>
                        </View>
                        <View style={styles.subjectBadge}>
                            <Text style={styles.subjectBadgeText} numberOfLines={1}>
                                {subjectLabel}
                            </Text>
                        </View>
                    </View>

                    <View style={styles.actionRow}>
                        <TouchableOpacity
                            onPress={() => reportQuestion(item.id)}
                            style={styles.iconButton}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                            <Ionicons name="flag-outline" size={17} color="#94a3b8" />
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => handleRemoveQuestionBookmark(item)}
                            style={styles.iconButton}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                            <Ionicons name="bookmark" size={19} color="#2563EB" />
                        </TouchableOpacity>
                    </View>
                </View>

                {isExpanded ? (
                    <View style={styles.expandedContent}>
                        <View style={styles.webViewWrap}>
                            <MathWebView content={item.question_text} isQuestion={true} />
                        </View>

                        <View style={styles.optionsWrap}>
                            {item.options.map((opt, idx) => {
                                const optionLetter = String.fromCharCode(65 + idx);
                                const isCorrect = opt.is_correct;
                                return (
                                    <View
                                        key={opt.id || idx}
                                        style={[
                                            styles.optionRow,
                                            isCorrect ? styles.optionRowCorrect : styles.optionRowDefault
                                        ]}
                                    >
                                        <View
                                            style={[
                                                styles.optionCircle,
                                                isCorrect ? styles.optionCircleCorrect : styles.optionCircleDefault
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.optionCircleText,
                                                    isCorrect ? styles.optionCircleTextCorrect : styles.optionCircleTextDefault
                                                ]}
                                            >
                                                {opt.option_label || optionLetter}
                                            </Text>
                                        </View>
                                        <View style={styles.optionTextWrap}>
                                            <View pointerEvents="none">
                                                <MathWebView
                                                    content={opt.option_text}
                                                    isOption={true}
                                                    align="left"
                                                    style={{ minHeight: 22 }}
                                                />
                                            </View>
                                        </View>
                                        {isCorrect && (
                                            <Ionicons
                                                name="checkmark-circle"
                                                size={18}
                                                color="#16a34a"
                                                style={styles.checkIcon}
                                            />
                                        )}
                                    </View>
                                );
                            })}
                        </View>

                        {item.explanation && (
                            <View style={styles.explanationBox}>
                                <View style={styles.explanationHeader}>
                                    <Ionicons name="bulb-outline" size={15} color="#2563EB" />
                                    <Text style={styles.explanationTitle}>Explanation</Text>
                                </View>
                                <MathWebView content={stripExplanationHeader(item.explanation)} />
                            </View>
                        )}

                        {item.subjectInfo && (
                            <View style={styles.breadcrumbWrap}>
                                <Ionicons name="folder-outline" size={13} color="#64748b" />
                                <Text style={styles.breadcrumbText}>
                                    {item.subjectInfo.parentName ? `${item.subjectInfo.parentName} › ` : ''}
                                    <Text style={styles.breadcrumbHighlight}>{item.subjectInfo.name}</Text>
                                </Text>
                            </View>
                        )}
                    </View>
                ) : (
                    <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => toggleExpand(item.id)}
                        style={styles.collapsedPreview}
                    >
                        <Text style={styles.collapsedText} numberOfLines={2}>
                            {cleanPreview || "View question details..."}
                        </Text>
                        <View style={styles.collapsedFooter}>
                            <Text style={styles.optionsCountText}>
                                {item.options?.length || 4} Options • {item.explanation ? 'Explanation available' : 'Verified answer'}
                            </Text>
                            <View style={styles.tapToExpandWrap}>
                                <Text style={styles.tapToExpandText}>Tap to reveal</Text>
                                <Ionicons name="chevron-down" size={14} color="#2563EB" />
                            </View>
                        </View>
                    </TouchableOpacity>
                )}

                <TouchableOpacity
                    onPress={() => toggleExpand(item.id)}
                    style={styles.collapseToggleBar}
                    activeOpacity={0.6}
                >
                    <Text style={styles.collapseToggleText}>
                        {isExpanded ? 'Collapse Question' : 'Expand Full Solution'}
                    </Text>
                    <Ionicons
                        name={isExpanded ? 'chevron-up' : 'chevron-down'}
                        size={15}
                        color="#475569"
                    />
                </TouchableOpacity>
            </View>
        );
    };

    // ==========================================
    // RENDER: Tab 2 (Daily Practice)
    // ==========================================
    const renderDailyItem = ({ item, index }) => {
        const isCa = item.type === 'current_affairs';
        const isExpanded = expandedDailyIds.has(item.contentId);
        const dateStr = item.publish_date ? new Date(item.publish_date).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        }) : '';

        const points = item.content_data?.points || [];
        const mcqData = item.content_data || {};

        return (
            <View style={styles.cardContainer}>
                <View style={styles.cardHeader}>
                    <View style={styles.badgeRow}>
                        <View style={[styles.typeBadge, isCa ? styles.caBadge : styles.mcqBadge]}>
                            <Ionicons
                                name={isCa ? "newspaper-outline" : "help-circle-outline"}
                                size={12}
                                color={isCa ? "#0284c7" : "#d97706"}
                            />
                            <Text style={[styles.typeBadgeText, isCa ? styles.caBadgeText : styles.mcqBadgeText]}>
                                {isCa ? "Current Affairs" : "Question of the Day"}
                            </Text>
                        </View>
                        {dateStr ? <Text style={styles.dailyDateText}>{dateStr}</Text> : null}
                    </View>

                    <TouchableOpacity
                        onPress={() => handleRemoveDailyBookmark(item)}
                        style={styles.iconButton}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                        <Ionicons name="bookmark" size={19} color="#d97706" />
                    </TouchableOpacity>
                </View>

                <View style={styles.dailyBody}>
                    <Text style={styles.dailyTitle}>{item.title}</Text>

                    {isCa ? (
                        item.summary ? (
                            <Text style={styles.dailySummary}>{item.summary}</Text>
                        ) : null
                    ) : (
                        <View style={[styles.webViewWrap, { marginTop: 4, marginBottom: 8 }]}>
                            <MathWebView
                                content={mcqData.question_text || mcqData.question || item.summary}
                                isQuestion={true}
                                fontSize={13}
                            />
                        </View>
                    )}

                    {isCa && points.length > 0 && (
                        <View style={styles.caPointsBox}>
                            <Text style={styles.caPointsHeader}>Key Highlights ({points.length}):</Text>
                            {points.slice(0, isExpanded ? points.length : 2).map((pt, pIdx) => (
                                <View key={pIdx} style={styles.caPointRow}>
                                    <View style={styles.bulletDot} />
                                    <Text style={styles.caPointText}>{pt}</Text>
                                </View>
                            ))}
                            {points.length > 2 && (
                                <TouchableOpacity
                                    onPress={() => toggleExpandDaily(item.contentId)}
                                    style={styles.showMoreBtn}
                                >
                                    <Text style={styles.showMoreText}>
                                        {isExpanded ? 'Show Less' : `+ Show ${points.length - 2} More Points`}
                                    </Text>
                                    <Ionicons
                                        name={isExpanded ? 'chevron-up' : 'chevron-down'}
                                        size={13}
                                        color="#2563EB"
                                    />
                                </TouchableOpacity>
                            )}
                        </View>
                    )}

                    {!isCa && mcqData.options && Array.isArray(mcqData.options) && (
                        <View style={styles.dailyMcqOptionsWrap}>
                            {mcqData.options.map((opt, optIdx) => {
                                const isCorrect = opt.is_correct || opt.label === mcqData.answer;
                                return (
                                    <View
                                        key={opt.id || optIdx}
                                        style={[
                                            styles.optionRow,
                                            isCorrect ? styles.optionRowCorrect : styles.optionRowDefault
                                        ]}
                                    >
                                        <View
                                            style={[
                                                styles.optionCircle,
                                                isCorrect ? styles.optionCircleCorrect : styles.optionCircleDefault
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.optionCircleText,
                                                    isCorrect ? styles.optionCircleTextCorrect : styles.optionCircleTextDefault
                                                ]}
                                            >
                                                {opt.label}
                                            </Text>
                                        </View>
                                        <Text
                                            style={[
                                                styles.dailyOptionText,
                                                isCorrect && styles.dailyOptionTextCorrect
                                            ]}
                                        >
                                            {stripSimpleHtml(opt.text || opt.raw_text)}
                                        </Text>
                                        {isCorrect && (
                                            <Ionicons name="checkmark-circle" size={17} color="#16a34a" />
                                        )}
                                    </View>
                                );
                            })}
                            {mcqData.explanation ? (
                                <View style={styles.dailyExplBox}>
                                    <Text style={styles.dailyExplTitle}>Explanation:</Text>
                                    <View style={{ marginTop: 2 }}>
                                        <MathWebView
                                            content={stripExplanationHeader(mcqData.explanation)}
                                            fontSize={11.5}
                                        />
                                    </View>
                                </View>
                            ) : null}
                        </View>
                    )}
                </View>
            </View>
        );
    };

    // ==========================================
    // RENDER: Tab 3 (ENotes & Reads)
    // ==========================================
    const renderDocItem = ({ item }) => {
        const percent = item.totalPages && item.totalPages > 0
            ? Math.round((item.page / item.totalPages) * 100)
            : null;

        return (
            <View style={styles.docCardContainer}>
                <View style={styles.docIconWrap}>
                    <Ionicons name="document-text" size={26} color="#2563eb" />
                </View>

                <View style={styles.docInfoWrap}>
                    <Text style={styles.docTitle} numberOfLines={2}>
                        {item.title}
                    </Text>

                    <View style={styles.docMetaRow}>
                        <View style={styles.pageBadge}>
                            <Text style={styles.pageBadgeText}>
                                Page {item.page}{item.totalPages ? ` of ${item.totalPages}` : ''}
                            </Text>
                        </View>
                        {percent !== null && (
                            <Text style={styles.docPercentText}>{percent}% Completed</Text>
                        )}
                    </View>
                </View>

                <View style={styles.docActionsWrap}>
                    <TouchableOpacity
                        onPress={() => handleResumeDoc(item)}
                        style={styles.resumeButton}
                    >
                        <Ionicons name="play" size={13} color="#ffffff" />
                        <Text style={styles.resumeButtonText}>Resume</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => handleRemoveDocBookmark(item)}
                        style={styles.docDeleteBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                        <Ionicons name="trash-outline" size={16} color="#94a3b8" />
                    </TouchableOpacity>
                </View>
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.screenContainer}>
            {/* Top Hub Bar */}
            <View style={styles.topBar}>
                <TouchableOpacity
                    onPress={() => router.back()}
                    style={styles.backButton}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Ionicons name="arrow-back" size={24} color="#0f172a" />
                </TouchableOpacity>
                <View style={styles.titleWrap}>
                    <Text style={styles.titleText}>Revision & Bookmarks</Text>
                    <Text style={styles.subtitleText}>
                        Your saved study materials & mistake log
                    </Text>
                </View>
                <TouchableOpacity
                    onPress={handleRefresh}
                    disabled={refreshing}
                    style={styles.refreshButton}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    activeOpacity={0.7}
                >
                    {refreshing ? (
                        <ActivityIndicator size="small" color="#2563eb" />
                    ) : (
                        <Ionicons name="refresh" size={20} color="#2563eb" />
                    )}
                </TouchableOpacity>
            </View>

            {/* Segmented Hub Tabs */}
            <View style={styles.hubTabBar}>
                <TouchableOpacity
                    onPress={() => setActiveTab('questions')}
                    style={[styles.hubTab, activeTab === 'questions' && styles.hubTabActive]}
                >
                    <Ionicons
                        name="bookmark"
                        size={15}
                        color={activeTab === 'questions' ? '#2563eb' : '#64748b'}
                    />
                    <Text style={[styles.hubTabText, activeTab === 'questions' && styles.hubTabTextActive]}>
                        MCQs ({questions.length})
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={() => setActiveTab('daily')}
                    style={[styles.hubTab, activeTab === 'daily' && styles.hubTabActive]}
                >
                    <Ionicons
                        name="calendar-outline"
                        size={15}
                        color={activeTab === 'daily' ? '#2563eb' : '#64748b'}
                    />
                    <Text style={[styles.hubTabText, activeTab === 'daily' && styles.hubTabTextActive]}>
                        Daily ({dailyBookmarks.length})
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={() => setActiveTab('enotes')}
                    style={[styles.hubTab, activeTab === 'enotes' && styles.hubTabActive]}
                >
                    <Ionicons
                        name="document-text-outline"
                        size={15}
                        color={activeTab === 'enotes' ? '#2563eb' : '#64748b'}
                    />
                    <Text style={[styles.hubTabText, activeTab === 'enotes' && styles.hubTabTextActive]}>
                        ENotes ({docBookmarks.length})
                    </Text>
                </TouchableOpacity>
            </View>

            {/* TAB 1: MCQs & EXAM QUESTIONS */}
            {activeTab === 'questions' && (
                <View style={styles.tabContentContainer}>
                    {/* Search Bar */}
                    {questions.length > 0 && (
                        <View style={styles.searchContainer}>
                            <View style={styles.searchInputWrap}>
                                <Ionicons name="search" size={17} color="#94a3b8" style={styles.searchIcon} />
                                <TextInput
                                    style={styles.searchInput}
                                    placeholder="Search questions, topics, formulas..."
                                    placeholderTextColor="#94a3b8"
                                    value={searchQuery}
                                    onChangeText={setSearchQuery}
                                    returnKeyType="search"
                                    clearButtonMode="while-editing"
                                />
                                {searchQuery.length > 0 && (
                                    <TouchableOpacity
                                        onPress={() => setSearchQuery('')}
                                        style={styles.clearSearchBtn}
                                    >
                                        <Ionicons name="close-circle" size={18} color="#94a3b8" />
                                    </TouchableOpacity>
                                )}
                            </View>
                        </View>
                    )}

                    {/* Subject Filter Chips */}
                    {subjectList.length > 1 && (
                        <View style={styles.subjectFilterBar}>
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={styles.subjectChipsScroll}
                            >
                                <TouchableOpacity
                                    onPress={() => setSelectedSubjectId('all')}
                                    style={[
                                        styles.chip,
                                        selectedSubjectId === 'all' ? styles.chipActive : styles.chipInactive
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.chipText,
                                            selectedSubjectId === 'all' ? styles.chipTextActive : styles.chipTextInactive
                                        ]}
                                    >
                                        All ({questions.length})
                                    </Text>
                                </TouchableOpacity>

                                {subjectList.map(sub => {
                                    const isSelected = selectedSubjectId === sub.id;
                                    return (
                                        <TouchableOpacity
                                            key={sub.id}
                                            onPress={() => setSelectedSubjectId(sub.id)}
                                            style={[
                                                styles.chip,
                                                isSelected ? styles.chipActive : styles.chipInactive
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.chipText,
                                                    isSelected ? styles.chipTextActive : styles.chipTextInactive
                                                ]}
                                                numberOfLines={1}
                                            >
                                                {sub.name} ({sub.count})
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        </View>
                    )}

                    {/* Secondary Toolbar */}
                    {questions.length > 0 && (
                        <View style={styles.toolbar}>
                            <Text style={styles.resultCountText}>
                                Showing {filteredAndSortedQuestions.length} of {questions.length}
                            </Text>

                            <View style={styles.sortRow}>
                                <TouchableOpacity
                                    onPress={() => setSortBy(prev => prev === 'newest' ? 'oldest' : prev === 'oldest' ? 'subject' : 'newest')}
                                    style={styles.sortButton}
                                >
                                    <Ionicons name="swap-vertical" size={14} color="#475569" />
                                    <Text style={styles.sortText}>
                                        {sortBy === 'newest' ? 'Newest' : sortBy === 'oldest' ? 'Oldest' : 'Subject'}
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    onPress={toggleExpandAll}
                                    style={styles.expandAllBtn}
                                >
                                    <Text style={styles.expandAllBtnText}>
                                        {expandedQuestionIds.size === filteredAndSortedQuestions.length && filteredAndSortedQuestions.length > 0
                                            ? 'Collapse All'
                                            : 'Expand All'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    )}

                    {/* MCQ FlatList */}
                    {loadingQuestions ? (
                        <View style={styles.centerContainer}>
                            <ActivityIndicator size="large" color="#2563EB" />
                            <Text style={styles.loadingText}>Loading saved questions...</Text>
                        </View>
                    ) : questions.length === 0 ? (
                        <ScrollView
                            contentContainerStyle={{ flexGrow: 1 }}
                            refreshControl={
                                <RefreshControl
                                    refreshing={refreshing}
                                    onRefresh={handleRefresh}
                                    colors={['#2563eb']}
                                    tintColor="#2563eb"
                                />
                            }
                        >
                            <View style={styles.emptyContainer}>
                                <View style={styles.emptyIconCircle}>
                                    <Ionicons name="bookmark-outline" size={44} color="#94a3b8" />
                                </View>
                                <Text style={styles.emptyTitle}>No MCQs Bookmarked</Text>
                                <Text style={styles.emptySubtitle}>
                                    Tap the bookmark icon 🔖 on any question during test review to save it here for revision.
                                </Text>
                            </View>
                        </ScrollView>
                    ) : filteredAndSortedQuestions.length === 0 ? (
                        <ScrollView
                            contentContainerStyle={{ flexGrow: 1 }}
                            refreshControl={
                                <RefreshControl
                                    refreshing={refreshing}
                                    onRefresh={handleRefresh}
                                    colors={['#2563eb']}
                                    tintColor="#2563eb"
                                />
                            }
                        >
                            <View style={styles.emptyContainer}>
                                <View style={styles.emptyIconCircle}>
                                    <Ionicons name="search-outline" size={40} color="#94a3b8" />
                                </View>
                                <Text style={styles.emptyTitle}>No Matching Questions</Text>
                                <Text style={styles.emptySubtitle}>
                                    No bookmarks match your search "{searchQuery}" or selected subject.
                                </Text>
                                <TouchableOpacity
                                    onPress={() => {
                                        setSearchQuery('');
                                        setSelectedSubjectId('all');
                                    }}
                                    style={styles.clearFilterButton}
                                >
                                    <Text style={styles.clearFilterButtonText}>Reset Filters</Text>
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    ) : (
                        <FlatList
                            data={filteredAndSortedQuestions}
                            renderItem={renderQuestionItem}
                            keyExtractor={item => item.id.toString()}
                            contentContainerStyle={styles.listContent}
                            initialNumToRender={8}
                            maxToRenderPerBatch={8}
                            windowSize={7}
                            removeClippedSubviews={Platform.OS === 'android'}
                            refreshControl={
                                <RefreshControl
                                    refreshing={refreshing}
                                    onRefresh={handleRefresh}
                                    colors={['#2563eb']}
                                    tintColor="#2563eb"
                                />
                            }
                        />
                    )}
                </View>
            )}

            {/* TAB 2: DAILY PRACTICE */}
            {activeTab === 'daily' && (
                <View style={styles.tabContentContainer}>
                    {dailyBookmarks.length > 0 && (
                        <View style={styles.dailyFilterBar}>
                            <TouchableOpacity
                                onPress={() => setDailyFilter('all')}
                                style={[styles.chip, dailyFilter === 'all' ? styles.chipActive : styles.chipInactive]}
                            >
                                <Text style={[styles.chipText, dailyFilter === 'all' ? styles.chipTextActive : styles.chipTextInactive]}>
                                    All ({dailyBookmarks.length})
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => setDailyFilter('ca')}
                                style={[styles.chip, dailyFilter === 'ca' ? styles.chipActive : styles.chipInactive]}
                            >
                                <Text style={[styles.chipText, dailyFilter === 'ca' ? styles.chipTextActive : styles.chipTextInactive]}>
                                    Current Affairs
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => setDailyFilter('question')}
                                style={[styles.chip, dailyFilter === 'question' ? styles.chipActive : styles.chipInactive]}
                            >
                                <Text style={[styles.chipText, dailyFilter === 'question' ? styles.chipTextActive : styles.chipTextInactive]}>
                                    Daily Questions
                                </Text>
                            </TouchableOpacity>
                        </View>
                    )}

                    {loadingDaily ? (
                        <View style={styles.centerContainer}>
                            <ActivityIndicator size="large" color="#d97706" />
                            <Text style={styles.loadingText}>Loading daily practice bookmarks...</Text>
                        </View>
                    ) : dailyBookmarks.length === 0 ? (
                        <ScrollView
                            contentContainerStyle={{ flexGrow: 1 }}
                            refreshControl={
                                <RefreshControl
                                    refreshing={refreshing}
                                    onRefresh={handleRefresh}
                                    colors={['#d97706']}
                                    tintColor="#d97706"
                                />
                            }
                        >
                            <View style={styles.emptyContainer}>
                                <View style={[styles.emptyIconCircle, { backgroundColor: '#fef3c7' }]}>
                                    <Ionicons name="calendar-outline" size={44} color="#d97706" />
                                </View>
                                <Text style={styles.emptyTitle}>No Daily Practice Bookmarked</Text>
                                <Text style={styles.emptySubtitle}>
                                    Tap the bookmark icon 🔖 on Question of the Day or Current Affairs cards on your Dashboard to save them here.
                                </Text>
                                <TouchableOpacity
                                    onPress={() => router.push('/(drawer)/home/Dashboard')}
                                    style={[styles.clearFilterButton, { backgroundColor: '#d97706' }]}
                                >
                                    <Text style={styles.clearFilterButtonText}>Explore Daily Practice</Text>
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    ) : (
                        <FlatList
                            data={filteredDailyBookmarks}
                            renderItem={renderDailyItem}
                            keyExtractor={item => String(item.bookmarkId || item.contentId)}
                            contentContainerStyle={styles.listContent}
                            refreshControl={
                                <RefreshControl
                                    refreshing={refreshing}
                                    onRefresh={handleRefresh}
                                    colors={['#d97706']}
                                    tintColor="#d97706"
                                />
                            }
                        />
                    )}
                </View>
            )}

            {/* TAB 3: ENOTES & READS */}
            {activeTab === 'enotes' && (
                <View style={styles.tabContentContainer}>
                    {loadingDocs ? (
                        <View style={styles.centerContainer}>
                            <ActivityIndicator size="large" color="#2563eb" />
                            <Text style={styles.loadingText}>Loading document reading positions...</Text>
                        </View>
                    ) : docBookmarks.length === 0 ? (
                        <ScrollView
                            contentContainerStyle={{ flexGrow: 1 }}
                            refreshControl={
                                <RefreshControl
                                    refreshing={refreshing}
                                    onRefresh={handleRefresh}
                                    colors={['#2563eb']}
                                    tintColor="#2563eb"
                                />
                            }
                        >
                            <View style={styles.emptyContainer}>
                                <View style={[styles.emptyIconCircle, { backgroundColor: '#eff6ff' }]}>
                                    <Ionicons name="document-text-outline" size={44} color="#2563eb" />
                                </View>
                                <Text style={styles.emptyTitle}>No ENotes or PDF Bookmarks</Text>
                                <Text style={styles.emptySubtitle}>
                                    When reading any course material or formula sheet, your reading position is automatically saved here so you can jump right back in.
                                </Text>
                            </View>
                        </ScrollView>
                    ) : (
                        <FlatList
                            data={docBookmarks}
                            renderItem={renderDocItem}
                            keyExtractor={item => item.fileKey}
                            contentContainerStyle={styles.listContent}
                            refreshControl={
                                <RefreshControl
                                    refreshing={refreshing}
                                    onRefresh={handleRefresh}
                                    colors={['#2563eb']}
                                    tintColor="#2563eb"
                                />
                            }
                        />
                    )}
                </View>
            )}

            {/* Global Undo Snackbar */}
            {undoSnackbar && (
                <Animated.View style={[styles.snackbarContainer, { opacity: snackbarFadeAnim }]}>
                    <View style={styles.snackbarContent}>
                        <Ionicons name="checkmark-circle" size={18} color="#22c55e" />
                        <Text style={styles.snackbarText}>Item removed from bookmarks</Text>
                        <TouchableOpacity onPress={handleUndo} style={styles.undoBtn}>
                            <Text style={styles.undoText}>UNDO</Text>
                        </TouchableOpacity>
                    </View>
                </Animated.View>
            )}

            {/* Question Report Modal */}
            <Modal
                visible={reportModalVisible}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setReportModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Report Issue</Text>
                            <TouchableOpacity onPress={() => setReportModalVisible(false)}>
                                <Ionicons name="close" size={22} color="#94a3b8" />
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.modalLabel}>Issue Type</Text>
                        <View style={styles.dropdownContainer}>
                            <TouchableOpacity
                                onPress={() => setShowReportTypeDropdown(!showReportTypeDropdown)}
                                style={styles.dropdownTrigger}
                            >
                                <Text style={styles.dropdownText} numberOfLines={1}>{reportType}</Text>
                                <Ionicons name={showReportTypeDropdown ? "chevron-up" : "chevron-down"} size={16} color="#64748b" />
                            </TouchableOpacity>

                            {showReportTypeDropdown && (
                                <View style={styles.dropdownMenu}>
                                    {reportOptions.map((option, idx) => (
                                        <TouchableOpacity
                                            key={idx}
                                            onPress={() => {
                                                setReportType(option);
                                                setShowReportTypeDropdown(false);
                                            }}
                                            style={[
                                                styles.dropdownItem,
                                                option === reportType && styles.dropdownItemActive
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.dropdownItemText,
                                                    option === reportType && styles.dropdownItemTextActive
                                                ]}
                                            >
                                                {option}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            )}
                        </View>

                        <Text style={styles.modalLabel}>Details</Text>
                        <TextInput
                            style={styles.modalTextInput}
                            multiline
                            textAlignVertical="top"
                            placeholder="Describe the issue or error..."
                            placeholderTextColor="#94a3b8"
                            value={reportText}
                            onChangeText={setReportText}
                        />

                        <View style={styles.modalButtonRow}>
                            <TouchableOpacity
                                disabled={submittingReport}
                                onPress={() => setReportModalVisible(false)}
                                style={styles.modalCancelBtn}
                            >
                                <Text style={styles.modalCancelText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                disabled={submittingReport}
                                onPress={submitReport}
                                style={styles.modalSubmitBtn}
                            >
                                {submittingReport ? (
                                    <ActivityIndicator size="small" color="#fff" />
                                ) : (
                                    <Text style={styles.modalSubmitText}>Submit Report</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    screenContainer: {
        flex: 1,
        backgroundColor: '#f8fafc'
    },
    topBar: {
        backgroundColor: '#ffffff',
        paddingTop: Platform.OS === 'android' ? 44 : 12,
        paddingBottom: 10,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'center',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9'
    },
    backButton: {
        marginRight: 12,
        padding: 4
    },
    refreshButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#eff6ff',
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: 8
    },
    titleWrap: {
        flex: 1
    },
    titleText: {
        fontSize: 18,
        fontWeight: '700',
        color: '#0f172a'
    },
    subtitleText: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 1
    },
    hubTabBar: {
        flexDirection: 'row',
        backgroundColor: '#ffffff',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderBottomWidth: 1,
        borderBottomColor: '#e2e8f0',
        gap: 6
    },
    hubTab: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: '#f8fafc'
    },
    hubTabActive: {
        backgroundColor: '#eff6ff',
        borderWidth: 1,
        borderColor: '#bfdbfe'
    },
    hubTabText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#64748b'
    },
    hubTabTextActive: {
        color: '#2563eb',
        fontWeight: '700'
    },
    tabContentContainer: {
        flex: 1
    },
    searchContainer: {
        paddingHorizontal: 14,
        paddingTop: 10,
        paddingBottom: 8,
        backgroundColor: '#ffffff'
    },
    searchInputWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f1f5f9',
        borderRadius: 10,
        paddingHorizontal: 10,
        height: 38
    },
    searchIcon: {
        marginRight: 8
    },
    searchInput: {
        flex: 1,
        fontSize: 13,
        color: '#0f172a',
        paddingVertical: 0
    },
    clearSearchBtn: {
        padding: 4
    },
    subjectFilterBar: {
        backgroundColor: '#ffffff',
        borderBottomWidth: 1,
        borderBottomColor: '#e2e8f0',
        paddingBottom: 8
    },
    subjectChipsScroll: {
        paddingHorizontal: 14,
        gap: 6
    },
    dailyFilterBar: {
        flexDirection: 'row',
        paddingHorizontal: 14,
        paddingVertical: 8,
        backgroundColor: '#ffffff',
        borderBottomWidth: 1,
        borderBottomColor: '#e2e8f0',
        gap: 6
    },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
        borderWidth: 1
    },
    chipActive: {
        backgroundColor: '#2563eb',
        borderColor: '#2563eb'
    },
    chipInactive: {
        backgroundColor: '#f8fafc',
        borderColor: '#e2e8f0'
    },
    chipText: {
        fontSize: 12,
        fontWeight: '600'
    },
    chipTextActive: {
        color: '#ffffff'
    },
    chipTextInactive: {
        color: '#475569'
    },
    toolbar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 8
    },
    resultCountText: {
        fontSize: 12,
        color: '#64748b',
        fontWeight: '500'
    },
    sortRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6
    },
    sortButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6
    },
    sortText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#475569'
    },
    expandAllBtn: {
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6
    },
    expandAllBtnText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#2563eb'
    },
    listContent: {
        paddingBottom: 60,
        paddingTop: 8
    },
    cardContainer: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginHorizontal: 12,
        marginBottom: 10,
        shadowColor: '#000',
        shadowOpacity: 0.03,
        shadowOffset: { width: 0, height: 1 },
        shadowRadius: 3,
        elevation: 1,
        overflow: 'hidden'
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingTop: 10,
        paddingBottom: 6,
        borderBottomWidth: 1,
        borderBottomColor: '#f8fafc'
    },
    badgeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        flex: 1,
        marginRight: 8
    },
    indexBadge: {
        backgroundColor: '#f1f5f9',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6
    },
    indexText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#64748b'
    },
    subjectBadge: {
        backgroundColor: '#eff6ff',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
        maxWidth: '80%'
    },
    subjectBadgeText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#2563eb'
    },
    typeBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6
    },
    caBadge: {
        backgroundColor: '#f0f9ff',
        borderWidth: 1,
        borderColor: '#bae6fd'
    },
    mcqBadge: {
        backgroundColor: '#fef3c7',
        borderWidth: 1,
        borderColor: '#fde68a'
    },
    typeBadgeText: {
        fontSize: 11,
        fontWeight: '700'
    },
    caBadgeText: {
        color: '#0284c7'
    },
    mcqBadgeText: {
        color: '#d97706'
    },
    dailyDateText: {
        fontSize: 11,
        color: '#94a3b8',
        fontWeight: '500'
    },
    actionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4
    },
    iconButton: {
        padding: 5
    },
    collapsedPreview: {
        paddingHorizontal: 14,
        paddingTop: 8,
        paddingBottom: 10
    },
    collapsedText: {
        fontSize: 13,
        color: '#1e293b',
        lineHeight: 19
    },
    collapsedFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 8
    },
    optionsCountText: {
        fontSize: 11,
        color: '#64748b',
        fontWeight: '500'
    },
    tapToExpandWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2
    },
    tapToExpandText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#2563eb'
    },
    expandedContent: {
        paddingHorizontal: 12,
        paddingTop: 8,
        paddingBottom: 10
    },
    webViewWrap: {
        marginBottom: 10
    },
    optionsWrap: {
        gap: 6
    },
    optionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 8,
        borderRadius: 8,
        borderWidth: 1
    },
    optionRowDefault: {
        backgroundColor: '#f8fafc',
        borderColor: '#e2e8f0'
    },
    optionRowCorrect: {
        backgroundColor: '#f0fdf4',
        borderColor: '#86efac'
    },
    optionCircle: {
        width: 22,
        height: 22,
        borderRadius: 11,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 8
    },
    optionCircleDefault: {
        backgroundColor: '#ffffff',
        borderColor: '#cbd5e1'
    },
    optionCircleCorrect: {
        backgroundColor: '#16a34a',
        borderColor: '#16a34a'
    },
    optionCircleText: {
        fontSize: 11,
        fontWeight: '700'
    },
    optionCircleTextDefault: {
        color: '#334155'
    },
    optionCircleTextCorrect: {
        color: '#ffffff'
    },
    optionTextWrap: {
        flex: 1
    },
    checkIcon: {
        marginLeft: 6
    },
    explanationBox: {
        marginTop: 12,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#f1f5f9'
    },
    explanationHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginBottom: 4
    },
    explanationTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#2563eb'
    },
    breadcrumbWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginTop: 10,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#f1f5f9'
    },
    breadcrumbText: {
        fontSize: 11,
        color: '#64748b'
    },
    breadcrumbHighlight: {
        color: '#2563eb',
        fontWeight: '600'
    },
    collapseToggleBar: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 4,
        paddingVertical: 7,
        backgroundColor: '#f8fafc',
        borderTopWidth: 1,
        borderTopColor: '#f1f5f9'
    },
    collapseToggleText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#475569'
    },
    dailyBody: {
        padding: 12
    },
    dailyTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0f172a',
        marginBottom: 4
    },
    dailySummary: {
        fontSize: 12,
        color: '#475569',
        lineHeight: 18,
        marginBottom: 8
    },
    caPointsBox: {
        backgroundColor: '#f8fafc',
        padding: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#f1f5f9',
        marginTop: 4
    },
    caPointsHeader: {
        fontSize: 11,
        fontWeight: '700',
        color: '#0369a1',
        marginBottom: 6
    },
    caPointRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: 4
    },
    bulletDot: {
        width: 5,
        height: 5,
        borderRadius: 2.5,
        backgroundColor: '#0284c7',
        marginTop: 6,
        marginRight: 6
    },
    caPointText: {
        fontSize: 12,
        color: '#334155',
        flex: 1,
        lineHeight: 17
    },
    showMoreBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
        paddingTop: 6
    },
    showMoreText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#2563eb'
    },
    dailyMcqOptionsWrap: {
        marginTop: 6,
        gap: 5
    },
    dailyOptionText: {
        fontSize: 12,
        color: '#334155',
        flex: 1
    },
    dailyOptionTextCorrect: {
        fontWeight: '600',
        color: '#15803d'
    },
    dailyExplBox: {
        marginTop: 8,
        padding: 8,
        backgroundColor: '#eff6ff',
        borderRadius: 6
    },
    dailyExplTitle: {
        fontSize: 11,
        fontWeight: '700',
        color: '#1d4ed8',
        marginBottom: 2
    },
    dailyExplText: {
        fontSize: 11,
        color: '#1e3a8a',
        lineHeight: 16
    },
    docCardContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#ffffff',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        padding: 12,
        marginHorizontal: 12,
        marginBottom: 8,
        shadowColor: '#000',
        shadowOpacity: 0.03,
        shadowOffset: { width: 0, height: 1 },
        shadowRadius: 2,
        elevation: 1
    },
    docIconWrap: {
        width: 44,
        height: 44,
        borderRadius: 10,
        backgroundColor: '#eff6ff',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10
    },
    docInfoWrap: {
        flex: 1
    },
    docTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0f172a',
        marginBottom: 4
    },
    docMetaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6
    },
    pageBadge: {
        backgroundColor: '#f1f5f9',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4
    },
    pageBadgeText: {
        fontSize: 10,
        fontWeight: '600',
        color: '#475569'
    },
    docPercentText: {
        fontSize: 10,
        color: '#16a34a',
        fontWeight: '600'
    },
    docActionsWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginLeft: 8
    },
    resumeButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#2563eb',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 6
    },
    resumeButtonText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#ffffff'
    },
    docDeleteBtn: {
        padding: 6
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24
    },
    loadingText: {
        fontSize: 13,
        color: '#64748b',
        marginTop: 10
    },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 32
    },
    emptyIconCircle: {
        width: 72,
        height: 72,
        borderRadius: 36,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 14
    },
    emptyTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#0f172a',
        marginBottom: 6,
        textAlign: 'center'
    },
    emptySubtitle: {
        fontSize: 13,
        color: '#64748b',
        textAlign: 'center',
        lineHeight: 18,
        maxWidth: 280
    },
    clearFilterButton: {
        marginTop: 16,
        paddingHorizontal: 16,
        paddingVertical: 8,
        backgroundColor: '#2563eb',
        borderRadius: 8
    },
    clearFilterButtonText: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '600'
    },
    snackbarContainer: {
        position: 'absolute',
        bottom: 24,
        left: 16,
        right: 16,
        zIndex: 100
    },
    snackbarContent: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#0f172a',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowOffset: { width: 0, height: 3 },
        shadowRadius: 5,
        elevation: 6
    },
    snackbarText: {
        color: '#ffffff',
        fontSize: 13,
        marginLeft: 8,
        flex: 1
    },
    undoBtn: {
        paddingHorizontal: 10,
        paddingVertical: 4
    },
    undoText: {
        color: '#60a5fa',
        fontWeight: '700',
        fontSize: 12
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16
    },
    modalCard: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 20,
        width: '100%',
        maxWidth: 360
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 14
    },
    modalTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#0f172a'
    },
    modalLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: '#334155',
        marginBottom: 6
    },
    dropdownContainer: {
        position: 'relative',
        zIndex: 10,
        marginBottom: 12
    },
    dropdownTrigger: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 8,
        padding: 10,
        backgroundColor: '#ffffff'
    },
    dropdownText: {
        fontSize: 12,
        color: '#334155',
        flex: 1
    },
    dropdownMenu: {
        position: 'absolute',
        top: '100%',
        left: 0,
        right: 0,
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        borderRadius: 8,
        marginTop: 4,
        shadowColor: '#000',
        shadowOpacity: 0.1,
        shadowOffset: { width: 0, height: 2 },
        shadowRadius: 4,
        elevation: 4,
        overflow: 'hidden'
    },
    dropdownItem: {
        padding: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9'
    },
    dropdownItemActive: {
        backgroundColor: '#eff6ff'
    },
    dropdownItemText: {
        fontSize: 12,
        color: '#334155'
    },
    dropdownItemTextActive: {
        color: '#2563eb',
        fontWeight: '600'
    },
    modalTextInput: {
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 8,
        padding: 10,
        height: 80,
        fontSize: 12,
        color: '#0f172a',
        marginBottom: 16
    },
    modalButtonRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 8
    },
    modalCancelBtn: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#cbd5e1',
        backgroundColor: '#ffffff'
    },
    modalCancelText: {
        fontSize: 12,
        color: '#475569',
        fontWeight: '600'
    },
    modalSubmitBtn: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: '#ef4444'
    },
    modalSubmitText: {
        fontSize: 12,
        color: '#ffffff',
        fontWeight: '700'
    }
});
