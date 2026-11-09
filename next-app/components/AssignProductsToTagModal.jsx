'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { X, Search, ShoppingBag, Check, Loader2 } from 'lucide-react';
import { getProductsForTagAction, updateProductsForTagAction } from '../app/actions/tag';

const AssignProductsToTagModal = ({ isOpen, tag, onClose, onSuccess }) => {
    const [products, setProducts] = useState([]);
    const [selectedProductIds, setSelectedProductIds] = useState(new Set());
    const [searchQuery, setSearchQuery] = useState('');
    const [filterTab, setFilterTab] = useState('all'); // 'all' | 'tagged' | 'untagged'
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');

    useEffect(() => {
        if (isOpen && tag?.id) {
            setSearchQuery('');
            setFilterTab('all');
            setErrorMessage('');
            loadProducts();
        }
    }, [isOpen, tag?.id]);

    const loadProducts = async () => {
        setLoading(true);
        setErrorMessage('');
        try {
            const res = await getProductsForTagAction(tag.id);
            if (res.success) {
                setProducts(res.products || []);
                const initialSelected = new Set(
                    (res.products || []).filter(p => p.isTagged).map(p => p.id)
                );
                setSelectedProductIds(initialSelected);
            } else {
                setErrorMessage(res.error || 'Failed to load products');
            }
        } catch (err) {
            console.error('Error loading products for tag:', err);
            setErrorMessage(err.message || 'Error loading products');
        } finally {
            setLoading(false);
        }
    };

    const handleToggleProduct = (productId) => {
        setSelectedProductIds(prev => {
            const next = new Set(prev);
            if (next.has(productId)) {
                next.delete(productId);
            } else {
                next.add(productId);
            }
            return next;
        });
    };

    const filteredProducts = useMemo(() => {
        return products.filter(product => {
            const matchesSearch = (product.title || '').toLowerCase().includes(searchQuery.toLowerCase());
            if (!matchesSearch) return false;

            const isSelected = selectedProductIds.has(product.id);
            if (filterTab === 'tagged') return isSelected;
            if (filterTab === 'untagged') return !isSelected;
            return true;
        });
    }, [products, searchQuery, filterTab, selectedProductIds]);

    const handleSelectAllVisible = () => {
        setSelectedProductIds(prev => {
            const next = new Set(prev);
            const allVisibleSelected = filteredProducts.every(p => next.has(p.id));
            if (allVisibleSelected) {
                filteredProducts.forEach(p => next.delete(p.id));
            } else {
                filteredProducts.forEach(p => next.add(p.id));
            }
            return next;
        });
    };

    const handleSave = async () => {
        setSaving(true);
        setErrorMessage('');
        try {
            const res = await updateProductsForTagAction(tag.id, Array.from(selectedProductIds));
            if (res.success) {
                if (onSuccess) onSuccess();
                onClose();
            } else {
                setErrorMessage(res.error || 'Failed to update tag products');
            }
        } catch (err) {
            console.error('Error saving tag products:', err);
            setErrorMessage(err.message || 'Error saving products');
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen || !tag) return null;

    const allVisibleSelected = filteredProducts.length > 0 && filteredProducts.every(p => selectedProductIds.has(p.id));

    return (
        <div className="fixed inset-0 bg-black/50 z-[2000] flex items-center justify-center backdrop-blur-sm p-4 animate-in fade-in duration-150">
            <div className="bg-white rounded-2xl shadow-2xl p-6 w-[640px] max-h-[88vh] flex flex-col w-[95%] sm:w-[640px] animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="flex justify-between items-start pb-4 border-b border-slate-100 mb-4">
                    <div className="space-y-1">
                        <div className="flex items-center gap-2">
                            <h3 className="m-0 text-lg font-bold text-slate-900">Assign Products to Tag</h3>
                            <span
                                className="px-2.5 py-0.5 rounded-lg text-xs font-bold leading-none inline-flex items-center gap-1.5 shadow-sm"
                                style={{
                                    backgroundColor: (tag.color || '#2196f3') + '15',
                                    color: tag.color || '#2196f3',
                                    border: `1px solid ${(tag.color || '#2196f3')}35`
                                }}
                            >
                                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: tag.color || '#2196f3' }} />
                                {tag.name}
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 m-0">
                            Check store products below to attach them to this tag. They will display this tag badge in the store.
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        className="border-none bg-none cursor-pointer hover:bg-slate-100 p-1.5 rounded-full transition-colors text-slate-400 hover:text-slate-600"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Filter Tabs & Search Controls */}
                <div className="space-y-3 mb-3">
                    <div className="relative">
                        <input
                            type="text"
                            placeholder="Search store products by title..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                        />
                        <Search size={18} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                            <button
                                type="button"
                                onClick={() => setFilterTab('all')}
                                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer border-none ${
                                    filterTab === 'all' ? 'bg-white text-slate-800 shadow-sm' : 'bg-transparent text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                All ({products.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setFilterTab('tagged')}
                                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer border-none ${
                                    filterTab === 'tagged' ? 'bg-white text-blue-600 shadow-sm' : 'bg-transparent text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                Tagged ({selectedProductIds.size})
                            </button>
                            <button
                                type="button"
                                onClick={() => setFilterTab('untagged')}
                                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer border-none ${
                                    filterTab === 'untagged' ? 'bg-white text-slate-800 shadow-sm' : 'bg-transparent text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                Untagged ({products.length - selectedProductIds.size})
                            </button>
                        </div>

                        {!loading && filteredProducts.length > 0 && (
                            <button
                                type="button"
                                onClick={handleSelectAllVisible}
                                className="text-xs text-blue-600 hover:text-blue-800 font-semibold cursor-pointer bg-transparent border-none p-0"
                            >
                                {allVisibleSelected
                                    ? `Deselect Visible (${filteredProducts.length})`
                                    : `Select All Visible (${filteredProducts.length})`}
                            </button>
                        )}
                    </div>
                </div>

                {/* Error Notice */}
                {errorMessage && (
                    <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-3 py-2 rounded-lg mb-3">
                        {errorMessage}
                    </div>
                )}

                {/* Product List */}
                <div className="flex-1 overflow-y-auto min-h-[260px] max-h-[380px] border border-slate-200 rounded-xl divide-y divide-slate-100">
                    {loading ? (
                        <div className="flex flex-col items-center justify-center h-56 text-slate-400 text-sm gap-2">
                            <Loader2 size={24} className="animate-spin text-blue-600" />
                            <span>Loading products...</span>
                        </div>
                    ) : filteredProducts.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-56 text-slate-400 text-sm p-4 text-center">
                            <ShoppingBag size={32} className="text-slate-300 mb-2" />
                            {searchQuery ? (
                                <span>No products match &quot;{searchQuery}&quot;</span>
                            ) : filterTab === 'tagged' ? (
                                <span>No products currently have this tag.</span>
                            ) : (
                                <span>All products are already tagged with this tag.</span>
                            )}
                        </div>
                    ) : (
                        filteredProducts.map(product => {
                            const isSelected = selectedProductIds.has(product.id);
                            return (
                                <div
                                    key={product.id}
                                    onClick={() => handleToggleProduct(product.id)}
                                    className={`flex items-center gap-3.5 p-3 hover:bg-slate-50 cursor-pointer transition-colors ${
                                        isSelected ? 'bg-blue-50/50' : ''
                                    }`}
                                >
                                    <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={() => handleToggleProduct(product.id)}
                                        onClick={(e) => e.stopPropagation()}
                                        className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer flex-shrink-0"
                                    />
                                    <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center flex-shrink-0">
                                        {product.image ? (
                                            <img
                                                src={product.image}
                                                alt={product.title}
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <ShoppingBag size={18} className="text-slate-400" />
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="text-sm font-semibold text-slate-900 truncate">
                                            {product.title}
                                        </div>
                                        <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-2">
                                            <span>Product ID: #{product.id}</span>
                                            {product.price > 0 && (
                                                <>
                                                    <span>•</span>
                                                    <span className="font-semibold text-slate-600">₹{product.price}</span>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                    {isSelected && (
                                        <span className="text-[11px] font-bold text-blue-600 bg-blue-100/70 px-2 py-0.5 rounded-md flex-shrink-0">
                                            Tagged
                                        </span>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-100">
                    <div className="text-xs text-slate-500">
                        <span className="font-bold text-slate-800">{selectedProductIds.size}</span> of {products.length} products tagged
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={saving}
                            className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 transition-colors font-semibold text-sm cursor-pointer disabled:opacity-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleSave}
                            disabled={saving}
                            className="flex items-center gap-2 px-5 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors font-semibold text-sm shadow-md shadow-blue-500/20 cursor-pointer disabled:opacity-50"
                        >
                            {saving ? (
                                <>
                                    <Loader2 size={16} className="animate-spin" />
                                    <span>Saving...</span>
                                </>
                            ) : (
                                <>
                                    <Check size={16} />
                                    <span>Save Changes</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AssignProductsToTagModal;
