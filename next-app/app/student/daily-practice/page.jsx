'use client';

import React from 'react';
import { Flame } from 'lucide-react';
import DailyPracticeSection from '../../../components/DailyPracticeSection';

export default function DailyPracticePage() {
    return (
        <div className="min-h-screen bg-slate-50/70 p-4 sm:p-6">
            <div className="w-full max-w-7xl mx-auto space-y-5">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                        <Flame className="w-5 h-5" />
                    </div>
                    <div>
                        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                            Daily MCQs &amp; Current Affairs
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-500">
                            Solve today&apos;s question, listen to daily news, and keep your study streak alive.
                        </p>
                    </div>
                </div>

                <DailyPracticeSection />
            </div>
        </div>
    );
}
