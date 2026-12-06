import React, { useState, useEffect, useMemo } from 'react';
import { useQuestionFolders } from '../context/QuestionFolderContext';
import { X, Search, ChevronDown, Check, Folder, Layers, Filter, Loader2, CheckSquare, Square, FileQuestion } from 'lucide-react';
import MathText from './MathText';

const FolderQuestionSelector = ({ onQuestionsSelected, onClose }) => {
    const { folders, fetchFolders, getFolderQuestions } = useQuestionFolders();
    
    // Multiple Folder State
    const [selectedFolderIds, setSelectedFolderIds] = useState([]);
    const [isFolderDropdownOpen, setIsFolderDropdownOpen] = useState(false);
    const [folderSearchTerm, setFolderSearchTerm] = useState('');

    // Loaded Questions & Loading
    const [folderQuestions, setFolderQuestions] = useState([]);
    const [loadingQuestions, setLoadingQuestions] = useState(false);

    // Subject Filter State
    const [selectedSubjectId, setSelectedSubjectId] = useState('all');
    const [subjectSearchTerm, setSubjectSearchTerm] = useState('');
    const [isSubjectDropdownOpen, setIsSubjectDropdownOpen] = useState(false);

    // Range & Question Search
    const [rangeInput, setRangeInput] = useState('');
    const [questionSearch, setQuestionSearch] = useState('');

    // Checked Question IDs (for manual picking)
    const [checkedQuestionIds, setCheckedQuestionIds] = useState(new Set());
    const [userHasManuallyToggled, setUserHasManuallyToggled] = useState(false);

    // Error State
    const [error, setError] = useState('');

    useEffect(() => {
        fetchFolders(1, '', 1000);
    }, []);

    // Load questions whenever selected folders change
    useEffect(() => {
        if (selectedFolderIds.length === 0) {
            setFolderQuestions([]);
            setSelectedSubjectId('all');
            setCheckedQuestionIds(new Set());
            setUserHasManuallyToggled(false);
            return;
        }

        const loadAllSelectedQuestions = async () => {
            setLoadingQuestions(true);
            setError('');
            try {
                const results = await Promise.all(
                    selectedFolderIds.map(id => getFolderQuestions(id, { limit: 2000 }))
                );

                const merged = [];
                results.forEach((res, idx) => {
                    if (res.success && Array.isArray(res.data)) {
                        const folderObj = folders.find(f => f.id === selectedFolderIds[idx]);
                        res.data.forEach(item => {
                            if (item?.questions) {
                                merged.push({
                                    ...item,
                                    folderId: selectedFolderIds[idx],
                                    folderName: folderObj?.name || 'Folder',
                                    uniqueKey: `${selectedFolderIds[idx]}-${item.question_id || item.questions.id}`
                                });
                            }
                        });
                    }
                });

                setFolderQuestions(merged);
            } catch (err) {
                console.error('Error loading folder questions:', err);
                setError('Failed to load questions from selected folder(s)');
            } finally {
                setLoadingQuestions(false);
            }
        };

        loadAllSelectedQuestions();
    }, [selectedFolderIds]);

    // Extract all unique subjects present in the loaded questions
    const availableSubjects = useMemo(() => {
        const subMap = new Map();
        folderQuestions.forEach(item => {
            const subj = item.questions?.subjects;
            const subjId = item.questions?.subject_id;
            if (subjId) {
                const name = subj?.name || `Subject ${subjId}`;
                const existing = subMap.get(subjId);
                if (existing) {
                    existing.count++;
                } else {
                    subMap.set(subjId, {
                        id: subjId,
                        name: name.trim(),
                        count: 1
                    });
                }
            } else {
                const existing = subMap.get('uncategorized');
                if (existing) {
                    existing.count++;
                } else {
                    subMap.set('uncategorized', {
                        id: 'uncategorized',
                        name: 'Uncategorized (No Subject)',
                        count: 1
                    });
                }
            }
        });

        return Array.from(subMap.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    }, [folderQuestions]);

    const filteredSubjectsList = useMemo(() => {
        if (!subjectSearchTerm.trim()) return availableSubjects;
        const q = subjectSearchTerm.trim().toLowerCase();
        return availableSubjects.filter(s => s.name.toLowerCase().includes(q));
    }, [availableSubjects, subjectSearchTerm]);

    // Range parser helper
    const parseRange = (rangeStr) => {
        const numbers = new Set();
        const parts = rangeStr.split(',').map(p => p.trim());

        for (const part of parts) {
            if (part.includes('-')) {
                const [start, end] = part.split('-').map(n => parseInt(n.trim()));
                if (isNaN(start) || isNaN(end) || start > end) {
                    throw new Error(`Invalid range: ${part}`);
                }
                for (let i = start; i <= end; i++) {
                    numbers.add(i);
                }
            } else {
                const num = parseInt(part);
                if (isNaN(num)) {
                    throw new Error(`Invalid number: ${part}`);
                }
                numbers.add(num);
            }
        }

        return Array.from(numbers);
    };

    // Filter questions based on selected subject, search text, and position range
    const displayedQuestions = useMemo(() => {
        let result = folderQuestions;

        // 1. Subject filter
        if (selectedSubjectId !== 'all') {
            if (selectedSubjectId === 'uncategorized') {
                result = result.filter(item => !item.questions?.subject_id);
            } else {
                result = result.filter(item => Number(item.questions?.subject_id) === Number(selectedSubjectId));
            }
        }

        // 2. Question Search
        if (questionSearch.trim()) {
            const q = questionSearch.trim().toLowerCase();
            result = result.filter(item =>
                (item.questions?.question_text || '').toLowerCase().includes(q)
            );
        }

        // 3. Question Range
        if (rangeInput.trim()) {
            try {
                const positions = parseRange(rangeInput);
                result = result.filter(item => positions.includes(item.position));
            } catch (e) {
                // Keep typing without breaking
            }
        }

        return result;
    }, [folderQuestions, selectedSubjectId, questionSearch, rangeInput]);

    // Keep checkedQuestionIds in sync with displayedQuestions unless user explicitly toggled checkboxes
    useEffect(() => {
        if (!userHasManuallyToggled) {
            const allIds = new Set(displayedQuestions.map(item => item.questions?.id || item.question_id));
            setCheckedQuestionIds(allIds);
        }
    }, [displayedQuestions, userHasManuallyToggled]);

    // Toggle individual folder
    const toggleFolder = (folderId) => {
        setUserHasManuallyToggled(false);
        setSelectedFolderIds(prev => {
            if (prev.includes(folderId)) {
                return prev.filter(id => id !== folderId);
            } else {
                return [...prev, folderId];
            }
        });
    };

    // Select all / clear all folders
    const handleSelectAllFolders = () => {
        setUserHasManuallyToggled(false);
        setSelectedFolderIds(folders.map(f => f.id));
    };

    const handleClearAllFolders = () => {
        setUserHasManuallyToggled(false);
        setSelectedFolderIds([]);
        setFolderQuestions([]);
    };

    // Toggle question checkbox
    const toggleQuestionCheck = (questionId) => {
        setUserHasManuallyToggled(true);
        setCheckedQuestionIds(prev => {
            const next = new Set(prev);
            if (next.has(questionId)) {
                next.delete(questionId);
            } else {
                next.add(questionId);
            }
            return next;
        });
    };

    // Toggle all displayed questions checkbox
    const toggleSelectAllDisplayed = () => {
        setUserHasManuallyToggled(true);
        const displayedIds = displayedQuestions.map(item => item.questions?.id || item.question_id);
        const allAlreadySelected = displayedIds.every(id => checkedQuestionIds.has(id));

        if (allAlreadySelected) {
            // Uncheck all displayed
            setCheckedQuestionIds(prev => {
                const next = new Set(prev);
                displayedIds.forEach(id => next.delete(id));
                return next;
            });
        } else {
            // Check all displayed
            setCheckedQuestionIds(prev => {
                const next = new Set(prev);
                displayedIds.forEach(id => next.add(id));
                return next;
            });
        }
    };

    // Handle adding questions to exam
    const handleAddToExam = () => {
        setError('');

        if (selectedFolderIds.length === 0) {
            setError('Please select at least one folder');
            return;
        }

        // Determine final questions to add
        let finalQuestions = [];

        if (userHasManuallyToggled) {
            finalQuestions = folderQuestions
                .filter(item => checkedQuestionIds.has(item.questions?.id || item.question_id))
                .map(item => item.questions);
        } else {
            finalQuestions = displayedQuestions.map(item => item.questions);
        }

        if (finalQuestions.length === 0) {
            setError('No questions selected. Please adjust your filters.');
            return;
        }

        // Pass full question objects to exam
        onQuestionsSelected(finalQuestions);
        onClose();
    };

    const filteredFolders = useMemo(() => {
        if (!folderSearchTerm.trim()) return folders;
        const q = folderSearchTerm.trim().toLowerCase();
        return folders.filter(f => f.name.toLowerCase().includes(q));
    }, [folders, folderSearchTerm]);

    const selectedFoldersList = useMemo(() => {
        return folders.filter(f => selectedFolderIds.includes(f.id));
    }, [folders, selectedFolderIds]);

    const totalQuestionsInSelectedFolders = useMemo(() => {
        return selectedFoldersList.reduce((sum, f) => sum + (f.questionCount || 0), 0);
    }, [selectedFoldersList]);

    const activeSubjectName = useMemo(() => {
        if (selectedSubjectId === 'all') return 'All Subjects';
        const found = availableSubjects.find(s => s.id === selectedSubjectId);
        return found ? `${found.name} (${found.count} Qs)` : 'All Subjects';
    }, [selectedSubjectId, availableSubjects]);

    // Count to show on the submit button
    const finalCountToAdd = userHasManuallyToggled
        ? folderQuestions.filter(item => checkedQuestionIds.has(item.questions?.id || item.question_id)).length
        : displayedQuestions.length;

    const areAllDisplayedChecked = displayedQuestions.length > 0 &&
        displayedQuestions.every(item => checkedQuestionIds.has(item.questions?.id || item.question_id));

    return (
        <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-[1000] p-4 animate-in fade-in duration-200"
            onClick={onClose}
        >
            <div
                className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl min-h-[70vh] max-h-[92vh] flex flex-col overflow-hidden border border-slate-200"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/70">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
                            <Folder size={18} />
                        </div>
                        <div>
                            <h2 className="text-base sm:text-lg font-bold text-slate-800">Select Questions from Folder</h2>
                            <p className="text-xs text-slate-500">Pick single or multiple folders and filter questions by subject</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-all"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Error Banner */}
                {error && (
                    <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm rounded-xl flex items-center justify-between">
                        <span>{error}</span>
                        <button onClick={() => setError('')} className="text-red-500 font-bold ml-2">✕</button>
                    </div>
                )}

                {/* Main Scrollable Content */}
                <div className="p-6 overflow-y-auto flex-1 space-y-5">
                    {/* ─── 1. Multi-Folder Selector ────────────────────────────── */}
                    <div className="relative">
                        <div className="flex justify-between items-center mb-1.5">
                            <label className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                                <Folder size={13} className="text-blue-600" />
                                1. Select Folder(s) <span className="text-red-500">*</span>
                            </label>
                            {selectedFolderIds.length > 0 && (
                                <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
                                    {selectedFolderIds.length} {selectedFolderIds.length === 1 ? 'folder' : 'folders'} ({totalQuestionsInSelectedFolders} Qs)
                                </span>
                            )}
                        </div>

                        {/* Dropdown Toggle Button */}
                        <div
                            onClick={() => setIsFolderDropdownOpen(!isFolderDropdownOpen)}
                            className={`w-full p-3 border rounded-xl text-sm bg-white flex justify-between items-center cursor-pointer transition-all ${
                                isFolderDropdownOpen ? 'border-blue-500 ring-4 ring-blue-500/10' : 'border-slate-300 hover:border-slate-400'
                            }`}
                        >
                            <span className={selectedFolderIds.length > 0 ? "font-semibold text-slate-800 text-xs sm:text-sm" : "text-slate-400 text-xs sm:text-sm"}>
                                {selectedFolderIds.length === 0
                                    ? "Click to choose folder(s)..."
                                    : selectedFolderIds.length === 1
                                        ? `${selectedFoldersList[0]?.name} (${selectedFoldersList[0]?.questionCount || 0} questions)`
                                        : `${selectedFolderIds.length} folders selected (${totalQuestionsInSelectedFolders} questions total)`
                                }
                            </span>
                            <ChevronDown size={18} className={`text-slate-400 transition-transform duration-200 ${isFolderDropdownOpen ? 'rotate-180 text-blue-600' : ''}`} />
                        </div>

                        {/* Multi-Select Folder Dropdown Menu */}
                        {isFolderDropdownOpen && (
                            <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-[1020] flex flex-col max-h-[320px] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                                {/* Search & Bulk Actions */}
                                <div className="p-2.5 border-b border-slate-100 bg-slate-50 flex flex-col gap-2">
                                    <div className="relative">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                                        <input
                                            type="text"
                                            value={folderSearchTerm}
                                            onChange={(e) => setFolderSearchTerm(e.target.value)}
                                            placeholder="Search folders by name..."
                                            className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                            autoFocus
                                            onClick={(e) => e.stopPropagation()}
                                        />
                                    </div>
                                    <div className="flex justify-between items-center px-1">
                                        <span className="text-[11px] text-slate-500 font-medium">
                                            {filteredFolders.length} folders found
                                        </span>
                                        <div className="flex gap-2">
                                            <button
                                                type="button"
                                                onClick={handleSelectAllFolders}
                                                className="text-[11px] font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
                                            >
                                                Select All
                                            </button>
                                            <span className="text-slate-300">|</span>
                                            <button
                                                type="button"
                                                onClick={handleClearAllFolders}
                                                className="text-[11px] font-bold text-slate-500 hover:text-slate-700 cursor-pointer"
                                            >
                                                Clear All
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {/* Folders List */}
                                <div className="overflow-y-auto flex-1 p-1 divide-y divide-slate-50">
                                    {filteredFolders.length > 0 ? (
                                        filteredFolders.map(folder => {
                                            const isSelected = selectedFolderIds.includes(folder.id);
                                            return (
                                                <div
                                                    key={folder.id}
                                                    onClick={() => toggleFolder(folder.id)}
                                                    className={`px-3 py-2.5 text-xs sm:text-sm cursor-pointer hover:bg-slate-50 rounded-lg flex items-center justify-between transition-colors ${
                                                        isSelected ? 'bg-blue-50/70 text-blue-900 font-medium' : 'text-slate-700'
                                                    }`}
                                                >
                                                    <div className="flex items-center gap-2.5 flex-1 min-w-0 pr-2">
                                                        <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                                            isSelected ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 bg-white'
                                                        }`}>
                                                            {isSelected && <Check size={12} strokeWidth={3} />}
                                                        </div>
                                                        <span className="truncate">{folder.name}</span>
                                                    </div>
                                                    <span className="text-[11px] font-semibold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full shrink-0">
                                                        {folder.questionCount || 0} Qs
                                                    </span>
                                                </div>
                                            );
                                        })
                                    ) : (
                                        <div className="py-8 text-center text-slate-400 text-xs">
                                            No matching folders found
                                        </div>
                                    )}
                                </div>

                                {/* Done Footer */}
                                <div className="p-2 border-t border-slate-100 bg-slate-50 flex justify-end">
                                    <button
                                        type="button"
                                        onClick={() => setIsFolderDropdownOpen(false)}
                                        className="px-3.5 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700 transition-colors shadow-xs"
                                    >
                                        Done Selecting
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Selected Folders Badges */}
                        {selectedFoldersList.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-2">
                                {selectedFoldersList.map(folder => (
                                    <span
                                        key={folder.id}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 border border-slate-200 text-slate-700 text-xs rounded-lg font-medium"
                                    >
                                        <Folder size={12} className="text-blue-600" />
                                        <span className="max-w-[200px] truncate">{folder.name}</span>
                                        <span className="text-slate-400 font-bold text-[10px]">({folder.questionCount || 0})</span>
                                        <button
                                            type="button"
                                            onClick={() => toggleFolder(folder.id)}
                                            className="text-slate-400 hover:text-red-500 rounded-full hover:bg-slate-200 p-0.5"
                                        >
                                            <X size={12} />
                                        </button>
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Loading questions indicator */}
                    {loadingQuestions && (
                        <div className="p-4 bg-blue-50/60 border border-blue-100 rounded-xl flex items-center justify-center gap-2.5 text-xs sm:text-sm text-blue-700">
                            <Loader2 size={16} className="animate-spin text-blue-600" />
                            <span>Loading questions from {selectedFolderIds.length} folder(s)...</span>
                        </div>
                    )}

                    {/* ─── 2. Filter by Subject (The Core Requirement) ─────────── */}
                    {folderQuestions.length > 0 && !loadingQuestions && (
                        <div className="space-y-2 pt-2 border-t border-slate-100">
                            <div className="flex justify-between items-center">
                                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                                    <Filter size={13} className="text-indigo-600" />
                                    2. Filter by Subject (Optional)
                                </label>
                                <span className="text-xs text-slate-400 font-medium">
                                    {availableSubjects.length} subjects found
                                </span>
                            </div>

                            {/* Subject Dropdown & Quick Filter */}
                            <div className="relative">
                                <div
                                    onClick={() => setIsSubjectDropdownOpen(!isSubjectDropdownOpen)}
                                    className={`w-full p-2.5 border rounded-xl text-xs sm:text-sm bg-white flex justify-between items-center cursor-pointer transition-all ${
                                        selectedSubjectId !== 'all' ? 'border-indigo-400 bg-indigo-50/20 font-semibold text-indigo-900' : 'border-slate-300 text-slate-700'
                                    }`}
                                >
                                    <div className="flex items-center gap-2 truncate">
                                        <Layers size={15} className={selectedSubjectId !== 'all' ? 'text-indigo-600' : 'text-slate-400'} />
                                        <span className="truncate">{activeSubjectName}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        {selectedSubjectId !== 'all' && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setSelectedSubjectId('all');
                                                    setUserHasManuallyToggled(false);
                                                }}
                                                className="text-xs text-slate-400 hover:text-red-500 font-bold px-1.5 py-0.5 rounded hover:bg-slate-100"
                                            >
                                                Clear
                                            </button>
                                        )}
                                        <ChevronDown size={16} className={`text-slate-400 transition-transform ${isSubjectDropdownOpen ? 'rotate-180' : ''}`} />
                                    </div>
                                </div>

                                {isSubjectDropdownOpen && (
                                    <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-[1020] flex flex-col max-h-[280px] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                                        {/* Subject Search */}
                                        <div className="p-2 border-b border-slate-100 bg-slate-50">
                                            <div className="relative">
                                                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
                                                <input
                                                    type="text"
                                                    value={subjectSearchTerm}
                                                    onChange={(e) => setSubjectSearchTerm(e.target.value)}
                                                    placeholder="Search subjects (e.g. Total Station, Levelling)..."
                                                    className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                                                    autoFocus
                                                    onClick={(e) => e.stopPropagation()}
                                                />
                                            </div>
                                        </div>

                                        {/* Subject Options */}
                                        <div className="overflow-y-auto flex-1 p-1">
                                            {/* All Subjects option */}
                                            <div
                                                onClick={() => {
                                                    setSelectedSubjectId('all');
                                                    setIsSubjectDropdownOpen(false);
                                                    setUserHasManuallyToggled(false);
                                                }}
                                                className={`px-3 py-2 text-xs sm:text-sm cursor-pointer rounded-lg flex justify-between items-center ${
                                                    selectedSubjectId === 'all' ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-700 hover:bg-slate-50'
                                                }`}
                                            >
                                                <span>All Subjects (Total)</span>
                                                <span className="text-[11px] font-semibold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                                                    {folderQuestions.length} Qs
                                                </span>
                                            </div>

                                            {filteredSubjectsList.map(subj => {
                                                const isSelected = selectedSubjectId === subj.id;
                                                return (
                                                    <div
                                                        key={subj.id}
                                                        onClick={() => {
                                                            setSelectedSubjectId(subj.id);
                                                            setIsSubjectDropdownOpen(false);
                                                            setUserHasManuallyToggled(false);
                                                        }}
                                                        className={`px-3 py-2 text-xs sm:text-sm cursor-pointer rounded-lg flex justify-between items-center ${
                                                            isSelected ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-700 hover:bg-slate-50'
                                                        }`}
                                                    >
                                                        <span className="truncate pr-2">{subj.name}</span>
                                                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                                                            isSelected ? 'bg-indigo-200 text-indigo-800' : 'bg-slate-100 text-slate-500'
                                                        }`}>
                                                            {subj.count} Qs
                                                        </span>
                                                    </div>
                                                );
                                            })}

                                            {filteredSubjectsList.length === 0 && (
                                                <div className="py-6 text-center text-slate-400 text-xs">
                                                    No subjects found matching search
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ─── 3. Range & Text Search (Optional Filters) ─────────────── */}
                    {folderQuestions.length > 0 && !loadingQuestions && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                            {/* Question Numbers Range */}
                            <div>
                                <label className="block mb-1 text-xs font-bold uppercase tracking-wider text-slate-600">
                                    Question Numbers (Optional)
                                </label>
                                <input
                                    type="text"
                                    value={rangeInput}
                                    onChange={(e) => {
                                        setRangeInput(e.target.value);
                                        setUserHasManuallyToggled(false);
                                    }}
                                    placeholder='e.g. 1-10, 15, 20-25'
                                    className="w-full p-2 border border-slate-300 rounded-lg text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                />
                                <span className="text-[10px] text-slate-400 mt-0.5 block">
                                    Leave blank to include all matching questions
                                </span>
                            </div>

                            {/* Search question text */}
                            <div>
                                <label className="block mb-1 text-xs font-bold uppercase tracking-wider text-slate-600">
                                    Keyword Search (Optional)
                                </label>
                                <div className="relative">
                                    <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="text"
                                        value={questionSearch}
                                        onChange={(e) => {
                                            setQuestionSearch(e.target.value);
                                            setUserHasManuallyToggled(false);
                                        }}
                                        placeholder="Search keyword in question..."
                                        className="w-full pl-8 pr-2.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                    />
                                </div>
                                <span className="text-[10px] text-slate-400 mt-0.5 block">
                                    Filters questions containing this phrase
                                </span>
                            </div>
                        </div>
                    )}

                    {/* ─── 4. Questions Preview & Manual Selection ─────────────── */}
                    {folderQuestions.length > 0 && !loadingQuestions && (
                        <div className="pt-2 border-t border-slate-100 space-y-2">
                            <div className="flex justify-between items-center">
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={toggleSelectAllDisplayed}
                                        className="flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-blue-600 cursor-pointer"
                                    >
                                        {areAllDisplayedChecked ? (
                                            <CheckSquare size={16} className="text-blue-600" />
                                        ) : (
                                            <Square size={16} className="text-slate-400" />
                                        )}
                                        <span>Select All Displayed ({displayedQuestions.length})</span>
                                    </button>
                                </div>
                                <span className="text-xs font-semibold text-slate-500">
                                    {finalCountToAdd} of {folderQuestions.length} selected
                                </span>
                            </div>

                            {/* Preview List Box */}
                            <div className="border border-slate-200 rounded-xl overflow-hidden max-h-[340px] overflow-y-auto divide-y divide-slate-100 bg-slate-50/40">
                                {displayedQuestions.length > 0 ? (
                                    displayedQuestions.map((item, index) => {
                                        const qId = item.questions?.id || item.question_id;
                                        const isChecked = checkedQuestionIds.has(qId);
                                        const subjName = item.questions?.subjects?.name;

                                        return (
                                            <div
                                                key={item.uniqueKey || `${item.folderId}-${qId}-${index}`}
                                                onClick={() => toggleQuestionCheck(qId)}
                                                className={`p-2.5 sm:px-3 text-xs flex items-start gap-2.5 cursor-pointer transition-colors ${
                                                    isChecked ? 'bg-blue-50/40' : 'bg-white hover:bg-slate-50 opacity-60'
                                                }`}
                                            >
                                                <div className="mt-0.5 shrink-0">
                                                    {isChecked ? (
                                                        <CheckSquare size={15} className="text-blue-600" />
                                                    ) : (
                                                        <Square size={15} className="text-slate-300" />
                                                    )}
                                                </div>

                                                <div className="flex-1 min-w-0 space-y-1">
                                                    <div className="text-slate-800 font-medium line-clamp-2">
                                                        <span className="font-bold text-slate-500 mr-1.5">
                                                            #{item.position || index + 1}
                                                        </span>
                                                        <MathText>{item.questions?.question_text || 'No question text'}</MathText>
                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                                        {subjName && (
                                                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100 truncate max-w-[220px]">
                                                                {subjName}
                                                            </span>
                                                        )}
                                                        {selectedFolderIds.length > 1 && (
                                                            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200 truncate max-w-[150px]">
                                                                📁 {item.folderName}
                                                            </span>
                                                        )}
                                                        {item.questions?.difficulty_level && (
                                                            <span className="px-1.5 py-0.5 rounded text-[10px] text-slate-500 bg-white border border-slate-200">
                                                                {item.questions.difficulty_level}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })
                                ) : (
                                    <div className="py-8 text-center text-slate-400 text-xs">
                                        No questions match the selected subject or range
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer Actions */}
                <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 border border-slate-300 bg-white text-slate-700 rounded-xl text-xs sm:text-sm font-semibold hover:bg-slate-100 transition-colors shadow-xs"
                    >
                        Cancel
                    </button>

                    <button
                        type="button"
                        onClick={handleAddToExam}
                        disabled={selectedFolderIds.length === 0 || finalCountToAdd === 0 || loadingQuestions}
                        className="px-5 py-2.5 bg-emerald-600 text-white rounded-xl text-xs sm:text-sm font-bold hover:bg-emerald-700 transition-all shadow-md shadow-emerald-200 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
                    >
                        {loadingQuestions ? (
                            <>
                                <Loader2 size={16} className="animate-spin" />
                                <span>Loading...</span>
                            </>
                        ) : (
                            <>
                                <span>Add {finalCountToAdd} Question{finalCountToAdd !== 1 ? 's' : ''} to Exam</span>
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default FolderQuestionSelector;
