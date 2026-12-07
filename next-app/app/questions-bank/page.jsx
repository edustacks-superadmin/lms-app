import React from 'react';
import Link from 'next/link';
import { BookOpen, ChevronRight, Layers } from 'lucide-react';
import { fetchInstituteServer } from '../../lib/server/institute';
import { buildEntitySlug, getPublicSubjectsDirectory } from '../../lib/questionSeo';

export const revalidate = 86400;

export async function generateMetadata() {
    const institute = await fetchInstituteServer();
    const name = institute?.name || 'Mahesh IES Academy';
    return {
        title: `Topic-Wise Latest MCQs | ${name}`,
        description: `Browse the latest topic-wise solved MCQs across Civil, Mechanical, Electrical, and General Studies at ${name}.`,
    };
}

export default async function QuestionsBankDirectoryPage() {
    const institute = await fetchInstituteServer();
    const instituteId = institute?.id || 10;
    const subjects = await getPublicSubjectsDirectory(instituteId);

    const parentSubjects = subjects.filter((s) => !s.parent_id);
    const childrenByParent = new Map();
    subjects
        .filter((s) => s.parent_id)
        .forEach((s) => {
            if (!childrenByParent.has(s.parent_id)) childrenByParent.set(s.parent_id, []);
            childrenByParent.get(s.parent_id).push(s);
        });

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
                <header className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-bold mb-3">
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Latest Practice MCQs</span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                        Subject-Wise Latest MCQs
                    </h1>
                    <p className="text-sm sm:text-base text-slate-600 mt-2 max-w-3xl">
                        Explore the latest 15 solved multiple-choice questions per topic across Civil Engineering, Mechanical, Electrical, and General Studies.
                    </p>
                </header>

                <section className="space-y-4">
                    <div className="flex items-center gap-2">
                        <Layers className="w-5 h-5 text-blue-600" />
                        <h2 className="text-lg font-bold text-slate-900">Browse by Subject</h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {parentSubjects.map((subj) => {
                            const children = childrenByParent.get(subj.id) || [];
                            return (
                                <div
                                    key={subj.id}
                                    className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between"
                                >
                                    <div>
                                        <Link
                                            href={`/questions-bank/${buildEntitySlug(subj.name, subj.id)}`}
                                            className="text-base font-bold text-slate-900 hover:text-blue-600 transition-colors flex items-center justify-between gap-2"
                                        >
                                            <span>{subj.name}</span>
                                            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                                        </Link>
                                        {children.length > 0 && (
                                            <div className="mt-3 flex flex-wrap gap-1.5">
                                                {children.slice(0, 8).map((child) => (
                                                    <Link
                                                        key={child.id}
                                                        href={`/questions-bank/${buildEntitySlug(child.name, child.id)}`}
                                                        className="text-xs px-2.5 py-1 rounded-md bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 transition-colors"
                                                    >
                                                        {child.name}
                                                    </Link>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </section>
            </div>
        </div>
    );
}
