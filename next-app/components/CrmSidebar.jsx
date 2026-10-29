'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import {
    Users,
    Flame,
    ShoppingCart,
    Layers,
    Award,
    Clock,
    Target,
    FileSpreadsheet,
    ArrowUpRight,
    ArrowLeft,
    CheckCircle2,
    Package,
    Shield,
    Sparkles,
    BookOpen,
    X
} from 'lucide-react';
import MultiSelect from './MultiSelect';

export default function CrmSidebar({
    selectedTab = 'all',
    onSelectTab,
    examFilter = 'all',
    onSelectExam,
    courseOptions = [],
    selectedCourseIds = [],
    onSelectCourses,
    metrics = {},
    onExportExcel
}) {
    const router = useRouter();
    const pathname = usePathname();

    const pipelineStages = [
        { key: 'all', label: 'All Leads', icon: Users, count: metrics.total, color: 'text-slate-600' },
        { key: 'hot', label: '🔥 Hot Leads', icon: Flame, count: metrics.hotCount, color: 'text-rose-600' },
        { key: 'abandoned', label: '🛒 Cart Drops', icon: ShoppingCart, count: metrics.abandonedCount, color: 'text-amber-600' },
        { key: 'single_buyer', label: '📦 Single Buyers', icon: Layers, count: metrics.singleBuyerCount, color: 'text-purple-600' },
        { key: 'free_test', label: '📝 Free Test Takers', icon: Award, count: metrics.freeTestCount, color: 'text-teal-600' },
        { key: 'dormant', label: '❄️ Inactive (10+ Days)', icon: Clock, count: undefined, color: 'text-slate-400' }
    ];

    const exams = [
        { key: 'all', label: 'All Exams' },
        { key: 'TNPSC AE', label: 'TNPSC AE' },
        { key: 'SSC JE', label: 'SSC JE' },
        { key: 'GATE Civil', label: 'GATE Civil' },
        { key: 'TRB Polytechnic', label: 'TRB Polytechnic' },
        { key: 'TNPSC Diploma / ITI', label: 'TNPSC ITI / Diploma' }
    ];

    return (
        <aside className="w-64 bg-white border-r border-slate-200 h-[calc(100vh-64px)] fixed top-16 left-0 overflow-y-auto hidden lg:block shrink-0 z-40">
            <div className="p-5 space-y-6">
                {/* Back to Admin & Section Title */}
                <div>
                    <button
                        onClick={() => router.push('/admin')}
                        className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 font-semibold mb-3 transition-colors"
                    >
                        <ArrowLeft size={14} />
                        <span>Admin Dashboard</span>
                    </button>
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                            <Flame size={18} />
                        </div>
                        <div>
                            <h2 className="text-sm font-black text-slate-900 leading-tight">Sales & CRM</h2>
                            <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Pipeline Engine</p>
                        </div>
                    </div>
                </div>

                {/* Quick Link to 4-in-1 Landing Page */}
                <Link
                    href="/prep-kit"
                    target="_blank"
                    className="w-full flex items-center justify-between px-3 py-2 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl text-blue-700 text-xs font-bold hover:shadow-sm transition-all"
                >
                    <span className="flex items-center gap-1.5">
                        <Sparkles size={14} className="text-blue-600" />
                        <span>View 4-in-1 Prep Page</span>
                    </span>
                    <ArrowUpRight size={13} />
                </Link>

                {/* Search & Multi-Select Course Filter */}
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3">
                    <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1">
                            <BookOpen size={13} className="text-blue-600" />
                            Filter by Course
                        </span>
                        {selectedCourseIds.length > 0 && (
                            <button
                                onClick={() => onSelectCourses && onSelectCourses([])}
                                className="text-[10px] text-rose-600 hover:underline font-bold"
                            >
                                Clear ({selectedCourseIds.length})
                            </button>
                        )}
                    </div>
                    <p className="text-[10px] text-slate-400 mb-2 leading-tight">
                        Displays members linked via batches or products
                    </p>
                    <MultiSelect
                        options={courseOptions}
                        value={selectedCourseIds}
                        onChange={onSelectCourses}
                        placeholder="Search & pick courses..."
                        searchable={true}
                    />
                    {selectedCourseIds.length > 0 && (
                        <div
                            className="mt-2 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-lg cursor-help flex items-center justify-between"
                            title={`Filtered Courses:\n${courseOptions.filter(c => selectedCourseIds.includes(c.value)).map(c => `• ${c.label}`).join('\n')}`}
                        >
                            <span>✓ Filtering by {selectedCourseIds.length} course(s)</span>
                            <span className="text-[9px] text-emerald-600 font-semibold underline">Hover for list</span>
                        </div>
                    )}
                </div>

                {/* Pipeline Stages */}
                <div>
                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 px-1">
                        Pipeline Funnel
                    </h3>
                    <div className="space-y-1">
                        {pipelineStages.map(stage => {
                            const IconComponent = stage.icon;
                            const isActive = selectedTab === stage.key;

                            return (
                                <button
                                    key={stage.key}
                                    onClick={() => onSelectTab && onSelectTab(stage.key)}
                                    className={`w-full flex items-center justify-between px-3 py-2 text-xs font-bold rounded-xl transition-all ${
                                        isActive
                                            ? 'bg-slate-900 text-white shadow-sm'
                                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                                    }`}
                                >
                                    <div className="flex items-center gap-2.5">
                                        <IconComponent size={15} className={isActive ? 'text-white' : stage.color} />
                                        <span>{stage.label}</span>
                                    </div>
                                    {stage.count !== undefined && (
                                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                                            isActive ? 'bg-slate-700 text-white' : 'bg-slate-100 text-slate-600'
                                        }`}>
                                            {stage.count}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Target Exam Filter */}
                <div>
                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 px-1">
                        Filter by Exam Target
                    </h3>
                    <div className="space-y-1">
                        {exams.map(exam => {
                            const isExamActive = examFilter === exam.key;
                            return (
                                <button
                                    key={exam.key}
                                    onClick={() => onSelectExam && onSelectExam(exam.key)}
                                    className={`w-full flex items-center justify-between px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                                        isExamActive
                                            ? 'bg-blue-50 text-blue-700 font-bold'
                                            : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                                    }`}
                                >
                                    <div className="flex items-center gap-2">
                                        <Target size={13} className={isExamActive ? 'text-blue-600' : 'text-slate-400'} />
                                        <span>{exam.label}</span>
                                    </div>
                                    {isExamActive && <CheckCircle2 size={13} className="text-blue-600" />}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* CRM Shortcuts & Export */}
                <div className="pt-2 border-t border-slate-100 space-y-1">
                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 px-1">
                        Actions & Data
                    </h3>
                    {onExportExcel && (
                        <button
                            onClick={onExportExcel}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-emerald-700 rounded-lg transition-colors"
                        >
                            <FileSpreadsheet size={15} className="text-emerald-600" />
                            <span>Export Leads to Excel</span>
                        </button>
                    )}
                    <button
                        onClick={() => router.push('/members')}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors"
                    >
                        <Users size={15} />
                        <span>Members Management</span>
                    </button>
                    <button
                        onClick={() => router.push('/admin/store')}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors"
                    >
                        <Package size={15} />
                        <span>Store Packages</span>
                    </button>
                </div>
            </div>
        </aside>
    );
}
