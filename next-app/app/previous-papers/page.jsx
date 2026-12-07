import React from 'react';
import Link from 'next/link';
import { ChevronRight, FolderOpen } from 'lucide-react';
import { fetchInstituteServer } from '../../lib/server/institute';
import { buildEntitySlug, getPublicFoldersList } from '../../lib/questionSeo';

export const revalidate = 86400;

export async function generateMetadata() {
    const institute = await fetchInstituteServer();
    const name = institute?.name || 'Mahesh IES Academy';
    return {
        title: `Previous Year Question Papers & Solutions | ${name}`,
        description: `Browse official previous year question papers with solved answers and detailed explanations at ${name}.`,
    };
}

export default async function PreviousPapersDirectoryPage() {
    const institute = await fetchInstituteServer();
    const instituteId = institute?.id || 10;
    const folders = await getPublicFoldersList(instituteId, 200);

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
                <header className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold mb-2">
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>Official Papers Archive</span>
                    </div>
                    <h1 className="text-2xl font-extrabold text-slate-900">Previous Year Question Papers</h1>
                    <p className="text-sm text-slate-600 mt-1">
                        Select an exam paper below to view all questions with step-by-step solutions.
                    </p>
                </header>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {folders.map((folder) => (
                        <Link
                            key={folder.id}
                            href={`/previous-papers/${buildEntitySlug(folder.name, folder.id, 'paper')}`}
                            className="bg-white rounded-xl border border-slate-200 p-4 hover:border-blue-300 hover:bg-blue-50/30 transition-colors flex items-center justify-between gap-3 shadow-sm"
                        >
                            <span className="text-sm font-semibold text-slate-800 line-clamp-2">{folder.name}</span>
                            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        </Link>
                    ))}
                </div>
            </div>
        </div>
    );
}
