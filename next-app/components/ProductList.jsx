'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { 
    Tag, GripVertical, Package, Search, Edit2, Eye, 
    Trash2, Check, X, ChevronRight, FileText, Plus, 
    Clock, Table, LayoutGrid, ExternalLink, FileDown, IndianRupee, RotateCcw 
} from 'lucide-react';
import { supabase } from '@/supabaseClient';
import * as XLSX from 'xlsx';
import { useProducts } from '../context/ProductContext';
import ProductStats from './ProductStats';
import BulkPriceModal from './BulkPriceModal';

import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    verticalListSortingStrategy,
    useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import Link from 'next/link';

const ProductCard = ({ product, dragHandleProps, isDragging, isSelected, onToggleSelect, onToggleStatus }) => {
    const router = useRouter();

    // Calculate discount %
    const discountObj = React.useMemo(() => {
        if (product.strikethrough_price && product.price && Number(product.strikethrough_price) > Number(product.price)) {
            const pct = Math.round(((Number(product.strikethrough_price) - Number(product.price)) / Number(product.strikethrough_price)) * 100);
            return { hasDiscount: true, pct };
        }
        return { hasDiscount: false, pct: 0 };
    }, [product.price, product.strikethrough_price]);

    return (
        <div
            className={`
                group relative bg-white border rounded-2xl overflow-hidden transition-all duration-300 flex flex-col h-full
                ${isDragging ? 'opacity-50 shadow-none scale-95 border-blue-400' : 'hover:shadow-xl hover:border-blue-100 border-slate-200 shadow-sm'}
                ${isSelected ? 'ring-2 ring-blue-500 border-blue-500 bg-blue-50/10' : ''}
            `}
        >
            {/* Selection Checkbox */}
            <div className={`absolute top-3 left-3 z-30 transition-opacity duration-200 ${isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={(e) => {
                        e.stopPropagation();
                        onToggleSelect(product.id);
                    }}
                    className="w-5 h-5 rounded-md border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shadow-sm"
                />
            </div>

            {/* Drag Handle */}
            {dragHandleProps && !isSelected && (
                <div
                    {...dragHandleProps}
                    onClick={(e) => { e.stopPropagation(); e.preventDefault(); }}
                    className="absolute top-3 left-10 z-20 p-2 bg-white/90 backdrop-blur-sm rounded-lg shadow-sm cursor-grab active:cursor-grabbing hover:bg-white text-slate-400 hover:text-slate-600 transition-all opacity-0 group-hover:opacity-100"
                >
                    <GripVertical size={16} />
                </div>
            )}

            {/* Status Quick Toggle */}
            <div className={`absolute top-3 right-3 z-30 flex items-center gap-2 transition-opacity duration-200 ${isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                <button
                    onClick={(e) => {
                        e.stopPropagation();
                        onToggleStatus(product.id);
                    }}
                    className={`
                        p-2 rounded-lg backdrop-blur-md shadow-sm border transition-all hover:scale-110 active:scale-90
                        ${product.status === 'approved'
                            ? 'bg-emerald-50/90 text-emerald-600 border-emerald-100'
                            : 'bg-slate-50/90 text-slate-400 border-slate-100'}
                    `}
                    title={product.status === 'approved' ? 'Unapprove Product' : 'Approve Product'}
                >
                    {product.status === 'approved' ? <Check size={16} strokeWidth={3} /> : <X size={16} strokeWidth={3} />}
                </button>
            </div>

            {/* Image Area */}
            <div
                className="aspect-[16/10] w-full bg-slate-50 flex items-center justify-center overflow-hidden relative group-hover:bg-slate-100/50 transition-colors cursor-pointer shrink-0"
                onClick={() => router.push(`/admin/store/product/${product.id}`)}
            >
                {product.image ? (
                    <img
                        src={product.image}
                        alt={product.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                ) : (
                    <div className="flex flex-col items-center gap-2 text-slate-300">
                        <Package size={40} strokeWidth={1.5} />
                        <span className="text-[10px] font-bold uppercase tracking-widest">No Asset</span>
                    </div>
                )}

                {/* Discount Badge */}
                {discountObj.hasDiscount && (
                    <div className="absolute bottom-3 left-3 px-2 py-1 bg-red-600 text-white text-[10px] font-black rounded-lg shadow-lg uppercase tracking-tight">
                        {discountObj.pct}% OFF
                    </div>
                )}
            </div>

            {/* Content Area */}
            <div className="p-5 flex flex-col flex-1">
                {/* Title (2 lines max, legible) */}
                <h3 
                    onClick={() => router.push(`/admin/store/product/${product.id}`)}
                    className="font-bold text-slate-800 line-clamp-2 min-h-[2.6rem] leading-snug group-hover:text-blue-600 transition-colors cursor-pointer mb-2" 
                    title={product.title}
                >
                    {product.title}
                </h3>

                {/* Meta row: Validity and Status */}
                <div className="flex items-center gap-2 mb-3 text-xs">
                    <span className="inline-flex items-center gap-1 font-medium bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
                        <Clock size={12} className="text-slate-400" />
                        <span>{product.validity ? `${product.validity} Days` : '365 Days'}</span>
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                        product.status === 'approved' || product.is_active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}>
                        {product.status === 'approved' || product.is_active ? 'Active' : 'Draft'}
                    </span>
                </div>

                {/* Short Description */}
                {product.short_description ? (
                    <p className="text-xs text-slate-500 line-clamp-2 h-8 mb-4 leading-relaxed">
                        {product.short_description}
                    </p>
                ) : (
                    <div className="h-8 mb-4" />
                )}

                {/* Footer / Price & Actions */}
                <div className="flex items-center justify-between mt-auto pt-3 border-t border-slate-100">
                    <div className="flex items-baseline gap-2">
                        <span className="text-xl font-black text-slate-900 tracking-tight">
                            ₹{product.price || '0'}
                        </span>
                        {discountObj.hasDiscount && (
                            <span className="text-xs text-slate-400 line-through font-medium">
                                ₹{product.strikethrough_price}
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                router.push(`/admin/store/edit/${product.id}`);
                            }}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Edit Product"
                        >
                            <Edit2 size={16} />
                        </button>
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                router.push(`/admin/store/product/${product.id}`);
                            }}
                            className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                            title="View Details"
                        >
                            <Eye size={16} />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

const SortableProduct = ({ product, isSelected, onToggleSelect, onToggleStatus }) => {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging
    } = useSortable({ id: product.id });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
    };

    return (
        <div ref={setNodeRef} style={style} className="h-full">
            <ProductCard
                product={product}
                dragHandleProps={{ ...attributes, ...listeners }}
                isDragging={isDragging}
                isSelected={isSelected}
                onToggleSelect={onToggleSelect}
                onToggleStatus={onToggleStatus}
            />
        </div>
    );
};

const ProductList = () => {
    const router = useRouter();
    const searchParams = useSearchParams();
    const categoryFilter = searchParams.get('category');
    const statusFilter = searchParams.get('status') || 'approved';
    const tagsFilter = searchParams.get('tags');
    const { products, fetchProducts, updateProductOrder, toggleProductStatus, bulkUpdateProducts, loading } = useProducts();
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedIds, setSelectedIds] = useState([]);
    const [viewMode, setViewMode] = useState('cards'); // 'cards' or 'table'
    const [isBulkPriceOpen, setIsBulkPriceOpen] = useState(false);
    const [hasBulkPriceUndo, setHasBulkPriceUndo] = useState(false);

    useEffect(() => {
        try {
            const raw = localStorage.getItem('lms_last_bulk_price_undo');
            const parsed = raw ? JSON.parse(raw) : null;
            setHasBulkPriceUndo(Boolean(parsed?.snapshots?.length));
        } catch {
            setHasBulkPriceUndo(false);
        }
    }, []);

    // Load saved view mode preference
    useEffect(() => {
        try {
            const saved = localStorage.getItem('store_products_view_mode');
            if (saved === 'cards' || saved === 'table') {
                setViewMode(saved);
            }
        } catch (e) {}
    }, []);

    const handleViewModeChange = (mode) => {
        setViewMode(mode);
        try {
            localStorage.setItem('store_products_view_mode', mode);
        } catch (e) {}
    };

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    useEffect(() => {
        fetchProducts();
    }, []);

    const handleDragEnd = async (event) => {
        const { active, over } = event;
        if (active.id !== over.id) {
            const oldIndex = products.findIndex((p) => p.id === active.id);
            const newIndex = products.findIndex((p) => p.id === over.id);
            const reorderedProducts = arrayMove(products, oldIndex, newIndex);
            await updateProductOrder(reorderedProducts);
        }
    };

    // Filter Logic
    const filteredProducts = products.filter(product => {
        // 1. Category Filter
        if (categoryFilter && product.category_id !== parseInt(categoryFilter)) return false;

        // 2. Status Filter
        const productStatus = product.status || 'approved';
        if (productStatus !== statusFilter) return false;

        // 3. Search Filter
        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            if (!product.title?.toLowerCase().includes(query) &&
                !product.short_description?.toLowerCase().includes(query)) {
                return false;
            }
        }

        // 4. Tags Filter
        if (tagsFilter) {
            const selectedTagIds = tagsFilter.split(',');
            const hasTag = product.product_tags && product.product_tags.some(pt =>
                selectedTagIds.includes(pt.id.toString())
            );
            if (!hasTag) return false;
        }

        return true;
    });

    const toggleSelect = (id) => {
        setSelectedIds(prev =>
            prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
        );
    };

    const toggleSelectAll = () => {
        if (selectedIds.length === filteredProducts.length) {
            setSelectedIds([]);
        } else {
            setSelectedIds(filteredProducts.map(p => p.id));
        }
    };

    const handleBulkStatusChange = async (status) => {
        if (selectedIds.length === 0) return;
        await bulkUpdateProducts(selectedIds, { status });
        setSelectedIds([]);
    };

    const handleBulkDelete = async () => {
        if (selectedIds.length === 0) return;
        if (confirm(`Set ${selectedIds.length} products to Inactive?`)) {
            await bulkUpdateProducts(selectedIds, { status: 'inactive' });
            setSelectedIds([]);
        }
    };

    const handleExportExcel = () => {
        const origin = typeof window !== 'undefined' && window.location.origin
            ? window.location.origin
            : 'https://maheshiesacademy.edustacks.co.in';

        const itemsToExport = selectedIds.length > 0
            ? filteredProducts.filter(p => selectedIds.includes(p.id))
            : filteredProducts;

        if (!itemsToExport || itemsToExport.length === 0) {
            alert('No products available to export.');
            return;
        }

        const dataToExport = itemsToExport.map(p => ({
            id: p.id,
            title: p.title || '',
            price: p.price !== undefined && p.price !== null ? (Number(p.price) || p.price) : 0,
            link: `${origin}/store/product/${p.id}`,
            image_url: p.image || p.image_url || ''
        }));

        const worksheet = XLSX.utils.json_to_sheet(dataToExport);

        // Auto column widths
        worksheet['!cols'] = [
            { wch: 10 }, // id
            { wch: 50 }, // title
            { wch: 14 }, // price
            { wch: 65 }, // link
            { wch: 70 }  // image_url
        ];

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Products');

        const today = new Date().toISOString().split('T')[0];
        const filename = selectedIds.length > 0
            ? `Products_Selected_Export_${today}.xlsx`
            : `Products_Export_${today}.xlsx`;

        XLSX.writeFile(workbook, filename);
    };

    const getStatusLabel = () => {
        const statusLabels = {
            draft: 'Drafts',
            pending: 'Pending Approval',
            approved: 'Approved Products',
            inactive: 'Inactive Products'
        };
        return statusLabels[statusFilter] || 'Products';
    };

    const isDragEnabled = !categoryFilter && statusFilter === 'approved' && !searchQuery;

    return (
        <div className="flex-1 w-full max-w-[1600px] mx-auto pb-32">
            {/* Stats Overview */}
            <ProductStats />

            {/* Header Controls */}
            <div className="flex flex-col lg:flex-row items-center justify-between gap-6 mb-8 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex items-center gap-6 w-full lg:w-auto">
                    <div className="flex flex-col">
                        <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                            {getStatusLabel()}
                        </h2>
                        <div className="flex items-center gap-2 mt-1">
                            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                                {filteredProducts.length} Results
                            </span>
                            {selectedIds.length > 0 && (
                                <>
                                    <div className="w-1 h-1 rounded-full bg-slate-300" />
                                    <span className="text-xs font-bold text-blue-600 uppercase tracking-widest">
                                        {selectedIds.length} Selected
                                    </span>
                                </>
                            )}
                        </div>
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3 w-full lg:w-auto">
                    {/* View Switcher: Cards vs Table */}
                    <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
                        <button
                            type="button"
                            onClick={() => handleViewModeChange('cards')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                                viewMode === 'cards'
                                    ? 'bg-white text-slate-900 shadow-sm'
                                    : 'text-slate-600 hover:text-slate-900'
                            }`}
                            title="Grid Cards View"
                        >
                            <LayoutGrid size={15} />
                            <span>Cards</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleViewModeChange('table')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                                viewMode === 'table'
                                    ? 'bg-white text-slate-900 shadow-sm'
                                    : 'text-slate-600 hover:text-slate-900'
                            }`}
                            title="Compact Table View"
                        >
                            <Table size={15} />
                            <span>Table</span>
                        </button>
                    </div>

                    {/* Select All Toggle */}
                    <button
                        onClick={toggleSelectAll}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all border ${selectedIds.length === filteredProducts.length && filteredProducts.length > 0
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                    >
                        {selectedIds.length === filteredProducts.length && filteredProducts.length > 0 ? <Check size={16} /> : null}
                        {selectedIds.length === filteredProducts.length && filteredProducts.length > 0 ? 'Deselect All' : 'Select All'}
                    </button>

                    {/* Search Bar */}
                    <div className="relative flex-1 sm:w-80 group flex items-center gap-2">
                        <div className="relative flex-1">
                            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                            <input
                                type="text"
                                placeholder="Search products..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all font-medium placeholder:text-slate-400"
                            />
                        </div>
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery('')}
                                className="text-[10px] font-bold text-slate-400 hover:text-blue-500 uppercase tracking-widest p-2"
                            >
                                Clear
                            </button>
                        )}
                    </div>

                    <div className="flex items-center gap-2 sm:ml-2">
                        <button
                            onClick={() => router.push('/admin/store/categories')}
                            className="p-2.5 bg-white border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 hover:border-slate-300 transition-all shadow-sm"
                            title="Manage Categories"
                        >
                            <Tag size={20} />
                        </button>

                        <button
                            type="button"
                            onClick={() => setIsBulkPriceOpen(true)}
                            className="flex items-center gap-2 px-4 py-2.5 bg-blue-50 border border-blue-200 text-blue-700 text-sm font-bold rounded-xl hover:bg-blue-100 transition-all shadow-sm"
                            title="Bulk update prices (rounded up to ...9)"
                        >
                            <IndianRupee size={17} />
                            <span>Bulk Price</span>
                        </button>

                        {hasBulkPriceUndo && (
                            <button
                                type="button"
                                onClick={async () => {
                                    try {
                                        const raw = localStorage.getItem('lms_last_bulk_price_undo');
                                        const parsed = raw ? JSON.parse(raw) : null;
                                        const snapshots = parsed?.snapshots || [];
                                        if (!snapshots.length) return;
                                        if (!window.confirm(`Undo last bulk price update and restore ${snapshots.length} products to their previous prices?`)) return;
                                        const { data: { session } } = await supabase.auth.getSession();
                                        const res = await fetch('/api/admin/store/products/bulk-price', {
                                            method: 'POST',
                                            headers: {
                                                'Content-Type': 'application/json',
                                                ...(session?.access_token ? { 'Authorization': `Bearer ${session.access_token}` } : {}),
                                            },
                                            body: JSON.stringify({ roundTo9: false, updates: snapshots }),
                                        });
                                        const data = await res.json();
                                        if (!res.ok || !data.success) throw new Error(data.error || 'Undo failed');
                                        localStorage.removeItem('lms_last_bulk_price_undo');
                                        setHasBulkPriceUndo(false);
                                        await fetchProducts();
                                        alert(`Restored ${data.updatedCount} products to previous prices.`);
                                    } catch (err) {
                                        alert(err.message || 'Could not undo last bulk price update');
                                    }
                                }}
                                className="flex items-center gap-1.5 px-3.5 py-2.5 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold rounded-xl hover:bg-amber-100 transition-all shadow-sm"
                                title="Undo the most recent bulk price update"
                            >
                                <RotateCcw size={15} />
                                <span>Undo Price</span>
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={handleExportExcel}
                            className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 text-slate-700 text-sm font-bold rounded-xl hover:bg-slate-50 hover:border-slate-300 transition-all shadow-sm"
                            title={selectedIds.length > 0 ? `Export ${selectedIds.length} Selected to Excel` : "Export to Excel (.xlsx)"}
                        >
                            <FileDown size={18} className="text-emerald-600" />
                            <span>Export{selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}</span>
                        </button>

                        <button
                            onClick={() => router.push('/admin/store/create')}
                            className="flex items-center gap-2 px-6 py-2.5 bg-slate-900 text-white text-sm font-bold rounded-xl hover:bg-slate-800 transition-all shadow-lg shadow-slate-200"
                        >
                            <Plus size={18} />
                            <span>Create</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Bulk Actions Bar */}
            {selectedIds.length > 0 && (
                <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[100] bg-slate-900/90 backdrop-blur-md text-white px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-8 animate-in fade-in slide-in-from-bottom-4 duration-300">
                    <div className="flex items-center gap-3 border-r border-slate-700 pr-8">
                        <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center font-bold text-sm">
                            {selectedIds.length}
                        </div>
                        <span className="text-sm font-bold tracking-tight">Products Selected</span>
                    </div>

                    <div className="flex items-center gap-4">
                        <button
                            type="button"
                            onClick={() => setIsBulkPriceOpen(true)}
                            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-xl text-xs font-bold transition-colors shadow-sm"
                            title="Bulk update prices for selected products"
                        >
                            <IndianRupee size={14} /> Bulk Price ({selectedIds.length})
                        </button>

                        <button
                            type="button"
                            onClick={handleExportExcel}
                            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-xs font-bold transition-colors shadow-sm"
                            title="Export selected products to Excel"
                        >
                            <FileDown size={14} /> Export Selected ({selectedIds.length})
                        </button>

                        {statusFilter !== 'approved' && (
                            <button
                                onClick={() => handleBulkStatusChange('approved')}
                                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-xs font-bold transition-colors"
                            >
                                <Check size={14} /> Approve Selected
                            </button>
                        )}
                        {statusFilter !== 'draft' && (
                            <button
                                onClick={() => handleBulkStatusChange('draft')}
                                className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-xl text-xs font-bold transition-colors"
                            >
                                <FileText size={14} /> Mark as Draft
                            </button>
                        )}
                        <button
                            onClick={handleBulkDelete}
                            className="flex items-center gap-2 px-4 py-2 bg-red-600/20 hover:bg-red-600 text-red-500 hover:text-white rounded-xl text-xs font-bold transition-all border border-red-600/30"
                        >
                            <Trash2 size={14} /> Deactivate
                        </button>

                        <div className="w-px h-8 bg-slate-700 mx-2" />

                        <button
                            onClick={() => setSelectedIds([])}
                            className="text-slate-400 hover:text-white text-xs font-bold uppercase tracking-widest px-2"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            )}

            {loading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
                        <div key={i} className="aspect-[16/14] bg-slate-100 rounded-2xl animate-pulse" />
                    ))}
                </div>
            ) : viewMode === 'table' ? (
                /* Compact Table View */
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] uppercase font-bold tracking-wider">
                                    <th className="py-3 px-4 w-12 text-center">
                                        <input
                                            type="checkbox"
                                            checked={selectedIds.length === filteredProducts.length && filteredProducts.length > 0}
                                            onChange={toggleSelectAll}
                                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                        />
                                    </th>
                                    <th className="py-3 px-4 min-w-[300px]">Product Package</th>
                                    <th className="py-3 px-4 whitespace-nowrap">Pricing</th>
                                    <th className="py-3 px-4 whitespace-nowrap">Validity</th>
                                    <th className="py-3 px-4 text-center whitespace-nowrap">Status</th>
                                    <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-sm">
                                {filteredProducts.map((product, index) => {
                                    const isSelected = selectedIds.includes(product.id);
                                    const hasDiscount = product.strikethrough_price && Number(product.strikethrough_price) > Number(product.price);
                                    const discountPct = hasDiscount 
                                        ? Math.round(((Number(product.strikethrough_price) - Number(product.price)) / Number(product.strikethrough_price)) * 100)
                                        : 0;

                                    return (
                                        <tr key={product.id} className="hover:bg-slate-50/70 transition-colors group">
                                            {/* Checkbox */}
                                            <td className="py-3.5 px-4 text-center">
                                                <input
                                                    type="checkbox"
                                                    checked={isSelected}
                                                    onChange={() => toggleSelect(product.id)}
                                                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                                />
                                            </td>

                                            {/* Thumbnail & Title */}
                                            <td className="py-3.5 px-4">
                                                <div className="flex items-center gap-3.5">
                                                    <div 
                                                        onClick={() => router.push(`/admin/store/product/${product.id}`)}
                                                        className="w-14 h-10 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0 cursor-pointer"
                                                    >
                                                        {product.image ? (
                                                            <img src={product.image} alt="" className="w-full h-full object-cover" />
                                                        ) : (
                                                            <div className="w-full h-full flex items-center justify-center text-slate-300">
                                                                <Package size={18} />
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <h3
                                                            onClick={() => router.push(`/admin/store/product/${product.id}`)}
                                                            className="font-bold text-slate-900 hover:text-blue-600 cursor-pointer transition-colors line-clamp-1 leading-snug"
                                                            title={product.title}
                                                        >
                                                            {product.title}
                                                        </h3>
                                                        <p className="text-xs text-slate-400 font-mono mt-0.5 truncate">
                                                            {product.slug || `id: ${product.id}`}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Pricing & Discount */}
                                            <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                                                <div className="flex items-baseline gap-1.5 font-bold text-slate-900 text-sm">
                                                    <span>₹{product.price || '0'}</span>
                                                    {hasDiscount && (
                                                        <span className="text-xs text-slate-400 line-through font-normal">
                                                            ₹{product.strikethrough_price}
                                                        </span>
                                                    )}
                                                </div>
                                                {hasDiscount && (
                                                    <span className="text-[10px] font-bold text-red-600 bg-red-50 border border-red-200 px-1.5 py-0.2 rounded-md">
                                                        {discountPct}% OFF
                                                    </span>
                                                )}
                                            </td>

                                            {/* Validity */}
                                            <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-600">
                                                <div className="font-semibold text-slate-800 flex items-center gap-1">
                                                    <Clock size={13} className="text-slate-400" />
                                                    <span>{product.validity ? `${product.validity} Days` : '365 Days'}</span>
                                                </div>
                                                <div className="text-[11px] text-slate-400 mt-0.5">
                                                    {product.validity_type || 'Relative from purchase'}
                                                </div>
                                            </td>

                                            {/* Status */}
                                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                                                <button
                                                    onClick={() => toggleProductStatus(product.id)}
                                                    className={`px-2.5 py-1 rounded-full text-xs font-bold border transition-all ${
                                                        product.status === 'approved' || product.is_active
                                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                                            : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                                                    }`}
                                                    title="Click to toggle status"
                                                >
                                                    {product.status === 'approved' || product.is_active ? 'Active' : 'Draft'}
                                                </button>
                                            </td>

                                            {/* Actions */}
                                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <button
                                                        onClick={() => router.push(`/admin/store/product/${product.id}`)}
                                                        className="px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1"
                                                        title="View Package Details"
                                                    >
                                                        <Eye size={14} />
                                                        <span>View</span>
                                                    </button>
                                                    <button
                                                        onClick={() => router.push(`/admin/store/edit/${product.id}`)}
                                                        className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1"
                                                        title="Edit Package"
                                                    >
                                                        <Edit2 size={14} />
                                                        <span>Edit</span>
                                                    </button>
                                                    <button
                                                        onClick={() => window.open(`/store/product/${product.id}`, '_blank')}
                                                        className="p-1.5 bg-slate-50 hover:bg-slate-100 text-slate-500 hover:text-slate-800 border border-slate-200 rounded-lg text-xs transition-colors"
                                                        title="Open Store Product"
                                                    >
                                                        <ExternalLink size={14} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : (
                /* Card View with 2-line legible titles and validity meta */
                <>
                    {filteredProducts.length > 0 ? (
                        isDragEnabled ? (
                            <DndContext
                                sensors={sensors}
                                collisionDetection={closestCenter}
                                onDragEnd={handleDragEnd}
                            >
                                <SortableContext
                                    items={filteredProducts.map(p => p.id)}
                                    strategy={verticalListSortingStrategy}
                                >
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                                        {filteredProducts.map((product) => (
                                            <SortableProduct
                                                key={product.id}
                                                product={product}
                                                isSelected={selectedIds.includes(product.id)}
                                                onToggleSelect={toggleSelect}
                                                onToggleStatus={toggleProductStatus}
                                            />
                                        ))}
                                    </div>
                                </SortableContext>
                            </DndContext>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                                {filteredProducts.map((product) => (
                                    <ProductCard
                                        key={product.id}
                                        product={product}
                                        isSelected={selectedIds.includes(product.id)}
                                        onToggleSelect={toggleSelect}
                                        onToggleStatus={toggleProductStatus}
                                    />
                                ))}
                            </div>
                        )
                    ) : (
                        <div className="flex flex-col items-center justify-center p-20 bg-white border border-slate-200 rounded-3xl text-center shadow-sm">
                            <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400 mb-4">
                                <Package size={32} />
                            </div>
                            <h3 className="text-lg font-bold text-slate-800 mb-1">No products found</h3>
                            <p className="text-sm text-slate-500 max-w-sm mb-6">
                                {searchQuery ? 'Try adjusting your search criteria.' : 'No products found in this category or status filter.'}
                            </p>
                        </div>
                    )}
                </>
            )}

            <BulkPriceModal
                isOpen={isBulkPriceOpen}
                onClose={() => setIsBulkPriceOpen(false)}
                products={products}
                preselectedIds={selectedIds}
                onApplied={async (_count, snapshots) => {
                    if (Array.isArray(snapshots) && snapshots.length > 0) {
                        setHasBulkPriceUndo(true);
                    }
                    await fetchProducts();
                    setSelectedIds([]);
                }}
            />
        </div>
    );
};

export default ProductList;
