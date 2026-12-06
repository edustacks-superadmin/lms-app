'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { Plus, Search, FileDown, Edit2, Trash2, CheckCircle, FileUp, FileQuestion, Target, Hash } from 'lucide-react';
import { useInstitute } from '../context/InstituteContext';
import { useQuestions } from '../context/QuestionContext';
import { useSubjects } from '../context/SubjectContext';
import { useQuestionFolders } from '../context/QuestionFolderContext';
import MathText from './MathText';
import QuestionUsages from './QuestionUsages';
import AdvancedPagination from './AdvancedPagination';
import * as XLSX from 'xlsx';
import { isNatQuestion, parseNatTarget, formatNatAnswerDisplay, resolveMarks } from '../utils/natEvaluator';
import { buildGoogleQuestionSearchUrl } from '../utils/googleQuestionSearch';

const sortOptions = (options) => {
    if (!options || !Array.isArray(options)) return [];
    return [...options].sort((a, b) => {
        if (a.option_order != null && b.option_order != null && a.option_order !== b.option_order) {
            return Number(a.option_order) - Number(b.option_order);
        }
        const labelA = (a.option_label || '').toLowerCase();
        const labelB = (b.option_label || '').toLowerCase();
        return labelA.localeCompare(labelB);
    });
};

const stripExplanationHeader = (text) => {
    if (!text || typeof text !== 'string') return text;
    return text
        .replace(/^\s*<p[^>]*>\s*<(?:strong|b)>\s*Explanation\s*[:\-]?\s*<\/(?:strong|b)>\s*(?:<br\s*\/?>)?\s*/i, '<p>')
        .replace(/^\s*<p[^>]*>\s*<(?:strong|b)>\s*Explanation\s*[:\-]?\s*<\/(?:strong|b)>\s*<\/p>\s*/i, '')
        .replace(/^\s*<p[^>]*>\s*Explanation\s*[:\-]?\s*<\/p>\s*/i, '')
        .replace(/^\s*(?:\*\*)?Explanation\s*[:\-]?(?:\*\*)?\s*(?:<br\s*\/?>)?\s*/i, '')
        .trim();
};

const QuestionList = () => {
    const router = useRouter();
    const { institute } = useInstitute();
    const { questions, totalCount, fetchQuestions, deleteQuestion, loading, error } = useQuestions();
    const { subjects, fetchSubjects } = useSubjects();
    const { getQuestionsUsage, fetchFolders } = useQuestionFolders();
    const [questionUsage, setQuestionUsage] = useState({});

    const [currentPage, setCurrentPage] = useState(1);
    const [perPage, setPerPage] = useState(50);
    const [searchTerm, setSearchTerm] = useState('');
    const searchParams = useSearchParams();
    const pathname = usePathname();

    // Init page from URL
    useEffect(() => {
        const pageParam = searchParams.get('page');
        if (pageParam) {
            setCurrentPage(parseInt(pageParam));
        }
    }, []);

    const [filters, setFilters] = useState(() => ({
        subjectId: searchParams.get('subjectId'),
        questionType: searchParams.get('type'),
        difficultyLevel: searchParams.get('difficulty'),
        folderId: searchParams.get('folderId'),
        tags: searchParams.get('tags')
    }));

    useEffect(() => {
        fetchSubjects();
    }, []);

    // Sync filters with URL without triggering duplicate mount fetches
    useEffect(() => {
        const nextFilters = {
            subjectId: searchParams.get('subjectId'),
            questionType: searchParams.get('type'),
            difficultyLevel: searchParams.get('difficulty'),
            folderId: searchParams.get('folderId'),
            tags: searchParams.get('tags')
        };
        setFilters((prev) => (
            prev.subjectId === nextFilters.subjectId &&
            prev.questionType === nextFilters.questionType &&
            prev.difficultyLevel === nextFilters.difficultyLevel &&
            prev.folderId === nextFilters.folderId &&
            prev.tags === nextFilters.tags
                ? prev
                : nextFilters
        ));
    }, [searchParams]);

    useEffect(() => {
        if (institute?.id) {
            fetchQuestions({
                page: currentPage,
                perPage,
                search: searchTerm,
                ...filters
            });
            fetchFolders();
        }
    }, [currentPage, perPage, filters, institute?.id]);

    useEffect(() => {
        const fetchUsage = async () => {
            if (questions.length > 0) {
                const questionIds = questions.map(q => q.id);
                const result = await getQuestionsUsage(questionIds);

                if (result.success && result.data) {
                    const usageMap = {};
                    result.data.forEach(item => {
                        if (!usageMap[item.question_id]) {
                            usageMap[item.question_id] = [];
                        }
                        usageMap[item.question_id].push(item);
                    });
                    setQuestionUsage(usageMap);
                }
            } else {
                setQuestionUsage({});
            }
        };

        fetchUsage();
    }, [questions]);

    const handleDelete = async (id) => {
        if (window.confirm('Are you sure you want to delete this question?')) {
            await deleteQuestion(id);
            fetchQuestions({ page: currentPage, perPage, search: searchTerm, ...filters });
        }
    };

    const handleExport = () => {
        const dataToExport = questions.map(q => {
            const options = q.options || [];
            const optionA = options.find(opt => opt.option_label === 'A')?.option_text || '';
            const optionB = options.find(opt => opt.option_label === 'B')?.option_text || '';
            const optionC = options.find(opt => opt.option_label === 'C')?.option_text || '';
            const optionD = options.find(opt => opt.option_label === 'D')?.option_text || '';
            const correctOption = options.find(opt => opt.is_correct);
            const correctAnswer = correctOption ? `${correctOption.option_label}) ${correctOption.option_text}` : '';

            return {
                'Question #': q.id,
                'Question Text': q.question_text || '',
                'Question Type': q.question_type || '',
                'Option A': optionA,
                'Option B': optionB,
                'Option C': optionC,
                'Option D': optionD,
                'Correct Answer': correctAnswer,
                'Explanation': q.explanation || '',
                'Subject': q.subject?.name || q.subjects?.name || '',
                'Difficulty': q.difficulty_level || '',
                'Tags': q.tags?.map(t => t.tag_name).join(', ') || '',
                'Created At': new Date(q.created_at).toLocaleDateString()
            };
        });

        const worksheet = XLSX.utils.json_to_sheet(dataToExport);
        const columnWidths = [{ wch: 10 }, { wch: 50 }, { wch: 12 }, { wch: 40 }, { wch: 40 }, { wch: 40 }, { wch: 40 }, { wch: 40 }, { wch: 50 }, { wch: 20 }, { wch: 12 }, { wch: 30 }, { wch: 15 }];
        worksheet['!cols'] = columnWidths;

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Questions");

        const today = new Date().toISOString().split('T')[0];
        XLSX.writeFile(workbook, `Questions_Export_${today}.xlsx`);
    };

    const totalPages = Math.ceil(totalCount / perPage);
    const currentUrl = `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ''}`;

    const handlePageChange = (newPage) => {
        setCurrentPage(newPage);
        const params = new URLSearchParams(searchParams.toString());
        params.set('page', newPage.toString());
        router.push(`${pathname}?${params.toString()}`);
    };

    return (
        <div className="space-y-4 sm:space-y-6 animate-in fade-in slide-in-from-bottom-5 duration-300 w-full min-w-0">
            {/* Header Section */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 w-full">
                <div className="flex items-center gap-2.5 sm:gap-3">
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Questions</h1>
                    <span className="inline-flex items-center px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full text-xs sm:text-sm font-semibold bg-blue-100 text-blue-800">
                        {totalCount} Total
                    </span>
                </div>

                <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 w-full md:w-auto">
                    <div className="relative flex-1 sm:flex-initial">
                        <Search
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
                            size={16}
                            onClick={() => fetchQuestions({ page: 1, perPage, search: searchTerm, ...filters })}
                        />
                        <input
                            type="text"
                            placeholder="Search questions..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    setCurrentPage(1);
                                    fetchQuestions({ page: 1, perPage, search: searchTerm, ...filters });
                                }
                            }}
                            className="pl-9 pr-4 py-2 w-full sm:w-64 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors"
                        />
                    </div>
                    <div className="grid grid-cols-3 sm:flex items-center gap-2">
                        <button
                            onClick={() => router.push('/questions/bulk-upload')}
                            className="flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2 bg-amber-500 text-white font-medium rounded-lg hover:bg-amber-600 transition-colors shadow-sm text-xs sm:text-sm cursor-pointer"
                        >
                            <FileUp size={15} />
                            <span className="truncate">Bulk Upload</span>
                        </button>
                        <button
                            onClick={() => router.push('/questions/create')}
                            className="flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors shadow-sm text-xs sm:text-sm cursor-pointer"
                        >
                            <Plus size={15} />
                            <span className="truncate">Add Question</span>
                        </button>
                        <button
                            onClick={handleExport}
                            className="flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2 bg-white border border-slate-300 text-slate-700 font-medium rounded-lg hover:bg-slate-50 transition-colors shadow-sm text-xs sm:text-sm cursor-pointer"
                        >
                            <FileDown size={15} />
                            <span className="truncate">Export</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Questions List Container */}
            {loading ? (
                <div className="flex flex-col items-center justify-center min-h-[300px] sm:min-h-[400px]">
                    <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4"></div>
                    <p className="text-slate-500 font-medium text-sm">Loading questions...</p>
                </div>
            ) : (
                <div className="space-y-3.5 sm:space-y-4">
                    {questions.map((question, index) => (
                        <div
                            key={question.id}
                            className="group bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-blue-200 transition-all overflow-hidden w-full min-w-0"
                        >
                            <div className="p-3.5 sm:p-6 min-w-0">
                                {/* Header Row */}
                                <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-3 sm:mb-4">
                                    <span className="text-xs sm:text-sm font-bold text-slate-900 bg-slate-100 px-2 sm:px-2.5 py-0.5 rounded-md min-w-[32px] sm:min-w-[36px] text-center border border-slate-200 shrink-0">
                                        {index + 1 + (currentPage - 1) * perPage}
                                    </span>
                                    <a
                                        href={`/questions/edit/${question.id}?returnUrl=${encodeURIComponent(currentUrl)}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-md text-[11px] sm:text-xs font-mono font-bold bg-slate-100 text-slate-700 hover:text-blue-600 hover:bg-blue-50 border border-slate-200 hover:border-blue-200 transition-colors shrink-0"
                                        title="Click to edit Question"
                                    >
                                        ID: #{question.id}
                                    </a>
                                    <span className={`inline-flex items-center px-2 sm:px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-bold uppercase tracking-wide shrink-0 ${
                                        isNatQuestion(question)
                                            ? 'bg-purple-100 text-purple-800 border border-purple-200'
                                            : 'bg-blue-50 text-blue-700 border border-blue-100'
                                    }`}>
                                        {isNatQuestion(question) ? 'NAT' : (question.question_type?.split(',')[0] || 'MCQ')}
                                    </span>
                                    <span className={`inline-flex items-center px-2 sm:px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-bold shrink-0 ${
                                        Number(resolveMarks(question)) === 2
                                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                                    }`} title="Question Marks">
                                        {Number(resolveMarks(question)) === 1 ? '1 Mark' : `${resolveMarks(question)} Marks`}
                                    </span>
                                    {(question.subjects?.name || question.subject) && (
                                        <span
                                            className="inline-flex items-center px-2 sm:px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100 max-w-full sm:max-w-md truncate"
                                            title={question.subjects?.name || question.subject?.name}
                                        >
                                            {question.subjects?.name || question.subject?.name}
                                        </span>
                                    )}
                                </div>

                                {/* Question Text */}
                                <div className="text-sm sm:text-base font-medium text-slate-800 leading-relaxed mb-4 sm:mb-5 min-w-0 break-words overflow-x-auto">
                                    <MathText formatQuestion>{question.question_text}</MathText>
                                </div>

                                {/* Options Grid or NAT Answer Box */}
                                {isNatQuestion(question) ? (
                                    <div className="mb-4 sm:mb-5 p-3 sm:p-3.5 bg-gradient-to-r from-purple-50/80 via-indigo-50/50 to-blue-50/40 border border-purple-200/90 rounded-xl flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                                        <div className="flex items-center gap-2.5">
                                            <span className="w-8 h-8 rounded-lg bg-purple-600 text-white flex items-center justify-center text-sm font-bold font-mono shadow-xs shrink-0">
                                                #
                                            </span>
                                            <div>
                                                <div className="text-[11px] font-bold uppercase tracking-wider text-purple-950 flex items-center gap-1.5">
                                                    <span>Numerical Answer Key (NAT)</span>
                                                    <span className="text-[10px] font-semibold text-purple-700 bg-purple-100/90 px-1.5 py-0.2 rounded border border-purple-200">
                                                        Fill In Blank
                                                    </span>
                                                </div>
                                                <div className="text-xs text-slate-600 mt-0.5">
                                                    {parseNatTarget(question)?.type === 'range' ? 'Accepted Inclusive Range:' : 'Correct Numerical Value:'}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border-2 border-purple-300 rounded-lg text-sm sm:text-base font-bold font-mono text-purple-950 shadow-xs">
                                                <Target size={15} className="text-purple-600 shrink-0" />
                                                {formatNatAnswerDisplay(question) || (question.answer ? String(question.answer) : 'N/A')}
                                            </span>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3 mb-4 sm:mb-5">
                                        {question.options && sortOptions(question.options).map((option) => (
                                            <div
                                                key={option.id}
                                                className={`
                                                    flex items-center gap-2.5 sm:gap-3 p-2.5 sm:p-3 rounded-lg border text-xs sm:text-sm min-w-0
                                                    ${option.is_correct
                                                        ? 'bg-emerald-50 border-emerald-200'
                                                        : 'bg-white border-slate-200 hover:border-slate-300'}
                                                `}
                                            >
                                                <span className={`
                                                    w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0
                                                    ${option.is_correct ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500'}
                                                `}>
                                                    {option.option_label}
                                                </span>
                                                <span className={`flex-1 min-w-0 break-words overflow-hidden ${option.is_correct ? 'text-emerald-800 font-medium' : 'text-slate-600'}`}>
                                                    <MathText>{option.option_text}</MathText>
                                                </span>
                                                {option.is_correct && <CheckCircle size={16} className="text-emerald-600 shrink-0" />}
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* Explanation Section */}
                                {question.explanation && (
                                    <div className="mb-4 sm:mb-5 p-3 sm:p-4 bg-slate-50 border border-slate-100 rounded-lg text-xs sm:text-sm text-slate-700 leading-relaxed min-w-0 break-words overflow-hidden">
                                        <span className="font-semibold text-slate-900 block mb-1">Explanation:</span>
                                        <MathText>{stripExplanationHeader(question.explanation)}</MathText>
                                    </div>
                                )}

                                {/* Footer Bar */}
                                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 sm:pt-4 border-t border-slate-100 text-xs sm:text-sm">
                                    <div className="flex flex-wrap items-center gap-2.5 sm:gap-4 text-slate-500">
                                        <div className="flex items-center gap-1">
                                            <span className="font-semibold text-slate-600">Marks:</span>
                                            <span>{resolveMarks(question)}</span>
                                        </div>
                                        {question.percentage_correct !== null && question.percentage_correct !== undefined && (
                                            <div className="flex items-center gap-1 text-emerald-600 font-semibold">
                                                <CheckCircle size={13} />
                                                <span>{question.percentage_correct}% Accuracy</span>
                                            </div>
                                        )}
                                        <QuestionUsages usages={questionUsage[question.id] || []} />
                                    </div>

                                    <div className="flex items-center gap-1.5 sm:gap-2 ml-auto">
                                        {(() => {
                                            const googleUrl = buildGoogleQuestionSearchUrl(
                                                question.question_text,
                                                isNatQuestion(question) ? [] : sortOptions(question.options)
                                            );
                                            if (!googleUrl) return null;
                                            return (
                                                <a
                                                    href={googleUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs sm:text-sm text-slate-600 hover:text-blue-600 font-medium rounded-lg hover:bg-blue-50 transition-colors cursor-pointer"
                                                    title="Search this question on Google"
                                                >
                                                    <Search size={13} /> <span>Google</span>
                                                </a>
                                            );
                                        })()}
                                        <a
                                            href={`/questions/edit/${question.id}?returnUrl=${encodeURIComponent(currentUrl)}`}
                                            onClick={(e) => {
                                                if (e.ctrlKey || e.metaKey || e.button === 1) return;
                                                e.preventDefault();
                                                router.push(`/questions/edit/${question.id}?returnUrl=${encodeURIComponent(currentUrl)}`);
                                            }}
                                            className="flex items-center gap-1 px-2.5 py-1.5 text-xs sm:text-sm text-blue-600 font-medium rounded-lg hover:bg-blue-50 transition-colors cursor-pointer"
                                            title="Edit Question (Ctrl+Click to open in new tab)"
                                        >
                                            <Edit2 size={13} /> <span>Edit</span>
                                        </a>
                                        <button
                                            onClick={() => handleDelete(question.id)}
                                            className="flex items-center gap-1 px-2.5 py-1.5 text-xs sm:text-sm text-red-600 font-medium rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                                        >
                                            <Trash2 size={13} /> <span>Delete</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}

                    {error && questions.length === 0 && (
                        <div className="bg-red-50 rounded-xl border border-red-200 p-8 sm:p-12 text-center">
                            <p className="text-base sm:text-lg text-red-700 font-semibold">Failed to load questions</p>
                            <p className="text-xs sm:text-sm text-red-600 mt-1">{error}</p>
                            <button
                                onClick={() => fetchQuestions({ page: currentPage, perPage, search: searchTerm, ...filters })}
                                className="mt-4 inline-flex items-center px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg transition-colors"
                            >
                                Retry
                            </button>
                        </div>
                    )}

                    {!error && !loading && questions.length === 0 && (
                        <div className="bg-white rounded-xl border border-slate-200 p-8 sm:p-16 text-center">
                            <div className="w-12 h-12 sm:w-16 sm:h-16 bg-slate-50 text-slate-300 rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm border border-slate-100">
                                <FileQuestion size={28} className="sm:w-8 sm:h-8" />
                            </div>
                            <p className="text-base sm:text-lg text-slate-500 font-medium">No questions found matching your criteria.</p>
                            <p className="text-xs sm:text-sm text-slate-400 mt-1">Try adjusting your search or filters.</p>
                        </div>
                    )}
                </div>
            )}

            {/* Pagination */}
            {totalCount > 0 && (
                <AdvancedPagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    totalItems={totalCount}
                    itemsPerPage={perPage}
                    onPageChange={handlePageChange}
                    onItemsPerPageChange={(newPerPage) => {
                        setPerPage(newPerPage);
                        setCurrentPage(1);
                    }}
                    pageSizeOptions={[50, 100, 200]}
                />
            )}
        </div>
    );
};

export default QuestionList;
