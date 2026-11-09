'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Search, ChevronDown, Check, X } from 'lucide-react';

export default function SearchableSelect({
    options = [],
    value,
    onChange,
    placeholder = 'Select...',
    searchPlaceholder = 'Type to search...',
    disabled = false,
    emptyLabel = null,
    className = '',
    triggerClassName = ''
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState('');
    const containerRef = useRef(null);
    const inputRef = useRef(null);

    // Close when clicking outside
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Auto-focus search input when opening
    useEffect(() => {
        if (isOpen && inputRef.current) {
            inputRef.current.focus();
        }
        if (!isOpen) {
            setSearch('');
        }
    }, [isOpen]);

    // Find selected item
    const selectedItem = useMemo(() => {
        if (value === null || value === undefined || value === '') return null;
        return options.find(o => String(o.id) === String(value));
    }, [options, value]);

    // Filter options based on search term
    const filteredOptions = useMemo(() => {
        if (!search.trim()) return options;
        const q = search.toLowerCase();
        return options.filter(o => 
            String(o.label || '').toLowerCase().includes(q) ||
            String(o.id || '').toLowerCase().includes(q)
        );
    }, [options, search]);

    return (
        <div ref={containerRef} className={`relative ${className}`}>
            {/* Trigger Button */}
            <button
                type="button"
                disabled={disabled}
                onClick={() => setIsOpen(!isOpen)}
                className={`w-full flex items-center justify-between px-3 py-2 bg-white border border-slate-300 rounded-lg text-left text-sm transition-all shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 ${
                    disabled ? 'opacity-50 cursor-not-allowed bg-slate-50' : 'hover:border-slate-400 cursor-pointer'
                } ${triggerClassName}`}
            >
                <span className={`truncate flex-1 font-medium ${selectedItem ? 'text-slate-900' : 'text-slate-400'}`}>
                    {selectedItem ? selectedItem.label : placeholder}
                </span>

                <div className="flex items-center gap-1 ml-1.5 shrink-0 text-slate-400">
                    {selectedItem && !disabled && (
                        <div
                            onClick={(e) => {
                                e.stopPropagation();
                                onChange('');
                            }}
                            className="p-0.5 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors"
                        >
                            <X className="w-3.5 h-3.5" />
                        </div>
                    )}
                    <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isOpen ? 'rotate-180 text-blue-600' : ''}`} />
                </div>
            </button>

            {/* Dropdown Popover */}
            {isOpen && (
                <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                    {/* Search Input */}
                    <div className="p-2 border-b border-slate-100 bg-slate-50/70">
                        <div className="relative">
                            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                ref={inputRef}
                                type="text"
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                placeholder={searchPlaceholder}
                                className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 font-medium"
                            />
                        </div>
                        {options.length > 10 && (
                            <div className="flex justify-between items-center text-[10px] text-slate-400 px-1 pt-1.5 font-medium">
                                <span>{filteredOptions.length} of {options.length} options</span>
                                {search && <span className="text-blue-600 cursor-pointer" onClick={() => setSearch('')}>Clear search</span>}
                            </div>
                        )}
                    </div>

                    {/* Options List */}
                    <div className="max-h-56 overflow-y-auto p-1 divide-y divide-slate-50">
                        {emptyLabel && (
                            <div
                                onClick={() => {
                                    onChange('');
                                    setIsOpen(false);
                                }}
                                className={`px-3 py-2 text-xs rounded-lg cursor-pointer flex items-center justify-between text-slate-500 hover:bg-slate-50 font-medium ${
                                    !value ? 'bg-blue-50 text-blue-700 font-semibold' : ''
                                }`}
                            >
                                <span>{emptyLabel}</span>
                                {!value && <Check className="w-3.5 h-3.5 text-blue-600" />}
                            </div>
                        )}

                        {filteredOptions.length === 0 ? (
                            <div className="p-4 text-center text-xs text-slate-400">
                                No matching results found
                            </div>
                        ) : (
                            filteredOptions.map((opt) => {
                                const isSelected = String(opt.id) === String(value);
                                return (
                                    <div
                                        key={opt.id}
                                        onClick={() => {
                                            onChange(opt.id);
                                            setIsOpen(false);
                                        }}
                                        className={`px-3 py-2 text-xs rounded-lg cursor-pointer flex items-center justify-between transition-colors ${
                                            isSelected
                                                ? 'bg-blue-50 text-blue-700 font-semibold'
                                                : 'text-slate-700 hover:bg-slate-50'
                                        }`}
                                    >
                                        <span className="truncate flex-1 pr-2">{opt.label}</span>
                                        {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
