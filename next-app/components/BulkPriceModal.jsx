'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { X, IndianRupee, Check, Sparkles, Search } from 'lucide-react';

function roundUpTo9(val) {
    const n = Math.max(9, Math.ceil(Number(val) || 0));
    const rem = n % 10;
    return rem === 9 ? n : n + (9 - rem);
}

const PRESETS = [
    { id: 'all', label: 'All Products', test: () => true },
    { id: 'test_series', label: 'Online Test Series', test: (t) => /test\s*series|mock\s*test/i.test(t) },
    { id: 'enotes', label: 'ENotes / Notes', test: (t) => /\be-?notes?\b|\bnotes\b/i.test(t) },
    { id: 'pyqs', label: 'PYQs E-Booklet', test: (t) => /pyq|booklet/i.test(t) },
    { id: 'echart', label: 'Revision E-Chart', test: (t) => /e-?chart|revision\s*chart/i.test(t) },
    { id: 'combo', label: 'Complete Combo', test: (t) => /combo|bundle/i.test(t) },
    { id: 'degree', label: 'Degree Standard', test: (t) => /degree|\bae\b|gate|assistant\s*engineer|ese/i.test(t) },
    { id: 'diploma', label: 'Diploma / ITI', test: (t) => /diploma|\biti\b|\bjdo\b|draughtsman|driller|surveyor/i.test(t) },
];

export default function BulkPriceModal({ isOpen, onClose, products = [], categories: propCategories = [], preselectedIds = [], onApplied }) {
    const [categories, setCategories] = useState(propCategories);
    const [presetId, setPresetId] = useState(preselectedIds.length > 0 ? 'selected' : 'all');
    const [categoryId, setCategoryId] = useState('all');
    const [keyword, setKeyword] = useState('');
    const [mode, setMode] = useState('percent'); // 'percent' | 'flat' | 'fixed'
    const [valueInput, setValueInput] = useState('10');
    const [mrpMode, setMrpMode] = useState('keep'); // 'keep' | 'scale' | 'double'
    const [excludedIds, setExcludedIds] = useState(new Set());
    const [saving, setSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    useEffect(() => {
        if (isOpen) {
            setPresetId(preselectedIds.length > 0 ? 'selected' : 'all');
            setExcludedIds(new Set());
            setErrorMsg('');
            if (propCategories.length > 0) {
                setCategories(propCategories);
            } else {
                fetch('/api/admin/store/categories')
                    .then((r) => r.json())
                    .then((d) => { if (Array.isArray(d)) setCategories(d); })
                    .catch(() => {});
            }
        }
    }, [isOpen, preselectedIds.length, propCategories]);

    const matchedProducts = useMemo(() => {
        const preSet = new Set(preselectedIds);
        const kw = keyword.trim().toLowerCase();
        const activePreset = PRESETS.find((p) => p.id === presetId);

        return products.filter((p) => {
            if (presetId === 'selected' && !preSet.has(p.id)) return false;
            if (presetId !== 'selected' && activePreset && !activePreset.test(p.title || '')) return false;
            if (categoryId !== 'all' && String(p.category_id) !== String(categoryId)) return false;
            if (kw && !(p.title || '').toLowerCase().includes(kw)) return false;
            return true;
        });
    }, [products, preselectedIds, presetId, categoryId, keyword]);

    const previewRows = useMemo(() => {
        const numVal = parseFloat(valueInput);
        const hasValidVal = Number.isFinite(numVal);

        return matchedProducts.map((p) => {
            const curPrice = Number(p.price) || 0;
            const curMrp = Number(p.strikethrough_price) || 0;

            let rawNewPrice = curPrice;
            if (hasValidVal) {
                if (mode === 'percent') rawNewPrice = curPrice * (1 + numVal / 100);
                else if (mode === 'flat') rawNewPrice = curPrice + numVal;
                else if (mode === 'fixed') rawNewPrice = numVal;
            }
            const newPrice = roundUpTo9(Math.max(9, rawNewPrice));

            let newMrp = curMrp || null;
            if (mrpMode === 'scale' && curMrp > 0 && curPrice > 0) {
                const ratio = newPrice / curPrice;
                newMrp = roundUpTo9(curMrp * ratio);
            } else if (mrpMode === 'double') {
                newMrp = roundUpTo9(newPrice * 2);
            }

            return {
                id: p.id,
                title: p.title,
                curPrice,
                newPrice,
                delta: newPrice - curPrice,
                curMrp,
                newMrp,
                checked: !excludedIds.has(p.id),
            };
        });
    }, [matchedProducts, mode, valueInput, mrpMode, excludedIds]);

    const selectedRows = previewRows.filter((r) => r.checked);

    const toggleRow = (id) => {
        setExcludedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleApply = async () => {
        if (selectedRows.length === 0) {
            setErrorMsg('Select at least 1 product to update.');
            return;
        }
        setSaving(true);
        setErrorMsg('');
        try {
            const payload = {
                roundTo9: true,
                updates: selectedRows.map((r) => ({
                    id: r.id,
                    price: r.newPrice,
                    ...(mrpMode !== 'keep' && r.newMrp ? { strikethrough_price: r.newMrp } : {}),
                })),
            };
            const res = await fetch('/api/admin/store/products/bulk-price', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Failed to update prices');
            }
            if (onApplied) await onApplied(data.updatedCount);
            onClose();
        } catch (err) {
            setErrorMsg(err.message || 'Update failed');
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[200] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center">
                            <IndianRupee size={20} />
                        </div>
                        <div>
                            <h2 className="text-lg font-extrabold text-slate-900">Bulk Price Updater</h2>
                            <p className="text-xs text-slate-500 font-medium">
                                Filter by product type, adjust by % / ₹ / fixed price — always rounded up to nearest <span className="font-bold text-blue-600">...9</span>
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100">
                        <X size={20} />
                    </button>
                </div>

                {/* Filters & Controls */}
                <div className="p-5 border-b border-slate-100 space-y-4 bg-white">
                    {/* Preset Chips */}
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">1. Target Products</div>
                        <div className="flex flex-wrap gap-2">
                            {preselectedIds.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setPresetId('selected')}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                                        presetId === 'selected'
                                            ? 'bg-blue-600 text-white border-blue-600'
                                            : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                                    }`}
                                >
                                    Checked in Store ({preselectedIds.length})
                                </button>
                            )}
                            {PRESETS.map((p) => (
                                <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => setPresetId(p.id)}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                                        presetId === p.id
                                            ? 'bg-slate-900 text-white border-slate-900'
                                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                    }`}
                                >
                                    {p.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Category + Keyword */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <select
                            value={categoryId}
                            onChange={(e) => setCategoryId(e.target.value)}
                            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 bg-slate-50"
                        >
                            <option value="all">All Categories</option>
                            {categories.map((c) => (
                                <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                        </select>
                        <div className="relative">
                            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={keyword}
                                onChange={(e) => setKeyword(e.target.value)}
                                placeholder="Extra keyword filter (e.g. Degree, Code 398, TGPSC)..."
                                className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 bg-slate-50"
                            />
                        </div>
                    </div>

                    {/* Pricing Rule */}
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">2. Price Adjustment (Auto Rounded Up to ...9)</div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <select
                                value={mode}
                                onChange={(e) => setMode(e.target.value)}
                                className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 bg-slate-50"
                            >
                                <option value="percent">Percentage (+/- %)</option>
                                <option value="flat">Flat Amount (+/- ₹)</option>
                                <option value="fixed">Set Fixed Price (₹)</option>
                            </select>

                            <input
                                type="number"
                                value={valueInput}
                                onChange={(e) => setValueInput(e.target.value)}
                                placeholder={mode === 'percent' ? 'e.g. 15 or -10' : mode === 'flat' ? 'e.g. 100 or -50' : 'e.g. 499'}
                                className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 bg-white"
                            />

                            <select
                                value={mrpMode}
                                onChange={(e) => setMrpMode(e.target.value)}
                                className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 bg-slate-50"
                            >
                                <option value="keep">MRP: Keep Unchanged</option>
                                <option value="scale">MRP: Scale &amp; Round to ...9</option>
                                <option value="double">MRP: 2× New Price (...9)</option>
                            </select>
                        </div>
                    </div>
                </div>

                {/* Preview Table */}
                <div className="flex-1 overflow-y-auto px-5 py-3 bg-slate-50/40">
                    {previewRows.length === 0 ? (
                        <div className="py-12 text-center text-sm text-slate-500 font-medium">
                            No products match your current filters.
                        </div>
                    ) : (
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="text-[11px] font-bold uppercase text-slate-400 border-b border-slate-200">
                                    <th className="py-2 pr-3 w-8"></th>
                                    <th className="py-2 pr-3">Product ({selectedRows.length}/{previewRows.length})</th>
                                    <th className="py-2 pr-3 text-right">Current</th>
                                    <th className="py-2 pr-3 text-right">New (...9)</th>
                                    <th className="py-2 text-right">Change</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-sm">
                                {previewRows.map((row) => (
                                    <tr key={row.id} className={row.checked ? 'bg-white' : 'bg-slate-50 opacity-50'}>
                                        <td className="py-2.5 pr-3">
                                            <input
                                                type="checkbox"
                                                checked={row.checked}
                                                onChange={() => toggleRow(row.id)}
                                                className="w-4 h-4 rounded accent-blue-600 cursor-pointer"
                                            />
                                        </td>
                                        <td className="py-2.5 pr-3 font-semibold text-slate-800">{row.title}</td>
                                        <td className="py-2.5 pr-3 text-right text-slate-500 font-medium">₹{row.curPrice}</td>
                                        <td className="py-2.5 pr-3 text-right font-extrabold text-blue-700">₹{row.newPrice}</td>
                                        <td className="py-2.5 text-right font-bold">
                                            <span className={row.delta > 0 ? 'text-emerald-600' : row.delta < 0 ? 'text-amber-600' : 'text-slate-400'}>
                                                {row.delta > 0 ? `+₹${row.delta}` : row.delta < 0 ? `-₹${Math.abs(row.delta)}` : 'No change'}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>

                {/* Footer */}
                <div className="px-6 py-4 border-t border-slate-100 bg-white flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-semibold">
                        <Sparkles size={15} className="text-blue-600" />
                        <span>All new prices automatically round up to end in 9 (e.g. ₹574 → ₹579)</span>
                    </div>
                    {errorMsg && <span className="text-xs font-bold text-red-600">{errorMsg}</span>}
                    <div className="flex items-center gap-2.5">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-600 hover:bg-slate-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={saving || selectedRows.length === 0}
                            onClick={handleApply}
                            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 disabled:opacity-50 shadow-sm"
                        >
                            <Check size={16} />
                            <span>{saving ? 'Updating...' : `Apply to ${selectedRows.length} Products`}</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
