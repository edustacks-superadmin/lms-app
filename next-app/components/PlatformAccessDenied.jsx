'use client';

import React from 'react';
import { ShieldAlert, Download, ArrowLeft } from 'lucide-react';
import {
    isDesktopClient,
    DESKTOP_APP_DOWNLOAD_URL,
    DESKTOP_MAC_DOWNLOAD_URL
} from '../lib/platformAccess';

export default function PlatformAccessDenied({
    title = 'Access Restricted',
    courseTitle = null,
    onBack
}) {
    const isDesktop = isDesktopClient();

    return (
        <div className="py-8 px-6 max-w-[600px] mx-auto min-h-[70vh] flex items-center justify-center">
            <div className="text-center py-10 px-8 bg-red-50 dark:bg-slate-900 rounded-2xl border border-red-200 dark:border-red-900/60 shadow-sm w-full">
                <div className="inline-flex p-4 bg-red-100 dark:bg-red-950/60 rounded-full mb-5">
                    <ShieldAlert size={44} className="text-red-600 dark:text-red-400" />
                </div>
                <h2 className="text-2xl font-bold text-red-800 dark:text-red-300 mb-3">
                    {title}
                </h2>
                {courseTitle && (
                    <div className="text-xs font-semibold uppercase tracking-wider text-red-600 dark:text-red-400 mb-3">
                        {courseTitle}
                    </div>
                )}
                <p className="text-red-900 dark:text-slate-300 text-sm sm:text-base mb-6 leading-relaxed">
                    {isDesktop
                        ? 'This exam belongs to a course that is not available on the Desktop App. Please access it using an enabled platform.'
                        : 'This exam belongs to a course that is disabled on web browsers. Please attend and review it using the Desktop App or Mobile App.'}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3">
                    {!isDesktop && (
                        <>
                            <a
                                href={DESKTOP_APP_DOWNLOAD_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 py-2.5 px-5 bg-blue-600 text-white rounded-lg text-sm font-semibold transition-colors hover:bg-blue-700"
                            >
                                <Download size={16} />
                                Windows App
                            </a>
                            <a
                                href={DESKTOP_MAC_DOWNLOAD_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 py-2.5 px-5 bg-slate-800 text-white rounded-lg text-sm font-semibold transition-colors hover:bg-slate-900 border border-slate-700"
                            >
                                <Download size={16} />
                                Mac App
                            </a>
                        </>
                    )}
                    {onBack && (
                        <button
                            onClick={onBack}
                            className="inline-flex items-center gap-2 py-2.5 px-5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-semibold transition-colors hover:bg-slate-50 dark:hover:bg-slate-700"
                        >
                            <ArrowLeft size={16} />
                            Go Back
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
