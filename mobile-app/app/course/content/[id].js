
import React, { useEffect, useState, useRef } from 'react';
import { View, Text, ActivityIndicator, TouchableOpacity, StatusBar, ScrollView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { supabase } from '../../../lib/supabase';
import CustomVideoPlayer from '../../../components/CustomVideoPlayer';
import PdfViewer from '../../../components/PdfViewer';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import FeedbackModal from '../../../components/FeedbackModal';
import { getApiUrl } from '../../../config/organization';
import * as ScreenCapture from 'expo-screen-capture';
import { isScreenshotProtectionEnabled } from '../../../lib/configService';

export default function ContentPlayer() {
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const [content, setContent] = useState(null);
    const [loading, setLoading] = useState(true);

    // New States for Exam Features
    const [attempts, setAttempts] = useState([]);
    const [examDetails, setExamDetails] = useState(null);
    const [selectedMode, setSelectedMode] = useState('exam'); // 'exam' or 'quiz'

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
    const videoPlayerRef = useRef(null);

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

            // For exam content: fetch exam metadata, question stats, and enrollment/attempts in parallel
            const courseId = data.chapters?.course_id || data.course_id;
            const [examMetaRes, qStatsRes, enrollmentRes] = await Promise.all([
                supabase
                    .from('exams')
                    .select('duration_minutes, max_attempts, allow_mode_toggle, enable_instant_feedback, negative_marking_enabled, negative_marks_per_question, show_answers, passing_marks, show_pass_or_fail')
                    .eq('id', data.exam_id)
                    .single(),
                supabase
                    .from('exam_questions')
                    .select('marks')
                    .eq('exam_id', data.exam_id),
                (currentMemberId && courseId)
                    ? supabase
                        .from('enrollments')
                        .select('enrolled_at')
                        .eq('member_id', currentMemberId)
                        .eq('course_id', courseId)
                        .maybeSingle()
                    : Promise.resolve({ data: null })
            ]);

            const examMeta = examMetaRes?.data;
            const qStats = qStatsRes?.data;
            const enrollmentDate = enrollmentRes?.data?.enrolled_at || null;

            let attemptCount = 0;
            if (currentMemberId) {
                let attemptsQuery = supabase
                    .from('exam_attempts')
                    .select('*')
                    .eq('exam_id', data.exam_id)
                    .eq('member_id', currentMemberId)
                    .not('submitted_at', 'is', null);

                if (enrollmentDate) {
                    attemptsQuery = attemptsQuery.gte('started_at', enrollmentDate);
                }

                const { data: attemptsData } = await attemptsQuery.order('submitted_at', { ascending: false });
                let enrichedAttempts = attemptsData || [];
                if (attemptsData && attemptsData.length > 0) {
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
                attemptCount = attemptsData?.length || 0;
            }

            const questionCount = qStats?.length || 0;
            const totalMarks = qStats?.reduce((sum, item) => sum + (item.marks || 1), 0) || 0;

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

    const handleVideoEvents = (event) => {
        if (event.type === 'play') {
            trackVideoView();
        } else if (event.type === 'timeUpdate') {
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
        try {
            setIsMarkingComplete(true);
            console.log('=== MARK AS COMPLETE STARTED ===');

            const { data: { user } } = await supabase.auth.getUser();
            console.log('User:', user?.email, user?.id);
            if (!user) {
                console.error('No user found');
                alert('Please login to mark content as complete');
                return;
            }

            let { data: member } = await supabase.from('members').select('id').eq('auth_user_id', user.id).single();
            console.log('Member by auth_user_id:', member);

            if (!member) {
                const { data: emailMember } = await supabase.from('members').select('id').eq('email', user.email).single();
                member = emailMember;
                console.log('Member by email:', member);
            }

            if (!member) {
                console.error('No member found for user');
                alert('Member record not found. Please contact support.');
                return;
            }

            console.log('Upserting progress:', {
                member_id: member.id,
                content_id: parseInt(id),
                course_id: content.course_id,
                chapter_id: content.chapter_id,
                content_type: content.type,
                content_title: content.title
            });

            // Upsert content_progress
            const { data: upsertData, error } = await supabase
                .from('content_progress')
                .upsert({
                    member_id: member.id,
                    content_id: parseInt(id),
                    course_id: content.course_id,
                    chapter_id: content.chapter_id,
                    content_type: content.type,
                    content_title: content.title,
                    completed: true,
                    completion_percentage: 100,
                    completed_at: new Date().toISOString()
                }, { onConflict: 'member_id, content_id' })
                .select();

            console.log('Upsert response:', upsertData);
            console.log('Upsert error:', error);

            if (error) {
                console.error('Upsert failed:', error);
                throw error;
            }

            console.log('=== MARK AS COMPLETE SUCCESS ===');
            setIsCompleted(true);
            alert('Content marked as complete!');

            // Re-check feedback
            await checkFeedback();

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

    return (
        <SafeAreaView className="flex-1 bg-slate-900" edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <StatusBar barStyle="light-content" backgroundColor="#0f172a" />

            {/* Header / Back Button */}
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

            <View className="flex-1 bg-slate-950 px-0">
                {content.type === 'video' ? (
                    <View className="flex-1 justify-center">
                        {videoAccess && (
                            <View className="bg-slate-800 p-3 mx-4 mt-4 rounded-lg border border-slate-700">
                                <View className="flex-row justify-between">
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
                            </View>
                        )}

                        {videoBlocked ? (
                            <View className="w-full h-72 bg-black justify-center items-center p-8">
                                <Ionicons name="ban" size={48} color="#ef4444" />
                                <Text className="text-white font-bold text-xl mt-4">Limit Reached</Text>
                                <Text className="text-slate-400 text-center mt-2">{videoAccess?.reason || 'You have reached the viewing limit for this video.'}</Text>
                            </View>
                        ) : (
                            <CustomVideoPlayer
                                ref={videoPlayerRef}
                                source={{ uri: content.url }}
                                initialTime={lastPosition}
                                style={{ width: '100%', height: 300, backgroundColor: 'black' }}
                                onPlay={() => handleVideoEvents({ type: 'play' })}
                                onTimeUpdate={(data) => handleVideoEvents(data)}
                                onEnded={() => handleVideoEvents({ type: 'ended' })}
                                onError={(error) => {
                                    console.error('Video Player Error:', error);
                                    alert('Video Error: ' + error);
                                }}
                            />
                        )}
                        {!isCompleted && (
                            <View className="p-4">
                                <TouchableOpacity
                                    onPress={markAsComplete}
                                    disabled={isMarkingComplete}
                                    className="flex-row items-center justify-center p-4 rounded-xl bg-blue-600"
                                >
                                    {isMarkingComplete ? (
                                        <ActivityIndicator color="white" />
                                    ) : (
                                        <>
                                            <Ionicons name="checkmark-circle-outline" size={24} color="white" />
                                            <Text className="text-white font-bold ml-2 text-lg">
                                                Mark as Complete
                                            </Text>
                                        </>
                                    )}
                                </TouchableOpacity>
                            </View>
                        )}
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

                            return (
                                <TouchableOpacity
                                    onPress={() => {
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
                                    }}
                                    className="bg-blue-600 w-full py-4 rounded-xl items-center shadow-lg shadow-blue-900/50 mb-8 active:opacity-90"
                                >
                                    <Text className="text-white font-bold text-lg">Start Exam Now</Text>
                                    <Text className="text-blue-200 text-xs mt-1">Best of luck!</Text>
                                </TouchableOpacity>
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
                ) : content.type === 'ebooklet' ? (
                    <View className="flex-1 bg-white">
                        <WebView
                            key={`ebooklet-${content.id}-${memberId || content.member_id || 'guest'}`}
                            source={{ uri: `${getApiUrl(`/ebooklet/${content.id}?mobile=true${(memberId || content.member_id) ? `&memberId=${memberId || content.member_id}&member_id=${memberId || content.member_id}` : ''}`)}` }}
                            startInLoadingState={true}
                            renderLoading={() => (
                                <View className="flex-1 bg-slate-900 justify-center items-center">
                                    <ActivityIndicator size="large" color="#3b82f6" />
                                    <Text className="text-slate-400 text-xs mt-3 font-medium">Loading E-Booklet...</Text>
                                </View>
                            )}
                            injectedJavaScript={`
                                try {
                                    var mid = '${memberId || content.member_id || ''}';
                                    if (mid) {
                                        localStorage.setItem('ebooklet_active_member_id', mid);
                                        localStorage.setItem('app_logged_in_member_id', mid);
                                    }
                                    var st = document.createElement('style');
                                    st.innerHTML = 'html, body, body * { -webkit-user-select: none !important; user-select: none !important; -webkit-touch-callout: none !important; } input, textarea { -webkit-user-select: text !important; user-select: text !important; }';
                                    document.head.appendChild(st);
                                    ['contextmenu', 'copy', 'cut', 'selectstart'].forEach(function(evt) {
                                        document.addEventListener(evt, function(e) {
                                            var tag = e.target && e.target.tagName;
                                            if (tag !== 'INPUT' && tag !== 'TEXTAREA') e.preventDefault();
                                        }, true);
                                    });
                                } catch (e) {}
                                true;
                            `}
                            forceDarkOn={false}
                            javaScriptEnabled={true}
                            domStorageEnabled={true}
                            allowsInlineMediaPlayback={true}
                            scalesPageToFit={true}
                            bounces={false}
                        />
                    </View>
                ) : content.type === 'enotes' ? (
                    <View className="flex-1 bg-white">
                        <WebView
                            key={`enotes-${content.id}-${memberId || content.member_id || 'guest'}`}
                            source={{ uri: `${getApiUrl(`/enotes/${content.id}?mobile=true${(memberId || content.member_id) ? `&memberId=${memberId || content.member_id}&member_id=${memberId || content.member_id}` : ''}`)}` }}
                            startInLoadingState={true}
                            renderLoading={() => (
                                <View className="flex-1 bg-slate-900 justify-center items-center">
                                    <ActivityIndicator size="large" color="#4f46e5" />
                                    <Text className="text-slate-400 text-xs mt-3 font-medium">Loading eNotes...</Text>
                                </View>
                            )}
                            forceDarkOn={false}
                            injectedJavaScript={`
                                try {
                                    var mid = '${memberId || content.member_id || ''}';
                                    if (mid) {
                                        localStorage.setItem('ebooklet_active_member_id', mid);
                                        localStorage.setItem('app_logged_in_member_id', mid);
                                    }
                                    var st = document.createElement('style');
                                    st.innerHTML = 'html, body, body * { -webkit-user-select: none !important; user-select: none !important; -webkit-touch-callout: none !important; } input, textarea { -webkit-user-select: text !important; user-select: text !important; }';
                                    document.head.appendChild(st);
                                    ['contextmenu', 'copy', 'cut', 'selectstart'].forEach(function(evt) {
                                        document.addEventListener(evt, function(e) {
                                            var tag = e.target && e.target.tagName;
                                            if (tag !== 'INPUT' && tag !== 'TEXTAREA') e.preventDefault();
                                        }, true);
                                    });
                                } catch (e) {}
                                true;
                            `}
                            javaScriptEnabled={true}
                            domStorageEnabled={true}
                            allowsInlineMediaPlayback={true}
                            scalesPageToFit={true}
                            bounces={false}
                        />
                    </View>
                ) : (
                    <View className="flex-1 justify-center items-center">
                        <Text className="text-slate-400">Unsupported content type</Text>
                    </View>
                )}
            </View>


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
        </SafeAreaView >
    );
}
