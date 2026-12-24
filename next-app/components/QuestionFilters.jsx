'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { Search, Filter, X } from 'lucide-react';
import MultiSelect from './MultiSelect';
import { useInstitute } from '../context/InstituteContext';
import { useSubjects } from '../context/SubjectContext';
import { useQuestionFolders } from '../context/QuestionFolderContext';
import { buildSubjectTreeOptions } from '../lib/subjectHierarchy';

const QuestionFilters = () => {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { institute } = useInstitute();
    const { subjects } = useSubjects();
    const { folders } = useQuestionFolders();
    const [tags, setTags] = useState([]);

    const isInsideFolder = pathname?.startsWith('/questions/folders/');

    const subjectOptions = useMemo(() => {
        return buildSubjectTreeOptions(subjects).map(s => ({
            value: String(s.id),
            label: s.displayLabel
        }));
    }, [subjects]);

    // State for filters (all arrays now)
    const [selectedSubject, setSelectedSubject] = useState(searchParams.get('subjectId') ? searchParams.get('subjectId').split(',') : []);
    const [selectedDifficulty, setSelectedDifficulty] = useState(searchParams.get('difficulty') ? searchParams.get('difficulty').split(',') : []);
    const [selectedType, setSelectedType] = useState(searchParams.get('type') ? searchParams.get('type').split(',') : []);
    const [selectedFolder, setSelectedFolder] = useState(searchParams.get('folderId') ? searchParams.get('folderId').split(',') : []);
    const [selectedTag, setSelectedTag] = useState(searchParams.get('tags') ? searchParams.get('tags').split(',') : []);
    const [questionIdInput, setQuestionIdInput] = useState(searchParams.get('questionId') || '');

    // Sync state with searchParams when URL changes
    useEffect(() => {
        setSelectedSubject(searchParams.get('subjectId') ? searchParams.get('subjectId').split(',') : []);
        setSelectedDifficulty(searchParams.get('difficulty') ? searchParams.get('difficulty').split(',') : []);
        setSelectedType(searchParams.get('type') ? searchParams.get('type').split(',') : []);
        setSelectedFolder(searchParams.get('folderId') ? searchParams.get('folderId').split(',') : []);
        setSelectedTag(searchParams.get('tags') ? searchParams.get('tags').split(',') : []);
        setQuestionIdInput(searchParams.get('questionId') || '');
    }, [searchParams]);

    // Fetch Tags for Dropdown (using admin API to get all available question tags)
    useEffect(() => {
        const fetchTags = async () => {
            if (!institute?.id) return;
            try {
                const res = await fetch(`/api/admin/tags?institute_id=${institute.id}`);
                const data = await res.json();
                if (data.tags) {
                    setTags(data.tags);
                }
            } catch (error) {
                console.error("Error fetching tags:", error);
            }
        };
        fetchTags();
    }, [institute?.id]);

    // Update filters on change
    const updateFilter = (key, values) => {
        const current = new URLSearchParams(Array.from(searchParams.entries()));

        if (values && values.length > 0) {
            current.set(key, values.join(','));
        } else {
            current.delete(key);
        }

        // Reset page to 1 on filter change
        current.set('page', '1');

        const basePath = isInsideFolder ? pathname : '/questions';
        router.push(`${basePath}?${current.toString()}`);
    };

    const applyQuestionIdFilter = (rawVal) => {
        const cleaned = rawVal.trim();
        const current = new URLSearchParams(Array.from(searchParams.entries()));
        if (cleaned) {
            current.set('questionId', cleaned);
        } else {
            current.delete('questionId');
        }
        current.set('page', '1');
        const basePath = isInsideFolder ? pathname : '/questions';
        router.push(`${basePath}?${current.toString()}`);
    };

    // Debounce Question ID filter updates while typing
    useEffect(() => {
        const urlVal = searchParams.get('questionId') || '';
        if (questionIdInput.trim() === urlVal.trim()) return;
        const timer = setTimeout(() => {
            applyQuestionIdFilter(questionIdInput);
        }, 400);
        return () => clearTimeout(timer);
    }, [questionIdInput]);

    const clearFilters = () => {
        setSelectedSubject([]);
        setSelectedDifficulty([]);
        setSelectedType([]);
        setSelectedFolder([]);
        setSelectedTag([]);
        setQuestionIdInput('');
        const basePath = isInsideFolder ? pathname : '/questions';
        router.push(basePath);
    };

    const hasActiveFilters = Boolean(questionIdInput.trim()) || selectedSubject.length > 0 || selectedDifficulty.length > 0 || selectedType.length > 0 || selectedFolder.length > 0 || selectedTag.length > 0;

    return (
        <div className="p-4 border-t border-slate-200">
            <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Filters
                </h4>
                {hasActiveFilters && (
                    <button
                        onClick={clearFilters}
                        className="text-xs text-red-500 hover:text-red-700 flex items-center gap-1"
                    >
                        <X size={12} /> Clear
                    </button>
                )}
            </div>

            <div className="space-y-4">
                <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                        Question ID
                    </label>
                    <div className="relative">
                        <input
                            type="text"
                            value={questionIdInput}
                            onChange={(e) => setQuestionIdInput(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    applyQuestionIdFilter(questionIdInput);
                                }
                            }}
                            placeholder="e.g. 19095 or 19095, 19096"
                            className="w-full min-h-[38px] pl-3 pr-8 py-2 bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-lg text-sm text-slate-700 placeholder:text-slate-400 outline-none"
                        />
                        {questionIdInput && (
                            <button
                                type="button"
                                onClick={() => {
                                    setQuestionIdInput('');
                                    applyQuestionIdFilter('');
                                }}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                title="Clear Question ID"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>
                </div>

                <MultiSelect
                    label="Subjects"
                    placeholder="All Subjects"
                    options={subjectOptions}
                    value={selectedSubject}
                    onChange={(vals) => { setSelectedSubject(vals); updateFilter('subjectId', vals); }}
                />

                <MultiSelect
                    label="Difficulty"
                    placeholder="All Levels"
                    options={[
                        { value: 'Easy', label: 'Easy' },
                        { value: 'Medium', label: 'Medium' },
                        { value: 'Hard', label: 'Hard' }
                    ]}
                    value={selectedDifficulty}
                    onChange={(vals) => { setSelectedDifficulty(vals); updateFilter('difficulty', vals); }}
                    searchable={false}
                />

                <MultiSelect
                    label="Type"
                    placeholder="All Types"
                    options={[
                        { value: 'MCQ', label: 'MCQ' },
                        { value: 'T/F', label: 'True / False' },
                        { value: 'FIB', label: 'Fill in Blanks' },
                        { value: 'SA', label: 'Short Answer' }
                    ]}
                    value={selectedType}
                    onChange={(vals) => { setSelectedType(vals); updateFilter('type', vals); }}
                    searchable={false}
                />

                {!isInsideFolder && (
                    <MultiSelect
                        label="Folders"
                        placeholder="All Folders"
                        options={folders.map(f => ({ value: String(f.id), label: f.name }))}
                        value={selectedFolder}
                        onChange={(vals) => { setSelectedFolder(vals); updateFilter('folderId', vals); }}
                    />
                )}

                <MultiSelect
                    label="Tags"
                    placeholder="All Tags"
                    options={tags.map(t => ({ value: t.name, label: t.name }))}
                    value={selectedTag}
                    onChange={(vals) => { setSelectedTag(vals); updateFilter('tags', vals); }}
                />
            </div>
        </div>
    );
};

export default QuestionFilters;
