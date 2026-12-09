'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
    Sparkles,
    HelpCircle,
    Newspaper,
    Calendar,
    Flame,
    Bookmark,
    BookmarkCheck,
    CheckCircle2,
    XCircle,
    Volume2,
    VolumeX,
    Play,
    Pause,
    RotateCcw,
    Check,
    Share2,
    Award,
    TrendingUp,
    ChevronRight,
    Loader2,
    X,
    BookOpen
} from 'lucide-react';
import MathText from './MathText';
import { supabase } from '../supabaseClient';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useInstitute } from '../context/InstituteContext';

function getTodayIST() {
    try {
        const formatter = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        });
        return formatter.format(new Date());
    } catch {
        return new Date().toISOString().split('T')[0];
    }
}

function getPast7DaysList(todayStr) {
    const list = [];
    const baseDate = new Date(todayStr);
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    for (let i = 0; i < 7; i++) {
        const d = new Date(baseDate);
        d.setDate(baseDate.getDate() - i);
        const iso = d.toISOString().split('T')[0];
        let label = '';
        if (i === 0) label = 'Today';
        else if (i === 1) label = 'Yesterday';
        else label = `${d.getDate()} ${monthNames[d.getMonth()]}`;

        list.push({ date: iso, label, day: dayNames[d.getDay()] });
    }
    return list;
}

export default function DailyPracticeSection({ initialTab = 'mcq' }) {
    const { user } = useAuth();
    const { institute } = useInstitute();
    const { showToast } = useToast();

    const todayStr = getTodayIST();
    const past7Days = getPast7DaysList(todayStr);

    const [activeTab, setActiveTab] = useState(initialTab); // 'mcq' | 'news'
    const [selectedDate, setSelectedDate] = useState(todayStr);
    const [loading, setLoading] = useState(true);
    const [memberId, setMemberId] = useState(null);

    const [dailyData, setDailyData] = useState({ current_affairs: null, daily_mcq: null });
    const [selectedOption, setSelectedOption] = useState(null);
    const [isAnswered, setIsAnswered] = useState(false);
    const [peerStats, setPeerStats] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [streak, setStreak] = useState({ current: 0, activeToday: false });
    const [isBookmarked, setIsBookmarked] = useState(false);
    const [bookmarkLoading, setBookmarkLoading] = useState(false);
    const [showBookmarksModal, setShowBookmarksModal] = useState(false);
    const [savedBookmarks, setSavedBookmarks] = useState([]);
    const [bookmarksLoading, setBookmarksLoading] = useState(false);

    // Audio / Speech State for News
    const [isPlaying, setIsPlaying] = useState(false);
    const [audioLoading, setAudioLoading] = useState(false);
    const [playbackRate, setPlaybackRate] = useState(1.0);
    const [activePointIndex, setActivePointIndex] = useState(-1);
    const [copied, setCopied] = useState(false);
    const audioRef = useRef(null);

    const instituteId = institute?.id || 10;

    // Fetch member ID on mount
    useEffect(() => {
        if (!user?.email) return;
        supabase
            .from('members')
            .select('id')
            .eq('email', user.email)
            .maybeSingle()
            .then(({ data }) => {
                if (data?.id) setMemberId(data.id);
            });
    }, [user?.email]);

    // Fetch daily content for selected date
    useEffect(() => {
        let isMounted = true;
        setLoading(true);
        setSelectedOption(null);
        setIsAnswered(false);
        setPeerStats(null);
        stopSpeech();

        fetch(`/api/daily-content/today?instituteId=${instituteId}&date=${selectedDate}`)
            .then(res => res.json())
            .then(data => {
                if (!isMounted) return;
                setDailyData({
                    current_affairs: data.current_affairs || null,
                    daily_mcq: data.daily_mcq || null
                });

                // Load cached response if already answered locally
                const mcqId = data.daily_mcq?.id;
                if (mcqId) {
                    const localKey = `@daily_mcq_ans_${mcqId}_${selectedDate}`;
                    const savedAns = typeof window !== 'undefined' ? localStorage.getItem(localKey) : null;
                    if (savedAns) {
                        setSelectedOption(savedAns);
                        setIsAnswered(true);
                    }
                    fetchPeerStats(mcqId, memberId, selectedDate);
                }
            })
            .catch(err => {
                console.error('[DailyPractice] Fetch error:', err);
            })
            .finally(() => {
                if (isMounted) setLoading(false);
            });

        return () => {
            isMounted = false;
            stopSpeech();
        };
    }, [selectedDate, instituteId, memberId]);

    const fetchPeerStats = async (contentId, mid, publishDate) => {
        try {
            const url = `/api/daily-content/stats?contentId=${contentId}${mid ? `&memberId=${mid}` : ''}&date=${publishDate}`;
            const res = await fetch(url);
            const data = await res.json();
            if (data.success) {
                setPeerStats(data);
                if (data.streak) setStreak(data.streak);
                if (data.isBookmarked !== undefined) setIsBookmarked(data.isBookmarked);
                if (data.userResponse?.selectedOption) {
                    setSelectedOption(data.userResponse.selectedOption);
                    setIsAnswered(true);
                }
            }
        } catch (err) {
            console.error('[DailyPractice] Stats fetch error:', err);
        }
    };

    const handleSelectOption = async (optionLabel) => {
        if (isAnswered || submitting) return;

        const mcq = dailyData.daily_mcq;
        if (!mcq) return;

        const correctAns = (mcq.content_data?.answer || mcq.content_data?.options?.find(o => o.is_correct)?.label || 'A').toUpperCase();
        const cleanSelected = String(optionLabel).toUpperCase();
        const isCorrect = cleanSelected === correctAns;

        setSelectedOption(cleanSelected);
        setIsAnswered(true);
        setSubmitting(true);

        // Cache locally for instant reload
        const localKey = `@daily_mcq_ans_${mcq.id}_${selectedDate}`;
        try {
            localStorage.setItem(localKey, cleanSelected);
        } catch { }

        // Send to backend
        try {
            const res = await fetch('/api/daily-content/stats', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contentId: mcq.id,
                    instituteId,
                    memberId,
                    publishDate: selectedDate,
                    selectedOption: cleanSelected,
                    isCorrect
                })
            });
            const data = await res.json();
            if (data.success) {
                setPeerStats(data);
                if (data.streak) setStreak(data.streak);
            }
        } catch (err) {
            console.error('[DailyPractice] Submit error:', err);
        } finally {
            setSubmitting(false);
        }
    };

    const handleToggleBookmark = async () => {
        const currentItem = activeTab === 'mcq' ? dailyData.daily_mcq : dailyData.current_affairs;
        if (!currentItem || !memberId) {
            showToast('Please login to save bookmarks', 'error');
            return;
        }

        setBookmarkLoading(true);
        try {
            const res = await fetch('/api/daily-content/bookmark', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    memberId,
                    contentId: currentItem.id,
                    instituteId
                })
            });
            const data = await res.json();
            if (data.success) {
                setIsBookmarked(data.isBookmarked);
                showToast(data.isBookmarked ? 'Bookmarked for revision!' : 'Removed from bookmarks', 'success');
            }
        } catch (err) {
            console.error('[DailyPractice] Bookmark error:', err);
            showToast('Failed to update bookmark', 'error');
        } finally {
            setBookmarkLoading(false);
        }
    };

    const handleShare = () => {
        const text = activeTab === 'mcq'
            ? `🎯 Today's Question of the Day on Mahesh IES Academy: ${dailyData.daily_mcq?.title || ''}`
            : `📰 Today's Exam News & Current Affairs: ${dailyData.current_affairs?.title || ''}`;

        if (navigator.share) {
            navigator.share({
                title: 'Mahesh IES Academy Daily Practice',
                text,
                url: window.location.href
            }).catch(() => {});
        } else {
            navigator.clipboard.writeText(`${text}\n${window.location.href}`);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
            showToast('Link copied to clipboard!', 'success');
        }
    };

    const openBookmarksModal = async () => {
        setShowBookmarksModal(true);
        setBookmarksLoading(true);
        try {
            const instId = institute?.id || 10;
            const res = await fetch(`/api/daily-content/bookmark?memberId=${memberId || ''}&instituteId=${instId}`);
            if (res.ok) {
                const data = await res.json();
                setSavedBookmarks(data.bookmarks || []);
            }
        } catch (err) {
            console.error('Fetch bookmarks error:', err);
        } finally {
            setBookmarksLoading(false);
        }
    };

    // High-quality TTS Audio Player (/api/daily-content/audio) with speechSynthesis fallback
    const stopSpeech = () => {
        if (audioRef.current) {
            try {
                audioRef.current.pause();
                audioRef.current.currentTime = 0;
            } catch {}
            audioRef.current = null;
        }
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            window.speechSynthesis.cancel();
        }
        setIsPlaying(false);
        setAudioLoading(false);
        setActivePointIndex(-1);
    };

    const startSpeechFallback = () => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
            showToast('Audio reading not supported in this browser', 'error');
            setIsPlaying(false);
            return;
        }
        const points = dailyData.current_affairs?.content_data?.points || [];
        if (points.length === 0) return;

        window.speechSynthesis.cancel();
        setIsPlaying(true);

        const utterance = new SpeechSynthesisUtterance(points.join('. '));
        utterance.rate = playbackRate;
        utterance.pitch = 1.0;
        utterance.lang = 'en-IN';
        utterance.onend = () => {
            setIsPlaying(false);
            setActivePointIndex(-1);
        };
        utterance.onerror = () => {
            setIsPlaying(false);
            setActivePointIndex(-1);
        };
        window.speechSynthesis.speak(utterance);
    };

    const togglePlayNews = async () => {
        const caItem = dailyData.current_affairs;
        if (!caItem) return;

        if (isPlaying) {
            stopSpeech();
            return;
        }

        const audioUrl = `/api/daily-content/audio?id=${caItem.id}`;
        setAudioLoading(true);
        try {
            const audio = new Audio(audioUrl);
            audio.playbackRate = playbackRate;
            audioRef.current = audio;

            audio.onended = () => {
                setIsPlaying(false);
                setActivePointIndex(-1);
            };
            audio.onerror = () => {
                audioRef.current = null;
                setAudioLoading(false);
                startSpeechFallback();
            };

            await audio.play();
            setAudioLoading(false);
            setIsPlaying(true);
        } catch {
            audioRef.current = null;
            setAudioLoading(false);
            startSpeechFallback();
        }
    };

    const cyclePlaybackRate = () => {
        const rates = [1.0, 1.25, 1.5];
        const nextRate = rates[(rates.indexOf(playbackRate) + 1) % rates.length];
        setPlaybackRate(nextRate);
        if (audioRef.current) {
            audioRef.current.playbackRate = nextRate;
        } else if (isPlaying) {
            stopSpeech();
            setTimeout(togglePlayNews, 100);
        }
    };

    const mcq = dailyData.daily_mcq;
    const ca = dailyData.current_affairs;
    const options = mcq?.content_data?.options || [];
    const correctLabel = (mcq?.content_data?.answer || options.find(o => o.is_correct)?.label || 'A').toUpperCase();
    const peerAccuracy = peerStats?.correctPercentage ?? 72;

    return (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden mb-8 transition-all hover:shadow-md">
            {/* Header: Segment Toggle + Date Selector + Streak + Actions */}
            <div className="p-4 sm:p-6 border-b border-slate-100 bg-gradient-to-r from-slate-50/80 via-white to-blue-50/30">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    {/* Left: Tab Switcher & Title */}
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <div className="bg-slate-100/90 p-1 rounded-2xl flex items-center border border-slate-200/80 shrink-0">
                            <button
                                onClick={() => setActiveTab('mcq')}
                                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                                    activeTab === 'mcq'
                                        ? 'bg-white text-blue-700 shadow-sm'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                <HelpCircle size={16} className={activeTab === 'mcq' ? 'text-blue-600 shrink-0' : 'text-slate-400 shrink-0'} />
                                <span>Daily MCQ</span>
                                <span className="bg-blue-100 text-blue-700 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full">New</span>
                            </button>
                            <button
                                onClick={() => setActiveTab('news')}
                                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                                    activeTab === 'news'
                                        ? 'bg-white text-emerald-700 shadow-sm'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                <Newspaper size={16} className={activeTab === 'news' ? 'text-emerald-600 shrink-0' : 'text-slate-400 shrink-0'} />
                                <span>Daily News</span>
                                <span className="bg-emerald-100 text-emerald-700 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full">CA</span>
                            </button>
                        </div>

                        {/* Streak Pill */}
                        <div className="hidden sm:flex items-center gap-1.5 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 text-amber-800 px-3 py-2 rounded-xl text-xs font-black shadow-xs whitespace-nowrap shrink-0">
                            <Flame size={15} className="text-orange-500 fill-orange-500 animate-pulse shrink-0" />
                            <span>{streak.current > 0 ? `${streak.current} Days Streak` : '1 Day Streak'}</span>
                        </div>

                        {/* Saved Notes / Revision Notebook Button */}
                        <button
                            type="button"
                            onClick={openBookmarksModal}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100 text-amber-800 text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                            title="Open My Revision Notebook (Saved Bookmarks)"
                        >
                            <BookOpen size={14} className="text-amber-600 shrink-0" />
                            <span className="hidden md:inline">Saved Notes</span>
                        </button>
                    </div>

                    {/* Right: Past 7 Days Selector & Actions */}
                    <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-hide">
                        <div className="flex items-center gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-200/70">
                            {past7Days.map((item) => {
                                const isSelected = selectedDate === item.date;
                                return (
                                    <button
                                        key={item.date}
                                        onClick={() => setSelectedDate(item.date)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 whitespace-nowrap ${
                                            isSelected
                                                ? 'bg-blue-600 text-white shadow-xs'
                                                : 'text-slate-600 hover:bg-slate-200/60'
                                        }`}
                                    >
                                        <Calendar size={12} className={isSelected ? 'text-white' : 'text-slate-400'} />
                                        <span>{item.label}</span>
                                    </button>
                                );
                            })}
                        </div>

                        <button
                            onClick={handleToggleBookmark}
                            disabled={bookmarkLoading}
                            title="Bookmark this question/news"
                            className={`p-2 rounded-xl border transition-all ${
                                isBookmarked
                                    ? 'bg-blue-50 border-blue-200 text-blue-600'
                                    : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                            }`}
                        >
                            {isBookmarked ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
                        </button>

                        <button
                            onClick={handleShare}
                            title="Share"
                            className="p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 transition-all"
                        >
                            {copied ? <Check size={18} className="text-emerald-600" /> : <Share2 size={18} />}
                        </button>
                    </div>
                </div>
            </div>

            {/* Content Area */}
            <div className="p-4 sm:p-6 lg:p-8">
                {loading ? (
                    <div className="py-12 flex flex-col items-center justify-center text-slate-400">
                        <Loader2 className="w-8 h-8 animate-spin text-blue-600 mb-3" />
                        <p className="text-sm font-semibold">Loading {activeTab === 'mcq' ? 'Question of the Day' : 'Daily News'}...</p>
                    </div>
                ) : activeTab === 'mcq' ? (
                    /* TAB 1: DAILY MCQ */
                    mcq ? (
                        <div className="space-y-6">
                            {/* Subject & Difficulty Bar */}
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-2">
                                    <span className="bg-blue-50 text-blue-700 text-xs font-bold px-3 py-1 rounded-lg border border-blue-100 flex items-center gap-1.5">
                                        <Award size={13} className="text-blue-600" />
                                        {mcq.content_data?.subject_name || 'General Studies'}
                                    </span>
                                    <span className="text-xs font-medium text-slate-400">
                                        Published on {new Date(selectedDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                                    </span>
                                </div>

                                {isAnswered && (
                                    <div className="flex items-center gap-2 bg-emerald-50 text-emerald-800 px-3 py-1 rounded-xl border border-emerald-200 text-xs font-bold">
                                        <TrendingUp size={14} className="text-emerald-600" />
                                        <span>{peerAccuracy}% Students Answered Correctly</span>
                                    </div>
                                )}
                            </div>

                            {/* Question Box */}
                            <div className="bg-slate-50/70 p-5 sm:p-6 rounded-2xl border border-slate-200/80">
                                <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-relaxed">
                                    <MathText formatQuestion={true}>
                                        {mcq.content_data?.question_text || mcq.title}
                                    </MathText>
                                </h3>
                            </div>

                            {/* Options Grid */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                {options.map((opt) => {
                                    const label = (opt.label || '').toUpperCase();
                                    const isCorrect = label === correctLabel;
                                    const isSelected = selectedOption === label;
                                    const optionPercentage = peerStats?.optionCounts?.[label]
                                        ? Math.round((peerStats.optionCounts[label] / (peerStats.totalResponses || 1)) * 100)
                                        : null;

                                    let cardStyle = 'border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50/20 text-slate-800';
                                    let badgeStyle = 'bg-slate-100 text-slate-700 border-slate-200';

                                    if (isAnswered) {
                                        if (isCorrect) {
                                            cardStyle = 'border-emerald-500 bg-emerald-50/70 text-emerald-950 ring-2 ring-emerald-500/20';
                                            badgeStyle = 'bg-emerald-600 text-white border-emerald-600';
                                        } else if (isSelected && !isCorrect) {
                                            cardStyle = 'border-rose-500 bg-rose-50/70 text-rose-950 ring-2 ring-rose-500/20';
                                            badgeStyle = 'bg-rose-600 text-white border-rose-600';
                                        } else {
                                            cardStyle = 'border-slate-200 bg-slate-50/40 text-slate-500 opacity-70';
                                            badgeStyle = 'bg-slate-100 text-slate-400 border-slate-200';
                                        }
                                    }

                                    return (
                                        <button
                                            key={opt.id || opt.label}
                                            onClick={() => handleSelectOption(label)}
                                            disabled={isAnswered || submitting}
                                            className={`relative p-4 rounded-2xl border-2 transition-all flex items-start gap-3.5 text-left group ${cardStyle}`}
                                        >
                                            {/* Option Circle Badge */}
                                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-sm shrink-0 border transition-all ${badgeStyle}`}>
                                                {isAnswered && isCorrect ? (
                                                    <CheckCircle2 size={18} className="text-white" />
                                                ) : isAnswered && isSelected && !isCorrect ? (
                                                    <XCircle size={18} className="text-white" />
                                                ) : (
                                                    label
                                                )}
                                            </div>

                                            {/* Option Text */}
                                            <div className="flex-1 min-w-0 pt-0.5">
                                                <div className="font-semibold text-sm sm:text-base leading-snug">
                                                    <MathText>{opt.text || opt.raw_text}</MathText>
                                                </div>

                                                {/* Peer Distribution Bar when answered */}
                                                {isAnswered && optionPercentage !== null && (
                                                    <div className="mt-2.5">
                                                        <div className="flex justify-between items-center text-[11px] font-bold text-slate-500 mb-1">
                                                            <span>{optionPercentage}% chosen</span>
                                                        </div>
                                                        <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                                            <div
                                                                className={`h-full rounded-full transition-all duration-500 ${isCorrect ? 'bg-emerald-500' : 'bg-slate-400'}`}
                                                                style={{ width: `${optionPercentage}%` }}
                                                            />
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Explanation Reveal */}
                            {isAnswered && mcq.content_data?.explanation && (
                                <div className="p-5 sm:p-6 rounded-2xl bg-amber-50/80 border border-amber-200/90 text-amber-950 space-y-2 animate-in fade-in duration-300">
                                    <div className="flex items-center gap-2 text-amber-800 font-extrabold text-sm uppercase tracking-wide">
                                        <Sparkles size={16} className="text-amber-600" />
                                        <span>Official Explanation</span>
                                    </div>
                                    <div className="text-sm sm:text-base text-slate-800 leading-relaxed font-medium">
                                        <MathText>{mcq.content_data.explanation}</MathText>
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="py-12 text-center text-slate-400">
                            <HelpCircle size={40} className="mx-auto mb-3 text-slate-300" />
                            <p className="font-bold text-slate-600">No Question of the Day scheduled for {selectedDate}</p>
                            <p className="text-xs text-slate-400 mt-1">Check back tomorrow or select another date from the past 7 days above.</p>
                        </div>
                    )
                ) : (
                    /* TAB 2: DAILY NEWS / CURRENT AFFAIRS */
                    ca ? (
                        <div className="space-y-6">
                            {/* News Header & Audio Control Bar */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-emerald-50/60 border border-emerald-100">
                                <div>
                                    <h3 className="text-lg font-black text-emerald-950 flex items-center gap-2">
                                        <span>{ca.title || 'Daily Exam Current Affairs'}</span>
                                    </h3>
                                    <p className="text-xs font-semibold text-emerald-700 mt-0.5">
                                        Curated daily exam-oriented news and high-priority revision notes
                                    </p>
                                </div>

                                {/* Audio Listen Controls */}
                                <div className="flex items-center gap-2 self-start sm:self-center">
                                    <button
                                        onClick={togglePlayNews}
                                        disabled={audioLoading}
                                        className={`px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-2 transition-all shadow-sm cursor-pointer disabled:opacity-60 ${
                                            isPlaying
                                                ? 'bg-amber-600 text-white hover:bg-amber-700'
                                                : 'bg-emerald-600 text-white hover:bg-emerald-700'
                                        }`}
                                    >
                                        {audioLoading ? (
                                            <Loader2 size={15} className="animate-spin" />
                                        ) : isPlaying ? (
                                            <Pause size={15} />
                                        ) : (
                                            <Play size={15} className="fill-white" />
                                        )}
                                        <span>{audioLoading ? 'Loading Audio...' : isPlaying ? 'Pause Audio' : 'Listen to News'}</span>
                                    </button>

                                    {isPlaying && (
                                        <>
                                            <button
                                                onClick={cyclePlaybackRate}
                                                className="px-2.5 py-2 rounded-xl font-bold text-xs bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-50 transition-all"
                                                title="Change playback speed"
                                            >
                                                {playbackRate}x
                                            </button>
                                            <button
                                                onClick={stopSpeech}
                                                className="p-2 rounded-xl bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-50 transition-all"
                                                title="Stop audio"
                                            >
                                                <RotateCcw size={15} />
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>

                            {/* News Points List */}
                            <div className="space-y-4">
                                {(ca.content_data?.points || []).map((point, idx) => (
                                    <div
                                        key={idx}
                                        className="p-4 sm:p-5 rounded-2xl border border-slate-200/90 hover:border-emerald-300 hover:bg-emerald-50/10 transition-all flex items-start gap-3.5 bg-white shadow-2xs"
                                    >
                                        <div className="w-7 h-7 rounded-lg bg-emerald-100/80 text-emerald-800 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                                            {idx + 1}
                                        </div>
                                        <div className="flex-1 text-slate-800 text-sm sm:text-base leading-relaxed font-medium">
                                            <MathText>{point}</MathText>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Footer Note */}
                            {ca.content_data?.notes && (
                                <div className="text-xs text-slate-400 italic text-center pt-2">
                                    💡 {ca.content_data.notes}
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="py-12 text-center text-slate-400">
                            <Newspaper size={40} className="mx-auto mb-3 text-slate-300" />
                            <p className="font-bold text-slate-600">No Current Affairs published for {selectedDate}</p>
                            <p className="text-xs text-slate-400 mt-1">Select another date from the past 7 days above.</p>
                        </div>
                    )
                )}
            </div>

            {/* My Revision Notebook (Saved Bookmarks Modal) */}
            {showBookmarksModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
                    onClick={() => setShowBookmarksModal(false)}
                >
                    <div
                        className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-amber-50/60">
                            <div className="flex items-center gap-2.5">
                                <div className="p-2 rounded-lg bg-amber-100 text-amber-700">
                                    <Bookmark size={16} />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-slate-900">My Revision Notebook</h3>
                                    <p className="text-xs text-slate-500">Your bookmarked Daily MCQs &amp; Daily News</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowBookmarksModal(false)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="p-5 overflow-y-auto space-y-3">
                            {bookmarksLoading ? (
                                <div className="py-12 flex flex-col items-center justify-center text-slate-400">
                                    <Loader2 className="w-7 h-7 animate-spin text-amber-600 mb-2" />
                                    <p className="text-xs font-medium">Loading your bookmarks...</p>
                                </div>
                            ) : savedBookmarks.length === 0 ? (
                                <div className="py-12 text-center text-slate-400">
                                    <Bookmark size={32} className="mx-auto mb-2 text-slate-300" />
                                    <p className="text-sm font-semibold text-slate-600">No saved bookmarks yet</p>
                                    <p className="text-xs text-slate-400 mt-1">
                                        Click the bookmark icon on any Daily MCQ or Daily News card to save it here for quick revision.
                                    </p>
                                </div>
                            ) : (
                                savedBookmarks.map((item, idx) => {
                                    const isMcq = item.type === 'daily_mcq' || item.content_type === 'daily_mcq';
                                    const cd = item.content_data || {};
                                    return (
                                        <div
                                            key={item.bookmarkId || item.id || idx}
                                            className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span
                                                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                                        isMcq
                                                            ? 'bg-blue-100 text-blue-700'
                                                            : 'bg-emerald-100 text-emerald-700'
                                                    }`}
                                                >
                                                    {isMcq ? 'Daily MCQ' : 'Daily News'}
                                                </span>
                                                {item.publish_date && (
                                                    <span className="text-[11px] font-medium text-slate-400">
                                                        {item.publish_date}
                                                    </span>
                                                )}
                                            </div>
                                            {isMcq ? (
                                                <div className="space-y-1.5 text-sm text-slate-800">
                                                    <div className="font-semibold">
                                                        <MathText>{cd.question || item.title || ''}</MathText>
                                                    </div>
                                                    {cd.answer && (
                                                        <p className="text-xs font-bold text-emerald-700">
                                                            Answer: Option {cd.answer}
                                                        </p>
                                                    )}
                                                    {cd.explanation && (
                                                        <div className="text-xs text-slate-600 pt-1 border-t border-slate-200/70">
                                                            <MathText>{cd.explanation}</MathText>
                                                        </div>
                                                    )}
                                                </div>
                                            ) : (
                                                <div className="space-y-1 text-xs text-slate-700">
                                                    {(cd.points || []).map((pt, pIdx) => (
                                                        <p key={pIdx} className="leading-relaxed">
                                                            <span className="font-bold text-emerald-700 mr-1">{pIdx + 1}.</span>
                                                            {pt}
                                                        </p>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
