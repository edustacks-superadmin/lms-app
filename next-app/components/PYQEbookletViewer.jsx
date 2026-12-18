'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  Bookmark,
  CheckCircle2,
  BookOpen,
  Filter,
  ArrowLeft,
  AlertCircle,
  Layers,
  Compass,
  ArrowUp,
  Hash,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Flag,
  Pencil,
  Printer,
  Monitor,
  Eye,
  EyeOff,
  LayoutGrid
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { supabase as browserSupabase } from '../supabaseClient';
import MathText from './MathText';
import { isNatQuestion, parseNatTarget, formatNatAnswerDisplay, resolveMarks } from '../utils/natEvaluator';
import { buildGoogleQuestionQuery } from '../utils/googleQuestionSearch';

const IDB_DB_NAME = 'lms_ebooklet_cache_v1';
const IDB_STORE_NAME = 'booklets';
const IDB_MAX_AGE_MS = 12 * 60 * 60 * 1000;

function openBookletIdb() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) return reject(new Error('No IDB'));
    const req = window.indexedDB.open(IDB_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
        db.createObjectStore(IDB_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readIdbBooklet(key) {
  try {
    const db = await openBookletIdb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const req = tx.objectStore(IDB_STORE_NAME).get(key);
      req.onsuccess = () => {
        const val = req.result;
        if (val && val.data && Date.now() - (val.ts || 0) < IDB_MAX_AGE_MS) {
          resolve(val.data);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function writeIdbBooklet(key, data) {
  try {
    const db = await openBookletIdb();
    await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      tx.objectStore(IDB_STORE_NAME).put({ ts: Date.now(), data }, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {}
}

/**
 * Cleans raw folder names into official, polished exam badges
 * E.g.: "TNPSC-1998 (PWD) Hanif" -> "TNPSC AE 1998 (PWD)"
 */
function formatExamBadge(rawName) {
  if (!rawName) return null;
  let str = rawName.trim();
  // Strip uploader names / artifacts
  str = str.replace(/\b(Hanif|Mahi)\b/gi, '');
  str = str.replace(/\((Hanif|Mahi)\)/gi, '');
  str = str.replace(/\(\s*\)/g, '');
  // Clean special exam names
  str = str.replace(/AE Exam - Civil \(06-01-2024\)/i, 'TNPSC AE 2024 (Jan)');
  str = str.replace(/AE CE 2024 \(Oct\)/i, 'TNPSC AE 2024 (Oct)');
  str = str.replace(/TNPSC-(\d{4})\s*2/i, 'TNPSC AE $1 (Paper 2)');
  str = str.replace(/TNPSC-(\d{4})/i, 'TNPSC AE $1');
  str = str.replace(/TNPSC AE-(\d{4})/i, 'TNPSC AE $1');
  // Spacing & formatting
  str = str.replace(/(\d{4})\s*\(/g, '$1 (');
  str = str.replace(/\s+/g, ' ').trim();
  return str;
}

/**
 * Cleans raw subject titles from database into human-readable Title Case
 * E.g.: "540 UNIT I: UNITS, FRACTION..." -> "Unit I: Units, Fraction..."
 */
function cleanSubjectTitle(subject) {
  if (!subject) return '';
  let str = subject.trim();
  
  // Clean code prefix if followed by Unit or Section (e.g. "540 UNIT I:" -> "Unit I:")
  str = str.replace(/^\d{3,4}\s*[-:]?\s*(Unit\b|Section\b)/i, '$1');
  // Also clean if starts with bare code prefix like "540 "
  str = str.replace(/^\d{3,4}\s+[-:]?\s*/i, '');

  // If the string is mostly ALL CAPS, convert to clean Title Case
  const letters = str.replace(/[^a-zA-Z]/g, '');
  const uppercaseLetters = str.replace(/[^A-Z]/g, '');
  if (letters.length > 5 && uppercaseLetters.length / letters.length > 0.70) {
    const romanNumerals = new Set(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']);
    const acronyms = new Set(['RCC', 'SOM', 'IRC', 'CPM', 'PERT', 'ODE', 'PDE', 'ITI', 'SI', 'GNSS', 'GPS', 'CAD', 'WSD', 'LSM', 'AQI', 'WQI', 'BMD', 'SFD', 'GATE', 'CE', 'WCS']);
    const minorWords = new Set(['and', 'or', 'of', 'in', 'for', 'on', 'with', 'to', 'at', 'by', 'the', 'a', 'an']);

    str = str.split(' ').map((word, index) => {
      const cleanWord = word.replace(/[^a-zA-Z0-9]/g, '');
      const upper = cleanWord.toUpperCase();
      if (romanNumerals.has(upper)) return word.replace(cleanWord, upper);
      if (acronyms.has(upper)) return word.replace(cleanWord, upper);
      if (index > 0 && minorWords.has(upper.toLowerCase())) return word.replace(cleanWord, upper.toLowerCase());
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    }).join(' ');
  }

  return str.trim();
}

/**
 * Formats subject and optional parent subject breadcrumb cleanly
 */
function formatSubjectDisplay(subject, parentSubject, folderName) {
  if (!subject) return null;
  const cleanSub = cleanSubjectTitle(subject);
  if (!cleanSub) return null;

  if (!parentSubject || parentSubject === 'Civil' || parentSubject === subject) {
    return { title: cleanSub, breadcrumb: null };
  }

  // Check if parentSubject is just a verbose folder/trade repetition
  const lowerParent = parentSubject.toLowerCase();
  const lowerFolder = (folderName || '').toLowerCase();
  if (
    lowerParent.includes('code:') ||
    lowerParent.includes('iti standard') ||
    lowerParent.length > 40 ||
    (lowerFolder && lowerFolder.includes('workshop calculation') && lowerParent.includes('workshop calculation'))
  ) {
    return { title: cleanSub, breadcrumb: null };
  }

  const cleanParent = cleanSubjectTitle(parentSubject);
  return { title: cleanSub, breadcrumb: cleanParent };
}

export default function PYQEbookletViewer({
  content,
  contentId,
  folderIds,
  subjectId,
  topic,
  memberId,
  onClose,
  courseTitle,
  chapterTitle
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncingMore, setSyncingMore] = useState(false);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedParentSubject, setSelectedParentSubject] = useState('All');
  const [selectedChildSubject, setSelectedChildSubject] = useState('All');
  const [isSubjectDropdownOpen, setIsSubjectDropdownOpen] = useState(false);
  const [subjectFilterSearch, setSubjectFilterSearch] = useState('');
  const [expandedSubjectParents, setExpandedSubjectParents] = useState(() => new Set());
  const subjectDropdownRef = useRef(null);
  const [selectedFolder, setSelectedFolder] = useState('All');
  const [showBookmarkedOnly, setShowBookmarkedOnly] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [desktopIndex, setDesktopIndex] = useState(0);
  const [showPalette, setShowPalette] = useState(true);
  const [paletteChunk, setPaletteChunk] = useState(0);
  const [viewStateHydrated, setViewStateHydrated] = useState(false);
  const [jumpInput, setJumpInput] = useState('');
  const [isJumpModalOpen, setIsJumpModalOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  // Member & Reporting Question Modal State
  const [effectiveMemberId, setEffectiveMemberId] = useState(memberId || null);
  const [reportingQuestion, setReportingQuestion] = useState(null);
  const [reportType, setReportType] = useState('Wrong Answer Key');
  const [showReportTypeDropdown, setShowReportTypeDropdown] = useState(false);
  const [reportComment, setReportComment] = useState('');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [reportFeedback, setReportFeedback] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isStrictAdmin, setIsStrictAdmin] = useState(false);
  const [pendingPrint, setPendingPrint] = useState(false);
  const [obsMode, setObsMode] = useState(false);
  const [obsIndex, setObsIndex] = useState(0);
  const [obsRevealAnswer, setObsRevealAnswer] = useState(false);
  const [obsSelectedOption, setObsSelectedOption] = useState(null);
  const [obsAspect, setObsAspect] = useState('16:9');
  const [textZoom, setTextZoom] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = parseFloat(localStorage.getItem('ebooklet_text_zoom') || '1');
      if (!isNaN(saved) && saved >= 0.8 && saved <= 1.6) return saved;
    }
    return 1;
  });
  const printContentRef = useRef(null);

  const ZOOM_STEPS = [0.85, 0.95, 1, 1.15, 1.3, 1.5];
  const stepTextZoom = (dir) => {
    setTextZoom((prev) => {
      let idx = ZOOM_STEPS.findIndex((s) => Math.abs(s - prev) < 0.02);
      if (idx === -1) idx = 2;
      const next = ZOOM_STEPS[Math.max(0, Math.min(ZOOM_STEPS.length - 1, idx + dir))];
      if (typeof window !== 'undefined') localStorage.setItem('ebooklet_text_zoom', String(next));
      return next;
    });
  };
  const resetTextZoom = () => {
    setTextZoom(1);
    if (typeof window !== 'undefined') localStorage.setItem('ebooklet_text_zoom', '1');
  };

  // Close hierarchical subject dropdown on outside click
  useEffect(() => {
    if (!isSubjectDropdownOpen) return;
    const handleOutsideClick = (e) => {
      if (subjectDropdownRef.current && !subjectDropdownRef.current.contains(e.target)) {
        setIsSubjectDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isSubjectDropdownOpen]);

  // Detect admin/staff role independently so Edit button shows only for authorized users,
  // and Print/PDF option is restricted strictly to admin users
  useEffect(() => {
    (async () => {
      try {
        const { data: { user } } = await browserSupabase.auth.getUser();
        if (!user?.email) return;
        const { data: m } = await browserSupabase
          .from('members')
          .select('role')
          .ilike('email', user.email.trim())
          .limit(1)
          .maybeSingle();
        const r = (m?.role || '').toLowerCase().trim();
        if (r.includes('admin')) {
          setIsStrictAdmin(true);
        }
        if (r.includes('admin') || ['staff', 'teacher', 'instructor'].includes(r)) {
          setIsAdmin(true);
        }
      } catch (_) {}
    })();
  }, []);

  // Auto-resolve logged in member if not supplied via prop or query
  useEffect(() => {
    let resolvedId = memberId;
    if (!resolvedId && typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      resolvedId = urlParams.get('memberId') || urlParams.get('member_id') || localStorage.getItem('ebooklet_active_member_id');
    }
    if (resolvedId) {
      setEffectiveMemberId(resolvedId);
      if (typeof window !== 'undefined') {
        localStorage.setItem('ebooklet_active_member_id', String(resolvedId));
      }
      return;
    }
    (async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user?.email) {
          const { data: m } = await supabase
            .from('members')
            .select('id')
            .ilike('email', user.email.trim())
            .maybeSingle();
          if (m?.id) {
            setEffectiveMemberId(m.id);
            if (typeof window !== 'undefined') {
              localStorage.setItem('ebooklet_active_member_id', String(m.id));
            }
          }
        }
      } catch (err) {
        // Silently continue
      }
    })();
  }, [memberId]);

  const containerRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!viewStateHydrated) return;
    setCurrentPage(1);
    setDesktopIndex(0);
    setPaletteChunk(0);
  }, [searchQuery, selectedParentSubject, selectedChildSubject, selectedFolder, showBookmarkedOnly]);

  // Track scroll position for Back to Top button
  const handleScroll = (e) => {
    if (e.target.scrollTop > 350) {
      if (!showScrollTop) setShowScrollTop(true);
    } else {
      if (showScrollTop) setShowScrollTop(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      setError(null);
      try {
        const params = new URLSearchParams();
        const effectiveContentId = contentId || content?.id;
        if (effectiveContentId) params.append('contentId', effectiveContentId);

        let effectiveFolders = folderIds;
        let effectiveSubject = subjectId;
        let effectiveTopic = topic;

        if (!effectiveFolders && content?.url) {
          try {
            if (content.url.trim().startsWith('{')) {
              const cfg = JSON.parse(content.url);
              if (cfg.folder_ids) effectiveFolders = cfg.folder_ids;
              else if (cfg.folder_id) effectiveFolders = [cfg.folder_id];
              if (cfg.subject_id) effectiveSubject = cfg.subject_id;
              if (cfg.topic) effectiveTopic = cfg.topic;
            } else if (content.url.includes('folders=')) {
              const p = new URLSearchParams(content.url.replace(/^[a-zA-Z0-9]+:\/\//, ''));
              effectiveFolders = p.get('folders');
              effectiveSubject = p.get('subject') || p.get('subject_id');
              effectiveTopic = p.get('topic');
            }
          } catch (e) {
            console.warn('URL parse in viewer:', e);
          }
        }

        if (effectiveFolders) {
          const fStr = Array.isArray(effectiveFolders) ? effectiveFolders.join(',') : String(effectiveFolders);
          params.append('folders', fStr);
        }
        if (effectiveSubject) params.append('subjectId', effectiveSubject);
        if (effectiveTopic) params.append('topic', effectiveTopic);
        if (memberId) params.append('memberId', memberId);

        const applyLocalBookmarks = (json) => {
          try {
            const storageKey = `ebooklet_bookmarks_${contentId || 'all'}`;
            const localSaved = JSON.parse(localStorage.getItem(storageKey) || '[]');
            if (localSaved?.length > 0 && json?.questions) {
              const localSet = new Set(localSaved);
              json.questions.forEach(q => {
                if (localSet.has(q.id)) q.is_bookmarked = true;
              });
            }
          } catch (_) {}
          return json;
        };

        const cacheKey = `eb_${effectiveContentId || 'q'}_${params.get('folders') || ''}_${effectiveSubject || ''}_${effectiveTopic || ''}`;
        const cached = await readIdbBooklet(cacheKey);
        if (cancelled) return;

        let needsFullSync = true;
        if (cached && Array.isArray(cached.questions) && cached.questions.length > 0) {
          setData(applyLocalBookmarks(cached));
          setLoading(false);
        } else {
          setLoading(true);
          const firstParams = new URLSearchParams(params.toString());
          firstParams.set('limit', '30');
          firstParams.set('offset', '0');
          const firstRes = await fetch(`/api/student/ebooklet?${firstParams.toString()}`);
          if (!firstRes.ok) {
            const errData = await firstRes.json().catch(() => ({}));
            throw new Error(errData.error || `Failed to load booklet (HTTP ${firstRes.status})`);
          }
          const firstJson = await firstRes.json();
          if (cancelled) return;
          setData(applyLocalBookmarks(firstJson));
          setLoading(false);
          needsFullSync = Boolean(firstJson.hasMore);
          if (!needsFullSync) {
            writeIdbBooklet(cacheKey, firstJson);
          }
        }

        if (needsFullSync) {
          setSyncingMore(true);
          const fullRes = await fetch(`/api/student/ebooklet?${params.toString()}`);
          if (fullRes.ok) {
            const fullJson = await fullRes.json();
            if (!cancelled) {
              setData(applyLocalBookmarks(fullJson));
              writeIdbBooklet(cacheKey, fullJson);
            }
          }
          if (!cancelled) setSyncingMore(false);
        }
      } catch (e) {
        if (!cancelled) {
          console.error('Failed to load ebooklet:', e);
          setError(e.message);
          setLoading(false);
          setSyncingMore(false);
        }
      }
    }
    loadData();
    return () => { cancelled = true; };
  }, [content, contentId, folderIds, subjectId, topic, memberId]);

  useEffect(() => {
    // Content Protection: Prevent text selection, copy, cut, context menu, and keyboard shortcuts (Ctrl+C, Ctrl+A, Ctrl+P, Ctrl+S, Ctrl+U)
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && ['c', 'a', 'p', 's', 'u'].includes(e.key?.toLowerCase())) {
        const targetTag = e.target?.tagName?.toLowerCase();
        if ((targetTag === 'input' || targetTag === 'textarea') && ['a', 'c'].includes(e.key.toLowerCase())) {
          return;
        }
        e.preventDefault();
      }
    };

    const handleCopyCut = (e) => {
      const targetTag = e.target?.tagName?.toLowerCase();
      if (targetTag !== 'input' && targetTag !== 'textarea') {
        e.preventDefault();
      }
    };

    const handleContextMenu = (e) => {
      const targetTag = e.target?.tagName?.toLowerCase();
      if (targetTag !== 'input' && targetTag !== 'textarea') {
        e.preventDefault();
      }
    };

    const handleSelectStart = (e) => {
      const targetTag = e.target?.tagName?.toLowerCase();
      if (targetTag !== 'input' && targetTag !== 'textarea') {
        e.preventDefault();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('copy', handleCopyCut);
    window.addEventListener('cut', handleCopyCut);
    window.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('selectstart', handleSelectStart);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('copy', handleCopyCut);
      window.removeEventListener('cut', handleCopyCut);
      window.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('selectstart', handleSelectStart);
    };
  }, []);

  const toggleBookmark = async (qId) => {
    // 1. Instant optimistic state update
    let nextState = false;
    setData(prev => {
      if (!prev?.questions) return prev;
      const targetQ = prev.questions.find(q => q.id === qId);
      nextState = !targetQ?.is_bookmarked;
      return {
        ...prev,
        questions: prev.questions.map(q => q.id === qId ? { ...q, is_bookmarked: nextState } : q)
      };
    });

    // 2. Persist to local storage immediately
    try {
      const storageKey = `ebooklet_bookmarks_${contentId || 'all'}`;
      const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
      const updated = nextState
        ? Array.from(new Set([...saved, qId]))
        : saved.filter(id => id !== qId);
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch (_) {}

    // 3. Sync to server if effectiveMemberId is available
    if (effectiveMemberId) {
      try {
        await fetch('/api/student/ebooklet/bookmark', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ memberId: effectiveMemberId, questionId: qId })
        });
      } catch (e) {
        console.warn('Bookmark server sync error:', e);
      }
    }
  };

  const openReportModal = (q) => {
    setReportingQuestion(q);
    setReportType('Wrong Answer Key');
    setShowReportTypeDropdown(false);
    setReportComment('');
    setReportFeedback(null);
  };

  const submitReport = async () => {
    if (!reportingQuestion) return;
    setIsSubmittingReport(true);
    setReportFeedback(null);
    try {
      let resolvedMId = effectiveMemberId;
      let userAuthId = null;
      let userAuthEmail = null;

      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          userAuthId = user.id;
          userAuthEmail = user.email;
          if (!resolvedMId) {
            const { data: m } = await supabase.from('members').select('id').eq('auth_user_id', user.id).maybeSingle();
            if (m?.id) {
              resolvedMId = m.id;
              setEffectiveMemberId(m.id);
            }
          }
        }
      } catch (_) {}

      if (!resolvedMId && typeof window !== 'undefined') {
        const urlParams = new URLSearchParams(window.location.search);
        resolvedMId = urlParams.get('memberId') || urlParams.get('member_id') || localStorage.getItem('ebooklet_active_member_id') || localStorage.getItem('app_logged_in_member_id');
      }

      const effectiveCId = contentId || content?.id || (typeof window !== 'undefined' ? (window.location.pathname.match(/\/ebooklet\/(\d+)/)?.[1]) : null);

      const res = await fetch('/api/student/questions/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionId: reportingQuestion.id,
          reportType,
          comment: reportComment,
          memberId: resolvedMId || undefined,
          userId: userAuthId || undefined,
          email: userAuthEmail || undefined,
          contentId: effectiveCId || undefined
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit report');

      setReportFeedback({
        type: 'success',
        message: 'Report submitted successfully! Our team will review and update it.'
      });
      setTimeout(() => {
        setReportingQuestion(null);
        setReportFeedback(null);
      }, 1400);
    } catch (err) {
      setReportFeedback({
        type: 'error',
        message: err.message || 'Failed to submit report. Please try again.'
      });
    } finally {
      setIsSubmittingReport(false);
    }
  };

  // Group questions into distinct Parent Subjects and Child Chapters (scoped by selectedFolder)
  const { parentSubjects, childSubjectsByParent, isSingleParentCourse } = useMemo(() => {
    if (!data?.questions) return { parentSubjects: [], childSubjectsByParent: {}, isSingleParentCourse: false };

    // Scope questions to selectedFolder so counts and available options are ALWAYS accurate!
    const scopedQuestions = selectedFolder === 'All'
      ? data.questions
      : data.questions.filter(q => q.folder_name === selectedFolder);

    const parentMap = {};
    const directSubjectsMap = {};

    scopedQuestions.forEach(q => {
      const pName = q.parent_subject || null;
      const sName = q.subject || 'General';

      directSubjectsMap[sName] = (directSubjectsMap[sName] || 0) + 1;

      if (pName) {
        if (!parentMap[pName]) {
          parentMap[pName] = { name: pName, count: 0, children: {} };
        }
        parentMap[pName].count++;
        parentMap[pName].children[sName] = (parentMap[pName].children[sName] || 0) + 1;
      }
    });

    const distinctParents = Object.keys(parentMap);
    // If all questions in this scope share a single overarching parent course subject
    // (e.g. "Agriculture (Code-431)" or "Civil Engineering (Code-443)"),
    // or if questions have no parent subject,
    // then the selectable subjects are directly the syllabus units/subjects!
    const isSingleParent = distinctParents.length <= 1;

    if (isSingleParent) {
      const units = Object.entries(directSubjectsMap)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

      return {
        parentSubjects: [{ name: 'All', count: scopedQuestions.length }, ...units],
        childSubjectsByParent: {},
        isSingleParentCourse: true
      };
    } else {
      // Multiple parent subjects (e.g. Content 5923 with 10 units as parents and 121 chapters as children)
      const parents = Object.values(parentMap)
        .map(p => ({ name: p.name, count: p.count }))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

      const childrenMap = {};
      Object.entries(parentMap).forEach(([pName, pData]) => {
        childrenMap[pName] = Object.entries(pData.children)
          .map(([cName, cCount]) => ({ name: cName, count: cCount }))
          .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
      });

      return {
        parentSubjects: [{ name: 'All', count: scopedQuestions.length }, ...parents],
        childSubjectsByParent: childrenMap,
        isSingleParentCourse: false
      };
    }
  }, [data, selectedFolder]);

  // Child chapters available under the currently selected parent subject
  const availableChildSubjects = useMemo(() => {
    if (selectedParentSubject === 'All') return [];
    return childSubjectsByParent[selectedParentSubject] || [];
  }, [selectedParentSubject, childSubjectsByParent]);

  // Auto-reset child chapter and validate parent subject when folder or parent changes
  useEffect(() => {
    if (selectedFolder !== 'All') {
      if (selectedParentSubject !== 'All') {
        const parentStillValid = parentSubjects.some(p => p.name === selectedParentSubject);
        if (!parentStillValid) {
          setSelectedParentSubject('All');
          setSelectedChildSubject('All');
          return;
        }
      }
    }
    if (selectedChildSubject !== 'All') {
      const childStillValid = availableChildSubjects.some(c => c.name === selectedChildSubject);
      if (!childStillValid) {
        setSelectedChildSubject('All');
      }
    }
  }, [selectedFolder, selectedParentSubject, parentSubjects, availableChildSubjects]);

  // Distinct source folders with counts
  const sourceFoldersWithCounts = useMemo(() => {
    if (!data?.questions) return [{ name: 'All', count: 0 }];
    const counts = {};
    data.questions.forEach(q => {
      const f = q.folder_name || 'Unknown Folder';
      counts[f] = (counts[f] || 0) + 1;
    });
    const list = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }));
    return [{ name: 'All', count: data.questions.length }, ...list];
  }, [data]);

  // Filtered Questions with separate Parent & Child Subject filters
  const filteredQuestions = useMemo(() => {
    if (!data?.questions) return [];
    return data.questions.filter(q => {
      const qText = (q.question_text || '').toLowerCase();
      const expText = (q.explanation || '').toLowerCase();
      const optText = (q.options || []).map(o => o.text || '').join(' ').toLowerCase();
      const search = searchQuery.toLowerCase().trim();

      const matchesSearch = !search || qText.includes(search) || expText.includes(search) || optText.includes(search);

      let matchesParent = true;
      let matchesChild = true;

      if (isSingleParentCourse) {
        // In single-parent course mode, selectedParentSubject directly filters by syllabus unit/subject
        matchesParent = selectedParentSubject === 'All' || q.subject === selectedParentSubject;
      } else {
        // In multi-parent mode, selectedParentSubject filters by parent unit name
        const qParent = q.parent_subject || q.subject || 'General';
        matchesParent = selectedParentSubject === 'All' || qParent === selectedParentSubject;
        matchesChild = selectedChildSubject === 'All' || q.subject === selectedChildSubject;
      }

      const matchesFolder = selectedFolder === 'All' || q.folder_name === selectedFolder;
      const matchesBookmark = !showBookmarkedOnly || q.is_bookmarked;

      return matchesSearch && matchesParent && matchesChild && matchesFolder && matchesBookmark;
    });
  }, [data, searchQuery, selectedParentSubject, selectedChildSubject, selectedFolder, showBookmarkedOnly, isSingleParentCourse]);

  // Load saved pagination state (lastPage, pageSize) per booklet
  useEffect(() => {
    if (!contentId || typeof window === 'undefined') {
      setViewStateHydrated(true);
      return;
    }
    try {
      const raw = localStorage.getItem(`ebooklet_view_${contentId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.pageSize === 'number' && [10, 20, 50].includes(parsed.pageSize)) {
          setPageSize(parsed.pageSize);
        }
        if (typeof parsed?.lastPage === 'number' && parsed.lastPage >= 1) {
          setCurrentPage(parsed.lastPage);
        }
        if (typeof parsed?.lastIndex === 'number' && parsed.lastIndex >= 0) {
          setDesktopIndex(parsed.lastIndex);
          setPaletteChunk(Math.floor(parsed.lastIndex / 100));
        }
      }
    } catch (_) {}
    setViewStateHydrated(true);
  }, [contentId]);

  const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / pageSize));
  const safePage = Math.max(1, Math.min(currentPage, totalPages));
  const pageStartIdx = (safePage - 1) * pageSize;
  const rangeStart = filteredQuestions.length === 0 ? 0 : pageStartIdx + 1;
  const rangeEnd = Math.min(pageStartIdx + pageSize, filteredQuestions.length);

  const safeObsIndex = filteredQuestions.length === 0 ? 0 : Math.max(0, Math.min(obsIndex, filteredQuestions.length - 1));
  const safeDesktopIndex = filteredQuestions.length === 0 ? 0 : Math.max(0, Math.min(desktopIndex, filteredQuestions.length - 1));

  const displayedQuestions = useMemo(() => {
    if (pendingPrint) return filteredQuestions;
    if (obsMode) {
      return filteredQuestions.length > 0 ? [filteredQuestions[safeObsIndex]] : [];
    }
    if (isDesktop) {
      return filteredQuestions.length > 0 ? [filteredQuestions[safeDesktopIndex]] : [];
    }
    return filteredQuestions.slice(pageStartIdx, pageStartIdx + pageSize);
  }, [filteredQuestions, pageStartIdx, pageSize, pendingPrint, obsMode, safeObsIndex, isDesktop, safeDesktopIndex]);

  const goDesktopQuestion = (nextIdx) => {
    if (filteredQuestions.length === 0) return;
    const clamped = Math.max(0, Math.min(nextIdx, filteredQuestions.length - 1));
    setDesktopIndex(clamped);
    setPaletteChunk(Math.floor(clamped / 100));
    containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (!isDesktop || obsMode) return;
    const handleKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || reportingQuestion || isJumpModalOpen) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goDesktopQuestion(safeDesktopIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goDesktopQuestion(safeDesktopIndex - 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDesktop, obsMode, safeDesktopIndex, filteredQuestions.length, reportingQuestion, isJumpModalOpen]);

  const enterObsMode = () => {
    if (!isStrictAdmin) return;
    const startIdx = isDesktop ? safeDesktopIndex : pageStartIdx;
    setObsIndex(Math.max(0, Math.min(startIdx, Math.max(0, filteredQuestions.length - 1))));
    setObsRevealAnswer(false);
    setObsSelectedOption(null);
    setObsMode(true);
  };

  const goObsQuestion = (nextIdx) => {
    if (filteredQuestions.length === 0) return;
    const clamped = Math.max(0, Math.min(nextIdx, filteredQuestions.length - 1));
    setObsIndex(clamped);
    setObsRevealAnswer(false);
    setObsSelectedOption(null);
    containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (!obsMode) return;
    const handleKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || reportingQuestion || isJumpModalOpen) return;
      if (e.key === 'ArrowRight' || e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        goObsQuestion(safeObsIndex + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        goObsQuestion(safeObsIndex - 1);
      } else if (e.key === ' ' || e.key === 'a' || e.key === 'A' || e.key === 'Enter') {
        e.preventDefault();
        setObsRevealAnswer((prev) => !prev);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setObsMode(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [obsMode, safeObsIndex, filteredQuestions.length, reportingQuestion, isJumpModalOpen]);

  // Persist pagination & desktop index state
  useEffect(() => {
    if (!viewStateHydrated || !contentId || typeof window === 'undefined') return;
    try {
      localStorage.setItem(
        `ebooklet_view_${contentId}`,
        JSON.stringify({ lastPage: safePage, pageSize, lastIndex: safeDesktopIndex })
      );
    } catch (_) {}
  }, [contentId, viewStateHydrated, safePage, pageSize, safeDesktopIndex]);

  const goToPage = (page) => {
    const clamped = Math.max(1, Math.min(page, totalPages));
    setCurrentPage(clamped);
    setTimeout(() => {
      containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }, 30);
  };

  // Handle direct jump to question number
  const handleJumpTo = (targetNum) => {
    const num = parseInt(targetNum, 10);
    if (isNaN(num) || num < 1 || filteredQuestions.length === 0) return;

    const matchIdx = filteredQuestions.findIndex((q) => q.position === num);
    const resolvedIdx = matchIdx !== -1 ? matchIdx : (num <= filteredQuestions.length ? num - 1 : -1);
    if (resolvedIdx === -1) return;

    if (isDesktop && !obsMode) {
      goDesktopQuestion(resolvedIdx);
      setJumpInput('');
      setIsJumpModalOpen(false);
      return;
    }

    const targetPage = Math.floor(resolvedIdx / pageSize) + 1;
    const targetCardId = `q-card-${filteredQuestions[resolvedIdx].position}`;
    setCurrentPage(targetPage);

    setJumpInput('');
    setIsJumpModalOpen(false);

    // Scroll into view after page renders
    setTimeout(() => {
      const el = document.getElementById(targetCardId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('ring-2', 'ring-indigo-500', 'ring-offset-2');
        setTimeout(() => {
          el.classList.remove('ring-2', 'ring-indigo-500', 'ring-offset-2');
        }, 2200);
      }
    }, 80);
  };

  // Admin-only PDF / Print handler
  const openPrintWindow = () => {
    if (!isStrictAdmin || !printContentRef.current || typeof window === 'undefined') return;
    const printWindow = window.open('', '_blank', 'width=1024,height=768');
    if (!printWindow) {
      alert('Please allow pop-ups to print or save as PDF.');
      return;
    }

    const escapeHtml = (val) => String(val || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const docTitle = data?.title || 'Topicwise PYQ E-Booklet';
    const contextParts = [
      data?.course_name || courseTitle,
      data?.chapter_name || chapterTitle
    ].filter(Boolean);

    const filterParts = [];
    if (selectedFolder !== 'All') filterParts.push(selectedFolder);
    if (selectedParentSubject !== 'All') filterParts.push(cleanSubjectTitle(selectedParentSubject));
    if (selectedChildSubject !== 'All') filterParts.push(cleanSubjectTitle(selectedChildSubject));
    if (showBookmarkedOnly) filterParts.push('Bookmarked Only');
    if (searchQuery.trim()) filterParts.push(`Search: "${searchQuery.trim()}"`);
    filterParts.push(`${filteredQuestions.length} Questions`);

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
  <title>${escapeHtml(docTitle)}</title>
  ${stylesHtml}
  <style>
    @page { size: A4; margin: 12mm 14mm 18mm 14mm; }
    html, body { background: #ffffff !important; color: #0f172a !important; overflow: visible !important; max-width: none !important; width: auto !important; }
    .pyq-print-root { max-width: 100% !important; margin: 0 auto !important; padding: 0 !important; }
    .pyq-print-body * { box-shadow: none !important; -webkit-user-select: text !important; user-select: text !important; }
    .pyq-print-body .pyq-card-actions,
    .pyq-print-body .print\\:hidden,
    .pyq-print-body button { display: none !important; }
    .pyq-print-body article {
      break-inside: avoid;
      page-break-inside: avoid;
      border: 1px solid #cbd5e1 !important;
      border-radius: 8px !important;
      margin-bottom: 12px !important;
      background: #ffffff !important;
    }
    .pyq-print-body .katex-container,
    .pyq-print-body .katex-display-container,
    .pyq-print-body .katex-display,
    .pyq-print-body .katex,
    .pyq-print-body .table-responsive-wrapper,
    .pyq-print-body .overflow-x-auto {
      overflow: visible !important;
      overflow-x: visible !important;
      overflow-y: visible !important;
      max-width: none !important;
    }
    .pyq-print-body .katex,
    .pyq-print-body .katex * {
      color: #0f172a !important;
      visibility: visible !important;
      opacity: 1 !important;
    }
    .pyq-print-body table { width: 100% !important; border-collapse: collapse; margin: 8px 0; }
    .pyq-print-body th, .pyq-print-body td { border: 1px solid #cbd5e1; padding: 5px 8px; }
    .pyq-print-footer {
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
      .pyq-print-footer {
        position: fixed;
        bottom: 0;
        left: 0;
        right: 0;
        margin-top: 0;
        padding: 6px 0;
        background: #ffffff !important;
      }
    }
  </style>
</head>
<body>
  <div class="pyq-print-root">
    <div class="pyq-print-body">
      <div style="border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px;">
        ${contextParts.length > 0 ? `<div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#64748b;letter-spacing:0.05em;">${escapeHtml(contextParts.join(' • '))}</div>` : ''}
        <h1 style="font-size:19px;font-weight:800;margin:4px 0 0 0;color:#0f172a;">${escapeHtml(docTitle)}</h1>
        <div style="font-size:11px;color:#475569;margin-top:4px;">${escapeHtml(filterParts.join('  •  '))}</div>
      </div>
      ${printContentRef.current.innerHTML}
    </div>
    <div class="pyq-print-footer">
      <div><strong style="color:#0f172a;">Mahesh IES Academy</strong> <span style="color:#94a3b8;">&bull;</span> <span>Best Coaching Academy for Engineers</span></div>
      <div style="font-weight:700;color:#0f172a;">Phone / WhatsApp: +91 7658951142</div>
    </div>
  </div>
</body>
</html>`);
    printWindow.document.close();

    const triggerPrint = () => {
      try {
        printWindow.focus();
        printWindow.print();
      } catch (_) {}
    };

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
      } catch (_) {}
      setTimeout(triggerPrint, 120);
    };

    waitForAssets();
  };

  useEffect(() => {
    if (!pendingPrint) return;
    const timer = setTimeout(() => {
      setPendingPrint(false);
      openPrintWindow();
    }, 200);
    return () => clearTimeout(timer);
  }, [pendingPrint, filteredQuestions.length]);

  const handlePrintPdf = () => {
    if (!isStrictAdmin || filteredQuestions.length === 0) return;
    if (filteredQuestions.length > 500 && pageSize < filteredQuestions.length) {
      const ok = window.confirm(
        `All ${filteredQuestions.length} filtered questions will be rendered for printing. Continue?`
      );
      if (!ok) return;
    }
    setPendingPrint(true);
  };

  if (loading) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center p-8 bg-slate-50 text-slate-500">
        <div className="w-9 h-9 border-3 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mb-3" />
        <p className="font-medium text-sm text-slate-700">Loading Topicwise PYQ E-Booklet...</p>
        <p className="text-xs text-slate-400 mt-0.5">Filtering questions from question bank across selected folders</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-md mx-auto my-12 p-6 bg-red-50 border border-red-200 rounded-xl text-center">
        <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
        <h3 className="text-base font-bold text-red-900 mb-1">Unable to Load E-Booklet</h3>
        <p className="text-xs text-red-700 mb-3">{error}</p>
        {onClose && (
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 bg-white border border-red-300 rounded-lg text-xs font-medium text-red-800 hover:bg-red-100 transition-colors"
          >
            Go Back
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      onCopy={(e) => {
        const tag = e.target?.tagName?.toLowerCase();
        if (tag !== 'input' && tag !== 'textarea') e.preventDefault();
      }}
      onContextMenu={(e) => {
        const tag = e.target?.tagName?.toLowerCase();
        if (tag !== 'input' && tag !== 'textarea') e.preventDefault();
      }}
      onDragStart={(e) => e.preventDefault()}
      className={`h-full w-full max-w-[100vw] overflow-y-auto overflow-x-hidden relative select-none ebooklet-protected bg-gradient-to-br from-slate-100 via-indigo-50/70 to-sky-100/70 ${
        obsMode ? '' : 'pb-20'
      }`}
      style={{
        WebkitUserSelect: 'none',
        MozUserSelect: 'none',
        msUserSelect: 'none',
        userSelect: 'none',
        overflowX: 'hidden',
        maxWidth: '100vw',
      }}
    >
      <style jsx global>{`
        html, body {
          overflow: hidden !important;
          max-width: 100vw !important;
          width: 100% !important;
        }
        .ebooklet-protected {
          overflow-x: hidden !important;
          max-width: 100vw !important;
          width: 100% !important;
          box-sizing: border-box !important;
        }
        .ebooklet-protected * {
          -webkit-user-select: none !important;
          -moz-user-select: none !important;
          -ms-user-select: none !important;
          user-select: none !important;
          -webkit-touch-callout: none !important;
          box-sizing: border-box;
        }
        .ebooklet-protected select {
          min-width: 0 !important;
          max-width: 100% !important;
          box-sizing: border-box !important;
        }
        .ebooklet-protected input,
        .ebooklet-protected textarea {
          -webkit-user-select: text !important;
          -moz-user-select: text !important;
          -ms-user-select: text !important;
          user-select: text !important;
          min-width: 0 !important;
        }
      `}</style>
      {/* Compact Top Header & Filters Sticky Bar (Minimal Height on Mobile) */}
      {obsMode ? (() => {
        const currentQ = displayedQuestions[0];
        const subInfo = currentQ
          ? formatSubjectDisplay(currentQ.subject, currentQ.parent_subject, currentQ.folder_name)
          : null;
        const obsSubject =
          selectedParentSubject !== 'All'
            ? cleanSubjectTitle(selectedParentSubject)
            : subInfo?.breadcrumb || '';
        const obsTopic =
          selectedChildSubject !== 'All'
            ? cleanSubjectTitle(selectedChildSubject)
            : subInfo?.title || (!obsSubject ? data?.title || 'PYQ Practice' : '');
        const fullHeading = obsSubject && obsTopic && obsSubject !== obsTopic
          ? `${obsSubject} › ${obsTopic}`
          : (obsTopic || obsSubject || 'PYQ Practice');
        return (
          <div className="group sticky top-0 z-30 bg-white/95 backdrop-blur border-b-2 border-indigo-200/80 px-2 sm:px-4 py-2.5 shadow-xs print:hidden">
            <div className={`${obsAspect === '9:16' ? 'max-w-md' : 'max-w-[1440px]'} mx-auto flex items-center justify-between gap-3 transition-all`}>
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gradient-to-r from-rose-500 to-pink-600 text-white text-xs font-bold tracking-wide shadow-xs shrink-0"
                  title="Presentation / Recording View"
                >
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  <span>LIVE</span>
                </span>
                <span className="text-sm sm:text-base font-bold text-slate-900 truncate" title={fullHeading}>
                  {obsSubject && obsTopic && obsSubject !== obsTopic ? (
                    <>
                      <span className="text-indigo-700">{obsSubject}</span>
                      <span className="text-slate-400 mx-1.5">›</span>
                      <span>{obsTopic}</span>
                    </>
                  ) : (
                    fullHeading
                  )}
                </span>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-600 text-white shadow-2xs shrink-0">
                  {safeObsIndex + 1} / {filteredQuestions.length}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => stepTextZoom(-1)}
                    disabled={textZoom <= ZOOM_STEPS[0]}
                    className="px-1.5 py-0.5 rounded text-slate-700 hover:bg-white disabled:opacity-35 cursor-pointer"
                    title="Decrease text size"
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    onClick={resetTextZoom}
                    className="px-1.5 py-0.5 rounded text-indigo-700 hover:bg-white cursor-pointer tabular-nums"
                    title="Reset text zoom to 100%"
                  >
                    {Math.round(textZoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() => stepTextZoom(1)}
                    disabled={textZoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
                    className="px-1.5 py-0.5 rounded text-slate-700 hover:bg-white disabled:opacity-35 cursor-pointer"
                    title="Increase text size"
                  >
                    A+
                  </button>
                </div>
                <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setObsAspect('16:9')}
                    className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                      obsAspect === '16:9' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                    title="Wide layout for YouTube (16:9)"
                  >
                    16:9
                  </button>
                  <button
                    type="button"
                    onClick={() => setObsAspect('9:16')}
                    className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                      obsAspect === '9:16' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                    title="Vertical layout for Shorts/Reels (9:16)"
                  >
                    9:16
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setObsMode(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 text-xs font-semibold transition-colors cursor-pointer"
                  title="Exit Recording View (Esc)"
                >
                  <X size={13} />
                  <span>Exit</span>
                </button>
              </div>
            </div>
          </div>
        );
      })() : (
      <div className="sticky top-0 z-30 bg-white/98 backdrop-blur border-b border-slate-200 px-2.5 sm:px-6 py-1.5 sm:py-2.5 shadow-xs print:hidden">
        <div className="max-w-7xl mx-auto">
          {/* Desktop/Tablet Title Bar (Hidden on Mobile to save 30% screen height) */}
          <div className="hidden sm:flex sm:items-center justify-between gap-2 mb-2 pb-2 border-b border-slate-100">
            {/* Title & Context */}
            <div className="flex items-center gap-2.5">
              {onClose && (
                <button
                  onClick={onClose}
                  className="p-1.5 -ml-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                  title="Back to Chapter"
                >
                  <ArrowLeft size={18} />
                </button>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <span className="p-1 bg-indigo-50 text-indigo-600 rounded-md">
                    <BookOpen size={16} />
                  </span>
                  <h1 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                    {data?.title || 'Topicwise PYQ E-Booklet'}
                  </h1>
                  {syncingMore && (
                    <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-600 border border-indigo-200 animate-pulse">
                      Syncing all Qs...
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  {(data?.course_name || courseTitle) && (
                    <span>{data?.course_name || courseTitle}</span>
                  )}
                  {(data?.chapter_name || chapterTitle) && (
                    <span>• {data?.chapter_name || chapterTitle}</span>
                  )}
                </div>
              </div>
            </div>

            {/* Actions / Stats / Quick Jump Box */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-md px-2 py-0.5">
                <Hash size={12} className="text-slate-400" />
                <span className="text-[11px] font-medium text-slate-500">Go to:</span>
                <input
                  type="number"
                  min="1"
                  max={filteredQuestions.length || 1}
                  placeholder={`1-${filteredQuestions.length}`}
                  value={jumpInput}
                  onChange={e => setJumpInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleJumpTo(jumpInput); }}
                  className="w-14 text-xs bg-white border border-slate-200 rounded px-1.5 py-0.5 text-center font-bold text-indigo-700 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  style={{ color: '#4338ca', backgroundColor: '#ffffff', colorScheme: 'light' }}
                />
                <button
                  onClick={() => handleJumpTo(jumpInput)}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 px-1 py-0.5 rounded cursor-pointer"
                  title="Jump directly to question"
                >
                  Go
                </button>
              </div>

              {isDesktop ? (
                <>
                  <span className="text-xs font-semibold px-2.5 py-1 bg-slate-100 text-slate-700 rounded-full border border-slate-200 whitespace-nowrap shrink-0 tabular-nums">
                    Q{filteredQuestions.length === 0 ? 0 : safeDesktopIndex + 1} / {filteredQuestions.length}
                  </span>

                  <button
                    type="button"
                    onClick={() => setShowPalette((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      showPalette
                        ? 'border-indigo-300 bg-indigo-600 text-white hover:bg-indigo-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                    title={showPalette ? 'Hide Question Palette' : 'Show Question Palette'}
                  >
                    <LayoutGrid size={13} />
                    <span>Palette</span>
                  </button>
                </>
              ) : (
                <>
                  <span className="text-xs font-semibold px-2.5 py-1 bg-slate-100 text-slate-700 rounded-full border border-slate-200 whitespace-nowrap shrink-0">
                    Page {safePage}/{totalPages} • Q{rangeStart}–{rangeEnd} ({filteredQuestions.length})
                  </span>

                  <select
                    value={pageSize}
                    onChange={(e) => {
                      const nextSize = Number(e.target.value);
                      setPageSize(nextSize);
                      setCurrentPage(1);
                    }}
                    aria-label="Questions per page"
                    className="text-xs font-semibold bg-white border border-slate-200 rounded-md px-2 py-1 text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer shrink-0"
                  >
                    <option value={10}>10 / page</option>
                    <option value={20}>20 / page</option>
                    <option value={50}>50 / page</option>
                  </select>
                </>
              )}

              <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold shrink-0">
                <button
                  type="button"
                  onClick={() => stepTextZoom(-1)}
                  disabled={textZoom <= ZOOM_STEPS[0]}
                  className="px-1.5 py-0.5 rounded text-slate-700 hover:bg-white disabled:opacity-35 cursor-pointer"
                  title="Decrease text size"
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={resetTextZoom}
                  className="px-1.5 py-0.5 rounded text-indigo-700 hover:bg-white cursor-pointer tabular-nums"
                  title="Reset text zoom to 100%"
                >
                  {Math.round(textZoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => stepTextZoom(1)}
                  disabled={textZoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
                  className="px-1.5 py-0.5 rounded text-slate-700 hover:bg-white disabled:opacity-35 cursor-pointer"
                  title="Increase text size"
                >
                  A+
                </button>
              </div>

              {isStrictAdmin && (
                <button
                  type="button"
                  onClick={enterObsMode}
                  disabled={filteredQuestions.length === 0}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Show 1 MCQ at a time for OBS recording (Admin only)"
                >
                  <Monitor size={13} />
                  <span>OBS Mode</span>
                </button>
              )}

              {isStrictAdmin && (
                <button
                  onClick={handlePrintPdf}
                  disabled={pendingPrint || filteredQuestions.length === 0}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Print or Save PYQ Booklet as PDF (Admin only)"
                >
                  <Printer size={13} />
                  <span>{pendingPrint ? 'Preparing...' : 'PDF / Print'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Ultra-Compact Filter & Search Toolbar (Single/Double Row Max on Mobile) */}
          <div className="flex flex-col gap-1.5">
            {/* Row 1: Search + Count + Bookmark Toggle + Clear Filters */}
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search questions, formulas..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full pl-7 pr-7 py-1 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-md placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 shadow-2xs"
                  style={{ color: '#0f172a', backgroundColor: '#ffffff', colorScheme: 'light' }}
                />
                {searchQuery ? (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 rounded-full"
                    title="Clear search"
                  >
                    <X size={12} />
                  </button>
                ) : null}
              </div>

              {/* Counter Badge */}
              <span className={`text-[11px] font-bold px-2 py-1 rounded-md border shrink-0 ${
                searchQuery.trim()
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-indigo-50 text-indigo-700 border-indigo-100'
              }`}>
                {searchQuery.trim() ? `${filteredQuestions.length} Matches` : `${filteredQuestions.length} Qs`}
              </span>

              {/* Bookmark Toggle Icon */}
              <button
                onClick={() => setShowBookmarkedOnly(!showBookmarkedOnly)}
                className={`p-1.5 rounded-md border text-xs transition-colors shrink-0 ${
                  showBookmarkedOnly
                    ? 'bg-amber-500 text-white border-amber-600'
                    : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                }`}
                title="Toggle Bookmarked Only"
              >
                <Bookmark size={13} fill={showBookmarkedOnly ? 'currentColor' : 'none'} />
              </button>

              {isStrictAdmin && (
                <button
                  onClick={handlePrintPdf}
                  disabled={pendingPrint || filteredQuestions.length === 0}
                  className="sm:hidden p-1.5 rounded-md border border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-50 text-xs transition-colors shrink-0 cursor-pointer"
                  title="Print or Save PYQ Booklet as PDF (Admin only)"
                >
                  <Printer size={13} />
                </button>
              )}

              {/* Clear active filters button */}
              {(selectedParentSubject !== 'All' || selectedChildSubject !== 'All' || selectedFolder !== 'All' || searchQuery || showBookmarkedOnly) && (
                <button
                  onClick={() => {
                    setSelectedParentSubject('All');
                    setSelectedChildSubject('All');
                    setSelectedFolder('All');
                    setSearchQuery('');
                    setShowBookmarkedOnly(false);
                  }}
                  className="p-1.5 text-xs text-rose-600 hover:bg-rose-50 rounded-md border border-rose-200 shrink-0"
                  title="Clear all filters"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Row 2: Two Side-by-side Dropdowns on Mobile */}
            <div className="grid grid-cols-2 gap-1.5 w-full min-w-0">
              {/* Folder Filter */}
              <div className="w-full min-w-0">
                <select
                  value={selectedFolder}
                  onChange={e => {
                    setSelectedFolder(e.target.value);
                  }}
                  className="w-full min-w-0 py-1 px-1.5 text-[11px] font-medium bg-white border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 truncate"
                  style={{ color: '#1e293b', backgroundColor: '#ffffff', colorScheme: 'light' }}
                >
                  {sourceFoldersWithCounts.map(f => (
                    <option key={f.name} value={f.name}>
                      {f.name === 'All' ? `All Folders (${f.count})` : `${f.name} (${f.count})`}
                    </option>
                  ))}
                </select>
              </div>

              {/* Unified Hierarchical Subject / Chapter Filter */}
              <div className="relative w-full min-w-0" ref={subjectDropdownRef}>
                {(() => {
                  const selectedChildObj = availableChildSubjects.find(c => c.name === selectedChildSubject);
                  const selectedParentObj = parentSubjects.find(p => p.name === selectedParentSubject);
                  const allCount = parentSubjects[0]?.count || 0;
                  const selectedLabel = selectedChildSubject !== 'All'
                    ? `${cleanSubjectTitle(selectedChildSubject)} (${selectedChildObj?.count ?? 0})`
                    : selectedParentSubject !== 'All'
                      ? `${cleanSubjectTitle(selectedParentSubject)} (${selectedParentObj?.count ?? 0})`
                      : `All Subjects (${allCount})`;

                  const hasSelection = selectedParentSubject !== 'All' || selectedChildSubject !== 'All';
                  const term = subjectFilterSearch.trim().toLowerCase();

                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsSubjectDropdownOpen(prev => !prev)}
                        className={`w-full min-w-0 py-1 pl-2 pr-6 text-[11px] font-semibold border rounded-md focus:outline-none focus:ring-1 focus:ring-indigo-500 flex items-center justify-between text-left cursor-pointer transition-colors ${
                          hasSelection
                            ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                            : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                        }`}
                        title={selectedLabel}
                      >
                        <span className="truncate">{selectedLabel}</span>
                        <ChevronDown
                          size={13}
                          className={`absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none transition-transform ${
                            isSubjectDropdownOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isSubjectDropdownOpen && (
                        <div className="absolute right-0 top-full mt-1.5 w-72 sm:w-96 max-h-96 flex flex-col bg-white border border-slate-200 rounded-xl shadow-xl z-40 overflow-hidden">
                          <div className="p-2 border-b border-slate-100 bg-slate-50/70">
                            <div className="relative">
                              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                              <input
                                type="text"
                                value={subjectFilterSearch}
                                onChange={(e) => setSubjectFilterSearch(e.target.value)}
                                placeholder="Search subject or chapter..."
                                className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                autoFocus
                              />
                              {subjectFilterSearch && (
                                <button
                                  type="button"
                                  onClick={() => setSubjectFilterSearch('')}
                                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                >
                                  <X size={12} />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="overflow-y-auto p-1.5 space-y-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedParentSubject('All');
                                setSelectedChildSubject('All');
                                setIsSubjectDropdownOpen(false);
                              }}
                              className={`w-full px-2.5 py-2 rounded-lg text-xs flex items-center justify-between cursor-pointer ${
                                !hasSelection
                                  ? 'bg-indigo-50 text-indigo-800 font-semibold'
                                  : 'hover:bg-slate-50 text-slate-700 font-medium'
                              }`}
                            >
                              <span>All Subjects</span>
                              <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                                {allCount}
                              </span>
                            </button>

                            {parentSubjects
                              .filter(p => p.name !== 'All')
                              .map(p => {
                                const children = childSubjectsByParent[p.name] || [];
                                const parentLabel = cleanSubjectTitle(p.name);
                                const parentMatches = !term || parentLabel.toLowerCase().includes(term);
                                const matchingChildren = term
                                  ? children.filter(c => cleanSubjectTitle(c.name).toLowerCase().includes(term))
                                  : children;

                                if (!parentMatches && matchingChildren.length === 0) return null;

                                const isExpanded = term
                                  ? matchingChildren.length > 0
                                  : expandedSubjectParents.has(p.name) || selectedParentSubject === p.name;
                                const isParentSelected =
                                  selectedParentSubject === p.name && selectedChildSubject === 'All';

                                return (
                                  <div key={p.name}>
                                    <div
                                      onClick={() => {
                                        setSelectedParentSubject(p.name);
                                        setSelectedChildSubject('All');
                                        setIsSubjectDropdownOpen(false);
                                      }}
                                      className={`px-2 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                        isParentSelected
                                          ? 'bg-indigo-50 text-indigo-900 font-semibold'
                                          : 'hover:bg-slate-50 text-slate-900 font-semibold'
                                      }`}
                                    >
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        {children.length > 0 ? (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setExpandedSubjectParents(prev => {
                                                const next = new Set(prev);
                                                if (next.has(p.name)) next.delete(p.name);
                                                else next.add(p.name);
                                                return next;
                                              });
                                            }}
                                            className="p-0.5 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-200/60 shrink-0"
                                            aria-label={isExpanded ? 'Collapse chapters' : 'Expand chapters'}
                                          >
                                            {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                          </button>
                                        ) : (
                                          <span className="w-4 shrink-0" />
                                        )}
                                        <span className="truncate" title={parentLabel}>
                                          {parentLabel}
                                        </span>
                                      </div>
                                      <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold shrink-0">
                                        {p.count}
                                      </span>
                                    </div>

                                    {isExpanded && (parentMatches ? children : matchingChildren).length > 0 && (
                                      <div className="space-y-0.5 mt-0.5">
                                        {(parentMatches ? children : matchingChildren).map(c => {
                                          const childLabel = cleanSubjectTitle(c.name);
                                          const isChildSelected =
                                            selectedParentSubject === p.name && selectedChildSubject === c.name;
                                          return (
                                            <div
                                              key={c.name}
                                              onClick={() => {
                                                setSelectedParentSubject(p.name);
                                                setSelectedChildSubject(c.name);
                                                setIsSubjectDropdownOpen(false);
                                              }}
                                              style={{ paddingLeft: '26px' }}
                                              className={`pr-2 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                                isChildSelected
                                                  ? 'bg-emerald-50 text-emerald-900 font-semibold'
                                                  : 'hover:bg-slate-50 text-slate-600'
                                              }`}
                                            >
                                              <div className="flex items-center gap-1.5 min-w-0">
                                                <span className="text-slate-300 shrink-0">↳</span>
                                                <span className="truncate" title={childLabel}>
                                                  {childLabel}
                                                </span>
                                              </div>
                                              <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold shrink-0">
                                                {c.count}
                                              </span>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Main Reading Container (Zero left/right padding on mobile for edge-to-edge unified card layout) */}
      <div
        ref={printContentRef}
        className={obsMode
          ? `${obsAspect === '9:16' ? 'max-w-md' : 'max-w-[1440px]'} mx-auto px-2 sm:px-4 pt-4 sm:pt-6 pb-6 flex flex-col gap-4 transition-all`
          : isDesktop
            ? 'max-w-[1440px] mx-auto px-5 mt-4 pb-8'
            : 'max-w-7xl mx-auto px-0 sm:px-5 mt-1 sm:mt-4 space-y-2 sm:space-y-3.5'}
      >
        {filteredQuestions.length === 0 ? (
          <div className="text-center py-10 bg-white rounded-none sm:rounded-xl border-y sm:border border-slate-200 p-6">
            <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <h3 className="text-sm font-bold text-slate-800">No questions match your filter</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {selectedFolder !== 'All' && selectedChildSubject !== 'All'
                ? `There are no questions in "${selectedChildSubject}" for "${selectedFolder}".`
                : 'Try clearing your search query or selecting "All" topics.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-3">
              {selectedChildSubject !== 'All' && (
                <button
                  onClick={() => setSelectedChildSubject('All')}
                  className="px-3 py-1 bg-indigo-50 text-indigo-700 rounded-md text-xs font-semibold hover:bg-indigo-100 transition-colors cursor-pointer"
                >
                  Show All in {selectedParentSubject === 'All' ? 'Folder' : selectedParentSubject.replace(/Unit [IVXLCDM]+:\s*/i, '')}
                </button>
              )}
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedParentSubject('All');
                  setSelectedChildSubject('All');
                  setSelectedFolder('All');
                  setShowBookmarkedOnly(false);
                }}
                className="px-3 py-1 bg-slate-100 text-slate-700 rounded-md text-xs font-semibold hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Reset All Filters
              </button>
            </div>
          </div>
        ) : (
          <div className={isDesktop && !obsMode && !pendingPrint ? 'flex items-start gap-4' : ''}>
            <div className={isDesktop && !obsMode && !pendingPrint ? 'flex-1 min-w-0 space-y-3' : 'space-y-2 sm:space-y-3.5'}>
          {displayedQuestions.map((q) => {
            // Filter out non-functional Option E placeholder unless marked correct
            const cleanedOptions = (q.options || []).filter(
              opt => !(opt.label?.toLowerCase() === 'e' && /answer not known/i.test(opt.text || '') && !opt.is_correct)
            );
            const isNat = isNatQuestion(q) || cleanedOptions.length === 0;
            const isDesktopSplit = isDesktop && !obsMode && !pendingPrint;

            return (
              <article
                key={`${q.original_folder_id}_${q.id}`}
                id={`q-card-${q.position}`}
                className={`bg-white overflow-hidden transition-all duration-200 print:border-slate-300 print:shadow-none print:break-inside-avoid ${
                  obsMode
                    ? 'rounded-2xl border-2 border-indigo-200 shadow-xl shadow-indigo-900/10'
                    : 'rounded-none sm:rounded-2xl border-y-2 sm:border-2 border-indigo-200/90 shadow-lg shadow-indigo-900/8'
                }`}
              >
                {/* Structured Question Header */}
                <div className={`border-b flex flex-col gap-1.5 bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 border-indigo-700/30 ${
                  obsMode
                    ? 'px-5 sm:px-7 py-3'
                    : 'px-3 sm:px-4 py-2.5'
                }`}>
                  {/* Row 1: Question Number + Exam Badge (Left) & Action Icons (Right) */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      {/* Continuous Question Number Pill */}
                      <span className={`inline-flex items-center justify-center rounded-md font-extrabold tracking-wide shadow-2xs shrink-0 bg-amber-400 text-slate-950 ${
                        obsMode ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[11px]'
                      }`}>
                        Q{q.position}
                      </span>

                      {/* Clean Formatted Exam Source Badge */}
                      {q.folder_name && (
                        <span className={`inline-flex items-center gap-1.5 font-semibold rounded-md shadow-2xs truncate max-w-[210px] sm:max-w-none bg-white/15 text-white border border-white/25 backdrop-blur-xs ${
                          obsMode ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[11px]'
                        }`}>
                          <span className="text-amber-300">📅</span>
                          <span className="truncate">{formatExamBadge(q.folder_name)}</span>
                          {!obsMode && q.original_position > 0 && (
                            <span className="text-indigo-100 font-mono text-[10px] shrink-0">#{q.original_position}</span>
                          )}
                        </span>
                      )}

                      {/* NAT Badge & Marks (hidden in OBS Mode) */}
                      {!obsMode && isNatQuestion(q) && (
                        <span className="inline-flex items-center text-[10.5px] font-bold text-amber-200 bg-white/15 border border-white/25 px-1.5 py-0.5 rounded shadow-2xs">
                          NAT
                        </span>
                      )}
                      {!obsMode && (() => {
                        const marks = resolveMarks(q);
                        const label = Number(marks) === 1 ? '1 Mark' : `${marks} Marks`;
                        return (
                          <span className={`inline-flex items-center text-[10.5px] font-bold px-1.5 py-0.5 rounded shadow-2xs border ${
                            Number(marks) === 2 
                              ? 'text-amber-200 bg-amber-400/20 border-amber-300/40' 
                              : 'text-white/90 bg-white/15 border-white/25'
                          }`}>
                            {label}
                          </span>
                        );
                      })()}
                    </div>

                    {/* Google Search, Report & Bookmark Action Icons (hidden in OBS Mode) */}
                    {!obsMode && (
                    <div className="pyq-card-actions flex items-center gap-1 shrink-0 print:hidden">
                      {(() => {
                        const googleQuery = buildGoogleQuestionQuery(
                          q.question_text || q.question || '',
                          isNat ? [] : cleanedOptions
                        );
                        if (!googleQuery) return null;
                        return (
                          <a
                            href={`https://www.google.com/search?q=${encodeURIComponent(googleQuery)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold text-white/85 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                            title="Search this question on Google"
                          >
                            <Search size={12} />
                            <span className="hidden sm:inline">Google</span>
                          </a>
                        );
                      })()}

                      {isAdmin && (
                        <a
                          href={`/questions/edit/${q.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold text-amber-200 hover:text-white hover:bg-white/15 transition-colors cursor-pointer print:hidden"
                          title={`Edit Question #${q.id}`}
                        >
                          <Pencil size={12} />
                          <span className="hidden sm:inline">Edit</span>
                        </a>
                      )}

                      <button
                        onClick={() => openReportModal(q)}
                        className="p-1 rounded text-white/80 hover:text-rose-200 hover:bg-white/15 transition-colors cursor-pointer"
                        title="Report issue in this question"
                      >
                        <Flag size={14} />
                      </button>

                      <button
                        onClick={() => toggleBookmark(q.id)}
                        className={`p-1 rounded transition-colors cursor-pointer ${
                          q.is_bookmarked
                            ? 'text-amber-300 hover:text-amber-200'
                            : 'text-white/80 hover:text-white hover:bg-white/15'
                        }`}
                        title={q.is_bookmarked ? 'Remove Bookmark' : 'Bookmark Question'}
                      >
                        <Bookmark size={15} fill={q.is_bookmarked ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                    )}
                  </div>

                  {/* Row 2: Clean Subject / Topic Tag (hidden in OBS Mode) */}
                  {!obsMode && q.subject && (() => {
                    const subInfo = formatSubjectDisplay(q.subject, q.parent_subject, q.folder_name);
                    if (!subInfo?.title) return null;
                    return (
                      <div className="flex items-start gap-1.5 text-[11px] sm:text-[11.5px] font-medium text-white bg-white/15 border border-white/20 px-2.5 py-1 rounded-md leading-snug w-full">
                        <BookOpen size={12} className="text-amber-300 shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          {subInfo.breadcrumb && (
                            <span className="text-indigo-100 text-[10.5px] font-normal mr-1.5">
                              {subInfo.breadcrumb} ›
                            </span>
                          )}
                          <span className="font-semibold text-white">{subInfo.title}</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Unified Question Content + Solution (Split-screen on Desktop, Stacked on Mobile/OBS/Print) */}
                <div className={isDesktopSplit ? 'grid grid-cols-1 lg:grid-cols-12 items-stretch' : ''}>
                <div className={
                  obsMode
                    ? 'px-4 pt-4 pb-3.5 sm:px-6 sm:pt-5 sm:pb-4'
                    : isDesktopSplit
                      ? 'lg:col-span-6 p-5 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col justify-start'
                      : 'px-3 pt-3 pb-2.5 sm:px-4 sm:pt-3.5 sm:pb-3'
                }>
                  {/* Question Prompt */}
                  <div
                    className={obsMode
                      ? 'text-slate-900 font-semibold leading-relaxed mb-5 whitespace-normal [&_p]:m-0 [&_p]:mb-2 [&_p:last-child]:mb-0 [&_table]:whitespace-normal'
                      : 'text-slate-900 font-medium leading-relaxed mb-2.5 whitespace-normal [&_p]:m-0 [&_p]:mb-1.5 [&_p:last-child]:mb-0 [&_table]:whitespace-normal'
                    }
                    style={{
                      fontSize: `${((obsMode ? (obsAspect === '9:16' ? 18 : 20) : 14.5) * textZoom).toFixed(1)}px`,
                    }}
                  >
                    <MathText formatQuestion highlightQuery={searchQuery}>{q.question_text}</MathText>
                  </div>

                  {/* Compact Options Grid or NAT Answer Box */}
                  {isNat ? (
                    <div className="p-3 sm:p-3.5 bg-gradient-to-r from-purple-50/80 via-indigo-50/50 to-blue-50/40 border border-purple-200/90 rounded-xl flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-purple-600 text-white flex items-center justify-center font-bold font-mono text-sm shadow-xs shrink-0">
                          #
                        </div>
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-wider text-purple-950 flex items-center gap-1.5">
                            <span>Numerical Answer Type (NAT)</span>
                            <span className="text-[10px] font-semibold text-purple-700 bg-purple-100/90 px-1.5 py-0.2 rounded border border-purple-200">
                              No Negative Marks
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5">
                            {parseNatTarget(q)?.type === 'range' ? 'Accepted Numerical Range:' : 'Correct Numerical Value:'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {(!obsMode || obsRevealAnswer) ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border-2 border-purple-300 rounded-lg text-sm sm:text-base font-bold font-mono text-purple-950 shadow-xs">
                            <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                            {formatNatAnswerDisplay(q) || (q.answer ? String(q.answer) : 'Numerical Key')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/80 border border-purple-200 rounded-lg text-xs font-semibold text-purple-700">
                            Press Space or Show Answer to reveal
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className={`grid ${
                      isDesktopSplit
                        ? 'grid-cols-1 gap-2'
                        : `${obsMode && obsAspect === '9:16' ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'} ${obsMode ? 'gap-2.5' : 'gap-1.5'}`
                    }`}>
                      {cleanedOptions.map((opt) => {
                        const isMatchedOpt = Boolean(
                          searchQuery &&
                          searchQuery.trim().length >= 2 &&
                          (opt.text || '').toLowerCase().includes(searchQuery.toLowerCase().trim())
                        );

                        const showCorrect = opt.is_correct && (!obsMode || obsRevealAnswer);
                        const isObsSelected = obsMode && obsSelectedOption === opt.label;
                        const showObsWrong = obsMode && obsRevealAnswer && isObsSelected && !opt.is_correct;
                        return (
                          <div
                            key={opt.id || opt.label}
                            onClick={obsMode ? () => setObsSelectedOption((prev) => (prev === opt.label ? null : opt.label)) : undefined}
                            className={`flex items-center gap-3 rounded-xl border-2 transition-all ${
                              obsMode
                                ? 'px-4 py-3 text-sm sm:text-base min-h-[48px] cursor-pointer select-none'
                                : 'px-3 py-2 text-xs sm:text-[13px] min-h-[38px]'
                            } ${
                              showCorrect
                                ? 'bg-emerald-50 border-emerald-500 text-emerald-950 font-semibold ring-1 ring-emerald-300/60'
                                : showObsWrong
                                  ? 'bg-rose-50 border-rose-400 text-rose-950 font-medium ring-1 ring-rose-300/60'
                                  : isObsSelected
                                    ? 'bg-indigo-50 border-indigo-500 text-indigo-950 font-semibold ring-1 ring-indigo-300/60'
                                    : isMatchedOpt
                                      ? 'bg-amber-50/70 border-amber-300 text-slate-900 font-medium ring-1 ring-amber-300/50'
                                      : 'bg-white border-slate-300 text-slate-900 hover:border-indigo-400 hover:bg-indigo-50/40'
                            }`}
                          >
                            <span
                              className={`${obsMode ? 'w-7 h-7 text-xs' : 'w-5 h-5 text-[10.5px]'} shrink-0 rounded-md flex items-center justify-center font-bold uppercase ${
                                showCorrect
                                  ? 'bg-emerald-600 text-white'
                                  : showObsWrong
                                    ? 'bg-rose-500 text-white'
                                    : isObsSelected
                                      ? 'bg-indigo-600 text-white'
                                      : isMatchedOpt
                                        ? 'bg-amber-500 text-white'
                                        : 'bg-indigo-100 border border-indigo-300 text-indigo-800 font-extrabold'
                              }`}
                            >
                              {opt.label}
                            </span>
                            <div
                              className="flex-1 leading-snug [&_p]:m-0 [&_p]:inline"
                              style={{ fontSize: `${((obsMode ? 16 : 13) * textZoom).toFixed(1)}px` }}
                            >
                              <MathText highlightQuery={searchQuery}>{opt.text}</MathText>
                            </div>
                            {showCorrect && (
                              <CheckCircle2 size={obsMode ? 16 : 14} className="text-emerald-600 shrink-0" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Guaranteed Solution Card - Seamless Unified Section (Right side on Desktop, Bottom on Mobile/OBS/Print) */}
                {(!obsMode || obsRevealAnswer) && (
                <div className={
                  obsMode
                    ? 'px-5 py-4 sm:px-7 sm:py-5 bg-emerald-50/40 border-t-2 border-emerald-200'
                    : isDesktopSplit
                      ? 'lg:col-span-6 p-5 bg-emerald-50/35 flex flex-col lg:max-h-[calc(100vh-260px)] lg:overflow-y-auto'
                      : 'px-3 py-2.5 sm:px-4 sm:py-3 bg-emerald-50/40 border-t-2 border-emerald-200'
                }>
                  <div className="flex items-center justify-between mb-2">
                    <span className={`${obsMode ? 'text-xs' : 'text-[11px]'} font-bold uppercase tracking-wider text-indigo-700 flex items-center gap-1.5`}>
                      <CheckCircle2 size={obsMode ? 14 : 12} className="text-emerald-600" />
                      Correct Answer & Solution
                    </span>
                    {isNat ? (
                      <span className={`${obsMode ? 'text-xs px-3 py-1' : 'text-[11px] px-2.5 py-0.5'} font-bold text-purple-900 bg-purple-100/90 border border-purple-300 rounded font-mono shadow-2xs`}>
                        Accepted: {formatNatAnswerDisplay(q) || (q.answer ? String(q.answer) : 'NAT')}
                      </span>
                    ) : cleanedOptions.find(o => o.is_correct) ? (
                      <span className={`${obsMode ? 'text-xs px-3 py-1' : 'text-[11px] px-2 py-0.5'} font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 rounded-md`}>
                        Correct: ({cleanedOptions.find(o => o.is_correct)?.label})
                      </span>
                    ) : null}
                  </div>

                  {q.explanation && q.explanation.trim() ? (
                    <div
                      className={`${obsMode ? 'text-slate-800' : 'text-slate-700'} leading-relaxed font-normal whitespace-normal [&_p]:m-0 [&_p]:mb-1.5 [&_p:last-child]:mb-0 [&_table]:whitespace-normal`}
                      style={{ fontSize: `${((obsMode ? 15 : 12.5) * textZoom).toFixed(1)}px` }}
                    >
                      <MathText highlightQuery={searchQuery}>{q.explanation}</MathText>
                    </div>
                  ) : isNat ? (
                    <div
                      className="text-slate-600 leading-normal"
                      style={{ fontSize: `${((obsMode ? 15 : 12.5) * textZoom).toFixed(1)}px` }}
                    >
                      <span className="font-semibold text-purple-900">
                        Official NAT Key: <strong className="font-mono">{formatNatAnswerDisplay(q) || (q.answer ? String(q.answer) : 'N/A')}</strong>
                      </span>
                    </div>
                  ) : (
                    <div
                      className="text-slate-600 leading-normal"
                      style={{ fontSize: `${((obsMode ? 15 : 12.5) * textZoom).toFixed(1)}px` }}
                    >
                      <span className="font-semibold text-emerald-800">
                        Official Answer: Option ({cleanedOptions.find(o => o.is_correct)?.label || '—'})
                      </span>
                      {cleanedOptions.find(o => o.is_correct)?.text && (
                        <span className="text-slate-600 ml-1">
                          — <MathText inline highlightQuery={searchQuery}>{cleanedOptions.find(o => o.is_correct)?.text}</MathText>
                        </span>
                      )}
                    </div>
                  )}
                </div>
                )}
                </div>

                {/* Subtle Academy Branding Footer in Recording Mode */}
                {obsMode && (
                  <div className="px-5 sm:px-7 py-2.5 bg-gradient-to-r from-slate-50 via-indigo-50/60 to-slate-50 border-t border-indigo-100 flex items-center justify-between text-xs font-bold text-indigo-900">
                    <span>Mahesh IES Academy, Chennai (M: 7658951142)</span>
                  </div>
                )}
              </article>
            );
          })
          }

          {/* Desktop Single-Question Prev / Next Controls */}
          {isDesktop && !obsMode && !pendingPrint && filteredQuestions.length > 0 && (
            <div className="flex items-center justify-between gap-3 pt-1 print:hidden">
              <button
                type="button"
                onClick={() => goDesktopQuestion(safeDesktopIndex - 1)}
                disabled={safeDesktopIndex <= 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs transition-colors cursor-pointer"
              >
                <ChevronLeft size={15} />
                <span>Previous</span>
              </button>

              <div className="text-xs font-medium text-slate-500 flex items-center gap-2">
                <span>
                  Question <strong className="text-slate-800">{safeDesktopIndex + 1}</strong> of{' '}
                  <strong className="text-slate-800">{filteredQuestions.length}</strong>
                </span>
                <span className="hidden xl:inline text-[11px] text-slate-400">• Use ← → keys</span>
              </div>

              <button
                type="button"
                onClick={() => goDesktopQuestion(safeDesktopIndex + 1)}
                disabled={safeDesktopIndex >= filteredQuestions.length - 1}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-semibold hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed shadow-xs transition-colors cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight size={15} />
              </button>
            </div>
          )}
            </div>

            {/* Desktop Question Palette Sidebar */}
            {isDesktop && !obsMode && !pendingPrint && showPalette && (() => {
              const CHUNK_SIZE = 100;
              const totalChunks = Math.max(1, Math.ceil(filteredQuestions.length / CHUNK_SIZE));
              const safeChunk = Math.max(0, Math.min(paletteChunk, totalChunks - 1));
              const chunkStart = safeChunk * CHUNK_SIZE;
              const chunkEnd = Math.min(chunkStart + CHUNK_SIZE, filteredQuestions.length);
              const chunkQuestions = filteredQuestions.slice(chunkStart, chunkEnd);

              return (
                <aside className="w-64 xl:w-72 shrink-0 sticky top-28 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden print:hidden">
                  <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <LayoutGrid size={14} className="text-indigo-600 shrink-0" />
                      <span className="text-xs font-bold text-slate-800 truncate">Question Palette</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 tabular-nums">
                        {filteredQuestions.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowPalette(false)}
                        className="p-0.5 text-slate-400 hover:text-slate-600 rounded transition-colors cursor-pointer"
                        title="Hide Question Palette"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>

                  {totalChunks > 1 && (
                    <div className="px-3 py-2 border-b border-slate-100 bg-white flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPaletteChunk(Math.max(0, safeChunk - 1))}
                        disabled={safeChunk <= 0}
                        className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35 cursor-pointer"
                        title="Previous 100"
                      >
                        <ChevronLeft size={13} />
                      </button>
                      <select
                        value={safeChunk}
                        onChange={(e) => setPaletteChunk(Number(e.target.value))}
                        aria-label="Question range"
                        className="flex-1 text-[11px] font-semibold bg-slate-50 border border-slate-200 rounded-md px-2 py-1 text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                      >
                        {Array.from({ length: totalChunks }, (_, i) => {
                          const s = i * CHUNK_SIZE + 1;
                          const e = Math.min((i + 1) * CHUNK_SIZE, filteredQuestions.length);
                          return (
                            <option key={i} value={i}>
                              Q{s} – Q{e}
                            </option>
                          );
                        })}
                      </select>
                      <button
                        type="button"
                        onClick={() => setPaletteChunk(Math.min(totalChunks - 1, safeChunk + 1))}
                        disabled={safeChunk >= totalChunks - 1}
                        className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35 cursor-pointer"
                        title="Next 100"
                      >
                        <ChevronRight size={13} />
                      </button>
                    </div>
                  )}

                  <div className="p-3 max-h-[calc(100vh-290px)] overflow-y-auto">
                    <div className="grid grid-cols-5 gap-1.5">
                      {chunkQuestions.map((pq, offset) => {
                        const globalIdx = chunkStart + offset;
                        const isActive = globalIdx === safeDesktopIndex;
                        return (
                          <button
                            key={`${pq.original_folder_id}_${pq.id}`}
                            type="button"
                            onClick={() => goDesktopQuestion(globalIdx)}
                            title={`Q${pq.position}${pq.is_bookmarked ? ' (Bookmarked)' : ''}`}
                            className={`h-8 rounded-lg text-[11px] font-bold transition-all cursor-pointer tabular-nums border ${
                              isActive
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs ring-2 ring-indigo-300'
                                : pq.is_bookmarked
                                  ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-300'
                            }`}
                          >
                            {globalIdx + 1}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="px-3 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[10px] font-medium text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600 inline-block" /> Current
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-amber-100 border border-amber-400 inline-block" /> Bookmarked
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-slate-100 border border-slate-300 inline-block" /> Other
                    </span>
                  </div>
                </aside>
              );
            })()}
          </div>
        )}

        {/* OBS Mode Prev / Reveal / Next Controls */}
        {obsMode && filteredQuestions.length > 0 && (
          <div className="flex items-center justify-between gap-3 pt-1 print:hidden">
            <button
              type="button"
              onClick={() => goObsQuestion(safeObsIndex - 1)}
              disabled={safeObsIndex <= 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border-2 border-indigo-200 text-indigo-900 rounded-xl text-sm font-semibold hover:bg-indigo-50 disabled:opacity-40 disabled:cursor-not-allowed shadow-xs transition-colors cursor-pointer"
            >
              <ChevronLeft size={16} />
              <span>Previous</span>
            </button>

            <button
              type="button"
              onClick={() => setObsRevealAnswer((prev) => !prev)}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-xl text-sm font-bold hover:from-indigo-700 hover:to-violet-700 shadow-md shadow-indigo-500/25 transition-all cursor-pointer"
            >
              {obsRevealAnswer ? <EyeOff size={16} /> : <Eye size={16} />}
              <span>{obsRevealAnswer ? 'Hide Answer' : 'Show Answer'}</span>
            </button>

            <button
              type="button"
              onClick={() => goObsQuestion(safeObsIndex + 1)}
              disabled={safeObsIndex >= filteredQuestions.length - 1}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border-2 border-indigo-200 text-indigo-900 rounded-xl text-sm font-semibold hover:bg-indigo-50 disabled:opacity-40 disabled:cursor-not-allowed shadow-xs transition-colors cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight size={16} />
            </button>
          </div>
        )}

        {/* Pagination Controls (Mobile/Tablet only; Desktop uses 1-question-at-a-time + Question Palette) */}
        {!obsMode && !isDesktop && filteredQuestions.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 pb-10 px-3 sm:px-0 print:hidden">
            <div className="text-xs font-medium text-slate-500">
              Showing <span className="font-bold text-slate-800">Q{rangeStart}–{rangeEnd}</span> of{' '}
              <span className="font-bold text-slate-800">{filteredQuestions.length}</span> questions
              {' '}(Page {safePage} of {totalPages})
            </div>

            <div className="flex items-center gap-1.5 flex-wrap justify-center">
              <button
                type="button"
                onClick={() => goToPage(safePage - 1)}
                disabled={safePage <= 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronLeft size={14} />
                <span>Prev</span>
              </button>

              {(() => {
                const pages = [];
                for (let p = 1; p <= totalPages; p++) {
                  if (
                    p === 1 ||
                    p === totalPages ||
                    Math.abs(p - safePage) <= 1
                  ) {
                    pages.push(p);
                  } else if (pages[pages.length - 1] !== '...') {
                    pages.push('...');
                  }
                }
                return pages.map((item, idx) =>
                  item === '...' ? (
                    <span key={`ellipsis-${idx}`} className="px-1.5 text-xs text-slate-400">
                      ...
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => goToPage(item)}
                      className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        item === safePage
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {item}
                    </button>
                  )
                );
              })()}

              <button
                type="button"
                onClick={() => goToPage(safePage + 1)}
                disabled={safePage >= totalPages}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-lg text-xs font-semibold hover:bg-indigo-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Floating Quick Action Navigator & Back to Top (Bottom Right) */}
      <div className="fixed bottom-5 md:bottom-20 right-5 md:right-6 z-40 flex flex-col items-end gap-2 print:hidden">
        {showScrollTop && (
          <button
            onClick={() => containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
            className="p-2.5 bg-white text-slate-600 hover:text-indigo-600 border border-slate-200 rounded-full shadow-lg hover:shadow-xl transition-all cursor-pointer"
            title="Scroll to Top"
          >
            <ArrowUp size={16} />
          </button>
        )}

        {!obsMode && !isDesktop && (
          <button
            onClick={() => setIsJumpModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 text-white rounded-full shadow-lg hover:bg-indigo-700 hover:shadow-xl transition-all cursor-pointer text-xs font-bold tracking-wide"
            title="Open Question Navigator"
          >
            <Compass size={15} />
            <span>Jump to Q#</span>
          </button>
        )}
      </div>

      {/* Quick Jump Palette Modal */}
      {isJumpModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs print:hidden">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
                  <Compass size={18} />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Question Navigator</h3>
                  <p className="text-[11px] text-slate-500">Jump directly to any question in this booklet</p>
                </div>
              </div>
              <button
                onClick={() => setIsJumpModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Direct Input */}
            <div className="mt-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Enter Question Number (1 – {filteredQuestions.length}):
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">Q</span>
                  <input
                    type="number"
                    min="1"
                    max={filteredQuestions.length}
                    placeholder={`e.g. 150`}
                    value={jumpInput}
                    onChange={e => setJumpInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handleJumpTo(jumpInput); }}
                    autoFocus
                    className="w-full pl-7 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-bold text-indigo-700 focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500"
                    style={{ color: '#4338ca', backgroundColor: '#ffffff', colorScheme: 'light' }}
                  />
                </div>
                <button
                  onClick={() => handleJumpTo(jumpInput)}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700 transition-colors cursor-pointer"
                >
                  Go
                </button>
              </div>
            </div>

            {/* Quick Preset Jump Chips */}
            <div className="mt-4 pt-3 border-t border-slate-100">
              <span className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                Quick Shortcuts:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[1, 50, 100, 250, 500, 750, 1000, 1500, 2000, 2500, 3000, filteredQuestions.length]
                  .filter(num => num <= filteredQuestions.length)
                  .map((num, i, arr) => (
                    <button
                      key={num}
                      onClick={() => handleJumpTo(num)}
                      className="px-2.5 py-1 text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 border border-slate-200 rounded-md transition-all cursor-pointer"
                    >
                      {num === arr[arr.length - 1] && num > 1 ? `Last (Q${num})` : `Q${num}`}
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Report Question Issue Modal */}
      {reportingQuestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs print:hidden">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="p-1.5 bg-red-50 text-red-600 rounded-lg">
                  <Flag size={18} />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Report Question Issue</h3>
                  <p className="text-[11px] text-slate-500">
                    Question #{reportingQuestion.position} (ID: #{reportingQuestion.id})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setReportingQuestion(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {reportFeedback ? (
              <div className={`mt-4 p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                reportFeedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-red-50 text-red-700 border border-red-200'
              }`}>
                {reportFeedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                <span>{reportFeedback.message}</span>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="relative">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Select Issue Type:
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowReportTypeDropdown(prev => !prev)}
                    className="w-full text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg px-3 py-2.5 text-slate-800 flex items-center justify-between hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <span>{reportType}</span>
                    <ChevronDown size={14} className={`text-slate-400 transition-transform ${showReportTypeDropdown ? 'rotate-180' : ''}`} />
                  </button>

                  {showReportTypeDropdown && (
                    <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl z-30 max-h-52 overflow-y-auto divide-y divide-slate-100">
                      {[
                        'Wrong Answer Key',
                        'Question Incomplete or Typo',
                        'Formula / Formatting Error',
                        'Incorrect Solution / Explanation',
                        'Translation or Language Error',
                        'Other Issue'
                      ].map((type) => (
                        <button
                          key={type}
                          type="button"
                          onClick={() => {
                            setReportType(type);
                            setShowReportTypeDropdown(false);
                          }}
                          className={`w-full text-left px-3.5 py-2.5 text-xs font-medium transition-colors ${
                            reportType === type
                              ? 'bg-red-50 text-red-700 font-bold'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {type}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Explain the Fault / Details:
                  </label>
                  <textarea
                    rows={3}
                    value={reportComment}
                    onChange={(e) => setReportComment(e.target.value)}
                    placeholder="Describe what is wrong with this question or answer key..."
                    className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500 placeholder:text-slate-400"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setReportingQuestion(null)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingReport}
                    onClick={submitReport}
                    className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                  >
                    {isSubmittingReport ? (
                      <>
                        <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        <span>Submitting...</span>
                      </>
                    ) : (
                      <>
                        <Flag size={12} />
                        <span>Submit Report</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
