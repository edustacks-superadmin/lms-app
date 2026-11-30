'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useChapters } from '../context/ChapterContext';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { Plus, Edit2, Trash2, ChevronRight, ChevronDown, Move, Video, FileText, Folder, Save, X, ArrowLeft, GripVertical, File, Eye, ExternalLink, BarChart3, ArrowRight, Search, Menu, MoreVertical, CheckCircle, AlertCircle, LayoutGrid, FileType, Layers, Lock, Unlock, LayoutList, Columns, RefreshCw, BookOpen, Sparkles, Zap } from 'lucide-react';
import DeleteConfirmationModal from './DeleteConfirmationModal';
import { useCourses } from '../context/CourseContext';
import { useExams } from '../context/ExamContext';
import { useInstitute } from '../context/InstituteContext';
import IconPicker from './IconPicker';
import TransferModal from './TransferModal';
import AiExamGeneratorModal from './AiExamGeneratorModal';
import dynamic from 'next/dynamic';
const PYQEbookletViewer = dynamic(() => import('./PYQEbookletViewer'), { ssr: false });
const ENotesViewer = dynamic(() => import('./ENotesViewer'), { ssr: false });
const ENotesEditor = dynamic(() => import('./ENotesEditor'), { ssr: false });
import { Copy, ArrowRightCircle, Link2, Bell, Check } from 'lucide-react';
import SendNotificationModal from './SendNotificationModal';

const CourseChapters = () => {
    const { id } = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const pathname = usePathname();

    // ... existing hooks from context ...
    const {
        chapters, fetchChapters, addChapter, updateChapter, deleteChapter, reorderChapters,
        addContent, deleteContent, updateContent, reorderContents, loading, error,
        copyChapter, moveChapter, copyContent, moveContent
    } = useChapters();

    const rootChapters = chapters.filter(c => !c.parent_id).sort((a, b) => a.order - b.order);

    // ... existing context hooks ...
    const { courses, loading: coursesLoading } = useCourses();
    const { exams, fetchExams } = useExams();
    const { institute } = useInstitute();
    const [course, setCourse] = useState(null);
    const lastFetchedId = useRef(null);
    const isInitializedCheck = useRef(false);

    useEffect(() => {
        if (institute?.id) {
            fetchExams(institute.id);
        }
    }, [institute?.id]);

    // ... existing state definitions ...
    // Layout View State: Default to 'split' (Master-Detail view)
    const [layoutView, setLayoutView] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('course_chapters_layout');
            if (saved === 'list' || saved === 'split') return saved;
        }
        return 'split';
    });
    const [selectedChapterId, setSelectedChapterId] = useState(() => {
        if (typeof window !== 'undefined') {
            const urlParams = new URLSearchParams(window.location.search);
            const chapParam = urlParams.get('chapter') || urlParams.get('chapterId');
            if (chapParam) {
                const parsed = parseInt(chapParam, 10);
                if (parsed) return parsed;
            }
        }
        return null;
    });

    const changeLayoutView = (view) => {
        setLayoutView(view);
        if (typeof window !== 'undefined') {
            localStorage.setItem('course_chapters_layout', view);
        }
    };

    // Helper to expand all parent ancestors of a chapter
    const expandAncestorsOf = (chapterId) => {
        if (!chapterId || !chapters || chapters.length === 0) return;
        setExpandedChapters(prev => {
            let updated = { ...prev };
            let cur = chapters.find(c => c.id === chapterId);
            if (cur && !cur.parent_id) {
                updated[chapterId] = true;
            }
            while (cur && cur.parent_id) {
                updated[cur.parent_id] = true;
                cur = chapters.find(c => c.id === cur.parent_id);
            }
            return updated;
        });
    };

    // Handler to select a chapter/sub-chapter and persist to URL & local storage
    const handleSelectChapter = (chapterId) => {
        if (!chapterId) return;
        setSelectedChapterId(chapterId);

        if (typeof window !== 'undefined' && id) {
            try {
                localStorage.setItem(`course_${id}_selected_chapter`, String(chapterId));
            } catch (_) {}
        }

        expandAncestorsOf(chapterId);

        const params = new URLSearchParams(searchParams ? searchParams.toString() : '');
        params.set('chapter', String(chapterId));
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    };

    // Initialize selected chapter for split view (from URL ?chapter=, localStorage, or fallback)
    useEffect(() => {
        if (layoutView === 'split' && chapters.length > 0) {
            // 1. Check if URL has ?chapter= or ?chapterId=
            const chapterParam = searchParams?.get('chapter') || searchParams?.get('chapterId');
            if (chapterParam) {
                const parsedId = parseInt(chapterParam, 10);
                if (parsedId && chapters.some(c => c.id === parsedId)) {
                    if (selectedChapterId !== parsedId) {
                        setSelectedChapterId(parsedId);
                    }
                    expandAncestorsOf(parsedId);
                    return;
                }
            }

            // 2. Check localStorage if user previously selected a chapter in this course
            if (typeof window !== 'undefined' && id && !selectedChapterId) {
                try {
                    const savedId = parseInt(localStorage.getItem(`course_${id}_selected_chapter`), 10);
                    if (savedId && chapters.some(c => c.id === savedId)) {
                        setSelectedChapterId(savedId);
                        expandAncestorsOf(savedId);
                        return;
                    }
                } catch (_) {}
            }

            // 3. Fallback: if not set yet, use the first root chapter
            if (!selectedChapterId && rootChapters.length > 0) {
                const defaultId = rootChapters[0].id;
                setSelectedChapterId(defaultId);
                expandAncestorsOf(defaultId);
            }
        }
    }, [layoutView, chapters, searchParams, id, selectedChapterId, rootChapters]);

    // AI Exam Generator Modal State
    const [showAiExamModal, setShowAiExamModal] = useState(false);
    const [aiExamChapterId, setAiExamChapterId] = useState(null);

    // Chapter Modal State
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingChapter, setEditingChapter] = useState(null);
    const [targetParentId, setTargetParentId] = useState(null);
    const [formData, setFormData] = useState({ title: '', description: '', image: '' });

    // Notification and Copy Link State
    const [notificationModal, setNotificationModal] = useState({ isOpen: false, content: null, chapter: null });
    const [copiedContentId, setCopiedContentId] = useState(null);

    const handleCopyStudentLink = (content, chapterObj) => {
        const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://maheshiesacademy.edustacks.co.in';
        const studentUrl = `${baseUrl}/course/content/${content.id}`;
        navigator.clipboard.writeText(studentUrl);
        setCopiedContentId(content.id);
        setTimeout(() => setCopiedContentId(null), 2500);
    };

    const handleOpenNotification = (content, chapterObj) => {
        setNotificationModal({
            isOpen: true,
            content: content,
            chapter: chapterObj
        });
    };


    // Transfer Modal State
    const [transferConfig, setTransferConfig] = useState({
        isOpen: false,
        operation: 'COPY', // 'COPY' | 'MOVE'
        item: null,
        itemType: 'CONTENT' // 'CHAPTER' | 'SUBCHAPTER' | 'CONTENT'
    });

    const handleOpenTransferModal = (operation, item, itemType) => {
        setTransferConfig({
            isOpen: true,
            operation,
            item,
            itemType
        });
    };

    const handleTransferSubmit = async (destination) => {
        const { operation, item, itemType } = transferConfig;
        const { courseId, chapterId } = destination;

        let result = { success: false };

        if (operation === 'COPY') {
            if (itemType === 'CONTENT') {
                result = await copyContent(item.id, chapterId);
            } else {
                // Determine target parent if copying a sub-chapter to same structure?
                // For simplicity, chapter copy goes to root or specified target if we supported hierarchy selection.
                // Our Context copyChapter supports targetParentId. 
                // The Modal currently selects a Course (and optionally a Chapter).
                // If itemType is CHAPTER (root), and we select a Course, it goes to root.
                // If itemType is SUBCHAPTER, and we select a Course... it goes to root unless we select a parent?
                // The modal lets us select a Chapter. If selected, it becomes a child of that chapter.
                // So if chapterId is present, targetParentId = chapterId.
                result = await copyChapter(item.id, courseId, chapterId || null);
            }
        } else {
            // MOVE
            if (itemType === 'CONTENT') {
                // Move content requires source chapter ID key for optimistic updates if we tracked it, 
                // but our context might not strictly need it if it scans all.
                // Actually context moveContent(contentId, targetChapterId, sourceChapterId)
                // We need sourceChapterId. For content item, we can get it from item.chapter_id
                result = await moveContent(item.id, chapterId, item.chapter_id);
            } else {
                result = await moveChapter(item.id, courseId, chapterId || null);
            }
        }

        if (result.success) {
            setTransferConfig({ ...transferConfig, isOpen: false });
            // If moved to another course, refresh might be needed or router push
            if (operation === 'MOVE' && courseId !== course?.id && (itemType === 'CHAPTER' || itemType === 'SUBCHAPTER')) {
                // Item moved away. State update in context handles removal.
            }
        } else {
            alert(`Failed to ${operation.toLowerCase()} item: ${result.error}`);
        }
    };

    // Content Modal State
    const [contentModal, setContentModal] = useState({ isOpen: false, type: null, chapterId: null });
    const [editingContent, setEditingContent] = useState(null);
    const [contentFormData, setContentFormData] = useState({ title: '', description: '', url: '', file: null, files: [], exam_ids: [], available_from: '', folder_ids: [], subject_id: '', topic: '' });
    const [uploadProgress, setUploadProgress] = useState('');

    // E-Booklet State
    const [previewEbooklet, setPreviewEbooklet] = useState(null);
    const [previewENotes, setPreviewENotes] = useState(null);
    const [availableFolders, setAvailableFolders] = useState([]);
    const [loadingFolders, setLoadingFolders] = useState(false);
    const [folderSearchQuery, setFolderSearchQuery] = useState('');
    const [availableSubjects, setAvailableSubjects] = useState([]);
    const [ebookletPreviewCount, setEbookletPreviewCount] = useState(null);
    const [loadingEbookletPreview, setLoadingEbookletPreview] = useState(false);

    // Fetch question folders for E-Booklet modal
    useEffect(() => {
        if (contentModal.isOpen && contentModal.type === 'ebooklet') {
            const fetchFolders = async () => {
                setLoadingFolders(true);
                try {
                    const instId = institute?.id || 10;
                    const res = await fetch(`/api/admin/question-folders?instituteId=${instId}&limit=100&search=${encodeURIComponent(folderSearchQuery)}`);
                    const data = await res.json();
                    if (data && Array.isArray(data.data)) {
                        setAvailableFolders(data.data);
                    }
                } catch (e) {
                    console.error('Failed to fetch folders:', e);
                } finally {
                    setLoadingFolders(false);
                }
            };
            const debounceTimer = setTimeout(fetchFolders, 300);
            return () => clearTimeout(debounceTimer);
        }
    }, [contentModal.isOpen, contentModal.type, folderSearchQuery, institute?.id]);

    // Live preview matching question count and subject options
    useEffect(() => {
        if (contentModal.isOpen && contentModal.type === 'ebooklet' && contentFormData.folder_ids?.length > 0) {
            const fetchPreview = async () => {
                setLoadingEbookletPreview(true);
                try {
                    const foldersStr = contentFormData.folder_ids.join(',');
                    let url = `/api/student/ebooklet?folders=${foldersStr}`;
                    if (contentFormData.subject_id) url += `&subjectId=${contentFormData.subject_id}`;
                    if (contentFormData.topic) url += `&topic=${encodeURIComponent(contentFormData.topic)}`;
                    const res = await fetch(url);
                    const data = await res.json();
                    if (data && !data.error) {
                        setEbookletPreviewCount(data.totalQuestions ?? data.total ?? data.count ?? 0);
                        if (data.subjects && Array.isArray(data.subjects)) {
                            setAvailableSubjects(data.subjects);
                        }
                    } else {
                        setEbookletPreviewCount(0);
                    }
                } catch (e) {
                    console.error('Preview error:', e);
                } finally {
                    setLoadingEbookletPreview(false);
                }
            };
            const previewTimer = setTimeout(fetchPreview, 400);
            return () => clearTimeout(previewTimer);
        } else if (contentModal.type === 'ebooklet') {
            setEbookletPreviewCount(null);
            setAvailableSubjects([]);
        }
    }, [contentModal.isOpen, contentModal.type, contentFormData.folder_ids?.join(','), contentFormData.subject_id, contentFormData.topic]);


    // Exam search state
    const [examSearchQuery, setExamSearchQuery] = useState('');

    // Dropdown & Mobile Menu States
    const [openDropdownId, setOpenDropdownId] = useState(null);
    const [mobileContentMenuId, setMobileContentMenuId] = useState(null);
    const [mobileChapterMenuId, setMobileChapterMenuId] = useState(null);

    // Auto-close open dropdowns on click anywhere outside
    useEffect(() => {
        if (!mobileContentMenuId && !mobileChapterMenuId && !openDropdownId) return;
        const handleDocClick = () => {
            setMobileContentMenuId(null);
            setMobileChapterMenuId(null);
            setOpenDropdownId(null);
        };
        window.addEventListener('click', handleDocClick);
        return () => window.removeEventListener('click', handleDocClick);
    }, [mobileContentMenuId, mobileChapterMenuId, openDropdownId]);

    // Delete Modal States
    const [deleteChapterModal, setDeleteChapterModal] = useState({ isOpen: false, chapter: null });
    const [deleteContentModal, setDeleteContentModal] = useState({ isOpen: false, content: null });

    // Preview Modal State
    const [previewContent, setPreviewContent] = useState(null);

    // Expand/Collapse state for chapters
    const [expandedChapters, setExpandedChapters] = useState({});



    useEffect(() => {
        if (!id) return;

        // Fetch chapters immediately when course ID is known
        if (lastFetchedId.current !== id) {
            fetchChapters(id);
            lastFetchedId.current = id;
        }

        // Try getting course from existing courses list cache
        if (courses && courses.length > 0) {
            const courseData = courses.find(c => c.id == id);
            if (courseData) {
                setCourse(courseData);
                return;
            }
        }

        // If not found in memory (direct URL navigation or pagination), fetch directly from API
        fetch(`/api/admin/courses/${id}`)
            .then(res => res.ok ? res.json() : null)
            .then(data => {
                if (data && !data.error) {
                    setCourse(data);
                }
            })
            .catch(err => console.error('Error fetching course details:', err));
    }, [id, courses, fetchChapters]);

    // Initialize expanded state: from URL 'open' param OR default all expanded
    useEffect(() => {
        if (chapters.length > 0 && !isInitializedCheck.current) {
            const openParam = searchParams.get('open');
            const chapterParam = searchParams.get('chapter') || searchParams.get('chapterId');
            let newState = {};

            if (openParam) {
                // Initialize from URL
                const openIds = openParam.split(',').map(id => parseInt(id)).filter(Boolean);
                openIds.forEach(id => { newState[id] = true; });
            } else {
                // Default: Expand all root chapters
                const rootChaps = chapters.filter(c => !c.parent_id);
                rootChaps.forEach(chapter => {
                    newState[chapter.id] = true;
                });
            }

            // Ensure selected chapter's ancestors are also expanded
            const activeId = chapterParam ? parseInt(chapterParam, 10) : selectedChapterId;
            if (activeId) {
                let cur = chapters.find(c => c.id === activeId);
                while (cur && cur.parent_id) {
                    newState[cur.parent_id] = true;
                    cur = chapters.find(c => c.id === cur.parent_id);
                }
            }

            setExpandedChapters(newState);
            isInitializedCheck.current = true;
        }
    }, [chapters, searchParams, selectedChapterId]);

    // Sync expanded state and selected chapter to URL whenever it changes
    useEffect(() => {
        if (isInitializedCheck.current) {
            const openIds = Object.keys(expandedChapters).filter(id => expandedChapters[id]);
            const params = new URLSearchParams(searchParams ? searchParams.toString() : '');
            let changed = false;

            // Sync selected chapter to URL
            if (selectedChapterId) {
                if (params.get('chapter') !== String(selectedChapterId)) {
                    params.set('chapter', String(selectedChapterId));
                    changed = true;
                }
            }

            // Construct new open param
            if (openIds.length > 0) {
                const newOpenVal = openIds.join(',');
                if (params.get('open') !== newOpenVal) {
                    params.set('open', newOpenVal);
                    changed = true;
                }
            } else {
                if (params.has('open')) {
                    params.delete('open');
                    changed = true;
                }
            }

            if (changed) {
                router.replace(`${pathname}?${params.toString()}`, { scroll: false });
            }
        }
    }, [expandedChapters, selectedChapterId, pathname, router, searchParams]);

    const toggleChapter = (chapterId) => {
        setExpandedChapters(prev => ({ ...prev, [chapterId]: !prev[chapterId] }));
    };

    const onDragEnd = async (result) => {
        const { source, destination, type } = result;

        if (!destination) return;

        // 1. Reordering Root Chapters
        if (source.droppableId === 'chapters-list' && destination.droppableId === 'chapters-list') {
            const items = Array.from(rootChapters);
            const [reorderedItem] = items.splice(source.index, 1);
            items.splice(destination.index, 0, reorderedItem);
            await reorderChapters(items);
            return;
        }

        // 2. Reordering Sub-chapters
        if (source.droppableId.startsWith('subchapters-') && destination.droppableId === source.droppableId) {
            const parentId = parseInt(source.droppableId.split('-')[1]);
            const siblings = chapters.filter(c => c.parent_id === parentId).sort((a, b) => a.order - b.order);

            const items = Array.from(siblings);
            const [reorderedItem] = items.splice(source.index, 1);
            items.splice(destination.index, 0, reorderedItem);

            await reorderChapters(items);
            return;
        }

        // 3. Reordering Contents
        if (source.droppableId.startsWith('contents-') && destination.droppableId === source.droppableId) {
            const chapterId = parseInt(source.droppableId.split('-')[1]);
            const chapter = chapters.find(c => c.id === chapterId);

            if (chapter && chapter.chapter_contents) {
                const items = Array.from(chapter.chapter_contents).sort((a, b) => a.order - b.order);
                const [reorderedItem] = items.splice(source.index, 1);
                items.splice(destination.index, 0, reorderedItem);

                await reorderContents(chapterId, items);
            }
            return;
        }
    };

    // Chapter Handlers
    const handleOpenModal = (chapter = null, parentId = null) => {
        if (chapter) {
            setEditingChapter(chapter);
            setFormData({ title: chapter.title, description: chapter.description || '', image: chapter.image || '' });
            setTargetParentId(chapter.parent_id || null);
        } else {
            setEditingChapter(null);
            setFormData({ title: '', description: '', image: '' });
            setTargetParentId(parentId);
        }
        setIsModalOpen(true);
        setOpenDropdownId(null);
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setFormData({ title: '', description: '', image: '' });
        setEditingChapter(null);
        setTargetParentId(null);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const chapterData = {
            title: formData.title,
            image: formData.image,
            parent_id: targetParentId
        };
        let result;
        if (editingChapter) {
            result = await updateChapter(editingChapter.id, chapterData);
        } else {
            result = await addChapter({ ...chapterData, courseId: id });
        }
        if (result.success) handleCloseModal();
        else alert('Failed to save chapter: ' + result.error);
    };

    const handleDeleteChapterClick = (chapter) => setDeleteChapterModal({ isOpen: true, chapter });
    const handleDeleteChapterConfirm = async () => {
        if (deleteChapterModal.chapter) {
            const result = await deleteChapter(deleteChapterModal.chapter.id);
            if (result.success) {
                setDeleteChapterModal({ isOpen: false, chapter: null });
                window.location.reload();
            }
        }
    };


    const handleTogglePreview = async (content, chapterId) => {
        const newStatus = !content.free_preview;
        const result = await updateContent(content.id, chapterId, { free_preview: newStatus });
        if (!result.success) {
            alert('Failed to update preview status: ' + result.error);
        }
    };

    // Content Handlers
    const handleOpenContentModal = (type, chapterId) => {
        setContentModal({ isOpen: true, type, chapterId });
        setContentFormData({ title: '', description: '', url: '', file: null, exam_ids: [], available_from: '', folder_ids: [], subject_id: '', topic: '' });
        setOpenDropdownId(null);
        setFolderSearchQuery('');
        setEbookletPreviewCount(null);
    };

    const handleCloseContentModal = () => {
        setContentModal({ isOpen: false, type: null, chapterId: null });
        setEditingContent(null);
        setContentFormData({ title: '', description: '', url: '', file: null, files: [], exam_ids: [], folder_ids: [], subject_id: '', topic: '' });
        setExamSearchQuery('');
        setFolderSearchQuery('');
        setEbookletPreviewCount(null);
        setUploadProgress('');
    };

    const handleEditContentClick = (content, chapterId) => {
        const examId = content.exam_id || content.examId || (content.exams && content.exams.id);
        if (content.type === 'exam' && examId) {
            router.push(`/exams/edit/${examId}`);
            return;
        }

        setEditingContent(content);
        setContentModal({ isOpen: true, type: content.type, chapterId });

        // Format available_from for datetime-local input (YYYY-MM-DDTHH:MM)
        let formattedAvailableFrom = '';
        if (content.available_from) {
            const date = new Date(content.available_from);
            // Format to YYYY-MM-DDTHH:MM in Local Time using manual construction
            // This prevents timezone shifts when converting to UTC-based ISO strings
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const day = String(date.getDate()).padStart(2, '0');
            const hours = String(date.getHours()).padStart(2, '0');
            const minutes = String(date.getMinutes()).padStart(2, '0');
            formattedAvailableFrom = `${year}-${month}-${day}T${hours}:${minutes}`;
        }

        let parsedEbooklet = { folder_ids: [], subject_id: '', topic: '' };
        if (content.type === 'ebooklet') {
            try {
                if (content.url?.startsWith('{')) {
                    const cfg = JSON.parse(content.url);
                    parsedEbooklet = {
                        folder_ids: cfg.folder_ids || (cfg.folder_id ? [cfg.folder_id] : []),
                        subject_id: cfg.subject_id || '',
                        topic: cfg.topic || ''
                    };
                } else if (content.url?.includes('folders=')) {
                    const params = new URLSearchParams(content.url.replace(/^[a-zA-Z0-9]+:\/\//, ''));
                    parsedEbooklet = {
                        folder_ids: params.get('folders')?.split(',').map(Number).filter(Boolean) || [],
                        subject_id: params.get('subject') || '',
                        topic: params.get('topic') || ''
                    };
                }
            } catch (e) {}
        }

        setContentFormData({
            title: content.title || '',
            description: content.description || '',
            url: content.url || '',
            file: null,
            exam_ids: content.type === 'exam' ? [content.exam_id] : [],
            available_from: formattedAvailableFrom,
            ...parsedEbooklet
        });
        setOpenDropdownId(null);
    };

    const handleContentSubmit = async (e) => {
        e.preventDefault();

        // Handle E-Booklet Type
        if (contentModal.type === 'ebooklet') {
            if (!contentFormData.title?.trim()) {
                alert('Please enter a title for the PYQ E-Booklet');
                return;
            }
            if (!contentFormData.folder_ids || contentFormData.folder_ids.length === 0) {
                alert('Please select at least one question folder');
                return;
            }

            const bookletConfig = {
                folder_ids: contentFormData.folder_ids.map(Number),
                subject_id: contentFormData.subject_id ? Number(contentFormData.subject_id) : null,
                topic: contentFormData.topic?.trim() || null
            };

            const contentToAdd = {
                chapter_id: contentModal.chapterId,
                type: 'ebooklet',
                title: contentFormData.title.trim(),
                description: contentFormData.description || '',
                url: JSON.stringify(bookletConfig),
                available_from: contentFormData.available_from || null
            };

            const result = editingContent
                ? await updateContent(editingContent.id, contentModal.chapterId, contentToAdd)
                : await addContent(contentToAdd);

            if (result.success) handleCloseContentModal();
            else alert(`Failed to ${editingContent ? 'update' : 'add'} PYQ E-Booklet: ` + result.error);
            return;
        }

        // Handle Exam Type (Multi-select)
        if (contentModal.type === 'exam' && contentFormData.exam_ids?.length > 0) {
            // ... (Existing logic for bulk exam add - keeping simplified for UI refresh)
            for (const examId of contentFormData.exam_ids) {
                const selectedExam = exams.find(ex => ex.id === examId);
                if (selectedExam) {
                    await addContent({
                        chapter_id: contentModal.chapterId,
                        type: 'exam',
                        exam_id: examId,
                        title: selectedExam.title
                    });
                }
            }
            handleCloseContentModal();
            return;
        }

        // Handle Bulk PDF Upload
        if (!editingContent && contentModal.type === 'pdf' && contentFormData.files && contentFormData.files.length > 1) {
            setUploadProgress(`Starting upload of ${contentFormData.files.length} PDFs...`);
            let successCount = 0;
            let errorMsg = null;

            for (let i = 0; i < contentFormData.files.length; i++) {
                const f = contentFormData.files[i];
                const cleanTitle = f.name.replace(/\.[^/.]+$/, '');
                setUploadProgress(`Uploading ${i + 1} of ${contentFormData.files.length}: ${f.name}...`);

                const result = await addContent({
                    chapter_id: contentModal.chapterId,
                    type: 'pdf',
                    title: cleanTitle,
                    file: f,
                    available_from: contentFormData.available_from || null
                });

                if (result.success) {
                    successCount++;
                } else {
                    errorMsg = result.error;
                }
            }

            setUploadProgress('');

            if (successCount > 0) {
                handleCloseContentModal();
                if (errorMsg) {
                    alert(`Uploaded ${successCount} of ${contentFormData.files.length} PDFs. Some failed: ${errorMsg}`);
                }
            } else {
                alert('Failed to upload PDFs: ' + (errorMsg || 'Unknown error'));
            }
            return;
        }

        // Handle File/Video/PDF
        const contentToAdd = {
            chapter_id: contentModal.chapterId,
            type: contentModal.type,
            title: contentFormData.title,
            description: contentFormData.description,
            url: contentFormData.url, // For video/link/external pdf
            file: contentFormData.file, // For direct upload
            available_from: contentFormData.available_from || null // For scheduling
        };

        const result = editingContent
            ? await updateContent(editingContent.id, contentModal.chapterId, contentToAdd)
            : await addContent(contentToAdd);

        if (result.success) handleCloseContentModal();
        else alert(`Failed to ${editingContent ? 'update' : 'add'} content: ` + result.error);
    };

    const handleDeleteContentClick = (content, chapterId) => setDeleteContentModal({ isOpen: true, content, chapterId });
    const handleDeleteContentConfirm = async () => {
        if (deleteContentModal.content) {
            const result = await deleteContent(deleteContentModal.content.id, deleteContentModal.chapterId);
            if (result.success) {
                setDeleteContentModal({ isOpen: false, content: null });
                window.location.reload();
            }
        }
    };

    const getEmbedUrl = (url) => {
        if (!url) return '';

        // Handle YouTube
        const ytMatch = url.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/);
        if (ytMatch) {
            return `https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1`;
        }

        return url;
    };

    const handleViewContent = (content) => {
        const examId = content.exam_id || content.exams?.id;
        if (content.type === 'exam' && examId) {
            router.push(`/exams/${examId}/questions`);
        } else if (content.type === 'enotes') {
            setPreviewENotes(content);
        } else if (content.type === 'ebooklet') {
            setPreviewEbooklet(content);
        } else if (content.type === 'video' && content.url) {
            setPreviewContent(content);
        } else if (content.url) {
            window.open(content.url, '_blank');
        } else {
            alert('No URL available for this content.');
        }
    };


    // Helpers
    const getIconForType = (type) => {
        switch (type) {
            case 'video': return <Video size={16} className="text-blue-500" />;
            case 'pdf': return <FileText size={16} className="text-red-500" />;
            case 'exam': return <CheckCircle size={16} className="text-emerald-500" />;
            case 'enotes': return <BookOpen size={16} className="text-indigo-600" />;
            case 'ebooklet': return <BookOpen size={16} className="text-purple-600" />;
            case 'file': return <File size={16} className="text-slate-500" />;
            default: return <File size={16} className="text-slate-400" />;
        }
    };

    // Reusable, mobile-responsive content item row (handles eNotes, Video, PDF, Exam, E-Booklet)
    const renderContentItemRow = (content, index, chapterObj) => {
        const chapterId = chapterObj?.id;
        return (
            <Draggable key={content.id} draggableId={`content-${content.id}`} index={index}>
                {(provided, snapshot) => (
                    <div
                        ref={provided.innerRef}
                        {...provided.draggableProps}
                        className={`flex items-center gap-1.5 sm:gap-3 py-1.5 sm:py-2.5 px-1.5 sm:px-3 transition-all group relative ${
                            snapshot.isDragging
                                ? 'bg-white shadow-xl ring-1 ring-slate-200 rounded-lg z-50'
                                : 'hover:bg-slate-50/80'
                        }`}
                    >
                        {/* Drag Handle */}
                        <div
                            {...provided.dragHandleProps}
                            className="text-slate-300 group-hover:text-slate-500 cursor-grab active:cursor-grabbing shrink-0 p-0.5"
                            title="Drag to reorder"
                        >
                            <GripVertical size={15} />
                        </div>

                        {/* Content Type Icon */}
                        <div className="shrink-0 text-slate-400">
                            {getIconForType(content.type)}
                        </div>

                        {/* Content Title & Details (Full visibility & wrapped on mobile) */}
                        <div className="flex-1 min-w-0 pr-1">
                            <div className="flex items-center gap-1 flex-wrap">
                                <h4
                                    onClick={() => handleViewContent(content)}
                                    className="text-xs sm:text-sm font-semibold text-slate-800 hover:text-blue-600 cursor-pointer break-words line-clamp-2 leading-snug"
                                    title={content.title}
                                >
                                    {content.title}
                                </h4>
                                {content.free_preview && (
                                    <span className="text-[9px] font-bold px-1.5 py-0.5 bg-emerald-100 text-emerald-700 rounded-md uppercase tracking-wide shrink-0">
                                        Preview
                                    </span>
                                )}
                            </div>
                            {content.available_from && (
                                <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                                    <span>Available: {new Date(content.available_from).toLocaleDateString()}</span>
                                </div>
                            )}
                        </div>

                        {/* Desktop Hover Actions (8 buttons) */}
                        <div className="hidden md:flex items-center opacity-0 group-hover:opacity-100 transition-opacity gap-1 shrink-0">
                            <button
                                type="button"
                                onClick={() => handleTogglePreview(content, chapterId)}
                                className={`p-1.5 rounded-md transition-colors cursor-pointer ${content.free_preview ? 'text-emerald-600 hover:bg-emerald-50' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-50'}`}
                                title={content.free_preview ? "Disable Free Preview" : "Enable Free Preview"}
                            >
                                {content.free_preview ? <Unlock size={14} /> : <Lock size={14} />}
                            </button>
                            <button
                                type="button"
                                onClick={() => handleCopyStudentLink(content, chapterObj)}
                                className={`p-1.5 rounded-md transition-colors cursor-pointer ${copiedContentId === content.id ? 'text-emerald-600 bg-emerald-50' : 'text-slate-400 hover:text-blue-600 hover:bg-blue-50'}`}
                                title={copiedContentId === content.id ? "Copied!" : "Copy Student Link"}
                            >
                                {copiedContentId === content.id ? <Check size={14} /> : <Link2 size={14} />}
                            </button>
                            <button
                                type="button"
                                onClick={() => handleOpenNotification(content, chapterObj)}
                                className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                                title="Send Notification"
                            >
                                <Bell size={14} />
                            </button>
                            <button
                                type="button"
                                onClick={() => handleViewContent(content)}
                                className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                                title="View Content"
                            >
                                <Eye size={14} />
                            </button>
                            <button
                                type="button"
                                onClick={() => handleOpenTransferModal('COPY', content, 'CONTENT')}
                                className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                                title="Copy Content"
                            >
                                <Copy size={14} />
                            </button>
                            <button
                                type="button"
                                onClick={() => handleOpenTransferModal('MOVE', content, 'CONTENT')}
                                className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-md transition-colors cursor-pointer"
                                title="Move Content"
                            >
                                <ArrowRightCircle size={14} />
                            </button>
                            <button
                                type="button"
                                onClick={() => handleEditContentClick(content, chapterId)}
                                className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                                title="Edit Content"
                            >
                                <Edit2 size={14} />
                            </button>
                            <button
                                type="button"
                                onClick={() => handleDeleteContentClick(content, chapterId)}
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                                title="Delete Content"
                            >
                                <Trash2 size={14} />
                            </button>
                        </div>

                        {/* Mobile Touch Actions (View + Edit + More options menu) */}
                        <div className="flex md:hidden items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <button
                                type="button"
                                onClick={() => handleViewContent(content)}
                                className="p-1 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer active:scale-95"
                                title="View Content"
                            >
                                <Eye size={15} />
                            </button>
                            <button
                                type="button"
                                onClick={() => handleEditContentClick(content, chapterId)}
                                className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer active:scale-95"
                                title="Edit Content"
                            >
                                <Edit2 size={15} />
                            </button>
                            <div className="relative">
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setMobileContentMenuId(mobileContentMenuId === content.id ? null : content.id);
                                    }}
                                    className={`p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer active:scale-95 ${
                                        mobileContentMenuId === content.id ? 'bg-slate-100 text-slate-900' : ''
                                    }`}
                                    title="More Options"
                                >
                                    <MoreVertical size={15} />
                                </button>

                                {mobileContentMenuId === content.id && (
                                    <div
                                        className="absolute right-0 top-full mt-1.5 w-52 bg-white rounded-xl shadow-2xl border border-slate-200 py-1.5 z-[100] animate-in fade-in zoom-in-95 origin-top-right text-xs"
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => {
                                                handleTogglePreview(content, chapterId);
                                                setMobileContentMenuId(null);
                                            }}
                                            className="w-full text-left px-3 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer font-medium"
                                        >
                                            {content.free_preview ? <Unlock size={14} className="text-emerald-600" /> : <Lock size={14} className="text-slate-400" />}
                                            <span>{content.free_preview ? 'Disable Free Preview' : 'Enable Free Preview'}</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                handleCopyStudentLink(content, chapterObj);
                                                setMobileContentMenuId(null);
                                            }}
                                            className="w-full text-left px-3 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer font-medium"
                                        >
                                            {copiedContentId === content.id ? <Check size={14} className="text-emerald-600" /> : <Link2 size={14} className="text-blue-500" />}
                                            <span>{copiedContentId === content.id ? 'Copied Link!' : 'Copy Student Link'}</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                handleOpenNotification(content, chapterObj);
                                                setMobileContentMenuId(null);
                                            }}
                                            className="w-full text-left px-3 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer font-medium"
                                        >
                                            <Bell size={14} className="text-emerald-500" />
                                            <span>Send Notification</span>
                                        </button>
                                        <div className="h-px bg-slate-100 my-1"></div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                handleOpenTransferModal('COPY', content, 'CONTENT');
                                                setMobileContentMenuId(null);
                                            }}
                                            className="w-full text-left px-3 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer font-medium"
                                        >
                                            <Copy size={14} className="text-blue-500" />
                                            <span>Copy to Chapter</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                handleOpenTransferModal('MOVE', content, 'CONTENT');
                                                setMobileContentMenuId(null);
                                            }}
                                            className="w-full text-left px-3 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer font-medium"
                                        >
                                            <ArrowRightCircle size={14} className="text-amber-500" />
                                            <span>Move to Chapter</span>
                                        </button>
                                        <div className="h-px bg-slate-100 my-1"></div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                handleDeleteContentClick(content, chapterId);
                                                setMobileContentMenuId(null);
                                            }}
                                            className="w-full text-left px-3 py-2 text-red-600 hover:bg-red-50 flex items-center gap-2.5 cursor-pointer font-medium"
                                        >
                                            <Trash2 size={14} className="text-red-500" />
                                            <span>Delete Content</span>
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </Draggable>
        );
    };

    // Recursive helper to render chapters
    const renderChapter = (chapter, index, provided = null, snapshot = null) => {
        const childChapters = chapters.filter(c => c.parent_id === chapter.id).sort((a, b) => a.order - b.order);
        const isRoot = !chapter.parent_id;

        // Styles based on hierarchy depth (Level 1 vs Level 2+)
        const containerClasses = isRoot
            ? `bg-white border-y sm:border mb-3 sm:mb-4 rounded-none sm:rounded-xl transition-all duration-200 overflow-hidden ${snapshot?.isDragging ? 'shadow-2xl ring-2 ring-blue-500/20 rotate-1 z-50 border-blue-200' : 'border-slate-200 shadow-xs'}`
            : `mt-2 mb-1 ml-2 sm:ml-4 mr-1 sm:mr-2 border border-slate-200 bg-slate-50 rounded-lg transition-all duration-200 shadow-sm ${snapshot?.isDragging ? 'opacity-50' : ''}`;

        const headerClasses = isRoot
            ? `flex items-center gap-3 p-3 cursor-pointer group transition-colors border-b border-slate-200 ${expandedChapters[chapter.id] ? 'bg-slate-100' : 'bg-slate-50/80 hover:bg-slate-100'}`
            : `flex items-center gap-2 py-2 px-3 rounded-t-lg cursor-pointer group transition-colors border-b border-slate-200 ${expandedChapters[chapter.id] ? 'bg-slate-200/60' : 'bg-slate-100 hover:bg-slate-200/50'}`;

        const titleClasses = isRoot
            ? `text-lg font-bold text-slate-800`
            : `text-sm font-bold text-slate-700 uppercase tracking-wide`;

        return (
            <div
                ref={provided?.innerRef}
                {...provided?.draggableProps}
                className={containerClasses}
            >
                {/* Chapter Header */}
                <div className={headerClasses}>
                    {provided && (
                        <div {...provided.dragHandleProps} className={`text-slate-300 hover:text-slate-600 cursor-grab active:cursor-grabbing p-1 ${!isRoot && 'opacity-0 group-hover:opacity-100 transition-opacity'}`}>
                            <GripVertical size={isRoot ? 20 : 16} />
                        </div>
                    )}

                    <div className="flex-1 min-w-0" onClick={() => toggleChapter(chapter.id)}>
                        <div className="flex items-center gap-3 cursor-pointer">
                            <div className={`transition-transform duration-200 ${expandedChapters[chapter.id] ? 'rotate-90 text-blue-600' : 'text-slate-400'}`}>
                                <ChevronRight size={isRoot ? 20 : 18} />
                            </div>

                            <div className={`p-0.5 rounded text-slate-400 ${expandedChapters[chapter.id] ? 'text-blue-500' : ''}`}>
                                {isRoot ? <Layers size={20} /> : <Folder size={18} />}
                            </div>

                            <div className="flex-1">
                                <h3 className={`${titleClasses} truncate flex items-center gap-3`}>
                                    {chapter.title}
                                    <span className="text-xs font-normal px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                                        {(chapter.chapter_contents?.length || 0) + childChapters.length} items
                                    </span>
                                </h3>
                                {chapter.description && isRoot && <p className="text-sm text-slate-500 truncate mt-0.5">{chapter.description}</p>}
                            </div>
                        </div>
                    </div>

                    {/* Desktop Chapter Actions (hover) */}
                    <div className={`hidden md:flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity ${isRoot ? '' : 'scale-90'}`}>
                        <div className="relative">
                            <button
                                onClick={(e) => { e.stopPropagation(); setOpenDropdownId(openDropdownId === chapter.id ? null : chapter.id); }}
                                className={`p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors flex items-center gap-2 text-sm font-medium ${openDropdownId === chapter.id ? 'bg-blue-50 text-blue-600' : ''}`}
                                title="Add Content"
                            >
                                <Plus size={18} />
                            </button>
                            {openDropdownId === chapter.id && (
                                <div className="absolute right-0 top-full mt-2 w-52 bg-white rounded-xl shadow-xl border border-slate-100 p-1.5 z-50 animate-in fade-in zoom-in-95 origin-top-right">
                                    <div className="text-xs font-semibold text-slate-400 px-3 py-2 uppercase tracking-wide">Add to {isRoot ? 'Chapter' : 'Sub-chapter'}</div>
                                    <button onClick={() => handleOpenModal(null, chapter.id)} className="w-full text-left px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 rounded-lg flex items-center gap-2"><Folder size={16} className="text-amber-500" /> Sub-chapter</button>
                                    <div className="h-px bg-slate-100 my-1"></div>
                                    <button onClick={() => handleOpenContentModal('video', chapter.id)} className="w-full text-left px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 rounded-lg flex items-center gap-2"><Video size={16} className="text-blue-500" /> Video Lesson</button>
                                    <button onClick={() => handleOpenContentModal('pdf', chapter.id)} className="w-full text-left px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 rounded-lg flex items-center gap-2"><FileText size={16} className="text-red-500" /> PDF Material</button>
                                    <button onClick={() => handleOpenContentModal('exam', chapter.id)} className="w-full text-left px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 rounded-lg flex items-center gap-2"><CheckCircle size={16} className="text-emerald-500" /> Quiz / Exam</button>
                                    <button onClick={() => { setAiExamChapterId(chapter.id); setShowAiExamModal(true); setAddDropdownOpen(null); }} className="w-full text-left px-3 py-2 text-sm bg-gradient-to-r from-blue-50 to-indigo-50 text-blue-700 hover:from-blue-100 hover:to-indigo-100 rounded-lg flex items-center gap-2 font-semibold"><Sparkles size={16} className="text-blue-600 animate-pulse" /> ✨ AI Generate Exam</button>
                                    <button onClick={() => handleOpenContentModal('ebooklet', chapter.id)} className="w-full text-left px-3 py-2 text-sm text-purple-700 hover:bg-purple-50 rounded-lg flex items-center gap-2 font-medium"><BookOpen size={16} className="text-purple-600" /> PYQ E-Booklet</button>
                                    <button onClick={() => handleOpenContentModal('enotes', chapter.id)} className="w-full text-left px-3 py-2 text-sm text-indigo-700 hover:bg-indigo-50 rounded-lg flex items-center gap-2 font-medium"><BookOpen size={16} className="text-indigo-600" /> eNotes (Digital Notes)</button>
                                </div>
                            )}
                        </div>

                        <button onClick={(e) => { e.stopPropagation(); handleOpenTransferModal('COPY', chapter, isRoot ? 'CHAPTER' : 'SUBCHAPTER'); }} className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="Copy Chapter"><Copy size={18} /></button>
                        <button onClick={(e) => { e.stopPropagation(); handleOpenTransferModal('MOVE', chapter, isRoot ? 'CHAPTER' : 'SUBCHAPTER'); }} className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors" title="Move Chapter"><ArrowRightCircle size={18} /></button>
                        <button onClick={(e) => { e.stopPropagation(); handleOpenModal(chapter); }} className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"><Edit2 size={18} /></button>
                        <button onClick={(e) => { e.stopPropagation(); handleDeleteChapterClick(chapter); }} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"><Trash2 size={18} /></button>
                    </div>

                    {/* Mobile Chapter Actions (Touch-friendly + & ...) */}
                    <div className="flex md:hidden items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <div className="relative">
                            <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setOpenDropdownId(openDropdownId === chapter.id ? null : chapter.id); }}
                                className={`p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors ${openDropdownId === chapter.id ? 'bg-blue-50 text-blue-600' : ''}`}
                                title="Add Content"
                            >
                                <Plus size={16} />
                            </button>
                            {openDropdownId === chapter.id && (
                                <div className="absolute right-0 top-full mt-2 w-52 bg-white rounded-xl shadow-xl border border-slate-100 p-1.5 z-50 animate-in fade-in zoom-in-95 origin-top-right">
                                    <div className="text-xs font-semibold text-slate-400 px-3 py-2 uppercase tracking-wide">Add to {isRoot ? 'Chapter' : 'Sub-chapter'}</div>
                                    <button onClick={() => handleOpenModal(null, chapter.id)} className="w-full text-left px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 rounded-lg flex items-center gap-2"><Folder size={16} className="text-amber-500" /> Sub-chapter</button>
                                    <div className="h-px bg-slate-100 my-1"></div>
                                    <button onClick={() => handleOpenContentModal('video', chapter.id)} className="w-full text-left px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 rounded-lg flex items-center gap-2"><Video size={16} className="text-blue-500" /> Video Lesson</button>
                                    <button onClick={() => handleOpenContentModal('pdf', chapter.id)} className="w-full text-left px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 rounded-lg flex items-center gap-2"><FileText size={16} className="text-red-500" /> PDF Material</button>
                                    <button onClick={() => handleOpenContentModal('exam', chapter.id)} className="w-full text-left px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 rounded-lg flex items-center gap-2"><CheckCircle size={16} className="text-emerald-500" /> Quiz / Exam</button>
                                    <button onClick={() => { setAiExamChapterId(chapter.id); setShowAiExamModal(true); setAddDropdownOpen(null); }} className="w-full text-left px-3 py-2 text-sm bg-gradient-to-r from-blue-50 to-indigo-50 text-blue-700 hover:from-blue-100 hover:to-indigo-100 rounded-lg flex items-center gap-2 font-semibold"><Sparkles size={16} className="text-blue-600 animate-pulse" /> ✨ AI Generate Exam</button>
                                    <button onClick={() => handleOpenContentModal('ebooklet', chapter.id)} className="w-full text-left px-3 py-2 text-sm text-purple-700 hover:bg-purple-50 rounded-lg flex items-center gap-2 font-medium"><BookOpen size={16} className="text-purple-600" /> PYQ E-Booklet</button>
                                    <button onClick={() => handleOpenContentModal('enotes', chapter.id)} className="w-full text-left px-3 py-2 text-sm text-indigo-700 hover:bg-indigo-50 rounded-lg flex items-center gap-2 font-medium"><BookOpen size={16} className="text-indigo-600" /> eNotes (Digital Notes)</button>
                                </div>
                            )}
                        </div>

                        <div className="relative">
                            <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setMobileChapterMenuId(mobileChapterMenuId === chapter.id ? null : chapter.id); }}
                                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
                                title="Chapter Options"
                            >
                                <MoreVertical size={16} />
                            </button>
                            {mobileChapterMenuId === chapter.id && (
                                <div className="absolute right-0 top-full mt-1.5 w-48 bg-white rounded-xl shadow-xl border border-slate-200 py-1 z-[100] animate-in fade-in zoom-in-95 origin-top-right text-xs">
                                    <button onClick={() => { handleOpenModal(chapter); setMobileChapterMenuId(null); }} className="w-full text-left px-3 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2 font-medium"><Edit2 size={14} className="text-blue-500" /> Edit Chapter</button>
                                    <button onClick={() => { handleOpenTransferModal('COPY', chapter, isRoot ? 'CHAPTER' : 'SUBCHAPTER'); setMobileChapterMenuId(null); }} className="w-full text-left px-3 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2 font-medium"><Copy size={14} className="text-blue-500" /> Copy Chapter</button>
                                    <button onClick={() => { handleOpenTransferModal('MOVE', chapter, isRoot ? 'CHAPTER' : 'SUBCHAPTER'); setMobileChapterMenuId(null); }} className="w-full text-left px-3 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2 font-medium"><ArrowRightCircle size={14} className="text-amber-500" /> Move Chapter</button>
                                    <div className="h-px bg-slate-100 my-1"></div>
                                    <button onClick={() => { handleDeleteChapterClick(chapter); setMobileChapterMenuId(null); }} className="w-full text-left px-3 py-2 text-red-600 hover:bg-red-50 flex items-center gap-2 font-medium"><Trash2 size={14} className="text-red-500" /> Delete Chapter</button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Chapter Contents and Child Chapters */}
                {expandedChapters[chapter.id] && (
                    <div className={isRoot ? "p-2" : "mt-2 space-y-1"}>

                        {/* Contents Droppable */}
                        <Droppable droppableId={`contents-${chapter.id}`} type={`CONTENTS_${chapter.id}`}>
                            {(provided) => (
                                <div {...provided.droppableProps} ref={provided.innerRef} className={isRoot ? "divide-y divide-slate-100" : "divide-y divide-slate-100 pl-2"}>
                                    {chapter.chapter_contents && chapter.chapter_contents.sort((a, b) => a.order - b.order).map((content, index) => renderContentItemRow(content, index, chapter))}
                                    {provided.placeholder}
                                </div>
                            )}
                        </Droppable>

                        {/* Nested Sub-chapters Droppable */}
                        {childChapters.length > 0 && (
                            <Droppable droppableId={`subchapters-${chapter.id}`} type={`SUBCHAPTER_${chapter.id}`}>
                                {(provided) => (
                                    <div
                                        {...provided.droppableProps}
                                        ref={provided.innerRef}
                                        className={isRoot ? "pt-2" : ""}
                                    >
                                        {childChapters.map((childChapter, index) => (
                                            <Draggable key={childChapter.id} draggableId={`subchapter-${childChapter.id}`} index={index}>
                                                {(provided, snapshot) => renderChapter(childChapter, index, provided, snapshot)}
                                            </Draggable>
                                        ))}
                                        {provided.placeholder}
                                    </div>
                                )}
                            </Droppable>
                        )}

                        {(!chapter.chapter_contents || chapter.chapter_contents.length === 0) && childChapters.length === 0 && (
                            <div className="py-4 text-center border-t border-dashed border-slate-100 mt-2">
                                <p className="text-xs text-slate-400 inline-block mr-2">Empty chapter.</p>
                                <button
                                    onClick={() => { setOpenDropdownId(chapter.id); if (!expandedChapters[chapter.id]) toggleChapter(chapter.id); }}
                                    className="text-xs text-blue-600 font-medium hover:underline"
                                >
                                    Add Content
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>
        );
    };

    if ((loading || coursesLoading) && chapters.length === 0) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
        );
    }



    return (
        <div className="w-full max-w-6xl mx-auto px-0 sm:px-6 pt-1 sm:pt-6 pb-20">
            {/* Header */}
            <div className="px-3 sm:px-0 flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-4 mb-3 sm:mb-8">
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200">
                            Course Content
                        </span>
                        {id && (
                            <span className="text-xs font-medium text-slate-400">
                                ID #{id}
                            </span>
                        )}
                    </div>
                    <h1 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight break-words">
                        {course?.title || course?.name || 'Course Content'}
                    </h1>
                    <p className="text-slate-500 text-xs sm:text-sm mt-0.5">Organize your course with chapters and lessons.</p>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-3 flex-wrap">
                    <div className="bg-slate-100 p-1 rounded-lg flex items-center gap-1">
                        <button
                            onClick={() => window.location.reload()}
                            className="p-1.5 sm:p-2 rounded-md transition-all text-slate-500 hover:text-slate-700 hover:bg-white hover:shadow-sm cursor-pointer"
                            title="Refresh Page"
                        >
                            <RefreshCw size={17} />
                        </button>
                        <div className="w-px h-4 sm:h-5 bg-slate-200 mx-0.5 sm:mx-1"></div>
                        <button
                            onClick={() => changeLayoutView('list')}
                            className={`p-1.5 sm:p-2 rounded-md transition-all cursor-pointer ${layoutView === 'list' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
                            title="List View"
                        >
                            <LayoutList size={17} />
                        </button>
                        <button
                            onClick={() => changeLayoutView('split')}
                            className={`p-1.5 sm:p-2 rounded-md transition-all cursor-pointer ${layoutView === 'split' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
                            title="Split View (Master-Detail)"
                        >
                            <Columns size={17} />
                        </button>
                    </div>

                    <div className="h-8 w-px bg-slate-200 mx-1 hidden md:block"></div>

                    <button
                        onClick={() => handleOpenModal()}
                        className="flex items-center gap-1.5 sm:gap-2 bg-slate-900 hover:bg-slate-800 text-white px-2.5 sm:px-4 py-1.5 sm:py-2.5 rounded-xl text-xs sm:text-sm font-medium shadow-sm transition-all active:scale-95 cursor-pointer"
                    >
                        <Plus size={15} />
                        <span>New Chapter</span>
                    </button>
                </div>
            </div>

            {/* Main Content Area */}
            {layoutView === 'split' ? (
                <DragDropContext onDragEnd={onDragEnd}>
                    <div className="grid grid-cols-12 gap-2 sm:gap-6 items-start">
                        {/* Sidebar Tree View */}
                        <div className="col-span-12 md:col-span-4 bg-white rounded-none sm:rounded-xl md:rounded-2xl border-y sm:border border-slate-200 shadow-xs overflow-hidden md:sticky md:top-8 max-h-[260px] md:max-h-[calc(100vh-100px)] overflow-y-auto">
                            <div className="p-2 bg-slate-50 border-b border-slate-200 font-semibold text-slate-700 flex justify-between items-center text-xs">
                                <span>Chapters</span>
                                <span className="text-xs bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full">{chapters.length}</span>
                            </div>
                            <div className="p-1 sm:p-2 border-b border-slate-100">
                                <Droppable droppableId="chapters-list" type="CHAPTER">
                                    {(provided) => (
                                        <div {...provided.droppableProps} ref={provided.innerRef} className="space-y-0.5">
                                            {rootChapters.map(chapter => {
                                                const childChapters = chapters.filter(c => c.parent_id === chapter.id).sort((a, b) => a.order - b.order);
                                                const isSelected = selectedChapterId === chapter.id;
                                                return (
                                                    <Draggable key={chapter.id} draggableId={`chapter-${chapter.id}`} index={chapter.order || 0}>
                                                        {(provided, snapshot) => (
                                                            <div ref={provided.innerRef} {...provided.draggableProps}>
                                                                <div
                                                                    onClick={() => handleSelectChapter(chapter.id)}
                                                                    className={`group flex items-center gap-1.5 sm:gap-2 py-1.5 px-1.5 sm:px-2 rounded-lg cursor-pointer transition-all ${isSelected ? 'bg-blue-50 text-blue-700 border border-blue-100 shadow-sm' : 'hover:bg-slate-50 text-slate-700 border border-transparent'}`}
                                                                >
                                                                    <div {...provided.dragHandleProps} className="text-slate-300 hover:text-slate-500 cursor-grab active:cursor-grabbing p-0.5">
                                                                        <GripVertical size={13} />
                                                                    </div>
                                                                    <div className={`p-0.5 rounded text-slate-400 ${isSelected ? 'text-blue-500' : ''}`}>
                                                                        {chapter.parent_id ? <Folder size={15} /> : <Layers size={15} />}
                                                                    </div>
                                                                    <div className="flex-1 min-w-0">
                                                                        <p className={`text-sm font-medium truncate ${isSelected ? 'font-semibold' : ''}`}>{chapter.title}</p>
                                                                        <p className="text-[10px] text-slate-400 leading-none mt-0.5">{(chapter.chapter_contents?.length || 0) + childChapters.length} items</p>
                                                                    </div>
                                                                    {childChapters.length > 0 && (
                                                                        <button onClick={(e) => { e.stopPropagation(); toggleChapter(chapter.id); }} className="p-0.5 hover:bg-black/5 rounded text-slate-400 cursor-pointer">
                                                                            {expandedChapters[chapter.id] ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                                                        </button>
                                                                    )}
                                                                </div>

                                                                {/* Recursive Sub-chapters in Sidebar */}
                                                                {expandedChapters[chapter.id] && childChapters.length > 0 && (
                                                                    <Droppable droppableId={`subchapters-${chapter.id}`} type={`SUBCHAPTER_${chapter.id}`}>
                                                                        {(provided) => (
                                                                            <div {...provided.droppableProps} ref={provided.innerRef} className="ml-2.5 pl-1.5 sm:ml-3 sm:pl-2 border-l border-slate-200 space-y-0.5 mt-0.5 mb-0.5">
                                                                                {childChapters.map((child, index) => {
                                                                                    const isChildSelected = selectedChapterId === child.id;
                                                                                    return (
                                                                                        <Draggable key={child.id} draggableId={`subchapter-${child.id}`} index={index}>
                                                                                            {(provided, snapshot) => (
                                                                                                <div ref={provided.innerRef} {...provided.draggableProps}>
                                                                                                    <div
                                                                                                        onClick={() => handleSelectChapter(child.id)}
                                                                                                        className={`flex items-center gap-1.5 py-1 px-1 rounded-lg cursor-pointer transition-all ${isChildSelected ? 'bg-blue-50 text-blue-700 border border-blue-100' : 'hover:bg-slate-50 text-slate-600 border border-transparent'}`}
                                                                                                    >
                                                                                                        <div {...provided.dragHandleProps} className="text-slate-300 hover:text-slate-500 cursor-grab active:cursor-grabbing p-0.5">
                                                                                                            <GripVertical size={12} />
                                                                                                        </div>
                                                                                                        <div className={`text-slate-400 ${isChildSelected ? 'text-blue-500' : ''}`}>
                                                                                                            <Folder size={13} />
                                                                                                        </div>
                                                                                                        <div className="flex-1 min-w-0">
                                                                                                            <p className={`text-xs font-medium truncate ${isChildSelected ? 'font-semibold' : ''}`}>{child.title}</p>
                                                                                                        </div>
                                                                                                    </div>
                                                                                                </div>
                                                                                            )}
                                                                                        </Draggable>
                                                                                    );
                                                                                })}
                                                                                {provided.placeholder}
                                                                            </div>
                                                                        )}
                                                                    </Droppable>
                                                                )}
                                                            </div>
                                                        )}
                                                    </Draggable>
                                                );
                                            })}
                                            {provided.placeholder}
                                        </div>
                                    )}
                                </Droppable>
                            </div>
                            <div className="p-1.5 sm:p-2 border-t border-slate-100">
                                <button
                                    onClick={() => handleOpenModal()}
                                    className="w-full py-1.5 flex items-center justify-center gap-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg transition-colors border border-dashed border-slate-300 hover:border-slate-400 cursor-pointer"
                                >
                                    <Plus size={14} /> New Chapter
                                </button>
                            </div>
                        </div>

                        {/* Main Content Area (Selected Chapter) */}
                        <div className="col-span-12 md:col-span-8 space-y-3 sm:space-y-4">
                            {selectedChapterId ? (() => {
                                const selectedChapter = chapters.find(c => c.id === selectedChapterId);
                                if (!selectedChapter) return <div className="text-slate-500 text-center py-10">Chapter not found</div>;

                                return (
                                    <>
                                        <div className="bg-white rounded-none sm:rounded-xl md:rounded-2xl border-y sm:border border-slate-200 shadow-xs min-h-[500px]">
                                            {/* Chapter Content Header */}
                                            <div className="p-2.5 sm:p-4 border-b border-slate-100">
                                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-3">
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                                                            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full shrink-0">
                                                                {selectedChapter.parent_id ? 'Sub-chapter' : 'Chapter'}
                                                            </span>
                                                            <h2 className="text-base sm:text-2xl font-bold text-slate-900 break-words leading-tight">
                                                                {selectedChapter.title}
                                                            </h2>
                                                        </div>
                                                        <p className="text-xs sm:text-sm text-slate-500 line-clamp-2">
                                                            {selectedChapter.description || 'No description provided.'}
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-1 shrink-0 self-start sm:self-auto border-t sm:border-t-0 pt-1.5 sm:pt-0 border-slate-100 w-full sm:w-auto justify-end">
                                                        <button onClick={() => handleOpenTransferModal('COPY', selectedChapter, selectedChapter.parent_id ? 'SUBCHAPTER' : 'CHAPTER')} className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer" title="Copy Chapter"><Copy size={15} /></button>
                                                        <button onClick={() => handleOpenTransferModal('MOVE', selectedChapter, selectedChapter.parent_id ? 'SUBCHAPTER' : 'CHAPTER')} className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer" title="Move Chapter"><ArrowRightCircle size={15} /></button>
                                                        <button onClick={() => handleOpenModal(selectedChapter)} className="p-1.5 text-slate-500 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer" title="Edit Chapter"><Edit2 size={15} /></button>
                                                        <button onClick={() => handleDeleteChapterClick(selectedChapter)} className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer" title="Delete Chapter"><Trash2 size={15} /></button>
                                                    </div>
                                                </div>

                                                <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap no-scrollbar">
                                                    {!selectedChapter.parent_id && (
                                                        <button onClick={() => handleOpenModal(null, selectedChapter.id)} className="shrink-0 flex items-center gap-1.5 px-2 py-1 sm:px-2.5 sm:py-1.5 bg-amber-50 text-amber-700 rounded-lg text-[11px] sm:text-xs font-semibold hover:bg-amber-100 transition-colors cursor-pointer"><Folder size={13} /> Sub-chapter</button>
                                                    )}
                                                    <button onClick={() => handleOpenContentModal('video', selectedChapter.id)} className="shrink-0 flex items-center gap-1.5 px-2 py-1 sm:px-2.5 sm:py-1.5 bg-blue-50 text-blue-700 rounded-lg text-[11px] sm:text-xs font-semibold hover:bg-blue-100 transition-colors cursor-pointer"><Video size={13} /> Video</button>
                                                    <button onClick={() => handleOpenContentModal('pdf', selectedChapter.id)} className="shrink-0 flex items-center gap-1.5 px-2 py-1 sm:px-2.5 sm:py-1.5 bg-red-50 text-red-700 rounded-lg text-[11px] sm:text-xs font-semibold hover:bg-red-100 transition-colors cursor-pointer"><FileText size={13} /> PDF</button>
                                                    <button onClick={() => handleOpenContentModal('exam', selectedChapter.id)} className="shrink-0 flex items-center gap-1.5 px-2 py-1 sm:px-2.5 sm:py-1.5 bg-emerald-50 text-emerald-700 rounded-lg text-[11px] sm:text-xs font-semibold hover:bg-emerald-100 transition-colors cursor-pointer"><CheckCircle size={13} /> Exam</button>
                                                    <button onClick={() => { setAiExamChapterId(selectedChapter.id); setShowAiExamModal(true); }} className="shrink-0 flex items-center gap-1.5 px-2 py-1 sm:px-2.5 sm:py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-lg text-[11px] sm:text-xs font-bold hover:from-blue-700 hover:to-indigo-700 transition-all shadow-xs cursor-pointer"><Sparkles size={13} className="animate-pulse" /> ✨ AI Exam</button>
                                                    <button onClick={() => handleOpenContentModal('ebooklet', selectedChapter.id)} className="shrink-0 flex items-center gap-1.5 px-2 py-1 sm:px-2.5 sm:py-1.5 bg-purple-50 text-purple-700 rounded-lg text-[11px] sm:text-xs font-semibold hover:bg-purple-100 transition-colors cursor-pointer"><BookOpen size={13} /> PYQ Booklet</button>
                                                    <button onClick={() => handleOpenContentModal('enotes', selectedChapter.id)} className="shrink-0 flex items-center gap-1.5 px-2 py-1 sm:px-2.5 sm:py-1.5 bg-indigo-50 text-indigo-700 rounded-lg text-[11px] sm:text-xs font-semibold hover:bg-indigo-100 transition-colors cursor-pointer"><BookOpen size={13} /> eNotes</button>
                                                </div>
                                            </div>

                                            {/* Draggable Content List */}
                                            <div className="px-0">
                                                <Droppable droppableId={`contents-${selectedChapter.id}`} type={`CONTENTS_${selectedChapter.id}`}>
                                                    {(provided) => (
                                                        <div {...provided.droppableProps} ref={provided.innerRef} className="divide-y divide-slate-100">
                                                            {(selectedChapter.chapter_contents || []).sort((a, b) => a.order - b.order).map((content, index) => renderContentItemRow(content, index, selectedChapter))}
                                                            {provided.placeholder}
                                                            {(!selectedChapter.chapter_contents || selectedChapter.chapter_contents.length === 0) && (
                                                                <div className="py-12 text-center">
                                                                    <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3">
                                                                        <Folder size={24} className="text-slate-300" />
                                                                    </div>
                                                                    <p className="text-slate-500 font-medium">This chapter is empty</p>
                                                                    <p className="text-slate-400 text-sm mt-1">Add contents using the buttons above</p>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </Droppable>
                                            </div>
                                        </div>
                                    </>
                                );
                            })() : (
                                <div className="flex flex-col items-center justify-center h-[500px] bg-white rounded-none sm:rounded-2xl border-y sm:border sm:border-dashed border-slate-200 text-center p-8">
                                    <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mb-6">
                                        <LayoutGrid size={32} className="text-slate-300" />
                                    </div>
                                    <h3 className="text-xl font-bold text-slate-900">Select a Chapter</h3>
                                    <p className="text-slate-500 max-w-sm mt-2">Click on a chapter from the sidebar to view and manage its contents.</p>
                                </div>
                            )}
                        </div>
                    </div>
                </DragDropContext>
            ) : (
                /* Original List View */
                <DragDropContext onDragEnd={onDragEnd}>
                    <Droppable droppableId="chapters-list">
                        {(provided) => (
                            <div {...provided.droppableProps} ref={provided.innerRef} className="space-y-4">
                                {rootChapters.map((chapter, index) => (
                                    <Draggable key={chapter.id} draggableId={chapter.id.toString()} index={index}>
                                        {(provided, snapshot) => renderChapter(chapter, index, provided, snapshot)}
                                    </Draggable>
                                ))}
                                {provided.placeholder}
                                {rootChapters.length === 0 && (
                                    <div className="text-center py-20 bg-white rounded-none sm:rounded-2xl border-y sm:border sm:border-dashed border-slate-200">
                                        <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4">
                                            <Layers size={32} className="text-slate-300" />
                                        </div>
                                        <h3 className="text-lg font-medium text-slate-900">Start Building Your Course</h3>
                                        <p className="text-slate-500 max-w-sm mx-auto mt-1 mb-6">Create your first chapter to organize lessons, quizzes, and resources.</p>
                                        <button
                                            onClick={() => handleOpenModal()}
                                            className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl font-medium shadow-lg shadow-blue-500/25 transition-all active:scale-95"
                                        >
                                            Add Chapter
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </Droppable>
                </DragDropContext>
            )}

            {/* Modals - Simplified for this task, can be componentized further */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[200] flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 animate-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-between mb-6">
                            <h2 className="text-xl font-bold text-slate-900">{editingChapter ? 'Edit Chapter' : (targetParentId ? 'New Sub-chapter' : 'New Chapter')}</h2>
                            <button
                                type="button"
                                onClick={handleCloseModal}
                                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                title="Close"
                            >
                                <X size={18} />
                            </button>
                        </div>
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1.5">Chapter Title</label>
                                <input type="text" value={formData.title} onChange={e => setFormData({ ...formData, title: e.target.value })} className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all" placeholder="e.g. Introduction to React" required autoFocus />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1.5">Description (Optional)</label>
                                <textarea value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all resize-none h-24" placeholder="Briefly describe what this chapter covers..." />
                            </div>
                            <div className="flex justify-end gap-3 mt-6">
                                <button type="button" onClick={handleCloseModal} className="px-5 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 font-medium transition-colors">Cancel</button>
                                <button type="submit" className="px-5 py-2.5 rounded-xl bg-slate-900 text-white font-medium hover:bg-slate-800 shadow-md transition-all">Save Chapter</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Content Modal (Simplified) */}
            {contentModal.isOpen && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[200] flex items-center justify-center p-3 sm:p-4 md:p-6 animate-in fade-in duration-200 overflow-y-auto">
                    <div className={`bg-white rounded-2xl shadow-2xl w-full ${contentModal.type === 'enotes' ? 'max-w-5xl max-h-[92vh] overflow-y-auto my-auto' : contentModal.type === 'ebooklet' ? 'max-w-xl my-auto' : 'max-w-lg my-auto'} p-5 sm:p-6 animate-in zoom-in-95 duration-200`}>
                        <div className="flex items-center justify-between gap-3 mb-5">
                            {(() => {
                                const modalChapter = contentModal.chapterId ? chapters?.find(c => c.id === contentModal.chapterId) : null;
                                const isQrcContent = contentModal.type === 'enotes' && /quick\s*revision|qrc|chart|cheat\s*sheet/i.test(contentFormData.title || editingContent?.title || modalChapter?.title || modalChapter?.name || '');
                                return (
                                    <div className="flex items-center gap-3">
                                        <div className={`p-3 rounded-xl ${contentModal.type === 'ebooklet' ? 'bg-purple-50' : isQrcContent ? 'bg-amber-50 text-amber-600' : 'bg-blue-50'}`}>
                                            {isQrcContent ? <Zap size={18} className="text-amber-600" /> : getIconForType(contentModal.type)}
                                        </div>
                                        <div>
                                            <h2 className="text-xl font-bold text-slate-900">
                                                {editingContent ? 'Edit' : 'Add'} {contentModal.type === 'enotes' ? (isQrcContent ? 'Quick Revision Chart (QRC)' : 'eNotes') : contentModal.type === 'pdf' ? 'PDF' : contentModal.type === 'exam' ? 'Exam' : contentModal.type === 'ebooklet' ? 'Topicwise PYQ E-Booklet' : 'Video'} Content
                                            </h2>
                                            {isQrcContent && (
                                                <p className="text-xs text-amber-700 font-medium">⚡ Ultra-dense revision matrix with comparison tables, formulas & exam traps</p>
                                            )}
                                        </div>
                                    </div>
                                );
                            })()}
                            <button
                                type="button"
                                onClick={() => setContentModal({ isOpen: false, type: null, chapterId: null })}
                                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                                title="Close"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleContentSubmit} className="space-y-4">
                            {contentModal.type === 'enotes' ? (
                                <div className="space-y-4">
                                    <div>
                                        {(() => {
                                            const modalChapter = contentModal.chapterId ? chapters?.find(c => c.id === contentModal.chapterId) : null;
                                            const isQrc = /quick\s*revision|qrc|chart|cheat\s*sheet/i.test(contentFormData.title || editingContent?.title || modalChapter?.title || modalChapter?.name || '');
                                            return (
                                                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                                                    {isQrc ? '⚡ Quick Revision Chart Title *' : 'eNotes Title *'}
                                                </label>
                                            );
                                        })()}
                                        <input
                                            type="text"
                                            value={contentFormData.title}
                                            onChange={e => setContentFormData({ ...contentFormData, title: e.target.value })}
                                            placeholder="e.g. Unit 1: Current Events of National & International Importance"
                                            className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                                            required
                                            autoFocus
                                        />
                                    </div>

                                    <div>
                                        <ENotesEditor
                                            value={contentFormData.url}
                                            onChange={(val) => setContentFormData(prev => ({ ...prev, url: val }))}
                                            title={contentFormData.title}
                                            onTitleChange={(t) => setContentFormData(prev => ({ ...prev, title: t }))}
                                        />
                                    </div>
                                </div>
                            ) : contentModal.type === 'ebooklet' ? (
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1.5">E-Booklet Title *</label>
                                        <input
                                            type="text"
                                            value={contentFormData.title}
                                            onChange={e => setContentFormData({ ...contentFormData, title: e.target.value })}
                                            placeholder="e.g. Trade Engineering Drawing — PYQ E-Booklet"
                                            className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 outline-none transition-all"
                                            required
                                            autoFocus
                                        />
                                    </div>

                                    <div>
                                        <div className="flex justify-between items-center mb-1.5">
                                            <label className="block text-sm font-medium text-slate-700">Select Question Bank Folders *</label>
                                            <span className="text-xs text-purple-600 font-semibold">
                                                {contentFormData.folder_ids.length} selected
                                            </span>
                                        </div>

                                        <div className="relative mb-2">
                                            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                            <input
                                                type="text"
                                                placeholder="Search folders (e.g. 551, Drawing, 3816)..."
                                                value={folderSearchQuery}
                                                onChange={(e) => setFolderSearchQuery(e.target.value)}
                                                className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:border-purple-500"
                                            />
                                        </div>

                                        <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-xl p-2 bg-slate-50 space-y-1">
                                            {loadingFolders ? (
                                                <div className="p-4 text-center text-xs text-slate-400">Loading folders...</div>
                                            ) : availableFolders.length === 0 ? (
                                                <div className="p-4 text-center text-xs text-slate-400">No folders found</div>
                                            ) : (
                                                availableFolders.map((f) => {
                                                    const isSelected = contentFormData.folder_ids.includes(f.id);
                                                    return (
                                                        <label
                                                            key={f.id}
                                                            className={`flex items-center justify-between p-2 rounded-lg cursor-pointer text-xs transition-colors ${
                                                                isSelected ? 'bg-purple-50 border border-purple-200' : 'hover:bg-white border border-transparent'
                                                            }`}
                                                        >
                                                            <div className="flex items-center gap-2">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={isSelected}
                                                                    onChange={(e) => {
                                                                        const updated = e.target.checked
                                                                            ? [...contentFormData.folder_ids, f.id]
                                                                            : contentFormData.folder_ids.filter((id) => id !== f.id);
                                                                        setContentFormData({ ...contentFormData, folder_ids: updated });
                                                                    }}
                                                                    className="accent-purple-600 rounded"
                                                                />
                                                                <span className={`font-medium ${isSelected ? 'text-purple-900' : 'text-slate-700'}`}>
                                                                    [{f.id}] {f.name}
                                                                </span>
                                                            </div>
                                                            <span className="text-[11px] bg-white px-2 py-0.5 rounded border border-slate-200 text-slate-500 font-mono">
                                                                {f.questionCount ?? 0} Qs
                                                            </span>
                                                        </label>
                                                    );
                                                })
                                            )}
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-xs font-medium text-slate-700 mb-1.5">Subject Filter (Optional)</label>
                                            <select
                                                value={contentFormData.subject_id || ''}
                                                onChange={(e) => setContentFormData({ ...contentFormData, subject_id: e.target.value })}
                                                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:border-purple-500"
                                            >
                                                <option value="">
                                                    {loadingEbookletPreview 
                                                        ? 'Loading subjects...' 
                                                        : availableSubjects.length > 0 
                                                        ? 'All Subjects in selected folders' 
                                                        : 'All Subjects'}
                                                </option>
                                                {availableSubjects.map((s) => (
                                                    <option key={s.id} value={s.id}>
                                                        {s.name} ({s.count} Qs)
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div>
                                            <label className="block text-xs font-medium text-slate-700 mb-1.5">Topic Filter (Optional)</label>
                                            <input
                                                type="text"
                                                value={contentFormData.topic || ''}
                                                onChange={(e) => setContentFormData({ ...contentFormData, topic: e.target.value })}
                                                placeholder="e.g. CAD, Friction, Scales"
                                                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:border-purple-500"
                                            />
                                        </div>
                                    </div>

                                    {/* Live Matching Question Stats Banner */}
                                    <div className="bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200 rounded-xl p-3 flex items-center justify-between text-xs">
                                        <div className="flex items-center gap-2 text-purple-900 font-medium">
                                            <BookOpen size={16} className="text-purple-600" />
                                            <span>
                                                {loadingEbookletPreview
                                                    ? 'Calculating matching questions...'
                                                    : ebookletPreviewCount !== null
                                                    ? `✨ ${ebookletPreviewCount} MCQs matched for this booklet`
                                                    : 'Select at least one folder above'}
                                            </span>
                                        </div>
                                        {contentFormData.folder_ids.length > 0 && (
                                            <span className="text-[11px] text-purple-700 bg-purple-100/60 px-2 py-0.5 rounded font-mono">
                                                {contentFormData.folder_ids.length} folder(s) selected
                                            </span>
                                        )}
                                    </div>

                                    {/* Schedule Available From */}
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1.5">
                                            📅 Available From (Optional)
                                        </label>
                                        <input
                                            type="datetime-local"
                                            value={contentFormData.available_from}
                                            onChange={e => setContentFormData({ ...contentFormData, available_from: e.target.value })}
                                            className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 outline-none transition-all"
                                        />
                                        <p className="text-[11px] text-slate-500 mt-1">Leave empty to make available immediately.</p>
                                    </div>
                                </div>
                            ) : contentModal.type === 'exam' ? (
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Select Exams</label>
                                    <div className="mb-3 flex flex-wrap gap-2 items-center justify-between">
                                        <div className="flex gap-2">
                                            <button type="button" onClick={() => {
                                                const filteredExams = exams.filter(exam => exam.title.toLowerCase().includes(examSearchQuery.toLowerCase()));
                                                setContentFormData({ ...contentFormData, exam_ids: filteredExams.map(e => e.id) });
                                            }} className="py-1.5 px-3 text-xs border border-blue-500 bg-white text-blue-500 rounded-md cursor-pointer font-medium hover:bg-blue-50">
                                                Select All
                                            </button>
                                            <button type="button" onClick={() => setContentFormData({ ...contentFormData, exam_ids: [] })} className="py-1.5 px-3 text-xs border border-slate-300 bg-white text-slate-600 rounded-md cursor-pointer font-medium hover:bg-slate-50">
                                                Clear All
                                            </button>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] text-slate-400">
                                                {exams?.length || 0} loaded
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => institute?.id && fetchExams(institute.id)}
                                                className="p-1 px-2 text-xs bg-slate-100 hover:bg-slate-200 text-slate-600 rounded cursor-pointer transition-colors flex items-center gap-1"
                                                title="Force Refresh List"
                                            >
                                                <span>↻</span> Refresh
                                            </button>
                                        </div>
                                    </div>

                                    <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-xl p-2 bg-slate-50">
                                        {!institute?.id && (
                                            <div className="p-3 mb-2 bg-amber-50 text-amber-700 text-xs rounded border border-amber-200 flex items-center gap-2">
                                                <AlertCircle size={14} />
                                                <span>Warning: Institute ID not detected. Please refresh the page.</span>
                                            </div>
                                        )}
                                        {/* Exam selection logic */}
                                        <input type="text" placeholder="Search exams..." className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm mb-2 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none" onChange={(e) => setExamSearchQuery(e.target.value)} />

                                        {exams.length === 0 ? (
                                            <div className="text-center p-8">
                                                <p className="text-slate-500 text-sm mb-2">No exams loaded.</p>
                                                <button
                                                    type="button"
                                                    onClick={() => institute?.id && fetchExams(institute.id)}
                                                    className="text-blue-600 text-xs hover:underline cursor-pointer"
                                                >
                                                    Try Refreshing
                                                </button>
                                            </div>
                                        ) : (
                                            (() => {
                                                const filteredExams = exams.filter(ex => ex.title.toLowerCase().includes(examSearchQuery.toLowerCase()));

                                                if (filteredExams.length === 0) {
                                                    return <p className="text-slate-500 text-sm text-center p-5">No exams found matching "{examSearchQuery}"</p>;
                                                }

                                                return filteredExams.map(exam => (
                                                    <label key={exam.id} className="flex items-center gap-3 p-2 hover:bg-white rounded-lg cursor-pointer transition-colors group">
                                                        <input
                                                            type="checkbox"
                                                            checked={contentFormData.exam_ids?.includes(exam.id)}
                                                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                                                            onChange={(e) => {
                                                                const ids = contentFormData.exam_ids || [];
                                                                if (e.target.checked) setContentFormData({ ...contentFormData, exam_ids: [...ids, exam.id] });
                                                                else setContentFormData({ ...contentFormData, exam_ids: ids.filter(id => id !== exam.id) });
                                                            }}
                                                        />
                                                        <span className={`text-sm text-slate-700 group-hover:text-slate-900 transition-colors ${contentFormData.exam_ids?.includes(exam.id) ? 'font-medium' : ''}`}>{exam.title}</span>
                                                    </label>
                                                ));
                                            })()
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <>
                                    {(!contentFormData.files || contentFormData.files.length <= 1) && (
                                        <div>
                                            <label className="block text-sm font-medium text-slate-700 mb-1.5">Title</label>
                                            <input
                                                type="text"
                                                value={contentFormData.title}
                                                onChange={e => setContentFormData({ ...contentFormData, title: e.target.value })}
                                                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                                                required={!contentFormData.files || contentFormData.files.length <= 1}
                                                autoFocus
                                            />
                                        </div>
                                    )}

                                    {(contentModal.type === 'pdf' || contentModal.type === 'file' || contentModal.type === 'video') && (
                                        <div>
                                            <label className="block text-sm font-medium text-slate-700 mb-1.5">
                                                Upload {contentModal.type === 'pdf' ? 'PDF (Select Single or Multiple)' : contentModal.type === 'video' ? 'Video' : 'File'}
                                            </label>
                                            <div className="flex flex-col gap-2">
                                                <div className="relative group">
                                                    <input
                                                        type="file"
                                                        multiple={!editingContent && contentModal.type === 'pdf'}
                                                        accept={contentModal.type === 'pdf' ? '.pdf' : contentModal.type === 'video' ? 'video/*' : '*/*'}
                                                        onChange={(e) => {
                                                            const selectedFiles = Array.from(e.target.files || []);
                                                            if (selectedFiles.length === 1) {
                                                                const file = selectedFiles[0];
                                                                const cleanName = file.name.replace(/\.[^/.]+$/, '');
                                                                setContentFormData(prev => ({
                                                                    ...prev,
                                                                    file,
                                                                    files: [],
                                                                    url: '',
                                                                    title: (!prev.title || prev.title.trim() === '' || prev.title === prev.autoFilledTitle) ? cleanName : prev.title,
                                                                    autoFilledTitle: cleanName
                                                                }));
                                                            } else if (selectedFiles.length > 1) {
                                                                setContentFormData(prev => ({
                                                                    ...prev,
                                                                    file: null,
                                                                    files: selectedFiles,
                                                                    url: '',
                                                                    title: prev.title || `Bulk Upload (${selectedFiles.length} PDFs)`
                                                                }));
                                                            }
                                                        }}
                                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                                    />
                                                    <div className="w-full px-4 py-3 bg-slate-50 border border-dashed border-slate-300 rounded-xl flex items-center justify-center gap-2 group-hover:bg-slate-100 group-hover:border-slate-400 transition-all">
                                                        <Plus size={18} className="text-slate-400" />
                                                        <span className="text-sm text-slate-600 font-medium">
                                                            {contentFormData.files && contentFormData.files.length > 1
                                                                ? `📁 ${contentFormData.files.length} PDFs selected (click to change)`
                                                                : contentFormData.file
                                                                    ? contentFormData.file.name
                                                                    : `Choose ${contentModal.type === 'pdf' ? 'PDF (single or multiple)' : contentModal.type === 'video' ? 'Video' : 'file'} from computer`}
                                                        </span>
                                                    </div>
                                                </div>

                                                {/* Multiple PDF List Preview */}
                                                {contentFormData.files && contentFormData.files.length > 1 && (
                                                    <div className="p-3 bg-red-50/70 border border-red-200 rounded-xl">
                                                        <div className="flex items-center justify-between mb-2">
                                                            <span className="text-xs font-semibold text-red-900">
                                                                Selected PDFs ({contentFormData.files.length}):
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => setContentFormData(prev => ({ ...prev, files: [], file: null }))}
                                                                className="text-[11px] text-red-600 hover:underline font-medium"
                                                            >
                                                                Clear All
                                                            </button>
                                                        </div>
                                                        <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                                                            {contentFormData.files.map((f, idx) => (
                                                                <div key={idx} className="flex items-center justify-between text-xs bg-white px-2.5 py-1.5 rounded-lg border border-red-100 text-slate-700">
                                                                    <span className="truncate max-w-[280px]">
                                                                        <span className="font-mono text-red-600 mr-1.5 font-bold">{idx + 1}.</span>
                                                                        {f.name}
                                                                    </span>
                                                                    <span className="text-[10px] text-slate-400 font-mono shrink-0">
                                                                        {(f.size / 1024 / 1024).toFixed(1)} MB
                                                                    </span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                        <p className="text-[11px] text-red-700/80 mt-2">
                                                            ✨ Each PDF will be added to this chapter in order with its file name as title.
                                                        </p>
                                                    </div>
                                                )}

                                                {(!contentFormData.files || contentFormData.files.length <= 1) && (
                                                    <div className="flex items-center gap-2 py-2">
                                                        <div className="h-px bg-slate-200 flex-1"></div>
                                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">OR</span>
                                                        <div className="h-px bg-slate-200 flex-1"></div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    {(!contentFormData.files || contentFormData.files.length <= 1) && (
                                        <div>
                                            <label className="block text-sm font-medium text-slate-700 mb-1.5">
                                                {contentModal.type === 'video' ? 'Video URL / Embed Code' : `${contentModal.type === 'pdf' ? 'PDF' : 'File'} URL (External)`}
                                            </label>
                                            <input
                                                type="text"
                                                value={contentFormData.url}
                                                onChange={e => setContentFormData({ ...contentFormData, url: e.target.value, file: null })}
                                                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                                                placeholder="https://..."
                                                disabled={!!contentFormData.file}
                                            />
                                            {contentFormData.file && <p className="text-[11px] text-amber-600 mt-1 font-medium">Using uploaded file instead of URL.</p>}
                                        </div>
                                    )}

                                    {/* Schedule Available From */}
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1.5">
                                            📅 Available From (Optional)
                                        </label>
                                        <input
                                            type="datetime-local"
                                            value={contentFormData.available_from}
                                            onChange={e => setContentFormData({ ...contentFormData, available_from: e.target.value })}
                                            className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                                        />
                                        <p className="text-[11px] text-slate-500 mt-1">Leave empty to make available immediately. If set, students will be notified at this time.</p>
                                    </div>
                                </>
                            )}

                            <div className="flex justify-end gap-3 mt-6">
                                <button type="button" onClick={handleCloseContentModal} className="px-5 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 font-medium transition-colors">Cancel</button>
                                <button
                                    type="submit"
                                    disabled={loading || !!uploadProgress}
                                    className="px-5 py-2.5 rounded-xl bg-blue-600 text-white font-medium hover:bg-blue-700 shadow-md shadow-blue-500/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                                >
                                    {loading || !!uploadProgress ? (
                                        <>
                                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                            <span>{uploadProgress || (contentFormData.files && contentFormData.files.length > 1 ? `Uploading ${contentFormData.files.length} PDFs...` : (contentFormData.file ? 'Uploading...' : 'Saving...'))}</span>
                                        </>
                                    ) : (
                                        editingContent
                                            ? 'Save Changes'
                                            : contentModal.type === 'ebooklet'
                                                ? 'Add PYQ E-Booklet'
                                                : contentFormData.files && contentFormData.files.length > 1
                                                    ? `Upload All ${contentFormData.files.length} PDFs`
                                                    : 'Add Content'
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* eNotes Fullscreen Preview */}
            {previewENotes && (() => {
                const previewChapter = previewENotes?.chapter_id ? chapters?.find(c => c.id === previewENotes.chapter_id) : null;
                return (
                    <ENotesViewer
                        content={previewENotes}
                        courseTitle={course?.name}
                        chapterTitle={previewChapter?.title || previewChapter?.name || ''}
                        onClose={() => setPreviewENotes(null)}
                    />
                );
            })()}

            {/* PYQ E-Booklet Fullscreen Preview */}
            {previewEbooklet && (
                <div className="fixed inset-0 z-[99999] bg-white overflow-y-auto">
                    <PYQEbookletViewer
                        content={previewEbooklet}
                        contentId={previewEbooklet?.id}
                        onClose={() => setPreviewEbooklet(null)}
                    />
                </div>
            )}

            {/* Preview Modal */}
            {previewContent && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[200] flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="bg-black/90 rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-between p-4 border-b border-white/10">
                            <h3 className="text-white font-medium truncate flex-1 pr-4">{previewContent.title}</h3>
                            <button
                                onClick={() => setPreviewContent(null)}
                                className="p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-full transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>
                        <div className="aspect-video bg-black relative">
                            {previewContent.url.includes('youtube') || previewContent.url.includes('youtu.be') ? (
                                <iframe
                                    src={getEmbedUrl(previewContent.url)}
                                    className="absolute inset-0 w-full h-full"
                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                    allowFullScreen
                                />
                            ) : (
                                <video
                                    src={previewContent.url}
                                    controls
                                    autoPlay
                                    className="absolute inset-0 w-full h-full"
                                >
                                    Your browser does not support the video tag.
                                </video>
                            )}
                        </div>
                    </div>
                </div>
            )}

            <DeleteConfirmationModal
                isOpen={deleteChapterModal.isOpen}
                onClose={() => setDeleteChapterModal({ isOpen: false, chapter: null })}
                onConfirm={handleDeleteChapterConfirm}
                itemName={deleteChapterModal.chapter?.title}
                itemType="chapter"
            />

            <DeleteConfirmationModal
                isOpen={deleteContentModal.isOpen}
                onClose={() => setDeleteContentModal({ isOpen: false, content: null })}
                onConfirm={handleDeleteContentConfirm}
                itemName={deleteContentModal.content?.title}
                itemType="content item"
            />

            <TransferModal
                isOpen={transferConfig.isOpen}
                onClose={(data) => {
                    if (data) handleTransferSubmit(data);
                    else setTransferConfig({ ...transferConfig, isOpen: false });
                }}
                operation={transferConfig.operation}
                item={transferConfig.item}
                itemType={transferConfig.itemType}
                currentCourseId={chapters.length > 0 ? chapters[0].course_id : null}
            />

            <SendNotificationModal
                isOpen={notificationModal.isOpen}
                onClose={() => setNotificationModal({ isOpen: false, content: null, chapter: null })}
                contentId={notificationModal.content?.id}
                contentName={notificationModal.content?.title || ''}
                chapterName={notificationModal.chapter?.name || ''}
                chapterId={notificationModal.chapter?.id}
                courseId={id}
                courseName={course?.title || ''}
                onSuccess={(data) => {
                    console.log('Notification dispatched:', data);
                }}
            />

            {/* AI Exam Generator Modal */}
            <AiExamGeneratorModal
                isOpen={showAiExamModal}
                onClose={() => setShowAiExamModal(false)}
                initialCourseId={id}
                initialChapterId={aiExamChapterId}
                onExamCreated={() => {
                    setShowAiExamModal(false);
                    if (id) fetchChapters(id);
                }}
            />
        </div>
    );
};

export default CourseChapters;
