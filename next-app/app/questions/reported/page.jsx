'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import ReportedQuestions from '../../../components/ReportedQuestions';
import ReportedENotes from '../../../components/ReportedENotes';

function ReportedHubContent() {
    const searchParams = useSearchParams();
    const initialTab = searchParams.get('tab') === 'enotes' ? 'enotes' : 'questions';
    const [activeTab, setActiveTab] = useState(initialTab);

    return (
        <div>
            <div className="bg-white border-b border-slate-200 px-6 pt-3 flex items-center gap-2">
                <button
                    onClick={() => setActiveTab('questions')}
                    className={`px-4 py-2 text-xs border-b-2 cursor-pointer ${
                        activeTab === 'questions'
                            ? 'font-bold border-indigo-600 text-indigo-600'
                            : 'font-semibold border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                >
                    Reported Questions (MCQs)
                </button>
                <button
                    onClick={() => setActiveTab('enotes')}
                    className={`px-4 py-2 text-xs border-b-2 cursor-pointer ${
                        activeTab === 'enotes'
                            ? 'font-bold border-indigo-600 text-indigo-600'
                            : 'font-semibold border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                >
                    Reported E-Notes
                </button>
            </div>

            {activeTab === 'questions' ? (
                <ReportedQuestions />
            ) : (
                <div className="p-6 max-w-6xl mx-auto">
                    <div className="mb-5">
                        <h1 className="text-xl font-extrabold text-slate-900">Reported E-Notes</h1>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Student-reported missing topics, diagram requests, and formatting/LaTeX issues.
                        </p>
                    </div>
                    <ReportedENotes />
                </div>
            )}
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
