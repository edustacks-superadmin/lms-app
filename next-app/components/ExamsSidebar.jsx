'use client';

import React, { useState } from 'react';
import { Lock, Clock, CheckCircle, List, ChevronDown, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import CourseFilter from './CourseFilter';
import TagFilter from './TagFilter';
import AiExamGeneratorModal from './AiExamGeneratorModal';

const ExamsSidebar = () => {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
    const [showAiModal, setShowAiModal] = useState(false);

    const handleNavigate = (path) => {
        const params = new URLSearchParams(searchParams.toString());
        params.set('page', '1');
        const qs = params.toString();
        router.push(qs ? `${path}?${qs}` : path);
    };

    const isActive = (path) => {
        const statusParam = searchParams.get('status');
        if (path === '/exams/running') {
            return (pathname === '/exams' && !statusParam) || pathname === '/exams/running' || statusParam === 'running';
        }
        if (path === '/exams/upcoming') {
            return pathname === '/exams/upcoming' || statusParam === 'upcoming';
        }
        if (path === '/exams/completed') {
            return pathname === '/exams/completed' || statusParam === 'completed';
        }
        return pathname === path || pathname.startsWith(path);
    };

    const NavItem = ({ path, icon: Icon, label, colorClass = "text-blue-600" }) => {
        const active = isActive(path);
        return (
            <button
                type="button"
                onClick={() => handleNavigate(path)}
                className={`
                    w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 group cursor-pointer
                    ${active
                        ? 'bg-blue-50 text-blue-700 shadow-sm shadow-blue-100 ring-1 ring-blue-200/50'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}
                `}
            >
                <div className={`
                    p-1.5 rounded-lg transition-colors
                    ${active ? 'bg-white/80' : 'bg-slate-100 group-hover:bg-white text-slate-500 group-hover:text-slate-700'}
                `}>
                    <Icon size={18} className={active ? colorClass : 'currentColor'} />
                </div>
                {label}
                {active && <div className="ml-auto w-1.5 h-1.5 rounded-full bg-blue-600" />}
            </button>
        );
    };

    return (
        <>
            {/* Mobile Header / Quick Controls (lg:hidden) */}
            <div className="lg:hidden w-full border-b border-slate-200 bg-white p-3 sm:p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                    {/* Status Pills */}
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                        <button
                            type="button"
                            onClick={() => handleNavigate('/exams/running')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                                isActive('/exams/running')
                                    ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-300 shadow-sm'
                                    : 'text-slate-600 hover:bg-slate-50'
                            }`}
                        >
                            <Lock size={13} className="text-emerald-600 shrink-0" />
                            <span>Running</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleNavigate('/exams/upcoming')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                                isActive('/exams/upcoming')
                                    ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-300 shadow-sm'
                                    : 'text-slate-600 hover:bg-slate-50'
                            }`}
                        >
                            <Clock size={13} className="text-amber-600 shrink-0" />
                            <span>Upcoming</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleNavigate('/exams/completed')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                                isActive('/exams/completed')
                                    ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-300 shadow-sm'
                                    : 'text-slate-600 hover:bg-slate-50'
                            }`}
                        >
                            <CheckCircle size={13} className="text-blue-600 shrink-0" />
                            <span>Completed</span>
                        </button>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-1.5 shrink-0">
                        <button
                            type="button"
                            onClick={() => setShowAiModal(true)}
                            className="px-2.5 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-all flex items-center gap-1 cursor-pointer"
                        >
                            <Sparkles size={13} className="animate-pulse" />
                            <span>AI Gen</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => router.push('/exams/create')}
                            className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-all flex items-center gap-1 cursor-pointer"
                        >
                            <List size={13} />
                            <span>Create</span>
                        </button>
                    </div>
                </div>

                {/* Filter Accordion Toggle */}
                <div>
                    <button
                        type="button"
                        onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
                        className="w-full flex items-center justify-between px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 transition-colors cursor-pointer"
                    >
                        <span className="flex items-center gap-1.5">
                            <SlidersHorizontal size={13} className="text-slate-500" />
                            <span>Filter by Course / Tags</span>
                        </span>
                        <ChevronDown size={14} className={`text-slate-400 transition-transform ${mobileFiltersOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {mobileFiltersOpen && (
                        <div className="p-3 bg-white border border-slate-200 rounded-xl mt-2 space-y-4 shadow-sm animate-in fade-in duration-150">
                            <CourseFilter />
                            <div className="h-px bg-slate-100" />
                            <TagFilter type={['exam', 'all']} />
                        </div>
                    )}
                </div>
            </div>

            {/* Desktop Left Sidebar (hidden below lg) */}
            <aside className="hidden lg:block w-[280px] shrink-0 p-0 border-r border-slate-100 min-h-[calc(100vh-80px)] sticky top-20 self-start bg-white/50 backdrop-blur-sm">
                <div className="p-5 flex flex-col gap-6">

                    {/* Primary Actions */}
                    <div className="flex flex-col gap-2.5">
                        <button
                            type="button"
                            onClick={() => setShowAiModal(true)}
                            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 text-white rounded-xl font-bold text-sm shadow-md shadow-indigo-500/20 transition-all duration-200 hover:shadow-indigo-500/30 active:scale-[0.98] cursor-pointer"
                        >
                            <Sparkles size={18} className="animate-pulse" />
                            <span>✨ AI Exam Generator</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => router.push('/exams/create')}
                            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-semibold text-sm transition-all duration-200 active:scale-[0.98] cursor-pointer"
                        >
                            <List size={18} />
                            <span>Manual Create</span>
                        </button>
                    </div>

                    {/* Status Navigation */}
                    <div className="flex flex-col gap-1.5">
                        <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider px-2 mb-1">Status</span>
                        <NavItem
                            path="/exams/running"
                            icon={Lock}
                            label="Running Tests"
                            colorClass="text-emerald-600"
                        />
                        <NavItem
                            path="/exams/upcoming"
                            icon={Clock}
                            label="Upcoming Tests"
                            colorClass="text-amber-600"
                        />
                        <NavItem
                            path="/exams/completed"
                            icon={CheckCircle}
                            label="Completed Tests"
                            colorClass="text-blue-600"
                        />
                    </div>

                    <div className="h-px bg-slate-100 -mx-5" />

                    {/* Course Filter */}
                    <CourseFilter />

                    {/* Tag Filter */}
                    <TagFilter type={['exam', 'all']} />

                </div>
            </aside>

            {/* AI Exam Generator Modal */}
            <AiExamGeneratorModal
                isOpen={showAiModal}
                onClose={() => setShowAiModal(false)}
                onExamCreated={() => {
                    setShowAiModal(false);
                    router.refresh();
                }}
            />
        </>
    );
};

export default ExamsSidebar;
