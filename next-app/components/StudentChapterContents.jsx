'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '../supabaseClient';
import { FileText, Video, File, ArrowLeft, PlayCircle, Play, Pause, Flag, Eye, ExternalLink, X, Plus, Minus, RotateCw, RotateCcw, Maximize, Minimize, CheckCircle, ChevronRight, ChevronLeft, Folder, BookOpen, Clock, Zap, SkipBack, SkipForward, Star, Sparkles, List } from 'lucide-react';
import PYQEbookletViewer from './PYQEbookletViewer';
import ENotesViewer from './ENotesViewer';
import MathText from './MathText';
import { pdfjs, Document, Page } from 'react-pdf';
import { useAuth } from '../context/AuthContext';
import { setPresenceDetail, clearPresenceDetail } from '../lib/presenceClient';

// Configure PDF worker
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@4.8.69/build/pdf.worker.min.mjs`;

const SLIDES_CLIENT_CACHE = new Map();

const StudentChapterContents = ({ courseId, chapterId }) => {
    const router = useRouter();
    const searchParams = useSearchParams();
    const targetContentId = searchParams?.get('contentId');
    const { user } = useAuth();
    const [contents, setContents] = useState([]);
    const [subChapters, setSubChapters] = useState([]);
    const [parentChapter, setParentChapter] = useState(null);
    const [examAttempts, setExamAttempts] = useState({});
    const [loading, setLoading] = useState(true);
    const [chapter, setChapter] = useState(null);
    const [videoViewerUrl, setVideoViewerUrl] = useState(null);
    const [activeVideoContent, setActiveVideoContent] = useState(null);
    const [videoPlaybackRate, setVideoPlaybackRate] = useState(1);
    const [videoCurrentTime, setVideoCurrentTime] = useState(0);
    const videoElRef = React.useRef(null);
    const [pdfViewerContent, setPdfViewerContent] = useState(null);
    const [activeEbookletContent, setActiveEbookletContent] = useState(null);
    const [activeENotesContent, setActiveENotesContent] = useState(null);
    const [memberId, setMemberId] = useState(null);
    const [completedIds, setCompletedIds] = useState({});
    const [togglingCompleteId, setTogglingCompleteId] = useState(null);
    const [numPages, setNumPages] = useState(null);

    const formatDuration = (sec) => {
        const s = Number(sec || 0);
        if (!s || s <= 0) return null;
        const hrs = Math.floor(s / 3600);
        const mins = Math.round((s % 3600) / 60);
        if (hrs > 0) return `${hrs}h ${mins}m`;
        return `${Math.max(1, mins)} min`;
    };

    const videoContents = contents.filter((c) => c.type === 'video' && (c.url || c.url === ''));
    const activeVideoIdx = activeVideoContent ? videoContents.findIndex((c) => c.id === activeVideoContent.id) : -1;

    const [remoteVideoSlides, setRemoteVideoSlides] = useState([]);
    const [remoteSlideMeta, setRemoteSlideMeta] = useState(null);
    const [videoMode, setVideoMode] = useState('video'); // 'video' | 'slides'
    const [slidesReady, setSlidesReady] = useState(false);
    const [slideIndex, setSlideIndex] = useState(0);
    const [slidePlaying, setSlidePlaying] = useState(false);
    const [slideAutoAdvance, setSlideAutoAdvance] = useState(true);
    const [slideZoom, setSlideZoom] = useState(1);
    const [slideFitScale, setSlideFitScale] = useState(1);
    const [slideFullscreen, setSlideFullscreen] = useState(false);
    const [slideSeekHud, setSlideSeekHud] = useState('');
    const [showSlideCaptions, setShowSlideCaptions] = useState(false);
    const [pendingSlideOffset, setPendingSlideOffset] = useState(0);
    const [slideBookmarks, setSlideBookmarks] = useState([]);
    const [showSlideDrawer, setShowSlideDrawer] = useState(false);
    const [slideDrawerFilter, setSlideDrawerFilter] = useState('all'); // 'all' | 'saved'
    const [slideLectureCompleted, setSlideLectureCompleted] = useState(false);
    const [showSlideAiModal, setShowSlideAiModal] = useState(false);
    const [slideAiPrompt, setSlideAiPrompt] = useState('Explain this slide simply with 1 exam tip.');
    const [slideAiReply, setSlideAiReply] = useState('');
    const [slideAiLoading, setSlideAiLoading] = useState(false);
    const slideBoxRef = React.useRef(null);
    const slideStageRef = React.useRef(null);
    const slideCardRef = React.useRef(null);
    const slideAudioRef = React.useRef(null);
    const slideSeekHudTimerRef = React.useRef(null);
    const slideClickTimerRef = React.useRef(null);
    const slidePanRef = React.useRef({ active: false, moved: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 });
    const slidePendingScrollRef = React.useRef(null);
    const [showSlideReportModal, setShowSlideReportModal] = useState(false);
    const [slideReportType, setSlideReportType] = useState('audio_mismatch');
    const [slideReportComment, setSlideReportComment] = useState('');
    const [submittingSlideReport, setSubmittingSlideReport] = useState(false);
    const [slideReportFeedback, setSlideReportFeedback] = useState(null);

    const openVideoItem = (item) => {
        const hasVideoUrl = Boolean(item.url && String(item.url).trim() && item.url !== 'slides-only');
        const cacheKey = String(item.title || '').trim().toLowerCase();
        const cached = SLIDES_CLIENT_CACHE.get(cacheKey);
        const hasCachedSlides = Boolean(cached?.slides?.length > 1 && cached?.hasPerSlideAudio);
        setActiveVideoContent(item);
        setVideoViewerUrl(hasVideoUrl ? item.url : 'slides-only');
        setVideoPlaybackRate(1);
        setVideoCurrentTime(0);
        setRemoteVideoSlides(hasCachedSlides ? cached.slides : []);
        setRemoteSlideMeta(hasCachedSlides ? {
            sourceEnotesId: cached.sourceEnotesId || null,
            headingIndex: cached.headingIndex ?? 0,
            headingTitle: cached.headingTitle || item.title,
            hasPerSlideAudio: true,
        } : null);
        const initialSlidesMode = hasCachedSlides || !hasVideoUrl;
        setVideoMode(initialSlidesMode ? 'slides' : 'video');
        setSlidesReady(hasCachedSlides);
        setSlideIndex(0);
        setSlidePlaying(initialSlidesMode);
        setSlideFullscreen(initialSlidesMode);
        setSlideZoom(1);
        setSlideSeekHud('');
        setSlideLectureCompleted(false);
        setShowSlideDrawer(false);
        setShowSlideAiModal(false);
    };

    const closeVideoModal = () => {
        if (slideAudioRef.current) {
            slideAudioRef.current.pause();
        }
        if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
        }
        setVideoViewerUrl(null);
        setActiveVideoContent(null);
        setVideoCurrentTime(0);
        setRemoteVideoSlides([]);
        setRemoteSlideMeta(null);
        setVideoMode('video');
        setSlidePlaying(false);
        setSlideFullscreen(false);
        setSlideZoom(1);
        setSlideSeekHud('');
        setSlideLectureCompleted(false);
        setShowSlideDrawer(false);
        setShowSlideAiModal(false);
        setShowSlideReportModal(false);
    };

    // Load saved slide bookmarks for this lecture
    useEffect(() => {
        if (!activeVideoContent?.id) {
            setSlideBookmarks([]);
            return;
        }
        try {
            const raw = localStorage.getItem(`slide_bookmarks_${activeVideoContent.id}`);
            setSlideBookmarks(raw ? JSON.parse(raw) : []);
        } catch {
            setSlideBookmarks([]);
        }
    }, [activeVideoContent?.id]);

    const toggleSlideBookmark = (idx) => {
        if (!activeVideoContent?.id) return;
        setSlideBookmarks((prev) => {
            const next = prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx].sort((a, b) => a - b);
            try {
                localStorage.setItem(`slide_bookmarks_${activeVideoContent.id}`, JSON.stringify(next));
            } catch {}
            return next;
        });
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

    const askAiAboutCurrentSlide = async (customPrompt) => {
        const cur = activeVideoSlides[activeSlideIdx];
        if (!cur || slideAiLoading) return;
        if (slideAudioRef.current && !slideAudioRef.current.paused) slideAudioRef.current.pause();
        setSlidePlaying(false);
        setShowSlideAiModal(true);
        setSlideAiLoading(true);
        setSlideAiReply('');
        const q = (customPrompt || slideAiPrompt || 'Explain this slide simply with 1 exam tip.').trim();
        const ctx = `Slide ${activeSlideIdx + 1}: ${cur.title}\nPoints:\n${(cur.points || []).map((p, i) => `${i + 1}. ${p}`).join('\n')}`;
        try {
            const res = await fetch('/api/student/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    message: `From lecture "${activeVideoContent?.title || ''}", here is the slide I am watching:\n${ctx}\n\nStudent question: ${q}`,
                    courseId,
                }),
            });
            const data = await res.json();
            setSlideAiReply(data?.text || data?.reply || data?.message || data?.error || 'Could not get an answer right now.');
        } catch {
            setSlideAiReply('Network error while asking AI Mentor. Please try again.');
        } finally {
            setSlideAiLoading(false);
        }
    };

    useEffect(() => {
        if (!activeVideoContent?.title) {
            setRemoteVideoSlides([]);
            setRemoteSlideMeta(null);
            return;
        }
        const cacheKey = activeVideoContent.title.trim().toLowerCase();
        const cached = SLIDES_CLIENT_CACHE.get(cacheKey);
        if (cached && Array.isArray(cached.slides) && cached.slides.length > 0) {
            setRemoteVideoSlides(cached.slides);
            setRemoteSlideMeta({
                sourceEnotesId: cached.sourceEnotesId || null,
                headingIndex: cached.headingIndex ?? 0,
                headingTitle: cached.headingTitle || activeVideoContent.title,
                hasPerSlideAudio: Boolean(cached.hasPerSlideAudio),
            });
            if (cached.slides.length > 1 && cached.hasPerSlideAudio) {
                if (videoElRef.current) videoElRef.current.pause();
                setVideoMode('slides');
                setSlidePlaying(true);
                setSlideFullscreen(true);
            }
            return;
        }
        let cancelled = false;
        fetch(`/api/student/video/slides?title=${encodeURIComponent(activeVideoContent.title)}`)
            .then((r) => r.json())
            .then((data) => {
                if (!cancelled && data?.success && Array.isArray(data.slides)) {
                    SLIDES_CLIENT_CACHE.set(cacheKey, data);
                    setRemoteVideoSlides(data.slides);
                    setRemoteSlideMeta({
                        sourceEnotesId: data.sourceEnotesId || null,
                        headingIndex: data.headingIndex ?? 0,
                        headingTitle: data.headingTitle || activeVideoContent.title,
                        hasPerSlideAudio: Boolean(data.hasPerSlideAudio),
                    });
                    if (data.slides.length > 1 && data.hasPerSlideAudio) {
                        if (videoElRef.current) videoElRef.current.pause();
                        setVideoMode('slides');
                        setSlidePlaying(true);
                        setSlideFullscreen(true);
                    }
                    setSlidesReady(true);
                } else if (!cancelled) {
                    setSlidesReady(true);
                }
            })
            .catch(() => {
                if (!cancelled) setSlidesReady(true);
            });
        return () => { cancelled = true; };
    }, [activeVideoContent?.id, activeVideoContent?.title]);

    const activeVideoSlides = useMemo(() => {
        if (remoteVideoSlides.length > 1) return remoteVideoSlides;
        if (!activeVideoContent) return [];
        const enotesItems = contents.filter((c) => c.type === 'enotes' && c.url);
        if (enotesItems.length === 0) return [];
        const norm = (s) => String(s || '').replace(/^\d+\.\s*/, '').trim().toLowerCase();
        const vTitle = norm(activeVideoContent.title);
        const match =
            enotesItems.find((e) => norm(e.title) === vTitle) ||
            enotesItems.find((e) => vTitle && (norm(e.title).includes(vTitle) || vTitle.includes(norm(e.title)))) ||
            (enotesItems.length === 1 ? enotesItems[0] : null);
        if (!match) return [];
        try {
            const doc = typeof match.url === 'string' ? JSON.parse(match.url) : match.url;
            const groups = [
                ...(Array.isArray(doc?.headings) ? doc.headings : []),
                ...(Array.isArray(doc?.sections) ? doc.sections : []),
            ];
            const gMatch = groups.find((g) => norm(g?.heading || g?.title) === vTitle);
            const rawSlides = gMatch?.slides || (Array.isArray(doc?.slides) ? doc.slides : []);
            if (rawSlides.length <= 1) return [];
            let acc = 0;
            const mapped = rawSlides.map((s, idx) => {
                const dur = Number(s?.duration || 0);
                const item = {
                    index: idx,
                    title: s?.title || s?.heading || `Slide ${idx + 1}`,
                    startTime: acc,
                    duration: dur,
                };
                acc += dur > 0 ? dur : 0;
                return item;
            });
            return acc > 0 ? mapped : [];
        } catch {
            return [];
        }
    }, [remoteVideoSlides, activeVideoContent, contents]);

    const hasPerSlideAudio = useMemo(
        () => activeVideoSlides.some((s) => Boolean(s?.audioUrl)),
        [activeVideoSlides]
    );

    const activeSlideIdx = useMemo(() => {
        if (videoMode === 'slides') return Math.min(slideIndex, Math.max(0, activeVideoSlides.length - 1));
        if (activeVideoSlides.length === 0) return 0;
        let idx = 0;
        for (let i = 0; i < activeVideoSlides.length; i++) {
            if (videoCurrentTime + 0.35 >= activeVideoSlides[i].startTime) {
                idx = i;
            }
        }
        return idx;
    }, [videoMode, slideIndex, activeVideoSlides, videoCurrentTime]);

    // Preload next slide MP3 for gapless playback in Slide + Audio Mode
    useEffect(() => {
        if (videoMode !== 'slides' || activeVideoSlides.length === 0) return;
        const nextSlide = activeVideoSlides[activeSlideIdx + 1];
        if (nextSlide?.audioUrl && typeof Audio !== 'undefined') {
            const pre = new Audio();
            pre.preload = 'auto';
            pre.src = nextSlide.audioUrl;
        }
    }, [videoMode, activeSlideIdx, activeVideoSlides]);

    useEffect(() => {
        if (videoMode === 'slides' && slideAudioRef.current) {
            slideAudioRef.current.playbackRate = videoPlaybackRate;
        }
    }, [videoMode, videoPlaybackRate, activeSlideIdx]);

    useEffect(() => {
        if (videoMode !== 'slides') return;
        const measure = () => {
            const stage = slideStageRef.current;
            if (!stage) return;
            const availW = Math.max(200, stage.clientWidth);
            const availH = Math.max(120, stage.clientHeight);
            const scale = Math.min(availW / 1920, availH / 1080);
            setSlideFitScale(scale);
        };
        measure();
        const raf = requestAnimationFrame(measure);
        let ro = null;
        if (typeof ResizeObserver !== 'undefined' && slideStageRef.current) {
            ro = new ResizeObserver(measure);
            ro.observe(slideStageRef.current);
        }
        window.addEventListener('resize', measure);
        document.addEventListener('fullscreenchange', measure);
        return () => {
            cancelAnimationFrame(raf);
            if (ro) ro.disconnect();
            window.removeEventListener('resize', measure);
            document.removeEventListener('fullscreenchange', measure);
        };
    }, [videoMode, activeSlideIdx, activeVideoSlides.length]);

    const switchVideoMode = (nextMode) => {
        if (nextMode === videoMode) return;
        if (nextMode === 'slides') {
            const targetIdx = activeSlideIdx;
            if (videoElRef.current) videoElRef.current.pause();
            setSlideIndex(targetIdx);
            setVideoMode('slides');
            setSlidePlaying(true);
            setSlideFullscreen(true);
        } else {
            if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
            if (slideAudioRef.current) slideAudioRef.current.pause();
            setSlidePlaying(false);
            setSlideFullscreen(false);
            const targetStart = activeVideoSlides[activeSlideIdx]?.startTime || 0;
            setVideoMode('video');
            setTimeout(() => {
                if (videoElRef.current) {
                    videoElRef.current.currentTime = targetStart;
                    setVideoCurrentTime(targetStart);
                    videoElRef.current.play().catch(() => {});
                }
            }, 50);
        }
    };

    const fmtClock = (sec) => {
        const s = Math.max(0, Math.floor(Number(sec) || 0));
        const m = Math.floor(s / 60);
        const r = s % 60;
        return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    };

    const totalSlideLectureDur = useMemo(
        () => activeVideoSlides.reduce((sum, s) => sum + (Number(s?.duration) || 0), 0),
        [activeVideoSlides]
    );

    const seekToSlide = (idx, offsetSec = 0) => {
        const slide = activeVideoSlides[idx];
        if (!slide) return;
        const safeOffset = Math.max(0, Number(offsetSec) || 0);
        if (videoMode === 'slides') {
            setSlideIndex(idx);
            setPendingSlideOffset(safeOffset);
            setVideoCurrentTime((slide.startTime || 0) + safeOffset);
            setSlidePlaying(true);
            if (slideAudioRef.current && idx === activeSlideIdx) {
                slideAudioRef.current.currentTime = safeOffset;
                slideAudioRef.current.play().catch(() => {});
            }
            return;
        }
        if (!videoElRef.current) return;
        videoElRef.current.currentTime = (slide.startTime || 0) + safeOffset;
        setVideoCurrentTime((slide.startTime || 0) + safeOffset);
        if (videoElRef.current.paused) {
            videoElRef.current.play().catch(() => {});
        }
    };

    // #6 Auto-Resume: restore saved slide + second when switching to Slide Mode
    useEffect(() => {
        if (videoMode !== 'slides' || !activeVideoContent?.id || activeVideoSlides.length === 0) return;
        try {
            const raw = localStorage.getItem(`slide_resume_${activeVideoContent.id}`);
            if (raw) {
                const saved = JSON.parse(raw);
                if (typeof saved?.slideIndex === 'number' && saved.slideIndex >= 0 && saved.slideIndex < activeVideoSlides.length) {
                    setSlideIndex(saved.slideIndex);
                    setPendingSlideOffset(Number(saved.offsetSec || 0));
                }
            }
        } catch {}
    }, [videoMode, activeVideoContent?.id, activeVideoSlides.length]);

    // #3 Keyboard Shortcuts (Space, ArrowLeft/Right, F) in Slide Mode
    useEffect(() => {
        if (!videoViewerUrl || videoMode !== 'slides' || showSlideReportModal) return;
        const onKeyDown = (e) => {
            const tag = e.target?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            if (e.code === 'Space') {
                e.preventDefault();
                if (!slideAudioRef.current) return;
                if (slideAudioRef.current.paused) slideAudioRef.current.play().catch(() => {});
                else slideAudioRef.current.pause();
            } else if (e.code === 'ArrowLeft') {
                e.preventDefault();
                handleVideoSeek(-5);
            } else if (e.code === 'ArrowRight') {
                e.preventDefault();
                handleVideoSeek(5);
            } else if (e.key === 'f' || e.key === 'F') {
                e.preventDefault();
                if (document.fullscreenElement) {
                    document.exitFullscreen().catch(() => {});
                } else if (slideBoxRef.current?.requestFullscreen) {
                    slideBoxRef.current.requestFullscreen().catch(() => {});
                }
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [videoViewerUrl, videoMode, showSlideReportModal]);

    const handleVideoSpeed = (rate) => {
        setVideoPlaybackRate(rate);
        if (videoElRef.current) videoElRef.current.playbackRate = rate;
        if (slideAudioRef.current) slideAudioRef.current.playbackRate = rate;
    };

    const zoomSlideTo = (nextZ, clientX, clientY) => {
        const clamped = Math.max(1, Math.min(3, Number(nextZ.toFixed(3))));
        const stage = slideStageRef.current;
        if (stage && clamped > 1) {
            const sr = stage.getBoundingClientRect();
            const fx = typeof clientX === 'number' ? clientX - sr.left : sr.width / 2;
            const fy = typeof clientY === 'number' ? clientY - sr.top : sr.height / 2;
            const contentW = Math.max(1, Math.round(1920 * slideFitScale * slideZoom));
            const contentH = Math.max(1, Math.round(1080 * slideFitScale * slideZoom));
            const offsetLeft = slideZoom > 1 ? 0 : Math.max(0, (sr.width - contentW) / 2);
            const offsetTop = slideZoom > 1 ? 0 : Math.max(0, (sr.height - contentH) / 2);
            const normX = Math.max(0, Math.min(1, (stage.scrollLeft + fx - offsetLeft) / contentW));
            const normY = Math.max(0, Math.min(1, (stage.scrollTop + fy - offsetTop) / contentH));
            slidePendingScrollRef.current = { normX, normY, fx, fy, zoom: clamped };
        } else {
            slidePendingScrollRef.current = null;
        }
        setSlideZoom(clamped);
    };

    useEffect(() => {
        const stage = slideStageRef.current;
        const pending = slidePendingScrollRef.current;
        if (!stage) return;
        if (slideZoom <= 1) {
            stage.scrollLeft = 0;
            stage.scrollTop = 0;
            slidePendingScrollRef.current = null;
            return;
        }
        if (!pending) return;
        slidePendingScrollRef.current = null;
        requestAnimationFrame(() => {
            const newW = Math.round(1920 * slideFitScale * pending.zoom);
            const newH = Math.round(1080 * slideFitScale * pending.zoom);
            stage.scrollLeft = newW > stage.clientWidth ? Math.max(0, newW * pending.normX - pending.fx) : 0;
            stage.scrollTop = newH > stage.clientHeight ? Math.max(0, newH * pending.normY - pending.fy) : 0;
        });
    }, [slideZoom, slideFitScale]);

    const toggleSlideFullscreen = () => {
        if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
        } else if (slideBoxRef.current?.requestFullscreen) {
            slideBoxRef.current.requestFullscreen().catch(() => {});
        }
        if (slideAudioRef.current && slideAudioRef.current.paused) {
            slideAudioRef.current.play().catch(() => {});
        }
    };

    const handleVideoSeek = (delta) => {
        if (videoMode === 'slides' && slideAudioRef.current) {
            const dur = Number(slideAudioRef.current.duration) || 1e9;
            slideAudioRef.current.currentTime = Math.max(0, Math.min(dur, (slideAudioRef.current.currentTime || 0) + delta));
            setSlideSeekHud(delta < 0 ? `⏪ ${delta}s` : `⏩ +${delta}s`);
            if (slideSeekHudTimerRef.current) clearTimeout(slideSeekHudTimerRef.current);
            slideSeekHudTimerRef.current = setTimeout(() => setSlideSeekHud(''), 900);
            return;
        }
        if (videoElRef.current) {
            videoElRef.current.currentTime = Math.max(0, (videoElRef.current.currentTime || 0) + delta);
        }
    };

    const openSlideReportModal = () => {
        if (videoElRef.current && !videoElRef.current.paused) videoElRef.current.pause();
        if (slideAudioRef.current && !slideAudioRef.current.paused) slideAudioRef.current.pause();
        setSlidePlaying(false);
        setSlideReportType('audio_mismatch');
        setSlideReportComment('');
        setSlideReportFeedback(null);
        setShowSlideReportModal(true);
    };

    const submitSlideReport = async () => {
        const targetContentId = remoteSlideMeta?.sourceEnotesId || activeVideoContent?.id;
        if (!targetContentId || submittingSlideReport) return;
        setSubmittingSlideReport(true);
        setSlideReportFeedback(null);
        try {
            const currentSlide = activeVideoSlides[activeSlideIdx];
            const subheadingText = currentSlide
                ? `Slide ${activeSlideIdx + 1}: ${currentSlide.title}`
                : activeVideoContent?.title;
            const res = await fetch('/api/student/enotes/report', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contentId: targetContentId,
                    headingIndex: remoteSlideMeta?.headingIndex ?? 0,
                    headingTitle: remoteSlideMeta?.headingTitle || activeVideoContent?.title || 'Video Lecture',
                    subheading: subheadingText,
                    reportType: slideReportType,
                    comment: slideReportComment.trim() || null,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data?.success) {
                throw new Error(data?.error || 'Failed to submit report');
            }
            setSlideReportFeedback({ ok: true, text: 'Report submitted! Our team will fix this slide/audio.' });
            setTimeout(() => setShowSlideReportModal(false), 1200);
        } catch (err) {
            setSlideReportFeedback({ ok: false, text: err?.message || 'Could not submit report.' });
        } finally {
            setSubmittingSlideReport(false);
        }
    };

    useEffect(() => {
        if (!videoViewerUrl) return;
        const onKey = (e) => {
            if (e.key === 'Escape') closeVideoModal();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [videoViewerUrl]);
    // Viewer State
    const [scale, setScale] = useState(1.5); // Default to 1.5 safely, will adjust in effect
    const [rotation, setRotation] = useState(0);

    // Sync live presence detail with open media/eNotes/PDF viewer
    useEffect(() => {
        if (videoViewerUrl) {
            const matched = contents.find((c) => c.url === videoViewerUrl);
            setPresenceDetail({
                source: 'StudentChapterContents',
                activityType: 'video',
                courseId: Number(courseId) || undefined,
                chapterId: Number(chapterId) || undefined,
                chapterTitle: chapter?.name || undefined,
                contentId: matched?.id || undefined,
                contentTitle: matched?.title || 'Watching Video Lesson'
            });
        } else if (pdfViewerContent) {
            setPresenceDetail({
                source: 'StudentChapterContents',
                activityType: 'pdf',
                courseId: Number(courseId) || undefined,
                chapterId: Number(chapterId) || undefined,
                chapterTitle: chapter?.name || undefined,
                contentId: pdfViewerContent.id || undefined,
                contentTitle: pdfViewerContent.title || 'Reading PDF'
            });
        } else if (activeENotesContent || activeEbookletContent) {
            const activeItem = activeENotesContent || activeEbookletContent;
            setPresenceDetail({
                source: 'StudentChapterContents',
                activityType: 'enotes',
                courseId: Number(courseId) || undefined,
                chapterId: Number(chapterId) || undefined,
                chapterTitle: chapter?.name || undefined,
                contentId: activeItem?.id || undefined,
                contentTitle: activeItem?.title || 'Reading Notes'
            });
        } else if (courseId || chapterId) {
            setPresenceDetail({
                source: 'StudentChapterContents',
                activityType: 'course',
                courseId: Number(courseId) || undefined,
                chapterId: Number(chapterId) || undefined,
                chapterTitle: chapter?.name || undefined
            });
        }
        return () => clearPresenceDetail('StudentChapterContents');
    }, [courseId, chapterId, chapter?.name, contents, videoViewerUrl, pdfViewerContent, activeENotesContent, activeEbookletContent]);

    // Set initial scale based on device
    useEffect(() => {
        // Use 768px (iPad/Tablet portrait) as the cutoff for "Mobile" vs "Desktop" view
        if (window.innerWidth >= 768) {
            setScale(1.5); // 150% for Laptops/Desktops/Tablets
        } else {
            setScale(0.8); // 80% for Mobile to fit width better
        }
    }, []);

    useEffect(() => {
        const fetchContents = async () => {
            if (!chapterId) return;
            setLoading(true);

            try {
                // Fetch chapter details
                const { data: chapterData, error: chapterError } = await supabase
                    .from('chapters')
                    .select('id, name, course_id, parent_id')
                    .eq('id', chapterId)
                    .single();

                if (chapterError) throw chapterError;
                if (chapterData) {
                    setChapter(chapterData);

                    // If it has a parent_id, fetch parent chapter details for breadcrumbs
                    if (chapterData.parent_id) {
                        const { data: parentData } = await supabase
                            .from('chapters')
                            .select('id, name')
                            .eq('id', chapterData.parent_id)
                            .maybeSingle();
                        setParentChapter(parentData || null);
                    } else {
                        setParentChapter(null);
                    }
                }

                // Fetch sub-chapters of this chapter
                const { data: subChaptersData, error: subError } = await supabase
                    .from('chapters')
                    .select(`
                        id,
                        name,
                        icon,
                        order,
                        parent_id,
                        chapter_contents (count)
                    `)
                    .eq('parent_id', chapterId)
                    .order('order', { ascending: true });

                if (!subError && subChaptersData) {
                    setSubChapters(subChaptersData);
                } else {
                    setSubChapters([]);
                }

                // Fetch direct contents
                const { data: contentsData, error } = await supabase
                    .from('chapter_contents')
                    .select('*')
                    .eq('chapter_id', chapterId)
                    .order('order', { ascending: true });

                if (error) throw error;
                setContents(contentsData || []);
                if (targetContentId && contentsData?.length > 0) {
                    const matched = contentsData.find(c => String(c.id) === String(targetContentId));
                    if (matched) {
                        setTimeout(() => handleContentClick(matched), 150);
                    }
                }
            } catch (err) {
                console.error('Error fetching chapter details and contents:', err);
            } finally {
                setLoading(false);
            }
        };

        fetchContents();
    }, [chapterId]);

    // Fetch student's exam attempts
    useEffect(() => {
        if (!user?.email) return;

        const fetchAttempts = async () => {
            try {
                const { data: member } = await supabase.from('members').select('id').eq('email', user.email).maybeSingle();
                if (!member) return;
                setMemberId(member.id);

                // Fetch content completion progress for this course
                const { data: progressRows } = await supabase
                    .from('content_progress')
                    .select('content_id, completed')
                    .eq('member_id', member.id)
                    .eq('course_id', Number(courseId));

                if (progressRows) {
                    const map = {};
                    progressRows.forEach(row => {
                        if (row.completed) map[row.content_id] = true;
                    });
                    setCompletedIds(map);
                }

                const { data: attempts, error: attError } = await supabase
                    .from('exam_attempts')
                    .select('id, exam_id, score, total_marks, submitted_at, status')
                    .eq('member_id', member.id)
                    .not('submitted_at', 'is', null)
                    .order('submitted_at', { ascending: false });

                if (!attError && attempts) {
                    const map = {};
                    attempts.forEach(att => {
                        const eid = Number(att.exam_id);
                        if (!map[eid]) map[eid] = [];
                        map[eid].push(att);
                    });
                    setExamAttempts(map);
                }
            } catch (err) {
                console.error('Error fetching attempts in StudentChapterContents:', err);
            }
        };

        fetchAttempts();
    }, [user]);

    const toggleItemCompleted = async (item, forceComplete = null) => {
        if (!item?.id || !memberId || togglingCompleteId === item.id) return;
        const currentlyDone = Boolean(completedIds[item.id]);
        const nextDone = forceComplete !== null ? forceComplete : !currentlyDone;
        if (forceComplete !== null && currentlyDone === nextDone) return;

        setTogglingCompleteId(item.id);
        setCompletedIds(prev => ({ ...prev, [item.id]: nextDone }));

        try {
            const { error } = await supabase
                .from('content_progress')
                .upsert(
                    {
                        member_id: memberId,
                        course_id: Number(courseId),
                        chapter_id: Number(chapterId),
                        content_type: item.type || 'video',
                        content_id: item.id,
                        content_title: item.title || '',
                        completed: nextDone,
                        completion_percentage: nextDone ? 100 : 0,
                        completed_at: nextDone ? new Date().toISOString() : null,
                    },
                    { onConflict: 'member_id,content_id' }
                );

            if (error) {
                console.error('Error saving content progress:', error);
                setCompletedIds(prev => ({ ...prev, [item.id]: currentlyDone }));
            } else {
                await supabase.rpc('calculate_course_progress', {
                    p_member_id: memberId,
                    p_course_id: Number(courseId),
                });
            }
        } catch (err) {
            console.error('Error updating completion:', err);
            setCompletedIds(prev => ({ ...prev, [item.id]: currentlyDone }));
        } finally {
            setTogglingCompleteId(null);
        }
    };

    // Helper to determine secure default scale
    const getDefaultScale = () => {
        if (typeof window !== 'undefined' && window.innerWidth >= 768) {
            return 1.5; // 150% for Laptops/Desktops/Tablets
        }
        return 0.8; // 80% for Mobile
    };

    const handleContentClick = (content) => {
        if (content.type === 'video') {
            openVideoItem(content);
        } else if (content.type === 'enotes') {
            setActiveENotesContent(content);
        } else if (content.type === 'ebooklet') {
            setActiveEbookletContent(content);
        } else if (content.type === 'pdf' || (content.type === 'file' && content.url && content.url.toLowerCase().endsWith('.pdf'))) {
            setPdfViewerContent(content);
            setNumPages(null);
            setScale(getDefaultScale()); // Use smart default instead of hardcoded 1.0
            setRotation(0);
        } else if (content.type === 'file') {
            window.open(content.url, '_blank');
        } else if (content.type === 'exam') {
            if (content.exam_id) {
                router.push(`/student/exam/${content.exam_id}`);
            }
        }
    };

    const handleDocumentLoadSuccess = ({ numPages }) => {
        setNumPages(numPages);
    };

    const closePdfViewer = () => {
        setPdfViewerContent(null);
        setNumPages(null);
    };

    const changeScale = (delta) => {
        setScale(prevScale => {
            const newScale = prevScale + delta;
            return Math.min(Math.max(newScale, 0.5), 3.0);
        });
    };

    const rotate = () => {
        setRotation(prev => (prev + 90) % 360);
    };

    const getIcon = (type) => {
        switch (type) {
            case 'enotes': return <BookOpen size={20} className="text-indigo-600" />;
            case 'ebooklet': return <BookOpen size={20} className="text-purple-600" />;
            case 'video': return <Video size={20} className="text-indigo-500" />;
            case 'pdf': return <FileText size={20} className="text-red-500" />;
            case 'exam': return <FileText size={20} className="text-amber-500" />;
            default: return <File size={20} className="text-slate-400" />;
        }
    };

    const getTypeLabel = (type) => {
        switch (type) {
            case 'enotes': return 'Interactive eNotes';
            case 'ebooklet': return 'Topicwise PYQ E-Booklet';
            case 'video': return 'Video';
            case 'pdf': return 'PDF Document';
            case 'exam': return 'Quiz / Exam';
            default: return 'File';
        }
    };

    if (loading) {
        return (
            <div className="p-10 text-center text-slate-500">
                Loading content...
            </div>
        );
    }

    const hasSubChapters = subChapters.length > 0;
    const hasContents = contents.length > 0;

    const renderSlideReportModal = (isInsideSlideBox = false) => {
        if (!showSlideReportModal) return null;
        return (
            <div className={`${isInsideSlideBox ? 'absolute inset-0 z-50' : 'fixed inset-0 z-[120]'} bg-black/70 backdrop-blur-xs flex items-center justify-center p-4`}>
                <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
                    <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
                        <div className="flex items-center gap-2 min-w-0">
                            <Flag size={16} className="text-amber-400 shrink-0" />
                            <h3 className="text-sm font-bold m-0 truncate">Report Slide / Audio Issue</h3>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowSlideReportModal(false)}
                            className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white border-none cursor-pointer"
                        >
                            <X size={16} />
                        </button>
                    </div>
                    <div className="p-5 space-y-4 overflow-y-auto">
                        <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                            <div className="text-[11px] font-bold uppercase text-slate-400">Detected Slide</div>
                            <div className="text-xs font-semibold text-slate-800 mt-0.5 truncate">
                                {activeVideoSlides[activeSlideIdx]
                                    ? `Slide ${activeSlideIdx + 1}: ${activeVideoSlides[activeSlideIdx].title}`
                                    : activeVideoContent?.title}
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="block text-xs font-bold text-slate-700">Issue Type</label>
                            <div className="grid grid-cols-1 gap-1.5">
                                {[
                                    { id: 'audio_mismatch', label: 'Audio pronunciation / slide mismatch' },
                                    { id: 'audio_broken', label: 'Audio not playing / cut off / noisy' },
                                    { id: 'slide_visual_error', label: 'Slide text / diagram / formula error' },
                                    { id: 'factual_error', label: 'Factual / answer mistake' },
                                    { id: 'other', label: 'Other feedback' },
                                ].map((opt) => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => setSlideReportType(opt.id)}
                                        className={`text-left px-3 py-2 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                                            slideReportType === opt.id
                                                ? 'bg-indigo-50 border-indigo-500 text-indigo-800'
                                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="block text-xs font-bold text-slate-700">Details (optional)</label>
                            <textarea
                                rows={3}
                                value={slideReportComment}
                                onChange={(e) => setSlideReportComment(e.target.value)}
                                placeholder="Tell us which word or part had an issue..."
                                className="w-full rounded-xl border border-slate-200 p-2.5 text-xs text-slate-800 outline-none focus:border-indigo-500 resize-none"
                            />
                        </div>

                        {slideReportFeedback && (
                            <div className={`text-xs font-semibold px-3 py-2 rounded-lg ${slideReportFeedback.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                                {slideReportFeedback.text}
                            </div>
                        )}

                        <div className="flex justify-end gap-2 pt-1">
                            <button
                                type="button"
                                onClick={() => setShowSlideReportModal(false)}
                                className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-600 text-xs font-semibold cursor-pointer hover:bg-slate-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={submittingSlideReport}
                                onClick={submitSlideReport}
                                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold border-none cursor-pointer"
                            >
                                {submittingSlideReport ? 'Submitting...' : 'Submit Report'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="min-h-screen bg-slate-50 p-4 md:p-8">
            <div className="max-w-5xl mx-auto">
                {/* Header */}
                <div className="mb-8">
                    <button
                        onClick={() => {
                            if (parentChapter) {
                                router.push(`/student/course/${courseId}/chapter/${parentChapter.id}`);
                            } else {
                                router.push(`/student/course/${courseId}`);
                            }
                        }}
                        className="flex items-center gap-2 text-slate-500 hover:text-slate-900 transition-colors mb-4 text-sm font-medium"
                    >
                        <ArrowLeft size={16} /> Back to {parentChapter?.name ? parentChapter.name : 'Chapters'}
                    </button>
                    <div className="flex items-center gap-4">
                        <div className="p-3 bg-pink-50 rounded-xl text-pink-600 shadow-sm border border-pink-100">
                            {hasSubChapters ? <Folder size={28} /> : <FileText size={28} />}
                        </div>
                        <div>
                            <h1 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight">
                                {chapter?.name || 'Chapter Content'}
                            </h1>
                            <p className="text-slate-500 text-sm mt-1 font-medium">
                                {hasSubChapters && (
                                    <span>{subChapters.length} {subChapters.length === 1 ? 'Sub-chapter' : 'Sub-chapters'}</span>
                                )}
                                {hasSubChapters && hasContents && <span> • </span>}
                                {hasContents && (
                                    <span>{contents.length} {contents.length === 1 ? 'Content' : 'Contents'}</span>
                                )}
                                {!hasSubChapters && !hasContents && '0 Contents inside'}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Sub-chapters List */}
                {hasSubChapters && (
                    <div className="mb-8">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-2">
                            <Folder size={16} className="text-blue-500" /> Sub-chapters ({subChapters.length})
                        </h2>
                        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm divide-y divide-gray-100">
                            {subChapters.map((sub, index) => {
                                const directCount = sub.chapter_contents ? sub.chapter_contents[0]?.count || 0 : 0;
                                return (
                                    <div
                                        key={sub.id}
                                        onClick={() => router.push(`/student/course/${courseId}/chapter/${sub.id}`)}
                                        className="p-5 flex items-center gap-4 transition-all duration-200 hover:bg-slate-50 cursor-pointer group"
                                    >
                                        <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 font-semibold text-sm">
                                            {index + 1}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <h3 className="text-base font-semibold text-slate-900 group-hover:text-blue-600 transition-colors m-0 mb-1 truncate">
                                                {sub.name}
                                            </h3>
                                            <p className="text-xs text-slate-500 font-medium m-0 flex items-center gap-1.5">
                                                <FileText size={13} className="text-slate-400" />
                                                <span>{directCount} {directCount === 1 ? 'Content' : 'Contents'}</span>
                                            </p>
                                        </div>
                                        <ChevronRight size={20} className="text-slate-400 group-hover:text-blue-500 group-hover:translate-x-0.5 transition-all shrink-0" />
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Chapter Direct Contents List */}
                {hasContents && (
                    <div>
                        {hasSubChapters && (
                            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-2">
                                <FileText size={16} className="text-emerald-500" /> Contents ({contents.length})
                            </h2>
                        )}
                        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm divide-y divide-gray-100">
                            {contents.map((content) => {
                                const isExam = content.type === 'exam';
                                const hasExamId = isExam && content.exam_id;
                                const isLegacyUrl = content.url && content.url.includes('testpress.in');
                                const isDisabled = isExam && !hasExamId;

                                const examId = isExam ? Number(content.exam_id) : null;
                                const attempts = (isExam && examId && examAttempts[examId]) ? examAttempts[examId] : [];
                                const isAttempted = attempts.length > 0;
                                const isCompleted = !isExam && Boolean(completedIds[content.id]);
                                const latestAttempt = isAttempted ? attempts[0] : null;
                                const bestScore = isAttempted ? Math.max(...attempts.map(a => a.score ?? 0)) : null;
                                const totalMarks = isAttempted ? latestAttempt?.total_marks : null;
                                const percentage = (isAttempted && totalMarks) ? Math.round((bestScore / totalMarks) * 100) : null;

                                return (
                                    <div
                                        key={content.id}
                                        onClick={() => !isDisabled && handleContentClick(content)}
                                        className={`
                                            group p-5 flex items-center gap-4 transition-all duration-200
                                            ${isDisabled ? 'bg-slate-50 opacity-60 cursor-not-allowed' : (isAttempted || isCompleted) ? 'bg-[#fcfdfd] hover:bg-emerald-50/40 cursor-pointer' : 'hover:bg-slate-50 cursor-pointer'}
                                        `}
                                    >
                                        {/* Icon */}
                                        <div className={`
                                            w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border
                                            ${(isAttempted || isCompleted) ? 'bg-emerald-50 border-emerald-200 text-emerald-600' : isDisabled ? 'bg-gray-100 border-gray-200' : 'bg-gray-50 border-gray-100 group-hover:bg-white group-hover:shadow-sm'}
                                        `}>
                                            {(isAttempted || isCompleted) ? <CheckCircle size={22} className="text-emerald-600" /> : getIcon(content.type)}
                                        </div>

                                        {/* Content Info */}
                                        <div className="flex-1 min-w-0">
                                            <h3 className={`text-base font-semibold mb-1 truncate flex items-center gap-2 ${isDisabled ? 'text-slate-500' : 'text-slate-900 group-hover:text-blue-600 transition-colors'}`}>
                                                {content.title}
                                                {isLegacyUrl && (
                                                    <span className="text-[10px] uppercase font-bold bg-red-100 text-red-600 px-2 py-0.5 rounded-full tracking-wide">
                                                        Legacy
                                                    </span>
                                                )}
                                                {isDisabled && (
                                                    <span className="text-[10px] uppercase font-bold bg-gray-200 text-gray-500 px-2 py-0.5 rounded-full tracking-wide">
                                                        Unavailable
                                                    </span>
                                                )}
                                            </h3>
                                            <div className="flex items-center flex-wrap gap-2 text-xs font-medium">
                                                <span className="text-slate-500">{getTypeLabel(content.type)}</span>

                                                {isCompleted && (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                                                        <CheckCircle size={12} />
                                                        Completed
                                                    </span>
                                                )}

                                                {content.type === 'video' && formatDuration(content.duration) && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-semibold">
                                                        <Clock size={11} />
                                                        {formatDuration(content.duration)}
                                                    </span>
                                                )}

                                                {content.type === 'video' && /high-yield/i.test(content.title || '') && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-semibold">
                                                        <Zap size={11} />
                                                        High-Yield
                                                    </span>
                                                )}

                                                {content.type === 'video' && /master lecture/i.test(content.title || '') && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-semibold">
                                                        Master Lecture
                                                    </span>
                                                )}

                                                {isExam && isAttempted && (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                                                        <CheckCircle size={12} />
                                                        Attempted {attempts.length > 1 ? `(${attempts.length}x)` : ''} • Score: {bestScore}{totalMarks ? `/${totalMarks}` : ''} {percentage !== null ? `(${percentage}%)` : ''}
                                                    </span>
                                                )}

                                                {isExam && !isAttempted && !isDisabled && (
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200 text-[11px]">
                                                        Not Attempted
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        {/* Action Icon */}
                                        <div className="flex items-center gap-2 shrink-0">
                                            {!isExam && memberId && (
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        toggleItemCompleted(content);
                                                    }}
                                                    disabled={togglingCompleteId === content.id}
                                                    title={isCompleted ? 'Mark as Incomplete' : 'Mark as Completed'}
                                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors border cursor-pointer ${
                                                        isCompleted
                                                            ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                                                            : 'bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 border-slate-200 hover:border-emerald-200'
                                                    }`}
                                                >
                                                    <CheckCircle size={13} />
                                                    <span className="hidden sm:inline">{isCompleted ? 'Completed' : 'Mark Completed'}</span>
                                                </button>
                                            )}
                                            {isAttempted ? (
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        router.push(`/student/exam/${examId}/results?courseId=${courseId}`);
                                                    }}
                                                    className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                                                >
                                                    <Eye size={13} /> View Result
                                                </button>
                                            ) : (
                                                <div className={`
                                                    ${isDisabled ? 'text-slate-300' : 'text-slate-300 group-hover:text-blue-500 scale-90 group-hover:scale-100 transition-all'}
                                                `}>
                                                    {content.type === 'video' ? <PlayCircle size={24} /> : <ExternalLink size={20} />}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Empty State */}
                {!hasSubChapters && !hasContents && (
                    <div className="text-center py-16 bg-white rounded-2xl border-2 border-dashed border-gray-200">
                        <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4">
                            <File size={32} className="text-slate-300" />
                        </div>
                        <h3 className="text-lg font-semibold text-slate-700 mb-2">
                            No content yet
                        </h3>
                        <p className="text-slate-500 text-sm">
                            This chapter is currently empty.
                        </p>
                    </div>
                )}

                {/* Video Viewer Modal (Full-Viewport Theater Mode) */}
                {videoViewerUrl && (
                    <div className="fixed inset-0 bg-slate-950/95 z-[100] flex flex-col justify-between backdrop-blur-md animate-in fade-in duration-200">
                        {videoMode !== 'slides' && (
                        <div className="w-full px-4 md:px-6 py-3 bg-slate-900/90 border-b border-white/10 flex items-center justify-between gap-4 shrink-0">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0">
                                    <Video size={18} />
                                </div>
                                <div className="min-w-0">
                                    <h3 className="text-white text-sm md:text-base font-semibold truncate">
                                        {activeVideoContent?.title || 'Video Lesson'}
                                    </h3>
                                    {formatDuration(activeVideoContent?.duration) && (
                                        <p className="text-slate-400 text-xs">{formatDuration(activeVideoContent.duration)}</p>
                                    )}
                                </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                {hasPerSlideAudio && videoViewerUrl !== 'slides-only' && (
                                    <div className="flex items-center bg-white/10 rounded-lg p-0.5 border border-white/15">
                                        <button
                                            onClick={() => switchVideoMode('video')}
                                            className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors border-none ${
                                                videoMode === 'video' ? 'bg-indigo-600 text-white' : 'bg-transparent text-slate-300 hover:text-white'
                                            }`}
                                        >
                                            🎬 Video
                                        </button>
                                        <button
                                            onClick={() => switchVideoMode('slides')}
                                            className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors border-none ${
                                                videoMode === 'slides' ? 'bg-indigo-600 text-white' : 'bg-transparent text-slate-300 hover:text-white'
                                            }`}
                                        >
                                            📑 Slide + Audio
                                        </button>
                                    </div>
                                )}
                                {activeVideoSlides.length > 1 && videoMode !== 'slides' && (
                                    <button
                                        onClick={openSlideReportModal}
                                        className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/30 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                                        title="Report slide or audio issue"
                                    >
                                        <Flag size={14} />
                                        <span className="hidden sm:inline">Report Slide/Audio</span>
                                    </button>
                                )}
                                {memberId && (
                                    <button
                                        onClick={() => toggleItemCompleted(activeVideoContent)}
                                        disabled={togglingCompleteId === activeVideoContent.id}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border ${
                                            completedIds[activeVideoContent.id]
                                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500'
                                                : 'bg-white/10 hover:bg-emerald-600/80 text-white border-white/15'
                                        }`}
                                    >
                                        <CheckCircle size={15} />
                                        <span>{completedIds[activeVideoContent.id] ? 'Completed' : 'Mark as Completed'}</span>
                                    </button>
                                )}
                                <button
                                    onClick={closeVideoModal}
                                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-white/10"
                                >
                                    <X size={16} />
                                    <span>Close</span>
                                </button>
                            </div>
                        </div>
                        )}

                        <div className={`flex-1 min-h-0 w-full flex items-center justify-center ${videoMode === 'slides' ? 'p-0' : 'p-1 md:p-2'}`}>
                            <div className="w-full h-full flex items-center justify-center">
                                {videoMode === 'slides' && activeVideoSlides[activeSlideIdx] ? (
                                    <div ref={slideBoxRef} className="group w-full h-full bg-[#0f172a] overflow-hidden shadow-2xl flex flex-col relative rounded-none ring-0">
                                        {(() => {
                                            const curSlide = activeVideoSlides[activeSlideIdx];
                                            const secHeading = remoteSlideMeta?.headingTitle || activeVideoContent?.title || 'Lecture';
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
                                            const pct = Math.round(((activeSlideIdx + 1) / activeVideoSlides.length) * 100);
                                            const finalScale = slideFitScale * slideZoom;
                                            return (
                                                <>
                                                    {/* Locked 1920x1080 PNG-identical Stage */}
                                                    <div
                                                        ref={slideStageRef}
                                                        onCopy={(e) => e.preventDefault()}
                                                        onCut={(e) => e.preventDefault()}
                                                        onContextMenu={(e) => e.preventDefault()}
                                                        onDragStart={(e) => e.preventDefault()}
                                                        onWheel={(e) => {
                                                            if (e.ctrlKey || e.metaKey) {
                                                                e.preventDefault();
                                                                const nextZ = Math.abs(e.deltaY) >= 40
                                                                    ? slideZoom + (e.deltaY < 0 ? 0.25 : -0.25)
                                                                    : slideZoom * Math.exp(-e.deltaY * 0.004);
                                                                zoomSlideTo(nextZ, e.clientX, e.clientY);
                                                            }
                                                        }}
                                                        onDoubleClick={(e) => {
                                                            if (slideClickTimerRef.current) {
                                                                clearTimeout(slideClickTimerRef.current);
                                                                slideClickTimerRef.current = null;
                                                            }
                                                            const rect = e.currentTarget.getBoundingClientRect();
                                                            const ratio = (e.clientX - rect.left) / Math.max(1, rect.width);
                                                            if (ratio < 0.35) handleVideoSeek(-10);
                                                            else if (ratio > 0.65) handleVideoSeek(10);
                                                        }}
                                                        onClick={(e) => {
                                                            if (slidePanRef.current.moved) {
                                                                slidePanRef.current.moved = false;
                                                                return;
                                                            }
                                                            if (showSlideDrawer) {
                                                                setShowSlideDrawer(false);
                                                                return;
                                                            }
                                                            const toggleAudio = () => {
                                                                const el = slideAudioRef.current;
                                                                if (!el) return;
                                                                if (el.paused) {
                                                                    el.play().catch(() => {});
                                                                    setSlideSeekHud('▶ Playing');
                                                                } else {
                                                                    el.pause();
                                                                    setSlideSeekHud('⏸ Paused');
                                                                }
                                                                if (slideSeekHudTimerRef.current) clearTimeout(slideSeekHudTimerRef.current);
                                                                slideSeekHudTimerRef.current = setTimeout(() => setSlideSeekHud(''), 800);
                                                            };
                                                            const rect = e.currentTarget.getBoundingClientRect();
                                                            const ratio = (e.clientX - rect.left) / Math.max(1, rect.width);
                                                            if (ratio < 0.35 || ratio > 0.65) {
                                                                if (slideClickTimerRef.current) clearTimeout(slideClickTimerRef.current);
                                                                slideClickTimerRef.current = setTimeout(() => {
                                                                    slideClickTimerRef.current = null;
                                                                    toggleAudio();
                                                                }, 220);
                                                            } else {
                                                                toggleAudio();
                                                            }
                                                        }}
                                                        onMouseDown={(e) => {
                                                            if (slideZoom <= 1 || e.button !== 0) return;
                                                            const st = slideStageRef.current;
                                                            if (!st) return;
                                                            slidePanRef.current = {
                                                                active: true,
                                                                moved: false,
                                                                startX: e.clientX,
                                                                startY: e.clientY,
                                                                scrollLeft: st.scrollLeft,
                                                                scrollTop: st.scrollTop,
                                                            };
                                                        }}
                                                        onMouseMove={(e) => {
                                                            if (!slidePanRef.current.active || !slideStageRef.current) return;
                                                            const dx = e.clientX - slidePanRef.current.startX;
                                                            const dy = e.clientY - slidePanRef.current.startY;
                                                            if (Math.abs(dx) > 5 || Math.abs(dy) > 5) slidePanRef.current.moved = true;
                                                            slideStageRef.current.scrollLeft = slidePanRef.current.scrollLeft - dx;
                                                            slideStageRef.current.scrollTop = slidePanRef.current.scrollTop - dy;
                                                        }}
                                                        onMouseUp={() => { slidePanRef.current.active = false; }}
                                                        onMouseLeave={() => { slidePanRef.current.active = false; }}
                                                        style={{ userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
                                                        className={`flex-1 min-h-0 bg-[#040814] select-none flex ${slideZoom > 1 ? 'overflow-auto items-start justify-start cursor-grab active:cursor-grabbing' : 'overflow-hidden items-center justify-center'}`}
                                                    >
                                                        <div
                                                            style={{
                                                                width: Math.round(1920 * finalScale),
                                                                height: Math.round(1080 * finalScale),
                                                                position: 'relative',
                                                                flexShrink: 0,
                                                            }}
                                                        >
                                                            <div
                                                                ref={slideCardRef}
                                                                style={{
                                                                    width: 1920,
                                                                    height: 1080,
                                                                    transform: `scale(${finalScale})`,
                                                                    transformOrigin: 'top left',
                                                                    background: '#0f172a',
                                                                    display: 'flex',
                                                                    flexDirection: 'column',
                                                                    overflow: 'hidden',
                                                                }}
                                                            >
                                                                {/* Topbar (54px) */}
                                                                <div style={{ height: 54, background: '#0f172a', color: '#f8fafc', padding: '0 34px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, fontSize: 17, fontWeight: 700, flexShrink: 0 }}>
                                                                    <div style={{ color: '#facc15', letterSpacing: 0.4, minWidth: 0, flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                        MAHESH IES ACADEMY • <span style={{ color: '#ffffff' }}>{secHeading}</span>
                                                                    </div>
                                                                    <div style={{ background: '#f59e0b', color: '#0f172a', padding: '6px 18px', borderRadius: 999, fontSize: 15, fontWeight: 800, whiteSpace: 'nowrap', flexShrink: 0 }}>
                                                                        Slide {activeSlideIdx + 1} / {activeVideoSlides.length}
                                                                    </div>
                                                                </div>

                                                                {/* Slate Stage + White Card */}
                                                                <div style={{ flex: 1, background: '#cbd5e1', padding: '18px 26px 14px', display: 'flex', minHeight: 0 }}>
                                                                    <div style={{ flex: 1, background: '#ffffff', borderRadius: 20, borderLeft: '10px solid #991b1b', padding: '34px 54px 24px', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 10px 30px rgba(15,23,42,0.18)' }}>
                                                                        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14, flexShrink: 0 }}>
                                                                            <div style={{ background: '#fde68a', border: '1.5px solid #f59e0b', color: '#451a03', padding: '5px 14px', borderRadius: 8, fontSize: 15, fontWeight: 800, maxWidth: 680, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                                {secHeading}
                                                                            </div>
                                                                            <div style={{ color: '#64748b', fontSize: 16, fontWeight: 800, letterSpacing: 0.6 }}>
                                                                                SLIDE {activeSlideIdx + 1} / {activeVideoSlides.length}
                                                                            </div>
                                                                            {curSlide.badge ? (
                                                                                <div style={{ background: '#dbeafe', color: '#1d4ed8', padding: '5px 14px', borderRadius: 8, fontSize: 15, fontWeight: 800 }}>
                                                                                    {curSlide.badge}
                                                                                </div>
                                                                            ) : null}
                                                                        </div>

                                                                        <h2 style={{ fontSize: titleSize, lineHeight: 1.22, color: '#991b1b', fontWeight: 900, margin: '0 0 10px 0', flexShrink: 0 }}>
                                                                            <MathText>{curSlide.title}</MathText>
                                                                        </h2>
                                                                        {curSlide.subtitle ? (
                                                                            <div style={{ fontSize: 22, color: '#475569', marginBottom: 18, fontWeight: 500, flexShrink: 0 }}>
                                                                                <MathText>{curSlide.subtitle}</MathText>
                                                                            </div>
                                                                        ) : null}

                                                                        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: hasImg ? '7fr 5fr' : '1fr', gap: 26, alignItems: 'start', minHeight: 0, overflow: 'hidden' }}>
                                                                            {pts.length > 0 && (
                                                                                <div style={{ background: '#fecdd3', border: '2px solid #fb7185', borderRadius: 18, padding: `${cardPad}px 28px`, display: 'flex', flexDirection: 'column', gap }}>
                                                                                    {pts.map((pt, pIdx) => (
                                                                                        <div key={pIdx} style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
                                                                                            <span style={{ width: 36, height: 36, borderRadius: '50%', background: '#991b1b', color: '#ffffff', fontSize: 18, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 2 }}>
                                                                                                {pIdx + 1}
                                                                                            </span>
                                                                                            <div style={{ fontSize: ptSize, lineHeight: 1.42, color: '#0f172a', fontWeight: 500, flex: 1, minWidth: 0 }}>
                                                                                                <MathText>{String(pt).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</MathText>
                                                                                            </div>
                                                                                        </div>
                                                                                    ))}
                                                                                </div>
                                                                            )}
                                                                            {hasImg && (
                                                                                <div style={{ background: '#ffffff', border: '2px solid #e2e8f0', borderRadius: 16, padding: 10, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', maxHeight: '100%' }}>
                                                                                    <img
                                                                                        src={curSlide.imageUrl}
                                                                                        alt={curSlide.title}
                                                                                        style={{ maxWidth: '100%', maxHeight: 600, objectFit: 'contain', borderRadius: 10 }}
                                                                                    />
                                                                                </div>
                                                                            )}
                                                                        </div>

                                                                        <div style={{ height: 7, background: '#e2e8f0', borderRadius: 99, overflow: 'hidden', marginTop: 16, flexShrink: 0 }}>
                                                                            <div style={{ height: '100%', width: `${pct}%`, background: 'linear-gradient(90deg, #991b1b, #f59e0b)' }} />
                                                                        </div>
                                                                    </div>
                                                                </div>

                                                                {/* Footer (36px) */}
                                                                <div style={{ height: 36, background: '#0f172a', color: '#cbd5e1', padding: '0 34px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 14, fontWeight: 600, flexShrink: 0 }}>
                                                                    <div>Mahesh IES Academy • Digital Classroom</div>
                                                                    <div>{pct}% Complete</div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* #3 Double-click / Keyboard Seek HUD */}
                                                    {slideSeekHud && (
                                                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 px-4 py-2 rounded-full bg-slate-950/85 border border-white/20 text-white text-sm font-extrabold shadow-xl pointer-events-none">
                                                            {slideSeekHud}
                                                        </div>
                                                    )}

                                                    {/* #4 Overlay Prev / Next Slide Arrows */}
                                                    {activeSlideIdx > 0 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => seekToSlide(activeSlideIdx - 1)}
                                                            className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-slate-950/75 hover:bg-indigo-600 text-white border border-white/20 flex items-center justify-center cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity"
                                                            title="Previous Slide"
                                                        >
                                                            <ChevronLeft size={20} />
                                                        </button>
                                                    )}
                                                    {activeSlideIdx < activeVideoSlides.length - 1 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => seekToSlide(activeSlideIdx + 1)}
                                                            className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-slate-950/75 hover:bg-indigo-600 text-white border border-white/20 flex items-center justify-center cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity"
                                                            title="Next Slide"
                                                        >
                                                            <ChevronRight size={20} />
                                                        </button>
                                                    )}

                                                    {/* #5 Live Subtitles (CC) — exact word-by-word highlight when captionWords exist, else sentence-synced */}
                                                    {showSlideCaptions && (curSlide.captionWords?.length > 0 || curSlide.speakerNotes) && (() => {
                                                        const elapsed = Math.max(0, videoCurrentTime - (curSlide.startTime || 0));
                                                        const words = curSlide.captionWords;
                                                        if (Array.isArray(words) && words.length > 0) {
                                                            let activeWordIdx = 0;
                                                            for (let wi = 0; wi < words.length; wi++) {
                                                                if (elapsed + 0.06 >= words[wi].s) activeWordIdx = wi;
                                                                else break;
                                                            }
                                                            const winStart = Math.floor(activeWordIdx / 14) * 14;
                                                            const winWords = words.slice(winStart, winStart + 14);
                                                            return (
                                                                <div
                                                                    onCopy={(e) => e.preventDefault()}
                                                                    onContextMenu={(e) => e.preventDefault()}
                                                                    className="absolute bottom-14 left-1/2 -translate-x-1/2 z-20 w-[92%] max-w-6xl px-5 py-2.5 rounded-xl bg-slate-950/90 text-sm md:text-base font-medium text-center leading-relaxed border border-white/15 shadow-lg select-none"
                                                                >
                                                                    {winWords.map((item, i) => {
                                                                        const absIdx = winStart + i;
                                                                        const isActive = absIdx === activeWordIdx;
                                                                        const isPast = absIdx < activeWordIdx;
                                                                        return (
                                                                            <span
                                                                                key={absIdx}
                                                                                className={`inline-block mr-1 px-1 py-0.5 rounded font-semibold transition-colors duration-100 ${isActive ? 'bg-amber-400 text-slate-950' : isPast ? 'bg-transparent text-white' : 'bg-transparent text-slate-300'}`}
                                                                            >
                                                                                {item.w}
                                                                            </span>
                                                                        );
                                                                    })}
                                                                </div>
                                                            );
                                                        }
                                                        const sents = String(curSlide.speakerNotes || '')
                                                            .split(/(?<=[.!?।])\s+/)
                                                            .map((x) => x.trim())
                                                            .filter(Boolean);
                                                        const dur = Math.max(1, curSlide.duration || 20);
                                                        const ratio = Math.min(0.999, Math.max(0, elapsed / dur));
                                                        const totalChars = sents.reduce((a, x) => a + x.length, 0) || 1;
                                                        let accC = 0;
                                                        let sIdx = 0;
                                                        for (let i = 0; i < sents.length; i++) {
                                                            accC += sents[i].length;
                                                            if (ratio <= accC / totalChars) { sIdx = i; break; }
                                                        }
                                                        const activeLine = sents[sIdx] || curSlide.speakerNotes;
                                                        return (
                                                            <div
                                                                onCopy={(e) => e.preventDefault()}
                                                                onContextMenu={(e) => e.preventDefault()}
                                                                className="absolute bottom-14 left-1/2 -translate-x-1/2 z-20 w-[92%] max-w-6xl max-h-36 overflow-y-auto px-5 py-2.5 rounded-xl bg-slate-950/85 text-white text-sm md:text-base font-medium text-center leading-relaxed border border-white/15 shadow-lg select-none"
                                                            >
                                                                {activeLine}
                                                            </div>
                                                        );
                                                    })()}

                                                    {/* Floating Overlay Controls (Hidden until hover) */}
                                                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 max-w-[96%] z-20 px-3 py-1.5 rounded-full bg-slate-950/85 backdrop-blur-md border border-white/20 shadow-xl flex items-center justify-center gap-2 flex-wrap opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <button
                                                                onClick={() => {
                                                                    if (!slideAudioRef.current) return;
                                                                    if (slideAudioRef.current.paused) {
                                                                        slideAudioRef.current.play().catch(() => {});
                                                                    } else {
                                                                        slideAudioRef.current.pause();
                                                                    }
                                                                }}
                                                                className="px-3 py-1 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer border-none"
                                                            >
                                                                {slidePlaying ? <Pause size={13} /> : <Play size={13} />}
                                                                <span>{slidePlaying ? 'Pause' : 'Play'}</span>
                                                            </button>
                                                            <span className="text-[11px] font-mono font-bold text-slate-200 px-1">
                                                                {fmtClock(videoCurrentTime)} / {fmtClock(totalSlideLectureDur)}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    const rates = [0.75, 1, 1.25, 1.5, 2];
                                                                    const next = rates[(rates.indexOf(videoPlaybackRate) + 1) % rates.length];
                                                                    handleVideoSpeed(next);
                                                                }}
                                                                className="px-2 py-1 rounded-full bg-white/10 hover:bg-white/20 text-slate-100 text-[11px] font-bold cursor-pointer border border-white/15"
                                                                title="Playback Speed"
                                                            >
                                                                {videoPlaybackRate}x
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setShowSlideCaptions((v) => !v)}
                                                                className={`px-2 py-1 rounded-full text-[11px] font-bold cursor-pointer border ${showSlideCaptions ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-white/10 text-slate-200 border-white/15'}`}
                                                                title="Toggle Subtitles (CC)"
                                                            >
                                                                CC
                                                            </button>
                                                            <label className="flex items-center gap-1 text-[11px] text-slate-200 cursor-pointer select-none">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={slideAutoAdvance}
                                                                    onChange={(e) => setSlideAutoAdvance(e.target.checked)}
                                                                    className="accent-indigo-500"
                                                                />
                                                                Auto
                                                            </label>
                                                            <div className="flex items-center gap-0.5 bg-white/10 rounded-full px-1.5 py-0.5 border border-white/15">
                                                                <button
                                                                    type="button"
                                                                    disabled={slideZoom <= 1}
                                                                    onClick={() => zoomSlideTo(slideZoom - 0.25)}
                                                                    className="p-0.5 text-white disabled:opacity-35 cursor-pointer bg-transparent border-none"
                                                                    title="Zoom Out"
                                                                >
                                                                    <Minus size={12} />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => zoomSlideTo(1)}
                                                                    className="px-1 text-[11px] font-bold text-slate-200 cursor-pointer bg-transparent border-none"
                                                                    title="Reset Zoom"
                                                                >
                                                                    {Math.round(slideZoom * 100)}%
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    disabled={slideZoom >= 3}
                                                                    onClick={() => zoomSlideTo(slideZoom + 0.25)}
                                                                    className="p-0.5 text-white disabled:opacity-35 cursor-pointer bg-transparent border-none"
                                                                    title="Zoom In"
                                                                >
                                                                    <Plus size={12} />
                                                                </button>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleSlideBookmark(activeSlideIdx)}
                                                                className={`p-1.5 rounded-full border cursor-pointer ${slideBookmarks.includes(activeSlideIdx) ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-white/10 text-slate-200 border-white/15'}`}
                                                                title="Bookmark Slide"
                                                            >
                                                                <Star size={12} fill={slideBookmarks.includes(activeSlideIdx) ? 'currentColor' : 'none'} />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setShowSlideDrawer((v) => !v)}
                                                                className={`px-2 py-1 rounded-full text-[11px] font-bold cursor-pointer border flex items-center gap-1 ${showSlideDrawer ? 'bg-indigo-600 text-white border-indigo-400' : 'bg-white/10 text-slate-200 border-white/15'}`}
                                                                title="All Slides & Bookmarks"
                                                            >
                                                                <List size={12} />
                                                                <span>Slides</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => askAiAboutCurrentSlide()}
                                                                className="px-2.5 py-1 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-[11px] font-bold cursor-pointer border border-white/15 flex items-center gap-1"
                                                                title="Ask AI Mentor about this slide"
                                                            >
                                                                <Sparkles size={12} />
                                                                <span>Ask AI</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={openSlideReportModal}
                                                                className="px-2 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 border border-amber-400/35 text-[11px] font-bold cursor-pointer flex items-center gap-1"
                                                                title="Report Slide or Audio Issue"
                                                            >
                                                                <Flag size={12} />
                                                                <span>Report</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={toggleSlideFullscreen}
                                                                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/15 cursor-pointer"
                                                                title="Toggle Fullscreen (F)"
                                                            >
                                                                <Maximize size={12} />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={closeVideoModal}
                                                                className="p-1.5 rounded-full bg-red-500/20 hover:bg-red-600/80 text-white border border-red-400/30 cursor-pointer"
                                                                title="Close Lesson"
                                                            >
                                                                <X size={12} />
                                                            </button>
                                                        </div>

                                                        <audio
                                                            ref={slideAudioRef}
                                                            key={curSlide.audioUrl || curSlide.id}
                                                            src={curSlide.audioUrl || undefined}
                                                            autoPlay
                                                            onLoadedMetadata={(e) => {
                                                                e.currentTarget.playbackRate = videoPlaybackRate;
                                                                if (pendingSlideOffset > 0) {
                                                                    e.currentTarget.currentTime = pendingSlideOffset;
                                                                    setPendingSlideOffset(0);
                                                                }
                                                            }}
                                                            onPlay={() => setSlidePlaying(true)}
                                                            onPause={() => setSlidePlaying(false)}
                                                            onTimeUpdate={(e) => {
                                                                const t = e.currentTarget.currentTime || 0;
                                                                setVideoCurrentTime((curSlide.startTime || 0) + t);
                                                                if (activeVideoContent?.id && Math.floor(t) % 2 === 0) {
                                                                    try {
                                                                        localStorage.setItem(`slide_resume_${activeVideoContent.id}`, JSON.stringify({ slideIndex: activeSlideIdx, offsetSec: Math.floor(t) }));
                                                                    } catch {}
                                                                }
                                                            }}
                                                            onEnded={() => {
                                                                if (slideAutoAdvance && activeSlideIdx < activeVideoSlides.length - 1) {
                                                                    setPendingSlideOffset(0);
                                                                    setSlideIndex(activeSlideIdx + 1);
                                                                    setSlidePlaying(true);
                                                                } else {
                                                                    setSlidePlaying(false);
                                                                    if (activeSlideIdx >= activeVideoSlides.length - 1) {
                                                                        setSlideLectureCompleted(true);
                                                                        if (activeVideoContent && !completedIds[activeVideoContent.id]) {
                                                                            toggleItemCompleted(activeVideoContent, true);
                                                                        }
                                                                    }
                                                                }
                                                            }}
                                                            className="hidden"
                                                        />
                                                    </div>

                                                    {/* #2 & #3 Slide Jump & Bookmarks Drawer */}
                                                    {showSlideDrawer && (
                                                        <>
                                                            <div
                                                                onClick={() => setShowSlideDrawer(false)}
                                                                className="absolute inset-0 z-20 bg-black/35"
                                                            />
                                                            <div className="absolute top-0 right-0 bottom-0 w-80 max-w-[85vw] bg-slate-950/95 backdrop-blur-md border-l border-white/15 z-30 flex flex-col">
                                                                <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                                                                    <div className="flex items-center gap-1.5">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setSlideDrawerFilter('all')}
                                                                            className={`px-2.5 py-1 rounded-md text-xs font-bold border-none cursor-pointer ${slideDrawerFilter === 'all' ? 'bg-indigo-600 text-white' : 'bg-white/10 text-slate-300'}`}
                                                                        >
                                                                            All ({activeVideoSlides.length})
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setSlideDrawerFilter('saved')}
                                                                            className={`px-2.5 py-1 rounded-md text-xs font-bold border-none cursor-pointer ${slideDrawerFilter === 'saved' ? 'bg-amber-500 text-slate-950' : 'bg-white/10 text-slate-300'}`}
                                                                        >
                                                                            ⭐ Saved ({slideBookmarks.length})
                                                                        </button>
                                                                    </div>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setShowSlideDrawer(false)}
                                                                        className="p-1 rounded-lg bg-white/10 text-white border-none cursor-pointer"
                                                                    >
                                                                        <X size={15} />
                                                                    </button>
                                                                </div>
                                                                <div className="flex-1 overflow-y-auto p-2.5 pb-16 space-y-1.5">
                                                                    {activeVideoSlides
                                                                        .filter((s) => slideDrawerFilter === 'all' || slideBookmarks.includes(s.index))
                                                                        .map((s) => {
                                                                            const cleanTitle = String(s.title || '').replace(new RegExp(`^${s.index + 1}[.):-]\\s*`), '');
                                                                            return (
                                                                                <button
                                                                                    key={s.index}
                                                                                    type="button"
                                                                                    onClick={() => {
                                                                                        setSlideLectureCompleted(false);
                                                                                        seekToSlide(s.index);
                                                                                        setShowSlideDrawer(false);
                                                                                    }}
                                                                                    className={`w-full text-left px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 cursor-pointer ${s.index === activeSlideIdx ? 'bg-indigo-600/30 border-indigo-400 text-white' : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'}`}
                                                                                >
                                                                                    <span className="w-6 h-6 rounded-md bg-slate-900/90 text-indigo-300 text-[10px] font-extrabold flex items-center justify-center shrink-0">
                                                                                        {s.index + 1}
                                                                                    </span>
                                                                                    <div className="min-w-0 flex-1">
                                                                                        <div className="font-bold truncate">{cleanTitle}</div>
                                                                                        <div className="text-[10px] text-slate-400 mt-0.5">{fmtClock(s.startTime)}</div>
                                                                                    </div>
                                                                                    {slideBookmarks.includes(s.index) && <Star size={12} className="text-amber-400 shrink-0 mt-0.5" fill="currentColor" />}
                                                                                </button>
                                                                            );
                                                                        })}
                                                                </div>
                                                            </div>
                                                        </>
                                                    )}

                                                    {/* #1 Ask AI About This Slide Modal */}
                                                    {showSlideAiModal && (
                                                        <div className="absolute inset-0 z-40 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
                                                            <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]">
                                                                <div className="px-4 py-3 bg-indigo-600 text-white flex items-center justify-between">
                                                                    <div className="flex items-center gap-2 min-w-0">
                                                                        <Sparkles size={16} />
                                                                        <span className="text-sm font-bold truncate">AI Mentor • Slide {activeSlideIdx + 1}</span>
                                                                    </div>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setShowSlideAiModal(false)}
                                                                        className="p-1 rounded-lg bg-white/15 text-white border-none cursor-pointer"
                                                                    >
                                                                        <X size={15} />
                                                                    </button>
                                                                </div>
                                                                <div className="p-4 space-y-3 overflow-y-auto flex-1">
                                                                    <div className="flex gap-2">
                                                                        <input
                                                                            type="text"
                                                                            value={slideAiPrompt}
                                                                            onChange={(e) => setSlideAiPrompt(e.target.value)}
                                                                            placeholder="Ask anything about this slide..."
                                                                            className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500"
                                                                        />
                                                                        <button
                                                                            type="button"
                                                                            disabled={slideAiLoading}
                                                                            onClick={() => askAiAboutCurrentSlide(slideAiPrompt)}
                                                                            className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold border-none cursor-pointer disabled:opacity-50"
                                                                        >
                                                                            {slideAiLoading ? '...' : 'Ask'}
                                                                        </button>
                                                                    </div>
                                                                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 pb-6 text-sm text-slate-800 leading-relaxed min-h-[160px] overflow-x-auto">
                                                                        {slideAiLoading ? 'Thinking...' : (
                                                                            slideAiReply
                                                                                ? <MathText>{formatAiMarkdownHtml(slideAiReply)}</MathText>
                                                                                : 'Ask a doubt or click Ask for an instant explanation.'
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    )}

                                                    {/* #1b Report Slide / Audio Modal (inside slideBoxRef so fullscreen stays active) */}
                                                    {renderSlideReportModal(true)}

                                                    {/* #4 End-of-Lecture Quick Quiz / Next Lesson Overlay */}
                                                    {slideLectureCompleted && (
                                                        <div className="absolute inset-0 z-30 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
                                                            <div className="bg-slate-900 border border-white/15 rounded-2xl p-6 max-w-md w-full text-center space-y-4 shadow-2xl">
                                                                <div className="text-3xl">🎉</div>
                                                                <h3 className="text-lg font-extrabold text-white m-0">Lecture Complete!</h3>
                                                                <p className="text-xs text-slate-300 m-0">
                                                                    Test your retention on this chapter or continue to the next lesson.
                                                                </p>
                                                                <div className="flex flex-col gap-2">
                                                                    {(() => {
                                                                        const chapterExam = contents.find((c) => c.type === 'exam');
                                                                        return (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    closeVideoModal();
                                                                                    router.push(chapterExam ? `/student/exam/${chapterExam.id}?courseId=${courseId}` : '/questions-bank');
                                                                                }}
                                                                                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold border-none cursor-pointer"
                                                                            >
                                                                                🎯 {chapterExam ? 'Take Chapter Quiz' : 'Practice Free PYQs'}
                                                                            </button>
                                                                        );
                                                                    })()}
                                                                    <div className="flex gap-2">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                setSlideLectureCompleted(false);
                                                                                seekToSlide(0);
                                                                            }}
                                                                            className="flex-1 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 cursor-pointer flex items-center justify-center gap-1"
                                                                        >
                                                                            <RotateCcw size={13} /> Replay
                                                                        </button>
                                                                        {activeVideoIdx >= 0 && activeVideoIdx < videoContents.length - 1 && (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => openVideoItem(videoContents[activeVideoIdx + 1])}
                                                                                className="flex-1 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold border-none cursor-pointer"
                                                                            >
                                                                                Next Lesson →
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    )}
                                                </>
                                            );
                                        })()}
                                    </div>
                                ) : !slidesReady || videoViewerUrl === 'slides-only' ? (
                                    <div className="text-slate-300 text-sm font-medium">Loading lecture...</div>
                                ) : (
                                    <video
                                        ref={videoElRef}
                                        key={videoViewerUrl}
                                        controls
                                        autoPlay
                                        controlsList="nodownload"
                                        onLoadedMetadata={() => {
                                            if (videoElRef.current) videoElRef.current.playbackRate = videoPlaybackRate;
                                        }}
                                        onTimeUpdate={(e) => {
                                            setVideoCurrentTime(e.currentTarget.currentTime || 0);
                                        }}
                                        onEnded={() => {
                                            if (activeVideoContent && !completedIds[activeVideoContent.id]) {
                                                toggleItemCompleted(activeVideoContent, true);
                                            }
                                        }}
                                        className="max-w-full max-h-full aspect-video bg-black rounded-xl shadow-2xl ring-1 ring-white/10 object-contain"
                                    >
                                        <source src={videoViewerUrl} type="video/mp4" />
                                        <source src={videoViewerUrl} type="video/webm" />
                                        Your browser does not support the video tag.
                                    </video>
                                )}
                            </div>
                        </div>

                        {activeVideoSlides.length > 1 && videoMode !== 'slides' && (
                            <div className="w-full px-4 md:px-6 py-2.5 bg-slate-900/95 border-t border-white/10 shrink-0">
                                <div className="max-w-[1440px] mx-auto flex flex-col gap-2">
                                    <div className="flex items-center gap-3 flex-wrap">
                                        <span className="text-xs font-bold text-indigo-300 shrink-0">
                                            Slide {activeSlideIdx + 1} / {activeVideoSlides.length}
                                        </span>
                                        <span className="text-xs text-slate-200 font-medium truncate flex-1 min-w-[140px]">
                                            {activeVideoSlides[activeSlideIdx]?.title}
                                        </span>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <button
                                                disabled={activeSlideIdx <= 0}
                                                onClick={() => seekToSlide(activeSlideIdx - 1)}
                                                className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-35 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
                                            >
                                                ‹ Prev Slide
                                            </button>
                                            <button
                                                disabled={activeSlideIdx >= activeVideoSlides.length - 1}
                                                onClick={() => seekToSlide(activeSlideIdx + 1)}
                                                className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-35 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
                                            >
                                                Next Slide ›
                                            </button>
                                        </div>
                                    </div>
                                    {/* YouTube-style Segmented Chapter Timeline Bar */}
                                    <div className="flex items-center gap-[3px] w-full py-1" role="group" aria-label="Video slide timeline">
                                        {activeVideoSlides.map((s, idx) => {
                                            const totalDur = activeVideoSlides.reduce((sum, x) => sum + (x.duration || 1), 0) || 1;
                                            const pct = Math.max(1.5, ((s.duration || 1) / totalDur) * 100);
                                            const endT = s.startTime + (s.duration || 0);
                                            const fillPct = videoCurrentTime >= endT
                                                ? 100
                                                : videoCurrentTime <= s.startTime
                                                    ? 0
                                                    : ((videoCurrentTime - s.startTime) / Math.max(0.1, s.duration || 1)) * 100;
                                            const mm = Math.floor(s.startTime / 60);
                                            const ss = String(Math.floor(s.startTime % 60)).padStart(2, '0');
                                            return (
                                                <button
                                                    key={s.index}
                                                    type="button"
                                                    onClick={(e) => {
                                                        const rect = e.currentTarget.getBoundingClientRect();
                                                        const ratio = rect.width > 0 ? Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) : 0;
                                                        const offsetSec = ratio * (s.duration || 0);
                                                        seekToSlide(idx, offsetSec);
                                                    }}
                                                    title={`Slide ${idx + 1}: ${s.title} (${mm}:${ss})`}
                                                    style={{ width: `${pct}%` }}
                                                    className="group relative h-2.5 bg-white/15 hover:h-3.5 rounded-sm overflow-hidden transition-all cursor-pointer border-none p-0"
                                                >
                                                    <div
                                                        style={{ width: `${fillPct}%` }}
                                                        className={`h-full transition-all ${idx === activeSlideIdx ? 'bg-amber-400' : 'bg-indigo-400'}`}
                                                    />
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                                        {activeVideoSlides.map((s, idx) => {
                                            const isActive = idx === activeSlideIdx;
                                            return (
                                                <button
                                                    key={s.index}
                                                    onClick={() => seekToSlide(idx)}
                                                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer border ${
                                                        isActive
                                                            ? 'bg-indigo-600 text-white border-indigo-400'
                                                            : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/15'
                                                    }`}
                                                >
                                                    {idx + 1}. {s.title}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        )}

                        {videoMode !== 'slides' && (
                        <div className="w-full px-4 md:px-6 py-2.5 bg-slate-900/90 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
                            <div className="flex items-center gap-2">
                                <button
                                    disabled={activeVideoIdx <= 0}
                                    onClick={() => activeVideoIdx > 0 && openVideoItem(videoContents[activeVideoIdx - 1])}
                                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                    <ChevronLeft size={15} /> Prev Lesson
                                </button>
                                <button
                                    disabled={activeVideoIdx < 0 || activeVideoIdx >= videoContents.length - 1}
                                    onClick={() => activeVideoIdx >= 0 && activeVideoIdx < videoContents.length - 1 && openVideoItem(videoContents[activeVideoIdx + 1])}
                                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                    Next Lesson <ChevronRight size={15} />
                                </button>
                            </div>

                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => handleVideoSeek(-10)}
                                    className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                                >
                                    <SkipBack size={13} /> 10s
                                </button>
                                <button
                                    onClick={() => handleVideoSeek(10)}
                                    className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                                >
                                    10s <SkipForward size={13} />
                                </button>
                                <div className="h-4 w-px bg-white/15 mx-1" />
                                {[1, 1.25, 1.5, 2].map((rate) => (
                                    <button
                                        key={rate}
                                        onClick={() => handleVideoSpeed(rate)}
                                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${videoPlaybackRate === rate ? 'bg-blue-600 text-white' : 'bg-white/10 text-slate-300 hover:bg-white/20'}`}
                                    >
                                        {rate}x
                                    </button>
                                ))}
                            </div>
                        </div>
                        )}
                    </div>
                )}

                {/* PDF Viewer Modal */}
                {videoMode !== 'slides' && renderSlideReportModal(false)}

                {pdfViewerContent && (
                    <div className="fixed inset-0 bg-gray-900/40 z-50 flex items-center justify-center p-4 backdrop-blur-md animate-in fade-in duration-200">
                        <div className="w-full max-w-[95vw] h-[95vh] bg-white rounded-2xl overflow-hidden shadow-2xl flex flex-col ring-1 ring-gray-900/5">
                            {/* Toolbar Header */}
                            <div className="px-4 py-3 border-b border-gray-200 flex justify-between items-center bg-white z-10 shadow-sm relative">
                                <span className="font-semibold text-slate-800 flex items-center gap-2 min-w-0 pr-4">
                                    <div className="p-2 bg-red-50 rounded-lg text-red-600">
                                        <FileText size={18} />
                                    </div>
                                    <span className="truncate">{pdfViewerContent.title || 'Document Viewer'}</span>
                                </span>

                                {/* Controls */}
                                <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg">
                                    <button
                                        onClick={() => changeScale(-0.1)}
                                        className="p-1.5 hover:bg-white hover:shadow-sm rounded-md text-slate-600 transition-all"
                                        title="Zoom Out"
                                    >
                                        <Minus size={18} />
                                    </button>
                                    <span className="text-xs font-mono font-medium w-12 text-center text-slate-600">
                                        {Math.round(scale * 100)}%
                                    </span>
                                    <button
                                        onClick={() => changeScale(0.1)}
                                        className="p-1.5 hover:bg-white hover:shadow-sm rounded-md text-slate-600 transition-all"
                                        title="Zoom In"
                                    >
                                        <Plus size={18} />
                                    </button>
                                    <div className="w-px h-4 bg-slate-300 mx-1"></div>
                                    <button
                                        onClick={rotate}
                                        className="p-1.5 hover:bg-white hover:shadow-sm rounded-md text-slate-600 transition-all"
                                        title="Rotate"
                                    >
                                        <RotateCw size={18} />
                                    </button>
                                </div>

                                <button
                                    onClick={closePdfViewer}
                                    className="ml-4 p-2 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            {/* Secure PDF Container */}
                            <div
                                className="flex-1 bg-slate-100 overflow-auto flex relative"
                                onContextMenu={(e) => e.preventDefault()}
                            >
                                <div className="m-auto p-8 select-none">
                                    <Document
                                        file={`/api/proxy-pdf?id=${pdfViewerContent.id}`}
                                        onLoadSuccess={handleDocumentLoadSuccess}
                                        className="flex flex-col gap-6"
                                        loading={
                                             <div className="flex flex-col items-center gap-3 mt-40">
                                                 <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-blue-600"></div>
                                                 <p className="text-slate-500 font-medium">Loading Document...</p>
                                             </div>
                                        }
                                        error={(error) => (
                                            <div className="text-red-400 text-center py-10 px-4 mt-20 bg-white p-8 rounded-xl shadow-sm border border-red-100 max-w-md mx-auto">
                                                <div className="w-12 h-12 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-3 text-red-500">
                                                    <FileText size={24} />
                                                </div>
                                                <p className="font-bold mb-2 text-slate-800">Unable to load document</p>
                                                <p className="text-sm text-slate-500 mb-6">{error?.message || 'Please try opening in a new tab.'}</p>
                                                <button
                                                    onClick={() => window.open(pdfViewerContent.url, '_blank')}
                                                    className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-sm transition-colors w-full"
                                                >
                                                    Open in New Tab (Fallback)
                                                </button>
                                            </div>
                                        )}
                                    >
                                        {numPages && Array.from(new Array(numPages), (el, index) => (
                                            <div key={`page_${index + 1}`} className="relative shadow-lg pointer-events-none">
                                                <Page
                                                    pageNumber={index + 1}
                                                    scale={scale}
                                                    rotate={rotation}
                                                    renderTextLayer={false}
                                                    renderAnnotationLayer={false}
                                                    className="bg-white"
                                                />
                                                <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[10px] font-medium text-slate-400">
                                                    Page {index + 1} of {numPages}
                                                </div>
                                            </div>
                                        ))}
                                    </Document>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Topicwise PYQ E-Booklet Viewer */}
                {activeEbookletContent && (
                    <div className="fixed inset-0 md:top-[72px] lg:left-[240px] z-50 md:z-[35] bg-white overflow-hidden">
                        <PYQEbookletViewer
                            contentId={activeEbookletContent.id}
                            memberId={memberId}
                            courseTitle={chapter?.courses?.title}
                            chapterTitle={chapter?.name}
                            onClose={() => setActiveEbookletContent(null)}
                        />
                    </div>
                )}

                {/* Interactive Digital eNotes Viewer */}
                {activeENotesContent && (
                    <ENotesViewer
                        content={activeENotesContent}
                        courseTitle={chapter?.courses?.title}
                        chapterTitle={chapter?.name}
                        onClose={() => setActiveENotesContent(null)}
                    />
                )}
            </div>
        </div>
    );
};

export default StudentChapterContents;
