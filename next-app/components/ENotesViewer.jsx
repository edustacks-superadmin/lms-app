'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
    BookOpen,
    ChevronLeft,
    ChevronRight,
    X,
    Maximize,
    Minimize,
    Check,
    CheckCircle2,
    Bookmark,
    Sparkles,
    List,
    ArrowLeft,
    FileText,
    Search,
    PanelLeft,
    Sun,
    Moon,
    Type,
    Zap,
    Printer,
    RefreshCw,
    Flag,
    ChevronDown,
    ZoomIn,
    Headphones,
    Play,
    Pause,
    SkipBack,
    SkipForward,
    Presentation,
    PenTool,
    Eraser,
    CircleDot
} from 'lucide-react';
import { marked } from 'marked';
import MathText from './MathText';
import PresenterSlideVisual from './PresenterSlideVisual';
import { useAuth } from '../context/AuthContext';
import { useInstitute } from '../context/InstituteContext';
import {
    enhanceTopicHtmlAndExtractSubheadings,
    formatTocTitle,
    isLetterSubHeadingText,
    isNumberedChapterText,
    isPartBannerText,
    stripHtmlTags,
    cleanAndParseJson,
} from '@/lib/eNotesFormat';

function formatOutlineText(raw) {
    if (!raw) return '';
    return String(raw)
        .replace(/\$+/g, '')
        .replace(/\\sigma/g, 'σ')
        .replace(/\\theta/g, 'θ')
        .replace(/\\alpha/g, 'α')
        .replace(/\\beta/g, 'β')
        .replace(/\\gamma/g, 'γ')
        .replace(/\\rho/g, 'ρ')
        .replace(/\\mu/g, 'μ')
        .replace(/\\tau/g, 'τ')
        .replace(/\\Delta/g, 'Δ')
        .replace(/\\pi/g, 'π')
        .replace(/\\circ/g, '°')
        .replace(/\^\\circ/g, '°')
        .replace(/\\times/g, '×')
        .replace(/\\le/g, '≤')
        .replace(/\\ge/g, '≥')
        .replace(/\\text\{([^}]*)\}/g, '$1')
        .replace(/_\{([^}]*)\}/g, '$1')
        .replace(/_([a-zA-Z0-9])/g, '$1')
        .replace(/\\([a-zA-Z]+)/g, '$1')
        .replace(/[{}]/g, '')
        .trim();
}

/**
 * Converts Markdown text containing LaTeX math equations into clean HTML
 * while strictly protecting all math blocks ($...$, $$...$$, \(...\), \[...\]).
 */
export function formatReadableEquations(html) {
    if (!html) return '';
    // Protect existing LaTeX math ($...$, $$...$$, \(...\), \[...\]) and HTML tags (<...>)
    const protectedTokens = [];
    const tokenized = String(html).replace(
        /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$(?:\\.|[^$\\\n])+?\$|<[^>]+>)/g,
        (m) => {
            const token = `%%EQ_PROT_${protectedTokens.length}%%`;
            protectedTokens.push(m);
            return token;
        }
    );

    let out = tokenized
        // Arrows & operators
        .replace(/->/g, '→')
        .replace(/&gt;=/g, '≥')
        .replace(/&lt;=/g, '≤')
        .replace(/>=/g, '≥')
        .replace(/<=/g, '≤')
        .replace(/\s\*\s/g, ' × ')
        // Exponents like 10^-4, Ka^2, (...)^2
        .replace(/10\^\s*(-?\d+)/g, '10<sup>$1</sup>')
        .replace(/([a-zA-Z0-9\)\]])\^(\d+)/g, '$1<sup>$2</sup>')
        // Subscripts like D_min, q_u, N_gamma, Q_p, q_nu (run BEFORE Greek replacement so N_gamma -> N<sub>γ</sub>)
        .replace(/\b([a-zA-Z]+)_([a-zA-Z0-9]+)\b/g, '$1<sub>$2</sub>')
        // Degrees & temperatures
        .replace(/(\d+(?:\.\d+)?)\s*deg\s*C\b/gi, '$1°C')
        .replace(/(\d+(?:\.\d+)?)\s*deg\b/gi, '$1°')
        // Greek letters (standalone words, also matches inside <sub>gamma</sub>)
        .replace(/\bgamma\b/g, 'γ')
        .replace(/\bphi\b/g, 'φ')
        .replace(/\btheta\b/g, 'θ')
        .replace(/\bsigma\b/g, 'σ')
        .replace(/\btau\b/g, 'τ')
        .replace(/\balpha\b/g, 'α')
        .replace(/\bbeta\b/g, 'β')
        .replace(/\bdelta\b/g, 'δ')
        .replace(/\bDelta\b/g, 'Δ')
        .replace(/\bmu\b/g, 'μ')
        .replace(/\blambda\b/g, 'λ')
        .replace(/\bpi\b/g, 'π')
        .replace(/\brho\b/g, 'ρ')
        .replace(/\bepsilon\b/g, 'ε')
        .replace(/\bomega\b/g, 'ω')
        .replace(/\beta\b/g, 'η')
        // Common engineering/chemical symbols without underscores
        .replace(/\b(\d*)A([12m])\b/g, '$1A<sub>$2</sub>')
        .replace(/\bN([cq])\b/g, 'N<sub>$1</sub>')
        .replace(/\bD(f)\b/g, 'D<sub>$1</sub>')
        .replace(/\bK([ap])\b/g, 'K<sub>$1</sub>')
        .replace(/\bAs2O5\b/g, 'As<sub>2</sub>O<sub>5</sub>')
        .replace(/\bCuSO4\b/g, 'CuSO<sub>4</sub>')
        .replace(/\bK2Cr2O7\b/g, 'K<sub>2</sub>Cr<sub>2</sub>O<sub>7</sub>')
        .replace(/\bCS2\b/g, 'CS<sub>2</sub>')
        .replace(/\bCCl4\b/g, 'CCl<sub>4</sub>')
        .replace(/\bCO2\b/g, 'CO<sub>2</sub>')
        .replace(/\bH2O\b/g, 'H<sub>2</sub>O')
        .replace(/\bSiO2\b/g, 'SiO<sub>2</sub>')
        .replace(/\bAl2O3\b/g, 'Al<sub>2</sub>O<sub>3</sub>')
        .replace(/\bFe2O3\b/g, 'Fe<sub>2</sub>O<sub>3</sub>')
        .replace(/\bCaSO4\b/g, 'CaSO<sub>4</sub>')
        .replace(/\bNa2SO4\b/g, 'Na<sub>2</sub>SO<sub>4</sub>')
        .replace(/\bMgSO4\b/g, 'MgSO<sub>4</sub>')
        .replace(/\bCaCO3\b/g, 'CaCO<sub>3</sub>')
        .replace(/\bMgCO3\b/g, 'MgCO<sub>3</sub>')
        .replace(/\bH2SO4\b/g, 'H<sub>2</sub>SO<sub>4</sub>')
        .replace(/\bCa\(OH\)2\b/g, 'Ca(OH)<sub>2</sub>')
        .replace(/\bMg\(OH\)2\b/g, 'Mg(OH)<sub>2</sub>')
        .replace(/\b(SO|NO)([23])\b/g, '$1<sub>$2</sub>')
        .replace(/\b(K|Na)2O\b/g, '$1<sub>2</sub>O');

    protectedTokens.forEach((tok, idx) => {
        out = out.split(`%%EQ_PROT_${idx}%%`).join(tok);
    });
    return out;
}

export function renderMarkdownNotes(text) {
    if (!text) return '';
    const raw = String(text);

    // If it's already pure HTML and has no markdown block indicators, convert any stray ![alt](url) and return
    const hasMarkdown = /(^#{1,6}\s|^\s*[-*+]\s|^\s*\d+\.\s|\|.*?\||```)/m.test(raw);
    if (!hasMarkdown && /<[a-z][\s\S]*>/i.test(raw)) {
        return raw.replace(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g, (_, alt, url) => {
            const safeAlt = String(alt || 'Diagram').replace(/"/g, '&quot;');
            return `<figure style="margin:16px 0;padding:12px;background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;text-align:center;"><img src="${url}" alt="${safeAlt}" style="max-width:100%;height:auto;display:block;margin:12px auto;border-radius:10px;" />${alt ? `<figcaption style="margin-top:8px;font-size:12px;font-weight:600;color:#475569;">${safeAlt}</figcaption>` : ''}</figure>`;
        });
    }

    try {
        const mathTokens = [];
        // Protect display and inline math from markdown parser mangling
        const protectedText = raw.replace(/(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$(?:\\.|[^$\\\n])+?\$)/g, (match) => {
            const token = `%%ENOTES_MATH_${mathTokens.length}%%`;
            mathTokens.push(match);
            return token;
        });

        // Parse markdown with GitHub Flavored Markdown (tables, task lists, line breaks)
        let html = marked.parse(protectedText, {
            gfm: true,
            breaks: true
        });

        // Restore math tokens safely without string replace regex issues
        mathTokens.forEach((math, idx) => {
            html = html.split(`%%ENOTES_MATH_${idx}%%`).join(math);
        });

        return formatReadableEquations(html);
    } catch (e) {
        console.error('Error rendering markdown notes:', e);
        return raw;
    }
}

/**
 * Standardizes raw eNotes data from string, JSON, or URL into a structured format
 */
export function normalizeENotesData(rawContent) {
    if (!rawContent) return null;

    let parsed = null;
    if (typeof rawContent === 'object' && rawContent.headings) {
        return rawContent;
    }

    if (typeof rawContent === 'string') {
        const cleaned = cleanAndParseJson(rawContent);
        if (cleaned) {
            if (Array.isArray(cleaned)) {
                return {
                    title: 'eNotes Study Material',
                    headings: cleaned,
                };
            }
            if (cleaned.headings && Array.isArray(cleaned.headings)) {
                return cleaned;
            }
        }
    }

    // Fallback template if data is empty or unstructured
    return {
        title: rawContent.title || 'Comprehensive eNotes',
        subject: rawContent.subject || 'General Studies',
        headings: [
            {
                id: 'sec-1',
                heading: '1. Introduction & Core Concepts',
                tag: 'High Yield',
                readTime: '3 mins',
                keyTakeaways: [
                    'Review key definitions and core concepts.',
                    'Pay attention to recurring exam patterns and formulas.'
                ],
                content: rawContent.description || 'Welcome to this digital eNotes module. Select a topic from the dropdown above to begin studying.'
            }
        ]
    };
}

const THEME_CONFIG = {
    light: {
        wrapper: 'bg-slate-50 text-slate-900 enotes-theme-light',
        header: 'bg-white border-slate-200 text-slate-900',
        sidebar: 'bg-white border-slate-200',
        main: 'bg-slate-50/70',
        card: 'bg-white border-slate-200',
        dividerBand: 'border-red-200/80 bg-red-50/35',
        subtext: 'text-slate-500',
        mutedBg: 'bg-slate-100 border-slate-200 text-slate-700',
        popover: 'bg-white border-slate-200 text-slate-800 shadow-xl',
        headingMajor: 'text-red-700',
        headingSub: 'text-blue-900',
    },
    sepia: {
        wrapper: 'bg-[#f6efe2] text-[#3d3021] enotes-theme-sepia',
        header: 'bg-[#fbf5e9] border-[#e4d5bc] text-[#3d3021]',
        sidebar: 'bg-[#fbf5e9] border-[#e4d5bc]',
        main: 'bg-[#f6efe2]',
        card: 'bg-[#fffdf7] border-[#e6d7be]',
        dividerBand: 'border-[#dcc6a4] bg-[#f4e8d4]',
        subtext: 'text-[#78654e]',
        mutedBg: 'bg-[#f1e5d0] border-[#e0cea9] text-[#4e3d2a]',
        popover: 'bg-[#fffdf7] border-[#dfd0b8] text-[#3d3021] shadow-xl',
        headingMajor: 'text-[#9f1239]',
        headingSub: 'text-[#1e40af]',
    },
    dark: {
        wrapper: 'bg-slate-950 text-slate-100 enotes-theme-dark',
        header: 'bg-slate-900 border-slate-800 text-slate-100',
        sidebar: 'bg-slate-900 border-slate-800',
        main: 'bg-slate-950',
        card: 'bg-slate-900 border-slate-800',
        dividerBand: 'border-rose-900/60 bg-rose-950/30',
        subtext: 'text-slate-400',
        mutedBg: 'bg-slate-800 border-slate-700 text-slate-200',
        popover: 'bg-slate-900 border-slate-700 text-slate-100 shadow-2xl',
        headingMajor: 'text-rose-300',
        headingSub: 'text-blue-300',
    }
};

export default function ENotesViewer({
    content,
    data: initialData,
    onClose,
    isEmbedded = false,
    courseTitle,
    chapterTitle,
    isMobileView = false
}) {
    const { role } = useAuth();
    const { institute } = useInstitute();
    const isAdmin = String(role || '').toLowerCase() === 'admin';
    const printContentRef = useRef(null);
    const [syncingMaster, setSyncingMaster] = useState(false);

    const [eNotesData, setENotesData] = useState(() => initialData || normalizeENotesData(content?.url || content?.description));
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const [activeHeadingIndex, setActiveHeadingIndex] = useState(0);
    const ZOOM_STEPS = [0.85, 0.95, 1, 1.15, 1.3, 1.5];
    const [textZoom, setTextZoom] = useState(() => {
        if (typeof window !== 'undefined') {
            const savedZoom = parseFloat(localStorage.getItem('enotes_text_zoom') || '');
            if (!isNaN(savedZoom) && savedZoom >= 0.8 && savedZoom <= 1.6) return savedZoom;
            const legacy = localStorage.getItem('enotes_font_size');
            if (legacy === 'sm') return 0.85;
            if (legacy === 'lg') return 1.15;
            if (legacy === 'xl') return 1.3;
        }
        return 1;
    });
    const [fontFamily, setFontFamily] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('enotes_font_family');
            if (saved === 'comic' || saved === 'kalam' || saved === 'sans') return saved;
        }
        return 'comic';
    });
    const [readingTheme, setReadingTheme] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('enotes_reading_theme');
            if (saved === 'light' || saved === 'sepia' || saved === 'dark') return saved;
        }
        return 'light';
    });

    const [isFullscreen, setIsFullscreen] = useState(false);
    const [presenterMode, setPresenterMode] = useState(false);
    const [presenterTool, setPresenterTool] = useState('none'); // 'none' | 'laser' | 'pen'
    const [slideIndex, setSlideIndex] = useState(0);
    const [showSpeakerNotes, setShowSpeakerNotes] = useState(false);
    const [isSlideAutoPlaying, setIsSlideAutoPlaying] = useState(false);
    const slideAudioRef = useRef(null);
    const laserRef = useRef(null);
    const presenterCanvasRef = useRef(null);
    const isDrawingRef = useRef(false);
    const effectiveZoom = textZoom;
    const clearPresenterCanvas = () => {
        const canvas = presenterCanvasRef.current;
        if (canvas) {
            const ctx = canvas.getContext('2d');
            if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
    };
    const togglePresenterMode = () => {
        const next = !presenterMode;
        setPresenterMode(next);
        if (next) {
            setShowDesktopToc(false);
            if (containerRef.current && !document.fullscreenElement) {
                containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
            }
        } else {
            setPresenterTool('none');
            setIsSlideAutoPlaying(false);
            if (slideAudioRef.current) {
                slideAudioRef.current.pause();
                slideAudioRef.current.currentTime = 0;
            }
            if (laserRef.current) laserRef.current.style.display = 'none';
            clearPresenterCanvas();
            if (document.fullscreenElement) {
                document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
            }
        }
    };
    const [showTypographyMenu, setShowTypographyMenu] = useState(false);
    const [showDesktopToc, setShowDesktopToc] = useState(() => !isMobileView);
    const [showMobileToc, setShowMobileToc] = useState(false);
    const [tocSearch, setTocSearch] = useState('');
    const [tocFilter, setTocFilter] = useState('all'); // 'all' | 'bookmarked' | 'high-yield' | 'unread'
    const [focusFilterInMain, setFocusFilterInMain] = useState(false);
    const [resumedBanner, setResumedBanner] = useState(null);

    const [bookmarkedHeadings, setBookmarkedHeadings] = useState(new Set());
    const [completedHeadings, setCompletedHeadings] = useState(new Set());
    const [hasHydratedState, setHasHydratedState] = useState(false);

    // UI/UX enhancements: subheading scroll-spy, collapsible takeaways, revision mode, figure lightbox
    const [activeSubheadingId, setActiveSubheadingId] = useState(null);
    const [takeawaysCollapsed, setTakeawaysCollapsed] = useState(() => {
        if (typeof window !== 'undefined') {
            return localStorage.getItem('enotes_takeaways_collapsed') === 'true';
        }
        return false;
    });
    const [onlyTakeawaysMode, setOnlyTakeawaysMode] = useState(false);
    const [zoomImage, setZoomImage] = useState(null);

    // Audio Revision Player State
    const [showAudioPlayer, setShowAudioPlayer] = useState(false);
    const [audioTopicIdx, setAudioTopicIdx] = useState(0);
    const [isAudioPlaying, setIsAudioPlaying] = useState(false);
    const [audioCurrentTime, setAudioCurrentTime] = useState(0);
    const [audioDuration, setAudioDuration] = useState(0);
    const [audioRate, setAudioRate] = useState(1);
    const audioRef = useRef(null);

    const toggleTakeawaysCollapsed = () => {
        setTakeawaysCollapsed((prev) => {
            const next = !prev;
            if (typeof window !== 'undefined') {
                localStorage.setItem('enotes_takeaways_collapsed', String(next));
            }
            return next;
        });
    };

    // Student eNotes feedback / report modal state
    const [reportModalTarget, setReportModalTarget] = useState(null);
    const [reportType, setReportType] = useState('missing_topic');
    const [reportSubheading, setReportSubheading] = useState('');
    const [reportComment, setReportComment] = useState('');
    const [reportSubmitting, setReportSubmitting] = useState(false);
    const [reportError, setReportError] = useState('');
    const [reportSuccess, setReportSuccess] = useState(false);

    const openReportModal = (h) => {
        setReportModalTarget({
            headingIndex: h.index,
            headingTitle: h.heading,
            subHeadings: Array.isArray(h.subHeadings) ? h.subHeadings : [],
        });
        setReportType('missing_topic');
        setReportSubheading('');
        setReportComment('');
        setReportError('');
        setReportSuccess(false);
    };

    const submitENotesReport = async (e) => {
        e.preventDefault();
        if (!reportModalTarget || !content?.id) return;
        setReportSubmitting(true);
        setReportError('');
        try {
            const res = await fetch('/api/student/enotes/report', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contentId: content.id,
                    headingIndex: reportModalTarget.headingIndex,
                    headingTitle: reportModalTarget.headingTitle,
                    subheading: reportSubheading || null,
                    reportType,
                    comment: reportComment.trim() || null,
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(data.error || 'Failed to submit feedback.');
            }
            setReportSuccess(true);
            setTimeout(() => {
                setReportModalTarget(null);
                setReportSuccess(false);
            }, 1400);
        } catch (err) {
            setReportError(err.message || 'Could not submit feedback.');
        } finally {
            setReportSubmitting(false);
        }
    };

    const contentScrollRef = useRef(null);
    const containerRef = useRef(null);
    const typographyMenuRef = useRef(null);
    const tocListRef = useRef(null);

    const storageKey = useMemo(() => {
        const rawKey = content?.id || eNotesData?.id || content?.title || eNotesData?.title || chapterTitle || 'default';
        return `enotes_progress_${String(rawKey).toLowerCase().replace(/[^a-z0-9_-]+/g, '_').slice(0, 64)}`;
    }, [content?.id, content?.title, eNotesData?.id, eNotesData?.title, chapterTitle]);

    const isQrc = useMemo(() => {
        const titleHaystack = `${content?.title || ''} ${eNotesData?.title || ''} ${chapterTitle || ''} ${courseTitle || ''}`;
        if (content?.formatMode === 'qrc' || eNotesData?.formatMode === 'qrc' || /quick\s*revision|qrc|chart|cheat\s*sheet/i.test(titleHaystack)) {
            return true;
        }
        // Auto-detect QRC content: if chapters contain comparison table headers, formula charts, or QRC tags
        const headingsList = eNotesData?.headings || [];
        const hasQrcTags = headingsList.some(h => /comparison|formula|trap|qrc|matrix/i.test(h.tag || ''));
        const hasQrcTables = headingsList.some(h => /concept\s*\/\s*parameter|key\s*value|high-yield exam note/i.test(h.content || ''));
        return hasQrcTags || hasQrcTables;
    }, [content?.title, content?.formatMode, eNotesData?.title, eNotesData?.formatMode, eNotesData?.headings, chapterTitle, courseTitle]);

    // Close Aa typography popover on outside click
    useEffect(() => {
        if (!showTypographyMenu) return;
        const onDocClick = (e) => {
            if (typographyMenuRef.current && !typographyMenuRef.current.contains(e.target)) {
                setShowTypographyMenu(false);
            }
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, [showTypographyMenu]);

    // Fetch from URL if it's an HTTP URL pointing to a JSON file
    useEffect(() => {
        if (initialData) {
            setENotesData(initialData);
            return;
        }

        const source = content?.url || content?.description;
        if (!source) return;

        const trimmed = source.trim();
        if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
            setLoading(true);
            setError(null);
            fetch(trimmed)
                .then(res => {
                    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
                    return res.json();
                })
                .then(json => {
                    setENotesData(normalizeENotesData(json));
                    setLoading(false);
                })
                .catch(err => {
                    console.error('Failed to load remote eNotes:', err);
                    setError('Failed to load notes data from cloud storage.');
                    setLoading(false);
                });
        } else {
            setENotesData(normalizeENotesData(source));
        }
    }, [content, initialData]);

    const headings = useMemo(() => {
        return eNotesData?.headings || [];
    }, [eNotesData]);

    // Pre-render all topics, inject H3 anchors, and classify hierarchy cleanly
    const renderedHeadings = useMemo(() => {
        let nonBannerSeq = 0;
        return headings.map((h, idx) => {
            const rawHtml = renderMarkdownNotes(h.content || '');
            const { html, subHeadings } = enhanceTopicHtmlAndExtractSubheadings(rawHtml, idx);
            const strippedBody = stripHtmlTags(h.content || '');
            const hasTableOrList = /<img|<table|<ul|<ol|enotes-callout/i.test(html);
            const hasBodyContent = strippedBody.length > 0 || /<img|<table/i.test(html);
            const hasTakeaways = Array.isArray(h.keyTakeaways) && h.keyTakeaways.length > 0;
            const isPartBanner = h.level === 'part' || isPartBannerText(h.heading);
            const isMajorNumbered = !isPartBanner && (h.level === 'chapter' || isNumberedChapterText(h.heading));
            const isSubLevel = !isPartBanner && !isMajorNumbered && isLetterSubHeadingText(h.heading);
            const isCompactBannerBody = isPartBanner && strippedBody.length <= 160 && !hasTableOrList && !hasTakeaways;
            const isDividerOnly = (!hasBodyContent && !hasTakeaways) || isCompactBannerBody;
            const isShortIntro = !isDividerOnly && strippedBody.length > 0 && strippedBody.length <= 160 && !hasTableOrList && !hasTakeaways;

            if (!isPartBanner) nonBannerSeq += 1;
            const tocTitle = formatTocTitle(h.heading, isPartBanner ? null : nonBannerSeq, { isBanner: isPartBanner });
            const topicKey = h.id ?? idx;

            return {
                ...h,
                index: idx,
                topicKey,
                html,
                subHeadings,
                strippedBody,
                hasBodyContent,
                hasTakeaways,
                isPartBanner,
                isMajorNumbered,
                isSubLevel,
                isDividerOnly,
                isShortIntro,
                tocTitle
            };
        });
    }, [headings]);

    const audioTracks = useMemo(
        () => renderedHeadings.filter((h) => Boolean(h.audioUrl)),
        [renderedHeadings]
    );
    const activeTopicSlides = useMemo(() => {
        const h = renderedHeadings[activeHeadingIndex];
        return Array.isArray(h?.slides) ? h.slides : [];
    }, [renderedHeadings, activeHeadingIndex]);
    const activeSlide = activeTopicSlides[slideIndex] || activeTopicSlides[0] || null;

    useEffect(() => {
        setSlideIndex(0);
        setIsSlideAutoPlaying(false);
        if (slideAudioRef.current) {
            slideAudioRef.current.pause();
            slideAudioRef.current.currentTime = 0;
        }
    }, [activeHeadingIndex]);

    useEffect(() => {
        if (!presenterMode || !isSlideAutoPlaying || !activeSlide?.audioUrl) return;
        const el = slideAudioRef.current;
        if (!el) return;
        el.src = activeSlide.audioUrl;
        el.currentTime = 0;
        el.play().catch(() => setIsSlideAutoPlaying(false));
    }, [presenterMode, isSlideAutoPlaying, activeSlide?.audioUrl, slideIndex]);
    const activeAudioPos = Math.max(0, audioTracks.findIndex((t) => t.index === audioTopicIdx));
    const activeAudioTrack = audioTracks[activeAudioPos] || null;

    const formatAudioTime = (sec) => {
        const s = Math.floor(sec || 0);
        const m = Math.floor(s / 60);
        return `${m}:${String(s % 60).padStart(2, '0')}`;
    };

    const playTopicAudio = (topicIdx) => {
        const target = audioTracks.find((t) => t.index === topicIdx) || audioTracks[0];
        if (!target) return;
        setAudioTopicIdx(target.index);
        setShowAudioPlayer(true);
        setTimeout(() => {
            if (audioRef.current) {
                audioRef.current.playbackRate = audioRate;
                audioRef.current.play().catch(() => {});
            }
        }, 60);
    };

    const toggleAudioPlay = () => {
        const el = audioRef.current;
        if (!el) return;
        if (el.paused) {
            el.playbackRate = audioRate;
            el.play().catch(() => {});
        } else {
            el.pause();
        }
    };

    const cycleAudioRate = () => {
        const rates = [1, 1.25, 1.5, 2];
        const next = rates[(rates.indexOf(audioRate) + 1) % rates.length];
        setAudioRate(next);
        if (audioRef.current) audioRef.current.playbackRate = next;
    };

    // Hydrate saved bookmarks, read progress, and resume last-read topic per eNotes module
    useEffect(() => {
        if (typeof window === 'undefined' || renderedHeadings.length === 0) return;

        setHasHydratedState(false);
        try {
            const raw = localStorage.getItem(storageKey);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed.bookmarks)) {
                    setBookmarkedHeadings(new Set(parsed.bookmarks));
                }
                if (Array.isArray(parsed.completed)) {
                    setCompletedHeadings(new Set(parsed.completed));
                }
                const savedIdx = Number(parsed.lastTopicIndex);
                if (Number.isFinite(savedIdx) && savedIdx > 0 && savedIdx < renderedHeadings.length) {
                    setActiveHeadingIndex(savedIdx);
                    setResumedBanner(savedIdx + 1);
                    setTimeout(() => {
                        const el = document.getElementById(`enotes-topic-${savedIdx}`);
                        if (el) {
                            el.scrollIntoView({ behavior: 'auto', block: 'start' });
                        }
                    }, 80);
                    setTimeout(() => setResumedBanner(null), 3200);
                }
            }
        } catch {
            // Ignore malformed storage entries
        }
        setHasHydratedState(true);
    }, [storageKey, renderedHeadings.length]);

    // Persist bookmarks, completed topics & reading position cleanly
    useEffect(() => {
        if (!hasHydratedState || typeof window === 'undefined' || renderedHeadings.length === 0) return;
        try {
            localStorage.setItem(storageKey, JSON.stringify({
                lastTopicIndex: activeHeadingIndex,
                bookmarks: Array.from(bookmarkedHeadings),
                completed: Array.from(completedHeadings),
                updatedAt: Date.now()
            }));
        } catch {
            // Ignore storage quota errors
        }
    }, [hasHydratedState, storageKey, activeHeadingIndex, bookmarkedHeadings, completedHeadings, renderedHeadings.length]);

    // Keep active item visible inside the TOC sidebar
    useEffect(() => {
        if (!tocListRef.current) return;
        const activeEl = tocListRef.current.querySelector(`[data-toc-index="${activeHeadingIndex}"]`);
        if (activeEl && typeof activeEl.scrollIntoView === 'function') {
            activeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
    }, [activeHeadingIndex]);

    const activeHeading = renderedHeadings[activeHeadingIndex] || renderedHeadings[0] || null;
    const isProgrammaticScroll = useRef(false);
    const [scrollProgress, setScrollProgress] = useState(0);

    const scrollToTopic = (idx, anchorId = null) => {
        if (idx < 0 || idx >= renderedHeadings.length) return;
        setActiveHeadingIndex(idx);
        setShowMobileToc(false);
        isProgrammaticScroll.current = true;
        requestAnimationFrame(() => {
            const el = document.getElementById(anchorId || `enotes-topic-${idx}`);
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        });
        setTimeout(() => {
            isProgrammaticScroll.current = false;
        }, 750);
    };

    const handleScroll = (e) => {
        const container = e.currentTarget;
        if (!container) return;

        const { scrollTop, scrollHeight, clientHeight } = container;
        const maxScroll = scrollHeight - clientHeight;
        if (maxScroll > 0) {
            setScrollProgress(Math.min(100, Math.max(0, (scrollTop / maxScroll) * 100)));
        }

        if (isProgrammaticScroll.current) return;

        const containerRect = container.getBoundingClientRect();
        const threshold = containerRect.top + 130;

        let currentIdx = activeHeadingIndex;
        for (let i = 0; i < renderedHeadings.length; i++) {
            const el = document.getElementById(`enotes-topic-${i}`);
            if (el) {
                const rect = el.getBoundingClientRect();
                if (rect.top <= threshold) {
                    currentIdx = i;
                } else {
                    break;
                }
            }
        }
        if (currentIdx !== activeHeadingIndex) {
            setActiveHeadingIndex(currentIdx);
        }

        // Subheading scroll-spy within the active topic
        const subs = renderedHeadings[currentIdx]?.subHeadings || [];
        let currentSubId = null;
        for (let s = 0; s < subs.length; s++) {
            const subEl = document.getElementById(subs[s].id);
            if (subEl) {
                const sRect = subEl.getBoundingClientRect();
                if (sRect.top <= threshold + 25) {
                    currentSubId = subs[s].id;
                } else {
                    break;
                }
            }
        }
        if (currentSubId !== activeSubheadingId) {
            setActiveSubheadingId(currentSubId);
        }
    };

    // Keyboard navigation
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') {
                return;
            }
            if (presenterMode && activeTopicSlides.length > 0 && e.key === 'ArrowLeft') {
                e.preventDefault();
                if (slideIndex > 0) setSlideIndex((i) => i - 1);
                else if (activeHeadingIndex > 0) scrollToTopic(activeHeadingIndex - 1);
            } else if (presenterMode && activeTopicSlides.length > 0 && (e.key === 'ArrowRight' || e.key === ' ')) {
                e.preventDefault();
                if (slideIndex < activeTopicSlides.length - 1) setSlideIndex((i) => i + 1);
                else if (activeHeadingIndex < renderedHeadings.length - 1) scrollToTopic(activeHeadingIndex + 1);
            } else if (presenterMode && e.key === 'ArrowUp' && activeHeadingIndex > 0) {
                e.preventDefault();
                scrollToTopic(activeHeadingIndex - 1);
            } else if (presenterMode && e.key === 'ArrowDown' && activeHeadingIndex < renderedHeadings.length - 1) {
                e.preventDefault();
                scrollToTopic(activeHeadingIndex + 1);
            } else if (e.key === 'ArrowLeft' && activeHeadingIndex > 0) {
                scrollToTopic(activeHeadingIndex - 1);
            } else if (e.key === 'ArrowRight' && activeHeadingIndex < renderedHeadings.length - 1) {
                scrollToTopic(activeHeadingIndex + 1);
            } else if (presenterMode && (e.key === 'n' || e.key === 'N')) {
                setShowSpeakerNotes(v => !v);
            } else if (presenterMode && (e.key === 'l' || e.key === 'L')) {
                setPresenterTool(p => p === 'laser' ? 'none' : 'laser');
            } else if (presenterMode && (e.key === 'p' || e.key === 'P')) {
                setPresenterTool(p => p === 'pen' ? 'none' : 'pen');
            } else if (presenterMode && (e.key === 'c' || e.key === 'C')) {
                clearPresenterCanvas();
            } else if (e.key === 'Escape') {
                if (presenterMode && presenterTool !== 'none') setPresenterTool('none');
                else if (showTypographyMenu) setShowTypographyMenu(false);
                else if (showMobileToc) setShowMobileToc(false);
                else if (onClose && !isEmbedded) onClose();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [activeHeadingIndex, renderedHeadings.length, onClose, isEmbedded, showTypographyMenu, showMobileToc, presenterMode, presenterTool, activeTopicSlides.length, slideIndex]);

    useEffect(() => {
        if (!presenterMode) return;
        const resizeCanvas = () => {
            const canvas = presenterCanvasRef.current;
            if (!canvas) return;
            canvas.width = canvas.clientWidth || window.innerWidth;
            canvas.height = canvas.clientHeight || window.innerHeight;
        };
        resizeCanvas();
        window.addEventListener('resize', resizeCanvas);
        return () => window.removeEventListener('resize', resizeCanvas);
    }, [presenterMode]);

    useEffect(() => {
        const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', onFsChange);
        return () => document.removeEventListener('fullscreenchange', onFsChange);
    }, []);

    const toggleBookmark = (key) => {
        setBookmarkedHeadings(prev => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    const toggleCompleted = (key) => {
        setCompletedHeadings(prev => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    const toggleFullscreen = () => {
        if (!containerRef.current) return;
        if (!document.fullscreenElement) {
            containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
        } else {
            document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
        }
    };

    const stepTextZoom = (dir) => {
        setTextZoom((prev) => {
            let idx = ZOOM_STEPS.findIndex((s) => Math.abs(s - prev) < 0.02);
            if (idx === -1) idx = 2;
            const next = ZOOM_STEPS[Math.max(0, Math.min(ZOOM_STEPS.length - 1, idx + dir))];
            if (typeof window !== 'undefined') {
                localStorage.setItem('enotes_text_zoom', String(next));
            }
            return next;
        });
    };

    const resetTextZoom = () => {
        setTextZoom(1);
        if (typeof window !== 'undefined') {
            localStorage.setItem('enotes_text_zoom', '1');
        }
    };

    const changeFontFamily = (family) => {
        setFontFamily(family);
        if (typeof window !== 'undefined') {
            localStorage.setItem('enotes_font_family', family);
        }
    };

    const changeReadingTheme = (theme) => {
        setReadingTheme(theme);
        if (typeof window !== 'undefined') {
            localStorage.setItem('enotes_reading_theme', theme);
        }
    };

    const getFontFamilyClass = () => {
        switch (fontFamily) {
            case 'comic': return 'enotes-font-comic';
            case 'kalam': return 'enotes-font-kalam';
            default: return 'enotes-font-sans';
        }
    };

    const handleSyncFromMaster = async () => {
        if (!isAdmin || !eNotesData?.master_key || syncingMaster) return;
        const ok = window.confirm(
            `⚠️ Sync from Master eNote (${eNotesData.master_key})?\n\n` +
            `This will pull the Master eNote from Course #275/#276 and update all linked exam courses.\n\n` +
            `Only proceed if your latest edits are saved in the Master (#275/#276). Continue?`
        );
        if (!ok) return;
        setSyncingMaster(true);
        try {
            const res = await fetch('/api/admin/master-enotes/sync', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ masterKey: eNotesData.master_key }),
            });
            const data = await res.json();
            if (data.success) {
                alert(data.message || 'Synced to all linked exam courses!');
            } else {
                alert(data.error || 'Sync failed');
            }
        } catch (err) {
            alert('Error syncing: ' + err.message);
        } finally {
            setSyncingMaster(false);
        }
    };

    const handlePrintPdf = () => {
        if (!isAdmin || !printContentRef.current || typeof window === 'undefined') return;
        const printWindow = window.open('', '_blank', 'width=1024,height=768');
        if (!printWindow) {
            alert('Please allow pop-ups to print or save as PDF.');
            return;
        }
        const rawDocTitle = eNotesData?.title || content?.title || 'eNotes';
        const docTitle = String(rawDocTitle).replace(/\s*[—–-]\s*Comprehensive\s+eNotes$/i, '').trim();
        const academyName = (institute?.name || 'Mahesh IES Academy').replace(/</g, '&lt;');
        const academySlogan = (institute?.slogan || 'Best Coaching Academy for Engineers').replace(/</g, '&lt;');
        const academyPhone = (institute?.phone || '+91 7658951142').replace(/</g, '&lt;');
        const origin = window.location.origin;
        const stylesHtml = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
            .map(el => {
                if (el.tagName === 'LINK') {
                    const clone = el.cloneNode(true);
                    const href = el.getAttribute('href');
                    if (href && href.startsWith('/')) clone.setAttribute('href', `${origin}${href}`);
                    return clone.outerHTML;
                }
                return el.outerHTML;
            })
            .join('\n');

        printWindow.document.open();
        printWindow.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <base href="${origin}/" />
  <title>${String(docTitle).replace(/</g, '&lt;')}</title>
  ${stylesHtml}
  <style>
    @page { size: A4; margin: 12mm 14mm 18mm 14mm; }
    html, body { background: #ffffff !important; color: #0f172a !important; }
    .enotes-print-root { max-width: 100% !important; margin: 0 auto !important; padding: 0 !important; }
    .enotes-print-footer {
      border-top: 1px solid #94a3b8;
      padding: 6px 0 0 0;
      margin-top: 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
      color: #475569;
      background: #ffffff;
    }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .enotes-print-footer {
        position: fixed;
        bottom: 0;
        left: 0;
        right: 0;
        margin-top: 0;
        padding: 6px 0;
        background: #ffffff !important;
      }
    }
    .enotes-print-body * { box-shadow: none !important; }
    .enotes-print-body .enotes-takeaways-box {
      background: #fff8f8 !important;
      background-image: none !important;
      border-color: #fecaca !important;
      border-left-color: #dc2626 !important;
      color: #0f172a !important;
    }
    .enotes-print-body .enotes-takeaways-box li,
    .enotes-print-body .enotes-takeaways-box span,
    .enotes-print-body .enotes-takeaways-box p { color: #0f172a !important; }
    .enotes-print-body .katex-display-container,
    .enotes-print-body .katex-container:has(.katex-display),
    .enotes-print-body blockquote,
    .enotes-print-body pre {
      background: #f8fafc !important;
      background-image: none !important;
      border-color: #cbd5e1 !important;
      color: #0f172a !important;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .enotes-print-body button { display: none !important; }
    .enotes-print-body section { break-inside: auto; page-break-inside: auto; }
    .enotes-print-body h1, .enotes-print-body h2, .enotes-print-body h3, .enotes-print-body h4 { break-after: avoid; page-break-after: avoid; }
    .enotes-print-body table { width: 100% !important; table-layout: auto !important; border-collapse: collapse; margin: 10px 0; }
    .enotes-print-body th, .enotes-print-body td { border: 1px solid #cbd5e1; padding: 6px 8px; }
    .enotes-print-body tr { break-inside: avoid; page-break-inside: avoid; }
    .enotes-print-root .katex-container,
    .enotes-print-root .katex-display-container,
    .enotes-print-root .katex-display,
    .enotes-print-root .katex,
    .enotes-print-root .table-responsive-wrapper,
    .enotes-print-root .overflow-x-auto {
      overflow: visible !important;
      overflow-x: visible !important;
      overflow-y: visible !important;
      max-width: none !important;
    }
    .enotes-print-root .katex-display > .katex,
    .enotes-print-root .katex-display > .katex > .katex-html {
      display: inline !important;
      white-space: normal !important;
    }
    .enotes-print-root .katex,
    .enotes-print-root .katex * {
      color: #0f172a !important;
      visibility: visible !important;
      opacity: 1 !important;
    }
    .enotes-print-root td .katex-container,
    .enotes-print-root td .katex {
      display: inline !important;
      white-space: normal !important;
    }
  </style>
</head>
<body>
  <div class="enotes-print-root ${getFontFamilyClass()}">
    <div class="enotes-print-body">
      <div style="border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:16px;">
        ${chapterTitle ? `<div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#64748b;letter-spacing:0.06em;">${String(chapterTitle).replace(/</g, '&lt;')}</div>` : ''}
        <h1 style="font-size:20px;font-weight:800;margin:4px 0 0 0;color:#0f172a;">${String(docTitle).replace(/</g, '&lt;')}</h1>
      </div>
      ${printContentRef.current.innerHTML}
    </div>
    <div class="enotes-print-footer">
      <div><strong style="color:#0f172a;">${academyName}</strong> <span style="color:#94a3b8;">&bull;</span> <span>${academySlogan}</span></div>
      <div style="font-weight:700;color:#0f172a;">Phone / WhatsApp: ${academyPhone}</div>
    </div>
  </div>
</body>
</html>`);
        printWindow.document.close();

        const triggerPrint = () => {
            try {
                printWindow.focus();
                printWindow.print();
            } catch {
                // ignore if window closed
            }
        };

        // Wait for stylesheets and KaTeX web fonts to finish loading before snapshotting PDF
        const waitForAssets = async () => {
            try {
                const links = Array.from(printWindow.document.querySelectorAll('link[rel="stylesheet"]'));
                await Promise.all(
                    links.map(link => new Promise(resolve => {
                        if (link.sheet) return resolve();
                        link.addEventListener('load', resolve, { once: true });
                        link.addEventListener('error', resolve, { once: true });
                        setTimeout(resolve, 1500);
                    }))
                );
                if (printWindow.document.fonts && printWindow.document.fonts.ready) {
                    await Promise.race([
                        printWindow.document.fonts.ready,
                        new Promise(resolve => setTimeout(resolve, 1500)),
                    ]);
                }
            } catch {
                // fallback to timeout
            }
            setTimeout(triggerPrint, 200);
        };
        waitForAssets();
    };

    // Filtered outline & optional filtered main view
    const tocFilteredItems = useMemo(() => {
        const query = tocSearch.trim().toLowerCase();
        return renderedHeadings.filter((h) => {
            if (tocFilter === 'bookmarked' && !bookmarkedHeadings.has(h.topicKey)) return false;
            if (tocFilter === 'high-yield' && !h.hasTakeaways && !/high/i.test(h.tag || '') && !(h.pyqCount > 0)) return false;
            if (tocFilter === 'unread' && (h.isDividerOnly || completedHeadings.has(h.topicKey))) return false;
            if (query) {
                const subText = (h.subHeadings || []).map(s => s.title).join(' ');
                const hay = `${h.heading || ''} ${h.summary || ''} ${h.tag || ''} ${subText}`.toLowerCase();
                if (!hay.includes(query)) return false;
            }
            return true;
        });
    }, [renderedHeadings, tocSearch, tocFilter, bookmarkedHeadings, completedHeadings]);

    const mainVisibleItems = useMemo(() => {
        if (!focusFilterInMain || tocFilter === 'all') return renderedHeadings;
        return tocFilteredItems;
    }, [renderedHeadings, focusFilterInMain, tocFilter, tocFilteredItems]);

    const bookmarkedCount = useMemo(
        () => renderedHeadings.reduce((acc, h) => acc + (bookmarkedHeadings.has(h.topicKey) ? 1 : 0), 0),
        [renderedHeadings, bookmarkedHeadings]
    );

    const studyTopicsCount = useMemo(
        () => renderedHeadings.filter((h) => !h.isDividerOnly).length,
        [renderedHeadings]
    );

    const completedCount = useMemo(
        () => renderedHeadings.reduce((acc, h) => acc + (!h.isDividerOnly && completedHeadings.has(h.topicKey) ? 1 : 0), 0),
        [renderedHeadings, completedHeadings]
    );

    const theme = THEME_CONFIG[readingTheme] || THEME_CONFIG.light;

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[420px] bg-slate-50 p-8 rounded-2xl">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-600 mb-3"></div>
                <p className="text-sm font-medium text-slate-600">Loading interactive eNotes...</p>
            </div>
        );
    }

    if (error || !activeHeading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[380px] bg-white p-8 rounded-2xl border border-slate-200 text-center">
                <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mb-3">
                    <FileText size={24} />
                </div>
                <h3 className="text-base font-bold text-slate-800 mb-1">No Notes Content Found</h3>
                <p className="text-xs text-slate-500 max-w-sm mb-4">
                    {error || 'This eNotes module does not contain any structured topics yet.'}
                </p>
                {onClose && !isEmbedded && (
                    <button
                        onClick={onClose}
                        className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800"
                    >
                        Close Viewer
                    </button>
                )}
            </div>
        );
    }

    const totalHeadings = renderedHeadings.length;
    const isFirst = activeHeadingIndex === 0;
    const isLast = activeHeadingIndex === totalHeadings - 1;
    const activeBookmarked = bookmarkedHeadings.has(activeHeading.topicKey);

    const renderTocContent = (isDrawer = false) => (
        <div className="flex flex-col h-full">
            {/* Search Box */}
            <div className={`p-3 border-b ${readingTheme === 'dark' ? 'border-slate-800' : readingTheme === 'sepia' ? 'border-[#e4d5bc]' : 'border-slate-100'}`}>
                <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            {isQrc ? '⚡ QRC Outline' : 'Outline'}
                        </span>
                        {studyTopicsCount > 0 && (
                            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full border ${theme.mutedBg}`}>
                                {completedCount}/{studyTopicsCount} read
                            </span>
                        )}
                    </div>
                    {isDrawer && (
                        <button
                            onClick={() => setShowMobileToc(false)}
                            className="p-1 rounded-md hover:bg-slate-200/50 cursor-pointer"
                            title="Close outline"
                        >
                            <X size={16} />
                        </button>
                    )}
                </div>

                <div className="relative">
                    <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="text"
                        value={tocSearch}
                        onChange={(e) => setTocSearch(e.target.value)}
                        placeholder={`Search ${totalHeadings} topics...`}
                        className={`w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border outline-none transition-colors ${
                            readingTheme === 'dark'
                                ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-blue-500'
                                : readingTheme === 'sepia'
                                    ? 'bg-[#fffdf7] border-[#dfd0b8] text-[#3d3021] placeholder:text-[#9c8669] focus:border-amber-600'
                                    : 'bg-slate-50 border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-blue-500'
                        }`}
                    />
                    {tocSearch && (
                        <button
                            onClick={() => setTocSearch('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                            <X size={12} />
                        </button>
                    )}
                </div>

                {/* Filter Chips */}
                <div className="flex flex-wrap items-center gap-1 mt-2">
                    {[
                        { key: 'all', label: 'All' },
                        { key: 'bookmarked', label: `Saved (${bookmarkedCount})` },
                        { key: 'high-yield', label: 'High-Yield' },
                        { key: 'unread', label: 'Unread' }
                    ].map(tab => {
                        const active = tocFilter === tab.key;
                        return (
                            <button
                                key={tab.key}
                                onClick={() => {
                                    setTocFilter(tab.key);
                                    if (tab.key === 'all') setFocusFilterInMain(false);
                                }}
                                className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border transition-colors cursor-pointer ${
                                    active
                                        ? 'bg-blue-600 border-blue-600 text-white'
                                        : `${theme.mutedBg} hover:opacity-90`
                                }`}
                            >
                                {tab.label}
                            </button>
                        );
                    })}
                    <button
                        onClick={() => {
                            setOnlyTakeawaysMode(v => !v);
                            if (takeawaysCollapsed) setTakeawaysCollapsed(false);
                        }}
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border transition-colors cursor-pointer ${
                            onlyTakeawaysMode
                                ? 'bg-rose-600 border-rose-600 text-white'
                                : `${theme.mutedBg} hover:opacity-90`
                        }`}
                        title="Show only High-Yield Exam Takeaways for rapid revision"
                    >
                        Revision Mode
                    </button>
                </div>

                {tocFilter !== 'all' && (
                    <button
                        onClick={() => setFocusFilterInMain(v => !v)}
                        className={`mt-2 w-full py-1 px-2 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                            focusFilterInMain
                                ? 'bg-amber-50 border-amber-300 text-amber-800'
                                : `${theme.mutedBg}`
                        }`}
                    >
                        <Check size={11} />
                        <span>{focusFilterInMain ? 'Showing filtered topics only' : `Show only matching (${tocFilteredItems.length})`}</span>
                    </button>
                )}
            </div>

            {/* Topic Items */}
            <div ref={!isDrawer ? tocListRef : null} className="flex-1 overflow-y-auto p-2 space-y-0.5">
                {tocFilteredItems.length === 0 ? (
                    <div className="text-center py-8 px-3">
                        <p className={`text-xs ${theme.subtext}`}>No matching topics</p>
                    </div>
                ) : (
                    tocFilteredItems.map((h) => {
                        const isActive = h.index === activeHeadingIndex;
                        const isSaved = bookmarkedHeadings.has(h.topicKey);
                        const isDone = completedHeadings.has(h.topicKey);
                        const isPartHeader = h.isPartBanner || (h.isDividerOnly && !h.isSubLevel);
                        const isSectionHeading = h.isMajorNumbered || isPartHeader;
                        const matchingSubs = (h.subHeadings || []).filter(s => {
                            if (!tocSearch.trim()) return isActive;
                            return s.title.toLowerCase().includes(tocSearch.trim().toLowerCase()) || isActive;
                        });

                        return (
                            <div key={h.topicKey} className={isPartHeader ? 'mt-2.5 first:mt-0' : ''}>
                                <button
                                    data-toc-index={h.index}
                                    onClick={() => {
                                        if (focusFilterInMain) {
                                            setFocusFilterInMain(false);
                                            setTimeout(() => scrollToTopic(h.index), 40);
                                        } else {
                                            scrollToTopic(h.index);
                                        }
                                    }}
                                    className={`w-full text-left rounded-lg px-2.5 py-1.5 transition-all cursor-pointer flex items-start gap-2 ${
                                        isPartHeader
                                            ? 'font-extrabold tracking-tight border-b rounded-none pb-1.5 mb-0.5 ' + (readingTheme === 'dark' ? 'border-slate-800' : readingTheme === 'sepia' ? 'border-[#e4d5bc]' : 'border-slate-100')
                                            : isSectionHeading
                                                ? 'mt-1 font-bold'
                                                : h.isSubLevel
                                                    ? 'pl-5 font-medium'
                                                    : 'font-semibold'
                                    } ${
                                        isActive
                                            ? readingTheme === 'dark'
                                                ? 'bg-blue-900/50 text-blue-200 ring-1 ring-blue-700/60'
                                                : readingTheme === 'sepia'
                                                    ? 'bg-amber-100/90 text-[#3d3021] ring-1 ring-amber-300'
                                                    : 'bg-blue-50 text-blue-800 ring-1 ring-blue-200'
                                            : readingTheme === 'dark'
                                                ? 'text-slate-300 hover:bg-slate-800/80'
                                                : readingTheme === 'sepia'
                                                    ? 'text-[#4e3d2a] hover:bg-[#f1e5d0]'
                                                    : 'text-slate-700 hover:bg-slate-100'
                                    }`}
                                >
                                    {h.tocTitle.prefix && (
                                        <span className={`text-[10px] mt-0.5 shrink-0 w-4 text-right tabular-nums ${theme.subtext}`}>
                                            {h.tocTitle.prefix}
                                        </span>
                                    )}
                                    <span className={`flex-1 line-clamp-2 ${
                                        isPartHeader
                                            ? 'text-[11px] uppercase tracking-wide ' + (readingTheme === 'dark' ? 'text-rose-300' : 'text-red-700')
                                            : isSectionHeading
                                                ? 'text-xs'
                                                : 'text-[11.5px] leading-snug'
                                    }`}>
                                        {formatOutlineText(h.tocTitle.label)}
                                    </span>
                                    <span className="flex items-center gap-1 shrink-0 mt-0.5">
                                        {h.pyqCount > 0 && (
                                            <span className="text-[9px] font-bold px-1 py-0.2 rounded bg-amber-500/15 text-amber-700">
                                                PYQ
                                            </span>
                                        )}
                                        {isSaved && <Bookmark size={11} className="text-red-500 fill-red-500" />}
                                        {isDone && !h.isDividerOnly && <CheckCircle2 size={11} className="text-emerald-600" />}
                                    </span>
                                </button>

                                {matchingSubs.length > 0 && (
                                    <div className={`ml-3.5 pl-2.5 my-0.5 border-l space-y-0.5 ${
                                        readingTheme === 'dark' ? 'border-slate-700' : readingTheme === 'sepia' ? 'border-[#dfd0b8]' : 'border-slate-200'
                                    }`}>
                                        {matchingSubs.map((sub) => {
                                            const isH4 = sub.level === 4;
                                            const isSubActive = activeSubheadingId === sub.id;
                                            return (
                                                <button
                                                    key={sub.id}
                                                    onClick={() => {
                                                        setActiveSubheadingId(sub.id);
                                                        scrollToTopic(h.index, sub.id);
                                                    }}
                                                    className={`w-full text-left py-1 rounded-md leading-snug transition-colors cursor-pointer line-clamp-2 ${
                                                        isH4
                                                            ? 'pl-4 pr-2 text-[10.5px] font-normal'
                                                            : 'px-2 mt-0.5 first:mt-0 text-[11px] font-semibold'
                                                    } ${
                                                        isSubActive
                                                            ? readingTheme === 'dark'
                                                                ? 'bg-blue-900/40 text-blue-300 font-bold'
                                                                : readingTheme === 'sepia'
                                                                    ? 'bg-amber-200/70 text-[#1e40af] font-bold'
                                                                    : 'bg-blue-50 text-blue-700 font-bold'
                                                            : readingTheme === 'dark'
                                                                ? isH4
                                                                    ? 'text-slate-400 hover:text-blue-300 hover:bg-slate-800/60'
                                                                    : 'text-slate-300 hover:text-blue-300 hover:bg-slate-800/60'
                                                                : readingTheme === 'sepia'
                                                                    ? isH4
                                                                        ? 'text-[#7c6951] hover:text-[#1e40af] hover:bg-[#f1e5d0]'
                                                                        : 'text-[#554430] hover:text-[#1e40af] hover:bg-[#f1e5d0]'
                                                                    : isH4
                                                                        ? 'text-slate-500 hover:text-blue-700 hover:bg-slate-100'
                                                                        : 'text-slate-700 hover:text-blue-700 hover:bg-slate-100'
                                                    }`}
                                                >
                                                    {formatOutlineText(isH4 ? `· ${sub.title}` : sub.title)}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );

    return (
        <div
            ref={containerRef}
            onMouseMove={presenterMode && presenterTool === 'laser' ? (e) => {
                if (laserRef.current) {
                    laserRef.current.style.display = 'block';
                    laserRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%)`;
                }
            } : undefined}
            onMouseLeave={presenterMode && presenterTool === 'laser' ? () => {
                if (laserRef.current) laserRef.current.style.display = 'none';
            } : undefined}
            className={`flex flex-col font-sans transition-colors duration-200 ${theme.wrapper} ${
                isEmbedded
                    ? 'w-full rounded-2xl border border-slate-200 shadow-sm min-h-[680px]'
                    : 'fixed inset-0 z-[99999] h-screen w-screen overflow-hidden'
            } ${presenterMode && presenterTool === 'laser' ? 'cursor-none' : ''}`}
        >
            {/* Slim Adaptive Top Header (or Branded Presenter Header) */}
            {presenterMode ? (
                <header className="bg-[#0B2C5D] text-white shrink-0 px-6 py-2.5 z-30 flex items-center justify-between gap-4 shadow-md">
                    <div className="min-w-0 flex items-center gap-2 text-sm sm:text-base font-extrabold tracking-wide uppercase truncate">
                        <span className="shrink-0 text-amber-300">
                            {/general studies|gs|polity|history|geography|economy|aptitude|mental ability|அலகு/i.test(`${eNotesData?.title || ''} ${content?.title || ''} ${chapterTitle || ''}`)
                                ? 'GENERAL STUDIES'
                                : 'CIVIL ENGINEERING'}
                        </span>
                        <span className="opacity-60">•</span>
                        <span className="truncate text-white">
                            {String(eNotesData?.title || content?.title || chapterTitle || 'eNotes').replace(/^\s*\d+\.\s*/, '').replace(/\s*[—–-]\s*Comprehensive\s+eNotes$/i, '').trim()}
                        </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <div className="bg-[#F59E0B] text-[#0B1B36] px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-extrabold max-w-xl truncate shadow-sm inline-flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse shrink-0" title="Live Teaching" />
                            <span className="truncate">
                                {activeTopicSlides.length > 0
                                    ? `Slide ${slideIndex + 1}/${activeTopicSlides.length}${activeSlide?.title ? ` • ${activeSlide.title}` : ''}`
                                    : `${activeHeadingIndex + 1}/${totalHeadings}${(() => {
                                        const sub = renderedHeadings[activeHeadingIndex]?.subHeadings?.find(s => s.id === activeSubheadingId)?.title;
                                        return sub ? ` • ${sub}` : '';
                                    })()}`}
                            </span>
                        </div>
                        {activeTopicSlides.length > 0 && (
                            <div className="flex items-center gap-1 opacity-60 hover:opacity-100 transition-opacity duration-200">
                                <button
                                    onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
                                    disabled={slideIndex <= 0}
                                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 text-white cursor-pointer transition-colors"
                                    title="Previous Slide (←)"
                                >
                                    <ChevronLeft size={15} />
                                </button>
                                <button
                                    onClick={() => {
                                        if (!activeSlide?.audioUrl) return;
                                        if (isSlideAutoPlaying) {
                                            setIsSlideAutoPlaying(false);
                                            slideAudioRef.current?.pause();
                                        } else {
                                            setIsSlideAutoPlaying(true);
                                        }
                                    }}
                                    disabled={!activeSlide?.audioUrl}
                                    className={`p-1.5 rounded-lg cursor-pointer transition-colors disabled:opacity-30 ${
                                        isSlideAutoPlaying ? 'bg-emerald-500 text-white' : 'bg-white/10 hover:bg-white/20 text-white'
                                    }`}
                                    title={isSlideAutoPlaying ? 'Pause Synced Audio' : 'Play Synced Slides'}
                                >
                                    {isSlideAutoPlaying ? <Pause size={15} /> : <Play size={15} />}
                                </button>
                                <button
                                    onClick={() => setSlideIndex((i) => Math.min(activeTopicSlides.length - 1, i + 1))}
                                    disabled={slideIndex >= activeTopicSlides.length - 1}
                                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 text-white cursor-pointer transition-colors"
                                    title="Next Slide (→ / Space)"
                                >
                                    <ChevronRight size={15} />
                                </button>
                                <button
                                    onClick={() => setShowSpeakerNotes(v => !v)}
                                    className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                                        showSpeakerNotes ? 'bg-amber-400 text-slate-950' : 'bg-white/10 hover:bg-white/20 text-white'
                                    }`}
                                    title="Toggle Speaker Notes (N)"
                                >
                                    <FileText size={15} />
                                </button>
                            </div>
                        )}
                        <div className="flex items-center gap-1 opacity-35 hover:opacity-100 transition-opacity duration-200">
                            <button
                                onClick={() => setPresenterTool(p => p === 'laser' ? 'none' : 'laser')}
                                className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                                    presenterTool === 'laser' ? 'bg-red-600 text-white' : 'bg-white/10 hover:bg-white/20 text-white'
                                }`}
                                title="Red Laser Pointer (L)"
                            >
                                <CircleDot size={15} />
                            </button>
                            <button
                                onClick={() => setPresenterTool(p => p === 'pen' ? 'none' : 'pen')}
                                className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                                    presenterTool === 'pen' ? 'bg-amber-400 text-slate-950' : 'bg-white/10 hover:bg-white/20 text-white'
                                }`}
                                title="Highlighter Pen (P)"
                            >
                                <PenTool size={15} />
                            </button>
                            <button
                                onClick={clearPresenterCanvas}
                                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors"
                                title="Clear Drawings (C)"
                            >
                                <Eraser size={15} />
                            </button>
                            <button
                                onClick={togglePresenterMode}
                                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors"
                                title="Exit Presenter Mode"
                            >
                                <X size={15} />
                            </button>
                        </div>
                    </div>
                </header>
            ) : (
            <header className={`border-b shadow-2xs shrink-0 px-2.5 py-1.5 sm:px-5 sm:py-2 z-30 ${theme.header}`}>
                <div className="flex items-center justify-between gap-2">
                    {/* Left: Close / Outline Toggle / Title + Compact Topic Jump */}
                    <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                        {onClose && !isEmbedded && (
                            <button
                                onClick={onClose}
                                className="p-1.5 rounded-lg hover:bg-slate-500/10 transition-colors cursor-pointer shrink-0"
                                title="Close eNotes (Esc)"
                            >
                                <ArrowLeft size={17} />
                            </button>
                        )}

                        {/* Desktop Sidebar Toggle */}
                        <button
                            onClick={() => setShowDesktopToc(v => !v)}
                            className={`hidden lg:flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                                showDesktopToc ? 'bg-blue-600 text-white border-blue-600' : theme.mutedBg
                            }`}
                            title={showDesktopToc ? 'Hide Outline' : 'Show Outline'}
                        >
                            <PanelLeft size={14} />
                            <span>Outline</span>
                        </button>

                        {/* Mobile/Tablet Drawer Toggle */}
                        <button
                            onClick={() => setShowMobileToc(true)}
                            className={`lg:hidden flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-semibold cursor-pointer shrink-0 ${theme.mutedBg}`}
                            title="Open Topics Outline"
                        >
                            <List size={14} />
                            <span className="hidden xs:inline">Topics</span>
                        </button>

                        <div className="hidden md:flex flex-col min-w-0 max-w-xs lg:max-w-sm">
                            <div className="flex items-center gap-1.5">
                                {isQrc ? (
                                    <span className="text-[10px] font-extrabold tracking-wider text-amber-700 uppercase bg-amber-500/15 border border-amber-500/40 px-2 py-0.2 rounded inline-flex items-center gap-1 shadow-2xs">
                                        <Zap size={10} className="fill-amber-600 text-amber-600" /> QRC Matrix
                                    </span>
                                ) : (
                                    <span className="text-[10px] font-bold tracking-wider text-red-600 uppercase bg-red-500/10 border border-red-500/25 px-1.5 py-0.2 rounded">
                                        eNotes
                                    </span>
                                )}
                                {chapterTitle && (
                                    <span className={`text-[11px] truncate ${theme.subtext}`}>
                                        {chapterTitle}
                                    </span>
                                )}
                            </div>
                            <h2 className="text-xs font-bold truncate">
                                {String(eNotesData?.title || content?.title || (isQrc ? 'Quick Revision Chart' : 'Interactive eNotes')).replace(/\s*[—–-]\s*Comprehensive\s+eNotes$/i, '').trim()}
                            </h2>
                        </div>

                        {/* Compact Quick-Jump Topic Select */}
                        <div className="flex-1 min-w-0 max-w-xs sm:max-w-sm md:max-w-md">
                            <select
                                id="heading-dropdown"
                                value={activeHeadingIndex}
                                onChange={(e) => scrollToTopic(Number(e.target.value))}
                                className={`w-full border rounded-lg py-1 px-2 text-xs font-semibold cursor-pointer truncate ${theme.mutedBg}`}
                            >
                                {renderedHeadings.map((h, idx) => (
                                    <option key={h.topicKey} value={idx}>
                                        ({idx + 1}/{totalHeadings}) {formatOutlineText(h.tocTitle.full)}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Right: Topic Stepping, Save, Unified Aa Typography & Fullscreen */}
                    <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                        <button
                            onClick={() => scrollToTopic(Math.max(0, activeHeadingIndex - 1))}
                            disabled={isFirst}
                            className={`p-1 sm:px-2 sm:py-1 text-xs font-semibold rounded-md border disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer flex items-center ${theme.mutedBg}`}
                            title="Previous Topic (←)"
                        >
                            <ChevronLeft size={14} />
                            <span className="hidden xl:inline ml-0.5">Prev</span>
                        </button>

                        <span className={`text-[11px] font-bold px-1 whitespace-nowrap tabular-nums ${theme.subtext}`}>
                            {activeHeadingIndex + 1}/{totalHeadings}
                        </span>

                        <button
                            onClick={() => scrollToTopic(Math.min(totalHeadings - 1, activeHeadingIndex + 1))}
                            disabled={isLast}
                            className="p-1 sm:px-2 sm:py-1 text-xs font-semibold rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer flex items-center"
                            title="Next Topic (→)"
                        >
                            <span className="hidden xl:inline mr-0.5">Next</span>
                            <ChevronRight size={14} />
                        </button>

                        {/* Audio Revision Listen Toggle (when audio tracks exist) */}
                        {audioTracks.length > 0 && (
                            <button
                                onClick={() => {
                                    if (showAudioPlayer) {
                                        if (audioRef.current) audioRef.current.pause();
                                        setShowAudioPlayer(false);
                                    } else {
                                        const currentTrack = audioTracks.find((t) => t.index === activeHeadingIndex) || audioTracks[0];
                                        playTopicAudio(currentTrack.index);
                                    }
                                }}
                                className={`flex items-center gap-1 px-2 py-1 rounded-md border text-xs font-bold cursor-pointer transition-colors ${
                                    showAudioPlayer
                                        ? 'bg-indigo-600 border-indigo-600 text-white'
                                        : 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                                }`}
                                title="Listen to Audio Revision"
                            >
                                <Headphones size={13} />
                                <span className="hidden sm:inline">Listen</span>
                            </button>
                        )}

                        {/* Current Topic Quick Bookmark */}
                        <button
                            onClick={() => toggleBookmark(activeHeading.topicKey)}
                            className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
                                activeBookmarked
                                    ? 'bg-red-500/15 border-red-400 text-red-600'
                                    : theme.mutedBg
                            }`}
                            title={activeBookmarked ? 'Remove bookmark' : 'Bookmark current topic'}
                        >
                            <Bookmark size={14} className={activeBookmarked ? 'fill-current' : ''} />
                        </button>

                        {/* Unified Aa Typography & Theme Popover (Available on both Mobile & Desktop) */}
                        <div className="relative" ref={typographyMenuRef}>
                            <button
                                onClick={() => setShowTypographyMenu(v => !v)}
                                className={`flex items-center gap-1 px-2 py-1 rounded-md border text-xs font-bold cursor-pointer transition-colors ${
                                    showTypographyMenu ? 'bg-blue-600 border-blue-600 text-white' : theme.mutedBg
                                }`}
                                title="Reading Appearance (Font, Size, Theme)"
                            >
                                <Type size={13} />
                                <span>Aa</span>
                            </button>

                            {showTypographyMenu && (
                                <div className={`absolute right-0 mt-2 w-64 rounded-2xl border p-3.5 z-50 ${theme.popover}`}>
                                    {/* Theme Selector */}
                                    <div className="mb-3">
                                        <p className={`text-[10px] font-bold uppercase tracking-wider mb-1.5 ${theme.subtext}`}>
                                            Reading Theme
                                        </p>
                                        <div className="grid grid-cols-3 gap-1.5">
                                            {[
                                                { key: 'light', label: 'White', icon: Sun, swatch: 'bg-white text-slate-900 border-slate-300' },
                                                { key: 'sepia', label: 'Sepia', icon: BookOpen, swatch: 'bg-[#f6efe2] text-[#3d3021] border-[#d6c2a3]' },
                                                { key: 'dark', label: 'Night', icon: Moon, swatch: 'bg-slate-900 text-slate-100 border-slate-700' },
                                            ].map(t => {
                                                const Icon = t.icon;
                                                const active = readingTheme === t.key;
                                                return (
                                                    <button
                                                        key={t.key}
                                                        onClick={() => changeReadingTheme(t.key)}
                                                        className={`py-1.5 px-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-all ${t.swatch} ${
                                                            active ? 'ring-2 ring-blue-500 ring-offset-1' : 'opacity-80 hover:opacity-100'
                                                        }`}
                                                    >
                                                        <Icon size={12} />
                                                        <span>{t.label}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* Text Zoom */}
                                    <div className="mb-3">
                                        <p className={`text-[10px] font-bold uppercase tracking-wider mb-1.5 ${theme.subtext}`}>
                                            Text Zoom
                                        </p>
                                        <div className="grid grid-cols-3 gap-1">
                                            <button
                                                type="button"
                                                onClick={() => stepTextZoom(-1)}
                                                disabled={textZoom <= ZOOM_STEPS[0]}
                                                className={`py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors disabled:opacity-35 ${theme.mutedBg}`}
                                                title="Decrease text size"
                                            >
                                                A-
                                            </button>
                                            <button
                                                type="button"
                                                onClick={resetTextZoom}
                                                className="py-1.5 rounded-lg border border-blue-600 bg-blue-600 text-white text-xs font-bold cursor-pointer tabular-nums"
                                                title="Reset zoom to 100%"
                                            >
                                                {Math.round(textZoom * 100)}%
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => stepTextZoom(1)}
                                                disabled={textZoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
                                                className={`py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors disabled:opacity-35 ${theme.mutedBg}`}
                                                title="Increase text size"
                                            >
                                                A+
                                            </button>
                                        </div>
                                    </div>

                                    {/* Handwriting / Standard Font */}
                                    <div>
                                        <p className={`text-[10px] font-bold uppercase tracking-wider mb-1.5 ${theme.subtext}`}>
                                            Font Style
                                        </p>
                                        <div className="grid grid-cols-3 gap-1">
                                            {[
                                                { key: 'comic', label: '✍️ Notes' },
                                                { key: 'kalam', label: '🖊️ Kalam' },
                                                { key: 'sans', label: 'Standard' }
                                            ].map(ff => (
                                                <button
                                                    key={ff.key}
                                                    onClick={() => changeFontFamily(ff.key)}
                                                    className={`py-1 px-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                                                        fontFamily === ff.key
                                                            ? 'bg-blue-600 border-blue-600 text-white'
                                                            : theme.mutedBg
                                                    }`}
                                                >
                                                    {ff.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {isAdmin && eNotesData?.master_key && (
                            <button
                                onClick={handleSyncFromMaster}
                                disabled={syncingMaster}
                                className={`p-1.5 rounded-md border text-xs font-semibold cursor-pointer transition-colors ${theme.mutedBg} hover:text-emerald-600 disabled:opacity-50`}
                                title="Pull from Master (#275/#276) & sync to all linked exam courses (Admin Only)"
                            >
                                <RefreshCw size={14} className={syncingMaster ? 'animate-spin' : ''} />
                            </button>
                        )}

                        {isAdmin && !isMobileView && (
                            <button
                                onClick={togglePresenterMode}
                                className={`flex items-center gap-1 px-2 py-1 rounded-md border text-xs font-semibold cursor-pointer transition-colors ${
                                    presenterMode
                                        ? 'bg-amber-500 border-amber-500 text-slate-950 shadow-sm'
                                        : `${theme.mutedBg} hover:text-amber-600`
                                }`}
                                title="Presenter Mode: Wider frame + larger text for video recording (Admin Only)"
                            >
                                <Presentation size={14} />
                                <span className="hidden xl:inline">{presenterMode ? 'Presenting' : 'Presenter'}</span>
                            </button>
                        )}

                        {isAdmin && (
                            <button
                                onClick={handlePrintPdf}
                                className={`flex items-center gap-1 px-2 py-1 rounded-md border text-xs font-semibold cursor-pointer transition-colors ${theme.mutedBg} hover:text-blue-600`}
                                title="Print or Save as PDF (Admin Only)"
                            >
                                <Printer size={14} />
                                <span className="hidden xl:inline">PDF</span>
                            </button>
                        )}

                        {!isEmbedded && !isMobileView && (
                            <button
                                onClick={toggleFullscreen}
                                className="hidden sm:flex p-1.5 rounded-lg hover:bg-slate-500/10 transition-colors cursor-pointer"
                                title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                            >
                                {isFullscreen ? <Minimize size={15} /> : <Maximize size={15} />}
                            </button>
                        )}

                        {onClose && !isEmbedded && (
                            <button
                                onClick={onClose}
                                className="hidden sm:flex p-1.5 rounded-lg hover:bg-slate-500/10 transition-colors cursor-pointer"
                                title="Close"
                            >
                                <X size={16} />
                            </button>
                        )}
                    </div>
                </div>

                {/* Micro Progress Bar */}
                <div className={`w-full h-1 rounded-full mt-1.5 overflow-hidden ${readingTheme === 'dark' ? 'bg-slate-800' : 'bg-slate-200/80'}`}>
                    <div
                        className="h-full bg-gradient-to-r from-blue-600 via-indigo-500 to-rose-500 transition-all duration-150 rounded-full"
                        style={{ width: `${scrollProgress || Math.round(((activeHeadingIndex + 1) / totalHeadings) * 100)}%` }}
                    />
                </div>
            </header>
            )}

            {/* Collapsible Audio Revision Player Bar */}
            {showAudioPlayer && activeAudioTrack && (
                <div className={`border-b px-3 py-2 sm:px-5 z-20 shrink-0 ${
                    readingTheme === 'dark'
                        ? 'bg-slate-900 border-slate-700 text-slate-100'
                        : readingTheme === 'sepia'
                            ? 'bg-[#f4ead5] border-[#decba8] text-[#3d3021]'
                            : 'bg-gradient-to-r from-indigo-50 via-white to-sky-50 border-indigo-200 text-slate-900'
                }`}>
                    <audio
                        ref={audioRef}
                        src={activeAudioTrack.audioUrl}
                        onPlay={() => setIsAudioPlaying(true)}
                        onPause={() => setIsAudioPlaying(false)}
                        onTimeUpdate={(e) => setAudioCurrentTime(e.currentTarget.currentTime || 0)}
                        onLoadedMetadata={(e) => {
                            setAudioDuration(e.currentTarget.duration || 0);
                            e.currentTarget.playbackRate = audioRate;
                        }}
                        onEnded={() => {
                            const nextTrack = audioTracks[activeAudioPos + 1];
                            if (nextTrack) {
                                playTopicAudio(nextTrack.index);
                            } else {
                                setIsAudioPlaying(false);
                            }
                        }}
                    />
                    <div className="max-w-7xl mx-auto flex flex-wrap items-center gap-2 sm:gap-3">
                        <div className="flex items-center gap-1 shrink-0">
                            <button
                                type="button"
                                onClick={() => {
                                    const prev = audioTracks[activeAudioPos - 1];
                                    if (prev) playTopicAudio(prev.index);
                                }}
                                disabled={activeAudioPos <= 0}
                                className="p-1.5 rounded-lg hover:bg-indigo-500/10 disabled:opacity-35 cursor-pointer"
                                title="Previous Topic Audio"
                            >
                                <SkipBack size={15} />
                            </button>
                            <button
                                type="button"
                                onClick={toggleAudioPlay}
                                className="w-8 h-8 rounded-full bg-indigo-600 text-white hover:bg-indigo-700 flex items-center justify-center shadow-xs cursor-pointer"
                                title={isAudioPlaying ? 'Pause' : 'Play'}
                            >
                                {isAudioPlaying ? <Pause size={15} /> : <Play size={15} className="ml-0.5" />}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    const next = audioTracks[activeAudioPos + 1];
                                    if (next) playTopicAudio(next.index);
                                }}
                                disabled={activeAudioPos >= audioTracks.length - 1}
                                className="p-1.5 rounded-lg hover:bg-indigo-500/10 disabled:opacity-35 cursor-pointer"
                                title="Next Topic Audio"
                            >
                                <SkipForward size={15} />
                            </button>
                        </div>

                        <div className="flex-1 min-w-[180px]">
                            <div className="flex items-center justify-between gap-2 text-[11px] font-bold mb-0.5">
                                <button
                                    type="button"
                                    onClick={() => scrollToTopic(activeAudioTrack.index)}
                                    className="truncate text-left hover:underline cursor-pointer"
                                    title="Jump to this topic in notes"
                                >
                                    🎧 {activeAudioTrack.tocTitle?.full || activeAudioTrack.tocTitle?.label || activeAudioTrack.heading}
                                </button>
                                <span className="tabular-nums opacity-75 shrink-0">
                                    {formatAudioTime(audioCurrentTime)} / {formatAudioTime(audioDuration)}
                                </span>
                            </div>
                            <input
                                type="range"
                                min={0}
                                max={audioDuration || 100}
                                value={Math.min(audioCurrentTime, audioDuration || 100)}
                                onChange={(e) => {
                                    const val = Number(e.target.value);
                                    setAudioCurrentTime(val);
                                    if (audioRef.current) audioRef.current.currentTime = val;
                                }}
                                className="w-full h-1.5 accent-indigo-600 cursor-pointer"
                            />
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                            <button
                                type="button"
                                onClick={cycleAudioRate}
                                className="px-2 py-1 rounded-md border border-indigo-200 bg-white/80 text-indigo-800 text-[11px] font-extrabold hover:bg-indigo-100 cursor-pointer tabular-nums"
                                title="Playback Speed"
                            >
                                {audioRate}×
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    if (audioRef.current) audioRef.current.pause();
                                    setShowAudioPlayer(false);
                                }}
                                className="p-1 rounded-md hover:bg-slate-500/10 cursor-pointer"
                                title="Close Audio Player"
                            >
                                <X size={15} />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Body Workspace: Collapsible TOC Sidebar + Focused Reading Canvas */}
            <div className="flex-1 flex min-h-0 relative">
                {/* Desktop Outline Sidebar */}
                {showDesktopToc && (
                    <aside className={`hidden lg:flex flex-col w-72 shrink-0 border-r ${theme.sidebar}`}>
                        {renderTocContent(false)}
                    </aside>
                )}

                {/* Mobile/Tablet Slide-Over Outline Drawer */}
                {showMobileToc && (
                    <div className="fixed inset-0 z-50 lg:hidden flex">
                        <div
                            className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
                            onClick={() => setShowMobileToc(false)}
                        />
                        <aside className={`relative z-10 w-80 max-w-[85vw] h-full border-r shadow-2xl flex flex-col ${theme.sidebar}`}>
                            {renderTocContent(true)}
                        </aside>
                    </div>
                )}

                {/* Main Reading Content Pane */}
                <main
                    ref={contentScrollRef}
                    onScroll={handleScroll}
                    className={`flex-1 min-w-0 overflow-y-auto overflow-x-hidden scroll-smooth ${
                        presenterMode
                            ? 'px-2 py-2 sm:px-4 sm:py-3 bg-slate-300 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden'
                            : `px-1 py-2.5 sm:px-5 sm:py-5 md:px-6 ${theme.main}`
                    }`}
                >
                    {resumedBanner && (
                        <div className="max-w-7xl mx-auto mb-3 flex items-center justify-center">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-600 text-white shadow-sm">
                                <BookOpen size={12} />
                                Resumed where you left off (Topic {resumedBanner})
                            </span>
                        </div>
                    )}

                    {focusFilterInMain && tocFilter !== 'all' && (
                        <div className="max-w-7xl mx-auto mb-4 flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-amber-300 bg-amber-50/90 text-amber-900 text-xs font-semibold">
                            <span>Filtered View: showing {mainVisibleItems.length} of {totalHeadings} topics</span>
                            <button
                                onClick={() => {
                                    setFocusFilterInMain(false);
                                    setTocFilter('all');
                                }}
                                className="px-2 py-0.5 rounded-md bg-white border border-amber-300 text-amber-800 hover:bg-amber-100 cursor-pointer"
                            >
                                Show All
                            </button>
                        </div>
                    )}

                    {presenterMode && activeSlide ? (
                        <div className="h-full w-full flex flex-col lg:flex-row items-stretch justify-center gap-3 p-2 sm:p-4">
                            <audio
                                ref={slideAudioRef}
                                className="hidden"
                                onEnded={() => {
                                    if (slideIndex < activeTopicSlides.length - 1) {
                                        setSlideIndex((i) => i + 1);
                                    } else {
                                        setIsSlideAutoPlaying(false);
                                    }
                                }}
                            />
                            {/* Clean 16:9 Slide Card (top-anchored so title never jumps between slides) */}
                            <div className="flex-1 min-w-0 bg-white rounded-2xl border border-slate-200 border-l-8 border-l-[#991B1B] shadow-md flex flex-col justify-start px-6 pt-8 pb-6 sm:px-12 sm:pt-10 sm:pb-8 overflow-y-auto">
                                <div className="flex flex-wrap items-center gap-3 mb-4">
                                    <span className="text-xs sm:text-sm font-extrabold text-amber-950 bg-amber-200 border border-amber-500 px-3 py-1 rounded-lg uppercase tracking-wide max-w-[460px] truncate" title={renderedHeadings[activeHeadingIndex]?.heading || ''}>
                                        SEC {activeHeadingIndex + 1} / {renderedHeadings.length} &bull; {(renderedHeadings[activeHeadingIndex]?.heading || '').replace(/^\d+\.\s*/, '')}
                                    </span>
                                    <span className="text-sm sm:text-base font-extrabold text-slate-500 uppercase tracking-wider">
                                        SLIDE {slideIndex + 1} / {activeTopicSlides.length}
                                    </span>
                                    {activeSlide.badge && (
                                        <span className="text-xs sm:text-sm font-extrabold text-blue-700 bg-blue-100 px-3 py-1 rounded-lg uppercase tracking-wide">
                                            {activeSlide.badge}
                                        </span>
                                    )}
                                    {activeSlide.duration ? (
                                        <span className="text-xs sm:text-sm font-bold text-slate-400">
                                            • {Math.round(activeSlide.duration)}s
                                        </span>
                                    ) : null}
                                </div>
                                <h2 className="text-3xl sm:text-5xl font-black text-[#991B1B] leading-tight mb-4">
                                    <MathText>{renderMarkdownNotes(activeSlide.title || '')}</MathText>
                                </h2>
                                {activeSlide.subtitle && (
                                    <div className="text-lg sm:text-2xl text-slate-600 mb-6 leading-snug">
                                        <MathText>{renderMarkdownNotes(activeSlide.subtitle)}</MathText>
                                    </div>
                                )}
                                <div className={`grid gap-6 items-center my-auto ${(activeSlide.imageUrl || activeSlide.visualType) ? 'grid-cols-1 xl:grid-cols-12' : 'grid-cols-1'}`}>
                                    <div className={`${(activeSlide.imageUrl || activeSlide.visualType) ? 'xl:col-span-5' : ''} min-w-0 space-y-4`}>
                                        {(activeSlide.points || []).some(p => String(p).trim().startsWith('$$')) && (
                                            <div className={`bg-blue-50 border-2 border-blue-400 rounded-2xl ${(activeSlide.imageUrl || activeSlide.visualType) ? 'px-4 py-3 text-lg sm:text-xl 2xl:text-2xl' : 'px-6 py-4 text-2xl sm:text-4xl'} text-center font-bold text-slate-950 shadow-sm overflow-x-auto`}>
                                                <MathText>{renderMarkdownNotes((activeSlide.points || []).find(p => String(p).trim().startsWith('$$')))}</MathText>
                                            </div>
                                        )}
                                        <div className="bg-gradient-to-br from-rose-50 via-white to-amber-50/70 border-2 border-rose-300 rounded-2xl p-6 sm:p-7 space-y-4 sm:space-y-5 shadow-sm">
                                            {(activeSlide.points || [])
                                                .filter(p => !String(p).trim().startsWith('$$'))
                                                .map((pt, pIdx) => (
                                                    <div key={pIdx} className="flex items-start gap-3.5 text-lg sm:text-xl 2xl:text-2xl text-slate-900 leading-snug font-medium">
                                                        <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#991B1B] text-white text-sm sm:text-base font-black flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                                                            {pIdx + 1}
                                                        </span>
                                                        <div className="flex-1 min-w-0">
                                                            <MathText>{renderMarkdownNotes(String(pt).replace(/^\*\*\d+\.\s*/, '**'))}</MathText>
                                                        </div>
                                                    </div>
                                                ))}
                                        </div>
                                    </div>
                                    {activeSlide.imageUrl ? (
                                        <figure className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-3 shadow-sm text-center">
                                            <img
                                                src={activeSlide.imageUrl}
                                                alt={activeSlide.imageCaption || activeSlide.title || 'Diagram'}
                                                className="w-full max-h-[68vh] object-contain mx-auto rounded-xl"
                                            />
                                            {activeSlide.imageCaption && (
                                                <figcaption className="mt-2 text-xs sm:text-sm font-semibold text-slate-600">
                                                    {activeSlide.imageCaption}
                                                </figcaption>
                                            )}
                                        </figure>
                                    ) : activeSlide.visualType ? (
                                        <div className="xl:col-span-7">
                                            <PresenterSlideVisual visualType={activeSlide.visualType} />
                                        </div>
                                    ) : null}
                                </div>
                                {/* Subtle slide progress bar pinned cleanly at bottom */}
                                <div className="mt-auto pt-6">
                                    <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-gradient-to-r from-[#991B1B] to-[#F59E0B] transition-all duration-500 rounded-full"
                                            style={{ width: `${((slideIndex + 1) / activeTopicSlides.length) * 100}%` }}
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Collapsible Bilingual Speaker Notes Panel (Hotkey: N) */}
                            {showSpeakerNotes && (
                                <aside className="w-full lg:w-[400px] shrink-0 bg-slate-900 text-slate-100 rounded-2xl border border-slate-700 shadow-lg flex flex-col overflow-hidden">
                                    <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between">
                                        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                                            <FileText size={14} />
                                            <span>Speaker Notes (TA / EN)</span>
                                        </div>
                                        <button
                                            onClick={() => setShowSpeakerNotes(false)}
                                            className="p-1 rounded-md hover:bg-white/10 text-slate-300 cursor-pointer"
                                            title="Hide Notes (N)"
                                        >
                                            <X size={14} />
                                        </button>
                                    </div>
                                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                                        {(activeSlide.speakerNotes || []).map((seg, sIdx) => (
                                            <div
                                                key={sIdx}
                                                className={`p-3 rounded-xl border text-sm leading-relaxed ${
                                                    seg.lang === 'en'
                                                        ? 'bg-blue-950/60 border-blue-700/60 text-blue-50'
                                                        : 'bg-amber-950/40 border-amber-700/50 text-amber-50'
                                                }`}
                                            >
                                                <span className={`inline-block text-[10px] font-black uppercase px-2 py-0.5 rounded mb-1.5 ${
                                                    seg.lang === 'en' ? 'bg-blue-600 text-white' : 'bg-amber-500 text-slate-950'
                                                }`}>
                                                    {seg.lang === 'en' ? 'EN • Formula' : 'TA • Explain'}
                                                </span>
                                                <p>{seg.text}</p>
                                            </div>
                                        ))}
                                        {(!activeSlide.speakerNotes || activeSlide.speakerNotes.length === 0) && (
                                            <p className="text-xs text-slate-400">No speaker notes added for this slide yet.</p>
                                        )}
                                    </div>
                                </aside>
                            )}
                        </div>
                    ) : (
                    <div
                        ref={printContentRef}
                        className={`w-full ${presenterMode ? 'max-w-none' : 'max-w-7xl'} mx-auto pb-20 space-y-4 sm:space-y-5 ${getFontFamilyClass()} ${(isMobileView || !isAdmin) ? 'select-none' : ''}`}
                        style={{
                            ...((isMobileView || !isAdmin) ? { userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' } : {}),
                            ...(presenterMode ? { zoom: 1.6 } : {}),
                        }}
                        onCopy={(isMobileView || !isAdmin) ? (e) => e.preventDefault() : undefined}
                        onCut={(isMobileView || !isAdmin) ? (e) => e.preventDefault() : undefined}
                        onContextMenu={(isMobileView || !isAdmin) ? (e) => e.preventDefault() : undefined}
                    >
                        {mainVisibleItems.length === 0 ? (
                            <div className={`rounded-2xl border p-8 text-center ${theme.card}`}>
                                <p className={`text-sm font-semibold ${theme.subtext}`}>No topics match this filter yet.</p>
                                <button
                                    onClick={() => {
                                        setFocusFilterInMain(false);
                                        setTocFilter('all');
                                    }}
                                    className="mt-3 px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold cursor-pointer"
                                >
                                    Reset Filter
                                </button>
                            </div>
                        ) : mainVisibleItems.map((h) => {
                            const idx = h.index;
                            const isSaved = bookmarkedHeadings.has(h.topicKey);
                            const isDone = completedHeadings.has(h.topicKey);

                            // Case A: Pure parent section / Part / Unit header -> Clean airy section banner
                            if (h.isDividerOnly) {
                                const bannerSub = h.summary || (h.isPartBanner ? h.strippedBody : '');
                                return (
                                    <section
                                        key={h.topicKey}
                                        id={`enotes-topic-${idx}`}
                                        className={`scroll-mt-4 sm:scroll-mt-6 mt-5 first:mt-0 rounded-xl border-b-2 px-4 py-3 flex items-center justify-between gap-3 ${theme.dividerBand}`}
                                    >
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 mb-0.5">
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-red-600">
                                                    {h.isPartBanner ? 'Module / Section' : `Section ${idx + 1} of ${totalHeadings}`}
                                                </span>
                                                {h.tag && (
                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 bg-blue-500/10 px-1.5 py-0.5 rounded">
                                                        {h.tag}
                                                    </span>
                                                )}
                                            </div>
                                            <h2 className={`text-base sm:text-xl font-extrabold tracking-tight leading-snug ${theme.headingMajor}`}>
                                                {h.heading}
                                            </h2>
                                            {bannerSub && (
                                                <p className={`mt-0.5 text-xs sm:text-sm ${theme.subtext}`}>
                                                    {bannerSub}
                                                </p>
                                            )}
                                        </div>

                                        {!presenterMode && (
                                            <button
                                                onClick={() => toggleBookmark(h.topicKey)}
                                                className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                                                    isSaved ? 'bg-red-500/15 border-red-400 text-red-600' : `${theme.mutedBg} opacity-65 hover:opacity-100`
                                                }`}
                                                title="Bookmark section"
                                            >
                                                <Bookmark size={14} className={isSaved ? 'fill-current' : ''} />
                                            </button>
                                        )}
                                    </section>
                                );
                            }

                            // Case B: Unified Study Card (Heading + Takeaways + PYQ Badges + Prose)
                            return (
                                <section
                                    key={h.topicKey}
                                    id={`enotes-topic-${idx}`}
                                    className="scroll-mt-4 sm:scroll-mt-6"
                                >
                                    <article
                                        className={`rounded-2xl border shadow-2xs transition-colors ${
                                            h.isShortIntro ? 'px-2.5 py-2.5 sm:px-6 sm:py-4' : 'px-2.5 py-3 sm:p-7'
                                        } ${theme.card} ${
                                            isQrc
                                                ? 'border-amber-300/80 dark:border-amber-800/60 border-l-4 border-l-amber-500'
                                                : h.isMajorNumbered ? 'border-l-4 border-l-red-600' : ''
                                        }`}
                                    >
                                        {/* Compact Card Header */}
                                        <div>
                                            <div className="flex items-start justify-between gap-2 mb-1.5">
                                                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                                    <span className={`text-[10px] font-bold uppercase tracking-wider ${theme.subtext}`}>
                                                        {h.tocTitle.prefix ? `Topic ${h.tocTitle.prefix.replace('.', '')}` : `Section ${idx + 1}`}
                                                    </span>
                                                    {h.tag && (
                                                        <span className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                                                            isQrc
                                                                ? 'text-amber-800 bg-amber-500/15 border border-amber-500/30'
                                                                : 'text-blue-700 bg-blue-500/10 border border-blue-500/20'
                                                        }`}>
                                                            {isQrc ? `⚡ ${h.tag}` : h.tag}
                                                        </span>
                                                    )}
                                                    {h.pyqCount > 0 && (
                                                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 rounded">
                                                            {h.pyqCount} PYQ{h.pyqCount > 1 ? 's' : ''} Linked
                                                        </span>
                                                    )}
                                                    {h.readTime && (
                                                        <span className={`text-[10px] ${theme.subtext}`}>• {h.readTime}</span>
                                                    )}
                                                </div>

                                                {!presenterMode && (
                                                <div className="flex items-center gap-1 shrink-0">
                                                    <button
                                                        onClick={() => toggleCompleted(h.topicKey)}
                                                        className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                                            isDone
                                                                ? 'bg-emerald-500/15 border-emerald-400 text-emerald-600'
                                                                : `${theme.mutedBg} opacity-60 hover:opacity-100`
                                                        }`}
                                                        title={isDone ? 'Marked as read' : 'Mark topic as read'}
                                                    >
                                                        <CheckCircle2 size={14} />
                                                    </button>
                                                    <button
                                                        onClick={() => toggleBookmark(h.topicKey)}
                                                        className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                                            isSaved
                                                                ? 'bg-red-500/15 border-red-400 text-red-600'
                                                                : `${theme.mutedBg} opacity-60 hover:opacity-100`
                                                        }`}
                                                        title={isSaved ? 'Remove bookmark' : 'Bookmark topic'}
                                                    >
                                                        <Bookmark size={14} className={isSaved ? 'fill-current' : ''} />
                                                    </button>
                                                    {content?.id && (
                                                        <button
                                                            onClick={() => openReportModal(h)}
                                                            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${theme.mutedBg} opacity-60 hover:opacity-100 hover:text-amber-600`}
                                                            title="Report missing topic, figure, or formatting issue"
                                                        >
                                                            <Flag size={14} />
                                                        </button>
                                                    )}
                                                </div>
                                                )}
                                            </div>

                                            <h2
                                                className={`text-base sm:text-xl font-bold leading-snug ${
                                                    h.isMajorNumbered ? theme.headingMajor : theme.headingSub
                                                }`}
                                            >
                                                {/^\d+(?:\.\d+)*[\.\)]/.test(String(h.heading || '').trim())
                                                    ? h.heading
                                                    : `${h.tocTitle?.prefix || `${idx + 1}.`} ${h.heading}`}
                                            </h2>

                                            {h.summary && (
                                                <p className={`mt-1 text-xs sm:text-sm leading-relaxed ${theme.subtext}`}>
                                                    <MathText inline>{formatReadableEquations(h.summary)}</MathText>
                                                </p>
                                            )}
                                        </div>

                                        {/* High-Yield Exam Takeaways inside same card (collapsible) */}
                                        {h.hasTakeaways && (
                                            <div className={`enotes-takeaways-box mt-3.5 sm:mt-4 rounded-xl border border-l-4 p-2 sm:p-4 ${
                                                isQrc
                                                    ? 'border-l-amber-500 border-amber-300/80 bg-amber-50/70 dark:bg-amber-950/25 dark:border-amber-800/50'
                                                    : readingTheme === 'dark'
                                                        ? 'border-l-red-600 bg-rose-950/25 border-rose-900/50'
                                                        : readingTheme === 'sepia'
                                                            ? 'border-l-red-600 bg-[#f8ecda] border-[#e2c9a6]'
                                                            : 'border-l-red-600 bg-red-50/55 border-red-200/80'
                                            }`}>
                                                <button
                                                    type="button"
                                                    onClick={presenterMode ? undefined : toggleTakeawaysCollapsed}
                                                    className={`w-full flex items-center justify-between gap-2 text-left ${presenterMode ? 'cursor-default' : 'cursor-pointer'}`}
                                                >
                                                    <div className="flex items-center gap-1.5">
                                                        <div className={`w-5 h-5 rounded-md text-white flex items-center justify-center shrink-0 ${
                                                            isQrc ? 'bg-amber-500' : 'bg-red-600'
                                                        }`}>
                                                            {isQrc ? <Zap size={11} className="fill-white" /> : <Sparkles size={11} />}
                                                        </div>
                                                        <h3 className={`text-[11px] font-extrabold uppercase tracking-wider ${
                                                            isQrc ? 'text-amber-800 dark:text-amber-300' : 'text-red-600'
                                                        }`}>
                                                            {isQrc ? '⚡ Rapid Formula & Fact Matrix' : 'High-Yield Exam Takeaways'}
                                                            {!presenterMode && takeawaysCollapsed ? ` (${h.keyTakeaways.length})` : ''}
                                                        </h3>
                                                    </div>
                                                    {!presenterMode && (
                                                        <ChevronDown
                                                            size={14}
                                                            className={`transition-transform duration-200 ${theme.subtext} ${takeawaysCollapsed ? '-rotate-90' : ''}`}
                                                        />
                                                    )}
                                                </button>
                                                {(presenterMode || !takeawaysCollapsed) && (
                                                    <ul
                                                        className="space-y-1.5 mt-2"
                                                        style={{ fontSize: `${(14 * effectiveZoom).toFixed(1)}px` }}
                                                    >
                                                        {h.keyTakeaways.map((takeaway, tIdx) => (
                                                            <li key={tIdx} className="flex items-start gap-2 leading-relaxed font-medium">
                                                                <span className={`w-1.5 h-1.5 rounded-full mt-2 shrink-0 ${
                                                                    isQrc ? 'bg-amber-500' : 'bg-blue-600'
                                                                }`} />
                                                                <div className="flex-1"><MathText>{renderMarkdownNotes(takeaway)}</MathText></div>
                                                            </li>
                                                        ))}
                                                    </ul>
                                                )}
                                            </div>
                                        )}

                                        {/* PYQ Focus Concepts (populated by Question Bank PYQ Linker Agent) */}
                                        {Array.isArray(h.testedConcepts) && h.testedConcepts.length > 0 && (
                                            <div className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                                                readingTheme === 'dark'
                                                    ? 'bg-amber-950/25 border-amber-800/50 text-amber-200'
                                                    : readingTheme === 'sepia'
                                                        ? 'bg-[#f6ebd4] border-[#dec594] text-[#4e3819]'
                                                        : 'bg-amber-50/70 border-amber-200 text-amber-900'
                                            }`}>
                                                <span className="font-extrabold uppercase tracking-wider text-[10px] mr-2">
                                                    Asked in Question Bank PYQs:
                                                </span>
                                                <span className="font-medium">
                                                    {h.testedConcepts.join(' • ')}
                                                </span>
                                            </div>
                                        )}

                                        {/* Body Prose integrated cleanly in the same card */}
                                        {!onlyTakeawaysMode && h.hasBodyContent && (
                                            <div className={`mt-4 pt-3.5 border-t ${
                                                readingTheme === 'dark'
                                                    ? 'border-slate-800'
                                                    : readingTheme === 'sepia'
                                                        ? 'border-[#ecdec6]'
                                                        : 'border-slate-100'
                                            }`}>
                                                <div
                                                    className={`enotes-prose max-w-none [&_img]:cursor-zoom-in leading-relaxed ${getFontFamilyClass()}`}
                                                    style={{ fontSize: `${(16 * effectiveZoom).toFixed(1)}px` }}
                                                    onClick={(e) => {
                                                        if (e.target && e.target.tagName === 'IMG') {
                                                            setZoomImage({
                                                                src: e.target.src,
                                                                alt: e.target.alt || 'Diagram',
                                                            });
                                                        }
                                                    }}
                                                >
                                                    <MathText>{h.html}</MathText>
                                                </div>
                                            </div>
                                        )}
                                    </article>
                                </section>
                            );
                        })}

                        {/* Completion Card at the End of All Topics */}
                        {(!focusFilterInMain || tocFilter === 'all') && (
                            <div className={`p-6 sm:p-8 rounded-2xl border text-center ${
                                readingTheme === 'dark'
                                    ? 'bg-emerald-950/30 border-emerald-900/60'
                                    : readingTheme === 'sepia'
                                        ? 'bg-[#eef3e6] border-[#c8d8b7]'
                                        : 'bg-gradient-to-br from-emerald-50 to-teal-50 border-emerald-200'
                            }`}>
                                <div className="w-11 h-11 rounded-full bg-emerald-500/15 text-emerald-600 flex items-center justify-center mx-auto mb-3">
                                    <Check size={22} />
                                </div>
                                <h3 className="text-base sm:text-lg font-bold">
                                    You've Reached the End ({totalHeadings} Topics)
                                </h3>
                                <p className={`text-xs sm:text-sm mt-1 max-w-md mx-auto ${theme.subtext}`}>
                                    {completedCount > 0
                                        ? `Marked ${completedCount} of ${studyTopicsCount} study topics as read • ${bookmarkedCount} bookmarked for quick revision.`
                                        : 'Use the Outline search or Saved bookmarks filter anytime to revise key topics fast.'}
                                </p>
                                <button
                                    onClick={() => scrollToTopic(0)}
                                    className={`mt-4 px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${theme.mutedBg}`}
                                >
                                    <span>Back to Beginning ↑</span>
                                </button>
                            </div>
                        )}
                    </div>
                    )}
                </main>
            </div>

            {presenterMode && (
                <footer className="bg-[#0F172A] text-slate-300 shrink-0 px-6 py-2 z-30 flex items-center justify-between gap-4 text-xs sm:text-sm font-semibold border-t border-slate-800">
                    <div className="shrink-0">
                        {institute?.name || 'Mahesh IES Academy'}{institute?.city ? `, ${institute.city}` : ', Chennai'}{institute?.phone ? ` • M: ${institute.phone}` : ' • M: 7658951142'}
                    </div>
                    <div className="truncate text-slate-200 text-right">
                        {eNotesData?.targetExams || (/general studies|gs|polity|history|geography|economy|aptitude|mental ability|அலகு/i.test(`${eNotesData?.title || ''} ${content?.title || ''} ${chapterTitle || ''}`)
                            ? 'Useful for: TNPSC • APPSC • UPSC • SSC • RRB & All State PSC / Govt Exams'
                            : 'Useful for: TNPSC • APPSC • SSC JE • RRB JE • ESE • GATE • ISRO & All State PSC / Govt Engg Exams')}
                    </div>
                </footer>
            )}

            {presenterMode && (
                <canvas
                    ref={presenterCanvasRef}
                    onMouseDown={(e) => {
                        if (presenterTool !== 'pen') return;
                        const canvas = presenterCanvasRef.current;
                        const ctx = canvas?.getContext('2d');
                        if (!ctx) return;
                        const rect = canvas.getBoundingClientRect();
                        isDrawingRef.current = true;
                        ctx.beginPath();
                        ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
                    }}
                    onMouseMove={(e) => {
                        if (presenterTool !== 'pen' || !isDrawingRef.current) return;
                        const canvas = presenterCanvasRef.current;
                        const ctx = canvas?.getContext('2d');
                        if (!ctx) return;
                        const rect = canvas.getBoundingClientRect();
                        ctx.strokeStyle = 'rgba(234, 88, 12, 0.85)';
                        ctx.lineWidth = 4;
                        ctx.lineCap = 'round';
                        ctx.lineJoin = 'round';
                        ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
                        ctx.stroke();
                    }}
                    onMouseUp={() => { isDrawingRef.current = false; }}
                    onMouseLeave={() => { isDrawingRef.current = false; }}
                    className={`fixed inset-x-0 top-[52px] bottom-[38px] w-full h-[calc(100vh-90px)] z-[110] ${
                        presenterTool === 'pen' ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'
                    }`}
                />
            )}

            {presenterMode && presenterTool === 'laser' && (
                <div
                    ref={laserRef}
                    className="fixed top-0 left-0 pointer-events-none z-[120] w-4 h-4 rounded-full bg-red-600 shadow-[0_0_12px_4px_rgba(220,38,38,0.85)] ring-2 ring-white/80"
                    style={{ display: 'none', willChange: 'transform' }}
                />
            )}

            {zoomImage && (
                <div
                    className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-xs flex flex-col items-center justify-center p-4"
                    onClick={() => setZoomImage(null)}
                >
                    <button
                        type="button"
                        onClick={() => setZoomImage(null)}
                        className="absolute top-4 right-4 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                        title="Close"
                    >
                        <X size={20} />
                    </button>
                    <img
                        src={zoomImage.src}
                        alt={zoomImage.alt}
                        className="max-w-[95vw] max-h-[85vh] object-contain rounded-xl bg-white p-2 shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    />
                    {zoomImage.alt && (
                        <p className="mt-3 text-xs sm:text-sm font-semibold text-white/90 text-center max-w-2xl">
                            {zoomImage.alt}
                        </p>
                    )}
                </div>
            )}

            {reportModalTarget && (
                <div
                    className="fixed inset-0 z-[120] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
                    onClick={() => !reportSubmitting && setReportModalTarget(null)}
                >
                    <div
                        className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${theme.popover}`}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/70">
                            <div className="flex items-center gap-2">
                                <span className="p-1.5 rounded-lg bg-amber-500/15 text-amber-600">
                                    <Flag size={16} />
                                </span>
                                <div>
                                    <h3 className="text-sm font-bold">Improve This E-Notes Topic</h3>
                                    <p className={`text-[11px] truncate max-w-[260px] ${theme.subtext}`}>
                                        {reportModalTarget.headingTitle}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => !reportSubmitting && setReportModalTarget(null)}
                                className="p-1 rounded-lg opacity-60 hover:opacity-100 cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        {reportSuccess ? (
                            <div className="p-8 text-center">
                                <div className="w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-600 flex items-center justify-center mx-auto mb-3">
                                    <Check size={24} />
                                </div>
                                <p className="text-sm font-bold">Thank you! Feedback submitted.</p>
                                <p className={`text-xs mt-1 ${theme.subtext}`}>
                                    Our team will review and update this section shortly.
                                </p>
                            </div>
                        ) : (
                            <form onSubmit={submitENotesReport} className="p-5 space-y-4">
                                <div>
                                    <label className="block text-xs font-bold mb-2">What needs improvement?</label>
                                    <div className="grid grid-cols-1 gap-1.5">
                                        {[
                                            { id: 'missing_topic', label: 'Missing Topic / Formula / Concept' },
                                            { id: 'needs_diagram', label: 'Needs Diagram / Figure (PNG)' },
                                            { id: 'formatting_issue', label: 'Formatting / Math (LaTeX) Broken' },
                                            { id: 'factual_error', label: 'Incorrect Formula / Value / Typo' },
                                            { id: 'other', label: 'Other Suggestion' },
                                        ].map((opt) => (
                                            <label
                                                key={opt.id}
                                                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                                                    reportType === opt.id
                                                        ? 'border-indigo-500 bg-indigo-500/10 text-indigo-700 font-semibold'
                                                        : 'border-slate-200/80 hover:bg-slate-500/5'
                                                }`}
                                            >
                                                <input
                                                    type="radio"
                                                    name="enotesReportType"
                                                    value={opt.id}
                                                    checked={reportType === opt.id}
                                                    onChange={() => setReportType(opt.id)}
                                                    className="accent-indigo-600"
                                                />
                                                <span>{opt.label}</span>
                                            </label>
                                        ))}
                                    </div>
                                </div>

                                {reportModalTarget.subHeadings.length > 0 && (
                                    <div>
                                        <label className="block text-xs font-bold mb-1.5">
                                            Sub-section (optional)
                                        </label>
                                        <select
                                            value={reportSubheading}
                                            onChange={(e) => setReportSubheading(e.target.value)}
                                            className="w-full px-3 py-2 rounded-xl border border-slate-300/80 bg-transparent text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                        >
                                            <option value="">Entire topic / General</option>
                                            {reportModalTarget.subHeadings.map((sh) => (
                                                <option key={sh.id} value={sh.title}>
                                                    {formatOutlineText(sh.title)}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                )}

                                <div>
                                    <label className="block text-xs font-bold mb-1.5">
                                        Details (optional)
                                    </label>
                                    <textarea
                                        rows={3}
                                        value={reportComment}
                                        onChange={(e) => setReportComment(e.target.value)}
                                        placeholder="e.g., Circular channel section is missing, or figure needed for Couette flow..."
                                        className="w-full px-3 py-2 rounded-xl border border-slate-300/80 bg-transparent text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                                    />
                                </div>

                                {reportError && (
                                    <p className="text-xs text-red-600 font-medium">{reportError}</p>
                                )}

                                <div className="flex items-center justify-end gap-2 pt-1">
                                    <button
                                        type="button"
                                        disabled={reportSubmitting}
                                        onClick={() => setReportModalTarget(null)}
                                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${theme.mutedBg}`}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={reportSubmitting}
                                        className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 cursor-pointer"
                                    >
                                        {reportSubmitting ? 'Submitting...' : 'Submit Feedback'}
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
