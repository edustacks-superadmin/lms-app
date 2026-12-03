'use client';

import React, { useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { List, Navigation, AlertCircle, Folder, Tag, FileQuestion, SlidersHorizontal, ChevronDown } from 'lucide-react';
import QuestionFilters from './QuestionFilters';

const QuestionsSidebar = () => {
    const router = useRouter();
    const pathname = usePathname();
    const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

    const isQuestionsList = pathname === '/questions';

    const menuItems = [
        { icon: List, label: 'Questions', path: '/questions' },
        { icon: Navigation, label: 'Directions', path: '/questions/directions', comingSoon: true },
        { icon: AlertCircle, label: 'Reported', path: '/questions/reported' },
        { icon: Folder, label: 'Folders', path: '/questions/folders' },
        { icon: Tag, label: 'Subjects', path: '/questions/subjects' }
    ];

    const isActive = (itemPath) => {
        if (itemPath === '/questions') {
            return pathname === '/questions';
        }
        return pathname.startsWith(itemPath);
    };

    return (
        <>
            {/* Mobile Header / Quick Navigation (lg:hidden) */}
            <div className="lg:hidden w-full border-b border-slate-200 bg-white p-2.5 sm:p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                    {/* Horizontal scrollable nav pills */}
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                        {menuItems.map((item) => {
                            const Icon = item.icon;
                            const active = isActive(item.path);
                            return (
                                <button
                                    key={item.path}
                                    type="button"
                                    onClick={() => !item.comingSoon && router.push(item.path)}
                                    disabled={item.comingSoon}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                                        active
                                            ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-300 shadow-sm'
                                            : item.comingSoon
                                                ? 'text-slate-400 opacity-60 cursor-not-allowed'
                                                : 'text-slate-600 hover:bg-slate-50'
                                    }`}
                                >
                                    <Icon size={14} className={active ? 'text-blue-600' : 'text-slate-400'} />
                                    <span>{item.label}</span>
                                    {item.comingSoon && (
                                        <span className="bg-amber-100 text-amber-700 text-[9px] font-bold px-1.5 py-0.2 rounded-full">
                                            SOON
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {/* Filter Toggle Button (shown when on questions list) */}
                    {isQuestionsList && (
                        <button
                            type="button"
                            onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                                mobileFiltersOpen
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                        >
                            <SlidersHorizontal size={13} />
                            <span>Filters</span>
                            <ChevronDown size={13} className={`transition-transform duration-200 ${mobileFiltersOpen ? 'rotate-180' : ''}`} />
                        </button>
                    )}
                </div>

                {/* Collapsible Mobile Filters */}
                {isQuestionsList && mobileFiltersOpen && (
                    <div className="pt-2 border-t border-slate-100 animate-in fade-in slide-in-from-top-2 duration-200 bg-slate-50/70 rounded-lg p-2">
                        <QuestionFilters />
                    </div>
                )}
            </div>

            {/* Desktop Sidebar (hidden on mobile, visible on lg) */}
            <aside className="w-64 border-r border-slate-200 bg-white lg:sticky lg:top-[var(--header-height,80px)] lg:max-h-[calc(100vh-var(--header-height,80px))] overflow-y-auto hidden lg:block shrink-0 scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
                <div className="p-6">
                    <div className="flex items-center gap-2 mb-6 px-3">
                        <div className="w-8 h-8 bg-blue-100 text-blue-600 rounded-lg flex items-center justify-center">
                            <FileQuestion size={18} />
                        </div>
                        <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                            Question Bank
                        </h3>
                    </div>

                    <nav className="space-y-1">
                        {menuItems.map((item) => {
                            const Icon = item.icon;
                            const active = isActive(item.path);

                            return (
                                <button
                                    key={item.path}
                                    onClick={() => !item.comingSoon && router.push(item.path)}
                                    disabled={item.comingSoon}
                                    className={`
                                        w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer
                                        ${active
                                            ? 'bg-blue-50 text-blue-700 shadow-sm'
                                            : item.comingSoon
                                                ? 'text-slate-400 opacity-60 cursor-not-allowed'
                                                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}
                                    `}
                                >
                                    <Icon size={18} className={active ? 'text-blue-600' : 'text-slate-400 group-hover:text-slate-600'} />
                                    <span className="flex-1 text-left">{item.label}</span>
                                    {item.comingSoon && (
                                        <span className="bg-amber-100 text-amber-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                            SOON
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </nav>
                </div>
                <QuestionFilters />
            </aside>
        </>
    );
};

export default QuestionsSidebar;
