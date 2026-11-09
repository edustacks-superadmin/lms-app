'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { X, Search, BookOpen, Check, Loader2, Tag as TagIcon } from 'lucide-react';
import { getCoursesForTagAction, updateCoursesForTagAction } from '../app/actions/tag';

const AssignCoursesToTagModal = ({ isOpen, tag, onClose, onSuccess }) => {
    const [courses, setCourses] = useState([]);
    const [selectedCourseIds, setSelectedCourseIds] = useState(new Set());
    const [searchQuery, setSearchQuery] = useState('');
    const [filterTab, setFilterTab] = useState('all'); // 'all' | 'tagged' | 'untagged'
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');

    useEffect(() => {
        if (isOpen && tag?.id) {
            setSearchQuery('');
            setFilterTab('all');
            setErrorMessage('');
            loadCourses();
        }
    }, [isOpen, tag?.id]);

    const loadCourses = async () => {
        setLoading(true);
        setErrorMessage('');
        try {
            const res = await getCoursesForTagAction(tag.id);
            if (res.success) {
                setCourses(res.courses || []);
                const initialSelected = new Set(
                    (res.courses || []).filter(c => c.isTagged).map(c => c.id)
                );
                setSelectedCourseIds(initialSelected);
            } else {
                setErrorMessage(res.error || 'Failed to load courses');
            }
        } catch (err) {
            console.error('Error loading courses for tag:', err);
            setErrorMessage(err.message || 'Error loading courses');
        } finally {
            setLoading(false);
        }
    };

    const handleToggleCourse = (courseId) => {
        setSelectedCourseIds(prev => {
            const next = new Set(prev);
            if (next.has(courseId)) {
                next.delete(courseId);
            } else {
                next.add(courseId);
            }
            return next;
        });
    };

    const filteredCourses = useMemo(() => {
        return courses.filter(course => {
            const matchesSearch = (course.title || '').toLowerCase().includes(searchQuery.toLowerCase());
            if (!matchesSearch) return false;

            const isSelected = selectedCourseIds.has(course.id);
            if (filterTab === 'tagged') return isSelected;
            if (filterTab === 'untagged') return !isSelected;
            return true;
        });
    }, [courses, searchQuery, filterTab, selectedCourseIds]);

    const handleSelectAllVisible = () => {
        setSelectedCourseIds(prev => {
            const next = new Set(prev);
            const allVisibleSelected = filteredCourses.every(c => next.has(c.id));
            if (allVisibleSelected) {
                filteredCourses.forEach(c => next.delete(c.id));
            } else {
                filteredCourses.forEach(c => next.add(c.id));
            }
            return next;
        });
    };

    const handleSave = async () => {
        setSaving(true);
        setErrorMessage('');
        try {
            const res = await updateCoursesForTagAction(tag.id, Array.from(selectedCourseIds));
            if (res.success) {
                if (onSuccess) onSuccess();
                onClose();
            } else {
                setErrorMessage(res.error || 'Failed to update tag courses');
            }
        } catch (err) {
            console.error('Error saving tag courses:', err);
            setErrorMessage(err.message || 'Error saving courses');
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen || !tag) return null;

    const allVisibleSelected = filteredCourses.length > 0 && filteredCourses.every(c => selectedCourseIds.has(c.id));

    return (
        <div className="fixed inset-0 bg-black/50 z-[2000] flex items-center justify-center backdrop-blur-sm p-4 animate-in fade-in duration-150">
            <div className="bg-white rounded-2xl shadow-2xl p-6 w-[640px] max-h-[88vh] flex flex-col w-[95%] sm:w-[640px] animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="flex justify-between items-start pb-4 border-b border-slate-100 mb-4">
                    <div className="space-y-1">
                        <div className="flex items-center gap-2">
                            <h3 className="m-0 text-lg font-bold text-slate-900">Assign Courses to Tag</h3>
                            <span
                                className="px-2.5 py-0.5 rounded-lg text-xs font-bold leading-none inline-flex items-center gap-1.5 shadow-sm"
                                style={{
                                    backgroundColor: (tag.color || '#2196f3') + '15',
                                    color: tag.color || '#2196f3',
                                    border: `1px solid ${(tag.color || '#2196f3')}35`
                                }}
                            >
                                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: tag.color || '#2196f3' }} />
                                {tag.name}
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 m-0">
                            Check courses below to associate them with this tag. Students and filters will organize courses accordingly.
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        className="border-none bg-none cursor-pointer hover:bg-slate-100 p-1.5 rounded-full transition-colors text-slate-400 hover:text-slate-600"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Filter Tabs & Search Controls */}
                <div className="space-y-3 mb-3">
                    <div className="relative">
                        <input
                            type="text"
                            placeholder="Search courses by title..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                        />
                        <Search size={18} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                            <button
                                type="button"
                                onClick={() => setFilterTab('all')}
                                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer border-none ${
                                    filterTab === 'all' ? 'bg-white text-slate-800 shadow-sm' : 'bg-transparent text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                All ({courses.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setFilterTab('tagged')}
                                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer border-none ${
                                    filterTab === 'tagged' ? 'bg-white text-blue-600 shadow-sm' : 'bg-transparent text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                Tagged ({selectedCourseIds.size})
                            </button>
                            <button
                                type="button"
                                onClick={() => setFilterTab('untagged')}
                                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer border-none ${
                                    filterTab === 'untagged' ? 'bg-white text-slate-800 shadow-sm' : 'bg-transparent text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                Untagged ({courses.length - selectedCourseIds.size})
                            </button>
                        </div>

                        {!loading && filteredCourses.length > 0 && (
                            <button
                                type="button"
                                onClick={handleSelectAllVisible}
                                className="text-xs text-blue-600 hover:text-blue-800 font-semibold cursor-pointer bg-transparent border-none p-0"
                            >
                                {allVisibleSelected
                                    ? `Deselect Visible (${filteredCourses.length})`
                                    : `Select All Visible (${filteredCourses.length})`}
                            </button>
                        )}
                    </div>
                </div>

                {/* Error Notice */}
                {errorMessage && (
                    <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-3 py-2 rounded-lg mb-3">
                        {errorMessage}
                    </div>
                )}

                {/* Courses List */}
                <div className="flex-1 overflow-y-auto min-h-[260px] max-h-[380px] border border-slate-200 rounded-xl divide-y divide-slate-100">
                    {loading ? (
                        <div className="flex flex-col items-center justify-center h-56 text-slate-400 text-sm gap-2">
                            <Loader2 size={24} className="animate-spin text-blue-600" />
                            <span>Loading courses...</span>
                        </div>
                    ) : filteredCourses.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-56 text-slate-400 text-sm p-4 text-center">
                            <BookOpen size={32} className="text-slate-300 mb-2" />
                            {searchQuery ? (
                                <span>No courses match &quot;{searchQuery}&quot;</span>
                            ) : filterTab === 'tagged' ? (
                                <span>No courses currently have this tag.</span>
                            ) : (
                                <span>All courses are already tagged with this tag.</span>
                            )}
                        </div>
                    ) : (
                        filteredCourses.map(course => {
                            const isSelected = selectedCourseIds.has(course.id);
                            return (
                                <div
                                    key={course.id}
                                    onClick={() => handleToggleCourse(course.id)}
                                    className={`flex items-center gap-3.5 p-3 hover:bg-slate-50 cursor-pointer transition-colors ${
                                        isSelected ? 'bg-blue-50/50' : ''
                                    }`}
                                >
                                    <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={() => handleToggleCourse(course.id)}
                                        onClick={(e) => e.stopPropagation()}
                                        className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer flex-shrink-0"
                                    />
                                    <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center flex-shrink-0">
                                        {course.image ? (
                                            <img
                                                src={course.image}
                                                alt={course.title}
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <BookOpen size={18} className="text-slate-400" />
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="text-sm font-semibold text-slate-900 truncate">
                                            {course.title}
                                        </div>
                                        <div className="text-xs text-slate-400 mt-0.5">
                                            Course ID: #{course.id}
                                        </div>
                                    </div>
                                    {isSelected && (
                                        <span className="text-[11px] font-bold text-blue-600 bg-blue-100/70 px-2 py-0.5 rounded-md flex-shrink-0">
                                            Tagged
                                        </span>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-100">
                    <div className="text-xs text-slate-500">
                        <span className="font-bold text-slate-800">{selectedCourseIds.size}</span> of {courses.length} courses tagged
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={saving}
                            className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 transition-colors font-semibold text-sm cursor-pointer disabled:opacity-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleSave}
                            disabled={saving}
                            className="flex items-center gap-2 px-5 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors font-semibold text-sm shadow-md shadow-blue-500/20 cursor-pointer disabled:opacity-50"
                        >
                            {saving ? (
                                <>
                                    <Loader2 size={16} className="animate-spin" />
                                    <span>Saving...</span>
                                </>
                            ) : (
                                <>
                                    <Check size={16} />
                                    <span>Save Changes</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AssignCoursesToTagModal;
