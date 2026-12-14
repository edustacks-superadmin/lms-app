import React from 'react';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import {
    ChevronRight,
    CheckCircle2,
    BookOpen,
    FileText,
    Sparkles,
    ArrowRight,
    GraduationCap,
} from 'lucide-react';
import { getDefaultInstituteServer, getSiteBaseUrl } from '../../../lib/server/institute';
import {
    extractIdFromSlug,
    buildQuestionSlug,
    buildEntitySlug,
    stripHtmlAndLatex,
    renderRichQuestionHtml,
    getPublicQuestionById,
} from '../../../lib/questionSeo';
import { QuestionShareButton, InteractiveMcqOptions } from '../../../components/QuestionAnswerClientActions';

export const revalidate = 86400; // ISR: cache at edge for 24 hours

export async function generateMetadata({ params }) {
    const { slug } = await params;
    const questionId = extractIdFromSlug(slug);
    if (!questionId) return { title: 'Question Not Found' };

    const institute = await getDefaultInstituteServer();
    const instituteId = institute?.id || 10;
    const question = await getPublicQuestionById(questionId, instituteId);
    if (!question) return { title: 'Question Not Found' };

    const canonicalSlug = buildQuestionSlug(question.question_text, question.id);
    const baseUrl = getSiteBaseUrl(institute);
    const canonicalUrl = `${baseUrl}/question-answer/${canonicalSlug}`;

    const cleanStem = stripHtmlAndLatex(question.question_text);
    const subjectLabel = question.subject?.name || 'Engineering & Competitive Exams';
    const folderLabel = question.folders?.[0]?.name || '';
    const fallbackTitle = `${subjectLabel}${folderLabel ? ` - ${folderLabel}` : ''} Question #${question.id}`;
    const titleSnippet = cleanStem
        ? (cleanStem.length > 62 ? `${cleanStem.slice(0, 62).trim()}...` : cleanStem)
        : fallbackTitle;
    const correctOption = (question.options || []).find((o) => o.is_correct);
    const correctText = correctOption ? stripHtmlAndLatex(correctOption.option_text) : '';

    const descriptionParts = [
        cleanStem ? cleanStem.slice(0, 140) : `Practice Question #${question.id} from ${subjectLabel}.`,
        correctText ? `Correct Answer: ${correctText}.` : '',
        folderLabel ? `Asked in ${folderLabel}.` : '',
        `Detailed solution & explanation for ${subjectLabel}.`,
    ].filter(Boolean);

    return {
        title: `[MCQ] ${titleSnippet}`,
        description: descriptionParts.join(' ').slice(0, 300),
        alternates: {
            canonical: canonicalUrl,
        },
        openGraph: {
            title: `[MCQ] ${titleSnippet}`,
            description: descriptionParts.join(' ').slice(0, 200),
            url: canonicalUrl,
            type: 'article',
        },
    };
}

function toIsoDate(value) {
    if (!value) return undefined;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export default async function QuestionAnswerPage({ params }) {
    const { slug } = await params;
    const questionId = extractIdFromSlug(slug);
    if (!questionId) notFound();

    const institute = await getDefaultInstituteServer();
    const instituteId = institute?.id || 10;
    const instituteName = institute?.name || 'Mahesh IES Academy';

    const question = await getPublicQuestionById(questionId, instituteId);
    if (!question) notFound();

    // Canonical slug enforcement (301 permanent redirect if slug differs)
    const canonicalSlug = buildQuestionSlug(question.question_text, question.id);
    if (slug !== canonicalSlug) {
        permanentRedirect(`/question-answer/${canonicalSlug}`);
    }

    const baseUrl = getSiteBaseUrl(institute);
    const pageUrl = `${baseUrl}/question-answer/${canonicalSlug}`;

    const questionHtml = renderRichQuestionHtml(question.question_text);
    const explanationHtml = question.explanation
        ? renderRichQuestionHtml(question.explanation, { isExplanation: true })
        : '';

    const options = (question.options || []).map((opt, idx) => ({
        ...opt,
        displayNumber: idx + 1,
        displayLetter: opt.option_label || String.fromCharCode(65 + idx),
        renderedHtml: renderRichQuestionHtml(opt.option_text),
        plainText: stripHtmlAndLatex(opt.option_text),
    }));

    const correctOption = options.find((o) => o.is_correct);
    const primaryFolder = question.folders?.[0] || null;

    // JSON-LD Structured Data (QAPage + BreadcrumbList)
    const cleanQuestionText = stripHtmlAndLatex(question.question_text);
    const cleanExplanationText = stripHtmlAndLatex(question.explanation || '');
    const subjectLabel = question.subject?.name || question.parentSubject?.name || 'Engineering & Competitive Exams';
    const questionName =
        cleanQuestionText.slice(0, 120).trim() ||
        `${subjectLabel} Question #${question.id}`;
    const questionText = cleanQuestionText || questionName;

    const questionDatePublished = toIsoDate(question.created_at || question.updated_at);
    const answerDatePublished = toIsoDate(question.updated_at || question.created_at);
    const authorOrg = {
        '@type': 'Organization',
        name: instituteName,
        url: baseUrl,
    };

    let acceptedAnswerText = '';
    if (correctOption) {
        const optionText = correctOption.plainText || `Option ${correctOption.displayLetter}`;
        acceptedAnswerText = `Option ${correctOption.displayNumber}: ${optionText}${
            cleanExplanationText ? `. Explanation: ${cleanExplanationText}` : ''
        }`;
    } else if (cleanExplanationText) {
        acceptedAnswerText = cleanExplanationText;
    }

    const qaJsonLd = acceptedAnswerText
        ? {
              '@context': 'https://schema.org',
              '@type': 'QAPage',
              mainEntity: {
                  '@type': 'Question',
                  name: questionName,
                  text: questionText,
                  answerCount: 1,
                  ...(questionDatePublished ? { datePublished: questionDatePublished } : {}),
                  author: authorOrg,
                  acceptedAnswer: {
                      '@type': 'Answer',
                      text: acceptedAnswerText,
                      url: `${pageUrl}#solution`,
                      upvoteCount: 0,
                      ...(answerDatePublished ? { datePublished: answerDatePublished } : {}),
                      author: authorOrg,
                  },
              },
          }
        : null;

    const breadcrumbItems = [
        { '@type': 'ListItem', position: 1, name: 'Home', item: baseUrl },
        { '@type': 'ListItem', position: 2, name: 'Question Bank', item: `${baseUrl}/questions-bank` },
    ];
    if (question.parentSubject) {
        breadcrumbItems.push({
            '@type': 'ListItem',
            position: breadcrumbItems.length + 1,
            name: question.parentSubject.name,
            item: `${baseUrl}/questions-bank/${buildEntitySlug(question.parentSubject.name, question.parentSubject.id)}`,
        });
    }
    if (question.subject) {
        breadcrumbItems.push({
            '@type': 'ListItem',
            position: breadcrumbItems.length + 1,
            name: question.subject.name,
            item: `${baseUrl}/questions-bank/${buildEntitySlug(question.subject.name, question.subject.id)}`,
        });
    }

    const breadcrumbJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbItems,
    };

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900">
            {/* JSON-LD Structured Data */}
            {qaJsonLd && (
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(qaJsonLd) }}
                />
            )}
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
            />

            <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6">
                {/* Breadcrumbs */}
                <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-slate-500 mb-3.5 sm:mb-5">
                    <Link href="/" className="hover:text-blue-600 transition-colors">
                        Home
                    </Link>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    <Link href="/questions-bank" className="hover:text-blue-600 transition-colors">
                        Question Bank
                    </Link>
                    {question.parentSubject && (
                        <>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                            <Link
                                href={`/questions-bank/${buildEntitySlug(question.parentSubject.name, question.parentSubject.id)}`}
                                className="hover:text-blue-600 transition-colors"
                            >
                                {question.parentSubject.name}
                            </Link>
                        </>
                    )}
                    {question.subject && (
                        <>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                            <Link
                                href={`/questions-bank/${buildEntitySlug(question.subject.name, question.subject.id)}`}
                                className="text-slate-700 font-medium hover:text-blue-600 transition-colors"
                            >
                                {question.subject.name}
                            </Link>
                        </>
                    )}
                </nav>

                {/* Two-Column Layout matching Testbook */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Left Column: Question, Options, Detailed Solution */}
                    <main className="lg:col-span-8 space-y-5">
                        {/* Question Card */}
                        <article className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                            {/* Card Top Bar */}
                            <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-2.5 sm:py-3.5 border-b border-slate-100 bg-slate-50/70">
                                <div className="flex items-center gap-2 min-w-0">
                                    <span className="text-sm font-bold text-slate-800">Question</span>
                                    {question.difficulty_level && (
                                        <span className="text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                                            {question.difficulty_level}
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <QuestionShareButton title={cleanQuestionText.slice(0, 80)} url={pageUrl} />
                                </div>
                            </div>

                            {/* Question Body */}
                            <div className="p-4 sm:p-6">
                                <h1 className="sr-only">{cleanQuestionText}</h1>
                                <div
                                    className="prose prose-slate max-w-none text-base sm:text-[17px] leading-relaxed font-medium text-slate-900"
                                    dangerouslySetInnerHTML={{ __html: questionHtml }}
                                />

                                {/* Exam / PYQ Attribution Box */}
                                {primaryFolder && (
                                    <div className="mt-5 p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div>
                                            <p className="text-xs text-slate-500 font-medium">
                                                This question was previously asked in
                                            </p>
                                            <p className="text-sm font-bold text-slate-800 mt-0.5">
                                                {primaryFolder.name}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <Link
                                                href="/student/exams"
                                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white bg-cyan-600 hover:bg-cyan-700 transition-colors"
                                            >
                                                Attempt Online
                                            </Link>
                                        </div>
                                    </div>
                                )}

                                {/* Options List (Interactive Self-Test) */}
                                <InteractiveMcqOptions options={options} />
                            </div>
                        </article>

                        {/* Answer & Detailed Solution Box */}
                        <section
                            id="solution"
                            className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden"
                        >
                            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-emerald-50/60">
                                <div className="flex items-center gap-2">
                                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                    <h2 className="text-sm font-bold text-slate-900">
                                        Answer <span className="font-normal text-slate-500">(Detailed Solution Below)</span>
                                    </h2>
                                </div>
                                <QuestionShareButton title={`Solution: ${cleanQuestionText.slice(0, 60)}`} url={`${pageUrl}#solution`} />
                            </div>

                            <div className="p-5 sm:p-6 space-y-4">
                                {correctOption && (
                                    <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm font-bold text-emerald-900 flex items-start gap-2">
                                        <span className="shrink-0">Option {correctOption.displayNumber} :</span>
                                        <div
                                            className="prose prose-sm max-w-none text-emerald-900 font-semibold"
                                            dangerouslySetInnerHTML={{ __html: correctOption.renderedHtml }}
                                        />
                                    </div>
                                )}

                                {explanationHtml ? (
                                    <div>
                                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                                            Detailed Solution
                                        </h3>
                                        <div
                                            className="prose prose-slate max-w-none text-sm sm:text-base leading-relaxed text-slate-800"
                                            dangerouslySetInnerHTML={{ __html: explanationHtml }}
                                        />
                                    </div>
                                ) : (
                                    <p className="text-sm text-slate-500 italic">
                                        Detailed step-by-step explanation for this question is available inside the {instituteName} Practice App.
                                    </p>
                                )}

                                {/* Post-Solution Next / Practice Actions */}
                                <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-2.5">
                                    {question.relatedQuestions?.[0] && (
                                        <Link
                                            href={`/question-answer/${buildQuestionSlug(
                                                question.relatedQuestions[0].question_text,
                                                question.relatedQuestions[0].id
                                            )}`}
                                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors"
                                        >
                                            <span>Next Question</span>
                                            <ArrowRight className="w-4 h-4" />
                                        </Link>
                                    )}
                                    {question.subject && (
                                        <Link
                                            href={`/questions-bank/${buildEntitySlug(question.subject.name, question.subject.id)}`}
                                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                                        >
                                            <BookOpen className="w-4 h-4" />
                                            <span>More {question.subject.name} MCQs</span>
                                        </Link>
                                    )}
                                </div>
                            </div>
                        </section>

                        {/* Mobile-friendly CTA Banner */}
                        <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-xl p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                            <div>
                                <div className="flex items-center gap-1.5 text-blue-100 text-xs font-semibold uppercase tracking-wider">
                                    <Sparkles className="w-3.5 h-3.5" />
                                    <span>{instituteName}</span>
                                </div>
                                <h3 className="text-lg font-bold mt-1">
                                    Prepare with Full PYQ Test Series & Video Solutions
                                </h3>
                                <p className="text-xs sm:text-sm text-blue-100 mt-1">
                                    Attempt topic-wise tests, track your rank, and access detailed e-notes.
                                </p>
                            </div>
                            <Link
                                href="/store"
                                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-white text-blue-700 font-bold text-sm hover:bg-blue-50 transition-colors shrink-0"
                            >
                                <span>Explore Courses</span>
                                <ArrowRight className="w-4 h-4" />
                            </Link>
                        </div>
                    </main>

                    {/* Right Sidebar: Courses, Test Series & Related Questions */}
                    <aside className="lg:col-span-4 space-y-5">
                        {/* Promo Card */}
                        <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-blue-900 rounded-xl p-5 text-white shadow-sm">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-bold text-amber-300 mb-3">
                                <GraduationCap className="w-3.5 h-3.5" />
                                <span>{instituteName}</span>
                            </div>
                            <h3 className="text-lg font-extrabold leading-snug">
                                Crack AE / JE / GATE & Technical Exams
                            </h3>
                            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                                Access complete Civil, Mechanical, Electrical & General Studies test series, PYQ e-booklets, and e-notes.
                            </p>
                            <Link
                                href="/store"
                                className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm transition-colors"
                            >
                                <span>Explore Test Series</span>
                                <ArrowRight className="w-4 h-4" />
                            </Link>
                        </div>

                        {/* Suggested Test Series / Courses */}
                        {question.suggestedProducts && question.suggestedProducts.length > 0 && (
                            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
                                <div className="flex items-center justify-between mb-3.5">
                                    <h3 className="text-sm font-bold text-slate-900">Suggested Courses & Tests</h3>
                                    <Link href="/store" className="text-xs font-semibold text-blue-600 hover:underline">
                                        View All
                                    </Link>
                                </div>
                                <div className="space-y-3">
                                    {question.suggestedProducts.map((product) => (
                                        <Link
                                            key={product.id}
                                            href={`/store/product/${product.slug || product.id}`}
                                            className="block p-3.5 rounded-lg border border-slate-200 hover:border-blue-300 hover:bg-blue-50/30 transition-colors"
                                        >
                                            <p className="text-sm font-bold text-slate-800 line-clamp-2">
                                                {product.title}
                                            </p>
                                            <div className="flex items-center justify-between mt-2">
                                                <span className="text-xs font-semibold text-emerald-700">
                                                    {product.offer_price || product.price
                                                        ? `₹${product.offer_price || product.price}`
                                                        : 'Free'}
                                                </span>
                                                <span className="text-xs font-semibold text-blue-600 inline-flex items-center gap-1">
                                                    View <ArrowRight className="w-3 h-3" />
                                                </span>
                                            </div>
                                        </Link>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* More Related Questions (Internal SEO Link Graph) */}
                        {question.relatedQuestions && question.relatedQuestions.length > 0 && (
                            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
                                <div className="flex items-center gap-2 mb-3.5">
                                    <FileText className="w-4 h-4 text-blue-600" />
                                    <h3 className="text-sm font-bold text-slate-900">
                                        More {question.subject?.name || 'Related'} Questions
                                    </h3>
                                </div>
                                <ul className="divide-y divide-slate-100">
                                    {question.relatedQuestions.map((rq, idx) => {
                                        const rqText = stripHtmlAndLatex(rq.question_text);
                                        const rqSlug = buildQuestionSlug(rq.question_text, rq.id);
                                        return (
                                            <li key={rq.id} className="py-2.5 first:pt-0 last:pb-0">
                                                <Link
                                                    href={`/question-answer/${rqSlug}`}
                                                    className="group flex items-start justify-between gap-2 text-xs sm:text-sm text-slate-700 hover:text-blue-600 transition-colors"
                                                >
                                                    <span className="line-clamp-2 leading-snug">
                                                        <span className="font-semibold text-slate-500 mr-1">Q{idx + 1}.</span>
                                                        {rqText}
                                                    </span>
                                                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 shrink-0 mt-0.5" />
                                                </Link>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        )}
                    </aside>
                </div>
            </div>
        </div>
    );
}
