'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { 
    ArrowLeft, Edit, Plus, Package, ExternalLink, 
    BookOpen, Layers, CheckCircle2, Clock, Tag, 
    CreditCard, AlertCircle, Eye, Settings, Share2 
} from 'lucide-react';
import { useProducts } from '../context/ProductContext';
import { useUsers } from '../context/UserContext';
import { supabase } from '../supabaseClient';
import RecordCashPaymentModal from './RecordCashPaymentModal';

const AdminProductDetail = ({ productId }) => {
    const id = productId;
    const router = useRouter();
    const { getProductById, loading } = useProducts();
    const [product, setProduct] = useState(null);
    const [linkedCourses, setLinkedCourses] = useState([]);
    const [loadingCourses, setLoadingCourses] = useState(true);
    const [categoryName, setCategoryName] = useState('');
    const { users } = useUsers();
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        const loadProduct = async () => {
            const result = await getProductById(id);
            if (result.success && result.data) {
                setProduct(result.data);

                // Fetch Category Name if category_id exists
                if (result.data.category_id) {
                    const { data: catData } = await supabase
                        .from('product_categories')
                        .select('name')
                        .eq('id', result.data.category_id)
                        .maybeSingle();
                    if (catData?.name) {
                        setCategoryName(catData.name);
                    }
                }
            }
        };
        loadProduct();
    }, [id]);

    // Fetch courses linked to this product package
    useEffect(() => {
        const fetchLinkedCourses = async () => {
            if (!id) return;
            try {
                setLoadingCourses(true);
                const { data, error } = await supabase
                    .from('courses')
                    .select('id, title, image, is_public')
                    .contains('allowed_products', [parseInt(id)]);

                if (!error && data) {
                    setLinkedCourses(data);
                }
            } catch (err) {
                console.error('Error fetching linked courses:', err);
            } finally {
                setLoadingCourses(false);
            }
        };

        fetchLinkedCourses();
    }, [id]);

    const handleCopyStoreLink = () => {
        const url = `${window.location.origin}/student/store/product/${id}`;
        navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    if (loading || !product) {
        return (
            <div className="flex items-center justify-center p-12 min-h-[400px]">
                <div className="flex flex-col items-center gap-3">
                    <div className="animate-spin rounded-full h-8 w-8 border-2 border-blue-600 border-t-transparent"></div>
                    <p className="text-sm text-slate-500 font-medium">Loading package details...</p>
                </div>
            </div>
        );
    }

    // Discount calculation
    const hasDiscount = product.strikethrough_price && Number(product.strikethrough_price) > Number(product.price);
    const discountPct = hasDiscount 
        ? Math.round(((Number(product.strikethrough_price) - Number(product.price)) / Number(product.strikethrough_price)) * 100)
        : 0;

    return (
        <div className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-8 animate-in fade-in duration-200">
            {/* Header / Top Navigation */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 pb-6">
                <div className="flex items-start sm:items-center gap-3">
                    <button
                        onClick={() => router.push('/admin/store')}
                        className="p-2 -ml-2 rounded-xl hover:bg-slate-100 transition-colors text-slate-500 hover:text-slate-800"
                        title="Back to Store Catalog"
                    >
                        <ArrowLeft size={22} />
                    </button>
                    <div>
                        <div className="flex items-center gap-2.5 flex-wrap">
                            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 leading-snug">
                                {product.title}
                            </h1>
                            <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${
                                product.is_active
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}>
                                {product.is_active ? 'Active in Store' : 'Draft / Unpublished'}
                            </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1 font-mono">
                            Slug: {product.slug || `product-${product.id}`}
                        </p>
                    </div>
                </div>

                {/* Primary Action Buttons */}
                <div className="flex flex-wrap items-center gap-2.5">
                    <button
                        onClick={() => window.open(`/student/store/product/${id}`, '_blank')}
                        className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-sm font-medium transition-all shadow-sm"
                        title="Preview how students see this in the store"
                    >
                        <ExternalLink size={15} />
                        <span>Preview in Store</span>
                    </button>

                    <button
                        onClick={handleCopyStoreLink}
                        className="flex items-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-sm font-medium transition-all shadow-sm"
                        title="Copy student link"
                    >
                        <Share2 size={15} />
                        <span>{copied ? 'Copied!' : 'Share Link'}</span>
                    </button>

                    <button
                        onClick={() => setShowPaymentModal(true)}
                        className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-sm font-semibold transition-all shadow-sm"
                        title="Record a student manual/cash payment"
                    >
                        <CreditCard size={15} />
                        <span>Record Cash Payment</span>
                    </button>

                    <button
                        onClick={() => router.push(`/admin/store/edit/${id}`)}
                        className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition-all shadow-sm shadow-blue-500/20"
                    >
                        <Edit size={15} />
                        <span>Edit Package</span>
                    </button>
                </div>
            </div>

            {/* Top Grid: Banner & Key Package Stats */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Product Image / Banner (5 cols) */}
                <div className="lg:col-span-5 bg-white rounded-2xl p-3 border border-slate-200 shadow-sm overflow-hidden">
                    <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-slate-100">
                        {product.image ? (
                            <img
                                src={product.image}
                                alt={product.title}
                                className="w-full h-full object-cover"
                            />
                        ) : (
                            <div className="w-full h-full bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex flex-col items-center justify-center p-6 text-center">
                                <Package size={48} className="opacity-80 mb-2" />
                                <div className="text-base font-bold line-clamp-2">
                                    {product.title}
                                </div>
                            </div>
                        )}

                        {hasDiscount && (
                            <div className="absolute top-3 left-3 bg-red-600 text-white text-xs font-black px-2.5 py-1 rounded-lg shadow-md uppercase tracking-wide">
                                {discountPct}% OFF
                            </div>
                        )}
                    </div>

                    {product.short_description && (
                        <p className="mt-4 p-3 bg-slate-50 border border-slate-100 rounded-xl text-xs text-slate-600 leading-relaxed">
                            {product.short_description}
                        </p>
                    )}
                </div>

                {/* Package Specifications & Metrics (7 cols) */}
                <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-7">
                    <h2 className="text-base font-bold text-slate-800 uppercase tracking-wider text-xs border-b border-slate-100 pb-3 mb-5">
                        Package Specifications
                    </h2>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-6 gap-x-4">
                        {/* Price */}
                        <div>
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                                Selling Price
                            </span>
                            <div className="flex items-baseline gap-2">
                                <span className="text-2xl font-black text-slate-900">
                                    ₹{product.price || '0'}
                                </span>
                                {hasDiscount && (
                                    <span className="text-sm text-slate-400 line-through">
                                        ₹{product.strikethrough_price}
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* Validity */}
                        <div>
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                                Validity
                            </span>
                            <div className="text-base font-bold text-slate-800 flex items-center gap-1.5">
                                <Clock size={16} className="text-blue-600" />
                                <span>{product.validity ? `${product.validity} Days` : 'Lifetime Access'}</span>
                            </div>
                            <span className="text-[11px] text-slate-400">
                                {product.validity_type || 'From purchase date'}
                            </span>
                        </div>

                        {/* Category */}
                        <div>
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                                Category
                            </span>
                            <div className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                                <Tag size={15} className="text-amber-500" />
                                <span className="truncate">{categoryName || 'General'}</span>
                            </div>
                        </div>

                        {/* Bundled Content Count */}
                        <div>
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                                Included Courses
                            </span>
                            <div className="text-base font-bold text-slate-800 flex items-center gap-1.5">
                                <BookOpen size={16} className="text-purple-600" />
                                <span>{linkedCourses.length} Courses Bundled</span>
                            </div>
                        </div>

                        {/* Store Visibility */}
                        <div>
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                                Visibility
                            </span>
                            <div className="text-sm font-bold text-emerald-600 flex items-center gap-1.5">
                                <CheckCircle2 size={16} />
                                <span>{product.is_active ? 'Publicly Listed' : 'Hidden'}</span>
                            </div>
                        </div>

                        {/* Manage Bundle Link */}
                        <div className="flex items-end">
                            <button
                                onClick={() => router.push(`/admin/store/edit/${id}`)}
                                className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1"
                            >
                                <Settings size={14} />
                                <span>Manage Bundle Content</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Bundled Content (Courses & Materials) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-7">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4 mb-6">
                    <div>
                        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                            <BookOpen size={20} className="text-blue-600" />
                            <span>Included Courses & Materials ({linkedCourses.length})</span>
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Purchasing this package automatically unlocks unrestricted access to the following courses:
                        </p>
                    </div>

                    <button
                        onClick={() => router.push(`/admin/store/edit/${id}`)}
                        className="px-3.5 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 self-start sm:self-auto"
                    >
                        <Plus size={14} />
                        <span>Add / Edit Courses</span>
                    </button>
                </div>

                {loadingCourses ? (
                    <div className="p-8 text-center text-slate-400 text-sm">
                        Loading included courses...
                    </div>
                ) : linkedCourses.length === 0 ? (
                    <div className="p-10 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 text-slate-500 space-y-3">
                        <Package size={36} className="mx-auto text-slate-300" />
                        <div>
                            <p className="font-semibold text-slate-700">No courses bundled yet</p>
                            <p className="text-xs text-slate-400 mt-1">
                                Attach courses to this package so students automatically receive course enrollment when purchased.
                            </p>
                        </div>
                        <button
                            onClick={() => router.push(`/admin/store/edit/${id}`)}
                            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition-colors inline-flex items-center gap-1.5"
                        >
                            <Plus size={14} /> Attach Courses
                        </button>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {linkedCourses.map((course, index) => (
                            <div 
                                key={course.id}
                                className="flex items-center justify-between p-4 bg-slate-50/70 hover:bg-slate-50 border border-slate-200 rounded-xl transition-all group"
                            >
                                <div className="flex items-center gap-3.5 min-w-0 pr-3">
                                    <div className="w-11 h-11 rounded-lg bg-white border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                                        {course.image ? (
                                            <img src={course.image} alt="" className="w-full h-full object-cover" />
                                        ) : (
                                            <BookOpen size={20} className="text-slate-400" />
                                        )}
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-mono font-bold text-slate-400">#{index + 1}</span>
                                            <h3 
                                                onClick={() => router.push(`/courses/${course.id}/chapters`)}
                                                className="text-sm font-bold text-slate-900 hover:text-blue-600 transition-colors truncate cursor-pointer"
                                                title={course.title}
                                            >
                                                {course.title}
                                            </h3>
                                        </div>
                                        <p className="text-[11px] text-slate-500 mt-0.5">
                                            Access: <span className="font-semibold text-emerald-600">Included in Package</span>
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                        onClick={() => router.push(`/courses/${course.id}/chapters`)}
                                        className="px-2.5 py-1.5 bg-white hover:bg-blue-50 text-blue-700 border border-slate-200 hover:border-blue-200 rounded-lg text-xs font-medium transition-all shadow-2xs flex items-center gap-1"
                                        title="Manage Chapters & Tests"
                                    >
                                        <Layers size={13} />
                                        <span className="hidden sm:inline">Chapters</span>
                                    </button>
                                    <button
                                        onClick={() => router.push(`/courses/${course.id}/settings`)}
                                        className="p-1.5 bg-white hover:bg-slate-100 text-slate-500 hover:text-slate-800 border border-slate-200 rounded-lg text-xs transition-colors shadow-2xs"
                                        title="Course Settings"
                                    >
                                        <Settings size={14} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Detailed Description Preview (Rich Text) */}
            {product.description && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-7">
                    <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3 mb-5">
                        Detailed Description & Curriculum
                    </h2>
                    <div 
                        className="prose prose-sm max-w-none text-slate-700 leading-relaxed space-y-3"
                        dangerouslySetInnerHTML={{ __html: product.description }}
                    />
                </div>
            )}

            {/* Payment Modal */}
            <RecordCashPaymentModal
                isOpen={showPaymentModal}
                onClose={() => setShowPaymentModal(false)}
                product={product}
                users={users}
            />
        </div>
    );
};

export default AdminProductDetail;
