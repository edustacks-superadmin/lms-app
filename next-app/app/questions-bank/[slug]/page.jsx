import React from 'react';
import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound, permanentRedirect } from 'next/navigation';
import { ChevronRight, ArrowRight, Lock } from 'lucide-react';
import { fetchInstituteServer } from '../../../lib/server/institute';
import {
    extractIdFromSlug,
    buildEntitySlug,
    buildQuestionSlug,
    stripHtmlAndLatex,
    getPublicSubjectQuestions,
} from '../../../lib/questionSeo';

export const revalidate = 86400;

const LATEST_LIMIT = 15;

export async function generateMetadata({ params }) {
    const { slug } = await params;
    const subjectId = extractIdFromSlug(slug);
    if (!subjectId) return { title: 'Subject Not Found' };

    const institute = await fetchInstituteServer();
    const instituteId = institute?.id || 10;
    const instituteName = institute?.name || 'Mahesh IES Academy';
    const data = await getPublicSubjectQuestions(subjectId, instituteId, 1, 1);
    if (!data.subject) return { title: 'Subject Not Found' };

    const canonicalSlug = buildEntitySlug(data.subject.name, data.subject.id);
    const syllabusSnippet = stripHtmlAndLatex(data.subject.description || '').slice(0, 120);
    const title = `${data.subject.name} — Solved MCQs & PYQs (${data.total} Questions) | ${instituteName}`;
    const description = syllabusSnippet
        ? `Practice ${data.total} solved MCQs and PYQs for ${data.subject.name} with step-by-step explanations. Topics: ${syllabusSnippet}...`
        : `Practice ${data.total} solved MCQs and previous year questions (PYQs) on ${data.subject.name} with step-by-step explanations at ${instituteName}.`;

    return {
        title,
        description,
        alternates: {
            canonical: `/questions-bank/${canonicalSlug}`,
        },
        openGraph: {
            title,
            description,
            type: 'website',
        },
    };
}

export default async function SubjectQuestionsPage({ params }) {
    const { slug } = await params;

    const subjectId = extractIdFromSlug(slug);
    if (!subjectId) notFound();

    const institute = await fetchInstituteServer();
    const instituteId = institute?.id || 10;
    const instituteName = institute?.name || 'Mahesh IES Academy';

    const { subject, parentSubject, childSubjects, questions, total } = await getPublicSubjectQuestions(
        subjectId,
        instituteId,
        1,
        LATEST_LIMIT
    );
    if (!subject) notFound();

    const canonicalSlug = buildEntitySlug(subject.name, subject.id);
    if (slug !== canonicalSlug) {
        permanentRedirect(`/questions-bank/${canonicalSlug}`);
    }

    const headersList = await headers();
    const host = headersList.get('host') || 'maheshiesacademy.edustacks.co.in';
    const protocol = process.env.NODE_ENV === 'development' ? 'http' : 'https';
    const baseUrl = `${protocol}://${host}`;
    const pageUrl = `${baseUrl}/questions-bank/${canonicalSlug}`;

    const cleanSyllabus = stripHtmlAndLatex(subject.description || '');

    const breadcrumbItems = [
        { '@type': 'ListItem', position: 1, name: 'Home', item: baseUrl },
        { '@type': 'ListItem', position: 2, name: 'Question Bank', item: `${baseUrl}/questions-bank` },
    ];
    if (parentSubject) {
        breadcrumbItems.push({
            '@type': 'ListItem',
            position: breadcrumbItems.length + 1,
            name: parentSubject.name,
            item: `${baseUrl}/questions-bank/${buildEntitySlug(parentSubject.name, parentSubject.id)}`,
        });
    }
    breadcrumbItems.push({
        '@type': 'ListItem',
        position: breadcrumbItems.length + 1,
        name: subject.name,
        item: pageUrl,
    });

    const breadcrumbJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbItems,
    };

    const collectionJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: `${subject.name} — Solved MCQs & PYQs`,
        description: cleanSyllabus || `Practice ${total} solved MCQs and PYQs on ${subject.name}.`,
        url: pageUrl,
        mainEntity: {
            '@type': 'ItemList',
            numberOfItems: total,
            itemListElement: questions.map((q, idx) => ({
                '@type': 'ListItem',
                position: idx + 1,
                name: stripHtmlAndLatex(q.question_text).slice(0, 140) || `Question #${q.id}`,
                url: `${baseUrl}/question-answer/${buildQuestionSlug(q.question_text, q.id)}`,
            })),
        },
    };

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900">
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
            />
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }}
            />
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
                        {subject.name} — Latest {Math.min(LATEST_LIMIT, questions.length)} Solved MCQs
                    </h1>
                    <p className="text-sm text-slate-600 mt-1">
                        Showing the latest {Math.min(LATEST_LIMIT, questions.length)} questions{total > LATEST_LIMIT ? ` out of ${total} total questions` : ''}.
                    </p>

                    {cleanSyllabus && (
                        <p className="text-xs sm:text-sm text-slate-600 mt-3 leading-relaxed bg-slate-50 border border-slate-200/80 rounded-lg p-3">
                            <span className="font-semibold text-slate-800">Syllabus Topics: </span>
                            {cleanSyllabus}
                        </p>
                    )}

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
                        const cleanText = stripHtmlAndLatex(q.question_text);
                        const qSlug = buildQuestionSlug(q.question_text, q.id);
                        return (
                            <Link
                                key={q.id}
                                href={`/question-answer/${qSlug}`}
                                className="flex items-start justify-between gap-4 p-4 sm:p-5 hover:bg-slate-50 transition-colors"
                            >
                                <div className="space-y-1">
                                    <span className="text-xs font-bold text-blue-600">Question {idx + 1}</span>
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

                {total > LATEST_LIMIT && (
                    <div className="bg-gradient-to-r from-slate-900 to-blue-900 rounded-xl p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                        <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5 text-amber-300 text-xs font-bold uppercase tracking-wider">
                                <Lock className="w-3.5 h-3.5" />
                                <span>Full Question Bank</span>
                            </div>
                            <h2 className="text-lg font-bold">
                                Unlock all {total} {subject.name} MCQs & Test Series
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-300">
                                Practice the complete topic-wise question bank with timed mock tests on {instituteName}.
                            </p>
                        </div>
                        <Link
                            href="/store"
                            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm transition-colors shrink-0"
                        >
                            <span>Explore Courses</span>
                            <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>
                )}
            </div>
        </div>
    );
}
