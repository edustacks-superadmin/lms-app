
import React, { useEffect, useState, useRef, useMemo } from 'react';
import { View, Text, ActivityIndicator, TouchableOpacity, StatusBar, ScrollView, Image, Modal, TextInput, useWindowDimensions, BackHandler } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { Audio } from 'expo-av';
import { useLocalSearchParams, useRouter, Stack, useNavigation } from 'expo-router';
import { supabase } from '../../../lib/supabase';
import CustomVideoPlayer from '../../../components/CustomVideoPlayer';
import PdfViewer from '../../../components/PdfViewer';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import FeedbackModal from '../../../components/FeedbackModal';
import MathWebView from '../../../components/MathWebView';
import { KATEX_CSS, KATEX_JS, KATEX_AUTO_RENDER_JS } from '../../../utils/katexBundle';
import ENotesReader from '../../../components/enotes/ENotesReader';
import ENotesReportModal from '../../../components/enotes/ENotesReportModal';
import EBookletReader from '../../../components/ebooklet/EBookletReader';
import WhatsAppOtpModal from '../../../components/WhatsAppOtpModal';
import { getApiUrl } from '../../../config/organization';
import * as ScreenCapture from 'expo-screen-capture';
import * as ScreenOrientation from 'expo-screen-orientation';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { isScreenshotProtectionEnabled } from '../../../lib/configService';
import {
    getMemoryContentMeta,
    loadCachedContentMeta,
    saveCachedContentMeta,
} from '../../../utils/contentMetaCache';
import {
    saveOfflineLectureIndex,
    encryptAndSaveAudioFile,
    decryptAudioToTempFile,
} from '../../../utils/offlineSlidesStorage';

export default function ContentPlayer() {
    const { id, offline } = useLocalSearchParams();
    const router = useRouter();
    const initialMeta = id ? getMemoryContentMeta(id) : null;
    const [content, setContent] = useState(initialMeta);
    const [loading, setLoading] = useState(!initialMeta);

    // New States for Exam Features
    const [attempts, setAttempts] = useState([]);
    const [examDetails, setExamDetails] = useState(null);
    const [selectedMode, setSelectedMode] = useState('exam'); // 'exam' or 'quiz'
    const [showOtpModal, setShowOtpModal] = useState(false);
    const [otpInitialPhone, setOtpInitialPhone] = useState('');
    const [checkingOtp, setCheckingOtp] = useState(false);

    // Feedback State
    const [feedbackForm, setFeedbackForm] = useState(null);
    const [showFeedbackModal, setShowFeedbackModal] = useState(false);
    const [isMarkingComplete, setIsMarkingComplete] = useState(false);
    const [isCompleted, setIsCompleted] = useState(false); // Local state for immediate UI update

    // Video Restriction State
    const [videoAccess, setVideoAccess] = useState(null);
    const [videoBlocked, setVideoBlocked] = useState(false);
    const [lastWatchUpdate, setLastWatchUpdate] = useState(0);
    const [lastPosition, setLastPosition] = useState(0);
    const [memberId, setMemberId] = useState(null);
    const [playbackRate, setPlaybackRate] = useState(1);
    const videoPlayerRef = useRef(null);
    const { width: winW, height: winH } = useWindowDimensions();
    const isLandscape = winW > winH;
    const playerHeight = isLandscape ? Math.max(260, winH - 135) : Math.round((winW * 9) / 16);
    const playerWidth = isLandscape ? Math.min(winW, Math.round((playerHeight * 16) / 9)) : winW;

    const handleSeekBy = (deltaSec) => {
        videoPlayerRef.current?.injectJavaScript(`window.__lmsSeekBy && window.__lmsSeekBy(${deltaSec}); true;`);
    };

    const handleSetRate = (rate) => {
        setPlaybackRate(rate);
        videoPlayerRef.current?.injectJavaScript(`window.__lmsSetRate && window.__lmsSetRate(${rate}); true;`);
    };

    useEffect(() => {
        fetchContent();
    }, [id]);

    // Screenshot Protection for Course Materials & Content
    useEffect(() => {
        let isMounted = true;
        const initProtection = async () => {
            try {
                const shouldBlock = await isScreenshotProtectionEnabled('pdf');
                if (!__DEV__ && shouldBlock && isMounted) {
                    await ScreenCapture.preventScreenCaptureAsync();
                }
            } catch (e) {
                console.warn('Error setting content screen capture protection:', e);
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



    const fetchContent = async () => {
        try {
            if (!id || id === 'undefined') {
                console.warn('Invalid Content ID:', id);
                setLoading(false);
                return;
            }

            const contentIdNum = parseInt(id, 10);

            // Hydrate cached chapter_contents metadata immediately for instant reader mount
            if (!content) {
                const cachedMeta = await loadCachedContentMeta(contentIdNum);
                if (cachedMeta && cachedMeta.type !== 'exam') {
                    setContent(cachedMeta);
                    if (cachedMeta.member_id) setMemberId(cachedMeta.member_id);
                    setLoading(false);
                }
            }

            // 1. Run session, cached member ID, and content fetch in parallel (avoid slow auth.getUser() network call)
            const [sessionRes, cachedMid, contentRes] = await Promise.all([
                supabase.auth.getSession(),
                AsyncStorage.getItem('app_logged_in_member_id').catch(() => null),
                supabase
                    .from('chapter_contents')
                    .select(`
                        *,
                        chapters!inner (
                            course_id
                        )
                    `)
                    .eq('id', contentIdNum)
                    .single()
            ]);

            const user = sessionRes?.data?.session?.user || null;
            const { data, error } = contentRes;
            if (error) throw error;

            // Resolve logged-in member ID (use cached ID immediately; only query members if missing)
            let currentMemberId = cachedMid ? parseInt(cachedMid, 10) : null;
            if (!currentMemberId && user) {
                let { data: memberData } = await supabase.from('members').select('id').eq('auth_user_id', user.id).maybeSingle();
                if (!memberData && user.email) {
                    const { data: emailMember } = await supabase.from('members').select('id').ilike('email', user.email.trim()).maybeSingle();
                    memberData = emailMember;
                }
                if (memberData?.id) {
                    currentMemberId = memberData.id;
                    AsyncStorage.setItem('app_logged_in_member_id', String(memberData.id)).catch(() => {});
                }
            }
            if (currentMemberId) {
                setMemberId(currentMemberId);
            }

            // Flatten the course_id and attach member_id
            const contentWithCourseId = {
                ...data,
                course_id: data.chapters?.course_id,
                member_id: currentMemberId
            };

            setContent(contentWithCourseId);
            if (data.type !== 'exam') {
                saveCachedContentMeta(contentIdNum, contentWithCourseId);
            }

            // For non-exam content (video, pdf, ebooklet, enotes), render immediately and sync progress in background
            if (data.type !== 'exam') {
                setLoading(false);

                if (currentMemberId && (data.type === 'video' || data.type === 'pdf' || data.type === 'ebooklet' || data.type === 'enotes')) {
                    supabase
                        .from('content_progress')
                        .select('last_position_seconds, view_count, completed')
                        .eq('member_id', currentMemberId)
                        .eq('content_id', contentIdNum)
                        .maybeSingle()
                        .then(({ data: existingProgress }) => {
                            if (existingProgress?.completed) setIsCompleted(true);
                            if (existingProgress?.last_position_seconds) {
                                setLastPosition(existingProgress.last_position_seconds);
                                setLastWatchUpdate(existingProgress.last_position_seconds);
                            }
                            const nextViewCount = (existingProgress?.view_count || 0) + 1;
                            return supabase
                                .from('content_progress')
                                .upsert({
                                    member_id: currentMemberId,
                                    content_id: contentIdNum,
                                    course_id: data.chapters?.course_id,
                                    chapter_id: data.chapter_id,
                                    content_type: data.type,
                                    content_title: data.title,
                                    view_count: nextViewCount,
                                    updated_at: new Date().toISOString()
                                }, { onConflict: 'member_id, content_id' });
                        })
                        .catch((err) => console.warn('Background progress sync error:', err));
                }
                return;
            }

            // For exam content: fetch exam metadata, enrollment, and attempts in parallel (avoid sequential round-trips)
            const courseId = data.chapters?.course_id || data.course_id;
            const [examMetaRes, enrollmentRes, attemptsRes] = await Promise.all([
                supabase
                    .from('exams')
                    .select('duration_minutes, max_attempts, allow_mode_toggle, enable_instant_feedback, negative_marking_enabled, negative_marks_per_question, show_answers, passing_marks, show_pass_or_fail, total_marks, number_of_questions')
                    .eq('id', data.exam_id)
                    .single(),
                (currentMemberId && courseId)
                    ? supabase
                        .from('enrollments')
                        .select('enrolled_at')
                        .eq('member_id', currentMemberId)
                        .eq('course_id', courseId)
                        .maybeSingle()
                    : Promise.resolve({ data: null }),
                currentMemberId
                    ? supabase
                        .from('exam_attempts')
                        .select('id, exam_id, member_id, score, total_marks, status, started_at, submitted_at, answers')
                        .eq('exam_id', data.exam_id)
                        .eq('member_id', currentMemberId)
                        .not('submitted_at', 'is', null)
                        .order('submitted_at', { ascending: false })
                        .limit(20)
                    : Promise.resolve({ data: [] })
            ]);

            const examMeta = examMetaRes?.data;
            const enrollmentDate = enrollmentRes?.data?.enrolled_at || null;
            const attemptsData = (attemptsRes?.data || []).filter(
                a => !enrollmentDate || (a.started_at && a.started_at >= enrollmentDate)
            );

            let questionCount = Number(examMeta?.number_of_questions) || 0;
            let totalMarks = Number(examMeta?.total_marks) || 0;
            if (!questionCount || !totalMarks) {
                const { data: qStats } = await supabase
                    .from('exam_questions')
                    .select('marks')
                    .eq('exam_id', data.exam_id);
                if (qStats?.length) {
                    questionCount = questionCount || qStats.length;
                    totalMarks = totalMarks || qStats.reduce((sum, item) => sum + (item.marks || 1), 0);
                }
            }

            let attemptCount = 0;
            if (currentMemberId) {
                let enrichedAttempts = attemptsData;
                if (attemptsData.length > 0) {
                    try {
                        const attemptIds = attemptsData.map(a => a.id);
                        const { data: answersData } = await supabase
                            .from('exam_answers')
                            .select('attempt_id, is_correct, selected_option_index')
                            .in('attempt_id', attemptIds);

                        const statsByAttempt = {};
                        (answersData || []).forEach(ans => {
                            if (!statsByAttempt[ans.attempt_id]) {
                                statsByAttempt[ans.attempt_id] = { correct: 0, incorrect: 0, total: 0 };
                            }
                            statsByAttempt[ans.attempt_id].total++;
                            const isAttempted = ans.selected_option_index !== null && ans.selected_option_index !== undefined;
                            if (isAttempted) {
                                if (ans.is_correct) statsByAttempt[ans.attempt_id].correct++;
                                else statsByAttempt[ans.attempt_id].incorrect++;
                            }
                        });

                        enrichedAttempts = attemptsData.map(att => {
                            const stats = statsByAttempt[att.id] || { correct: 0, incorrect: 0, total: 0 };
                            const totalQ = stats.total > 0 ? stats.total : (att.answers ? Object.keys(att.answers).length : 0);
                            const unattempted = Math.max(0, totalQ - (stats.correct + stats.incorrect));
                            return {
                                ...att,
                                stats: {
                                    correct: stats.correct,
                                    incorrect: stats.incorrect,
                                    unattempted: unattempted
                                }
                            };
                        });
                    } catch (err) {
                        console.error('Error calculating attempt stats:', err);
                    }
                }
                setAttempts(enrichedAttempts);
                attemptCount = attemptsData.length;
            }

            setExamDetails({
                duration: examMeta?.duration_minutes || 0,
                questions: questionCount,
                marks: totalMarks,
                maxAttempts: examMeta?.max_attempts || 0,
                attemptsUsed: attemptCount,
                allowModeToggle: examMeta?.allow_mode_toggle,
                enableInstantFeedback: examMeta?.enable_instant_feedback,
                negativeMarkingEnabled: Boolean(examMeta?.negative_marking_enabled),
                negativeMarks: examMeta?.negative_marks_per_question ?? 0.33,
                showAnswers: examMeta?.show_answers !== false,
                passingMarks: Number(examMeta?.passing_marks || 0),
                showPassOrFail: examMeta?.show_pass_or_fail !== false
            });

        } catch (error) {
            console.error('Error fetching content:', error);
        } finally {
            setLoading(false);
        }
    };

    // content is loaded here, so we can check feedback safely
    useEffect(() => {
        if (content?.course_id) {
            checkFeedback();
            if (content.type === 'video') {
                checkVideoAccess();
            }
        }
    }, [content]);

    const checkCompletionStatus = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            // Get member id (robust check)
            console.log('Checking completion for user:', user.email, user.id);
            let { data: member } = await supabase.from('members').select('id, email').eq('auth_user_id', user.id).single();
            if (!member) {
                console.log('Auth ID lookup failed, trying email...');
                const { data: emailMember } = await supabase.from('members').select('id, email').eq('email', user.email).single();
                member = emailMember;
            }

            console.log('Resolved Member:', member);

            if (!member) return;

            const { data, error } = await supabase
                .from('content_progress')
                .select('completed, id')
                .eq('member_id', member.id)
                .eq('content_id', parseInt(id))
                .maybeSingle();

            console.log('Completion Data:', data);
            console.log('Completion Error:', error);

            if (data?.completed) {
                console.log('Setting IsCompleted to TRUE');
                setIsCompleted(true);
            } else {
                console.log('Setting IsCompleted to FALSE');
            }
        } catch (error) {
            console.error('Error checking completion:', error);
        }
    };

    const checkFeedback = async () => {
        try {
            if (!content?.course_id) return;
            const endpoint = getApiUrl(`/api/courses/${content.course_id}/feedback/check`);
            const response = await fetch(endpoint);
            if (!response.ok) return;
            const text = await response.text();
            if (!text) return;
            const data = JSON.parse(text);

            if (data.should_trigger && data.form) {
                setFeedbackForm(data.form);
                setShowFeedbackModal(true);
            }
        } catch (error) {
            console.warn("Feedback check skipped:", error?.message || error);
        }
    };

    const checkVideoAccess = async () => {
        if (!content || content.type !== 'video' || !content.course_id) return;

        try {
            const endpoint = getApiUrl('/api/student/video/check-access');
            const { data: { session } } = await supabase.auth.getSession();

            const response = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${session?.access_token}`
                },
                body: JSON.stringify({
                    contentId: parseInt(id),
                    courseId: content.course_id
                })
            });

            // Note: Expo generic fetch doesn't send cookies automatically unless properly configured. 
            // If the backend relies strictly on 'cookies' helper, it might fail.
            // Let's assume this works for now, if not I will debug auth.

            // To be safe, let's pass the access token in headers. 
            // The Next.js API might need to be created with `createRouteHandlerClient` taking request headers if cookies aren't present.
            // But typical setup is cookies.
            // Let's verify how `organization.js` handles requests. 
            // But for now, let's implement the logic.

            if (response.ok) {
                const data = await response.json();
                setVideoAccess(data);
                if (data.canAccess === false) {
                    setVideoBlocked(true);
                }
            }
        } catch (error) {
            console.error('Error checking video access:', error);
        }
    };

    const trackVideoView = async () => {
        if (!content || !content.course_id) return;

        try {
            // Check access first locally if we have it
            if (videoAccess && !videoAccess.canAccess) {
                setVideoBlocked(true);
                if (videoPlayerRef.current) {
                    videoPlayerRef.current.injectJavaScript('document.querySelector("video").pause();');
                }
                alert('Video limit reached: ' + videoAccess.reason);
                return;
            }

            const endpoint = getApiUrl('/api/student/video/track-view');
            const { data: { session } } = await supabase.auth.getSession();

            const response = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${session?.access_token}`
                },
                body: JSON.stringify({
                    contentId: parseInt(id),
                    courseId: content.course_id,
                    chapterId: content.chapter_id,
                    contentTitle: content.title
                })
            });

            // Refresh access info after tracking
            checkVideoAccess();

        } catch (error) {
            console.error('Error tracking view:', error);
        }
    };

    const updateWatchTime = async (secondsToAdd, currentPosition) => {
        try {
            console.log('[ContentPlayer] updateWatchTime:', { secondsToAdd, currentPosition });
            const endpoint = getApiUrl('/api/student/video/update-watch-time');
            const { data: { session } } = await supabase.auth.getSession();

            const body = {
                contentId: parseInt(id),
                secondsWatched: secondsToAdd
            };

            if (currentPosition !== undefined) {
                body.lastPosition = currentPosition;
            } else {
                body.lastPosition = lastWatchUpdate + secondsToAdd;
            }

            // Perform direct DB update (bypassing potentially outdated API)
            const updatePayload = {
                updated_at: new Date().toISOString()
            };

            // Calculate new total time
            // We need to fetch current total first if we want to be accurate, 
            // but for now let's just increment if possible or trust the API for duration? 
            // Actually, for page numbers (PDF), we don't care about duration accumulation as much.
            // For video, we do. 
            // Safe approach: RPC? Or just specific columns.
            // Since we can't trust the API to handle the logic, we must do it here.

            // Let's just update last_position_seconds and rely on the API for total_watch_seconds?
            // No, the API ignores the request if we don't call it. 
            // Let's call BOTH: API for watch time (if video), and Direct for position.

            // 1. Call API for existing watch time logic (if seconds > 0)
            if (secondsToAdd > 0) {
                await fetch(endpoint, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${session?.access_token}`
                    },
                    body: JSON.stringify({
                        contentId: parseInt(id),
                        secondsWatched: secondsToAdd
                    })
                });
            }

            // 2. Direct Update for Position
            if (currentPosition !== undefined) {
                const { error: updateError } = await supabase
                    .from('content_progress')
                    .update({
                        last_position_seconds: Math.floor(currentPosition),
                        updated_at: new Date().toISOString()
                    })
                    .eq('member_id', memberId)
                    .eq('content_id', parseInt(id));

                if (updateError) console.error('Direct update failed:', updateError);
                else console.log('Direct update success: Position', currentPosition);
            }

            // Re-check access periodically? Maybe not every 10s to save calls, 
            // but we could decrement local counters.
            // For now, let's rely on initial check.
        } catch (error) {
            console.error('Error updating watch time:', error);
        }
    };

    const [videoSlides, setVideoSlides] = useState([]);
    const [slideMeta, setSlideMeta] = useState(null);
    const [videoCurrentTime, setVideoCurrentTime] = useState(0);
    const [videoMode, setVideoMode] = useState(offline === '1' ? 'slides' : 'video'); // 'video' | 'slides'
    const [slidesChecked, setSlidesChecked] = useState(offline === '1');
    const [slideIndex, setSlideIndex] = useState(0);
    const [slidePlaying, setSlidePlaying] = useState(false);
    const [slideAutoAdvance, setSlideAutoAdvance] = useState(true);
    const [slideZoom, setSlideZoom] = useState(1);
    const [slideFullscreen, setSlideFullscreen] = useState(false);
    const [showSlideControls, setShowSlideControls] = useState(true);
    const [showSlideCaptions, setShowSlideCaptions] = useState(false);
    const [slideSeekHud, setSlideSeekHud] = useState('');
    const [slideBookmarks, setSlideBookmarks] = useState([]);
    const [showSlideDrawer, setShowSlideDrawer] = useState(false);
    const [slideDrawerFilter, setSlideDrawerFilter] = useState('all');
    const [slideLectureCompleted, setSlideLectureCompleted] = useState(false);
    const [showSlideAiModal, setShowSlideAiModal] = useState(false);
    const [slideAiPrompt, setSlideAiPrompt] = useState('Explain this slide simply with 1 exam tip.');
    const [slideAiReply, setSlideAiReply] = useState('');
    const [slideAiLoading, setSlideAiLoading] = useState(false);
    const [offlineAudioMap, setOfflineAudioMap] = useState({});
    const [offlineDownloading, setOfflineDownloading] = useState(false);
    const [offlineProgress, setOfflineProgress] = useState('');
    const [showSlideReportModal, setShowSlideReportModal] = useState(false);
    const slideSoundRef = useRef(null);
    const slidePlayRequestIdRef = useRef(0);
    const lastTempAudioRef = useRef(null);
    const lastSlideSaveRef = useRef(0);

    // Load bookmarks & check offline cached MP3s
    useEffect(() => {
        if (!content?.id || videoSlides.length === 0) return;
        AsyncStorage.getItem(`@slide_bookmarks_${content.id}`)
            .then((raw) => { if (raw) setSlideBookmarks(JSON.parse(raw)); })
            .catch(() => {});

        const dir = `${FileSystem.documentDirectory}slide_audio/${content.id}/`;
        FileSystem.getInfoAsync(dir).then(async (info) => {
            if (!info.exists) return;
            const found = {};
            for (let i = 0; i < videoSlides.length; i++) {
                const encPath = `${dir}s_${i}.enc`;
                const encInfo = await FileSystem.getInfoAsync(encPath);
                if (encInfo.exists && encInfo.size > 0) {
                    found[i] = encPath;
                    continue;
                }
                const legacyPath = `${dir}s_${i}.mp3`;
                const legacyInfo = await FileSystem.getInfoAsync(legacyPath);
                if (legacyInfo.exists && legacyInfo.size > 0) found[i] = legacyPath;
            }
            if (Object.keys(found).length > 0) {
                setOfflineAudioMap(found);
                if (offline === '1') setVideoMode('slides');
            }
        }).catch(() => {});
    }, [content?.id, videoSlides.length]);

    const toggleSlideBookmark = (idx) => {
        if (!content?.id) return;
        setSlideBookmarks((prev) => {
            const next = prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx].sort((a, b) => a - b);
            AsyncStorage.setItem(`@slide_bookmarks_${content.id}`, JSON.stringify(next)).catch(() => {});
            return next;
        });
    };

    const downloadLectureOffline = async () => {
        if (!content?.id || videoSlides.length === 0 || offlineDownloading) return;
        setOfflineDownloading(true);
        try {
            const dir = `${FileSystem.documentDirectory}slide_audio/${content.id}/`;
            await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
            const nextMap = { ...offlineAudioMap };
            const activeMemberId = memberId || content?.member_id || null;
            let done = 0;
            let totalBytes = 0;
            for (let i = 0; i < videoSlides.length; i++) {
                const url = videoSlides[i]?.audioUrl;
                if (!url) continue;
                const encDest = `${dir}s_${i}.enc`;
                let fi = await FileSystem.getInfoAsync(encDest);
                if (!fi.exists || fi.size === 0) {
                    const tmpDest = `${FileSystem.cacheDirectory}dl_${content.id}_${i}_${Date.now()}.tmp`;
                    const dl = await FileSystem.downloadAsync(url, tmpDest);
                    if (dl?.status && dl.status >= 400) {
                        await FileSystem.deleteAsync(tmpDest, { idempotent: true }).catch(() => {});
                        throw new Error(`HTTP ${dl.status}`);
                    }
                    const encRes = await encryptAndSaveAudioFile(tmpDest, encDest, activeMemberId);
                    totalBytes += encRes?.size || 0;
                } else {
                    totalBytes += fi?.size || 0;
                }
                nextMap[i] = encDest;
                done++;
                setOfflineProgress(`${done}/${videoSlides.length}`);
            }
            setOfflineAudioMap(nextMap);
            await saveCachedContentMeta(content.id, content);
            await saveOfflineLectureIndex({
                id: content.id,
                title: content.title,
                courseId: content.course_id,
                memberId: activeMemberId,
                slideCount: done,
                totalBytes,
                downloadedAt: Date.now(),
            });
            setSlideSeekHud(`✅ Saved ${done} slides offline (encrypted)`);
            setTimeout(() => setSlideSeekHud(''), 2000);
        } catch (err) {
            console.error('Offline download error:', err);
            setSlideSeekHud('⚠️ Offline save failed');
            setTimeout(() => setSlideSeekHud(''), 2000);
        } finally {
            setOfflineDownloading(false);
            setOfflineProgress('');
        }
    };

    const formatAiMarkdownHtml = (mdText) => {
        if (!mdText) return '';
        const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const inlineFmt = (s) => escHtml(s)
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*([^*]+)\*/g, '<em>$1</em>')
            .replace(/`([^`]+)`/g, '<code style="background:#e2e8f0;padding:1px 4px;border-radius:4px;">$1</code>');

        const lines = String(mdText).split(/\r?\n/);
        const out = [];
        let i = 0;
        while (i < lines.length) {
            const line = lines[i];
            if (line.trim().startsWith('|') && i + 1 < lines.length && /^\s*\|[\s:-]+\|/.test(lines[i + 1])) {
                const headers = line.trim().replace(/^\|+|\|+$/g, '').split('|').map((c) => c.trim());
                i += 2;
                const rows = [];
                while (i < lines.length && lines[i].trim().startsWith('|')) {
                    rows.push(lines[i].trim().replace(/^\|+|\|+$/g, '').split('|').map((c) => c.trim()));
                    i++;
                }
                out.push(`<table style="width:100%;border-collapse:collapse;margin:8px 0;font-size:12px;"><thead><tr>${headers.map((h) => `<th style="border:1px solid #cbd5e1;background:#e0e7ff;color:#1e1b4b;padding:6px 8px;text-align:left;">${inlineFmt(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td style="border:1px solid #cbd5e1;padding:6px 8px;background:#fff;">${inlineFmt(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
                continue;
            }
            if (/^#{1,4}\s+/.test(line.trim())) {
                out.push(`<div style="font-weight:800;color:#1e1b4b;margin:8px 0 4px;">${inlineFmt(line.trim().replace(/^#{1,4}\s+/, ''))}</div>`);
            } else if (/^\s*[-*•]\s+/.test(line)) {
                out.push(`<div style="display:flex;gap:6px;margin:2px 0;"><span>•</span><span>${inlineFmt(line.replace(/^\s*[-*•]\s+/, ''))}</span></div>`);
            } else if (!line.trim()) {
                out.push('<div style="height:6px;"></div>');
            } else {
                out.push(`<div style="margin:2px 0;">${inlineFmt(line)}</div>`);
            }
            i++;
        }
        return out.join('');
    };

    const askAiAboutCurrentSlide = async (customQ) => {
        const cur = videoSlides[activeSlideIdx];
        if (!cur || slideAiLoading) return;
        if (slideSoundRef.current) {
            await slideSoundRef.current.pauseAsync().catch(() => {});
            setSlidePlaying(false);
        }
        setShowSlideAiModal(true);
        setSlideAiLoading(true);
        setSlideAiReply('');
        const q = (customQ || slideAiPrompt || 'Explain this slide simply with 1 exam tip.').trim();
        const ctx = `Slide ${activeSlideIdx + 1}: ${cur.title}\nPoints:\n${(cur.points || []).map((p, i) => `${i + 1}. ${p}`).join('\n')}`;
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const headers = { 'Content-Type': 'application/json' };
            if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
            const res = await fetch(getApiUrl('/api/student/chat'), {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    message: `From lecture "${content?.title || ''}", here is the slide I am watching:\n${ctx}\n\nStudent question: ${q}`,
                    courseId: content?.course_id,
                }),
            });
            const data = await res.json();
            setSlideAiReply(data?.text || data?.reply || data?.message || data?.error || 'Could not get an answer right now.');
        } catch {
            setSlideAiReply('Network error while asking AI Mentor.');
        } finally {
            setSlideAiLoading(false);
        }
    };

    const fmtSlideClock = (sec) => {
        const s = Math.max(0, Math.floor(Number(sec) || 0));
        return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    };

    const totalSlideLectureDur = useMemo(
        () => videoSlides.reduce((sum, s) => sum + (Number(s?.duration) || 0), 0),
        [videoSlides]
    );

    const seekSlideBy = async (deltaSec) => {
        if (!slideSoundRef.current) return;
        try {
            const st = await slideSoundRef.current.getStatusAsync();
            if (!st.isLoaded) return;
            const nextMs = Math.max(0, Math.min(st.durationMillis || 1e9, (st.positionMillis || 0) + deltaSec * 1000));
            await slideSoundRef.current.setPositionAsync(nextMs);
            setSlideSeekHud(deltaSec < 0 ? `⏪ ${deltaSec}s` : `⏩ +${deltaSec}s`);
            setTimeout(() => setSlideSeekHud(''), 900);
        } catch {}
    };

    useEffect(() => {
        if (videoMode !== 'slides' || !showSlideControls) return;
        const timer = setTimeout(() => setShowSlideControls(false), 3500);
        return () => clearTimeout(timer);
    }, [videoMode, showSlideControls, activeSlideIdx]);

    useEffect(() => {
        const tag = 'slide-lecture-player';
        if (videoMode === 'slides' && slidePlaying) {
            activateKeepAwakeAsync(tag).catch(() => {});
        } else {
            deactivateKeepAwake(tag).catch(() => {});
        }
        return () => {
            deactivateKeepAwake(tag).catch(() => {});
        };
    }, [videoMode, slidePlaying]);

    const toggleSlideLandscape = async () => {
        const next = !slideFullscreen;
        setSlideFullscreen(next);
        try {
            if (next) {
                await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
            } else {
                await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
            }
        } catch {}
    };

    const hasPerSlideAudio = useMemo(
        () => videoSlides.some((s) => Boolean(s?.audioUrl)),
        [videoSlides]
    );

    const activeSlideIdx = useMemo(() => {
        if (videoMode === 'slides') return Math.min(slideIndex, Math.max(0, videoSlides.length - 1));
        if (videoSlides.length === 0) return 0;
        let idx = 0;
        for (let i = 0; i < videoSlides.length; i++) {
            if (videoCurrentTime + 0.35 >= videoSlides[i].startTime) {
                idx = i;
            }
        }
        return idx;
    }, [videoMode, slideIndex, videoSlides, videoCurrentTime]);

    const stopSlideAudio = async () => {
        slidePlayRequestIdRef.current += 1;
        const prevSound = slideSoundRef.current;
        slideSoundRef.current = null;
        if (prevSound) {
            try {
                await prevSound.stopAsync();
                await prevSound.unloadAsync();
            } catch {}
        }
        if (lastTempAudioRef.current) {
            FileSystem.deleteAsync(lastTempAudioRef.current, { idempotent: true }).catch(() => {});
            lastTempAudioRef.current = null;
        }
        setSlidePlaying(false);
    };

    const playSlideAtIndex = async (idx, startOffsetMs = 0) => {
        const slide = videoSlides[idx];
        const reqId = ++slidePlayRequestIdRef.current;
        const prevSound = slideSoundRef.current;
        slideSoundRef.current = null;
        if (prevSound) {
            try {
                await prevSound.stopAsync();
                await prevSound.unloadAsync();
            } catch {}
        }
        if (lastTempAudioRef.current) {
            FileSystem.deleteAsync(lastTempAudioRef.current, { idempotent: true }).catch(() => {});
            lastTempAudioRef.current = null;
        }
        if (reqId !== slidePlayRequestIdRef.current) return;

        let audioUri = offlineAudioMap[idx] || slide?.audioUrl;
        if (!audioUri) {
            setSlidePlaying(false);
            return;
        }
        let createdTempPath = null;
        try {
            if (audioUri.endsWith('.enc')) {
                const tempPath = `${FileSystem.cacheDirectory}play_${content?.id || 'lec'}_${idx}_${Date.now()}.mp3`;
                audioUri = await decryptAudioToTempFile(
                    audioUri,
                    tempPath,
                    memberId || content?.member_id || null
                );
                createdTempPath = audioUri;
                if (reqId !== slidePlayRequestIdRef.current) {
                    FileSystem.deleteAsync(createdTempPath, { idempotent: true }).catch(() => {});
                    return;
                }
                lastTempAudioRef.current = audioUri;
            }
            await Audio.setAudioModeAsync({
                allowsRecordingIOS: false,
                staysActiveInBackground: true,
                playsInSilentModeIOS: true,
                shouldDuckAndroid: true,
            });
            if (reqId !== slidePlayRequestIdRef.current) {
                if (createdTempPath) {
                    FileSystem.deleteAsync(createdTempPath, { idempotent: true }).catch(() => {});
                    if (lastTempAudioRef.current === createdTempPath) lastTempAudioRef.current = null;
                }
                return;
            }
            const { sound } = await Audio.Sound.createAsync(
                { uri: audioUri },
                { shouldPlay: true, positionMillis: Math.max(0, startOffsetMs), rate: playbackRate || 1, shouldCorrectPitch: true },
                (status) => {
                    if (reqId !== slidePlayRequestIdRef.current) return;
                    if (!status.isLoaded) return;
                    setSlidePlaying(Boolean(status.isPlaying));
                    if (typeof status.positionMillis === 'number') {
                        setVideoCurrentTime((slide.startTime || 0) + status.positionMillis / 1000);
                        const now = Date.now();
                        if (content?.id && now - lastSlideSaveRef.current > 2000) {
                            lastSlideSaveRef.current = now;
                            AsyncStorage.setItem(
                                `@slide_resume_${content.id}`,
                                JSON.stringify({ slideIndex: idx, positionMillis: status.positionMillis })
                            ).catch(() => {});
                        }
                    }
                    if (status.didJustFinish) {
                        if (slideAutoAdvance && idx < videoSlides.length - 1) {
                            setSlideIndex(idx + 1);
                            playSlideAtIndex(idx + 1, 0);
                        } else {
                            setSlidePlaying(false);
                            if (idx >= videoSlides.length - 1) {
                                setSlideLectureCompleted(true);
                                if (!isCompleted && !isMarkingComplete) {
                                    markAsComplete();
                                }
                            }
                        }
                    }
                }
            );
            if (reqId !== slidePlayRequestIdRef.current) {
                try {
                    await sound.stopAsync();
                    await sound.unloadAsync();
                } catch {}
                if (createdTempPath) {
                    FileSystem.deleteAsync(createdTempPath, { idempotent: true }).catch(() => {});
                    if (lastTempAudioRef.current === createdTempPath) lastTempAudioRef.current = null;
                }
                return;
            }
            slideSoundRef.current = sound;
            setSlidePlaying(true);
        } catch (err) {
            if (reqId === slidePlayRequestIdRef.current) {
                console.error('Slide audio error:', err);
                setSlidePlaying(false);
            }
        }
    };

    const navigation = useNavigation();

    useEffect(() => {
        const unsub = navigation.addListener('beforeRemove', () => {
            stopSlideAudio();
            setSlideFullscreen(false);
            ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
        });
        const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
            stopSlideAudio();
            setSlideFullscreen(false);
            ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
            return false;
        });
        return () => {
            unsub();
            backSub.remove();
            stopSlideAudio();
            ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
        };
    }, [navigation]);

    useEffect(() => {
        if (videoMode === 'slides' && slideSoundRef.current) {
            slideSoundRef.current.setRateAsync(playbackRate || 1, true).catch(() => {});
        }
    }, [playbackRate, videoMode]);

    const autoStartedSlidesRef = useRef(null);

    const switchVideoMode = async (nextMode, force = false) => {
        if (nextMode === videoMode && !force) return;
        if (nextMode === 'slides') {
            let targetIdx = activeSlideIdx;
            let resumeMs = 0;
            if (content?.id) {
                try {
                    const raw = await AsyncStorage.getItem(`@slide_resume_${content.id}`);
                    if (raw) {
                        const saved = JSON.parse(raw);
                        if (typeof saved?.slideIndex === 'number' && saved.slideIndex >= 0 && saved.slideIndex < videoSlides.length) {
                            targetIdx = saved.slideIndex;
                            resumeMs = Number(saved.positionMillis || 0);
                        }
                    }
                } catch {}
            }
            if (videoPlayerRef.current) {
                videoPlayerRef.current.injectJavaScript(`var v=document.querySelector('video'); if(v) v.pause(); true;`);
            }
            setSlideIndex(targetIdx);
            setVideoMode('slides');
            setShowSlideControls(true);
            playSlideAtIndex(targetIdx, resumeMs);
        } else {
            await stopSlideAudio();
            if (slideFullscreen) {
                setSlideFullscreen(false);
                ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
            }
            const targetStart = videoSlides[activeSlideIdx]?.startTime || 0;
            setVideoMode('video');
            setTimeout(() => {
                if (videoPlayerRef.current) {
                    videoPlayerRef.current.injectJavaScript(`window.__lmsSeekTo && window.__lmsSeekTo(${targetStart}); true;`);
                }
            }, 150);
        }
    };

    const seekToSlide = (idx) => {
        const slide = videoSlides[idx];
        if (!slide) return;
        if (videoMode === 'slides') {
            setSlideIndex(idx);
            setVideoCurrentTime(slide.startTime);
            playSlideAtIndex(idx);
            return;
        }
        if (!videoPlayerRef.current) return;
        setVideoCurrentTime(slide.startTime);
        videoPlayerRef.current.injectJavaScript(`window.__lmsSeekTo && window.__lmsSeekTo(${slide.startTime}); true;`);
    };

    useEffect(() => {
        if (!content || content.type !== 'video' || !content.title) {
            setVideoSlides([]);
            setSlideMeta(null);
            return;
        }
        let cancelled = false;
        const slidesCacheKey = `@video_slides_cache_${content.id}`;
        AsyncStorage.getItem(slidesCacheKey)
            .then((raw) => {
                if (cancelled || !raw) return;
                const cached = JSON.parse(raw);
                if (Array.isArray(cached?.slides) && cached.slides.length > 1) {
                    setVideoSlides(cached.slides);
                    setSlideMeta({
                        sourceEnotesId: cached.sourceEnotesId || null,
                        headingIndex: cached.headingIndex ?? 0,
                        headingTitle: cached.headingTitle || content.title,
                        hasPerSlideAudio: Boolean(cached.hasPerSlideAudio),
                    });
                    if (cached.hasPerSlideAudio || !content?.url || content.url === 'slides-only') {
                        setVideoMode('slides');
                    }
                    setSlidesChecked(true);
                }
            })
            .catch(() => {});

        fetch(getApiUrl(`/api/student/video/slides?title=${encodeURIComponent(content.title)}`))
            .then((r) => r.json())
            .then((resData) => {
                if (cancelled) return;
                if (resData?.success && Array.isArray(resData.slides) && resData.slides.length > 1) {
                    AsyncStorage.setItem(slidesCacheKey, JSON.stringify(resData)).catch(() => {});
                    setVideoSlides(resData.slides);
                    setSlideMeta({
                        sourceEnotesId: resData.sourceEnotesId || null,
                        headingIndex: resData.headingIndex ?? 0,
                        headingTitle: resData.headingTitle || content.title,
                        hasPerSlideAudio: Boolean(resData.hasPerSlideAudio),
                    });
                    if (resData.hasPerSlideAudio || !content?.url || content.url === 'slides-only') {
                        setVideoMode('slides');
                    }
                }
                setSlidesChecked(true);
            })
            .catch(() => {
                if (!cancelled) setSlidesChecked(true);
            });
        return () => { cancelled = true; };
    }, [content?.id, content?.type, content?.title]);

    // 1-tap auto-start Slide+Audio in Landscape Fullscreen whenever slide audio is available
    useEffect(() => {
        if (!content?.id || videoSlides.length <= 1) return;
        const shouldAutoSlides = Boolean(slideMeta?.hasPerSlideAudio) || !content?.url || content.url === 'slides-only' || offline === '1';
        if (!shouldAutoSlides) return;
        if (autoStartedSlidesRef.current === content.id) return;
        autoStartedSlidesRef.current = content.id;
        switchVideoMode('slides', true);
        setSlideFullscreen(true);
        ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
    }, [content?.id, content?.url, videoSlides.length, slideMeta?.hasPerSlideAudio, offline]);

    const handleVideoEvents = (event) => {
        if (event.type === 'play') {
            trackVideoView();
        } else if (event.type === 'timeUpdate') {
            if (typeof event.currentTime === 'number') {
                setVideoCurrentTime(event.currentTime);
            }
            if (event.currentTime && event.currentTime - lastWatchUpdate >= 10) {
                const secondsToAdd = event.currentTime - lastWatchUpdate;
                // Basic sanity check to avoid huge jumps
                if (secondsToAdd > 0 && secondsToAdd < 60) {
                    updateWatchTime(secondsToAdd, event.currentTime);
                }
                setLastWatchUpdate(event.currentTime);
            }
            // Auto-complete at 90%
            if (event.duration && (event.currentTime / event.duration) > 0.9 && !isCompleted && !isMarkingComplete) {
                markAsComplete();
            }
        }
    };

    const markAsComplete = async () => {
        if (isMarkingComplete || isCompleted) return;
        try {
            setIsMarkingComplete(true);

            let resolvedMemberId = memberId || content?.member_id || null;
            if (!resolvedMemberId) {
                const cachedMid = await AsyncStorage.getItem('app_logged_in_member_id').catch(() => null);
                if (cachedMid) resolvedMemberId = parseInt(cachedMid, 10);
            }

            if (!resolvedMemberId) {
                const { data: sessionData } = await supabase.auth.getSession();
                const user = sessionData?.session?.user || null;
                if (!user) {
                    alert('Please login to mark content as complete');
                    return;
                }
                let { data: member } = await supabase.from('members').select('id').eq('auth_user_id', user.id).maybeSingle();
                if (!member && user.email) {
                    const { data: emailMember } = await supabase.from('members').select('id').ilike('email', user.email.trim()).maybeSingle();
                    member = emailMember;
                }
                if (!member?.id) {
                    alert('Member record not found. Please contact support.');
                    return;
                }
                resolvedMemberId = member.id;
                setMemberId(member.id);
            }

            const upsertPromise = supabase
                .from('content_progress')
                .upsert({
                    member_id: resolvedMemberId,
                    content_id: parseInt(id, 10),
                    course_id: content.course_id,
                    chapter_id: content.chapter_id,
                    content_type: content.type,
                    content_title: content.title,
                    completed: true,
                    completion_percentage: 100,
                    completed_at: new Date().toISOString()
                }, { onConflict: 'member_id, content_id' })
                .select();

            const timeoutPromise = new Promise((_, reject) =>
                setTimeout(() => reject(new Error('Request timed out. Please try again.')), 10000)
            );

            const { error } = await Promise.race([upsertPromise, timeoutPromise]);
            if (error) throw error;

            setIsCompleted(true);
            setIsMarkingComplete(false);
            alert('Content marked as complete!');

            checkFeedback().catch(() => {});
        } catch (error) {
            console.error('Error marking complete:', error);
            alert(`Failed to mark as complete: ${error.message}`);
        } finally {
            setIsMarkingComplete(false);
        }
    };

    if (loading) {
        return (
            <View className="flex-1 bg-slate-900 justify-center items-center">
                <ActivityIndicator size="large" color="#ffffff" />
            </View>
        );
    }

    if (!content) {
        return (
            <View className="flex-1 bg-slate-900 justify-center items-center p-4">
                <Text className="text-white text-lg">Content not found</Text>
                <Text className="text-slate-500 text-sm mt-2">Debug ID: {JSON.stringify(id)}</Text>
                <TouchableOpacity onPress={() => router.back()} className="mt-4 bg-slate-800 px-4 py-2 rounded-lg">
                    <Text className="text-white">Go Back</Text>
                </TouchableOpacity>
            </View>
        );
    }

    if (content.type === 'enotes') {
        return (
            <View style={{ flex: 1 }}>
                <Stack.Screen options={{ headerShown: false }} />
                <ENotesReader
                    content={content}
                    onBack={() => router.back()}
                    isCompleted={isCompleted}
                    isMarkingComplete={isMarkingComplete}
                    onMarkComplete={markAsComplete}
                />
                <FeedbackModal
                    visible={showFeedbackModal}
                    form={feedbackForm}
                    courseId={content?.course_id}
                    onClose={() => setShowFeedbackModal(false)}
                    onSuccess={() => {
                        setShowFeedbackModal(false);
                    }}
                />
            </View>
        );
    }

    if (content.type === 'ebooklet') {
        return (
            <View style={{ flex: 1 }}>
                <Stack.Screen options={{ headerShown: false }} />
                <EBookletReader
                    content={content}
                    memberId={memberId || content.member_id}
                    onBack={() => router.back()}
                    isCompleted={isCompleted}
                    isMarkingComplete={isMarkingComplete}
                    onMarkComplete={markAsComplete}
                />
                <FeedbackModal
                    visible={showFeedbackModal}
                    form={feedbackForm}
                    courseId={content?.course_id}
                    onClose={() => setShowFeedbackModal(false)}
                    onSuccess={() => {
                        setShowFeedbackModal(false);
                    }}
                />
            </View>
        );
    }

    return (
        <SafeAreaView className="flex-1 bg-slate-900" edges={videoMode === 'slides' && slideFullscreen ? [] : ['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <StatusBar hidden={videoMode === 'slides' && slideFullscreen} barStyle="light-content" backgroundColor="#0f172a" />

            {/* Header / Back Button */}
            {!(videoMode === 'slides' && slideFullscreen) && (
            <View className="px-4 py-3 flex-row items-center bg-slate-900 border-b border-slate-800">
                <TouchableOpacity onPress={() => router.back()} className="mr-3 p-1">
                    <Ionicons name="arrow-back" size={24} color="white" />
                </TouchableOpacity>
                <Text className="text-white font-semibold text-lg flex-1 mr-2" numberOfLines={1}>
                    {content.title}
                </Text>
                {(content.type === 'ebooklet' || content.type === 'enotes' || content.type === 'pdf') && (
                    <TouchableOpacity
                        onPress={markAsComplete}
                        disabled={isMarkingComplete || isCompleted}
                        activeOpacity={0.8}
                        className={`flex-row items-center px-3 py-1.5 rounded-full border ${
                            isCompleted
                                ? 'bg-emerald-500/20 border-emerald-500/50'
                                : 'bg-blue-600/30 border-blue-500/50 active:bg-blue-600/50'
                        }`}
                    >
                        {isMarkingComplete ? (
                            <ActivityIndicator size="small" color="#ffffff" />
                        ) : (
                            <>
                                <Ionicons
                                    name={isCompleted ? "checkmark-circle" : "checkmark"}
                                    size={15}
                                    color={isCompleted ? "#10b981" : "#60a5fa"}
                                    style={{ marginRight: 4 }}
                                />
                                <Text className={`text-xs font-bold ${isCompleted ? 'text-emerald-400' : 'text-blue-300'}`}>
                                    {isCompleted ? 'Completed' : 'Mark Done'}
                                </Text>
                            </>
                        )}
                    </TouchableOpacity>
                )}
            </View>
            )}

            <View className="flex-1 bg-slate-950 px-0">
                {content.type === 'video' ? (
                    <View className="flex-1 justify-between items-center bg-black">
                        {videoAccess && (videoAccess.viewsRemaining != null || videoAccess.watchTimeRemaining != null) && (
                            <View className="w-full bg-slate-900/90 px-4 py-1.5 border-b border-slate-800 flex-row justify-between items-center">
                                {videoAccess.viewsRemaining !== undefined && videoAccess.viewsRemaining !== null && (
                                    <Text className="text-blue-400 text-xs font-bold">
                                        📹 {videoAccess.viewsRemaining} views left
                                    </Text>
                                )}
                                {videoAccess.watchTimeRemaining !== undefined && videoAccess.watchTimeRemaining !== null && (
                                    <Text className="text-blue-400 text-xs font-bold">
                                        ⏱️ {Math.round(videoAccess.watchTimeRemaining / 60)} mins left
                                    </Text>
                                )}
                            </View>
                        )}

                        <View className="flex-1 w-full justify-center items-center bg-black">
                            {!slidesChecked ? (
                                <View style={{ width: playerWidth, height: playerHeight }} className="bg-black justify-center items-center">
                                    <ActivityIndicator size="large" color="#6366f1" />
                                    <Text className="text-slate-400 text-xs mt-2">Loading lecture...</Text>
                                </View>
                            ) : videoBlocked ? (
                                <View style={{ width: playerWidth, height: playerHeight }} className="bg-black justify-center items-center p-8">
                                    <Ionicons name="ban" size={48} color="#ef4444" />
                                    <Text className="text-white font-bold text-xl mt-4">Limit Reached</Text>
                                    <Text className="text-slate-400 text-center mt-2">{videoAccess?.reason || 'You have reached the viewing limit for this video.'}</Text>
                                </View>
                            ) : videoMode === 'slides' && videoSlides[activeSlideIdx] ? (
                                <View
                                    style={{
                                        width: slideFullscreen ? winW : playerWidth,
                                        height: slideFullscreen ? winH : playerHeight,
                                        backgroundColor: '#040814',
                                        position: 'relative',
                                    }}
                                >
                                    {/* Locked 1920x1080 PNG-identical Slide WebView */}
                                    <View style={{ flex: 1, backgroundColor: '#040814', overflow: 'hidden' }}>
                                        {(() => {
                                            const curSlide = videoSlides[activeSlideIdx];
                                            const secTitle = slideMeta?.headingTitle || content?.title || 'Lecture';
                                            const pts = curSlide.points || [];
                                            const hasImg = Boolean(curSlide.imageUrl);
                                            const maxPtLen = Math.max(0, ...pts.map((p) => String(p).length));
                                            const totalChars = pts.reduce((a, p) => a + String(p).length, 0);
                                            let ptSize = 26, cardPad = 24, gap = 16;
                                            if (hasImg) {
                                                ptSize = totalChars > 480 ? 20 : 22;
                                                cardPad = 18; gap = 12;
                                            } else if (totalChars > 900 || pts.length >= 6) {
                                                ptSize = 21; cardPad = 18; gap = 11;
                                            } else if (totalChars > 650 || maxPtLen > 240) {
                                                ptSize = 23; cardPad = 20; gap = 13;
                                            }
                                            const titleLen = String(curSlide.title || '').length;
                                            const titleSize = titleLen > 65 ? 38 : titleLen > 42 ? 44 : 50;
                                            const pct = Math.round(((activeSlideIdx + 1) / videoSlides.length) * 100);
                                            const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                                            const md = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>');
                                            const ptsHtml = pts.map((p, i) => `
                                                <div class="pt">
                                                    <div class="num">${i + 1}</div>
                                                    <div class="txt">${md(p)}</div>
                                                </div>`).join('');
                                            const slideHtml = `<!DOCTYPE html><html><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<style>${KATEX_CSS}</style>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 100%; height: 100%; overflow: hidden; background: #040814; font-family: sans-serif; overscroll-behavior: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
  #wrap { position: fixed; inset: 0; overflow: auto; -webkit-overflow-scrolling: touch; display: flex; align-items: ${slideZoom > 1 ? 'flex-start' : 'center'}; justify-content: ${slideZoom > 1 ? 'flex-start' : 'center'}; }
  #box { flex-shrink: 0; overflow: hidden; }
  #canvas { width: 1920px; height: 1080px; background: #0f172a; display: flex; flex-direction: column; overflow: hidden; transform-origin: top left; flex-shrink: 0; }
  .topbar { height: 54px; background: #0f172a; color: #f8fafc; padding: 0 34px; display: flex; align-items: center; justify-content: space-between; gap: 20px; font-size: 17px; font-weight: 700; flex-shrink: 0; }
  .topbar .left { color: #facc15; letter-spacing: 0.4px; min-width: 0; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .topbar .left span { color: #ffffff; }
  .topbar .right { background: #f59e0b; color: #0f172a; padding: 6px 18px; border-radius: 999px; font-size: 15px; font-weight: 800; white-space: nowrap; flex-shrink: 0; }
  .stage { flex: 1; background: #cbd5e1; padding: 18px 26px 14px; display: flex; min-height: 0; }
  .card { flex: 1; background: #ffffff; border-radius: 20px; border-left: 10px solid #991b1b; padding: 34px 54px 24px; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 10px 30px rgba(15,23,42,0.18); }
  .meta { display: flex; align-items: center; gap: 14px; margin-bottom: 14px; flex-shrink: 0; }
  .pill-sec { background: #fde68a; border: 1.5px solid #f59e0b; color: #451a03; padding: 5px 14px; border-radius: 8px; font-size: 15px; font-weight: 800; max-width: 680px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pill-num { color: #64748b; font-size: 16px; font-weight: 800; letter-spacing: 0.6px; }
  .pill-badge { background: #dbeafe; color: #1d4ed8; padding: 5px 14px; border-radius: 8px; font-size: 15px; font-weight: 800; }
  h1 { font-size: ${titleSize}px; line-height: 1.22; color: #991b1b; font-weight: 900; margin-bottom: 10px; flex-shrink: 0; }
  .sub { font-size: 22px; color: #475569; margin-bottom: 18px; font-weight: 500; flex-shrink: 0; }
  .content { flex: 1; display: grid; grid-template-columns: ${hasImg ? '7fr 5fr' : '1fr'}; gap: 26px; align-items: start; min-height: 0; overflow: hidden; }
  .rose { background: #fecdd3; border: 2px solid #fb7185; border-radius: 18px; padding: ${cardPad}px 28px; display: flex; flex-direction: column; gap: ${gap}px; }
  .pt { display: flex; align-items: flex-start; gap: 16px; }
  .num { width: 36px; height: 36px; border-radius: 50%; background: #991b1b; color: #ffffff; font-size: 18px; font-weight: 900; display: flex; align-items: center; justify-content: center; flex-shrink: 0; margin-top: 2px; }
  .txt { font-size: ${ptSize}px; line-height: 1.42; color: #0f172a; font-weight: 500; }
  .txt strong { color: #0f172a; font-weight: 800; }
  .imgbox { background: #ffffff; border: 2px solid #e2e8f0; border-radius: 16px; padding: 10px; display: flex; flex-direction: column; align-items: center; justify-content: center; max-height: 100%; }
  .imgbox img { max-width: 100%; max-height: 600px; object-fit: contain; border-radius: 10px; }
  .prog { height: 7px; background: #e2e8f0; border-radius: 99px; overflow: hidden; margin-top: 16px; flex-shrink: 0; }
  .prog > div { height: 100%; width: ${pct}%; background: linear-gradient(90deg, #991b1b, #f59e0b); }
  .foot { height: 36px; background: #0f172a; color: #cbd5e1; padding: 0 34px; display: flex; align-items: center; justify-content: space-between; font-size: 14px; font-weight: 600; flex-shrink: 0; }
</style></head>
<body>
  <div id="wrap">
    <div id="box">
      <div id="canvas">
        <div class="topbar">
          <div class="left">MAHESH IES ACADEMY • <span>${esc(secTitle)}</span></div>
          <div class="right">Slide ${activeSlideIdx + 1} / ${videoSlides.length}</div>
        </div>
        <div class="stage"><div class="card">
          <div class="meta">
            <div class="pill-sec">${esc(secTitle)}</div>
            <div class="pill-num">SLIDE ${activeSlideIdx + 1} / ${videoSlides.length}</div>
            ${curSlide.badge ? `<div class="pill-badge">${esc(curSlide.badge)}</div>` : ''}
          </div>
          <h1>${md(curSlide.title)}</h1>
          ${curSlide.subtitle ? `<div class="sub">${md(curSlide.subtitle)}</div>` : ''}
          <div class="content">
            ${ptsHtml ? `<div class="rose">${ptsHtml}</div>` : ''}
            ${hasImg ? `<div class="imgbox"><img src="${esc(curSlide.imageUrl)}" /></div>` : ''}
          </div>
          <div class="prog"><div></div></div>
        </div></div>
        <div class="foot">
          <div>Mahesh IES Academy • Digital Classroom</div>
          <div>${pct}% Complete</div>
        </div>
      </div>
    </div>
  </div>
  <script>${KATEX_JS}</script>
  <script>${KATEX_AUTO_RENDER_JS}</script>
  <script>
    var pinchZoom = ${slideZoom};
    function applyScale(z, focusX, focusY, normX, normY) {
      pinchZoom = Math.max(1, Math.min(3, z));
      var wrap = document.getElementById('wrap');
      var box = document.getElementById('box');
      var canvas = document.getElementById('canvas');
      var vw = (wrap && wrap.clientWidth) || window.innerWidth;
      var vh = (wrap && wrap.clientHeight) || window.innerHeight;
      var base = Math.min(vw / 1920, vh / 1080);
      var scale = base * pinchZoom;
      var newW = Math.round(1920 * scale);
      var newH = Math.round(1080 * scale);
      if (wrap) {
        wrap.style.alignItems = newH > vh ? 'flex-start' : 'center';
        wrap.style.justifyContent = newW > vw ? 'flex-start' : 'center';
      }
      box.style.width = newW + 'px';
      box.style.height = newH + 'px';
      canvas.style.transform = 'scale(' + scale + ')';
      if (wrap && typeof normX === 'number' && typeof normY === 'number' && typeof focusX === 'number' && typeof focusY === 'number') {
        var sx = newW > vw ? Math.max(0, Math.min(newW - vw, newW * normX - focusX)) : 0;
        var sy = newH > vh ? Math.max(0, Math.min(newH - vh, newH * normY - focusY)) : 0;
        wrap.scrollLeft = sx;
        wrap.scrollTop = sy;
      } else if (wrap && pinchZoom === 1) {
        wrap.scrollLeft = 0;
        wrap.scrollTop = 0;
      }
    }
    function fitCanvas() {
      try {
        if (window.renderMathInElement) {
          renderMathInElement(document.getElementById('canvas'), {
            delimiters: [
              {left: '$$', right: '$$', display: true},
              {left: '$', right: '$', display: false},
              {left: '\\\\(', right: '\\\\)', display: false},
              {left: '\\\\[', right: '\\\\]', display: true}
            ],
            throwOnError: false
          });
        }
      } catch (e) {}
      applyScale(pinchZoom);
    }
    window.addEventListener('load', fitCanvas);
    window.addEventListener('resize', fitCanvas);
    setTimeout(fitCanvas, 50);

    var pinchStartDist = 0;
    var pinchStartZoom = 1;
    var pinchNormX = 0.5;
    var pinchNormY = 0.5;
    function getDist(t1, t2) {
      var dx = t1.clientX - t2.clientX;
      var dy = t1.clientY - t2.clientY;
      return Math.sqrt(dx * dx + dy * dy);
    }
    document.addEventListener('touchstart', function(ev) {
      if (ev.touches.length === 2) {
        pinchStartDist = getDist(ev.touches[0], ev.touches[1]);
        pinchStartZoom = pinchZoom;
        var midX = (ev.touches[0].clientX + ev.touches[1].clientX) / 2;
        var midY = (ev.touches[0].clientY + ev.touches[1].clientY) / 2;
        var rect = document.getElementById('box').getBoundingClientRect();
        pinchNormX = rect.width > 0 ? Math.max(0, Math.min(1, (midX - rect.left) / rect.width)) : 0.5;
        pinchNormY = rect.height > 0 ? Math.max(0, Math.min(1, (midY - rect.top) / rect.height)) : 0.5;
      }
    }, { passive: true });
    document.addEventListener('touchmove', function(ev) {
      if (ev.touches.length === 2 && pinchStartDist > 0) {
        ev.preventDefault();
        var d = getDist(ev.touches[0], ev.touches[1]);
        var midX = (ev.touches[0].clientX + ev.touches[1].clientX) / 2;
        var midY = (ev.touches[0].clientY + ev.touches[1].clientY) / 2;
        applyScale(pinchStartZoom * (d / pinchStartDist), midX, midY, pinchNormX, pinchNormY);
      }
    }, { passive: false });
    document.addEventListener('touchend', function(ev) {
      if (ev.touches.length < 2) pinchStartDist = 0;
    }, { passive: true });
    var lastTap = 0;
    var singleTapTimer = null;
    document.addEventListener('click', function(ev) {
      var now = Date.now();
      var xRatio = ev.clientX / Math.max(1, window.innerWidth);
      if (now - lastTap < 280) {
        lastTap = 0;
        if (singleTapTimer) { clearTimeout(singleTapTimer); singleTapTimer = null; }
        if (xRatio < 0.35) {
          window.ReactNativeWebView && window.ReactNativeWebView.postMessage('seekBack10');
          return;
        }
        if (xRatio > 0.65) {
          window.ReactNativeWebView && window.ReactNativeWebView.postMessage('seekFwd10');
          return;
        }
      }
      lastTap = now;
      if (xRatio < 0.35 || xRatio > 0.65) {
        if (singleTapTimer) clearTimeout(singleTapTimer);
        singleTapTimer = setTimeout(function() {
          singleTapTimer = null;
          window.ReactNativeWebView && window.ReactNativeWebView.postMessage('togglePlay');
        }, 260);
      } else {
        window.ReactNativeWebView && window.ReactNativeWebView.postMessage('togglePlay');
      }
    });
  </script>
</body></html>`;
                                            return (
                                                <WebView
                                                    key={`${curSlide.id || activeSlideIdx}-${slideZoom}`}
                                                    originWhitelist={['*']}
                                                    source={{ html: slideHtml }}
                                                    style={{ flex: 1, backgroundColor: '#040814' }}
                                                    scrollEnabled={true}
                                                    showsVerticalScrollIndicator={false}
                                                    showsHorizontalScrollIndicator={false}
                                                    javaScriptEnabled
                                                    onMessage={async (e) => {
                                                        const msg = e?.nativeEvent?.data;
                                                        if (msg === 'togglePlay') {
                                                            if (showSlideDrawer) {
                                                                setShowSlideDrawer(false);
                                                            } else {
                                                                if (!slideSoundRef.current) {
                                                                    playSlideAtIndex(activeSlideIdx);
                                                                    setSlideSeekHud('▶ Playing');
                                                                } else if (slidePlaying) {
                                                                    await slideSoundRef.current.pauseAsync().catch(() => {});
                                                                    setSlidePlaying(false);
                                                                    setSlideSeekHud('⏸ Paused');
                                                                } else {
                                                                    await slideSoundRef.current.playAsync().catch(() => {});
                                                                    setSlidePlaying(true);
                                                                    setSlideSeekHud('▶ Playing');
                                                                }
                                                                setShowSlideControls(true);
                                                                setTimeout(() => setSlideSeekHud(''), 800);
                                                            }
                                                        }
                                                        else if (msg === 'toggleControls') setShowSlideControls((v) => !v);
                                                        else if (msg === 'seekBack10') seekSlideBy(-10);
                                                        else if (msg === 'seekFwd10') seekSlideBy(10);
                                                    }}
                                                />
                                            );
                                        })()}
                                    </View>

                                    {/* #3 Double-tap Seek HUD */}
                                    {slideSeekHud ? (
                                        <View style={{ position: 'absolute', top: '42%', alignSelf: 'center', backgroundColor: 'rgba(15,23,42,0.85)', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999 }}>
                                            <Text className="text-white text-xs font-extrabold">{slideSeekHud}</Text>
                                        </View>
                                    ) : null}

                                    {/* #4 Overlay Prev / Next Slide Arrows */}
                                    {showSlideControls && activeSlideIdx > 0 && (
                                        <TouchableOpacity
                                            onPress={() => seekToSlide(activeSlideIdx - 1)}
                                            style={{ position: 'absolute', left: 8, top: '42%', backgroundColor: 'rgba(15,23,42,0.78)', borderRadius: 999, padding: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' }}
                                        >
                                            <Ionicons name="chevron-back" size={18} color="#fff" />
                                        </TouchableOpacity>
                                    )}
                                    {showSlideControls && activeSlideIdx < videoSlides.length - 1 && (
                                        <TouchableOpacity
                                            onPress={() => seekToSlide(activeSlideIdx + 1)}
                                            style={{ position: 'absolute', right: 8, top: '42%', backgroundColor: 'rgba(15,23,42,0.78)', borderRadius: 999, padding: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' }}
                                        >
                                            <Ionicons name="chevron-forward" size={18} color="#fff" />
                                        </TouchableOpacity>
                                    )}

                                    {/* #5 Live Subtitles (CC) — exact word-by-word highlight when captionWords exist, else sentence-synced */}
                                    {showSlideCaptions && (videoSlides[activeSlideIdx]?.captionWords?.length > 0 || videoSlides[activeSlideIdx]?.speakerNotes) ? (() => {
                                        const cur = videoSlides[activeSlideIdx];
                                        const elapsed = Math.max(0, videoCurrentTime - (cur.startTime || 0));
                                        const words = cur.captionWords;
                                        if (Array.isArray(words) && words.length > 0) {
                                            let activeWordIdx = 0;
                                            for (let wi = 0; wi < words.length; wi++) {
                                                if (elapsed + 0.06 >= words[wi].s) activeWordIdx = wi;
                                                else break;
                                            }
                                            const winStart = Math.floor(activeWordIdx / 12) * 12;
                                            const winWords = words.slice(winStart, winStart + 12);
                                            return (
                                                <View style={{ position: 'absolute', bottom: showSlideControls ? 46 : 8, left: 12, right: 12, backgroundColor: 'rgba(15,23,42,0.9)', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
                                                    <Text className="text-center text-xs font-medium leading-4">
                                                        {winWords.map((item, i) => {
                                                            const absIdx = winStart + i;
                                                            const isActive = absIdx === activeWordIdx;
                                                            const isPast = absIdx < activeWordIdx;
                                                            return (
                                                                <Text
                                                                    key={absIdx}
                                                                    style={{
                                                                        color: isActive ? '#facc15' : isPast ? '#ffffff' : '#cbd5e1',
                                                                        fontWeight: '600',
                                                                        backgroundColor: isActive ? 'rgba(250,204,21,0.22)' : 'transparent',
                                                                    }}
                                                                >
                                                                    {item.w}{' '}
                                                                </Text>
                                                            );
                                                        })}
                                                    </Text>
                                                </View>
                                            );
                                        }
                                        const sents = String(cur.speakerNotes || '')
                                            .split(/(?<=[.!?।])\s+/)
                                            .map((x) => x.trim())
                                            .filter(Boolean);
                                        const dur = Math.max(1, cur.duration || 20);
                                        const ratio = Math.min(0.999, Math.max(0, elapsed / dur));
                                        const totalChars = sents.reduce((a, x) => a + x.length, 0) || 1;
                                        let accC = 0;
                                        let sIdx = 0;
                                        for (let i = 0; i < sents.length; i++) {
                                            accC += sents[i].length;
                                            if (ratio <= accC / totalChars) { sIdx = i; break; }
                                        }
                                        return (
                                            <View style={{ position: 'absolute', bottom: showSlideControls ? 46 : 8, left: 12, right: 12, backgroundColor: 'rgba(15,23,42,0.88)', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
                                                <Text className="text-white text-xs font-medium text-center">
                                                    {sents[sIdx] || cur.speakerNotes}
                                                </Text>
                                            </View>
                                        );
                                    })() : null}

                                    {/* Floating Overlay Controls on top of slide (tap slide to hide/show) */}
                                    {showSlideControls && (
                                    <View
                                        pointerEvents="box-none"
                                        style={{ position: 'absolute', bottom: 8, left: 8, right: 8, alignItems: 'center', zIndex: 20 }}
                                    >
                                    <View
                                        style={{
                                            backgroundColor: 'rgba(15, 23, 42, 0.86)',
                                            borderRadius: 999,
                                            borderWidth: 1,
                                            borderColor: 'rgba(255,255,255,0.2)',
                                            paddingHorizontal: 8,
                                            paddingVertical: 5,
                                        }}
                                        className="flex-row items-center gap-1.5"
                                    >
                                        <TouchableOpacity
                                            onPress={async () => {
                                                if (!slideSoundRef.current) {
                                                    playSlideAtIndex(activeSlideIdx);
                                                } else if (slidePlaying) {
                                                    await slideSoundRef.current.pauseAsync();
                                                    setSlidePlaying(false);
                                                } else {
                                                    await slideSoundRef.current.playAsync();
                                                    setSlidePlaying(true);
                                                }
                                            }}
                                            className="bg-indigo-600 px-2.5 py-1 rounded-full flex-row items-center gap-1"
                                        >
                                            <Ionicons name={slidePlaying ? 'pause' : 'play'} size={12} color="#fff" />
                                            <Text className="text-white text-[10px] font-bold">
                                                {slidePlaying ? 'Pause' : 'Play'}
                                            </Text>
                                        </TouchableOpacity>
                                        <Text className="text-slate-200 text-[10px] font-bold px-0.5">
                                            {fmtSlideClock(videoCurrentTime)}/{fmtSlideClock(totalSlideLectureDur)}
                                        </Text>
                                        <TouchableOpacity
                                            onPress={() => {
                                                const rates = [0.75, 1, 1.25, 1.5, 2];
                                                const next = rates[(rates.indexOf(playbackRate) + 1) % rates.length];
                                                setPlaybackRate(next);
                                            }}
                                            className="bg-slate-800 px-2 py-1 rounded-full"
                                        >
                                            <Text className="text-slate-200 text-[10px] font-bold">{playbackRate}x</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            onPress={() => setShowSlideCaptions((v) => !v)}
                                            className={`px-2 py-1 rounded-full ${showSlideCaptions ? 'bg-amber-500' : 'bg-slate-800'}`}
                                        >
                                            <Text className={`text-[10px] font-bold ${showSlideCaptions ? 'text-slate-950' : 'text-slate-200'}`}>CC</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            onPress={() => {
                                                const levels = [1, 1.25, 1.5, 2];
                                                const next = levels[(levels.indexOf(slideZoom) + 1) % levels.length];
                                                setSlideZoom(next);
                                            }}
                                            className="bg-slate-800 px-2 py-1 rounded-full flex-row items-center gap-1"
                                        >
                                            <Ionicons name="search" size={11} color="#e2e8f0" />
                                            <Text className="text-slate-200 text-[10px] font-bold">
                                                {slideZoom === 1 ? '1x' : `${slideZoom}x`}
                                            </Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            onPress={() => setSlideAutoAdvance((v) => !v)}
                                            className={`px-2 py-1 rounded-full flex-row items-center gap-1 ${slideAutoAdvance ? 'bg-emerald-600/80' : 'bg-slate-800'}`}
                                        >
                                            <Ionicons name={slideAutoAdvance ? 'checkmark-circle' : 'ellipse-outline'} size={11} color="#fff" />
                                            <Text className="text-white text-[10px] font-bold">Auto</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            onPress={() => toggleSlideBookmark(activeSlideIdx)}
                                            className={`px-2 py-1 rounded-full ${slideBookmarks.includes(activeSlideIdx) ? 'bg-amber-500' : 'bg-slate-800'}`}
                                        >
                                            <Ionicons name={slideBookmarks.includes(activeSlideIdx) ? 'star' : 'star-outline'} size={12} color={slideBookmarks.includes(activeSlideIdx) ? '#0f172a' : '#fde047'} />
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            onPress={() => setShowSlideDrawer((v) => !v)}
                                            className={`px-2 py-1 rounded-full ${showSlideDrawer ? 'bg-indigo-600' : 'bg-slate-800'}`}
                                        >
                                            <Ionicons name="list" size={12} color="#fff" />
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            onPress={() => askAiAboutCurrentSlide()}
                                            className="bg-violet-600 px-2 py-1 rounded-full flex-row items-center gap-0.5"
                                        >
                                            <Ionicons name="sparkles" size={11} color="#fff" />
                                            <Text className="text-white text-[10px] font-bold">AI</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            onPress={async () => {
                                                if (slideSoundRef.current) {
                                                    try { await slideSoundRef.current.pauseAsync(); } catch {}
                                                }
                                                setSlidePlaying(false);
                                                setShowSlideReportModal(true);
                                            }}
                                            className="bg-amber-500/25 border border-amber-400/40 px-2 py-1 rounded-full flex-row items-center gap-0.5"
                                        >
                                            <Ionicons name="flag" size={11} color="#fcd34d" />
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            onPress={downloadLectureOffline}
                                            disabled={offlineDownloading}
                                            className="bg-slate-800 px-2 py-1 rounded-full flex-row items-center gap-0.5"
                                        >
                                            <Ionicons name={Object.keys(offlineAudioMap).length >= videoSlides.length ? 'cloud-done' : 'cloud-download-outline'} size={12} color={Object.keys(offlineAudioMap).length >= videoSlides.length ? '#34d399' : '#e2e8f0'} />
                                            {offlineProgress ? <Text className="text-white text-[9px] font-bold">{offlineProgress}</Text> : null}
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            onPress={toggleSlideLandscape}
                                            className="bg-slate-800 px-2 py-1 rounded-full"
                                        >
                                            <Ionicons name={slideFullscreen ? 'contract' : 'expand'} size={13} color="#fff" />
                                        </TouchableOpacity>
                                    </View>
                                    </View>
                                    )}

                                    {/* #2 & #3 Slide Jump & Bookmarks Drawer */}
                                    {showSlideDrawer && (
                                        <>
                                            <TouchableOpacity
                                                activeOpacity={1}
                                                onPress={() => setShowSlideDrawer(false)}
                                                style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.35)', zIndex: 29 }}
                                            />
                                            <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 240, backgroundColor: 'rgba(15,23,42,0.96)', borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.15)', zIndex: 30 }}>
                                            <View className="px-3 py-2 border-b border-slate-800 flex-row items-center justify-between">
                                                <View className="flex-row gap-1">
                                                    <TouchableOpacity
                                                        onPress={() => setSlideDrawerFilter('all')}
                                                        className={`px-2 py-1 rounded ${slideDrawerFilter === 'all' ? 'bg-indigo-600' : 'bg-slate-800'}`}
                                                    >
                                                        <Text className="text-white text-[10px] font-bold">All ({videoSlides.length})</Text>
                                                    </TouchableOpacity>
                                                    <TouchableOpacity
                                                        onPress={() => setSlideDrawerFilter('saved')}
                                                        className={`px-2 py-1 rounded ${slideDrawerFilter === 'saved' ? 'bg-amber-500' : 'bg-slate-800'}`}
                                                    >
                                                        <Text className={`text-[10px] font-bold ${slideDrawerFilter === 'saved' ? 'text-slate-950' : 'text-white'}`}>⭐ ({slideBookmarks.length})</Text>
                                                    </TouchableOpacity>
                                                </View>
                                                <TouchableOpacity onPress={() => setShowSlideDrawer(false)} className="p-1">
                                                    <Ionicons name="close" size={16} color="#fff" />
                                                </TouchableOpacity>
                                            </View>
                                            <ScrollView className="flex-1 p-2" showsVerticalScrollIndicator contentContainerStyle={{ gap: 6, paddingBottom: 56 }}>
                                                {videoSlides
                                                    .filter((s) => slideDrawerFilter === 'all' || slideBookmarks.includes(s.index))
                                                    .map((s) => {
                                                        const cleanTitle = String(s.title || '').replace(new RegExp(`^${s.index + 1}[.):-]\\s*`), '');
                                                        return (
                                                            <TouchableOpacity
                                                                key={s.index}
                                                                onPress={() => {
                                                                    setSlideLectureCompleted(false);
                                                                    seekToSlide(s.index);
                                                                    setShowSlideDrawer(false);
                                                                }}
                                                                className={`p-2 rounded-lg border flex-row items-center justify-between ${s.index === activeSlideIdx ? 'bg-indigo-600/30 border-indigo-400' : 'bg-slate-800/70 border-slate-700'}`}
                                                            >
                                                                <View className="w-6 h-6 rounded-md bg-slate-900/90 items-center justify-center mr-2">
                                                                    <Text className="text-indigo-300 text-[10px] font-extrabold">{s.index + 1}</Text>
                                                                </View>
                                                                <View className="flex-1 pr-1">
                                                                    <Text className="text-white text-[11px] font-bold" numberOfLines={1}>{cleanTitle}</Text>
                                                                    <Text className="text-slate-400 text-[9px]">{fmtSlideClock(s.startTime)}</Text>
                                                                </View>
                                                                {slideBookmarks.includes(s.index) && <Ionicons name="star" size={11} color="#fbbf24" />}
                                                            </TouchableOpacity>
                                                        );
                                                    })}
                                            </ScrollView>
                                        </View>
                                        </>
                                    )}

                                    {/* #4 End-of-Lecture Quick Quiz Overlay */}
                                    {slideLectureCompleted && (
                                        <View style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(2,6,23,0.88)', zIndex: 35, alignItems: 'center', justifyContent: 'center', padding: 16 }}>
                                            <View className="bg-slate-900 border border-slate-700 rounded-2xl p-4 w-full max-w-xs items-center gap-2.5">
                                                <Text className="text-2xl">🎉</Text>
                                                <Text className="text-white text-sm font-extrabold">Lecture Complete!</Text>
                                                <TouchableOpacity
                                                    onPress={() => {
                                                        setSlideLectureCompleted(false);
                                                        router.push('/(drawer)/daily-practice');
                                                    }}
                                                    className="w-full bg-emerald-600 py-2 rounded-xl items-center"
                                                >
                                                    <Text className="text-white text-xs font-bold">🎯 Practice PYQs Now</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    onPress={() => {
                                                        setSlideLectureCompleted(false);
                                                        seekToSlide(0);
                                                    }}
                                                    className="w-full bg-slate-800 py-2 rounded-xl items-center"
                                                >
                                                    <Text className="text-slate-200 text-xs font-semibold">🔄 Replay Lecture</Text>
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    )}
                                </View>
                            ) : (
                                <CustomVideoPlayer
                                    ref={videoPlayerRef}
                                    source={{ uri: content.url }}
                                    initialTime={lastPosition}
                                    style={{ width: playerWidth, height: playerHeight, backgroundColor: 'black' }}
                                    onPlay={() => handleVideoEvents({ type: 'play' })}
                                    onTimeUpdate={(data) => handleVideoEvents(data)}
                                    onEnded={() => handleVideoEvents({ type: 'ended' })}
                                    onRateChange={(r) => setPlaybackRate(r)}
                                    onError={(error) => {
                                        console.error('Video Player Error:', error);
                                        alert('Video Error: ' + error);
                                    }}
                                />
                            )}
                            {videoSlides.length > 1 && !(videoMode === 'slides' && slideFullscreen) && (
                                <View className="w-full bg-slate-900 border-t border-slate-800 px-3 py-2.5">
                                    {(hasPerSlideAudio || videoSlides.length > 1) && (
                                        <View className="flex-row items-center justify-between mb-2 gap-2">
                                            {hasPerSlideAudio && content?.url && content.url !== 'slides-only' ? (
                                                <View className="flex-row bg-slate-800 rounded-lg p-0.5 border border-slate-700">
                                                    <TouchableOpacity
                                                        onPress={() => switchVideoMode('video')}
                                                        className={`px-2.5 py-1 rounded-md ${videoMode === 'video' ? 'bg-indigo-600' : ''}`}
                                                    >
                                                        <Text className={`text-[11px] font-bold ${videoMode === 'video' ? 'text-white' : 'text-slate-300'}`}>
                                                            🎬 Video
                                                        </Text>
                                                    </TouchableOpacity>
                                                    <TouchableOpacity
                                                        onPress={() => switchVideoMode('slides')}
                                                        className={`px-2.5 py-1 rounded-md ${videoMode === 'slides' ? 'bg-indigo-600' : ''}`}
                                                    >
                                                        <Text className={`text-[11px] font-bold ${videoMode === 'slides' ? 'text-white' : 'text-slate-300'}`}>
                                                            📑 Slide + Audio
                                                        </Text>
                                                    </TouchableOpacity>
                                                </View>
                                            ) : <View />}
                                            <TouchableOpacity
                                                onPress={async () => {
                                                    if (videoMode === 'slides' && slideSoundRef.current) {
                                                        await slideSoundRef.current.pauseAsync().catch(() => {});
                                                        setSlidePlaying(false);
                                                    } else if (videoPlayerRef.current) {
                                                        videoPlayerRef.current.injectJavaScript(`var v=document.querySelector('video'); if(v) v.pause(); true;`);
                                                    }
                                                    setShowSlideReportModal(true);
                                                }}
                                                className="bg-amber-500/20 border border-amber-400/30 px-2.5 py-1 rounded-lg flex-row items-center gap-1"
                                            >
                                                <Ionicons name="flag" size={12} color="#fcd34d" />
                                                <Text className="text-amber-200 text-[11px] font-bold">Report Slide/Audio</Text>
                                            </TouchableOpacity>
                                        </View>
                                    )}
                                    <View className="flex-row items-center justify-between mb-2 gap-2">
                                        <View className="flex-1">
                                            <Text className="text-indigo-400 text-[11px] font-bold">
                                                Slide {activeSlideIdx + 1} / {videoSlides.length}
                                            </Text>
                                            <Text className="text-slate-100 text-xs font-semibold" numberOfLines={1}>
                                                {videoSlides[activeSlideIdx]?.title}
                                            </Text>
                                        </View>
                                        <View className="flex-row items-center gap-1.5">
                                            <TouchableOpacity
                                                disabled={activeSlideIdx <= 0}
                                                onPress={() => seekToSlide(activeSlideIdx - 1)}
                                                className={`px-2.5 py-1.5 rounded-lg bg-slate-800 ${activeSlideIdx <= 0 ? 'opacity-40' : ''}`}
                                            >
                                                <Text className="text-white text-xs font-bold">‹ Prev</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                disabled={activeSlideIdx >= videoSlides.length - 1}
                                                onPress={() => seekToSlide(activeSlideIdx + 1)}
                                                className={`px-2.5 py-1.5 rounded-lg bg-indigo-600 ${activeSlideIdx >= videoSlides.length - 1 ? 'opacity-40' : ''}`}
                                            >
                                                <Text className="text-white text-xs font-bold">Next ›</Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                    <View className="flex-row items-center gap-[2px] w-full mb-2">
                                        {videoSlides.map((s, idx) => {
                                            const totalDur = videoSlides.reduce((sum, x) => sum + (x.duration || 1), 0) || 1;
                                            const pct = Math.max(1.5, ((s.duration || 1) / totalDur) * 100);
                                            const endT = s.startTime + (s.duration || 0);
                                            const fillPct = videoCurrentTime >= endT
                                                ? 100
                                                : videoCurrentTime <= s.startTime
                                                    ? 0
                                                    : ((videoCurrentTime - s.startTime) / Math.max(0.1, s.duration || 1)) * 100;
                                            return (
                                                <TouchableOpacity
                                                    key={s.index}
                                                    onPress={() => seekToSlide(idx)}
                                                    style={{ width: `${pct}%`, height: 10 }}
                                                    className="bg-slate-700 rounded-sm overflow-hidden"
                                                >
                                                    <View
                                                        style={{ width: `${fillPct}%`, height: '100%' }}
                                                        className={idx === activeSlideIdx ? 'bg-amber-400' : 'bg-indigo-400'}
                                                    />
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                                        {videoSlides.map((s, idx) => {
                                            const isActive = idx === activeSlideIdx;
                                            return (
                                                <TouchableOpacity
                                                    key={s.index}
                                                    onPress={() => seekToSlide(idx)}
                                                    className={`px-3 py-1.5 rounded-full border ${
                                                        isActive
                                                            ? 'bg-indigo-600 border-indigo-400'
                                                            : 'bg-slate-800 border-slate-700'
                                                    }`}
                                                >
                                                    <Text className={`text-[11px] font-semibold ${isActive ? 'text-white' : 'text-slate-300'}`}>
                                                        {idx + 1}. {s.title}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </ScrollView>
                                </View>
                            )}
                        </View>
                    </View>
                ) : content.type === 'pdf' ? (
                    <View className="flex-1">
                        <PdfViewer
                            key={content.id || content.url}
                            url={content.url || getApiUrl(`/api/proxy-pdf?id=${content.id}`)}
                            title={content.title}
                            contentId={content.id}
                            headers={{ 'x-platform': 'mobile' }}
                            initialPage={lastPosition || 1}
                            onPageChanged={(page) => {
                                // Update progress on page flip (debounce?)
                                // Sending 0 seconds watched, but updating position
                                updateWatchTime(0, page);
                            }}
                        />

                    </View>
                ) : content.type === 'exam' ? (
                    <ScrollView
                        className="flex-1"
                        contentContainerStyle={{ padding: 24, paddingBottom: 100 }}
                        showsVerticalScrollIndicator={false}
                    >
                        {(() => {
                            const isExhausted = Boolean(examDetails && examDetails.maxAttempts > 0 && examDetails.attemptsUsed >= examDetails.maxAttempts);
                            return (
                                <View className="items-center mb-8">
                                    <View className={`w-20 h-20 ${isExhausted ? 'bg-emerald-500/10 ring-emerald-500/20' : 'bg-blue-500/10 ring-blue-500/20'} rounded-full items-center justify-center mb-4 ring-4`}>
                                        <Ionicons name={isExhausted ? "checkmark-done-circle" : "school"} size={42} color={isExhausted ? "#10b981" : "#3b82f6"} />
                                    </View>
                                    <Text className="text-white text-2xl font-bold text-center mb-2">{content.title}</Text>
                                    <Text className={isExhausted ? "text-emerald-400 font-semibold text-center" : "text-slate-400 text-center"}>
                                        {isExhausted ? "✓ Exam Completed • Review your answers below" : "Ready to challenge yourself?"}
                                    </Text>
                                </View>
                            );
                        })()}

                        {/* Exam Details Badge */}
                        {examDetails && (
                            <View className="flex-row justify-between mb-8 bg-slate-800/50 p-4 rounded-2xl border border-slate-700/50">
                                <View className="items-center flex-1 border-r border-slate-700">
                                    <View className="bg-blue-500/20 p-2 rounded-full mb-1">
                                        <Ionicons name="time" size={16} color="#60a5fa" />
                                    </View>
                                    <Text className="text-white font-bold">{examDetails.duration}</Text>
                                    <Text className="text-slate-400 text-[10px] uppercase tracking-wider">Minutes</Text>
                                </View>
                                <View className="items-center flex-1 border-r border-slate-700">
                                    <View className="bg-purple-500/20 p-2 rounded-full mb-1">
                                        <Ionicons name="list" size={16} color="#c084fc" />
                                    </View>
                                    <Text className="text-white font-bold">{examDetails.questions}</Text>
                                    <Text className="text-slate-400 text-[10px] uppercase tracking-wider">Questions</Text>
                                </View>
                                <View className="items-center flex-1 border-r border-slate-700">
                                    <View className="bg-orange-500/20 p-2 rounded-full mb-1">
                                        <Ionicons name="trophy" size={16} color="#fb923c" />
                                    </View>
                                    <Text className="text-white font-bold">{examDetails.marks}</Text>
                                    <Text className="text-slate-400 text-[10px] uppercase tracking-wider">Marks</Text>
                                </View>
                                <View className="items-center flex-1">
                                    {(() => {
                                        const isExhausted = examDetails.attemptsUsed >= examDetails.maxAttempts && examDetails.maxAttempts > 0;
                                        const remaining = examDetails.maxAttempts > 0 ? examDetails.maxAttempts - examDetails.attemptsUsed : '∞';
                                        return (
                                            <>
                                                <View className={`${isExhausted ? 'bg-red-500/20' : 'bg-green-500/20'} p-2 rounded-full mb-1`}>
                                                    <Ionicons name={isExhausted ? 'close-circle' : 'checkmark-circle'} size={16} color={isExhausted ? '#ef4444' : '#22c55e'} />
                                                </View>
                                                <Text className={`${isExhausted ? 'text-red-400' : 'text-green-400'} font-bold`}>
                                                    {isExhausted ? `${examDetails.attemptsUsed} / ${examDetails.maxAttempts}` : remaining === '∞' ? 'Unlimited' : `${remaining} Left`}
                                                </Text>
                                                <Text className="text-slate-400 text-[10px] uppercase tracking-wider">{isExhausted ? 'Used' : 'Attempts'}</Text>
                                            </>
                                        );
                                    })()}
                                </View>
                            </View>

                        )}

                        {/* Negative Marking Notice */}
                        {examDetails && (
                            examDetails.negativeMarkingEnabled ? (
                                <View className="mb-6 flex-row items-center justify-between p-3.5 rounded-xl border bg-amber-500/10 border-amber-500/30">
                                    <View className="flex-row items-center gap-2.5 flex-1 mr-2">
                                        <Ionicons name="alert-circle" size={20} color="#f59e0b" />
                                        <View className="flex-1">
                                            <Text className="text-amber-400 font-bold text-xs uppercase tracking-wider">Negative Marking</Text>
                                            <Text className="text-slate-300 text-xs mt-0.5">
                                                -{examDetails.negativeMarks} marks for each incorrect answer
                                            </Text>
                                        </View>
                                    </View>
                                    <View className="bg-amber-500/20 px-2.5 py-1 rounded-md border border-amber-500/40">
                                        <Text className="text-amber-300 font-extrabold text-xs">-{examDetails.negativeMarks}</Text>
                                    </View>
                                </View>
                            ) : (
                                <View className="mb-6 flex-row items-center p-3 rounded-xl border bg-slate-800/40 border-slate-700/40">
                                    <Ionicons name="checkmark-circle-outline" size={18} color="#22c55e" style={{ marginRight: 8 }} />
                                    <Text className="text-slate-300 text-xs font-medium">No negative marking</Text>
                                </View>
                            )
                        )}

                        {/* Mode Selection Toggle - Only visible when student still has attempts */}
                        {examDetails?.allowModeToggle && !(examDetails.maxAttempts > 0 && examDetails.attemptsUsed >= examDetails.maxAttempts) && (
                            <View className="mb-6">
                                <Text className="text-white font-bold mb-3">Select Mode</Text>
                                <View className="flex-row bg-slate-800 p-1 rounded-xl border border-slate-700">
                                    <TouchableOpacity
                                        onPress={() => setSelectedMode('exam')}
                                        className={`flex-1 py-3 items-center rounded-lg ${selectedMode === 'exam' ? 'bg-blue-600' : 'bg-transparent'}`}
                                    >
                                        <Text className={`font-bold ${selectedMode === 'exam' ? 'text-white' : 'text-slate-400'}`}>Exam Mode</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        onPress={() => setSelectedMode('quiz')}
                                        className={`flex-1 py-3 items-center rounded-lg ${selectedMode === 'quiz' ? 'bg-purple-600' : 'bg-transparent'}`}
                                    >
                                        <Text className={`font-bold ${selectedMode === 'quiz' ? 'text-white' : 'text-slate-400'}`}>Quiz Mode</Text>
                                    </TouchableOpacity>
                                </View>
                                <Text className="text-slate-500 text-xs mt-2 px-1">
                                    {selectedMode === 'exam' ? 'Submit answers at the end. No immediate feedback.' : 'Check answers instantly. Great for practice.'}
                                </Text>
                            </View>
                        )}

                        {/* Primary Action Button - Review Solutions if exhausted, or Start Exam */}
                        {(() => {
                            const attemptsExhausted = examDetails?.attemptsUsed >= examDetails?.maxAttempts && examDetails?.maxAttempts > 0;
                            const latestAttempt = attempts && attempts.length > 0 ? attempts[0] : null;

                            if (attemptsExhausted) {
                                return (
                                    <TouchableOpacity
                                        onPress={() => {
                                            if (latestAttempt && examDetails?.showAnswers !== false) {
                                                router.push({
                                                    pathname: `/exam/${content.exam_id}/review`,
                                                    params: { id: content.exam_id, attemptId: latestAttempt.id }
                                                });
                                            }
                                        }}
                                        className="w-full py-4 rounded-xl items-center shadow-lg bg-emerald-600 shadow-emerald-900/50 mb-8 active:opacity-90 flex-row justify-center px-4"
                                    >
                                        <Ionicons name="book-outline" size={22} color="#ffffff" style={{ marginRight: 10 }} />
                                        <View className="items-center">
                                            <Text className="text-white font-bold text-base">Review Detailed Solutions</Text>
                                            <Text className="text-emerald-100 text-xs mt-0.5">View correct answers & in-depth explanations</Text>
                                        </View>
                                    </TouchableOpacity>
                                );
                            }

                            const proceedToExam = () => {
                                const isQuiz = examDetails?.allowModeToggle
                                    ? (selectedMode === 'quiz')
                                    : Boolean(examDetails?.enableInstantFeedback);
                                router.replace({
                                    pathname: `/exam/${content.exam_id}/take`,
                                    params: {
                                        courseId: content.course_id,
                                        quizMode: isQuiz
                                    }
                                });
                            };

                            const handleStartExamPress = async () => {
                                if (!memberId || !content?.exam_id) {
                                    proceedToExam();
                                    return;
                                }
                                setCheckingOtp(true);
                                try {
                                    const res = await fetch(getApiUrl(`/api/student/whatsapp-otp?memberId=${memberId}&examId=${content.exam_id}`));
                                    const gate = await res.json();
                                    if (gate?.requiresWhatsappOtp && !gate?.whatsappVerified) {
                                        setOtpInitialPhone(gate.phone || '');
                                        setShowOtpModal(true);
                                        return;
                                    }
                                } catch {}
                                finally {
                                    setCheckingOtp(false);
                                }
                                proceedToExam();
                            };

                            return (
                                <>
                                    <TouchableOpacity
                                        disabled={checkingOtp}
                                        onPress={handleStartExamPress}
                                        className="bg-blue-600 w-full py-4 rounded-xl items-center shadow-lg shadow-blue-900/50 mb-8 active:opacity-90"
                                    >
                                        {checkingOtp ? (
                                            <ActivityIndicator color="#ffffff" />
                                        ) : (
                                            <>
                                                <Text className="text-white font-bold text-lg">Start Exam Now</Text>
                                                <Text className="text-blue-200 text-xs mt-1">Best of luck!</Text>
                                            </>
                                        )}
                                    </TouchableOpacity>
                                    <WhatsAppOtpModal
                                        visible={showOtpModal}
                                        onClose={() => setShowOtpModal(false)}
                                        memberId={memberId}
                                        initialPhone={otpInitialPhone}
                                        onVerified={() => {
                                            setShowOtpModal(false);
                                            proceedToExam();
                                        }}
                                    />
                                </>
                            );
                        })()}

                        {/* Past Attempts / History */}
                        {attempts.length > 0 && (
                            <View className="mt-2">
                                <View className="flex-row items-center justify-between mb-4">
                                    <View className="flex-row items-center">
                                        <Ionicons name="time-outline" size={20} color="#94a3b8" style={{ marginRight: 6 }} />
                                        <Text className="text-white font-bold text-lg">Attempt History</Text>
                                    </View>
                                    <View className="bg-slate-800 px-3 py-1 rounded-full border border-slate-700">
                                        <Text className="text-slate-300 text-xs font-semibold">{attempts.length} {attempts.length === 1 ? 'Attempt' : 'Attempts'}</Text>
                                    </View>
                                </View>

                                {attempts.map((attempt, idx) => {
                                    const scoreNum = Number(attempt.score || 0);
                                    const totalMarksNum = Number(attempt.total_marks || examDetails?.marks || 0);
                                    const percentage = totalMarksNum > 0 ? Math.round((scoreNum / totalMarksNum) * 100) : 0;

                                    let scoreColor = 'text-slate-400';
                                    if (percentage >= 75) scoreColor = 'text-emerald-400';
                                    else if (percentage >= 40) scoreColor = 'text-amber-400';
                                    else scoreColor = 'text-rose-400';

                                    const attemptedQ = (attempt.stats?.correct || 0) + (attempt.stats?.incorrect || 0);
                                    const accuracy = attemptedQ > 0 ? Math.round(((attempt.stats?.correct || 0) / attemptedQ) * 100) : 0;

                                    let timeSpentStr = null;
                                    if (attempt.started_at && attempt.submitted_at) {
                                        const diffSec = Math.max(0, Math.floor((new Date(attempt.submitted_at).getTime() - new Date(attempt.started_at).getTime()) / 1000));
                                        const mins = Math.floor(diffSec / 60);
                                        const secs = diffSec % 60;
                                        timeSpentStr = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
                                    }

                                    const isPassed = examDetails?.passingMarks > 0 ? scoreNum >= examDetails.passingMarks : null;

                                    return (
                                        <View key={attempt.id} className="bg-slate-800/90 p-4 rounded-2xl mb-4 border border-slate-700/70 shadow-sm">
                                            {/* Header Row: Attempt Number + Mode Badge + Date */}
                                            <View className="flex-row items-center justify-between pb-3 border-b border-slate-700/60">
                                                <View className="flex-row items-center gap-2">
                                                    <Text className="text-white font-bold text-base">Attempt {attempts.length - idx}</Text>
                                                    {attempt.is_quiz_mode ? (
                                                        <View className="bg-purple-950/70 border border-purple-700/60 px-2 py-0.5 rounded-full">
                                                            <Text className="text-purple-300 text-[10px] font-bold">⚡ Quiz</Text>
                                                        </View>
                                                    ) : (
                                                        <View className="bg-blue-950/70 border border-blue-700/60 px-2 py-0.5 rounded-full">
                                                            <Text className="text-blue-300 text-[10px] font-bold">📝 Exam</Text>
                                                        </View>
                                                    )}
                                                </View>
                                                <Text className="text-slate-400 text-xs">
                                                    {attempt.submitted_at ? new Date(attempt.submitted_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}
                                                </Text>
                                            </View>

                                            {/* Key Metrics Row */}
                                            <View className="flex-row justify-between items-center py-3">
                                                <View>
                                                    <Text className="text-slate-400 text-[10px] uppercase tracking-wider mb-0.5">Score</Text>
                                                    <View className="flex-row items-baseline">
                                                        <Text className={`text-2xl font-black ${scoreColor}`}>{attempt.score}</Text>
                                                        <Text className="text-slate-400 text-xs font-semibold ml-1">/ {attempt.total_marks}</Text>
                                                        <Text className="text-slate-500 text-xs ml-1.5">({percentage}%)</Text>
                                                    </View>
                                                </View>

                                                <View className="items-center px-2">
                                                    <Text className="text-slate-400 text-[10px] uppercase tracking-wider mb-0.5">Accuracy</Text>
                                                    <Text className="text-white font-bold text-base">{accuracy}%</Text>
                                                </View>

                                                {timeSpentStr && (
                                                    <View className="items-center">
                                                        <Text className="text-slate-400 text-[10px] uppercase tracking-wider mb-0.5">Time Spent</Text>
                                                        <View className="flex-row items-center">
                                                            <Ionicons name="stopwatch-outline" size={13} color="#94a3b8" style={{ marginRight: 3 }} />
                                                            <Text className="text-slate-200 font-semibold text-xs">{timeSpentStr}</Text>
                                                        </View>
                                                    </View>
                                                )}

                                                {examDetails?.showPassOrFail && isPassed !== null && (
                                                    <View className="items-end">
                                                        <Text className="text-slate-400 text-[10px] uppercase tracking-wider mb-0.5">Status</Text>
                                                        <View className={`px-2 py-0.5 rounded-full ${isPassed ? 'bg-emerald-500/20 border border-emerald-500/40' : 'bg-rose-500/20 border border-rose-500/40'}`}>
                                                            <Text className={`text-[10px] font-bold ${isPassed ? 'text-emerald-400' : 'text-rose-400'}`}>
                                                                {isPassed ? 'PASSED' : 'FAILED'}
                                                            </Text>
                                                        </View>
                                                    </View>
                                                )}
                                            </View>

                                            {/* Breakdown Stats Badges */}
                                            {attempt.stats && (
                                                <View className="flex-row items-center gap-2 pt-2.5 border-t border-slate-700/50 flex-wrap">
                                                    <View className="flex-row items-center gap-1.5 bg-emerald-950/50 px-2.5 py-1 rounded-md border border-emerald-800/40">
                                                        <View className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                                        <Text className="text-[11px] text-emerald-300 font-semibold">{attempt.stats.correct} Correct</Text>
                                                    </View>
                                                    <View className="flex-row items-center gap-1.5 bg-rose-950/50 px-2.5 py-1 rounded-md border border-rose-800/40">
                                                        <View className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                                                        <Text className="text-[11px] text-rose-300 font-semibold">{attempt.stats.incorrect} Incorrect</Text>
                                                    </View>
                                                    <View className="flex-row items-center gap-1.5 bg-slate-700/40 px-2.5 py-1 rounded-md border border-slate-600/40">
                                                        <View className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                                                        <Text className="text-[11px] text-slate-300 font-medium">{attempt.stats.unattempted} Unattempted</Text>
                                                    </View>
                                                </View>
                                            )}

                                            {/* Review Questions & Solutions Button */}
                                            {examDetails?.showAnswers !== false && (
                                                <TouchableOpacity
                                                    onPress={() => router.push({
                                                        pathname: `/exam/${content.exam_id}/review`,
                                                        params: { id: content.exam_id, attemptId: attempt.id }
                                                    })}
                                                    className="mt-3.5 bg-blue-600/20 active:bg-blue-600/30 border border-blue-500/40 py-2.5 px-4 rounded-xl flex-row items-center justify-center gap-2"
                                                >
                                                    <Ionicons name="document-text-outline" size={16} color="#60a5fa" />
                                                    <Text className="text-blue-300 text-xs font-bold">Review Questions & Solutions</Text>
                                                    <Ionicons name="chevron-forward" size={14} color="#60a5fa" />
                                                </TouchableOpacity>
                                            )}
                                        </View>
                                    );
                                })}
                            </View>
                        )}
                    </ScrollView>
                ) : (
                    <View className="flex-1 justify-center items-center">
                        <Text className="text-slate-400">Unsupported content type</Text>
                    </View>
                )}
            </View>
            )}


            {/* Feedback Modal */}
            <FeedbackModal
                visible={showFeedbackModal}
                form={feedbackForm}
                courseId={content?.course_id}
                onClose={() => setShowFeedbackModal(false)}
                onSuccess={() => {
                    setShowFeedbackModal(false);
                    // Optional: Toast message
                }}
            />

            <ENotesReportModal
                visible={showSlideReportModal}
                onClose={() => setShowSlideReportModal(false)}
                contentId={slideMeta?.sourceEnotesId || content?.id}
                headingIndex={slideMeta?.headingIndex ?? 0}
                headingTitle={slideMeta?.headingTitle || content?.title || 'Video Lecture'}
                defaultSubheading={
                    videoSlides[activeSlideIdx]
                        ? `Slide ${activeSlideIdx + 1}: ${videoSlides[activeSlideIdx].title}`
                        : content?.title || ''
                }
                defaultReportType="audio_mismatch"
            />

            <Modal visible={showSlideAiModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowSlideAiModal(false)}>
                <SafeAreaView className="flex-1 bg-slate-50" edges={['top', 'bottom']}>
                    <View className="bg-indigo-600 px-4 py-3 flex-row items-center justify-between">
                        <View className="flex-row items-center gap-2">
                            <Ionicons name="sparkles" size={18} color="#fff" />
                            <Text className="text-white font-bold text-base">AI Mentor • Slide {activeSlideIdx + 1}</Text>
                        </View>
                        <TouchableOpacity onPress={() => setShowSlideAiModal(false)} className="bg-white/20 p-1.5 rounded-lg">
                            <Ionicons name="close" size={18} color="#fff" />
                        </TouchableOpacity>
                    </View>
                    <View className="p-4 flex-1 gap-3">
                        <View className="flex-row gap-2">
                            <TextInput
                                value={slideAiPrompt}
                                onChangeText={setSlideAiPrompt}
                                placeholder="Ask anything about this slide..."
                                className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800"
                            />
                            <TouchableOpacity
                                disabled={slideAiLoading}
                                onPress={() => askAiAboutCurrentSlide(slideAiPrompt)}
                                className="bg-indigo-600 px-4 py-2 rounded-xl justify-center"
                            >
                                <Text className="text-white text-xs font-bold">{slideAiLoading ? '...' : 'Ask'}</Text>
                            </TouchableOpacity>
                        </View>
                        <ScrollView
                            className="flex-1 bg-white border border-slate-200 rounded-xl"
                            contentContainerStyle={{ padding: 12, paddingBottom: 44 }}
                        >
                            {slideAiLoading ? (
                                <ActivityIndicator size="small" color="#4f46e5" />
                            ) : slideAiReply ? (
                                <MathWebView content={formatAiMarkdownHtml(slideAiReply)} fontSize={13} color="#1e293b" />
                            ) : (
                                <Text className="text-slate-500 text-xs leading-5">
                                    Ask a doubt or tap Ask for an instant explanation.
                                </Text>
                            )}
                        </ScrollView>
                    </View>
                </SafeAreaView>
            </Modal>
        </SafeAreaView >
    );
}
