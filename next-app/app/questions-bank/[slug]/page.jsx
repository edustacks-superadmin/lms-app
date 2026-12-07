import React from 'react';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { ChevronRight, ChevronLeft } from 'lucide-react';
import { fetchInstituteServer } from '../../../lib/server/institute';
import {
    extractIdFromSlug,
    buildEntitySlug,
    buildQuestionSlug,
    stripHtmlAndLatex,
    getPublicSubjectQuestions,
} from '../../../lib/questionSeo';

export const revalidate = 86400;

export async function generateMetadata({ params }) {
    const { slug } = await params;
    const subjectId = extractIdFromSlug(slug);
    if (!subjectId) return { title: 'Subject Not Found' };

    const institute = await fetchInstituteServer();
    const instituteId = institute?.id || 10;
    const data = await getPublicSubjectQuestions(subjectId, instituteId, 1, 1);
    if (!data.subject) return { title: 'Subject Not Found' };

    return {
        title: `${data.subject.name} MCQs & Solutions | Question Bank`,
        description: `Practice ${data.total} solved MCQs on ${data.subject.name} with step-by-step explanations and previous year exam references.`,
    };
}

export default async function SubjectQuestionsPage({ params, searchParams }) {
    const { slug } = await params;
    const resolvedSearch = await searchParams;
    const page = Math.max(1, parseInt(resolvedSearch?.page || '1', 10) || 1);
    const pageSize = 25;

    const subjectId = extractIdFromSlug(slug);
    if (!subjectId) notFound();

    const institute = await fetchInstituteServer();
    const instituteId = institute?.id || 10;

    const { subject, parentSubject, childSubjects, questions, total } = await getPublicSubjectQuestions(
        subjectId,
        instituteId,
        page,
        pageSize
    );
    if (!subject) notFound();

    const canonicalSlug = buildEntitySlug(subject.name, subject.id);
    if (slug !== canonicalSlug) {
        permanentRedirect(`/questions-bank/${canonicalSlug}${page > 1 ? `?page=${page}` : ''}`);
    }

    const totalPages = Math.max(1, Math.ceil(total / pageSize));

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900">
            <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
                <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-slate-500">
                    <Link href="/" className="hover:text-blue-600">Home</Link>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    <Link href="/questions-bank" className="hover:text-blue-600">Question Bank</Link>
                    {parentSubject && (
                        <>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                            <Link
                                href={`/questions-bank/${buildEntitySlug(parentSubject.name, parentSubject.id)}`}
                                className="hover:text-blue-600"
                            >
                                {parentSubject.name}
                            </Link>
                        </>
                    )}
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    <span className="text-slate-800 font-medium">{subject.name}</span>
                </nav>

                <header className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
                    <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                        {subject.name} — Solved MCQs
                    </h1>
                    <p className="text-sm text-slate-600 mt-1">
                        {total} questions available • Page {page} of {totalPages}
                    </p>

                    {childSubjects.length > 0 && (
                        <div className="mt-4 flex flex-wrap gap-2">
                            {childSubjects.map((c) => (
                                <Link
                                    key={c.id}
                                    href={`/questions-bank/${buildEntitySlug(c.name, c.id)}`}
                                    className="text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 transition-colors"
                                >
                                    {c.name}
                                </Link>
                            ))}
                        </div>
                    )}
                </header>

                <div className="bg-white rounded-xl border border-slate-200 shadow-sm divide-y divide-slate-100">
                    {questions.map((q, idx) => {
                        const qNumber = (page - 1) * pageSize + idx + 1;
                        const cleanText = stripHtmlAndLatex(q.question_text);
                        const qSlug = buildQuestionSlug(q.question_text, q.id);
                        return (
                            <Link
                                key={q.id}
                                href={`/question-answer/${qSlug}`}
                                className="flex items-start justify-between gap-4 p-4 sm:p-5 hover:bg-slate-50 transition-colors"
                            >
                                <div className="space-y-1">
                                    <span className="text-xs font-bold text-blue-600">Question {qNumber}</span>
                                    <p className="text-sm sm:text-base text-slate-800 font-medium line-clamp-2">
                                        {cleanText || `Question #${q.id}`}
                                    </p>
                                </div>
                                <ChevronRight className="w-5 h-5 text-slate-400 shrink-0 mt-1" />
                            </Link>
                        );
                    })}
                    {questions.length === 0 && (
                        <p className="p-6 text-sm text-slate-500 text-center">No questions found in this topic yet.</p>
                    )}
                </div>

                {totalPages > 1 && (
                    <div className="flex items-center justify-between pt-2">
                        <Link
                            href={`/questions-bank/${canonicalSlug}?page=${Math.max(1, page - 1)}`}
                            className={`inline-flex items-center gap-1 px-4 py-2 rounded-lg border text-sm font-semibold ${
                                page <= 1
                                    ? 'pointer-events-none opacity-40 bg-slate-100 border-slate-200 text-slate-400'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                        >
                            <ChevronLeft className="w-4 h-4" /> Previous
                        </Link>
                        <span className="text-xs sm:text-sm text-slate-600 font-medium">
                            Page {page} of {totalPages}
                        </span>
                        <Link
                            href={`/questions-bank/${canonicalSlug}?page=${Math.min(totalPages, page + 1)}`}
                            className={`inline-flex items-center gap-1 px-4 py-2 rounded-lg border text-sm font-semibold ${
                                page >= totalPages
                                    ? 'pointer-events-none opacity-40 bg-slate-100 border-slate-200 text-slate-400'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                        >
                            Next <ChevronRight className="w-4 h-4" />
                        </Link>
                    </div>
                )}
            </div>
        </div>
    );
}
