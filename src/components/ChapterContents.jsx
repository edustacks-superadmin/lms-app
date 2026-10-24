import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useChapters } from '../context/ChapterContext';
import { useCourses } from '../context/CourseContext';
import { useExams } from '../context/ExamContext';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { ArrowLeft, Plus, Folder, FileText, Video, File, GripVertical, ArrowRight, Eye, ExternalLink, BarChart3, X, Search, Edit2, Trash2, Save } from 'lucide-react';
import PDFViewer from './PDFViewer';
import DeleteConfirmationModal from './DeleteConfirmationModal';
import IconPicker from './IconPicker';
import { supabase } from '../supabaseClient';

const ChapterContents = () => {
    const { id: courseId, chapterId } = useParams();
    const navigate = useNavigate();
    const { chapters, fetchChapters, addContent, updateContent, deleteContent, addChapter, updateChapter, deleteChapter } = useChapters();
    const { courses } = useCourses();
    const { exams } = useExams();

    const [course, setCourse] = useState(null);
    const [chapter, setChapter] = useState(null);
    const [parentChapter, setParentChapter] = useState(null);
    const [contents, setContents] = useState([]);
    const [loading, setLoading] = useState(true);

    // Edit Content Modal State
    const [editModal, setEditModal] = useState({ isOpen: false, content: null });
    const [editFormData, setEditFormData] = useState({
        title: '',
        description: '',
        free_preview: false,
        is_locked: false,
        allow_download: true
    });
    const [savingEdit, setSavingEdit] = useState(false);

    // Content Modal State
    const [contentModal, setContentModal] = useState({ isOpen: false, type: null });
    const [contentFormData, setContentFormData] = useState({ title: '', description: '', url: '', file: null, exam_ids: [] });
    const [examSearchQuery, setExamSearchQuery] = useState('');

    // Sub-Chapter Modal State
    const [subChapterModal, setSubChapterModal] = useState({ isOpen: false, subChapter: null });
    const [subChapterFormData, setSubChapterFormData] = useState({ title: '', description: '', image: '', imageFile: null });
    const [deleteSubChapterModal, setDeleteSubChapterModal] = useState({ isOpen: false, subChapter: null });
    const [showIconPicker, setShowIconPicker] = useState(false);

    const handleSubChapterIconSelect = (iconUrl) => {
        setSubChapterFormData(prev => ({
            ...prev,
            image: iconUrl,
            imageFile: null
        }));
        setShowIconPicker(false);
    };

    // PDF/Video Viewer State
    const [pdfViewerUrl, setPdfViewerUrl] = useState(null);
    const [videoViewerUrl, setVideoViewerUrl] = useState(null);

    // Delete Modal State
    const [deleteContentModal, setDeleteContentModal] = useState({ isOpen: false, content: null });

    // Add Content Dropdown State
    const [showAddDropdown, setShowAddDropdown] = useState(false);

    const [subChapters, setSubChapters] = useState([]);

    useEffect(() => {
        loadData();
    }, [courseId, chapterId, courses]);

    const loadData = async () => {
        if (courses.length > 0) {
            const courseData = courses.find(c => c.id == courseId);
            if (courseData) {
                setCourse(courseData);
            }
        }

        await fetchChapters(courseId);

        // Get chapter data
        const { data: chapterData, error } = await supabase
            .from('chapters')
            .select('*, chapter_contents(*,  exams(*))')
            .eq('id', chapterId)
            .single();

        if (!error && chapterData) {
            const normalizedChapter = {
                ...chapterData,
                title: chapterData.name || chapterData.title || '',
                name: chapterData.name || chapterData.title || '',
                image: chapterData.icon || chapterData.image || null,
                icon: chapterData.icon || chapterData.image || null,
            };
            setChapter(normalizedChapter);
            // Sort contents by order
            const sortedContents = (chapterData.chapter_contents || []).sort((a, b) => a.order - b.order);
            setContents(sortedContents);

            if (chapterData.parent_id) {
                const { data: parentData } = await supabase
                    .from('chapters')
                    .select('id, name')
                    .eq('id', chapterData.parent_id)
                    .single();
                setParentChapter(parentData);
            } else {
                setParentChapter(null);
            }
        }

        // Get sub-chapters
        const { data: subChaptersData, error: subError } = await supabase
            .from('chapters')
            .select('*')
            .eq('parent_id', chapterId)
            .order('order', { ascending: true });

        if (!subError && subChaptersData) {
            const normalizedSubs = subChaptersData.map(ch => ({
                ...ch,
                title: ch.name || ch.title || '',
                name: ch.name || ch.title || '',
                image: ch.icon || ch.image || null,
                icon: ch.icon || ch.image || null,
            }));
            setSubChapters(normalizedSubs);
        }

        setLoading(false);
    };

    const handleOpenAddSubChapterModal = () => {
        setSubChapterModal({ isOpen: true, subChapter: null });
        setSubChapterFormData({ title: '', description: '', image: '', imageFile: null });
        setShowAddDropdown(false);
    };

    const handleOpenEditSubChapterModal = (subChapter) => {
        setSubChapterModal({ isOpen: true, subChapter });
        setSubChapterFormData({
            title: subChapter.name || subChapter.title || '',
            description: subChapter.description || '',
            image: subChapter.image || subChapter.icon || '',
            imageFile: null
        });
    };

    const handleCloseSubChapterModal = () => {
        setSubChapterModal({ isOpen: false, subChapter: null });
        setSubChapterFormData({ title: '', description: '', image: '', imageFile: null });
    };

    const handleDeleteSubChapterClick = (subChapter) => {
        setDeleteSubChapterModal({ isOpen: true, subChapter });
    };

    const handleDeleteSubChapterConfirm = async () => {
        if (deleteSubChapterModal.subChapter) {
            const idToDelete = deleteSubChapterModal.subChapter.id;
            const isCurrentChapter = chapter && chapter.id === idToDelete;
            const parentId = chapter?.parent_id;

            await deleteChapter(idToDelete);
            setDeleteSubChapterModal({ isOpen: false, subChapter: null });

            if (isCurrentChapter && parentId) {
                navigate(`/courses/${courseId}/chapters/${parentId}/contents`);
            } else {
                await loadData();
            }
        }
    };

    const handleSubChapterSubmit = async (e) => {
        e.preventDefault();

        let imageUrl = subChapterFormData.image || null;

        if (subChapterFormData.imageFile) {
            try {
                const file = subChapterFormData.imageFile;
                const fileExt = file.name.split('.').pop();
                const fileName = `chapter-icon-${Math.random()}.${fileExt}`;
                const filePath = `${fileName}`;

                const { error: uploadError } = await supabase.storage
                    .from('chapter-content')
                    .upload(filePath, file);

                if (uploadError) throw uploadError;

                const { data: { publicUrl } } = supabase.storage
                    .from('chapter-content')
                    .getPublicUrl(filePath);

                imageUrl = publicUrl;
            } catch (error) {
                console.error('Error uploading image:', error);
                alert('Failed to upload image: ' + error.message);
                return;
            }
        }

        if (subChapterModal.subChapter) {
            // Edit existing sub-chapter
            await updateChapter(subChapterModal.subChapter.id, {
                title: subChapterFormData.title,
                image: imageUrl
            });
        } else {
            // Add new sub-chapter
            const newChapter = {
                course_id: courseId,
                title: subChapterFormData.title,
                parent_id: chapterId,
                order: subChapters.length,
                image: imageUrl
            };
            await addChapter(newChapter);
        }

        handleCloseSubChapterModal();
        await loadData();
    };

    const handleOpenContentModal = (type) => {
        setContentModal({ isOpen: true, type });
        setContentFormData({ title: '', description: '', url: '', file: null, exam_ids: [] });
        setShowAddDropdown(false);
    };

    const handleCloseContentModal = () => {
        setContentModal({ isOpen: false, type: null });
        setContentFormData({ title: '', description: '', url: '', file: null, exam_ids: [] });
        setExamSearchQuery('');
    };

    const handleContentSubmit = async (e) => {
        e.preventDefault();

        // For exam type, handle multiple exams
        if (contentModal.type === 'exam' && contentFormData.exam_ids && contentFormData.exam_ids.length > 0) {
            let successCount = 0;
            let failCount = 0;

            for (const examId of contentFormData.exam_ids) {
                const selectedExam = exams.find(exam => exam.id === examId);
                if (!selectedExam) continue;

                const contentToAdd = {
                    chapter_id: chapterId,
                    type: contentModal.type,
                    exam_id: examId,
                    title: selectedExam.title
                };

                // Add entry to course_exams junction table
                try {
                    await supabase
                        .from('course_exams')
                        .insert([{
                            course_id: courseId,
                            exam_id: examId
                        }]);
                } catch (err) {
                    console.error('Error linking exam to course:', err);
                }

                // Add content
                const result = await addContent(contentToAdd);
                if (result.success) {
                    successCount++;
                } else {
                    failCount++;
                }
            }

            if (failCount > 0) {
                alert(`Added ${successCount} exam(s), ${failCount} failed`);
            }
            handleCloseContentModal();
            loadData(); // Reload content
        } else {
            // For other content types (PDF, video, file)
            const contentToAdd = {
                chapter_id: chapterId,
                type: contentModal.type,
                ...contentFormData
            };

            const result = await addContent(contentToAdd);

            if (result.success) {
                handleCloseContentModal();
                loadData(); // Reload content
            } else {
                alert('Failed to add content: ' + result.error);
            }
        }
    };

    const handleDeleteContentClick = (content) => {
        setDeleteContentModal({ isOpen: true, content });
    };

    const handleDeleteContentConfirm = async () => {
        if (deleteContentModal.content) {
            await deleteContent(deleteContentModal.content.id, chapterId);
            loadData(); // Reload content
        }
    };

    const handleOpenEditModal = (content) => {
        setEditModal({ isOpen: true, content });
        setEditFormData({
            title: content.title || (content.exams?.title || ''),
            description: content.description || '',
            free_preview: !!content.free_preview,
            is_locked: !!content.is_locked,
            allow_download: content.allow_download !== undefined ? !!content.allow_download : true
        });
    };

    const handleCloseEditModal = () => {
        setEditModal({ isOpen: false, content: null });
        setEditFormData({
            title: '',
            description: '',
            free_preview: false,
            is_locked: false,
            allow_download: true
        });
    };

    const handleUpdateContentSubmit = async (e) => {
        e.preventDefault();
        if (!editModal.content) return;

        setSavingEdit(true);
        try {
            const updates = {
                title: editFormData.title.trim(),
                description: editFormData.description ? editFormData.description.trim() : null,
                free_preview: editFormData.free_preview,
                is_locked: editFormData.is_locked
            };

            const res = await updateContent(editModal.content.id, chapterId, updates);
            if (res.success) {
                setContents(prev => prev.map(c => c.id === editModal.content.id ? { ...c, ...res.data, ...updates } : c));
                handleCloseEditModal();
            } else {
                alert('Failed to update content: ' + res.error);
            }
        } catch (err) {
            console.error('Error updating content:', err);
            alert('Error: ' + err.message);
        } finally {
            setSavingEdit(false);
        }
    };

    const onSubChapterDragEnd = async (result) => {
        if (!result.destination) return;

        const items = Array.from(subChapters);
        const [reorderedItem] = items.splice(result.source.index, 1);
        items.splice(result.destination.index, 0, reorderedItem);

        setSubChapters(items);

        // Update orders in DB
        const updates = items.map((chapter, index) => ({
            id: chapter.id,
            order: index
        }));

        for (const update of updates) {
            await supabase.from('chapters').update({ order: update.order }).eq('id', update.id);
        }
    };

    const onContentDragEnd = async (result) => {
        if (!result.destination) return;

        const items = Array.from(contents);
        const [reorderedItem] = items.splice(result.source.index, 1);
        items.splice(result.destination.index, 0, reorderedItem);

        setContents(items);

        // Update orders in DB
        const updates = items.map((c, index) => ({
            id: c.id,
            order: index
        }));

        for (const update of updates) {
            await supabase.from('chapter_contents').update({ order: update.order }).eq('id', update.id);
        }
    };

    if (loading) return <div style={{ padding: '40px', textAlign: 'center' }}>Loading...</div>;
    if (!chapter) return <div style={{ padding: '40px', textAlign: 'center' }}>Chapter not found</div>;

    return (
        <div className="chapter-contents-container">
            {/* Breadcrumb */}
            <div style={{ marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', flexWrap: 'wrap' }}>
                <button
                    onClick={() => navigate('/courses')}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', padding: 0, color: '#666' }}
                >
                    <ArrowLeft size={18} />
                </button>
                <span style={{ color: '#666', cursor: 'pointer' }} onClick={() => navigate('/courses')}>Courses</span>
                <span style={{ color: '#ccc' }}>/</span>
                <span style={{ color: '#666', cursor: 'pointer' }} onClick={() => navigate(`/courses/${courseId}/chapters`)}>{course?.title}</span>
                <span style={{ color: '#ccc' }}>/</span>
                <span style={{ color: '#666', cursor: 'pointer' }} onClick={() => navigate(`/courses/${courseId}/chapters`)}>Chapters</span>
                {parentChapter && (
                    <>
                        <span style={{ color: '#ccc' }}>/</span>
                        <span style={{ color: '#666', cursor: 'pointer' }} onClick={() => navigate(`/courses/${courseId}/chapters/${parentChapter.id}/contents`)}>{parentChapter.name || parentChapter.title}</span>
                    </>
                )}
                <span style={{ color: '#ccc' }}>/</span>
                <span style={{ color: '#111', fontWeight: '600' }}>{chapter.name || chapter.title}</span>
            </div>

            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <h2 style={{ fontSize: '28px', fontWeight: '700', color: '#111', margin: 0 }}>{chapter.name || chapter.title}</h2>
                        {chapter.parent_id && (
                            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                <button
                                    type="button"
                                    onClick={() => handleOpenEditSubChapterModal(chapter)}
                                    style={{
                                        background: '#f3f4f6',
                                        border: '1px solid #e5e7eb',
                                        borderRadius: '6px',
                                        padding: '5px 10px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        fontSize: '12px',
                                        fontWeight: '500',
                                        color: '#374151',
                                        cursor: 'pointer'
                                    }}
                                    title="Edit this Sub-Chapter"
                                >
                                    <Edit2 size={13} /> Edit
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleDeleteSubChapterClick(chapter)}
                                    style={{
                                        background: '#fef2f2',
                                        border: '1px solid #fee2e2',
                                        borderRadius: '6px',
                                        padding: '5px 10px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        fontSize: '12px',
                                        fontWeight: '500',
                                        color: '#dc2626',
                                        cursor: 'pointer'
                                    }}
                                    title="Delete this Sub-Chapter"
                                >
                                    <Trash2 size={13} /> Delete
                                </button>
                            </div>
                        )}
                    </div>
                    {chapter.description && <p style={{ color: '#666', marginTop: '4px', fontSize: '14px' }}>{chapter.description}</p>}
                </div>
                <div style={{ position: 'relative' }}>
                    <button
                        className="btn"
                        onClick={() => setShowAddDropdown(!showAddDropdown)}
                        style={{
                            backgroundColor: '#00bfa5',
                            color: 'white',
                            border: 'none',
                            padding: '10px 20px',
                            borderRadius: '8px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            fontWeight: '500',
                            boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                            transition: 'all 0.2s',
                            cursor: 'pointer'
                        }}
                    >
                        <Plus size={20} /> Add Content
                    </button>
                    {showAddDropdown && (
                        <div style={{
                            position: 'absolute',
                            top: '100%',
                            right: 0,
                            marginTop: '8px',
                            backgroundColor: 'white',
                            borderRadius: '8px',
                            boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
                            border: '1px solid #eee',
                            width: '200px',
                            zIndex: 10,
                            overflow: 'hidden'
                        }}>
                            {contents.length === 0 && (
                                <button onClick={handleOpenAddSubChapterModal} style={dropdownItemStyle}>
                                    <Folder size={16} /> Add Sub-chapter
                                </button>
                            )}

                            {subChapters.length === 0 && (
                                <>
                                    <button onClick={() => handleOpenContentModal('pdf')} style={dropdownItemStyle}>
                                        <FileText size={16} /> Add PDF
                                    </button>
                                    <button onClick={() => handleOpenContentModal('video')} style={dropdownItemStyle}>
                                        <Video size={16} /> Add Video
                                    </button>
                                    <button onClick={() => handleOpenContentModal('file')} style={dropdownItemStyle}>
                                        <File size={16} /> Add File
                                    </button>
                                    <button onClick={() => handleOpenContentModal('exam')} style={dropdownItemStyle}>
                                        <FileText size={16} /> Add Exam
                                    </button>
                                </>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Sub-Chapters List */}
            {subChapters.length > 0 && (
                <div style={{ marginBottom: '24px' }}>
                    <h3 style={{ fontSize: '16px', fontWeight: '600', color: '#6b7280', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Sub-Chapters</h3>
                    <DragDropContext onDragEnd={onSubChapterDragEnd}>
                        <Droppable droppableId="sub-chapters">
                            {(provided) => (
                                <div
                                    {...provided.droppableProps}
                                    ref={provided.innerRef}
                                    style={{ display: 'flex', flexDirection: 'column', border: '1px solid #e5e7eb', borderRadius: '12px', overflow: 'hidden', backgroundColor: 'white' }}
                                >
                                    {subChapters.map((subChapter, index) => (
                                        <Draggable key={subChapter.id} draggableId={subChapter.id.toString()} index={index}>
                                            {(provided, snapshot) => (
                                                <div
                                                    ref={provided.innerRef}
                                                    {...provided.draggableProps}
                                                    style={{
                                                        ...provided.draggableProps.style,
                                                        padding: '16px 20px',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'space-between',
                                                        cursor: 'pointer',
                                                        borderBottom: index === subChapters.length - 1 ? 'none' : '1px solid #e5e7eb',
                                                        transition: 'background-color 0.2s',
                                                        backgroundColor: snapshot.isDragging ? '#f9fafb' : 'white'
                                                    }}
                                                    onClick={() => navigate(`/courses/${courseId}/chapters/${subChapter.id}/contents`)}
                                                >
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                                                        {/* Drag Handle */}
                                                        <div {...provided.dragHandleProps} style={{ color: '#ccc', cursor: 'grab', display: 'flex', alignItems: 'center' }} onClick={(e) => e.stopPropagation()}>
                                                            <GripVertical size={20} />
                                                        </div>

                                                        <div style={{
                                                            width: '40px', height: '40px', borderRadius: '50%',
                                                            backgroundColor: '#e0f2fe', color: '#0284c7',
                                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                            overflow: 'hidden', position: 'relative'
                                                        }}>
                                                            {subChapter.image || subChapter.icon ? (
                                                                <img src={subChapter.image || subChapter.icon} alt={subChapter.name || subChapter.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                            ) : (
                                                                <Folder size={20} />
                                                            )}
                                                        </div>
                                                        <div>
                                                            <h4 style={{ fontSize: '16px', fontWeight: '600', color: '#1f2937', margin: 0 }}>{subChapter.name || subChapter.title}</h4>
                                                            <span style={{ fontSize: '12px', color: '#6b7280' }}>
                                                                {subChapter.description || ''}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleOpenEditSubChapterModal(subChapter);
                                                            }}
                                                            style={{
                                                                background: 'none',
                                                                border: 'none',
                                                                color: '#6b7280',
                                                                cursor: 'pointer',
                                                                padding: '6px',
                                                                borderRadius: '6px',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                transition: 'all 0.2s'
                                                            }}
                                                            title="Edit Sub-Chapter"
                                                            onMouseEnter={(e) => { e.currentTarget.style.color = '#00bfa5'; e.currentTarget.style.backgroundColor = '#f0fdf4'; }}
                                                            onMouseLeave={(e) => { e.currentTarget.style.color = '#6b7280'; e.currentTarget.style.backgroundColor = 'transparent'; }}
                                                        >
                                                            <Edit2 size={16} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleDeleteSubChapterClick(subChapter);
                                                            }}
                                                            style={{
                                                                background: 'none',
                                                                border: 'none',
                                                                color: '#6b7280',
                                                                cursor: 'pointer',
                                                                padding: '6px',
                                                                borderRadius: '6px',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                transition: 'all 0.2s'
                                                            }}
                                                            title="Delete Sub-Chapter"
                                                            onMouseEnter={(e) => { e.currentTarget.style.color = '#ef4444'; e.currentTarget.style.backgroundColor = '#fef2f2'; }}
                                                            onMouseLeave={(e) => { e.currentTarget.style.color = '#6b7280'; e.currentTarget.style.backgroundColor = 'transparent'; }}
                                                        >
                                                            <Trash2 size={16} />
                                                        </button>
                                                        <ArrowRight size={18} color="#9ca3af" />
                                                    </div>
                                                </div>
                                            )}
                                        </Draggable>
                                    ))}
                                    {provided.placeholder}
                                </div>
                            )}
                        </Droppable>
                    </DragDropContext>
                </div>
            )}

            {/* Content List */}
            {contents.length === 0 && subChapters.length === 0 ? (
                <div style={{
                    padding: '60px',
                    textAlign: 'center',
                    color: '#666',
                    background: '#f8f9fa',
                    borderRadius: '12px',
                    border: '2px dashed #e9ecef'
                }}>
                    <div style={{ marginBottom: '16px', color: '#ccc' }}>
                        <File size={48} />
                    </div>
                    <h3 style={{ fontSize: '18px', fontWeight: '600', color: '#333', marginBottom: '8px' }}>No content yet</h3>
                    <p style={{ fontSize: '14px', color: '#888', marginBottom: '24px' }}>Add sub-chapters, videos, PDFs, files, or exams to this chapter.</p>
                    <button
                        onClick={() => setShowAddDropdown(!showAddDropdown)}
                        style={{
                            color: '#00bfa5',
                            background: 'none',
                            border: '1px solid #00bfa5',
                            padding: '8px 16px',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontWeight: '500'
                        }}
                    >
                        Add Content
                    </button>
                </div>
            ) : (
                <>
                    {contents.length > 0 && (
                        <div>
                            <h3 style={{ fontSize: '16px', fontWeight: '600', color: '#6b7280', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Contents</h3>
                            <DragDropContext onDragEnd={onContentDragEnd}>
                                <Droppable droppableId="chapter-contents">
                                    {(provided) => (
                                        <div
                                            {...provided.droppableProps}
                                            ref={provided.innerRef}
                                            style={{ display: 'flex', flexDirection: 'column', gap: '0', border: '1px solid #e5e7eb', borderRadius: '12px', overflow: 'hidden' }}
                                        >
                                            {contents.map((content, index) => (
                                                <Draggable key={content.id.toString()} draggableId={content.id.toString()} index={index}>
                                                    {(provided, snapshot) => (
                                                        <div
                                                            ref={provided.innerRef}
                                                            {...provided.draggableProps}
                                                            style={{
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                padding: '18px 20px',
                                                                borderTop: index === 0 ? 'none' : '1px solid var(--border-color)',
                                                                background: snapshot.isDragging ? '#f8fafc' : 'white',
                                                                boxShadow: snapshot.isDragging ? '0 10px 25px rgba(0,0,0,0.1)' : 'none',
                                                                gap: '16px',
                                                                ...provided.draggableProps.style
                                                            }}
                                                        >
                                                            {/* Drag Handle */}
                                                            <div
                                                                {...provided.dragHandleProps}
                                                                style={{
                                                                    cursor: 'grab',
                                                                    color: '#94a3b8',
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    padding: '4px',
                                                                    marginRight: '-4px'
                                                                }}
                                                                title="Click and drag to reorder"
                                                            >
                                                                <GripVertical size={20} />
                                                            </div>

                                                            {/* Content Icon */}
                                                            <div style={{
                                                                width: '48px',
                                                                height: '48px',
                                                                borderRadius: '8px',
                                                                background: content.type === 'exam' ? '#e3f2fd' : content.type === 'video' ? '#fce4ec' : '#f0f0f0',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                color: content.type === 'exam' ? '#1976d2' : content.type === 'video' ? '#c2185b' : '#666',
                                                                flexShrink: 0
                                                            }}>
                                                                {content.type === 'pdf' && <FileText size={24} />}
                                                                {content.type === 'video' && <Video size={24} />}
                                                                {content.type === 'file' && <File size={24} />}
                                                                {content.type === 'exam' && <FileText size={24} />}
                                                            </div>

                                                            {/* Content Info */}
                                                            <div style={{ flex: 1 }}>
                                                                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                                                                    <div>
                                                                        <h4 style={{ fontSize: '16px', fontWeight: '500', color: '#111', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                                                                            {content.type === 'exam' && content.exams ? content.exams.title : content.title}
                                                                            {content.type === 'exam' && <span style={{ fontSize: '11px', color: '#1976d2', fontWeight: 'bold', backgroundColor: '#e3f2fd', padding: '2px 8px', borderRadius: '4px' }}>EXAM</span>}
                                                                            {content.free_preview && (
                                                                                <span style={{ fontSize: '11px', color: '#15803d', fontWeight: 'bold', backgroundColor: '#dcfce7', padding: '2px 8px', borderRadius: '4px' }}>
                                                                                    FREE PREVIEW
                                                                                </span>
                                                                            )}
                                                                        </h4>
                                                                        {content.description && <p style={{ fontSize: '14px', color: '#666', margin: 0 }}>{content.description}</p>}
                                                                    </div>
                                                                </div>

                                                                {/* Actions */}
                                                                <div style={{ display: 'flex', gap: '12px', fontSize: '13px', color: 'var(--primary-color)', marginTop: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                                                                    {(content.url || content.content_url || content.type === 'exam') && (
                                                                        <>
                                                                            <span
                                                                                style={{ cursor: 'pointer', textDecoration: 'underline', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                                                                onClick={() => {
                                                                                    const viewUrl = content.url || content.content_url;
                                                                                    if (content.type === 'pdf') {
                                                                                        setPdfViewerUrl(viewUrl);
                                                                                    } else if (content.type === 'video') {
                                                                                        setVideoViewerUrl(viewUrl);
                                                                                    } else if (content.type === 'exam') {
                                                                                        navigate(`/student/exam/${content.exam_id || viewUrl}/take`);
                                                                                    } else {
                                                                                        window.open(viewUrl, '_blank');
                                                                                    }
                                                                                }}
                                                                            >
                                                                                {content.type === 'pdf' ? <Eye size={14} /> : content.type === 'exam' ? <ArrowRight size={14} /> : <ExternalLink size={14} />}
                                                                                {content.type === 'exam' ? 'Take Exam' : 'View'}
                                                                            </span>
                                                                            <span>•</span>
                                                                        </>
                                                                    )}
                                                                    <span
                                                                        style={{ cursor: 'pointer', textDecoration: 'underline', color: '#0284c7', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                                                        onClick={() => handleOpenEditModal(content)}
                                                                    >
                                                                        Update
                                                                    </span>
                                                                    <span>•</span>
                                                                    {(content.type === 'video' || content.type === 'exam') && (
                                                                        <>
                                                                            <span
                                                                                style={{ cursor: 'pointer', textDecoration: 'underline', display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#8b5cf6' }}
                                                                                onClick={() => {
                                                                                    if (content.type === 'video') {
                                                                                        navigate(`/courses/${courseId}/content/${content.id}/statistics`);
                                                                                    } else if (content.type === 'exam') {
                                                                                        navigate(`/exams/${content.exam_id || content.url || content.content_url}/statistics`);
                                                                                    }
                                                                                }}
                                                                            >
                                                                                <BarChart3 size={14} />
                                                                                Statistics
                                                                            </span>
                                                                            <span>•</span>
                                                                        </>
                                                                    )}
                                                                    <span
                                                                        style={{ cursor: 'pointer', textDecoration: 'underline', color: '#d32f2f', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                                                        onClick={() => handleDeleteContentClick(content)}
                                                                    >
                                                                        <X size={14} />
                                                                        Delete
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    )}
                                                </Draggable>
                                            ))}
                                            {provided.placeholder}
                                        </div>
                                    )}
                                </Droppable>
                            </DragDropContext>
                        </div>
                    )}
                </>
            )}

            {/* Update Content / Attachment Modal */}
            {editModal.isOpen && editModal.content && (
                <div style={modalOverlayStyle} onClick={handleCloseEditModal}>
                    <div style={{ ...modalContentStyle, width: '560px', maxWidth: '92%' }} onClick={(e) => e.stopPropagation()}>
                        <div style={modalHeaderStyle}>
                            <h3 style={{ margin: 0, fontSize: '20px', fontWeight: '700', color: '#111' }}>
                                Update {editModal.content.type === 'pdf' ? 'Attachment' : editModal.content.type === 'video' ? 'Video' : editModal.content.type === 'exam' ? 'Exam' : 'Content'}
                            </h3>
                            <button onClick={handleCloseEditModal} style={closeButtonStyle}>
                                <X size={22} />
                            </button>
                        </div>
                        <form onSubmit={handleUpdateContentSubmit} style={{ padding: '24px' }}>
                            {/* Attachment Info Preview */}
                            <div style={{
                                backgroundColor: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                borderRadius: '8px',
                                padding: '12px 16px',
                                marginBottom: '20px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '12px'
                            }}>
                                <div style={{
                                    width: '38px',
                                    height: '38px',
                                    borderRadius: '6px',
                                    backgroundColor: editModal.content.type === 'exam' ? '#e3f2fd' : editModal.content.type === 'video' ? '#fce4ec' : '#fee2e2',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: editModal.content.type === 'exam' ? '#1976d2' : editModal.content.type === 'video' ? '#c2185b' : '#dc2626',
                                    flexShrink: 0
                                }}>
                                    {editModal.content.type === 'pdf' ? <FileText size={20} /> : editModal.content.type === 'video' ? <Video size={20} /> : <File size={20} />}
                                </div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: '13px', fontWeight: '600', color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {editModal.content.url ? editModal.content.url.split('/').pop().split('?')[0] : (editModal.content.title || 'Attachment')}
                                    </div>
                                    <div style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', fontWeight: '600', marginTop: '2px' }}>
                                        {editModal.content.type || 'File'}
                                    </div>
                                </div>
                            </div>

                            {/* Title Field */}
                            <div style={{ marginBottom: '20px' }}>
                                <label style={labelStyle}>
                                    Title <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={editFormData.title}
                                    onChange={(e) => setEditFormData({ ...editFormData, title: e.target.value })}
                                    placeholder="Enter title"
                                    style={inputStyle}
                                />
                            </div>

                            {/* Description Field */}
                            <div style={{ marginBottom: '20px' }}>
                                <label style={labelStyle}>Description</label>
                                <textarea
                                    value={editFormData.description}
                                    onChange={(e) => setEditFormData({ ...editFormData, description: e.target.value })}
                                    placeholder="Brief description (optional)..."
                                    rows={3}
                                    style={textareaStyle}
                                />
                            </div>

                            {/* Checkbox Options */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '24px' }}>
                                {/* Allow free preview */}
                                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', cursor: 'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={editFormData.free_preview}
                                        onChange={(e) => setEditFormData({ ...editFormData, free_preview: e.target.checked })}
                                        style={{ width: '18px', height: '18px', marginTop: '2px', cursor: 'pointer', accentColor: '#00bfa5' }}
                                    />
                                    <div>
                                        <div style={{ fontSize: '14px', fontWeight: '600', color: '#1e293b' }}>
                                            Allow free preview
                                        </div>
                                        <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px', lineHeight: '1.4' }}>
                                            If enabled this content can be previewed before purchasing the course.
                                        </div>
                                    </div>
                                </label>

                                {/* Bypass progressive lock */}
                                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', cursor: 'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={!editFormData.is_locked}
                                        onChange={(e) => setEditFormData({ ...editFormData, is_locked: !e.target.checked })}
                                        style={{ width: '18px', height: '18px', marginTop: '2px', cursor: 'pointer', accentColor: '#00bfa5' }}
                                    />
                                    <div>
                                        <div style={{ fontSize: '14px', fontWeight: '600', color: '#1e293b' }}>
                                            Bypass progressive lock
                                        </div>
                                        <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px', lineHeight: '1.4' }}>
                                            Enabling this will allow user access to the next content irrespective of the progressive lock setting on the course.
                                        </div>
                                    </div>
                                </label>

                                {/* Allow download for documents / pdfs */}
                                {(editModal.content.type === 'pdf' || editModal.content.type === 'file' || editModal.content.type === 'notes') && (
                                    <label style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', cursor: 'pointer' }}>
                                        <input
                                            type="checkbox"
                                            checked={editFormData.allow_download}
                                            onChange={(e) => setEditFormData({ ...editFormData, allow_download: e.target.checked })}
                                            style={{ width: '18px', height: '18px', marginTop: '2px', cursor: 'pointer', accentColor: '#00bfa5' }}
                                        />
                                        <div>
                                            <div style={{ fontSize: '14px', fontWeight: '600', color: '#1e293b' }}>
                                                Allow download
                                            </div>
                                            <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px', lineHeight: '1.4' }}>
                                                If enabled, users can download this PDF/file.
                                            </div>
                                        </div>
                                    </label>
                                )}
                            </div>

                            {/* Modal Footer Buttons */}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', borderTop: '1px solid #e5e7eb', paddingTop: '16px' }}>
                                <button
                                    type="button"
                                    onClick={handleCloseEditModal}
                                    style={cancelButtonStyle}
                                    disabled={savingEdit}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingEdit}
                                    style={{
                                        ...saveButtonStyle,
                                        backgroundColor: '#00bfa5',
                                        opacity: savingEdit ? 0.7 : 1,
                                        cursor: savingEdit ? 'not-allowed' : 'pointer'
                                    }}
                                >
                                    {savingEdit ? 'Updating...' : 'Submit'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Content Modal */}
            {contentModal.isOpen && contentModal.type && (
                <div style={modalOverlayStyle}>
                    <div style={{ ...modalContentStyle, width: contentModal.type === 'exam' ? '600px' : '500px' }}>
                        <div style={modalHeaderStyle}>
                            <h3 style={{ margin: 0, fontSize: '22px', fontWeight: '700', color: '#111' }}>
                                Add {contentModal.type === 'pdf' ? 'PDF' : contentModal.type === 'video' ? 'Video' : contentModal.type === 'exam' ? 'Exams' : 'File'}
                            </h3>
                            <button onClick={handleCloseContentModal} style={closeButtonStyle}>
                                <X size={24} />
                            </button>
                        </div>
                        <form onSubmit={handleContentSubmit} style={{ padding: '24px' }}>
                            {contentModal.type === 'exam' ? (
                                <div style={{ marginBottom: '24px' }}>
                                    <label style={labelStyle}>Select Exams</label>
                                    <div style={{ marginBottom: '12px', position: 'relative' }}>
                                        <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#999' }} />
                                        <input
                                            type="text"
                                            placeholder="Search exams..."
                                            value={examSearchQuery}
                                            onChange={(e) => setExamSearchQuery(e.target.value)}
                                            style={{ ...inputStyle, paddingLeft: '40px', fontSize: '14px' }}
                                        />
                                    </div>
                                    {exams.length > 0 && (
                                        <div style={{ marginBottom: '12px', display: 'flex', gap: '8px' }}>
                                            <button type="button" onClick={() => {
                                                const filteredExams = exams.filter(exam => exam.title.toLowerCase().includes(examSearchQuery.toLowerCase()));
                                                setContentFormData({ ...contentFormData, exam_ids: filteredExams.map(e => e.id) });
                                            }} style={{ padding: '6px 12px', fontSize: '12px', border: '1px solid #00bfa5', background: 'white', color: '#00bfa5', borderRadius: '6px', cursor: 'pointer', fontWeight: '500' }}>
                                                Select All
                                            </button>
                                            <button type="button" onClick={() => setContentFormData({ ...contentFormData, exam_ids: [] })} style={{ padding: '6px 12px', fontSize: '12px', border: '1px solid #ccc', background: 'white', color: '#666', borderRadius: '6px', cursor: 'pointer', fontWeight: '500' }}>
                                                Clear All
                                            </button>
                                        </div>
                                    )}
                                    <div style={{ maxHeight: '320px', overflowY: 'auto', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '8px', backgroundColor: '#fafafa' }}>
                                        {exams.length === 0 ? (
                                            <p style={{ color: '#888', fontSize: '14px', textAlign: 'center', padding: '20px' }}>No exams available. Create an exam first.</p>
                                        ) : (
                                            exams.filter(exam => exam.title.toLowerCase().includes(examSearchQuery.toLowerCase())).map(exam => (
                                                <label key={exam.id} style={{ display: 'flex', alignItems: 'center', padding: '12px', cursor: 'pointer', borderRadius: '6px', transition: 'all 0.2s', marginBottom: '4px', backgroundColor: contentFormData.exam_ids.includes(exam.id) ? '#e8f5f3' : 'transparent', border: contentFormData.exam_ids.includes(exam.id) ? '1px solid #00bfa5' : '1px solid transparent' }}>
                                                    <input type="checkbox" checked={contentFormData.exam_ids.includes(exam.id)} onChange={(e) => {
                                                        const newExamIds = e.target.checked ? [...contentFormData.exam_ids, exam.id] : contentFormData.exam_ids.filter(id => id !== exam.id);
                                                        setContentFormData({ ...contentFormData, exam_ids: newExamIds });
                                                    }} style={{ marginRight: '12px', width: '18px', height: '18px', cursor: 'pointer', accentColor: '#00bfa5' }} />
                                                    <span style={{ fontSize: '14px', color: '#333', fontWeight: contentFormData.exam_ids.includes(exam.id) ? '500' : '400' }}>{exam.title}</span>
                                                </label>
                                            ))
                                        )}
                                    </div>
                                    <p style={{ fontSize: '12px', color: '#888', marginTop: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <span>Select one or more exams to add to this chapter.</span>
                                        <span style={{ fontWeight: '600', color: '#00bfa5' }}>{contentFormData.exam_ids.length} selected</span>
                                    </p>
                                </div>
                            ) : (
                                <>
                                    <div style={{ marginBottom: '20px' }}>
                                        <label style={labelStyle}>Title</label>
                                        <input type="text" value={contentFormData.title} onChange={(e) => setContentFormData({ ...contentFormData, title: e.target.value })} required placeholder={contentModal.type === 'video' ? "e.g. Introduction Video" : contentModal.type === 'pdf' ? "e.g. Course Syllabus" : "e.g. Document Title"} style={inputStyle} />
                                    </div>
                                    <div style={{ marginBottom: '20px' }}>
                                        <label style={labelStyle}>Description (Optional)</label>
                                        <textarea value={contentFormData.description} onChange={(e) => setContentFormData({ ...contentFormData, description: e.target.value })} placeholder="Brief description..." rows={3} style={textareaStyle} />
                                    </div>
                                    <div style={{ marginBottom: '32px' }}>
                                        <label style={labelStyle}>{contentModal.type === 'video' ? 'Video URL' : contentModal.type === 'pdf' ? 'PDF File' : 'File'}</label>
                                        {contentModal.type === 'pdf' || contentModal.type === 'file' ? (
                                            <input
                                                type="file"
                                                onChange={(e) => {
                                                    const file = e.target.files[0];
                                                    if (file) {
                                                        const cleanName = file.name.replace(/\.[^/.]+$/, '');
                                                        setContentFormData(prev => ({
                                                            ...prev,
                                                            file,
                                                            title: (!prev.title || prev.title.trim() === '' || prev.title === prev.autoFilledTitle) ? cleanName : prev.title,
                                                            autoFilledTitle: cleanName
                                                        }));
                                                    }
                                                }}
                                                accept={contentModal.type === 'pdf' ? '.pdf' : '*'}
                                                style={inputStyle}
                                                required
                                            />
                                        ) : (
                                            <input type="url" value={contentFormData.url} onChange={(e) => setContentFormData({ ...contentFormData, url: e.target.value })} placeholder="https://..." style={inputStyle} required />
                                        )}
                                    </div>
                                </>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                                <button type="button" onClick={handleCloseContentModal} style={cancelButtonStyle}>Cancel</button>
                                <button type="submit" style={saveButtonStyle}><Plus size={18} /> Add {contentModal.type === 'exam' ? 'Exams' : 'Content'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {pdfViewerUrl && (<PDFViewer url={pdfViewerUrl} onClose={() => setPdfViewerUrl(null)} />)}

            {videoViewerUrl && (
                <div style={modalOverlayStyle} onClick={() => setVideoViewerUrl(null)}>
                    <div style={{ ...modalContentStyle, width: '80%', maxWidth: '900px' }} onClick={(e) => e.stopPropagation()}>
                        <div style={modalHeaderStyle}>
                            <h3 style={{ margin: 0, fontSize: '22px', fontWeight: '700', color: '#111' }}>Video Viewer</h3>
                            <button onClick={() => setVideoViewerUrl(null)} style={closeButtonStyle}><X size={24} /></button>
                        </div>
                        <div style={{ padding: '20px' }}>
                            <video src={videoViewerUrl} controls style={{ width: '100%', borderRadius: '8px' }} />
                        </div>
                    </div>
                </div>
            )}

            <DeleteConfirmationModal isOpen={deleteContentModal.isOpen} itemName={deleteContentModal.content?.title || 'this content'} onConfirm={() => { handleDeleteContentConfirm(); setDeleteContentModal({ isOpen: false, content: null }); }} onCancel={() => setDeleteContentModal({ isOpen: false, content: null })} />

            <DeleteConfirmationModal
                isOpen={deleteSubChapterModal.isOpen}
                itemName={deleteSubChapterModal.subChapter?.name || deleteSubChapterModal.subChapter?.title || 'this sub-chapter'}
                onConfirm={handleDeleteSubChapterConfirm}
                onCancel={() => setDeleteSubChapterModal({ isOpen: false, subChapter: null })}
            />

            {/* Sub-Chapter Modal */}
            {subChapterModal.isOpen && (
                <div style={modalOverlayStyle}>
                    <div style={modalContentStyle}>
                        <div style={modalHeaderStyle}>
                            <h3 style={{ margin: 0, fontSize: '22px', fontWeight: '700', color: '#111' }}>
                                {subChapterModal.subChapter ? 'Edit Sub-Chapter' : 'Add Sub-Chapter'}
                            </h3>
                            <button onClick={handleCloseSubChapterModal} style={closeButtonStyle}>
                                <X size={24} />
                            </button>
                        </div>
                        <form onSubmit={handleSubChapterSubmit} style={{ padding: '24px' }}>
                            <div style={{ marginBottom: '20px' }}>
                                <label style={labelStyle}>Title</label>
                                <input
                                    type="text"
                                    value={subChapterFormData.title}
                                    onChange={(e) => setSubChapterFormData({ ...subChapterFormData, title: e.target.value })}
                                    required
                                    placeholder="e.g. Topic 1"
                                    style={inputStyle}
                                />
                            </div>
                            <div style={{ marginBottom: '20px' }}>
                                <label style={labelStyle}>Sub-Chapter Icon</label>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '10px' }}>
                                    <div
                                        onClick={() => setShowIconPicker(true)}
                                        style={{
                                            width: '46px',
                                            height: '46px',
                                            borderRadius: '8px',
                                            border: '1px solid #0088cc',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            overflow: 'hidden',
                                            backgroundColor: subChapterFormData.image ? 'transparent' : '#f0f0f0',
                                            cursor: 'pointer',
                                            boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
                                            flexShrink: 0
                                        }}
                                        title="Click to choose from icon library"
                                    >
                                        {subChapterFormData.image ? (
                                            <img src={subChapterFormData.image} alt="Sub-Chapter Icon" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                                        ) : (
                                            <Folder size={22} color="#0088cc" />
                                        )}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setShowIconPicker(true)}
                                        style={{
                                            padding: '6px 14px',
                                            border: '1px solid #0088cc',
                                            background: '#f0f9ff',
                                            color: '#0088cc',
                                            borderRadius: '6px',
                                            cursor: 'pointer',
                                            fontSize: '13px',
                                            fontWeight: '500'
                                        }}
                                    >
                                        Choose from Icon Library
                                    </button>
                                    {subChapterFormData.image && (
                                        <button
                                            type="button"
                                            onClick={() => setSubChapterFormData(prev => ({ ...prev, image: '', imageFile: null }))}
                                            style={{
                                                padding: '6px 10px',
                                                border: '1px solid #e2e8f0',
                                                background: '#fff',
                                                color: '#ef4444',
                                                borderRadius: '6px',
                                                cursor: 'pointer',
                                                fontSize: '13px'
                                            }}
                                        >
                                            Remove
                                        </button>
                                    )}
                                </div>
                                <div style={{ fontSize: '11px', color: '#888', marginBottom: '6px' }}>Or upload from your computer:</div>
                                <input
                                    type="file"
                                    onChange={(e) => {
                                        const file = e.target.files[0];
                                        if (file) {
                                            const url = URL.createObjectURL(file);
                                            setSubChapterFormData(prev => ({ ...prev, image: url, imageFile: file }));
                                        }
                                    }}
                                    accept="image/*"
                                    style={inputStyle}
                                />
                            </div>
                            <div style={{ marginBottom: '32px' }}>
                                <label style={labelStyle}>Description (Optional)</label>
                                <textarea
                                    value={subChapterFormData.description}
                                    onChange={(e) => setSubChapterFormData({ ...subChapterFormData, description: e.target.value })}
                                    placeholder="Brief description..."
                                    rows={3}
                                    style={textareaStyle}
                                />
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                                <button type="button" onClick={handleCloseSubChapterModal} style={cancelButtonStyle}>Cancel</button>
                                <button type="submit" style={saveButtonStyle}>
                                    {subChapterModal.subChapter ? <Save size={18} /> : <Plus size={18} />}
                                    {subChapterModal.subChapter ? 'Save Changes' : 'Add Sub-Chapter'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Sub-Chapter Icon Picker Modal */}
            <IconPicker
                isOpen={showIconPicker}
                onClose={() => setShowIconPicker(false)}
                onSelect={handleSubChapterIconSelect}
                currentIcon={subChapterFormData.image}
                title="Select Sub-chapter Icon"
            />
        </div>
    );
};

const dropdownItemStyle = { width: '100%', padding: '12px 16px', background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', fontSize: '14px', color: '#333', display: 'flex', alignItems: 'center', gap: '12px', transition: 'background 0.2s' };
const modalOverlayStyle = { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 };
const modalContentStyle = { backgroundColor: 'white', borderRadius: '12px', boxShadow: '0 10px 40px rgba(0,0,0,0.2)', width: '500px', maxHeight: '90vh', overflow: 'auto' };
const modalHeaderStyle = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '24px', borderBottom: '1px solid #e0e0e0' };
const closeButtonStyle = { background: 'none', border: 'none', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#666', transition: 'color 0.2s' };
const labelStyle = { display: 'block', marginBottom: '8px', fontWeight: '500', fontSize: '14px', color: '#333' };
const inputStyle = { width: '100%', padding: '10px', border: '1px solid #e0e0e0', borderRadius: '6px', fontSize: '14px', outline: 'none', transition: 'border-color 0.2s' };
const textareaStyle = { width: '100%', padding: '10px', border: '1px solid #e0e0e0', borderRadius: '6px', fontSize: '14px', outline: 'none', resize: 'vertical', fontFamily: 'inherit' };
const saveButtonStyle = { backgroundColor: '#00bfa5', color: 'white', border: 'none', padding: '10px 20px', borderRadius: '8px', fontWeight: '500', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', transition: 'all 0.2s' };
const cancelButtonStyle = { backgroundColor: '#f5f5f5', color: '#666', border: 'none', padding: '10px 20px', borderRadius: '8px', fontWeight: '500', cursor: 'pointer', transition: 'all 0.2s' };

export default ChapterContents;
