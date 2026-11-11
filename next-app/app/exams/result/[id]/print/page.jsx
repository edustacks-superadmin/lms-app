'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { Printer, ArrowLeft, CheckCircle, XCircle } from 'lucide-react';
import MathText from '../../../../../components/MathText';
import { supabase } from '../../../../../supabaseClient';
import { orderExamItems } from '../../../../../lib/examQuestionOrder';

export default function ExamReviewPrintPage({ params }) {
    const resolvedParams = React.use ? React.use(params) : params;
    const attemptId = resolvedParams?.id;
    const searchParams = useSearchParams();
    const router = useRouter();

    const includeCorrect = searchParams.get('correct') !== 'false';
    const includeIncorrect = searchParams.get('incorrect') !== 'false';
    const includeUnanswered = searchParams.get('unanswered') === 'true';
    const includeSolutions = searchParams.get('solutions') !== 'false';
    const autoPrint = searchParams.get('autoPrint') === 'true';

    const [loading, setLoading] = useState(true);
    const [attemptData, setAttemptData] = useState(null);
    const [questions, setQuestions] = useState([]);

    useEffect(() => {
        const fetchPrintData = async () => {
            if (!attemptId) return;
            try {
                // 1. Fetch Attempt
                const { data: attempt, error: attemptErr } = await supabase
                    .from('exam_attempts')
                    .select('*, exams(*)')
                    .eq('id', attemptId)
                    .single();

                if (attemptErr) throw attemptErr;

                let exam = attempt.exams;
                if (!exam && attempt.exam_id) {
                    const { data: examData } = await supabase
                        .from('exams')
                        .select('*')
                        .eq('id', attempt.exam_id)
                        .single();
                    exam = examData;
                }

                // 2. Fetch Student details
                const fallbackName = searchParams.get('studentName') || 'Student';
                let student = { name: fallbackName, email: '', phone: '' };

                let memberRecord = null;
                if (attempt.member_id) {
                    const { data: member, error: mErr } = await supabase
                        .from('members')
                        .select('display_name, first_name, last_name, email, phone_number, username')
                        .eq('id', attempt.member_id)
                        .maybeSingle();
                    if (!mErr && member) memberRecord = member;
                }

                if (!memberRecord && attempt.user_id) {
                    const { data: userMember, error: uErr } = await supabase
                        .from('members')
                        .select('display_name, first_name, last_name, email, phone_number, username')
                        .eq('auth_user_id', attempt.user_id)
                        .maybeSingle();
                    if (!uErr && userMember) memberRecord = userMember;
                }

                if (memberRecord) {
                    student = {
                        name: memberRecord.display_name ||
                            [memberRecord.first_name, memberRecord.last_name].filter(Boolean).join(' ') ||
                            memberRecord.username ||
                            memberRecord.email ||
                            fallbackName,
                        email: memberRecord.email || '',
                        phone: memberRecord.phone_number || ''
                    };
                }

                // 3. Fetch Answers (ordered by id ASC to preserve submission order for legacy randomized attempts)
                const { data: answersData } = await supabase
                    .from('exam_answers')
                    .select('*')
                    .eq('attempt_id', attempt.id)
                    .order('id', { ascending: true });
                const answers = answersData || [];

                // 4. Fetch Exam Questions and Options
                const { data: qLinks } = await supabase
                    .from('exam_questions')
                    .select('question_id, marks')
                    .eq('exam_id', attempt.exam_id)
                    .order('order', { ascending: true })
                    .order('id', { ascending: true });

                const orderedLinks = orderExamItems(qLinks || [], {
                    questionOrder: attempt.question_order,
                    answers,
                    randomizeQuestions: Boolean(exam?.randomize_questions),
                    getQuestionId: (link) => link?.question_id
                });

                const questionIds = orderedLinks.map(q => q.question_id);
                const marksMap = {};
                orderedLinks.forEach(q => {
                    marksMap[q.question_id] = q.marks || 1;
                });

                let processedQuestions = [];
                if (questionIds.length > 0) {
                    const { data: rawQuestionsData } = await supabase
                        .from('questions')
                        .select('id, question_text, explanation, subjects(name)')
                        .in('id', questionIds);

                    const questionMap = new Map((rawQuestionsData || []).map(q => [q.id, q]));
                    const questionsData = questionIds.map(qId => questionMap.get(qId)).filter(Boolean);

                    const { data: optionsData } = await supabase
                        .from('question_options')
                        .select('id, question_id, option_text, option_label, is_correct')
                        .in('question_id', questionIds);

                    const optionsByQ = {};
                    (optionsData || []).forEach(opt => {
                        if (!optionsByQ[opt.question_id]) optionsByQ[opt.question_id] = [];
                        optionsByQ[opt.question_id].push(opt);
                    });

                    processedQuestions = (questionsData || []).map((q, idx) => {
                        const answer = answers.find(a => a.question_id === q.id);
                        const sortedOptions = (optionsByQ[q.id] || []).sort((a, b) =>
                            (a.option_label || '').localeCompare(b.option_label || '')
                        );
                        const correctIndex = sortedOptions.findIndex(o => o.is_correct);

                        const userOptionIndex = (answer && answer.selected_option_index !== null && answer.selected_option_index !== undefined)
                            ? answer.selected_option_index
                            : (attempt.answers && attempt.answers[q.id] !== undefined ? attempt.answers[q.id] : null);

                        let status = 'unanswered';
                        if (userOptionIndex !== null && userOptionIndex !== undefined) {
                            if (answer && answer.is_correct !== null && answer.is_correct !== undefined) {
                                status = answer.is_correct ? 'correct' : 'incorrect';
                            } else {
                                status = userOptionIndex === correctIndex ? 'correct' : 'incorrect';
                            }
                        }

                        return {
                            id: q.id,
                            questionNumber: idx + 1,
                            questionText: q.question_text,
                            explanation: q.explanation,
                            subject: q.subjects?.name,
                            options: sortedOptions.map(o => o.option_text),
                            correctIndex: correctIndex,
                            userIndex: userOptionIndex,
                            status: status,
                            marks: marksMap[q.id] || 1
                        };
                    });
                }

                const totalMarks = attempt.total_marks || exam?.total_marks || processedQuestions.length;
                const score = attempt.score !== null && attempt.score !== undefined ? attempt.score : 0;
                const percentage = totalMarks > 0 ? ((score / totalMarks) * 100).toFixed(2) : 0;
                const totalCorrect = processedQuestions.filter(q => q.status === 'correct').length;
                const totalAttempted = processedQuestions.filter(q => q.status !== 'unanswered').length;
                const accuracy = totalAttempted > 0 ? ((totalCorrect / totalAttempted) * 100).toFixed(2) : 0;

                setAttemptData({
                    attempt: attempt,
                    exam: exam,
                    student: student,
                    score: score,
                    totalMarks: totalMarks,
                    percentage: percentage,
                    totalQuestions: processedQuestions.length,
                    totalAttempted: totalAttempted,
                    accuracy: accuracy,
                    duration: exam?.duration_minutes || 0,
                    submittedAt: attempt.submitted_at || attempt.started_at
                });

                setQuestions(processedQuestions);
            } catch (err) {
                console.error('Error fetching print data:', err);
            } finally {
                setLoading(false);
            }
        };

        fetchPrintData();
    }, [attemptId]);

    // Filter questions based on query params
    const filteredQuestions = useMemo(() => {
        return questions.filter(q => {
            if (q.status === 'correct' && includeCorrect) return true;
            if (q.status === 'incorrect' && includeIncorrect) return true;
            if (q.status === 'unanswered' && includeUnanswered) return true;
            return false;
        });
    }, [questions, includeCorrect, includeIncorrect, includeUnanswered]);

    // Handle auto-print
    useEffect(() => {
        if (!loading && autoPrint && filteredQuestions.length > 0) {
            const timer = setTimeout(() => {
                window.print();
            }, 600);
            return () => clearTimeout(timer);
        }
    }, [loading, autoPrint, filteredQuestions]);

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50 font-sans">
                <div className="text-center">
                    <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                    <p className="text-sm font-semibold text-slate-600">Preparing Review Sheet...</p>
                </div>
            </div>
        );
    }

    if (!attemptData) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50 font-sans">
                <p className="text-sm font-semibold text-slate-600">Attempt result not found.</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-100 font-sans text-slate-900 pb-12 print:bg-white print:p-0 print:pb-0 print:min-h-0 print:m-0">
            {/* Print Styles */}
            <style jsx global>{`
                @media print {
                    @page {
                        margin: 10mm 12mm;
                        size: A4 portrait;
                    }
                    *, *:before, *:after {
                        box-shadow: none !important;
                        text-shadow: none !important;
                    }
                    html, body {
                        background: #ffffff !important;
                        color: #000000 !important;
                        font-size: 10pt !important;
                        height: auto !important;
                        min-height: 0 !important;
                        overflow: visible !important;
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
                        overflow: visible !important;
                    }
                    .question-block {
                        break-inside: avoid !important;
                        page-break-inside: avoid !important;
                        margin-bottom: 1rem !important;
                        padding-bottom: 1rem !important;
                        border-bottom: 1px solid #e2e8f0 !important;
                    }
                    .print-watermark {
                        position: fixed !important;
                        top: 50% !important;
                        left: 50% !important;
                        transform: translate(-50%, -50%) rotate(-30deg) !important;
                        opacity: 0.035 !important;
                        font-size: 50pt !important;
                        font-weight: 900 !important;
                        z-index: 0 !important;
                        pointer-events: none !important;
                        white-space: nowrap !important;
                    }
                }
            `}</style>

            {/* Top Floating Control Bar (Hidden on Print) */}
            <div className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-slate-200 px-6 py-3 flex items-center justify-between shadow-sm no-print">
                <button
                    onClick={() => router.back()}
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                >
                    <ArrowLeft size={16} />
                    <span>Back to Result</span>
                </button>

                <div className="text-xs text-slate-500 font-medium">
                    Showing <strong className="text-slate-800">{filteredQuestions.length}</strong> of {questions.length} questions
                </div>

                <button
                    onClick={() => window.print()}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                >
                    <Printer size={15} />
                    <span>Print / Save as PDF</span>
                </button>
            </div>

            {/* Printable A4 Document Sheet */}
            <div className="print-sheet max-w-4xl mx-auto bg-white my-6 p-8 md:p-12 shadow-md rounded-xl border border-slate-200 relative print:m-0 print:p-0 print:border-none print:shadow-none print:rounded-none">
                {/* Diagonal Watermark Matching Testpress */}
                <div
                    aria-hidden="true"
                    className="print-watermark pointer-events-none select-none absolute inset-0 flex items-center justify-center opacity-[0.035] -rotate-30 z-0 text-6xl md:text-7xl font-black text-slate-900 uppercase tracking-widest print:fixed print:top-1/2 print:left-1/2 print:-translate-x-1/2 print:-translate-y-1/2"
                >
                    MAHESH IES ACADEMY
                </div>

                {/* Header: Institute Logo / Info on Left, Exam & Student on Right */}
                <div className="relative z-10 flex flex-col md:flex-row justify-between items-start gap-4 pb-4 border-b-2 border-slate-900">
                    <div>
                        <h1 className="text-xl md:text-2xl font-black tracking-tight text-slate-900 m-0">
                            MAHESH IES ACADEMY
                        </h1>
                        <p className="text-[11px] font-bold text-slate-500 tracking-wider uppercase mt-0.5 m-0">
                            Where Engineers Become Officers
                        </p>
                    </div>

                    <div className="text-xs text-slate-700 space-y-0.5 md:text-right">
                        <div>
                            <span className="text-slate-400 font-medium">Exam Title: </span>
                            <span className="font-semibold text-slate-900">{attemptData.exam?.title}</span>
                        </div>
                        <div>
                            <span className="text-slate-400 font-medium">Name: </span>
                            <span className="font-semibold text-slate-900">{attemptData.student.name}</span>
                        </div>
                        {attemptData.student.email ? (
                            <div>
                                <span className="text-slate-400 font-medium">Email: </span>
                                <span className="font-normal text-slate-700">{attemptData.student.email}</span>
                            </div>
                        ) : null}
                        {attemptData.student.phone ? (
                            <div>
                                <span className="text-slate-400 font-medium">Contact: </span>
                                <span className="font-normal text-slate-700">{attemptData.student.phone}</span>
                            </div>
                        ) : null}
                    </div>
                </div>

                {/* Performance Summary Section */}
                <div className="relative z-10 my-5">
                    <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                        Performance Summary
                    </h2>
                    <div className="border border-slate-300 rounded overflow-hidden">
                        <table className="w-full text-xs border-collapse">
                            <thead>
                                <tr className="bg-slate-100 border-b border-slate-300">
                                    <th colSpan={2} className="text-left font-bold text-slate-800 py-1.5 px-3">
                                        Performance Overview
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                                <tr>
                                    <td className="py-1.5 px-3 font-semibold text-slate-700 w-1/2 bg-slate-50/50">Total Score</td>
                                    <td className="py-1.5 px-3 font-bold text-slate-900">
                                        {parseFloat(Number(attemptData.score || 0).toFixed(2))} / {attemptData.totalMarks} ({attemptData.percentage}%)
                                    </td>
                                </tr>
                                <tr>
                                    <td className="py-1.5 px-3 font-semibold text-slate-700 bg-slate-50/50">Attempted Questions</td>
                                    <td className="py-1.5 px-3 text-slate-800">
                                        {attemptData.totalAttempted} / {attemptData.totalQuestions}
                                    </td>
                                </tr>
                                <tr>
                                    <td className="py-1.5 px-3 font-semibold text-slate-700 bg-slate-50/50">Accuracy</td>
                                    <td className="py-1.5 px-3 text-slate-800">{attemptData.accuracy}%</td>
                                </tr>
                                <tr>
                                    <td className="py-1.5 px-3 font-semibold text-slate-700 bg-slate-50/50">Total Duration</td>
                                    <td className="py-1.5 px-3 text-slate-800">{attemptData.duration} mins</td>
                                </tr>
                                <tr>
                                    <td className="py-1.5 px-3 font-semibold text-slate-700 bg-slate-50/50">Grading Status</td>
                                    <td className="py-1.5 px-3 text-emerald-600 font-semibold">Completed</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Question Review List */}
                <div className="relative z-10 pt-2">
                    {filteredQuestions.length === 0 ? (
                        <p className="text-xs text-slate-400 italic py-6 text-center">
                            No questions match the selected filters.
                        </p>
                    ) : (
                        filteredQuestions.map((q, idx) => {
                            const isCorrect = q.status === 'correct';
                            const isIncorrect = q.status === 'incorrect';
                            const isUnanswered = q.status === 'unanswered';

                            return (
                                <div
                                    key={q.id}
                                    className="question-block break-inside-avoid pb-4 mb-4 border-b border-slate-200 last:border-b-0 last:mb-0 last:pb-0"
                                >
                                    {/* Question Header: Number + Status Badge */}
                                    <div className="flex items-center gap-2 mb-1.5">
                                        <span className="font-bold text-xs uppercase tracking-wider text-slate-900">
                                            QUESTION {q.questionNumber || idx + 1}.
                                        </span>

                                        {isCorrect && (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                                Correct
                                            </span>
                                        )}
                                        {isIncorrect && (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                                                Incorrect
                                            </span>
                                        )}
                                        {isUnanswered && (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-300">
                                                Unanswered
                                            </span>
                                        )}

                                        {q.subject && (
                                            <span className="text-[10px] text-slate-400 font-medium ml-auto">
                                                {q.subject}
                                            </span>
                                        )}
                                    </div>

                                    {/* Question Text */}
                                    <div className="text-xs text-slate-800 leading-relaxed font-medium mb-2.5">
                                        <MathText>{q.questionText}</MathText>
                                    </div>

                                    {/* Options */}
                                    <div className="space-y-1 pl-1">
                                        {q.options.map((opt, optIdx) => {
                                            const letter = String.fromCharCode(97 + optIdx);
                                            const isUserChoice = q.userIndex === optIdx;
                                            const isCorrectChoice = q.correctIndex === optIdx;

                                            let optionClass = "text-xs text-slate-700 py-1 px-2 rounded flex items-start gap-2 ";
                                            if (isUserChoice && isCorrectChoice) {
                                                optionClass += "bg-emerald-50 text-emerald-900 font-semibold border border-emerald-200";
                                            } else if (isUserChoice && !isCorrectChoice) {
                                                optionClass += "bg-rose-50 text-rose-900 font-semibold border border-rose-200";
                                            } else if (isCorrectChoice) {
                                                optionClass += "bg-emerald-50/60 text-emerald-800 font-medium border border-emerald-100";
                                            } else {
                                                optionClass += "hover:bg-slate-50";
                                            }

                                            return (
                                                <div key={optIdx} className={optionClass}>
                                                    <span className="font-bold shrink-0">{letter})</span>
                                                    <span className="flex-1">
                                                        <MathText>{opt}</MathText>
                                                    </span>
                                                    {isUserChoice && (
                                                        <span className={`text-[10px] font-bold shrink-0 ml-2 ${isCorrectChoice ? 'text-emerald-700' : 'text-rose-700'}`}>
                                                            (Your Answer)
                                                        </span>
                                                    )}
                                                    {!isUserChoice && isCorrectChoice && (
                                                        <span className="text-[10px] font-bold text-emerald-700 shrink-0 ml-2">
                                                            (Correct Answer)
                                                        </span>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {/* Explanation / Solution Box */}
                                    {includeSolutions && q.explanation && (
                                        <div className="mt-2.5 p-2.5 bg-blue-50/70 border-l-3 border-blue-500 rounded-r text-xs text-slate-800 leading-relaxed">
                                            <div className="font-bold text-blue-800 text-[10px] uppercase tracking-wider mb-0.5">
                                                Explanation:
                                            </div>
                                            <MathText>{q.explanation}</MathText>
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
}
