import React from 'react';
import { BookOpen } from 'lucide-react';
import { getDefaultInstituteServer } from '../../lib/server/institute';
import { buildEntitySlug, getPublicSubjectsDirectory } from '../../lib/questionSeo';
import { compareSubjectNames } from '../../lib/subjectHierarchy';
import QuestionsBankDirectoryClient from '../../components/QuestionsBankDirectoryClient';
import { getSeoMatchedProducts } from '../../lib/server/seoMatchedProducts';
import SeoLeadAndOfferWidget from '../../components/SeoLeadAndOfferWidget';

export const revalidate = 86400;

export async function generateMetadata() {
    const institute = await getDefaultInstituteServer();
    const name = institute?.name || 'Mahesh IES Academy';
    return {
        title: `Topic-Wise Latest MCQs | ${name}`,
        description: `Browse the latest topic-wise solved MCQs across Civil, Mechanical, Electrical, and General Studies at ${name}.`,
    };
}

export default async function QuestionsBankDirectoryPage() {
    const institute = await getDefaultInstituteServer();
    const instituteId = institute?.id || 10;
    const [subjects, matchedProducts] = await Promise.all([
        getPublicSubjectsDirectory(instituteId),
        getSeoMatchedProducts({ subjectName: 'TNPSC AE Civil & General Studies', instituteId, limit: 3 }),
    ]);

    const directCountById = new Map();
    const rawChildrenByParent = new Map();
    subjects.forEach((s) => {
        directCountById.set(s.id, Number(s.questionCount || 0));
        if (s.parent_id) {
            if (!rawChildrenByParent.has(s.parent_id)) rawChildrenByParent.set(s.parent_id, []);
            rawChildrenByParent.get(s.parent_id).push(s);
        }
    });

    const subtreeCountMemo = new Map();
    const getSubtreeCount = (id, visiting = new Set()) => {
        if (subtreeCountMemo.has(id)) return subtreeCountMemo.get(id);
        if (visiting.has(id)) return 0;
        visiting.add(id);
        let total = directCountById.get(id) || 0;
        for (const child of rawChildrenByParent.get(id) || []) {
            total += getSubtreeCount(child.id, visiting);
        }
        visiting.delete(id);
        subtreeCountMemo.set(id, total);
        return total;
    };

    const directoryItems = subjects
        .filter((s) => !s.parent_id)
        .map((subj) => {
            const children = (rawChildrenByParent.get(subj.id) || [])
                .map((c) => ({
                    id: c.id,
                    name: c.name,
                    slug: buildEntitySlug(c.name, c.id),
                    questionCount: getSubtreeCount(c.id),
                }))
                .filter((c) => c.questionCount > 0)
                .sort((a, b) => compareSubjectNames(a.name, b.name));
            const totalQuestions = getSubtreeCount(subj.id);
            return {
                id: subj.id,
                name: subj.name,
                slug: buildEntitySlug(subj.name, subj.id),
                totalQuestions,
                children,
            };
        })
        .filter((item) => item.totalQuestions > 0)
        .sort((a, b) => compareSubjectNames(a.name, b.name));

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

                <QuestionsBankDirectoryClient items={directoryItems} />

                <SeoLeadAndOfferWidget
                    subjectName="TNPSC / GATE / SSC JE"
                    matchedProducts={matchedProducts}
                    instituteId={instituteId}
                    showStickyBar={true}
                />
            </div>
        </div>
    );
}
