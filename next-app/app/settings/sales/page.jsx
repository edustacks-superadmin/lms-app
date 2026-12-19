'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { Search, Filter, Download, Calendar, DollarSign, ShoppingBag, X, RefreshCw, CheckCircle2, Trash2 } from 'lucide-react';
import { useProducts } from '../../../context/ProductContext';
import { useTransactions } from '../../../context/TransactionContext';
import { useInstitute } from '../../../context/InstituteContext';
import SearchableSelect from '../../../components/SearchableSelect';
import Link from 'next/link';

const SettingsSales = () => {
    const { products, fetchProducts } = useProducts();
    const { transactions, loading, error, approveOrder, rejectOrder, fetchTransactions } = useTransactions();
    const { institute } = useInstitute();
    const [showFilters, setShowFilters] = useState(true);

    const orderPrefix = useMemo(() => {
        if (!institute?.name) return '';
        return institute.name.substring(0, 6).toUpperCase();
    }, [institute]);

    useEffect(() => {
        fetchProducts();
        if (fetchTransactions) fetchTransactions(institute?.id);
    }, [institute?.id]);

    // Filter States
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedProduct, setSelectedProduct] = useState('');
    const productOptions = useMemo(() => {
        const uniqueTitles = [...new Set((products || []).map(p => p.title?.trim()).filter(Boolean))];
        return uniqueTitles.map(title => ({
            id: title,
            label: title
        }));
    }, [products]);
    const [duration, setDuration] = useState('Alldays');
    const [customFrom, setCustomFrom] = useState('');
    const [customTo, setCustomTo] = useState('');
    const [status, setStatus] = useState('completed');
    const [paymentType, setPaymentType] = useState('');
    const [sortBy, setSortBy] = useState('Latest');
    const [perPage, setPerPage] = useState(20);
    const [processingId, setProcessingId] = useState(null);
    const [deletingId, setDeletingId] = useState(null);
    const [reconciling, setReconciling] = useState(false);
    const [paymentIdInput, setPaymentIdInput] = useState('');
    const [reconcileNotice, setReconcileNotice] = useState(null);

    const handleReconcileRazorpay = async (specificPaymentId = '') => {
        if (reconciling) return;
        setReconciling(true);
        setReconcileNotice(null);
        try {
            const res = await fetch('/api/admin/razorpay/reconcile', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    instituteId: institute?.id || 10,
                    ...(specificPaymentId ? { paymentId: specificPaymentId.trim() } : {}),
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                setReconcileNotice({ type: 'error', text: data?.error || 'Failed to check Razorpay.' });
            } else {
                setReconcileNotice({
                    type: 'success',
                    text: data.message,
                    orders: Array.isArray(data.activatedOrders) ? data.activatedOrders : [],
                });
                if (specificPaymentId) setPaymentIdInput('');
                if (data.activatedCount > 0 && fetchTransactions) {
                    await fetchTransactions(institute?.id);
                }
            }
        } catch (err) {
            setReconcileNotice({ type: 'error', text: err?.message || 'Network error checking Razorpay.' });
        } finally {
            setReconciling(false);
        }
    };

    const handleDeleteOrder = async (t) => {
        const displayId = `${orderPrefix}${t.id}`;
        const confirmed = window.confirm(
            `Delete order ${displayId} (${t.user_email || 'Unknown'}, ₹${(t.amount || 0).toFixed(2)})?\n\nThis removes the order record from Sales Report. Existing course enrollments are not removed automatically.`
        );
        if (!confirmed) return;

        setDeletingId(t.id);
        setReconcileNotice(null);
        try {
            const res = await fetch(`/api/admin/orders/${t.id}`, { method: 'DELETE' });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                setReconcileNotice({ type: 'error', text: data?.error || `Failed to delete order ${displayId}.` });
            } else {
                setReconcileNotice({ type: 'success', text: `Order ${displayId} deleted successfully.` });
                if (fetchTransactions) {
                    await fetchTransactions(institute?.id);
                }
            }
        } catch (err) {
            setReconcileNotice({ type: 'error', text: err?.message || 'Network error deleting order.' });
        } finally {
            setDeletingId(null);
        }
    };

    // Filter Logic
    const filteredTransactions = useMemo(() => {
        return transactions.filter(t => {
            const displayId = `${orderPrefix}${t.id}`;
            const matchesSearch = (displayId.toLowerCase().includes(searchTerm.toLowerCase())) ||
                (String(t.id)?.toLowerCase() || '').includes(searchTerm.toLowerCase()) ||
                (t.user_email?.toLowerCase() || '').includes(searchTerm.toLowerCase()) ||
                (t.product_name?.toLowerCase() || '').includes(searchTerm.toLowerCase()) ||
                (String(t.utr || '')?.toLowerCase()).includes(searchTerm.toLowerCase());
            const matchesProduct = selectedProduct ? t.product_name === selectedProduct : true;
            const matchesStatus = status ? t.status === status : true;

            // Duration Filter
            let matchesDuration = true;
            if (duration !== 'Alldays') {
                const date = new Date(t.created_at);
                const now = new Date();
                if (duration === 'Today') {
                    matchesDuration = date.toDateString() === now.toDateString();
                } else if (duration === 'Yesterday') {
                    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
                    matchesDuration = date.toDateString() === yesterday.toDateString();
                } else if (duration === 'This Week') {
                    const oneWeekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
                    matchesDuration = date >= oneWeekAgo;
                } else if (duration === 'Last 30 Days') {
                    const thirtyDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30);
                    matchesDuration = date >= thirtyDaysAgo;
                } else if (duration === 'This Month') {
                    matchesDuration = date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
                } else if (duration === 'Custom') {
                    if (customFrom) {
                        const fromDate = new Date(`${customFrom}T00:00:00`);
                        if (date < fromDate) matchesDuration = false;
                    }
                    if (customTo) {
                        const toDate = new Date(`${customTo}T23:59:59.999`);
                        if (date > toDate) matchesDuration = false;
                    }
                }
            }

            const matchesPaymentType = paymentType ? t.type === paymentType : true;

            return matchesSearch && matchesProduct && matchesStatus && matchesDuration && matchesPaymentType;
        });
    }, [searchTerm, selectedProduct, status, duration, customFrom, customTo, paymentType, transactions, orderPrefix]);

    // Sort Logic
    const sortedTransactions = useMemo(() => {
        return [...filteredTransactions].sort((a, b) => {
            const dateA = new Date(a.created_at);
            const dateB = new Date(b.created_at);
            return sortBy === 'Latest' ? dateB - dateA : dateA - dateB;
        });
    }, [filteredTransactions, sortBy]);

    // Summary Stats
    const totalTransactions = sortedTransactions.length;
    const totalEarnings = sortedTransactions.reduce((sum, t) => sum + (t.status === 'completed' ? (t.amount || 0) : 0), 0);

    const formatDate = (dateString) => {
        if (!dateString) return '-';
        const date = new Date(dateString);
        return date.toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: 'numeric',
            minute: 'numeric',
            hour12: true
        });
    };

    // CSV Export
    const handleExportCSV = () => {
        if (!sortedTransactions.length) return;
        const headers = ['Date', 'Order ID', 'Product', 'User Email', 'Status', 'Payment Type', 'Price (INR)'];
        const rows = sortedTransactions.map(t => [
            `"${formatDate(t.created_at)}"`,
            `"${orderPrefix}${t.id}"`,
            `"${(t.product_name || '').replace(/"/g, '""')}"`,
            `"${t.user_email || ''}"`,
            `"${t.status || ''}"`,
            `"${t.type || ''}"`,
            (t.amount || 0).toFixed(2)
        ]);
        const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement('a');
        link.setAttribute('href', encodedUri);
        link.setAttribute('download', `sales_report_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    if (loading && !processingId) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-blue-600"></div>
            </div>
        );
    }

    return (
        <div className="w-full max-w-[1700px] 2xl:max-w-[1900px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
            {/* Header Section */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Sales Report</h1>
                    <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
                        Track orders, revenue, customer subscriptions, and transaction channels
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    {/* Search Bar */}
                    <div className="relative flex-1 sm:flex-none">
                        <input
                            type="text"
                            placeholder="Search UTR, Email, Order ID..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full sm:w-64 pl-9 pr-8 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-medium placeholder:text-slate-400"
                        />
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        {searchTerm && (
                            <button
                                onClick={() => setSearchTerm('')}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    {/* Filter Toggle */}
                    <button
                        onClick={() => setShowFilters(!showFilters)}
                        className={`flex items-center gap-2 px-3.5 py-2 text-sm font-bold rounded-xl border transition-all ${
                            showFilters
                                ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                    >
                        <Filter size={16} />
                        <span>Filter</span>
                    </button>

                    {/* Export as Excel/CSV */}
                    <button
                        onClick={handleExportCSV}
                        disabled={sortedTransactions.length === 0}
                        className="flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 transition-all shadow-sm shadow-emerald-200 cursor-pointer"
                    >
                        <Download size={16} />
                        <span>Export as Excel</span>
                    </button>
                </div>
            </div>

            {/* Filters Section Card */}
            {showFilters && (
                <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-xs space-y-4 animate-in fade-in duration-200">
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                            Filter by product
                        </label>
                        <SearchableSelect
                            options={productOptions}
                            value={selectedProduct}
                            onChange={(val) => setSelectedProduct(val)}
                            placeholder="Select Product"
                            searchPlaceholder="Type to search product name..."
                            emptyLabel="All Products (Clear Filter)"
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                                Filter by duration
                            </label>
                            <div className="relative">
                                <Calendar size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                <select
                                    value={duration}
                                    onChange={(e) => setDuration(e.target.value)}
                                    className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-white font-medium text-slate-800 focus:outline-none focus:border-blue-500 transition-all cursor-pointer"
                                >
                                    <option value="Alldays">All Days</option>
                                    <option value="Today">Today</option>
                                    <option value="Yesterday">Yesterday</option>
                                    <option value="This Week">This Week</option>
                                    <option value="Last 30 Days">Last 30 Days</option>
                                    <option value="This Month">This Month</option>
                                    <option value="Custom">Custom Range</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                                Status
                            </label>
                            <select
                                value={status}
                                onChange={(e) => setStatus(e.target.value)}
                                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white font-medium text-slate-800 focus:outline-none focus:border-blue-500 transition-all cursor-pointer"
                            >
                                <option value="">All Statuses</option>
                                <option value="completed">Completed</option>
                                <option value="pending">Pending</option>
                                <option value="rejected">Rejected</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                                Payment Type
                            </label>
                            <select
                                value={paymentType}
                                onChange={(e) => setPaymentType(e.target.value)}
                                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white font-medium text-slate-800 focus:outline-none focus:border-blue-500 transition-all cursor-pointer"
                            >
                                <option value="">All Types</option>
                                <option value="Razorpay">Razorpay</option>
                                <option value="Cash">Cash</option>
                                <option value="UPI">UPI</option>
                                <option value="Wallet">Wallet</option>
                            </select>
                        </div>
                    </div>

                    {duration === 'Custom' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                                    From Date
                                </label>
                                <input
                                    type="date"
                                    value={customFrom}
                                    onChange={(e) => setCustomFrom(e.target.value)}
                                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white font-medium text-slate-800 focus:outline-none focus:border-blue-500 transition-all"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                                    To Date
                                </label>
                                <input
                                    type="date"
                                    value={customTo}
                                    onChange={(e) => setCustomTo(e.target.value)}
                                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white font-medium text-slate-800 focus:outline-none focus:border-blue-500 transition-all"
                                />
                            </div>
                        </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-slate-100">
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => {
                                    // Triggers filter update naturally via dependencies
                                }}
                                className="px-5 py-2 text-sm font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 transition-all shadow-xs cursor-pointer"
                            >
                                Apply Filter
                            </button>
                            <button
                                onClick={() => {
                                    setSearchTerm('');
                                    setSelectedProduct('');
                                    setDuration('Alldays');
                                    setCustomFrom('');
                                    setCustomTo('');
                                    setStatus('completed');
                                    setPaymentType('');
                                }}
                                className="px-4 py-2 text-sm font-bold rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 transition-all cursor-pointer"
                            >
                                Reset Filter
                            </button>
                        </div>

                        <div className="flex items-center gap-4">
                            <div className="flex items-center gap-2">
                                <label className="text-xs font-bold text-slate-500 whitespace-nowrap">Sort by:</label>
                                <select
                                    value={sortBy}
                                    onChange={(e) => setSortBy(e.target.value)}
                                    className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:border-blue-500 cursor-pointer"
                                >
                                    <option value="Latest">Latest</option>
                                    <option value="Oldest">Oldest</option>
                                </select>
                            </div>

                            <div className="flex items-center gap-2">
                                <label className="text-xs font-bold text-slate-500 whitespace-nowrap">Per page:</label>
                                <input
                                    type="number"
                                    min="1"
                                    max="200"
                                    value={perPage}
                                    onChange={(e) => setPerPage(Number(e.target.value) || 20)}
                                    className="w-16 px-2.5 py-1.5 text-xs font-bold rounded-xl border border-slate-200 bg-white text-slate-800 text-center focus:outline-none focus:border-blue-500"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Razorpay Missing Order Reconcile Bar */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-blue-100 shadow-xs space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                        <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                            <CheckCircle2 size={16} className="text-blue-600" />
                            <span>Check &amp; Activate Missing Razorpay Orders</span>
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Sync all pending Razorpay orders from the last 14 days, or paste a Razorpay Payment ID (e.g. <span className="font-mono">pay_...</span>) to verify and enroll immediately.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <input
                            type="text"
                            value={paymentIdInput}
                            onChange={(e) => setPaymentIdInput(e.target.value)}
                            placeholder="Paste Payment ID (pay_...)"
                            className="px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-blue-500 w-52"
                        />
                        <button
                            type="button"
                            onClick={() => handleReconcileRazorpay(paymentIdInput)}
                            disabled={reconciling || !paymentIdInput.trim()}
                            className="px-3.5 py-2 text-xs font-bold rounded-xl bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
                        >
                            Verify &amp; Activate ID
                        </button>
                        <button
                            type="button"
                            onClick={() => handleReconcileRazorpay('')}
                            disabled={reconciling}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
                        >
                            <RefreshCw size={13} className={reconciling ? 'animate-spin' : ''} />
                            <span>{reconciling ? 'Checking Razorpay...' : 'Sync Pending Orders'}</span>
                        </button>
                    </div>
                </div>

                {reconcileNotice && (
                    <div
                        className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border ${
                            reconcileNotice.type === 'success'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-red-50 text-red-700 border-red-200'
                        }`}
                    >
                        <div>{reconcileNotice.text}</div>
                        {Array.isArray(reconcileNotice.orders) && reconcileNotice.orders.length > 0 && (
                            <ul className="mt-2 space-y-1 text-[11px] font-medium text-emerald-900 list-disc pl-4">
                                {reconcileNotice.orders.map((o) => (
                                    <li key={o.id}>
                                        Order <span className="font-bold">#{o.id}</span> — {o.email || 'Unknown'} — {o.product || 'Course'} (₹{o.amount})
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}
            </div>

            {/* Summary Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
                    <div>
                        <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Total Transactions</p>
                        <h2 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">{totalTransactions}</h2>
                    </div>
                    <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
                        <ShoppingBag size={28} />
                    </div>
                </div>

                <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between">
                    <div>
                        <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Total Earnings</p>
                        <h2 className="text-3xl sm:text-4xl font-black text-emerald-600 tracking-tight">₹ {totalEarnings.toFixed(2)}</h2>
                    </div>
                    <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
                        <DollarSign size={28} />
                    </div>
                </div>
            </div>

            {/* Data Table Card */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-slate-50/90 border-b border-slate-200">
                                <th className="px-5 py-4 text-xs font-extrabold text-slate-600 uppercase tracking-wider whitespace-nowrap min-w-[170px]">
                                    Date
                                </th>
                                <th className="px-5 py-4 text-xs font-extrabold text-slate-600 uppercase tracking-wider whitespace-nowrap min-w-[130px]">
                                    Order ID
                                </th>
                                <th className="px-5 py-4 text-xs font-extrabold text-slate-600 uppercase tracking-wider min-w-[300px]">
                                    Product
                                </th>
                                <th className="px-5 py-4 text-xs font-extrabold text-slate-600 uppercase tracking-wider whitespace-nowrap min-w-[220px]">
                                    User
                                </th>
                                <th className="px-5 py-4 text-xs font-extrabold text-slate-600 uppercase tracking-wider whitespace-nowrap min-w-[120px]">
                                    Status
                                </th>
                                <th className="px-5 py-4 text-xs font-extrabold text-slate-600 uppercase tracking-wider whitespace-nowrap min-w-[130px]">
                                    Payment Type
                                </th>
                                <th className="px-5 py-4 text-xs font-extrabold text-slate-600 uppercase tracking-wider whitespace-nowrap text-right min-w-[110px]">
                                    Price
                                </th>
                                <th className="px-5 py-4 text-xs font-extrabold text-slate-600 uppercase tracking-wider whitespace-nowrap text-center min-w-[90px]">
                                    Action
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {sortedTransactions.slice(0, perPage).map((t) => {
                                const isCompleted = ['completed', 'success'].includes(t.status);
                                const isPending = t.status === 'pending';

                                return (
                                    <tr
                                        key={t.id}
                                        className={`hover:bg-slate-50/80 transition-colors ${
                                            isPending ? 'bg-amber-50/40' : ''
                                        }`}
                                    >
                                        <td className="px-5 py-4 text-xs sm:text-sm font-medium text-slate-600 whitespace-nowrap">
                                            {formatDate(t.created_at)}
                                        </td>
                                        <td className="px-5 py-4 text-xs sm:text-sm font-bold font-mono text-blue-600 whitespace-nowrap">
                                            {orderPrefix}{t.id}
                                        </td>
                                        <td className="px-5 py-4 text-xs sm:text-sm font-bold text-slate-800 leading-snug">
                                            {t.product_name}
                                        </td>
                                        <td className="px-5 py-4 text-xs sm:text-sm font-medium whitespace-nowrap">
                                            {t.member_id ? (
                                                <Link
                                                    href={`/members/${t.member_id}`}
                                                    className="text-blue-600 hover:text-blue-800 hover:underline font-semibold"
                                                >
                                                    {t.user_email}
                                                </Link>
                                            ) : (
                                                <span className="text-slate-700">{t.user_email || '-'}</span>
                                            )}
                                        </td>
                                        <td className="px-5 py-4 text-xs whitespace-nowrap">
                                            <span className={`inline-flex items-center px-2.5 py-1 rounded-full font-bold uppercase text-[10px] tracking-wider ${
                                                isCompleted
                                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                                    : isPending
                                                        ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                                        : 'bg-rose-100 text-rose-800 border border-rose-200'
                                            }`}>
                                                {isCompleted ? 'completed' : t.status}
                                            </span>
                                        </td>
                                        <td className="px-5 py-4 text-xs sm:text-sm font-semibold text-slate-600 whitespace-nowrap">
                                            {t.type || 'Online'}
                                        </td>
                                        <td className="px-5 py-4 text-sm sm:text-base font-black text-slate-900 text-right whitespace-nowrap">
                                            ₹ {(t.amount || 0).toFixed(2)}
                                        </td>
                                        <td className="px-5 py-4 text-center whitespace-nowrap">
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteOrder(t)}
                                                disabled={deletingId === t.id}
                                                title={`Delete order ${orderPrefix}${t.id}`}
                                                className="inline-flex items-center justify-center p-2 rounded-lg text-rose-600 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40 transition-colors cursor-pointer"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {sortedTransactions.length === 0 && (
                    <div className="py-16 text-center text-slate-400">
                        <ShoppingBag size={40} className="mx-auto mb-3 text-slate-300" />
                        <p className="text-base font-bold text-slate-700">No transactions found</p>
                        <p className="text-xs text-slate-400 mt-1">Try adjusting your filters or date range.</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default SettingsSales;
