'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useProducts } from '../context/ProductContext';
import { useProductCategories } from '../context/ProductCategoryContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import {
    ShoppingCart,
    Tag,
    Search,
    X,
    Plus,
    Check,
    LayoutGrid,
    List,
    SlidersHorizontal,
    Package,
    Sparkles,
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    ChevronUp
} from 'lucide-react';

const StudentStore = () => {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { products, fetchProducts, loading: productsLoading } = useProducts();
    const { categories, fetchCategories, loading: categoriesLoading } = useProductCategories();
    const { addToCart, isInCart } = useCart();
    const { showToast } = useToast();

    const [selectedCategory, setSelectedCategory] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
    const [sortBy, setSortBy] = useState('featured'); // 'featured' | 'price-asc' | 'price-desc'
    const [addingToId, setAddingToId] = useState(null);

    // Category slider scroll & expand state
    const scrollContainerRef = useRef(null);
    const [canScrollLeft, setCanScrollLeft] = useState(false);
    const [canScrollRight, setCanScrollRight] = useState(true);
    const [isCategoriesExpanded, setIsCategoriesExpanded] = useState(false);

    useEffect(() => {
        fetchProducts();
        fetchCategories();
    }, []);

    // Apply URL filter params (?board=GATE&category=...&search=...&format=...)
    useEffect(() => {
        if (!searchParams) return;
        const qSearch = searchParams.get('search') || '';
        const qBoard = searchParams.get('board') || '';
        const qCat = searchParams.get('category') || '';
        const qFormat = searchParams.get('format') || '';

        if (qCat && Array.isArray(categories) && categories.length > 0) {
            const matched = categories.find(
                c => String(c.id) === qCat || String(c.name || '').toLowerCase().includes(qCat.toLowerCase())
            );
            if (matched) setSelectedCategory(matched.id);
        } else if (qBoard && Array.isArray(categories) && categories.length > 0) {
            const matched = categories.find(c => String(c.name || '').toLowerCase().includes(qBoard.toLowerCase()));
            if (matched) setSelectedCategory(matched.id);
        }

        const combinedSearch = [qSearch, qFormat].filter(Boolean).join(' ').trim();
        if (combinedSearch) {
            setSearchQuery(combinedSearch);
        } else if (qBoard && !categories.some(c => String(c.name || '').toLowerCase().includes(qBoard.toLowerCase()))) {
            setSearchQuery(qBoard);
        }
    }, [searchParams, categories]);

    const checkScroll = () => {
        if (scrollContainerRef.current) {
            const { scrollLeft, scrollWidth, clientWidth } = scrollContainerRef.current;
            setCanScrollLeft(scrollLeft > 10);
            setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 10);
        }
    };

    const scrollCategories = (direction) => {
        if (scrollContainerRef.current) {
            const offset = direction === 'left' ? -350 : 350;
            scrollContainerRef.current.scrollBy({ left: offset, behavior: 'smooth' });
            setTimeout(checkScroll, 300);
        }
    };

    useEffect(() => {
        checkScroll();
        const handleResize = () => checkScroll();
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, [categories]);

    const handleAddToCart = async (e, product) => {
        e.stopPropagation();
        setAddingToId(product.id);
        try {
            const res = await addToCart(product);
            if (res.success) {
                showToast('Added to cart!', 'success');
            } else {
                showToast(res.details || res.message || 'Failed to add to cart', 'error');
            }
        } catch (error) {
            console.error('Add to cart error:', error);
            showToast('Something went wrong', 'error');
        } finally {
            setAddingToId(null);
        }
    };

    // Filter & Sort Products
    const filteredProducts = useMemo(() => {
        let result = Array.isArray(products) ? [...products] : [];

        // Category filter
        if (selectedCategory !== 'all') {
            result = result.filter(p => p.category_id === selectedCategory || p.category === selectedCategory);
        }

        // Search query
        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase().trim();
            result = result.filter(p =>
                p.title?.toLowerCase().includes(query) ||
                (p.short_description && p.short_description.toLowerCase().includes(query)) ||
                (p.description && p.description.toLowerCase().includes(query))
            );
        }

        // Sorting
        if (sortBy === 'price-asc') {
            result.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
        } else if (sortBy === 'price-desc') {
            result.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
        }

        return result;
    }, [products, selectedCategory, searchQuery, sortBy]);

    // Compute category product counts
    const categoryCounts = useMemo(() => {
        const counts = { all: products?.length || 0 };
        if (Array.isArray(products)) {
            products.forEach(p => {
                const catId = p.category_id || p.category;
                if (catId) {
                    counts[catId] = (counts[catId] || 0) + 1;
                }
            });
        }
        return counts;
    }, [products]);

    const loading = productsLoading || categoriesLoading;

    if (loading && (!products || products.length === 0)) {
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-8">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 animate-spin mb-4">
                    <ShoppingCart size={24} />
                </div>
                <p className="text-slate-500 font-semibold text-sm">Loading course catalog...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-50/60 py-6 sm:py-8 px-4 sm:px-6 lg:px-8">
            <div className="max-w-7xl 2xl:max-w-[1400px] mx-auto space-y-6">

                {/* 1. Header & Title Section */}
                <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                        <div className="flex items-center gap-4">
                            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-200">
                                <ShoppingCart size={26} strokeWidth={2.2} />
                            </div>
                            <div>
                                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Store</h1>
                                <p className="text-blue-600 font-bold text-sm flex items-center gap-1.5 mt-0.5">
                                    <Sparkles size={14} />
                                    <span>Premium Test Series, PYQ Booklets & Study Notes</span>
                                </p>
                            </div>
                        </div>

                        {/* Search Input Bar */}
                        <div className="relative w-full md:w-80 lg:w-96">
                            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                            <input
                                type="text"
                                placeholder="Search exams, courses, notes..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-10 pr-9 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-medium text-slate-800 placeholder:text-slate-400"
                            />
                            {searchQuery && (
                                <button
                                    onClick={() => setSearchQuery('')}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                                >
                                    <X size={15} />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Year-End Offer & Upgrade Banner (auto-expires Jan 1, 2027) */}
                    {Date.now() <= new Date('2027-01-01T23:59:59+05:30').getTime() && (
                        <div className="mt-5 rounded-2xl bg-gradient-to-r from-indigo-600 via-blue-600 to-violet-600 text-white px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-sm">
                            <div className="text-xs sm:text-sm font-semibold leading-snug">
                                <span className="font-black text-amber-300">YEAR-END OFFER:</span> Flat <span className="font-black">20% OFF</span> on Combos &amp; Video Courses (₹1,000+) till Jan 1 • Existing QRC/PYQ/Test Series students get <span className="font-black text-amber-300">25% OFF</span> upgrades with <span className="font-mono bg-white/15 px-1.5 py-0.5 rounded">UPGRADE25</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => { try { navigator.clipboard?.writeText('NEWYEAR20'); } catch {} }}
                                className="self-start sm:self-auto shrink-0 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black tracking-wide cursor-pointer border-none"
                                title="Click to copy NEWYEAR20"
                            >
                                Code: NEWYEAR20 (Copy)
                            </button>
                        </div>
                    )}

                    {/* Category Filter Section with Slider + View All Toggle */}
                    <div className="mt-6 pt-5 border-t border-slate-100">
                        {/* Section Header with Category Count and View All Toggle */}
                        <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Categories</span>
                                <span className="text-xs font-extrabold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                                    {categories.length + 1}
                                </span>
                            </div>

                            <button
                                onClick={() => setIsCategoriesExpanded(!isCategoriesExpanded)}
                                className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-blue-50 transition-all cursor-pointer"
                            >
                                <span>{isCategoriesExpanded ? 'Collapse to Single Row' : 'View All Categories'}</span>
                                {isCategoriesExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                            </button>
                        </div>

                        {/* Either Expanded Multi-Row Wrap or Horizontal Slider */}
                        {isCategoriesExpanded ? (
                            <div className="flex flex-wrap gap-2 pt-1 animate-in fade-in duration-200">
                                <button
                                    onClick={() => setSelectedCategory('all')}
                                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                                        selectedCategory === 'all'
                                            ? 'bg-blue-600 text-white shadow-sm shadow-blue-200'
                                            : 'bg-slate-100/90 text-slate-700 hover:bg-slate-200'
                                    }`}
                                >
                                    <span>All</span>
                                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                                        selectedCategory === 'all' ? 'bg-blue-700/60 text-white' : 'bg-slate-200 text-slate-600'
                                    }`}>
                                        {categoryCounts.all}
                                    </span>
                                </button>

                                {categories.map((category) => {
                                    const isSelected = selectedCategory === category.id;
                                    const count = categoryCounts[category.id] || 0;
                                    return (
                                        <button
                                            key={category.id}
                                            onClick={() => setSelectedCategory(category.id)}
                                            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                                                isSelected
                                                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-200'
                                                    : 'bg-slate-100/90 text-slate-700 hover:bg-slate-200'
                                            }`}
                                        >
                                            <span>{category.name}</span>
                                            {count > 0 && (
                                                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                                                    isSelected ? 'bg-blue-700/60 text-white' : 'bg-slate-200 text-slate-600'
                                                }`}>
                                                    {count}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="relative group">
                                {/* Left Scroll Button */}
                                {canScrollLeft && (
                                    <div className="absolute left-0 top-0 bottom-0 z-10 flex items-center pr-4 bg-gradient-to-r from-white via-white/95 to-transparent dark:from-slate-900 dark:via-slate-900/95">
                                        <button
                                            onClick={() => scrollCategories('left')}
                                            className="w-8 h-8 rounded-full bg-white border border-slate-200 shadow-md flex items-center justify-center text-slate-700 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 transition-all active:scale-95 cursor-pointer"
                                            title="Scroll left"
                                        >
                                            <ChevronLeft size={18} />
                                        </button>
                                    </div>
                                )}

                                {/* Scrollable Container with Smooth Scrollbar & Wheel Support */}
                                <div
                                    ref={scrollContainerRef}
                                    onScroll={checkScroll}
                                    onWheel={(e) => {
                                        if (e.deltaY !== 0 && scrollContainerRef.current) {
                                            scrollContainerRef.current.scrollLeft += e.deltaY;
                                        }
                                    }}
                                    className="flex items-center gap-2 overflow-x-auto pb-2 scroll-smooth"
                                    style={{
                                        scrollbarWidth: 'thin',
                                        scrollbarColor: '#cbd5e1 transparent'
                                    }}
                                >
                                    <button
                                        onClick={() => setSelectedCategory('all')}
                                        className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                                            selectedCategory === 'all'
                                                ? 'bg-blue-600 text-white shadow-sm shadow-blue-200'
                                                : 'bg-slate-100/90 text-slate-700 hover:bg-slate-200'
                                        }`}
                                    >
                                        <span>All</span>
                                        <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                                            selectedCategory === 'all' ? 'bg-blue-700/60 text-white' : 'bg-slate-200 text-slate-600'
                                        }`}>
                                            {categoryCounts.all}
                                        </span>
                                    </button>

                                    {categories.map((category) => {
                                        const isSelected = selectedCategory === category.id;
                                        const count = categoryCounts[category.id] || 0;
                                        return (
                                            <button
                                                key={category.id}
                                                onClick={() => setSelectedCategory(category.id)}
                                                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                                                    isSelected
                                                        ? 'bg-blue-600 text-white shadow-sm shadow-blue-200'
                                                        : 'bg-slate-100/90 text-slate-700 hover:bg-slate-200'
                                                }`}
                                            >
                                                <span>{category.name}</span>
                                                {count > 0 && (
                                                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                                                        isSelected ? 'bg-blue-700/60 text-white' : 'bg-slate-200 text-slate-600'
                                                    }`}>
                                                        {count}
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Right Scroll Button */}
                                {canScrollRight && (
                                    <div className="absolute right-0 top-0 bottom-0 z-10 flex items-center pl-4 bg-gradient-to-l from-white via-white/95 to-transparent dark:from-slate-900 dark:via-slate-900/95">
                                        <button
                                            onClick={() => scrollCategories('right')}
                                            className="w-8 h-8 rounded-full bg-white border border-slate-200 shadow-md flex items-center justify-center text-slate-700 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 transition-all active:scale-95 cursor-pointer"
                                            title="Scroll right"
                                        >
                                            <ChevronRight size={18} />
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* 2. Controls & Results Counter Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
                    <div className="text-sm font-bold text-slate-600">
                        Showing <span className="text-slate-900 font-extrabold">{filteredProducts.length}</span> {filteredProducts.length === 1 ? 'product' : 'products'}
                    </div>

                    <div className="flex items-center gap-3 self-end sm:self-center">
                        {/* Sort Selector */}
                        <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-1.5 shadow-2xs text-xs font-bold text-slate-700">
                            <SlidersHorizontal size={14} className="text-slate-400" />
                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value)}
                                className="bg-transparent focus:outline-none cursor-pointer text-slate-700 font-bold"
                            >
                                <option value="featured">Featured</option>
                                <option value="price-asc">Price: Low to High</option>
                                <option value="price-desc">Price: High to Low</option>
                            </select>
                        </div>

                        {/* View Switcher: Grid vs List */}
                        <div className="bg-white border border-slate-200 rounded-xl p-1 flex items-center gap-0.5 shadow-2xs">
                            <button
                                onClick={() => setViewMode('grid')}
                                className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                                    viewMode === 'grid'
                                        ? 'bg-blue-50 text-blue-600 shadow-2xs'
                                        : 'text-slate-400 hover:text-slate-700'
                                }`}
                                title="Grid View"
                            >
                                <LayoutGrid size={16} />
                            </button>
                            <button
                                onClick={() => setViewMode('list')}
                                className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                                    viewMode === 'list'
                                        ? 'bg-blue-50 text-blue-600 shadow-2xs'
                                        : 'text-slate-400 hover:text-slate-700'
                                }`}
                                title="Compact List View"
                            >
                                <List size={16} />
                            </button>
                        </div>
                    </div>
                </div>

                {/* 3. Products Container */}
                {filteredProducts.length === 0 ? (
                    <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center my-8">
                        <div className="w-16 h-16 rounded-full bg-slate-50 flex items-center justify-center text-slate-300 mx-auto mb-4">
                            <Search size={32} />
                        </div>
                        <h3 className="text-lg font-bold text-slate-800 mb-1">No products found</h3>
                        <p className="text-sm text-slate-500 max-w-md mx-auto mb-6">
                            We couldn't find any courses or study materials matching your current filters.
                        </p>
                        <button
                            onClick={() => {
                                setSearchQuery('');
                                setSelectedCategory('all');
                            }}
                            className="px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 transition-all shadow-sm cursor-pointer"
                        >
                            Reset Filters
                        </button>
                    </div>
                ) : viewMode === 'grid' ? (
                    /* COMPACT GRID VIEW */
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                        {filteredProducts.map((product) => {
                            const inCart = isInCart(product.id);
                            const isAdding = addingToId === product.id;
                            const hasDiscount = product.strikethrough_price && Number(product.strikethrough_price) > Number(product.price);
                            const discountPct = hasDiscount
                                ? Math.round(((Number(product.strikethrough_price) - Number(product.price)) / Number(product.strikethrough_price)) * 100)
                                : 0;

                            return (
                                <div
                                    key={product.id}
                                    onClick={() => router.push(`/student/store/product/${product.id}`)}
                                    className="group bg-white rounded-2xl border border-slate-200/90 hover:border-blue-400/80 hover:shadow-xl hover:shadow-slate-200/50 transition-all duration-300 overflow-hidden flex flex-col cursor-pointer"
                                >
                                    {/* Thumbnail Area */}
                                    <div className="relative aspect-[16/10] bg-slate-100 overflow-hidden">
                                        {product.image ? (
                                            <img
                                                src={product.image}
                                                alt={product.title}
                                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                            />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center text-slate-300">
                                                <Package size={36} />
                                            </div>
                                        )}

                                        {/* Overlay Tags: Category & Discount */}
                                        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
                                            {product.category ? (
                                                <span className="bg-slate-900/80 backdrop-blur-xs text-white text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md tracking-wider flex items-center gap-1 shadow-xs">
                                                    <Tag size={9} />
                                                    {product.category}
                                                </span>
                                            ) : <span />}

                                            {hasDiscount && (
                                                <span className="bg-emerald-500 text-white text-[10px] font-black uppercase px-2 py-0.5 rounded-md shadow-md tracking-tighter">
                                                    {discountPct}% OFF
                                                </span>
                                            )}
                                        </div>

                                        {/* Bestseller Tags */}
                                        {product.product_tags && product.product_tags.length > 0 && (
                                            <div className="absolute bottom-2 left-2.5 flex items-center gap-1.5 pointer-events-none">
                                                {product.product_tags.slice(0, 2).map((tag, idx) => (
                                                    <span
                                                        key={idx}
                                                        style={{ backgroundColor: tag.color || '#2563eb' }}
                                                        className="text-white text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded shadow-xs"
                                                    >
                                                        {tag.name}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Body Content */}
                                    <div className="p-4 flex-1 flex flex-col justify-between">
                                        <div>
                                            <h3 className="text-sm font-bold text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-2 leading-snug mb-1.5">
                                                {product.title}
                                            </h3>

                                            {product.short_description && (
                                                <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-3">
                                                    {product.short_description}
                                                </p>
                                            )}
                                        </div>

                                        {/* Footer Row: Price + CTA */}
                                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 mt-auto">
                                            <div className="flex items-baseline gap-1.5">
                                                {Number(product.price) > 0 ? (
                                                    <>
                                                        <span className="text-lg font-black text-slate-900">
                                                            ₹{product.price}
                                                        </span>
                                                        {hasDiscount && (
                                                            <span className="text-xs text-slate-400 line-through font-semibold">
                                                                ₹{product.strikethrough_price}
                                                            </span>
                                                        )}
                                                    </>
                                                ) : (
                                                    <span className="text-base font-black text-emerald-600">
                                                        Free
                                                    </span>
                                                )}
                                            </div>

                                            {/* Action Button */}
                                            <button
                                                onClick={(e) => handleAddToCart(e, product)}
                                                disabled={inCart || isAdding}
                                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1 shadow-2xs active:scale-95 cursor-pointer ${
                                                    inCart
                                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                                                        : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-200'
                                                }`}
                                            >
                                                {isAdding ? (
                                                    <span>...</span>
                                                ) : inCart ? (
                                                    <>
                                                        <Check size={13} strokeWidth={3} />
                                                        <span>In Cart</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Plus size={13} strokeWidth={2.5} />
                                                        <span>Add</span>
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    /* COMPACT LIST VIEW */
                    <div className="bg-white rounded-3xl border border-slate-200/90 overflow-hidden divide-y divide-slate-100 shadow-xs">
                        {filteredProducts.map((product) => {
                            const inCart = isInCart(product.id);
                            const isAdding = addingToId === product.id;
                            const hasDiscount = product.strikethrough_price && Number(product.strikethrough_price) > Number(product.price);

                            return (
                                <div
                                    key={product.id}
                                    onClick={() => router.push(`/student/store/product/${product.id}`)}
                                    className="p-3.5 sm:p-4 hover:bg-slate-50/80 transition-colors flex items-center gap-4 cursor-pointer group"
                                >
                                    {/* Thumbnail */}
                                    <div className="w-24 sm:w-32 aspect-video rounded-xl bg-slate-100 overflow-hidden shrink-0 border border-slate-100 relative">
                                        {product.image ? (
                                            <img
                                                src={product.image}
                                                alt={product.title}
                                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                            />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center text-slate-300">
                                                <Package size={20} />
                                            </div>
                                        )}
                                    </div>

                                    {/* Content */}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 mb-1">
                                            {product.category && (
                                                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                                    {product.category}
                                                </span>
                                            )}
                                        </div>
                                        <h3 className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-blue-600 transition-colors truncate">
                                            {product.title}
                                        </h3>
                                        {product.short_description && (
                                            <p className="text-xs text-slate-500 truncate mt-0.5">
                                                {product.short_description}
                                            </p>
                                        )}
                                    </div>

                                    {/* Price & Action */}
                                    <div className="flex items-center gap-3 sm:gap-5 shrink-0 pl-2">
                                        <div className="text-right">
                                            <div className="text-base sm:text-lg font-black text-slate-900">
                                                ₹{product.price}
                                            </div>
                                            {hasDiscount && (
                                                <div className="text-[11px] text-slate-400 line-through">
                                                    ₹{product.strikethrough_price}
                                                </div>
                                            )}
                                        </div>

                                        <button
                                            onClick={(e) => handleAddToCart(e, product)}
                                            disabled={inCart || isAdding}
                                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1 active:scale-95 cursor-pointer ${
                                                inCart
                                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                                                    : 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs shadow-blue-200'
                                            }`}
                                        >
                                            {isAdding ? '...' : inCart ? <><Check size={13} strokeWidth={3} /> In Cart</> : <><Plus size={13} strokeWidth={2.5} /> Add</>}
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
};

export default StudentStore;
