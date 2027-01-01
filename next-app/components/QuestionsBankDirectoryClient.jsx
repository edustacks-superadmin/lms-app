'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { ChevronRight, Layers, Search, X } from 'lucide-react';
import TinyAsrMicButton from './TinyAsrMicButton';

export default function QuestionsBankDirectoryClient({ items = [] }) {
    const [searchQuery, setSearchQuery] = useState('');

    const filteredItems = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return items;

        return items
            .map((subj) => {
                const parentMatches = subj.name.toLowerCase().includes(q);
                const matchingChildren = subj.children.filter((c) =>
                    c.name.toLowerCase().includes(q)
                );

                if (parentMatches) {
                    return subj;
                }
                if (matchingChildren.length > 0) {
                    return {
                        ...subj,
                        children: matchingChildren,
                    };
                }
                return null;
            })
            .filter(Boolean);
    }, [items, searchQuery]);

    const isSearching = Boolean(searchQuery.trim());

    return (
        <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <Layers className="w-5 h-5 text-blue-600" />
                    <h2 className="text-lg font-bold text-slate-900">
                        Browse by Subject
                        <span className="ml-2 text-xs font-semibold text-slate-500">
                            ({filteredItems.length})
                        </span>
                    </h2>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-96">
                    <div className="relative flex-1">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search subjects, codes, or topics..."
                            className="w-full pl-9 pr-8 py-2 text-sm bg-white border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 shadow-2xs"
                        />
                        {isSearching && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                aria-label="Clear search"
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        )}
                    </div>
                    <TinyAsrMicButton
                        defaultLang="en"
                        onTranscript={(text) => setSearchQuery(text)}
                    />
                </div>
            </div>

            {filteredItems.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                    No subjects or topics matched &ldquo;{searchQuery.trim()}&rdquo;.
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredItems.map((subj) => {
                        const visibleChildren = isSearching
                            ? subj.children
                            : subj.children.slice(0, 8);
                        const hiddenCount = isSearching
                            ? 0
                            : Math.max(0, subj.children.length - visibleChildren.length);

                        return (
                            <div
                                key={subj.id}
                                className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between hover:border-blue-200 transition-colors"
                            >
                                <div>
                                    <Link
                                        href={`/questions-bank/${subj.slug}`}
                                        prefetch={false}
                                        className="text-base font-bold text-slate-900 hover:text-blue-600 transition-colors flex items-start justify-between gap-2"
                                    >
                                        <span>{subj.name}</span>
                                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                                    </Link>
                                    <div className="mt-1.5">
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700">
                                            {subj.totalQuestions.toLocaleString()} MCQs
                                        </span>
                                    </div>
                                    {visibleChildren.length > 0 && (
                                        <div className="mt-3 flex flex-wrap gap-1.5">
                                            {visibleChildren.map((child) => (
                                                <Link
                                                    key={child.id}
                                                    href={`/questions-bank/${child.slug}`}
                                                    prefetch={false}
                                                    className="text-xs px-2.5 py-1 rounded-md bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 transition-colors"
                                                >
                                                    {child.name}
                                                </Link>
                                            ))}
                                            {hiddenCount > 0 && (
                                                <Link
                                                    href={`/questions-bank/${subj.slug}`}
                                                    prefetch={false}
                                                    className="text-xs px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 font-semibold hover:bg-blue-100 transition-colors"
                                                >
                                                    +{hiddenCount} more
                                                </Link>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );
}
