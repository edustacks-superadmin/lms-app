'use client';

import React, { useState, useEffect } from 'react';
import { X, Search, BookOpen, Check, Loader2 } from 'lucide-react';
import { getAvailableCoursesForBatchAction, addCoursesToBatchAction } from '../app/actions/batch';

const AssignCoursesToBatchModal = ({ isOpen, batch, onClose, onSuccess }) => {
    const [courses, setCourses] = useState([]);
    const [selectedCourseIds, setSelectedCourseIds] = useState([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [loadingCourses, setLoadingCourses] = useState(true);
    const [assigning, setAssigning] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');

    useEffect(() => {
        if (isOpen && batch?.id) {
            setSearchQuery('');
            setSelectedCourseIds([]);
            setErrorMessage('');
            loadAvailableCourses();
        }
    }, [isOpen, batch?.id]);

    const loadAvailableCourses = async () => {
        setLoadingCourses(true);
        setErrorMessage('');
        try {
            const res = await getAvailableCoursesForBatchAction(batch.id);
            if (res.success) {
                setCourses(res.data || []);
            } else {
                setErrorMessage(res.error || 'Failed to load courses');
            }
        } catch (err) {
            console.error('Error fetching available courses:', err);
            setErrorMessage(err.message || 'Error loading courses');
        } finally {
            setLoadingCourses(false);
        }
    };

    if (!isOpen || !batch) return null;

    const filteredCourses = courses.filter(c =>
        (c.title || '').toLowerCase().includes(searchQuery.toLowerCase())
    );

    const handleToggleSelectCourse = (courseId) => {
        setSelectedCourseIds(prev =>
            prev.includes(courseId)
                ? prev.filter(id => id !== courseId)
                : [...prev, courseId]
        );
    };

    const handleSelectAll = () => {
        if (selectedCourseIds.length === filteredCourses.length && filteredCourses.length > 0) {
            setSelectedCourseIds([]);
        } else {
            setSelectedCourseIds(filteredCourses.map(c => c.id));
        }
    };

    const handleAssign = async () => {
        if (selectedCourseIds.length === 0) return;

        setAssigning(true);
        setErrorMessage('');
        try {
            const res = await addCoursesToBatchAction(batch.id, selectedCourseIds);
            if (res.success) {
                if (onSuccess) onSuccess();
                onClose();
            } else {
                setErrorMessage(res.error || 'Failed to assign courses to batch');
            }
        } catch (err) {
            console.error('Error assigning courses:', err);
            setErrorMessage(err.message || 'Error assigning courses');
        } finally {
            setAssigning(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 z-[2000] flex items-center justify-center backdrop-blur-sm p-4">
            <div className="bg-white rounded-xl shadow-2xl p-6 w-[620px] max-h-[85vh] flex flex-col w-[95%] sm:w-[620px] animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
                    <div>
                        <h3 className="m-0 text-lg font-bold text-slate-900">Assign Courses to Batch</h3>
                        <p className="text-xs text-slate-500 mt-1 m-0">
                            Batch: <span className="font-semibold text-slate-700">{batch.name}</span>
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        className="border-none bg-none cursor-pointer hover:bg-slate-100 p-1.5 rounded-full transition-colors text-slate-400 hover:text-slate-600"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Search & Selection Controls */}
                <div className="space-y-3 mb-3">
                    <div className="relative">
                        <input
                            type="text"
                            placeholder="Search available courses..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                        />
                        <Search size={18} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    </div>

                    {!loadingCourses && filteredCourses.length > 0 && (
                        <div className="flex items-center justify-between text-xs text-slate-600 px-1">
                            <span>
                                Showing {filteredCourses.length} course{filteredCourses.length !== 1 ? 's' : ''}
                            </span>
                            <button
                                type="button"
                                onClick={handleSelectAll}
                                className="text-blue-600 hover:text-blue-800 font-medium cursor-pointer bg-transparent border-none p-0"
                            >
                                {selectedCourseIds.length === filteredCourses.length
                                    ? 'Deselect All'
                                    : `Select All (${filteredCourses.length})`}
                            </button>
                        </div>
                    )}
                </div>

                {/* Error Banner */}
                {errorMessage && (
                    <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-3 py-2 rounded-lg mb-3">
                        {errorMessage}
                    </div>
                )}

                {/* Course List */}
                <div className="flex-1 overflow-y-auto min-h-[220px] max-h-[360px] border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {loadingCourses ? (
                        <div className="flex flex-col items-center justify-center h-48 text-slate-400 text-sm gap-2">
                            <Loader2 size={24} className="animate-spin text-blue-600" />
                            <span>Loading available courses...</span>
                        </div>
                    ) : filteredCourses.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-48 text-slate-400 text-sm p-4 text-center">
                            <BookOpen size={32} className="text-slate-300 mb-2" />
                            {searchQuery ? (
                                <span>No courses match &quot;{searchQuery}&quot;</span>
                            ) : (
                                <span>All courses are already assigned to this batch.</span>
                            )}
                        </div>
                    ) : (
                        filteredCourses.map(course => {
                            const isSelected = selectedCourseIds.includes(course.id);
                            return (
                                <div
                                    key={course.id}
                                    onClick={() => handleToggleSelectCourse(course.id)}
                                    className={`flex items-center gap-3.5 p-3 hover:bg-slate-50 cursor-pointer transition-colors ${
                                        isSelected ? 'bg-blue-50/60' : ''
                                    }`}
                                >
                                    <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={() => handleToggleSelectCourse(course.id)}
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
                                        {course.description && (
                                            <div className="text-xs text-slate-500 truncate mt-0.5">
                                                {course.description.replace(/<[^>]*>/g, '')}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-100">
                    <span className="text-xs text-slate-600">
                        {selectedCourseIds.length} course{selectedCourseIds.length !== 1 ? 's' : ''} selected
                    </span>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={assigning}
                            className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors font-medium text-sm cursor-pointer disabled:opacity-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleAssign}
                            disabled={selectedCourseIds.length === 0 || assigning}
                            className="flex items-center gap-2 px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium text-sm shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {assigning ? (
                                <>
                                    <Loader2 size={16} className="animate-spin" />
                                    <span>Assigning...</span>
                                </>
                            ) : (
                                <>
                                    <Check size={16} />
                                    <span>Assign Selected ({selectedCourseIds.length})</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AssignCoursesToBatchModal;
