import React, { useState, useEffect, useMemo } from 'react';
import { useQuestions } from '../context/QuestionContext';
import { useSubjects } from '../context/SubjectContext';
import { useInstitute } from '../context/InstituteContext';
import { Search, Plus, Filter, X } from 'lucide-react';
import MathText from './MathText';

const QuestionSelector = ({ onSelect, selectedQuestionIds = [] }) => {
    const { institute } = useInstitute();
    const { questions, fetchQuestions, totalCount, loading } = useQuestions();
    const { subjects, fetchSubjects } = useSubjects();

    const [pickedIds, setPickedIds] = useState(() => new Set());
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedSubjectId, setSelectedSubjectId] = useState('all');
    const [selectedType, setSelectedType] = useState('all');
    const [selectedDifficulty, setSelectedDifficulty] = useState('all');
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(25);
    const [isAdding, setIsAdding] = useState(false);

    const existingIdsSet = useMemo(() => new Set(selectedQuestionIds), [selectedQuestionIds]);

    useEffect(() => {
        if (institute?.id) {
            fetchSubjects();
        }
    }, [institute?.id]);

    useEffect(() => {
        fetchQuestions({
            page,
            perPage: limit,
            search: searchTerm.trim(),
            subjectId: selectedSubjectId !== 'all' ? selectedSubjectId : null,
            questionType: selectedType !== 'all' ? selectedType : null,
            difficultyLevel: selectedDifficulty !== 'all' ? selectedDifficulty : null,
        });
    }, [page, limit, searchTerm, selectedSubjectId, selectedType, selectedDifficulty, institute?.id]);

    const selectableOnPage = useMemo(
        () => questions.filter((q) => !existingIdsSet.has(q.id)),
        [questions, existingIdsSet]
    );

    const areAllOnPageSelected =
        selectableOnPage.length > 0 &&
        selectableOnPage.every((q) => pickedIds.has(q.id));

    const handleToggle = (question) => {
        if (existingIdsSet.has(question.id)) return;
        setPickedIds((prev) => {
            const next = new Set(prev);
            if (next.has(question.id)) {
                next.delete(question.id);
            } else {
                next.add(question.id);
            }
            return next;
        });
    };

    const handleToggleAllOnPage = () => {
        setPickedIds((prev) => {
            const next = new Set(prev);
            if (areAllOnPageSelected) {
                selectableOnPage.forEach((q) => next.delete(q.id));
            } else {
                selectableOnPage.forEach((q) => next.add(q.id));
            }
            return next;
        });
    };

    const handleConfirmAdd = async () => {
        if (pickedIds.size === 0 || isAdding) return;
        setIsAdding(true);
        try {
            await onSelect(Array.from(pickedIds));
            setPickedIds(new Set());
        } finally {
            setIsAdding(false);
        }
    };

    const hasActiveFilters =
        selectedSubjectId !== 'all' ||
        selectedType !== 'all' ||
        selectedDifficulty !== 'all' ||
        Boolean(searchTerm.trim());

    const resetFilters = () => {
        setSelectedSubjectId('all');
        setSelectedType('all');
        setSelectedDifficulty('all');
        setSearchTerm('');
        setPage(1);
    };

    const totalPages = Math.max(1, Math.ceil((totalCount || 0) / limit));

    return (
        <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3.5">
            {/* Header & Filters */}
            <div className="flex flex-col gap-3">
                <div className="flex flex-wrap justify-between items-center gap-2">
                    <h3 className="m-0 text-base font-bold text-slate-800 flex items-center gap-2">
                        <Filter size={16} className="text-blue-600" />
                        Browse Question Bank
                    </h3>
                    {hasActiveFilters && (
                        <button
                            type="button"
                            onClick={resetFilters}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer transition-colors"
                        >
                            <X size={13} />
                            Reset Filters
                        </button>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {/* Subject Filter */}
                    <select
                        value={selectedSubjectId}
                        onChange={(e) => {
                            setSelectedSubjectId(e.target.value);
                            setPage(1);
                        }}
                        className="py-2 px-3 border border-slate-300 rounded-lg text-sm bg-white text-slate-700 outline-none focus:border-blue-500"
                    >
                        <option value="all">All Subjects</option>
                        {subjects.map((subj) => (
                            <option key={subj.id} value={subj.id}>
                                {subj.name}
                            </option>
                        ))}
                    </select>

                    {/* Question Type Filter */}
                    <select
                        value={selectedType}
                        onChange={(e) => {
                            setSelectedType(e.target.value);
                            setPage(1);
                        }}
                        className="py-2 px-3 border border-slate-300 rounded-lg text-sm bg-white text-slate-700 outline-none focus:border-blue-500"
                    >
                        <option value="all">All Types</option>
                        <option value="MCQ">MCQ</option>
                        <option value="MSQ">MSQ</option>
                        <option value="NAT">NAT</option>
                    </select>

                    {/* Difficulty Filter */}
                    <select
                        value={selectedDifficulty}
                        onChange={(e) => {
                            setSelectedDifficulty(e.target.value);
                            setPage(1);
                        }}
                        className="py-2 px-3 border border-slate-300 rounded-lg text-sm bg-white text-slate-700 outline-none focus:border-blue-500"
                    >
                        <option value="all">All Difficulties</option>
                        <option value="Easy">Easy</option>
                        <option value="Medium">Medium</option>
                        <option value="Hard">Hard</option>
                    </select>

                    {/* Search Box */}
                    <div className="relative flex">
                        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search questions..."
                            value={searchTerm}
                            onChange={(e) => {
                                setSearchTerm(e.target.value);
                                setPage(1);
                            }}
                            className="w-full py-2 pl-9 pr-3 border border-slate-300 rounded-lg text-sm outline-none focus:border-blue-500"
                        />
                    </div>
                </div>
            </div>

            {/* Questions Table */}
            <div className="max-h-[420px] overflow-y-auto border border-slate-200 rounded-lg">
                {loading ? (
                    <div className="p-8 text-center text-slate-500 text-sm">Loading questions...</div>
                ) : questions.length === 0 ? (
                    <div className="p-8 text-center text-slate-500 text-sm">
                        No questions found matching the selected filters.
                    </div>
                ) : (
                    <table className="w-full border-collapse">
                        <thead className="sticky top-0 bg-slate-50 z-[1]">
                            <tr>
                                <th className="p-3 text-left border-b border-slate-200 w-10">
                                    <input
                                        type="checkbox"
                                        checked={areAllOnPageSelected}
                                        onChange={handleToggleAllOnPage}
                                        title="Select all on this page"
                                        className="cursor-pointer w-4 h-4 accent-blue-600"
                                    />
                                </th>
                                <th className="p-3 text-left border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-600">
                                    Question
                                </th>
                                <th className="p-3 text-left border-b border-slate-200 w-[100px] text-xs font-bold uppercase tracking-wider text-slate-600">
                                    Type
                                </th>
                                <th className="p-3 text-left border-b border-slate-200 w-[100px] text-xs font-bold uppercase tracking-wider text-slate-600">
                                    Difficulty
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {questions.map((q) => {
                                const alreadyInExam = existingIdsSet.has(q.id);
                                const isChecked = alreadyInExam || pickedIds.has(q.id);
                                const subjectName = q.subjects?.name || q.subject?.name;

                                return (
                                    <tr
                                        key={q.id}
                                        onClick={() => handleToggle(q)}
                                        className={`border-b border-slate-100 transition-colors ${
                                            alreadyInExam
                                                ? 'bg-slate-50/70 opacity-65'
                                                : isChecked
                                                    ? 'bg-blue-50/50 cursor-pointer'
                                                    : 'hover:bg-slate-50 cursor-pointer'
                                        }`}
                                    >
                                        <td className="p-3 align-top" onClick={(e) => e.stopPropagation()}>
                                            <input
                                                type="checkbox"
                                                checked={isChecked}
                                                disabled={alreadyInExam}
                                                onChange={() => handleToggle(q)}
                                                className="cursor-pointer w-4 h-4 accent-blue-600 disabled:cursor-not-allowed"
                                            />
                                        </td>
                                        <td className="p-3">
                                            <div className="font-medium text-sm text-slate-800 mb-1">
                                                <MathText>{q.question_text}</MathText>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                                {subjectName && (
                                                    <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold border border-indigo-100">
                                                        {subjectName}
                                                    </span>
                                                )}
                                                {alreadyInExam && (
                                                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
                                                        Already in Exam
                                                    </span>
                                                )}
                                                {q.tags?.length > 0 && (
                                                    <span className="text-slate-500">
                                                        {q.tags.map((t) => t.tag_name).join(', ')}
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="p-3 align-top">
                                            <span className="py-1 px-2 rounded bg-sky-100 text-sky-700 text-xs font-semibold">
                                                {q.question_type}
                                            </span>
                                        </td>
                                        <td className="p-3 align-top">
                                            <span
                                                className={`py-1 px-2 rounded text-xs font-semibold ${
                                                    q.difficulty_level === 'Easy'
                                                        ? 'bg-green-100 text-green-700'
                                                        : q.difficulty_level === 'Medium'
                                                            ? 'bg-yellow-100 text-yellow-700'
                                                            : 'bg-red-100 text-red-700'
                                                }`}
                                            >
                                                {q.difficulty_level}
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </div>

            {/* Footer: Pagination + Add Selected */}
            <div className="flex flex-wrap justify-between items-center gap-3 pt-1 text-sm text-slate-600">
                <div className="flex items-center gap-3">
                    <span>
                        Showing {questions.length} of {totalCount} (Page {page} of {totalPages})
                    </span>
                    <select
                        value={limit}
                        onChange={(e) => {
                            setLimit(Number(e.target.value));
                            setPage(1);
                        }}
                        className="py-1 px-2 border border-slate-300 rounded-md text-xs bg-white"
                    >
                        <option value={10}>10 / page</option>
                        <option value={25}>25 / page</option>
                        <option value={50}>50 / page</option>
                        <option value={100}>100 / page</option>
                    </select>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        className="py-1.5 px-3 border border-slate-300 rounded-lg bg-white text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-50"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                        Previous
                    </button>
                    <button
                        type="button"
                        className="py-1.5 px-3 border border-slate-300 rounded-lg bg-white text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-50"
                        disabled={page >= totalPages || questions.length < limit}
                        onClick={() => setPage((p) => p + 1)}
                    >
                        Next
                    </button>
                    <button
                        type="button"
                        onClick={handleConfirmAdd}
                        disabled={pickedIds.size === 0 || isAdding}
                        className="inline-flex items-center gap-1.5 py-2 px-4 rounded-lg bg-blue-600 text-white text-xs sm:text-sm font-bold hover:bg-blue-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <Plus size={15} />
                        {isAdding
                            ? 'Adding...'
                            : `Add ${pickedIds.size} Question${pickedIds.size !== 1 ? 's' : ''} to Exam`}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default QuestionSelector;
