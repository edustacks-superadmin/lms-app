'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
    ShoppingBag,
    Search,
    Filter,
    Calendar,
    CheckCircle2,
    Clock,
    AlertCircle,
    ArrowUpRight,
    BookOpen,
    ExternalLink,
    RefreshCw,
    CreditCard,
    Sparkles,
    ShieldCheck
} from 'lucide-react';
import Link from 'next/link';

export default function StudentOrdersPage() {
    const { user } = useAuth();
    const { showToast } = useToast();

    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    const fetchOrders = async () => {
        if (!user?.email && !user?.id) return;
        setLoading(true);
        try {
            const res = await fetch(`/api/student/orders?email=${encodeURIComponent(user.email || '')}&userId=${user.id || ''}`);
            const data = await res.json();
            if (data.success) {
                const list = data.orders || [];
                setOrders(list);
                // Smart tab default: if student has active purchases, default to 'completed'
                const hasCompleted = list.some(o => o.status === 'completed' || o.status === 'success');
                if (hasCompleted) {
                    setStatusFilter('completed');
                }
            } else {
                showToast(data.error || 'Failed to load orders', 'error');
            }
        } catch (err) {
            console.error('Error fetching student orders:', err);
            showToast('Unable to load orders', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleDismissOrder = async (orderId) => {
        if (!confirm('Remove this incomplete checkout attempt?')) return;
        try {
            const res = await fetch(`/api/student/orders?orderId=${orderId}`, { method: 'DELETE' });
            if (res.ok) {
                setOrders(prev => prev.filter(o => o.id !== orderId));
                showToast('Order dismissed', 'success');
            } else {
                showToast('Failed to dismiss order', 'error');
            }
        } catch (_) {
            showToast('Failed to dismiss order', 'error');
        }
    };

    useEffect(() => {
        fetchOrders();
    }, [user?.email, user?.id]);

    // Track active products the student already owns
    const activeProductIds = useMemo(() => {
        const set = new Set();
        orders.forEach(o => {
            if ((o.status === 'completed' || o.status === 'success') && o.product_id) {
                set.add(o.product_id);
            }
        });
        return set;
    }, [orders]);

    const filteredOrders = useMemo(() => {
        return orders.filter(o => {
            const matchesSearch =
                (o.order_number?.toLowerCase() || '').includes(searchTerm.toLowerCase()) ||
                (o.product_title?.toLowerCase() || '').includes(searchTerm.toLowerCase()) ||
                (o.razorpay_payment_id?.toLowerCase() || '').includes(searchTerm.toLowerCase());
            
            const matchesStatus =
                statusFilter === 'all' ? true :
                statusFilter === 'completed' ? (o.status === 'completed' || o.status === 'success') :
                statusFilter === 'pending' ? (o.status === 'pending') :
                true;

            return matchesSearch && matchesStatus;
        });
    }, [orders, searchTerm, statusFilter]);

    // KPI Metrics
    const completedOrders = useMemo(() => orders.filter(o => o.status === 'completed' || o.status === 'success'), [orders]);
    const totalSpent = useMemo(() => completedOrders.reduce((sum, o) => sum + (o.amount || 0), 0), [completedOrders]);
    const totalWorth = useMemo(() => completedOrders.reduce((sum, o) => sum + (o.amount > 0 ? o.amount : (Number(o.original_price || o.products?.price) || 0)), 0), [completedOrders]);

    const formatDate = (dateString) => {
        if (!dateString) return '-';
        return new Date(dateString).toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        });
    };

    return (
        <div className="min-h-screen bg-slate-50/60 pb-16">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">

                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800">
                                Purchase History
                            </span>
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                            My Orders & Invoices
                        </h1>
                        <p className="text-sm text-slate-500 font-medium mt-0.5">
                            Track your purchases, review invoices, and launch enrolled study packages.
                        </p>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={fetchOrders}
                            disabled={loading}
                            className="p-2 text-slate-500 hover:text-slate-800 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors shadow-xs"
                            title="Refresh orders"
                        >
                            <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
                        </button>
                        <Link
                            href="/student/store"
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-sm shadow-blue-200 transition-all"
                        >
                            <ShoppingBag size={16} />
                            <span>Browse Store</span>
                        </Link>
                    </div>
                </div>

                {/* Metrics Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                        <div>
                            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Orders</p>
                            <p className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">{orders.length}</p>
                        </div>
                        <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
                            <ShoppingBag size={22} />
                        </div>
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                        <div>
                            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Active Purchases</p>
                            <p className="text-2xl sm:text-3xl font-black text-emerald-600 mt-1">{completedOrders.length}</p>
                        </div>
                        <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
                            <CheckCircle2 size={22} />
                        </div>
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
                        <div>
                            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Course Value</p>
                            <p className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">₹ {totalWorth.toFixed(2)}</p>
                        </div>
                        <div className="w-12 h-12 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
                            <Sparkles size={22} />
                        </div>
                    </div>
                </div>

                {/* Search & Filter Bar */}
                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="relative w-full sm:w-80">
                        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Search by product name or order ID..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 focus:bg-white transition-all font-medium"
                        />
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto">
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider hidden sm:inline">Status:</span>
                        <div className="flex gap-1.5 p-1 bg-slate-100 rounded-xl w-full sm:w-auto">
                            {[
                                { key: 'all', label: 'All Orders' },
                                { key: 'completed', label: 'Completed' },
                                { key: 'pending', label: 'Pending' }
                            ].map(tab => (
                                <button
                                    key={tab.key}
                                    onClick={() => setStatusFilter(tab.key)}
                                    className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                                        statusFilter === tab.key
                                            ? 'bg-white text-slate-900 shadow-xs'
                                            : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Orders List */}
                {loading ? (
                    <div className="py-20 flex flex-col items-center justify-center gap-3 bg-white rounded-2xl border border-slate-200">
                        <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                        <p className="text-xs font-semibold text-slate-500">Loading your purchase history...</p>
                    </div>
                ) : filteredOrders.length > 0 ? (
                    <div className="space-y-4">
                        {filteredOrders.map(order => {
                            const isCompleted = order.status === 'completed' || order.status === 'success';
                            const isPending = order.status === 'pending';

                            return (
                                <div
                                    key={order.id}
                                    className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs hover:border-blue-200 transition-all space-y-4"
                                >
                                    {/* Card Header */}
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                                        <div className="flex items-center gap-3">
                                            <span className="font-mono text-xs font-extrabold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-md border border-blue-100">
                                                {order.order_number}
                                            </span>
                                            <span className="text-xs text-slate-400 font-medium flex items-center gap-1">
                                                <Calendar size={13} /> {formatDate(order.created_at)}
                                            </span>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                                                isCompleted
                                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                                    : isPending
                                                        ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                                        : 'bg-rose-100 text-rose-800 border border-rose-200'
                                            }`}>
                                                {isCompleted ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                                                {order.status}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Card Body */}
                                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                                        <div className="flex items-start gap-4 flex-1">
                                            {order.product_image ? (
                                                <img
                                                    src={order.product_image}
                                                    alt={order.product_title}
                                                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-100"
                                                />
                                            ) : (
                                                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                                                    <BookOpen size={24} />
                                                </div>
                                            )}

                                            <div className="space-y-1 flex-1">
                                                <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                                                    {order.product_title}
                                                </h3>

                                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 font-medium">
                                                    <span>
                                                        Method: <strong className="text-slate-700 capitalize">{order.payment_method}</strong>
                                                    </span>
                                                    {order.razorpay_payment_id && (
                                                        <span>
                                                            Payment Ref: <strong className="text-slate-700 font-mono text-[11px]">{order.razorpay_payment_id}</strong>
                                                        </span>
                                                    )}
                                                    {order.validity && (
                                                        <span>
                                                            Validity: <strong className="text-slate-700">{order.validity} {order.validity_type?.toLowerCase().includes('day') ? 'days' : ''}</strong>
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Linked Courses info */}
                                                {order.courses?.length > 0 && (
                                                    <div className="pt-1.5 flex flex-wrap gap-1.5">
                                                        {order.courses.map(c => (
                                                            <span
                                                                key={c.id}
                                                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-md"
                                                            >
                                                                <BookOpen size={11} className="text-blue-600" />
                                                                {c.title}
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {/* Amount & Actions */}
                                        <div className="flex md:flex-col items-center md:items-end justify-between w-full md:w-auto gap-3 pt-3 md:pt-0 border-t md:border-t-0 border-slate-100">
                                            <div className="text-left md:text-right">
                                                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Amount Paid</p>
                                                <p className="text-xl sm:text-2xl font-black text-slate-900">
                                                    ₹ {Number(order.amount || 0).toFixed(2)}
                                                </p>
                                                {order.is_wallet && (
                                                    <span className="inline-block mt-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                                                        Paid via Wallet
                                                    </span>
                                                )}
                                            </div>

                                            {isCompleted ? (
                                                <Link
                                                    href="/student/courses"
                                                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors"
                                                >
                                                    <span>Open Course</span>
                                                    <ArrowUpRight size={14} />
                                                </Link>
                                            ) : isPending ? (
                                                activeProductIds.has(order.product_id) ? (
                                                    <div className="flex items-center gap-2">
                                                        <span className="px-3 py-1.5 bg-sky-50 text-sky-700 border border-sky-200 rounded-xl text-xs font-bold">
                                                            ✓ Already Enrolled
                                                        </span>
                                                        <button
                                                            onClick={() => handleDismissOrder(order.id)}
                                                            className="px-2.5 py-1.5 text-xs text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                                                            title="Dismiss duplicate order"
                                                        >
                                                            Dismiss
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <div className="flex items-center gap-2">
                                                        <Link
                                                            href={order.product_id ? `/store/product/${order.product_id}` : '/student/cart'}
                                                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors"
                                                        >
                                                            <span>Complete Payment</span>
                                                            <ArrowUpRight size={14} />
                                                        </Link>
                                                        <button
                                                            onClick={() => handleDismissOrder(order.id)}
                                                            className="px-2.5 py-1.5 text-xs text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                                                            title="Dismiss order"
                                                        >
                                                            ✕
                                                        </button>
                                                    </div>
                                                )
                                            ) : null}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="py-20 text-center bg-white rounded-2xl border border-slate-200 p-8 space-y-4">
                        <div className="w-16 h-16 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                            <ShoppingBag size={28} />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-slate-800">No orders found</h3>
                            <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                                {searchTerm || statusFilter !== 'all'
                                    ? 'No orders match your current filters. Try resetting the search or filter.'
                                    : 'You have not made any purchases yet. Explore our store for exam preparation materials.'}
                            </p>
                        </div>
                        <Link
                            href="/student/store"
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-all"
                        >
                            <ShoppingBag size={14} />
                            <span>Browse Courses & E-Booklets</span>
                        </Link>
                    </div>
                )}
            </div>
        </div>
    );
}
