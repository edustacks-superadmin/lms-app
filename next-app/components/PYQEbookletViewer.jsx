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
  ChevronRight
} from 'lucide-react';
import MathText from './MathText';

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
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedParentSubject, setSelectedParentSubject] = useState('All');
  const [selectedChildSubject, setSelectedChildSubject] = useState('All');
  const [selectedFolder, setSelectedFolder] = useState('All');
  const [showBookmarkedOnly, setShowBookmarkedOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(50);
  const [jumpInput, setJumpInput] = useState('');
  const [isJumpModalOpen, setIsJumpModalOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const containerRef = useRef(null);

  useEffect(() => {
    setVisibleCount(50);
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
    async function loadData() {
      setLoading(true);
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

        const res = await fetch(`/api/student/ebooklet?${params.toString()}`);
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `Failed to load booklet (HTTP ${res.status})`);
        }
        const json = await res.json();
        setData(json);
      } catch (e) {
        console.error('Failed to load ebooklet:', e);
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }
    loadData();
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
    if (!memberId) {
      alert('Please log in to bookmark questions.');
      return;
    }
    try {
      const res = await fetch('/api/student/ebooklet/bookmark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId, questionId: qId })
      });
      const { bookmarked } = await res.json();
      setData(prev => ({
        ...prev,
        questions: prev.questions.map(q => q.id === qId ? { ...q, is_bookmarked: bookmarked } : q)
      }));
    } catch (e) {
      console.error('Bookmark error:', e);
    }
  };

  // Group questions into distinct Parent Subjects and Child Chapters
  const { parentSubjects, childSubjectsByParent } = useMemo(() => {
    if (!data?.questions) return { parentSubjects: [], childSubjectsByParent: {} };

    const parentMap = {};

    data.questions.forEach(q => {
      // Determine logical parent: if child has a meaningful parent (not 'Civil'), use it, otherwise q.subject
      const pName = (q.parent_subject && q.parent_subject !== 'Civil')
        ? q.parent_subject
        : (q.subject || 'General');

      const cName = q.subject || 'General';

      if (!parentMap[pName]) {
        parentMap[pName] = { name: pName, count: 0, children: {} };
      }
      parentMap[pName].count++;
      parentMap[pName].children[cName] = (parentMap[pName].children[cName] || 0) + 1;
    });

    const parents = Object.values(parentMap)
      .sort((a, b) => b.count - a.count)
      .map(p => ({ name: p.name, count: p.count }));

    const childrenMap = {};
    Object.entries(parentMap).forEach(([pName, pData]) => {
      const childList = Object.entries(pData.children)
        .sort((a, b) => b[1] - a[1])
        .map(([cName, cCount]) => ({ name: cName, count: cCount }));
      childrenMap[pName] = childList;
    });

    return {
      parentSubjects: [{ name: 'All', count: data.questions.length }, ...parents],
      childSubjectsByParent: childrenMap
    };
  }, [data]);

  // Child chapters available under the currently selected parent subject
  const availableChildSubjects = useMemo(() => {
    if (selectedParentSubject === 'All') return [];
    return childSubjectsByParent[selectedParentSubject] || [];
  }, [selectedParentSubject, childSubjectsByParent]);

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

      const qParent = (q.parent_subject && q.parent_subject !== 'Civil') ? q.parent_subject : (q.subject || 'General');
      const matchesParent = selectedParentSubject === 'All' || qParent === selectedParentSubject;
      const matchesChild = selectedChildSubject === 'All' || q.subject === selectedChildSubject;

      const matchesFolder = selectedFolder === 'All' || q.folder_name === selectedFolder;
      const matchesBookmark = !showBookmarkedOnly || q.is_bookmarked;

      return matchesSearch && matchesParent && matchesChild && matchesFolder && matchesBookmark;
    });
  }, [data, searchQuery, selectedParentSubject, selectedChildSubject, selectedFolder, showBookmarkedOnly]);

  // Handle direct jump to question number
  const handleJumpTo = (targetNum) => {
    const num = parseInt(targetNum, 10);
    if (isNaN(num) || num < 1 || num > filteredQuestions.length) return;

    // Ensure the question item is rendered in DOM
    if (num > visibleCount) {
      setVisibleCount(Math.min(filteredQuestions.length, num + 25));
    }

    setJumpInput('');
    setIsJumpModalOpen(false);

    // Scroll into view
    setTimeout(() => {
      const el = document.getElementById(`q-card-${num}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        // Flash subtle focus animation
        el.classList.add('ring-2', 'ring-indigo-500', 'ring-offset-2');
        setTimeout(() => {
          el.classList.remove('ring-2', 'ring-indigo-500', 'ring-offset-2');
        }, 2200);
      }
    }, 60);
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
      className="h-screen w-full overflow-y-auto bg-slate-50/70 pb-20 relative select-none ebooklet-protected"
      style={{
        WebkitUserSelect: 'none',
        MozUserSelect: 'none',
        msUserSelect: 'none',
        userSelect: 'none',
      }}
    >
      <style jsx global>{`
        .ebooklet-protected,
        .ebooklet-protected * {
          -webkit-user-select: none !important;
          -moz-user-select: none !important;
          -ms-user-select: none !important;
          user-select: none !important;
          -webkit-touch-callout: none !important;
        }
        .ebooklet-protected input,
        .ebooklet-protected textarea {
          -webkit-user-select: text !important;
          -moz-user-select: text !important;
          -ms-user-select: text !important;
          user-select: text !important;
        }
      `}</style>
      {/* Compact Top Header & Filters Sticky Bar */}
      <div className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 md:px-6 py-2.5 shadow-2xs print:hidden">
        <div className="max-w-5xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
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
                  <h1 className="text-base font-bold text-slate-900 tracking-tight">
                    {data?.title || 'Topicwise PYQ E-Booklet'}
                  </h1>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  {(data?.course_name || courseTitle) && (
                    <span>{data?.course_name || courseTitle}</span>
                  )}
                  {(data?.chapter_name || chapterTitle) && (
                    <span>• {data?.chapter_name || chapterTitle}</span>
                  )}
                  {data?.filters_applied?.subject_name && (
                    <span className="bg-indigo-50 text-indigo-700 font-medium px-1.5 py-0.2 rounded">
                      {data.filters_applied.subject_name}
                    </span>
                  )}
                  {data?.filters_applied?.topic && (
                    <span className="bg-purple-50 text-purple-700 font-medium px-1.5 py-0.2 rounded">
                      Topic: {data.filters_applied.topic}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Actions / Stats / Quick Jump Box */}
            <div className="flex items-center gap-2">
              {/* Header Quick Jump */}
              <div className="hidden sm:flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-md px-2 py-0.5">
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
                />
                <button
                  onClick={() => handleJumpTo(jumpInput)}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 px-1 py-0.5 rounded cursor-pointer"
                  title="Jump directly to question"
                >
                  Go
                </button>
              </div>

              <span className="text-xs font-semibold px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full border border-slate-200">
                {filteredQuestions.length} / {data?.total || 0} Qs
              </span>
            </div>
          </div>

          {/* Compact Filter & Search Toolbar */}
          <div className="flex flex-wrap items-center gap-2 mt-2 pt-2 border-t border-slate-100">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[180px] max-w-sm">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search questions, formulas..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1 text-xs bg-slate-100/80 border border-slate-200 rounded-md placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            {/* Folder Filter */}
            {sourceFoldersWithCounts.length > 2 && (
              <div className="flex items-center gap-1">
                <Layers size={13} className="text-slate-400 hidden sm:block" />
                <select
                  value={selectedFolder}
                  onChange={e => setSelectedFolder(e.target.value)}
                  className="py-1 px-2 text-xs font-medium bg-slate-100/80 border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  {sourceFoldersWithCounts.map(f => (
                    <option key={f.name} value={f.name}>
                      {f.name === 'All' ? `All Source Folders (${f.count})` : `${f.name} (${f.count})`}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* 1. Parent Subject Filter */}
            {parentSubjects.length > 2 && (
              <div className="flex items-center gap-1">
                <BookOpen size={13} className="text-slate-400 hidden sm:block" />
                <select
                  value={selectedParentSubject}
                  onChange={e => {
                    setSelectedParentSubject(e.target.value);
                    setSelectedChildSubject('All');
                  }}
                  className="py-1 px-2 text-xs font-semibold bg-slate-100/90 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  {parentSubjects.map(p => (
                    <option key={p.name} value={p.name}>
                      {p.name === 'All' ? `All Subjects (${p.count})` : `${p.name} (${p.count})`}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* 2. Child Topic / Chapter Filter (Shows dynamically when parent has sub-chapters) */}
            {availableChildSubjects.length > 1 && (
              <div className="flex items-center gap-1 animate-in fade-in duration-200">
                <span className="text-[11px] font-bold text-indigo-400">↳</span>
                <select
                  value={selectedChildSubject}
                  onChange={e => setSelectedChildSubject(e.target.value)}
                  className="py-1 px-2 text-xs font-semibold bg-indigo-50 border border-indigo-200 rounded-md text-indigo-900 focus:outline-none focus:ring-1 focus:ring-indigo-500 shadow-2xs"
                >
                  <option value="All">
                    All Chapters in {selectedParentSubject} ({parentSubjects.find(p => p.name === selectedParentSubject)?.count})
                  </option>
                  {availableChildSubjects.map(c => (
                    <option key={c.name} value={c.name}>
                      {c.name} ({c.count})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Reset Filters button if any filter is active */}
            {(selectedParentSubject !== 'All' || selectedChildSubject !== 'All' || selectedFolder !== 'All' || searchQuery || showBookmarkedOnly) && (
              <button
                onClick={() => {
                  setSelectedParentSubject('All');
                  setSelectedChildSubject('All');
                  setSelectedFolder('All');
                  setSearchQuery('');
                  setShowBookmarkedOnly(false);
                }}
                className="px-2 py-0.5 text-xs text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded border border-indigo-200 transition-colors cursor-pointer"
                title="Clear all active filters to view all questions"
              >
                Clear Filters (Show All {data?.total || 3400})
              </button>
            )}

            {/* Bookmarked Filter */}
            <button
              onClick={() => setShowBookmarkedOnly(!showBookmarkedOnly)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                showBookmarkedOnly
                  ? 'bg-amber-500 text-white shadow-2xs'
                  : 'bg-slate-100/80 text-slate-700 border border-slate-200 hover:bg-slate-200/80'
              }`}
            >
              <Bookmark size={12} fill={showBookmarkedOnly ? 'currentColor' : 'none'} />
              <span>Bookmarked</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Reading Container */}
      <div className="max-w-5xl mx-auto px-4 mt-4 space-y-3">
        {filteredQuestions.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border border-slate-200 p-6">
            <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <h3 className="text-sm font-bold text-slate-800">No questions match your filter</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Try clearing your search query or selecting "All" topics to view all questions.
            </p>
            <button
              onClick={() => { setSearchQuery(''); setSelectedParentSubject('All'); setSelectedChildSubject('All'); setSelectedFolder('All'); setShowBookmarkedOnly(false); }}
              className="mt-3 px-3 py-1 bg-indigo-50 text-indigo-700 rounded-md text-xs font-semibold hover:bg-indigo-100 transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          filteredQuestions.slice(0, visibleCount).map((q) => {
            // Filter out non-functional Option E placeholder unless marked correct
            const cleanedOptions = q.options.filter(
              opt => !(opt.label?.toLowerCase() === 'e' && /answer not known/i.test(opt.text || '') && !opt.is_correct)
            );

            return (
              <article
                key={`${q.original_folder_id}_${q.id}`}
                id={`q-card-${q.position}`}
                className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden transition-all duration-300 hover:border-slate-300 print:border-slate-300 print:shadow-none print:break-inside-avoid"
              >
                {/* Clean Question Header Bar */}
                <div className="px-3.5 py-1.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {/* Continuous Question Number Pill */}
                    <span className="inline-flex items-center justify-center px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-600 text-white tracking-wide shadow-2xs">
                      Q{q.position}
                    </span>

                    {/* Clean Formatted Exam Source Badge */}
                    {q.folder_name && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded shadow-2xs">
                        <span className="text-slate-400">📅</span>
                        <span>{formatExamBadge(q.folder_name)}</span>
                        {q.original_position > 0 && (
                          <span className="text-slate-400 font-mono text-[10px]">#{q.original_position}</span>
                        )}
                      </span>
                    )}

                    {/* Subject / Chapter Pill */}
                    {q.subject && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50/80 border border-indigo-200/70 px-2 py-0.5 rounded-full uppercase tracking-wider">
                        <span>{q.subject}</span>
                        {q.parent_subject && q.parent_subject !== 'Civil' && q.parent_subject !== q.subject && (
                          <span className="text-[9.5px] font-normal text-indigo-500 lowercase">({q.parent_subject})</span>
                        )}
                      </span>
                    )}
                  </div>

                  <button
                    onClick={() => toggleBookmark(q.id)}
                    className={`p-1 rounded transition-colors cursor-pointer ${
                      q.is_bookmarked
                        ? 'text-amber-500 hover:text-amber-600'
                        : 'text-slate-300 hover:text-slate-600'
                    }`}
                    title={q.is_bookmarked ? 'Remove Bookmark' : 'Bookmark Question'}
                  >
                    <Bookmark size={15} fill={q.is_bookmarked ? 'currentColor' : 'none'} />
                  </button>
                </div>

                {/* Compact Question Content */}
                <div className="p-3 md:p-3.5">
                  {/* Question Prompt */}
                  <div className="text-slate-900 text-sm md:text-[14px] font-medium leading-snug mb-2 [&_p]:m-0 [&_p]:mb-1 [&_p:last-child]:mb-0">
                    <MathText>{q.question_text}</MathText>
                  </div>

                  {/* Compact Options Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mb-1.5">
                    {cleanedOptions.map((opt) => (
                      <div
                        key={opt.id || opt.label}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-xs md:text-[13px] min-h-[32px] transition-all ${
                          opt.is_correct
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-medium ring-1 ring-emerald-300/50'
                            : 'bg-slate-50/60 border-slate-200/80 text-slate-700'
                        }`}
                      >
                        <span
                          className={`w-4.5 h-4.5 shrink-0 rounded flex items-center justify-center text-[10.5px] font-bold uppercase ${
                            opt.is_correct
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {opt.label}
                        </span>
                        <div className="flex-1 text-xs md:text-[13px] leading-tight [&_p]:m-0 [&_p]:inline [&_p]:leading-tight">
                          <MathText>{opt.text}</MathText>
                        </div>
                        {opt.is_correct && (
                          <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Guaranteed Solution Card */}
                  <div className="mt-2 pt-2 border-t border-slate-100 bg-slate-50/50 -mx-3 -mb-3 p-3 rounded-b-xl">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 flex items-center gap-1">
                        <CheckCircle2 size={12} className="text-emerald-600" />
                        Correct Answer & Solution
                      </span>
                      {cleanedOptions.find(o => o.is_correct) && (
                        <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                          Correct: ({cleanedOptions.find(o => o.is_correct)?.label})
                        </span>
                      )}
                    </div>

                    {q.explanation && q.explanation.trim() ? (
                      <div className="text-xs text-slate-700 leading-relaxed font-normal [&_p]:m-0 [&_p]:mb-1 [&_p:last-child]:mb-0">
                        <MathText>{q.explanation}</MathText>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-600 leading-normal">
                        <span className="font-semibold text-emerald-800">
                          Official Answer: Option ({cleanedOptions.find(o => o.is_correct)?.label || '—'})
                        </span>
                        {cleanedOptions.find(o => o.is_correct)?.text && (
                          <span className="text-slate-600 ml-1">
                            — <MathText inline>{cleanedOptions.find(o => o.is_correct)?.text}</MathText>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}

        {/* Load More Button for Progressive Infinite Scroll */}
        {visibleCount < filteredQuestions.length && (
          <div className="text-center pt-4 pb-8 print:hidden">
            <button
              onClick={() => setVisibleCount(prev => Math.min(filteredQuestions.length, prev + 50))}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 shadow-2xs transition-all cursor-pointer"
            >
              <span>Load Next 50 Questions</span>
              <span className="text-[11px] text-slate-400">
                ({visibleCount} of {filteredQuestions.length} shown)
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Floating Quick Action Navigator & Back to Top (Bottom Right) */}
      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2 print:hidden">
        {showScrollTop && (
          <button
            onClick={() => containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
            className="p-2.5 bg-white text-slate-600 hover:text-indigo-600 border border-slate-200 rounded-full shadow-lg hover:shadow-xl transition-all cursor-pointer"
            title="Scroll to Top"
          >
            <ArrowUp size={16} />
          </button>
        )}

        <button
          onClick={() => setIsJumpModalOpen(true)}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 text-white rounded-full shadow-lg hover:bg-indigo-700 hover:shadow-xl transition-all cursor-pointer text-xs font-bold tracking-wide"
          title="Open Question Navigator"
        >
          <Compass size={15} />
          <span>Jump to Q#</span>
        </button>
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
                    className="w-full pl-7 pr-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg font-bold text-indigo-700 focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500"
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
    </div>
  );
}
