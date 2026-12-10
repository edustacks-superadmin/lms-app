'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import ReportedQuestions from '../../../components/ReportedQuestions';
import ReportedENotes from '../../../components/ReportedENotes';
import QuestionsSidebar from '../../../components/QuestionsSidebar';

function ReportedHubContent() {
    const searchParams = useSearchParams();
    const initialTab = searchParams.get('tab') === 'enotes' ? 'enotes' : 'questions';
    const [activeTab, setActiveTab] = useState(initialTab);

    if (activeTab === 'questions') {
        return (
            <div>
                <div className="bg-white border-b border-slate-200 px-6 pt-3 flex items-center gap-2">
                    <button
                        onClick={() => setActiveTab('questions')}
                        className="px-4 py-2 text-xs font-bold border-b-2 border-indigo-600 text-indigo-600 cursor-pointer"
                    >
                        Reported Questions (MCQs)
                    </button>
                    <button
                        onClick={() => setActiveTab('enotes')}
                        className="px-4 py-2 text-xs font-semibold border-b-2 border-transparent text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                        Reported E-Notes
                    </button>
                </div>
                <ReportedQuestions />
            </div>
        );
    }

    return (
        <div className="flex min-h-screen bg-slate-50">
            <QuestionsSidebar />
            <div className="flex-1 min-w-0">
                <div className="bg-white border-b border-slate-200 px-6 pt-3 flex items-center gap-2">
                    <button
                        onClick={() => setActiveTab('questions')}
                        className="px-4 py-2 text-xs font-semibold border-b-2 border-transparent text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                        Reported Questions (MCQs)
                    </button>
                    <button
                        onClick={() => setActiveTab('enotes')}
                        className="px-4 py-2 text-xs font-bold border-b-2 border-indigo-600 text-indigo-600 cursor-pointer"
                    >
                        Reported E-Notes
                    </button>
                </div>
                <div className="p-6 max-w-6xl mx-auto">
                    <div className="mb-5">
                        <h1 className="text-xl font-extrabold text-slate-900">Reported E-Notes</h1>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Student-reported missing topics, diagram requests, and formatting/LaTeX issues.
                        </p>
                    </div>
                    <ReportedENotes />
                </div>
            </div>
        </div>
    );
}

export default function ReportedQuestionsPage() {
    return (
        <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading...</div>}>
            <ReportedHubContent />
        </Suspense>
    );
}
