'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
    Wallet,
    Award,
    TrendingUp,
    TrendingDown,
    Search,
    Filter,
    Download,
    RefreshCw,
    User,
    ChevronRight,
    ArrowLeft,
    AlertCircle,
    CheckCircle2,
    Clock,
    X,
    Sparkles,
    CreditCard,
    DollarSign,
    Shield,
    ExternalLink,
    FileText,
    History,
    Users
} from 'lucide-react';
import { useInstitute } from '../../../context/InstituteContext';

export default function MemberWalletsAdminPage() {
    const { institute } = useInstitute();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [summary, setSummary] = useState(null);
    const [wallets, setWallets] = useState([]);
    const [recentTransactions, setRecentTransactions] = useState([]);

    // Filters & Tabs
    const [activeTab, setActiveTab] = useState('wallets'); // 'wallets' | 'transactions'
    const [search, setSearch] = useState('');
    const [balanceFilter, setBalanceFilter] = useState('all'); // 'all' | 'has_balance' | 'reward_only' | 'deposit_only'

    // Award Prize / Credit Modal
    const [awardModalOpen, setAwardModalOpen] = useState(false);
    const [selectedStudentForAward, setSelectedStudentForAward] = useState(null);
    const [awardAmount, setAwardAmount] = useState('2500');
    const [awardBalanceType, setAwardBalanceType] = useState('REWARD');
    const [awardSource, setAwardSource] = useState('TEST_TOPPER_REWARD');
    const [awardDescription, setAwardDescription] = useState('1st Ranker Cash Reward - Draughtsman Civil Mock Test');
    const [awardReference, setAwardReference] = useState('EXAM_5003');
    const [submittingAward, setSubmittingAward] = useState(false);

    // Student Detail Ledger Drawer
    const [selectedMemberId, setSelectedMemberId] = useState(null);
    const [studentLedger, setStudentLedger] = useState(null);
    const [loadingLedger, setLoadingLedger] = useState(false);

    // Toast feedback
    const [toast, setToast] = useState(null);

    const showToast = (title, message, type = 'success') => {
        setToast({ title, message, type });
        setTimeout(() => setToast(null), 5000);
    };

    const fetchWalletsData = useCallback(async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);

        try {
            const params = new URLSearchParams();
            if (search) params.append('search', search);
            if (balanceFilter !== 'all') params.append('filter', balanceFilter);

            const res = await fetch(`/api/admin/wallets?${params.toString()}`);
            const data = await res.json();

            if (data.success) {
                setSummary(data.summary);
                setWallets(data.wallets || []);
                setRecentTransactions(data.recentTransactions || []);
            } else {
                showToast('Error', data.error || 'Failed to fetch wallets', 'error');
            }
        } catch (err) {
            console.error('Failed to load wallets data:', err);
            showToast('Error', 'Network error while loading wallet data', 'error');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [search, balanceFilter]);

    useEffect(() => {
        fetchWalletsData();
    }, [fetchWalletsData]);

    // Fetch individual student ledger for slide-over drawer
    const openStudentLedger = async (memberId) => {
        setSelectedMemberId(memberId);
        setLoadingLedger(true);
        try {
            const res = await fetch(`/api/admin/wallets?memberId=${memberId}`);
            const data = await res.json();
            if (data.success) {
                setStudentLedger(data);
            } else {
                showToast('Error', data.error || 'Failed to fetch student ledger', 'error');
            }
        } catch (err) {
            console.error('Fetch student ledger error:', err);
        } finally {
            setLoadingLedger(false);
        }
    };

    const handleCloseLedger = () => {
        setSelectedMemberId(null);
        setStudentLedger(null);
    };

    // Close ledger on Escape key
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                if (awardModalOpen) setAwardModalOpen(false);
                else if (selectedMemberId) handleCloseLedger();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedMemberId, awardModalOpen]);

    // Handle Award / Credit Submit
    const handleCreditSubmit = async (e) => {
        e.preventDefault();
        if (!selectedStudentForAward || !selectedStudentForAward.id) {
            showToast('Validation Error', 'Please select a student', 'error');
            return;
        }

        const num = parseFloat(awardAmount);
        if (isNaN(num) || num <= 0) {
            showToast('Validation Error', 'Please enter a valid credit amount', 'error');
            return;
        }

        setSubmittingAward(true);
        try {
            const res = await fetch('/api/admin/wallets', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    memberId: selectedStudentForAward.id,
                    action: 'CREDIT',
                    amount: num,
                    balanceType: awardBalanceType,
                    source: awardSource,
                    description: awardDescription,
                    referenceId: awardReference
                })
            });

            const data = await res.json();
            if (data.success) {
                showToast('Prize Awarded! 🎉', data.message || `₹${num} credited to wallet`, 'success');
                setAwardModalOpen(false);
                fetchWalletsData(true);
                if (selectedMemberId === selectedStudentForAward.id) {
                    openStudentLedger(selectedStudentForAward.id);
                }
            } else {
                showToast('Failed to Award Prize', data.error || 'Operation failed', 'error');
            }
        } catch (err) {
            console.error('Award credit error:', err);
            showToast('Error', err.message || 'Something went wrong', 'error');
        } finally {
            setSubmittingAward(false);
        }
    };

    // CSV Export
    const handleExportCSV = () => {
        if (!wallets.length) return;

        const headers = ['Member ID', 'Name', 'Email', 'Phone', 'Total Balance (₹)', 'Reward Balance (₹)', 'Deposit Balance (₹)', 'Status', 'Transactions Count', 'Last Activity'];
        const rows = wallets.map(w => [
            w.memberId,
            `"${(w.member?.name || '').replace(/"/g, '""')}"`,
            `"${w.member?.email || ''}"`,
            `"${w.member?.phone || ''}"`,
            w.totalBalance.toFixed(2),
            w.rewardBalance.toFixed(2),
            w.depositBalance.toFixed(2),
            w.status,
            w.transactionCount,
            w.updatedAt ? new Date(w.updatedAt).toLocaleDateString('en-IN') : 'N/A'
        ]);

        const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement('a');
        link.setAttribute('href', encodedUri);
        link.setAttribute('download', `student_wallets_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="min-h-screen bg-slate-50 text-slate-800 pb-16">
            {/* Top Toast Banner */}
            {toast && (
                <div className={`fixed top-4 right-4 z-50 flex items-start gap-3 p-4 rounded-xl shadow-xl border backdrop-blur-md max-w-md animate-in slide-in-from-top-4 ${
                    toast.type === 'error'
                        ? 'bg-rose-50/95 border-rose-200 text-rose-900'
                        : 'bg-emerald-50/95 border-emerald-200 text-emerald-900'
                }`}>
                    {toast.type === 'error' ? <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" /> : <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />}
                    <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm">{toast.title}</p>
                        <p className="text-xs mt-0.5 opacity-90">{toast.message}</p>
                    </div>
                    <button onClick={() => setToast(null)} className="text-slate-400 hover:text-slate-600">
                        <X size={16} />
                    </button>
                </div>
            )}

            {/* Breadcrumb / Nav */}
            <div className="border-b border-slate-200 bg-white">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                        <Link href="/members" className="hover:text-blue-600 flex items-center gap-1 font-medium">
                            <ArrowLeft size={13} /> Back to Members
                        </Link>
                        <span>/</span>
                        <span className="font-semibold text-slate-800">Student Wallets & Prize Hub</span>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => fetchWalletsData(true)}
                            disabled={refreshing}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-xs transition-colors"
                        >
                            <RefreshCw size={13} className={refreshing ? 'animate-spin text-blue-600' : ''} />
                            {refreshing ? 'Refreshing...' : 'Refresh'}
                        </button>
                        <button
                            onClick={handleExportCSV}
                            disabled={!wallets.length}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-xs transition-colors disabled:opacity-50"
                        >
                            <Download size={13} />
                            Export CSV
                        </button>
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
                {/* Hero Header */}
                <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden">
                    <div className="absolute right-0 top-0 bottom-0 w-96 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-blue-500/10 via-transparent to-transparent pointer-events-none" />
                    <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div>
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-xs font-semibold text-blue-200 mb-2">
                                <Wallet size={14} className="text-blue-300" /> Closed-Loop Student Wallet Ledger
                            </div>
                            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                                Student Wallets & Cash Prize Hub
                            </h1>
                            <p className="text-xs sm:text-sm text-blue-100/80 mt-1 max-w-2xl">
                                Complete real-time audit of student wallet balances, cash prizes (such as Mock Test Topper Awards), promotional bonuses, and purchase transactions.
                            </p>
                        </div>

                        <div className="flex items-center gap-3">
                            <button
                                onClick={() => {
                                    if (wallets.length > 0) {
                                        setSelectedStudentForAward(wallets[0].member);
                                    }
                                    setAwardModalOpen(true);
                                }}
                                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-slate-950 font-bold text-xs shadow-lg shadow-amber-500/25 transition-all transform active:scale-95"
                            >
                                <Award size={16} /> Award Cash Prize 🏆
                            </button>
                        </div>
                    </div>
                </div>

                {/* KPI Overview Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* Card 1: Total Outstanding Balance */}
                    <div className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-xs relative overflow-hidden">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Wallet Balance</span>
                            <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
                                <Wallet size={18} />
                            </div>
                        </div>
                        <div className="text-2xl font-black text-slate-900">
                            {loading ? '...' : `₹${(summary?.totalOutstandingBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
                        </div>
                        <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-500 font-medium">
                            <Shield size={13} className="text-emerald-600" /> Closed-loop academy liability
                        </div>
                    </div>

                    {/* Card 2: Total Rewards Awarded */}
                    <div className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-xs relative overflow-hidden">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Reward Cash Awarded</span>
                            <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
                                <Award size={18} />
                            </div>
                        </div>
                        <div className="text-2xl font-black text-amber-600">
                            {loading ? '...' : `₹${(summary?.totalRewardBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
                        </div>
                        <div className="flex items-center gap-1.5 mt-2 text-xs text-amber-700/80 font-medium">
                            <Sparkles size={13} /> Test prizes & scholarships
                        </div>
                    </div>

                    {/* Card 3: Self-Deposited Cash */}
                    <div className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-xs relative overflow-hidden">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Student Self-Deposits</span>
                            <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
                                <CreditCard size={18} />
                            </div>
                        </div>
                        <div className="text-2xl font-black text-emerald-600">
                            {loading ? '...' : `₹${(summary?.totalDepositBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
                        </div>
                        <div className="flex items-center gap-1.5 mt-2 text-xs text-emerald-700/80 font-medium">
                            <TrendingUp size={13} /> Direct UPI / Gateway recharges
                        </div>
                    </div>

                    {/* Card 4: Active Holders & Activity */}
                    <div className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-xs relative overflow-hidden">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active Wallet Holders</span>
                            <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
                                <Users size={18} />
                            </div>
                        </div>
                        <div className="text-2xl font-black text-indigo-600">
                            {loading ? '...' : `${summary?.activeBalanceWalletsCount || 0} / ${summary?.totalWalletsCount || 0}`}
                        </div>
                        <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-500 font-medium">
                            <History size={13} className="text-slate-400" /> {summary?.totalTransactionsCount || 0} lifetime transactions
                        </div>
                    </div>
                </div>

                {/* Tabs & Controls */}
                <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                    {/* Tab Header */}
                    <div className="border-b border-slate-200 px-6 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-6">
                            <button
                                onClick={() => setActiveTab('wallets')}
                                className={`pb-3 text-sm font-bold border-b-2 flex items-center gap-2 transition-colors ${
                                    activeTab === 'wallets'
                                        ? 'border-blue-600 text-blue-600'
                                        : 'border-transparent text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                <Wallet size={16} /> All Student Wallets ({wallets.length})
                            </button>
                            <button
                                onClick={() => setActiveTab('transactions')}
                                className={`pb-3 text-sm font-bold border-b-2 flex items-center gap-2 transition-colors ${
                                    activeTab === 'transactions'
                                        ? 'border-blue-600 text-blue-600'
                                        : 'border-transparent text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                <History size={16} /> Global Transaction Ledger ({recentTransactions.length})
                            </button>
                        </div>
                    </div>

                    {/* Filter & Search Bar */}
                    <div className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="relative flex-1 max-w-md">
                            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                            <input
                                type="text"
                                placeholder="Search by student name, email, or mobile..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="w-full pl-9 pr-4 py-2 bg-white rounded-lg border border-slate-200 text-xs font-medium placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            />
                            {search && (
                                <button
                                    onClick={() => setSearch('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>

                        {activeTab === 'wallets' && (
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                                    <Filter size={12} /> Filter:
                                </span>
                                {[
                                    { key: 'all', label: 'All Wallets' },
                                    { key: 'has_balance', label: 'Has Balance > 0' },
                                    { key: 'reward_only', label: 'Reward Cash Only' },
                                    { key: 'deposit_only', label: 'Deposits Only' }
                                ].map(f => (
                                    <button
                                        key={f.key}
                                        onClick={() => setBalanceFilter(f.key)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                                            balanceFilter === f.key
                                                ? 'bg-blue-600 text-white shadow-xs'
                                                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                                        }`}
                                    >
                                        {f.label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Tab 1 Content: Wallets Table */}
                    {activeTab === 'wallets' && (
                        <div className="overflow-x-auto">
                            {loading ? (
                                <div className="p-12 text-center text-slate-400">
                                    <RefreshCw className="w-8 h-8 mx-auto animate-spin mb-2 text-blue-500" />
                                    <p className="text-xs font-medium">Loading student wallets...</p>
                                </div>
                            ) : wallets.length === 0 ? (
                                <div className="p-12 text-center text-slate-500">
                                    <Wallet className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                                    <p className="font-semibold text-sm text-slate-700">No student wallets found</p>
                                    <p className="text-xs text-slate-400 mt-0.5">Try clearing search or filters.</p>
                                </div>
                            ) : (
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                            <th className="py-3 px-4">Student</th>
                                            <th className="py-3 px-4">Phone / Email</th>
                                            <th className="py-3 px-4 text-right">Reward Cash</th>
                                            <th className="py-3 px-4 text-right">Self Deposit</th>
                                            <th className="py-3 px-4 text-right">Total Balance</th>
                                            <th className="py-3 px-4 text-center">Txs</th>
                                            <th className="py-3 px-4 text-right">Last Updated</th>
                                            <th className="py-3 px-4 text-center">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 text-xs">
                                        {wallets.map((w) => {
                                            const hasBalance = w.totalBalance > 0;
                                            return (
                                                <tr key={w.id} className="hover:bg-blue-50/40 transition-colors">
                                                    {/* Student Info */}
                                                    <td className="py-3.5 px-4">
                                                        <div className="flex items-center gap-3">
                                                            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-xs shrink-0 uppercase shadow-xs">
                                                                {w.member?.name?.charAt(0) || 'S'}
                                                            </div>
                                                            <div className="min-w-0">
                                                                <Link
                                                                    href={`/members/${w.memberId}`}
                                                                    className="font-bold text-slate-900 hover:text-blue-600 truncate block flex items-center gap-1"
                                                                >
                                                                    <span>{w.member?.name || 'Student'}</span>
                                                                    <ExternalLink size={11} className="text-slate-400 inline" />
                                                                </Link>
                                                                <span className="text-[11px] text-slate-400">ID: #{w.memberId}</span>
                                                            </div>
                                                        </div>
                                                    </td>

                                                    {/* Phone & Email */}
                                                    <td className="py-3.5 px-4 text-slate-600">
                                                        <div className="truncate font-medium">{w.member?.email}</div>
                                                        <div className="text-[11px] text-slate-400">{w.member?.phone || 'No phone'}</div>
                                                    </td>

                                                    {/* Reward Cash */}
                                                    <td className="py-3.5 px-4 text-right">
                                                        {w.rewardBalance > 0 ? (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                                                <Award size={11} /> ₹{w.rewardBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                                            </span>
                                                        ) : (
                                                            <span className="text-slate-400 font-medium">₹0.00</span>
                                                        )}
                                                    </td>

                                                    {/* Self Deposit */}
                                                    <td className="py-3.5 px-4 text-right">
                                                        {w.depositBalance > 0 ? (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                ₹{w.depositBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                                            </span>
                                                        ) : (
                                                            <span className="text-slate-400 font-medium">₹0.00</span>
                                                        )}
                                                    </td>

                                                    {/* Total Balance */}
                                                    <td className="py-3.5 px-4 text-right">
                                                        <span className={`font-black text-sm ${hasBalance ? 'text-blue-700' : 'text-slate-400'}`}>
                                                            ₹{w.totalBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                                        </span>
                                                    </td>

                                                    {/* Transaction Count */}
                                                    <td className="py-3.5 px-4 text-center">
                                                        <span className="inline-block px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-600">
                                                            {w.transactionCount}
                                                        </span>
                                                    </td>

                                                    {/* Last Updated */}
                                                    <td className="py-3.5 px-4 text-right text-slate-400 text-[11px]">
                                                        {w.updatedAt ? new Date(w.updatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Never'}
                                                    </td>

                                                    {/* Actions */}
                                                    <td className="py-3.5 px-4 text-center">
                                                        <div className="flex items-center justify-center gap-1.5">
                                                            <button
                                                                onClick={() => {
                                                                    setSelectedStudentForAward(w.member);
                                                                    setAwardAmount('2500');
                                                                    setAwardDescription('1st Ranker Cash Reward - Draughtsman Civil Mock Test');
                                                                    setAwardReference('EXAM_5003');
                                                                    setAwardModalOpen(true);
                                                                }}
                                                                title="Award cash prize or bonus"
                                                                className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-bold text-[11px] flex items-center gap-1 transition-colors"
                                                            >
                                                                <Award size={12} /> Award Prize
                                                            </button>

                                                            <button
                                                                onClick={() => openStudentLedger(w.memberId)}
                                                                title="View full transaction history"
                                                                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] flex items-center gap-1 transition-colors"
                                                            >
                                                                <FileText size={12} /> Ledger
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    )}

                    {/* Tab 2 Content: Global Transactions Ledger */}
                    {activeTab === 'transactions' && (
                        <div className="overflow-x-auto">
                            {recentTransactions.length === 0 ? (
                                <div className="p-12 text-center text-slate-500">
                                    <History className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                                    <p className="font-semibold text-sm text-slate-700">No transactions recorded yet</p>
                                    <p className="text-xs text-slate-400 mt-0.5">Award rewards or student recharge activity will appear here.</p>
                                </div>
                            ) : (
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                            <th className="py-3 px-4">Date & Time</th>
                                            <th className="py-3 px-4">Student</th>
                                            <th className="py-3 px-4">Type</th>
                                            <th className="py-3 px-4">Source / Category</th>
                                            <th className="py-3 px-4 text-right">Amount</th>
                                            <th className="py-3 px-4 text-right">Balance After</th>
                                            <th className="py-3 px-4">Description / Reference</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 text-xs">
                                        {recentTransactions.map(tx => {
                                            const isCredit = tx.type === 'CREDIT';
                                            return (
                                                <tr key={tx.id} className="hover:bg-slate-50/60 transition-colors">
                                                    {/* Date */}
                                                    <td className="py-3 px-4 text-slate-500 text-[11px] whitespace-nowrap">
                                                        {new Date(tx.createdAt).toLocaleString('en-IN', {
                                                            day: 'numeric',
                                                            month: 'short',
                                                            year: 'numeric',
                                                            hour: '2-digit',
                                                            minute: '2-digit',
                                                            hour12: true
                                                        })}
                                                    </td>

                                                    {/* Student */}
                                                    <td className="py-3 px-4 font-bold text-slate-900">
                                                        {tx.student ? (
                                                            <Link href={`/members/${tx.student.id}`} className="hover:text-blue-600 block">
                                                                <div>{tx.student.name}</div>
                                                                <div className="text-[11px] font-normal text-slate-400">{tx.student.email}</div>
                                                            </Link>
                                                        ) : (
                                                            <span className="text-slate-400">Student #{tx.walletId}</span>
                                                        )}
                                                    </td>

                                                    {/* Type */}
                                                    <td className="py-3 px-4">
                                                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                                            isCredit
                                                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                                                        }`}>
                                                            {isCredit ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                                                            {tx.type}
                                                        </span>
                                                    </td>

                                                    {/* Source / Category */}
                                                    <td className="py-3 px-4">
                                                        <span className="inline-block px-2 py-0.5 rounded text-[10.5px] font-bold bg-slate-100 text-slate-700">
                                                            {tx.source?.replace(/_/g, ' ') || 'TRANSACTION'}
                                                        </span>
                                                        <div className="text-[10px] text-slate-400 font-medium mt-0.5">{tx.balanceType} WALLET</div>
                                                    </td>

                                                    {/* Amount */}
                                                    <td className="py-3 px-4 text-right">
                                                        <span className={`font-black text-sm ${isCredit ? 'text-emerald-600' : 'text-rose-600'}`}>
                                                            {isCredit ? '+' : '-'}₹{tx.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                                        </span>
                                                    </td>

                                                    {/* Balance After */}
                                                    <td className="py-3 px-4 text-right font-semibold text-slate-600">
                                                        ₹{tx.balanceAfter.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                                    </td>

                                                    {/* Description & Reference */}
                                                    <td className="py-3 px-4 text-slate-600 max-w-xs">
                                                        <p className="truncate font-medium">{tx.description || '-'}</p>
                                                        {tx.referenceId && (
                                                            <p className="text-[10px] text-slate-400 font-mono">Ref: {tx.referenceId}</p>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Award Cash / Prize Modal */}
            {awardModalOpen && (
                <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-100 animate-in fade-in zoom-in-95 duration-200">
                        {/* Modal Header */}
                        <div className="bg-gradient-to-r from-amber-500 via-amber-600 to-yellow-600 p-5 text-slate-950 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center text-slate-950">
                                    <Award size={22} />
                                </div>
                                <div>
                                    <h3 className="font-extrabold text-lg text-slate-950">Award Wallet Cash / Prize</h3>
                                    <p className="text-xs font-semibold text-slate-900/80">Credit official cash reward directly to student's wallet</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setAwardModalOpen(false)}
                                className="w-8 h-8 rounded-lg bg-black/10 hover:bg-black/20 flex items-center justify-center text-slate-950 transition-colors"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Modal Form */}
                        <form onSubmit={handleCreditSubmit} className="p-6 space-y-4">
                            {/* Student Target Selector */}
                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                                    Recipient Student *
                                </label>
                                <select
                                    value={selectedStudentForAward?.id || ''}
                                    onChange={(e) => {
                                        const found = wallets.find(w => w.member?.id === Number(e.target.value));
                                        if (found) setSelectedStudentForAward(found.member);
                                    }}
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                >
                                    {wallets.map(w => (
                                        <option key={w.memberId} value={w.memberId}>
                                            {w.member?.name} ({w.member?.email}) — Current Balance: ₹{w.totalBalance}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Quick Preset Buttons */}
                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                                    Amount (₹) *
                                </label>
                                <div className="grid grid-cols-5 gap-2 mb-2">
                                    {['100', '250', '500', '1000', '2500'].map(val => (
                                        <button
                                            type="button"
                                            key={val}
                                            onClick={() => setAwardAmount(val)}
                                            className={`py-1.5 rounded-lg text-xs font-extrabold transition-all ${
                                                awardAmount === val
                                                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                                                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                            }`}
                                        >
                                            ₹{val}
                                        </button>
                                    ))}
                                </div>
                                <div className="relative">
                                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">₹</span>
                                    <input
                                        type="number"
                                        min="1"
                                        step="any"
                                        required
                                        value={awardAmount}
                                        onChange={(e) => setAwardAmount(e.target.value)}
                                        placeholder="Enter amount in Rupees"
                                        className="w-full pl-8 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                    />
                                </div>
                            </div>

                            {/* Category / Source */}
                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                                    Prize / Credit Reason *
                                </label>
                                <select
                                    value={awardSource}
                                    onChange={(e) => setAwardSource(e.target.value)}
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                >
                                    <option value="TEST_TOPPER_REWARD">🏆 Test Topper Cash Reward (e.g. ₹2,500 1st Ranker)</option>
                                    <option value="SCHOLARSHIP">🎓 Merit Scholarship Grant</option>
                                    <option value="ADMIN_ADJUSTMENT">✨ Admin Goodwill / Manual Bonus</option>
                                    <option value="REFERRAL_BONUS">👥 Referral Bonus Credit</option>
                                    <option value="PROMOTIONAL_GIFT">🎁 Promotional Festival / Launch Gift</option>
                                </select>
                            </div>

                            {/* Wallet Ledger Type */}
                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                                    Wallet Ledger Balance Type
                                </label>
                                <div className="grid grid-cols-2 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setAwardBalanceType('REWARD')}
                                        className={`p-3 rounded-xl border text-left transition-all ${
                                            awardBalanceType === 'REWARD'
                                                ? 'border-amber-500 bg-amber-50/60 ring-2 ring-amber-500'
                                                : 'border-slate-200 hover:bg-slate-50'
                                        }`}
                                    >
                                        <div className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                                            <Award size={14} className="text-amber-600" /> Reward Balance
                                        </div>
                                        <div className="text-[10px] text-slate-500 mt-0.5">Usable for courses & test series</div>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setAwardBalanceType('DEPOSIT')}
                                        className={`p-3 rounded-xl border text-left transition-all ${
                                            awardBalanceType === 'DEPOSIT'
                                                ? 'border-blue-500 bg-blue-50/60 ring-2 ring-blue-500'
                                                : 'border-slate-200 hover:bg-slate-50'
                                        }`}
                                    >
                                        <div className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                                            <CreditCard size={14} className="text-blue-600" /> Deposit Balance
                                        </div>
                                        <div className="text-[10px] text-slate-500 mt-0.5">Direct monetary deposit equivalent</div>
                                    </button>
                                </div>
                            </div>

                            {/* Description & Reference */}
                            <div className="space-y-2">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                        Description / Purpose
                                    </label>
                                    <input
                                        type="text"
                                        value={awardDescription}
                                        onChange={(e) => setAwardDescription(e.target.value)}
                                        placeholder="e.g. 1st Ranker Cash Reward - Draughtsman Civil Mock Test"
                                        className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                        Reference ID (Optional)
                                    </label>
                                    <input
                                        type="text"
                                        value={awardReference}
                                        onChange={(e) => setAwardReference(e.target.value)}
                                        placeholder="e.g. EXAM_5003"
                                        className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-mono text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                                    />
                                </div>
                            </div>

                            {/* Modal Footer */}
                            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => setAwardModalOpen(false)}
                                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={submittingAward}
                                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-slate-950 font-bold text-xs shadow-md transition-all disabled:opacity-50 flex items-center gap-2"
                                >
                                    {submittingAward ? (
                                        <>
                                            <RefreshCw size={13} className="animate-spin" /> Crediting Wallet...
                                        </>
                                    ) : (
                                        <>
                                            <CheckCircle2 size={14} /> Confirm & Credit ₹{awardAmount}
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Student Ledger Slide-Over Drawer */}
            {selectedMemberId && (
                <div
                    className="fixed inset-0 z-[120] overflow-hidden bg-slate-900/60 backdrop-blur-xs flex justify-end animate-in fade-in duration-150 cursor-pointer"
                    onClick={handleCloseLedger}
                >
                    <div
                        className="bg-white w-full max-w-lg h-full shadow-2xl flex flex-col border-l border-slate-200 animate-in slide-in-from-right duration-200 cursor-default"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Drawer Header */}
                        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50 sticky top-0 z-10 shadow-xs">
                            <div>
                                <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                                    <FileText size={18} className="text-blue-600" /> Student Wallet Ledger
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    {studentLedger?.member?.display_name || studentLedger?.member?.first_name || 'Student'} ({studentLedger?.member?.email})
                                </p>
                            </div>
                            <button
                                onClick={handleCloseLedger}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs shadow-xs transition"
                            >
                                <X size={16} />
                                <span>Close (Esc)</span>
                            </button>
                        </div>

                        {/* Drawer Body */}
                        <div className="flex-1 overflow-y-auto p-5 space-y-4">
                            {loadingLedger ? (
                                <div className="p-12 text-center text-slate-400">
                                    <RefreshCw className="w-7 h-7 mx-auto animate-spin mb-2 text-blue-500" />
                                    <p className="text-xs font-medium">Loading ledger...</p>
                                </div>
                            ) : studentLedger?.wallet ? (
                                <>
                                    {/* Balance Summary Box */}
                                    <div className="p-4 rounded-xl bg-gradient-to-r from-blue-900 to-indigo-900 text-white space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-semibold text-blue-200 uppercase">Available Balance</span>
                                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/30 text-blue-200 uppercase">
                                                Active
                                            </span>
                                        </div>
                                        <div className="text-3xl font-black">
                                            ₹{(studentLedger.wallet.totalBalance || 0).toFixed(2)}
                                        </div>
                                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-blue-800/80 text-xs">
                                            <div>
                                                <div className="text-blue-300 text-[10px]">Reward Cash</div>
                                                <div className="font-bold text-amber-300">₹{(studentLedger.wallet.rewardBalance || 0).toFixed(2)}</div>
                                            </div>
                                            <div>
                                                <div className="text-blue-300 text-[10px]">Self Deposit</div>
                                                <div className="font-bold text-emerald-300">₹{(studentLedger.wallet.depositBalance || 0).toFixed(2)}</div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Action Shortcuts */}
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={() => {
                                                setSelectedStudentForAward(studentLedger.member);
                                                setAwardModalOpen(true);
                                            }}
                                            className="flex-1 py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs"
                                        >
                                            <Award size={14} /> Award Cash Prize
                                        </button>
                                        <Link
                                            href={`/members/${selectedMemberId}`}
                                            className="py-2 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs flex items-center gap-1"
                                        >
                                            <ExternalLink size={13} /> Full Profile
                                        </Link>
                                    </div>

                                    {/* Transactions List */}
                                    <div>
                                        <h4 className="text-xs font-bold text-slate-700 uppercase mb-2 flex items-center gap-1">
                                            <History size={13} /> Transaction History ({studentLedger.wallet.transactions?.length || 0})
                                        </h4>

                                        {!studentLedger.wallet.transactions || studentLedger.wallet.transactions.length === 0 ? (
                                            <div className="p-8 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                                                <p className="text-xs">No transactions logged for this student yet.</p>
                                            </div>
                                        ) : (
                                            <div className="space-y-2">
                                                {studentLedger.wallet.transactions.map((tx) => {
                                                    const isCredit = tx.type === 'CREDIT';
                                                    return (
                                                        <div key={tx.id} className="p-3 rounded-xl border border-slate-200 bg-white shadow-xs space-y-1">
                                                            <div className="flex items-center justify-between">
                                                                <span className={`inline-flex items-center gap-1 text-[10px] font-black uppercase px-1.5 py-0.5 rounded ${
                                                                    isCredit ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                                                                }`}>
                                                                    {isCredit ? '+' : '-'}{tx.type} ({tx.balance_type})
                                                                </span>
                                                                <span className={`font-black text-sm ${isCredit ? 'text-emerald-600' : 'text-rose-600'}`}>
                                                                    {isCredit ? '+' : '-'}₹{Number(tx.amount || 0).toFixed(2)}
                                                                </span>
                                                            </div>
                                                            <p className="text-xs font-medium text-slate-800">{tx.description || tx.source}</p>
                                                            <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
                                                                <span>Balance after: ₹{Number(tx.balance_after || 0).toFixed(2)}</span>
                                                                <span>{new Date(tx.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                </>
                            ) : null}
                        </div>

                        {/* Drawer Sticky Bottom Bar */}
                        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between sticky bottom-0 z-10">
                            <span className="text-[11px] text-slate-500 font-medium">Click outside or press Esc to close</span>
                            <button
                                onClick={handleCloseLedger}
                                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition"
                            >
                                Done & Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
