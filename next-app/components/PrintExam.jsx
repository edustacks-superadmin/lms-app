'use client';

import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { getExamQuestionsWithOptions, getExamById } from '../app/actions/exam';
import MathText from './MathText';
import { Printer, X, CheckCircle, HelpCircle, BookOpen, Phone } from 'lucide-react';

const PrintExam = ({ examId }) => {
    const searchParams = useSearchParams();
    const [exam, setExam] = useState(null);
    const [questions, setQuestions] = useState([]);
    const [loading, setLoading] = useState(true);

    // Initial preferences from URL
    const [showQuestionText, setShowQuestionText] = useState(searchParams.get('show_question_text') !== '0');
    const [showOptions, setShowOptions] = useState(searchParams.get('show_options') !== '0');
    const [showAnswer, setShowAnswer] = useState(searchParams.get('show_answer') === '1');
    const [showExplanation, setShowExplanation] = useState(searchParams.get('show_explanation') === '1');
    const [showSubject, setShowSubject] = useState(searchParams.get('show_subject') === '1');
    const [showDifficulty, setShowDifficulty] = useState(searchParams.get('show_difficulty') === '1');

    useEffect(() => {
        const loadData = async () => {
            if (!examId) return;
            setLoading(true);
            try {
                // Pass isAdminView = true to include answers, is_correct, and explanations for print view
                const [examData, questionsData] = await Promise.all([
                    getExamById(examId),
                    getExamQuestionsWithOptions(examId, true)
                ]);
                setExam(examData);
                setQuestions(questionsData || []);
            } catch (error) {
                console.error('Error loading print data:', error);
            } finally {
                setLoading(false);
            }
        };
        loadData();
    }, [examId]);

    // Helper to resolve the correct answer label (e.g. 'A', 'B', 'C', 'D')
    const getCorrectAnswerLabel = (q) => {
        if (!q) return '';
        // 1. Check options for is_correct flag
        const correctOpts = (q.options || []).filter(o => o.is_correct);
        if (correctOpts.length > 0) {
            return correctOpts.map(o => (o.option_label || '').toUpperCase()).join(', ');
        }
        // 2. Check q.answer directly
        if (q.answer && String(q.answer).trim()) {
            return String(q.answer).trim().toUpperCase();
        }
        return '';
    };

    // Helper to get the correct option text
    const getCorrectOptionText = (q) => {
        if (!q) return '';
        const correctOpt = (q.options || []).find(o => o.is_correct);
        if (correctOpt && correctOpt.option_text) {
            return correctOpt.option_text;
        }
        const ansLabel = getCorrectAnswerLabel(q);
        if (ansLabel) {
            const opt = (q.options || []).find(o => (o.option_label || '').toUpperCase() === ansLabel);
            if (opt && opt.option_text) return opt.option_text;
        }
        return '';
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 text-slate-600">
                <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                <div className="text-base font-semibold">Generating print layout & solutions...</div>
                <div className="text-xs text-slate-400">Loading questions, math equations, and answer keys</div>
            </div>
        );
    }

    if (!exam) {
        return (
            <div className="max-w-md mx-auto my-20 p-8 bg-white rounded-xl shadow-sm text-center border border-slate-200">
                <HelpCircle size={40} className="mx-auto text-amber-500 mb-3" />
                <h2 className="text-xl font-bold text-slate-800 mb-2">Exam Not Found</h2>
                <p className="text-sm text-slate-500 mb-5">The requested examination could not be loaded.</p>
                <button
                    onClick={() => window.close()}
                    className="px-5 py-2 bg-slate-800 text-white rounded-lg text-sm font-medium hover:bg-slate-700 transition-colors"
                >
                    Close Window
                </button>
            </div>
        );
    }

    const documentSubtitle = (showAnswer && showExplanation)
        ? 'QUESTION PAPER WITH DETAILED SOLUTIONS & ANSWER KEY'
        : showAnswer
            ? 'QUESTION PAPER & OFFICIAL ANSWER KEY'
            : 'OFFICIAL QUESTION PAPER';

    return (
        <div className="min-h-screen bg-slate-100/70 py-4 sm:py-6 print:bg-white print:py-0">
            {/* Space-Efficient Print Styles */}
            <style dangerouslySetInnerHTML={{
                __html: `
                @media print {
                    @page {
                        size: A4;
                        margin: 10mm 12mm 12mm 12mm;
                    }
                    html, body {
                        background: #ffffff !important;
                        color: #0f172a !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                        font-size: 10pt !important;
                        line-height: 1.4 !important;
                        min-height: 0 !important;
                        height: auto !important;
                    }
                    .no-print {
                        display: none !important;
                    }
                    .print-sheet {
                        box-shadow: none !important;
                        border: none !important;
                        padding: 0 !important;
                        margin: 0 !important;
                        max-width: 100% !important;
                        width: 100% !important;
                        background: transparent !important;
                    }
                    .print-table {
                        width: 100% !important;
                        border-collapse: collapse !important;
                        border: none !important;
                    }
                    .print-table > tbody > tr > td {
                        padding: 0 !important;
                        border: none !important;
                        vertical-align: top !important;
                    }
                    .print-table > tfoot {
                        display: table-footer-group !important;
                    }
                    .print-table > tfoot > tr > td {
                        padding: 0 !important;
                        border: none !important;
                    }
                    .page-footer-container {
                        border-top: 1px solid #94a3b8 !important;
                        padding-top: 4px !important;
                        padding-bottom: 2px !important;
                        margin-top: 6px !important;
                        background: #ffffff !important;
                    }
                    .print-header {
                        padding-bottom: 6px !important;
                        margin-bottom: 10px !important;
                        border-bottom: 2px solid #0f172a !important;
                    }
                    .question-card {
                        break-inside: auto !important;
                        page-break-inside: auto !important;
                        margin-bottom: 12px !important;
                        padding-bottom: 10px !important;
                        border-bottom: 1px dashed #cbd5e1 !important;
                    }
                    .question-header-block {
                        break-inside: avoid !important;
                        page-break-inside: avoid !important;
                    }
                    .options-grid {
                        break-inside: avoid !important;
                        page-break-inside: avoid !important;
                        margin-top: 4px !important;
                        gap: 4px !important;
                    }
                    .solution-box {
                        break-inside: auto !important;
                        page-break-inside: auto !important;
                        background-color: #f8fafc !important;
                        border: 1px solid #cbd5e1 !important;
                        padding: 6px 10px !important;
                        margin-top: 6px !important;
                        border-radius: 6px !important;
                    }
                    p {
                        margin: 2px 0 3px 0 !important;
                    }
                    .katex-display-container,
                    .katex-container:has(.katex-display) {
                        display: block !important;
                        margin: 2px 0 !important;
                    }
                    .katex-display-container + .katex-display-container {
                        margin-top: 1px !important;
                    }
                    .katex-display-container + br,
                    br + .katex-display-container,
                    .katex-display + br,
                    br + .katex-display {
                        display: none !important;
                    }
                    .katex-display {
                        margin: 0 !important;
                        padding: 1px 0 !important;
                    }
                    .katex {
                        font-size: 1em !important;
                    }
                    .solution-box p {
                        margin: 2px 0 !important;
                    }
                    .solution-box br + br {
                        display: none !important;
                    }
                    .option-highlight-print {
                        background-color: #f0fdf4 !important;
                        border-color: #86efac !important;
                        color: #166534 !important;
                    }
                }

                @media screen {
                    .print-sheet {
                        max-width: 900px;
                        margin-left: auto;
                        margin-right: auto;
                        box-shadow: 0 4px 20px -2px rgba(0, 0, 0, 0.08), 0 2px 6px -1px rgba(0, 0, 0, 0.04);
                    }
                }
            ` }} />

            {/* Interactive Screen Controls (Hidden during print) */}
            <div className="no-print fixed top-4 right-4 z-50 flex items-center gap-2 bg-white/95 backdrop-blur-md p-2 rounded-2xl shadow-lg border border-slate-200/80">
                <div className="hidden md:flex items-center gap-1.5 px-3 py-1 bg-slate-100 rounded-xl text-xs font-medium text-slate-700">
                    <label className="flex items-center gap-1 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={showAnswer}
                            onChange={(e) => setShowAnswer(e.target.checked)}
                            className="rounded text-blue-600 focus:ring-0"
                        />
                        <span>Answers</span>
                    </label>
                    <span className="text-slate-300">|</span>
                    <label className="flex items-center gap-1 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={showExplanation}
                            onChange={(e) => setShowExplanation(e.target.checked)}
                            className="rounded text-blue-600 focus:ring-0"
                        />
                        <span>Solutions</span>
                    </label>
                </div>

                <button
                    onClick={() => window.print()}
                    className="flex items-center gap-2 py-2 px-5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl font-semibold text-xs sm:text-sm shadow-md hover:from-blue-700 hover:to-indigo-700 transition-all cursor-pointer"
                    title="Print or Export as PDF"
                >
                    <Printer size={16} />
                    <span>Print / Save PDF</span>
                </button>

                <button
                    onClick={() => window.close()}
                    className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                    title="Close preview"
                >
                    <X size={18} />
                </button>
            </div>

            {/* Printable Document Paper */}
            <div className="print-sheet bg-white rounded-2xl p-6 sm:p-10 text-slate-900 border border-slate-200/80">
                <table className="print-table w-full border-collapse">
                    <tbody>
                        <tr>
                            <td className="align-top p-0 border-0">
                                {/* Compact Academy & Exam Header (First Page) */}
                                <header className="print-header text-center pb-4 border-b-2 border-slate-800 mb-5">
                                    <div className="inline-block px-2.5 py-0.5 bg-slate-900 text-white text-[10px] font-bold tracking-widest uppercase rounded mb-1">
                                        MAHESH IES ACADEMY
                                    </div>
                                    <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mb-1">
                                        {exam.title}
                                    </h1>
                                    <div className="text-[11px] sm:text-xs font-semibold tracking-wide text-blue-700 uppercase mb-2.5">
                                        {documentSubtitle}
                                    </div>

                                    {/* Compact Metadata Strip */}
                                    <div className="inline-flex items-center justify-center gap-4 sm:gap-8 bg-slate-50 rounded-lg border border-slate-200 py-1.5 px-4 text-xs font-semibold text-slate-700">
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-[10px] uppercase text-slate-400 font-bold">Total Marks:</span>
                                            <span className="font-bold text-slate-900">{exam.total_marks || questions.length}</span>
                                        </div>
                                        <span className="text-slate-300">•</span>
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-[10px] uppercase text-slate-400 font-bold">Duration:</span>
                                            <span className="font-bold text-slate-900">{exam.duration_minutes || 60} Mins</span>
                                        </div>
                                        <span className="text-slate-300">•</span>
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-[10px] uppercase text-slate-400 font-bold">Questions:</span>
                                            <span className="font-bold text-slate-900">{questions.length}</span>
                                        </div>
                                    </div>

                                    {exam.description && (
                                        <div className="mt-2 text-xs text-slate-500 italic max-w-xl mx-auto">
                                            <MathText>{exam.description}</MathText>
                                        </div>
                                    )}
                                </header>

                                {/* Questions List */}
                                <main className="space-y-4 print:space-y-0">
                                    {questions.map((qItem, index) => {
                                        const q = qItem.questions;
                                        if (!q) return null;

                                        const correctAnsLabel = getCorrectAnswerLabel(q);
                                        const correctOptText = getCorrectOptionText(q);

                                        return (
                                            <article
                                                key={qItem.id || index}
                                                className="question-card group pb-3 border-b border-slate-200/90 last:border-b-0"
                                            >
                                                {/* Question Header Block (Avoid page-break inside this block) */}
                                                <div className="question-header-block">
                                                    <div className="flex items-start justify-between gap-2.5 mb-1.5">
                                                        <div className="flex items-start gap-2 flex-1 min-w-0">
                                                            <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-slate-900 text-white font-bold text-[11px] shrink-0 mt-0.5">
                                                                {index + 1}
                                                            </span>
                                                            <div className="flex-1 min-w-0 font-medium text-slate-900 text-[13.5px] sm:text-[14.5px] leading-snug">
                                                                {showQuestionText && (
                                                                    <MathText formatQuestion>{q.question_text}</MathText>
                                                                )}
                                                                {!showQuestionText && showAnswer && (
                                                                    <div className="flex items-center gap-2 font-semibold text-emerald-700">
                                                                        <span>Correct Answer: Option ({correctAnsLabel || 'N/A'})</span>
                                                                        {correctOptText && (
                                                                            <div className="font-normal text-emerald-800">
                                                                                <MathText>{correctOptText}</MathText>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>

                                                        {/* Marks & Metadata Pill */}
                                                        <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-semibold text-slate-500 pt-0.5">
                                                            {(() => {
                                                                const rawMarks = (qItem.marks !== undefined && qItem.marks !== null) 
                                                                    ? Number(qItem.marks) 
                                                                    : (q.marks !== undefined && q.marks !== null ? Number(q.marks) : Number(exam?.marks_per_question || 1));
                                                                return (
                                                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-semibold">
                                                                        {rawMarks} {rawMarks === 1 ? 'Mark' : 'Marks'}
                                                                    </span>
                                                                );
                                                            })()}
                                                            {showSubject && q.subjects?.name && (
                                                                <span className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700">
                                                                    {q.subjects.name}
                                                                </span>
                                                            )}
                                                            {showDifficulty && q.difficulty && (
                                                                <span className="px-1.5 py-0.5 rounded bg-slate-50 border border-slate-200 text-slate-600 capitalize">
                                                                    {q.difficulty}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Options Grid (Kept together cleanly) */}
                                                {showOptions && q.options && q.options.length > 0 && (
                                                    <div className="options-grid ml-7 mt-2 grid grid-cols-1 md:grid-cols-2 gap-1.5">
                                                        {q.options
                                                            .sort((a, b) => (a.option_label || '').localeCompare(b.option_label || ''))
                                                            .map((opt) => {
                                                                const isThisCorrect = Boolean(
                                                                    opt.is_correct ||
                                                                    (correctAnsLabel && (opt.option_label || '').toUpperCase() === correctAnsLabel)
                                                                );

                                                                return (
                                                                    <div
                                                                        key={opt.id}
                                                                        className={`flex items-start gap-2 py-1 px-2 rounded border text-xs sm:text-[13px] leading-tight transition-colors ${
                                                                            showAnswer && isThisCorrect
                                                                                ? 'option-highlight-print bg-emerald-50/70 border-emerald-300 text-emerald-900 font-medium'
                                                                                : 'bg-white border-slate-200 text-slate-700'
                                                                        }`}
                                                                    >
                                                                        <span className={`inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-bold shrink-0 mt-0.5 ${
                                                                            showAnswer && isThisCorrect
                                                                                ? 'bg-emerald-600 text-white'
                                                                                : 'bg-slate-100 text-slate-600 border border-slate-300'
                                                                        }`}>
                                                                            {(opt.option_label || '').toUpperCase()}
                                                                        </span>
                                                                        <div className="flex-1 min-w-0">
                                                                            <MathText>{opt.option_text}</MathText>
                                                                        </div>
                                                                        {showAnswer && isThisCorrect && (
                                                                            <CheckCircle size={13} className="text-emerald-600 shrink-0 mt-0.5" />
                                                                        )}
                                                                    </div>
                                                                );
                                                            })}
                                                    </div>
                                                )}

                                                {/* Solution & Answer Section */}
                                                {( (!showOptions && showAnswer) || (showExplanation && q.explanation) ) && (
                                                    <div className="ml-7 mt-2 space-y-1.5">
                                                        {/* Standalone Answer Bar ONLY if options are not displayed */}
                                                        {!showOptions && showAnswer && (
                                                            <div className="inline-flex items-center gap-1.5 py-0.5 px-2.5 rounded bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-bold">
                                                                <CheckCircle size={13} className="text-emerald-600 shrink-0" />
                                                                <span>Correct Answer: Option ({correctAnsLabel || 'N/A'})</span>
                                                                {correctOptText && (
                                                                    <div className="font-normal text-emerald-800 border-l border-emerald-300 pl-2">
                                                                        <MathText>{correctOptText}</MathText>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}

                                                        {/* Detailed Explanation Box (Can break naturally without forcing a giant white gap) */}
                                                        {showExplanation && q.explanation && (
                                                            <div className="solution-box rounded-lg bg-slate-50 border border-slate-200/90 p-2.5 sm:p-3 text-xs sm:text-[12.5px] text-slate-800 leading-normal">
                                                                <div className="flex items-center gap-1.5 font-bold text-slate-900 mb-1 text-[11px] uppercase tracking-wider">
                                                                    <BookOpen size={13} className="text-blue-600 shrink-0" />
                                                                    <span>Detailed Solution & Explanation:</span>
                                                                </div>
                                                                <div className="prose prose-sm max-w-none text-slate-700">
                                                                    <MathText>{q.explanation}</MathText>
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </article>
                                        );
                                    })}
                                </main>
                            </td>
                        </tr>
                    </tbody>

                    {/* Running Footer Repeated on Every Page */}
                    <tfoot className="print:table-footer-group">
                        <tr>
                            <td className="p-0 border-0">
                                <div className="page-footer-container mt-6 print:mt-2 pt-2.5 pb-1 border-t border-slate-300 text-xs text-slate-600 flex items-center justify-between gap-2 bg-white">
                                    <div className="flex items-center gap-1.5 font-semibold text-slate-800 text-[11px] sm:text-xs">
                                        <span>Mahesh IES Academy</span>
                                        <span className="text-slate-400">•</span>
                                        <span className="font-normal text-slate-600">Best Coaching Academy for Engineers</span>
                                    </div>
                                    <div className="flex items-center gap-1 font-bold text-slate-900 bg-slate-50 print:bg-transparent px-2.5 py-0.5 print:p-0 rounded border border-slate-200 print:border-0 text-[11px] sm:text-[11.5px]">
                                        <Phone size={12} className="text-blue-600" />
                                        <span>Phone / WhatsApp: +91 7658951142</span>
                                    </div>
                                </div>
                            </td>
                        </tr>
                    </tfoot>
                </table>
            </div>
        </div>
    );
};

export default PrintExam;
