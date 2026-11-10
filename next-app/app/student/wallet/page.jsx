'use client';

import React, { useState, useEffect } from 'react';
import Script from 'next/script';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
    Wallet,
    CreditCard,
    ArrowUpRight,
    ArrowDownLeft,
    Sparkles,
    ShieldCheck,
    RefreshCw,
    Clock,
    CheckCircle2,
    Gift,
    Zap,
    ChevronRight,
    Coins,
    Lock,
    AlertCircle
} from 'lucide-react';
import Link from 'next/link';

export default function StudentWalletPage() {
    const { user } = useAuth();
    const { showToast } = useToast();

    const [walletData, setWalletData] = useState(null);
    const [rechargeOffers, setRechargeOffers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [recharging, setRecharging] = useState(false);
    const [customAmount, setCustomAmount] = useState('1000');
    const [selectedOfferAmount, setSelectedOfferAmount] = useState(1000);
    const [razorpayLoaded, setRazorpayLoaded] = useState(false);
    const [txFilter, setTxFilter] = useState('all'); // 'all' | 'credit' | 'debit'

    // Fetch wallet data
    const fetchWallet = async () => {
        if (!user?.email && !user?.id) return;
        setLoading(true);
        try {
            const res = await fetch(`/api/student/wallet?email=${encodeURIComponent(user.email || '')}&userId=${user.id || ''}`);
            const data = await res.json();
            if (data.success) {
                setWalletData(data.wallet);
                setRechargeOffers(data.rechargeOffers || []);
            } else {
                showToast(data.error || 'Failed to load wallet', 'error');
            }
        } catch (err) {
            console.error('Wallet fetch error:', err);
            showToast('Unable to connect to wallet service', 'error');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchWallet();
    }, [user?.email, user?.id]);

    // Handle Quick Offer Selection
    const handleSelectOffer = (amt) => {
        setSelectedOfferAmount(amt);
        setCustomAmount(String(amt));
    };

    // Calculate dynamic bonus for current amount
    const calculateBonus = (amt) => {
        const num = Number(amt);
        if (isNaN(num) || num < 500) return 0;
        if (num < 1000) return Math.round(num * 0.05);
        if (num < 2000) return Math.round(num * 0.10);
        return Math.round(num * 0.15);
    };

    const currentBonus = calculateBonus(customAmount);

    // Initiate Recharge via Razorpay
    const handleRecharge = async () => {
        const numAmount = Number(customAmount);
        if (isNaN(numAmount) || numAmount < 50) {
            showToast('Minimum recharge amount is ₹50', 'error');
            return;
        }

        if (!window.Razorpay) {
            showToast('Payment gateway is loading. Please try again in a few moments.', 'error');
            return;
        }

        setRecharging(true);
        try {
            // 1. Create Order
            const orderRes = await fetch('/api/student/wallet/recharge/create-order', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: numAmount,
                    email: user?.email,
                    userId: user?.id
                })
            });

            const orderData = await orderRes.json();
            if (!orderData.success) {
                throw new Error(orderData.error || 'Failed to initialize recharge order');
            }

            // 2. Open Razorpay Checkout Modal
            const options = {
                key: orderData.keyId,
                amount: orderData.amount,
                currency: orderData.currency,
                name: 'Mahesh IES Academy',
                description: `Wallet Self-Recharge: ₹${numAmount} (+₹${orderData.bonusAmount} Bonus)`,
                order_id: orderData.orderId,
                prefill: {
                    name: user?.user_metadata?.first_name || user?.email?.split('@')[0] || 'Aspirant',
                    email: user?.email || '',
                    contact: user?.phone || ''
                },
                theme: { color: '#2563eb' },
                handler: async (response) => {
                    try {
                        showToast('Payment successful! Verifying and crediting wallet...', 'info');

                        const verifyRes = await fetch('/api/student/wallet/recharge/verify', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                razorpayOrderId: response.razorpay_order_id,
                                razorpayPaymentId: response.razorpay_payment_id,
                                razorpaySignature: response.razorpay_signature,
                                rechargeAmount: numAmount,
                                email: user?.email,
                                userId: user?.id
                            })
                        });

                        const verifyData = await verifyRes.json();
                        if (verifyData.success) {
                            showToast(`₹${numAmount} successfully added to your wallet! ${verifyData.bonusCredited > 0 ? `(+₹${verifyData.bonusCredited} Bonus credited)` : ''}`, 'success');
                            fetchWallet();
                        } else {
                            throw new Error(verifyData.error || 'Verification failed');
                        }
                    } catch (err) {
                        console.error('Recharge verification failed:', err);
                        showToast(err.message || 'Payment verification failed. Please contact support.', 'error');
                    } finally {
                        setRecharging(false);
                    }
                },
                modal: {
                    ondismiss: () => {
                        setRecharging(false);
                    }
                }
            };

            const rzp = new window.Razorpay(options);
            rzp.open();
        } catch (err) {
            console.error('Recharge error:', err);
            showToast(err.message || 'Unable to proceed with recharge', 'error');
            setRecharging(false);
        }
    };

    const filteredTransactions = (walletData?.transactions || []).filter(tx => {
        if (txFilter === 'credit') return tx.type === 'CREDIT';
        if (txFilter === 'debit') return tx.type === 'DEBIT';
        return true;
    });

    return (
        <div className="w-full max-w-5xl mx-auto px-4 py-8 space-y-8">
            <Script
                src="https://checkout.razorpay.com/v1/checkout.js"
                onLoad={() => setRazorpayLoaded(true)}
                onError={() => console.error('Failed to load Razorpay SDK')}
            />

            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 flex items-center gap-2.5">
                        <Wallet className="text-blue-600" size={30} />
                        My Wallet
                    </h1>
                    <p className="text-sm text-slate-500 mt-1">
                        Recharge, manage rewards, and enjoy instant 1-click test series checkouts.
                    </p>
                </div>

                <div className="flex items-center gap-3">
                    <button
                        onClick={fetchWallet}
                        disabled={loading}
                        className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 hover:text-slate-900 transition-all shadow-xs"
                    >
                        <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                        Refresh Balance
                    </button>

                    <Link
                        href="/student/refer"
                        className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-purple-600 to-indigo-600 rounded-xl hover:opacity-95 transition-all shadow-sm shadow-purple-500/20"
                    >
                        <Gift size={14} />
                        Refer & Earn ₹100
                    </Link>
                </div>
            </div>

            {/* Top Grid: Balance Card & Self-Recharge Card */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Balance Summary Card (Left) */}
                <div className="lg:col-span-5 bg-gradient-to-br from-slate-900 via-indigo-950 to-blue-900 text-white rounded-3xl p-6 sm:p-7 shadow-xl shadow-slate-900/10 flex flex-col justify-between relative overflow-hidden">
                    {/* Background Glow */}
                    <div className="absolute -right-16 -top-16 w-56 h-56 bg-blue-500/20 rounded-full blur-3xl pointer-events-none" />
                    <div className="absolute -left-16 -bottom-16 w-56 h-56 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />

                    <div>
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                                <ShieldCheck size={16} className="text-emerald-400" />
                                Closed-Loop Student Wallet
                            </span>
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                Active
                            </span>
                        </div>

                        <div className="mt-6">
                            <span className="text-xs font-medium text-slate-300">Total Available Balance</span>
                            <div className="text-4xl sm:text-5xl font-black tracking-tight text-white mt-1">
                                ₹{loading ? '...' : (walletData?.totalBalance ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </div>
                        </div>
                    </div>

                    {/* Sub-ledgers breakdown */}
                    <div className="mt-8 pt-6 border-t border-white/10 grid grid-cols-2 gap-4">
                        <div className="bg-white/5 backdrop-blur-sm p-3.5 rounded-2xl border border-white/10">
                            <div className="flex items-center gap-1.5 text-slate-300 text-xs font-medium">
                                <CreditCard size={14} className="text-blue-300" />
                                <span>Deposit Cash</span>
                            </div>
                            <div className="text-lg font-bold text-white mt-1">
                                ₹{(walletData?.depositBalance ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </div>
                            <span className="text-[10px] text-slate-400">100% usable on any course</span>
                        </div>

                        <div className="bg-white/5 backdrop-blur-sm p-3.5 rounded-2xl border border-white/10">
                            <div className="flex items-center gap-1.5 text-amber-300 text-xs font-medium">
                                <Coins size={14} />
                                <span>Reward Coins</span>
                            </div>
                            <div className="text-lg font-bold text-amber-300 mt-1">
                                ₹{(walletData?.rewardBalance ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </div>
                            <span className="text-[10px] text-slate-400">From referrals & cashback</span>
                        </div>
                    </div>

                    <div className="mt-6 flex items-center gap-2 text-xs text-slate-400">
                        <Lock size={12} className="text-slate-400" />
                        <span>Instant 1-click checkout enabled at store</span>
                    </div>
                </div>

                {/* Self-Recharge Card (Right) */}
                <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                                    <Zap size={20} className="text-amber-500 fill-amber-500" />
                                    Recharge Wallet
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Choose a quick amount or enter custom recharge value.
                                </p>
                            </div>
                            {currentBonus > 0 && (
                                <span className="px-3 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-full text-xs font-extrabold animate-pulse">
                                    +₹{currentBonus} Bonus Unlocked!
                                </span>
                            )}
                        </div>

                        {/* Quick Top-Up Options */}
                        <div className="grid grid-cols-3 gap-3 my-4">
                            {rechargeOffers.map((offer) => {
                                const isSelected = selectedOfferAmount === offer.amount && customAmount === String(offer.amount);
                                return (
                                    <button
                                        key={offer.amount}
                                        type="button"
                                        onClick={() => handleSelectOffer(offer.amount)}
                                        className={`relative p-3.5 rounded-2xl border-2 transition-all flex flex-col items-center justify-center text-center cursor-pointer ${
                                            isSelected
                                                ? 'border-blue-600 bg-blue-50/60 shadow-sm'
                                                : 'border-slate-200 hover:border-slate-300 bg-white'
                                        }`}
                                    >
                                        {offer.popular && (
                                            <span className="absolute -top-2.5 px-2 py-0.5 bg-blue-600 text-white rounded-full text-[9px] font-bold uppercase tracking-wide">
                                                Popular
                                            </span>
                                        )}
                                        <span className="text-base sm:text-lg font-extrabold text-slate-900">
                                            ₹{offer.amount}
                                        </span>
                                        <span className="text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md mt-1">
                                            {offer.label}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        {/* Custom Amount Input */}
                        <div className="mt-4">
                            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                                Or Enter Custom Amount (₹)
                            </label>
                            <div className="relative">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-lg">
                                    ₹
                                </span>
                                <input
                                    type="number"
                                    min="50"
                                    step="50"
                                    value={customAmount}
                                    onChange={(e) => {
                                        setCustomAmount(e.target.value);
                                        setSelectedOfferAmount(null);
                                    }}
                                    placeholder="Enter amount (min ₹50)"
                                    className="w-full pl-9 pr-4 py-3 rounded-2xl border border-slate-300 text-slate-900 font-bold text-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                />
                            </div>
                        </div>

                        {/* Recharge Summary breakdown */}
                        <div className="mt-4 p-3.5 bg-slate-50 rounded-2xl border border-slate-200 text-xs space-y-1.5">
                            <div className="flex justify-between text-slate-600">
                                <span>Recharge Amount:</span>
                                <span className="font-semibold text-slate-800">₹{Number(customAmount) || 0}</span>
                            </div>
                            <div className="flex justify-between text-emerald-700">
                                <span>Promotional Bonus Reward:</span>
                                <span className="font-bold">+₹{currentBonus}</span>
                            </div>
                            <div className="pt-1.5 border-t border-slate-200 flex justify-between text-slate-900 font-bold text-sm">
                                <span>Total Added to Wallet:</span>
                                <span className="text-blue-600 font-black">₹{(Number(customAmount) || 0) + currentBonus}</span>
                            </div>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handleRecharge}
                        disabled={recharging || (Number(customAmount) < 50)}
                        className="w-full mt-6 py-4 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-base shadow-lg shadow-blue-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {recharging ? (
                            <>
                                <RefreshCw size={18} className="animate-spin" />
                                Processing with Razorpay...
                            </>
                        ) : (
                            <>
                                <Zap size={18} className="fill-white" />
                                Recharge ₹{customAmount || 0} via UPI / Cards
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* Refer & Earn Banner Card */}
            <div className="p-6 rounded-3xl bg-gradient-to-r from-purple-900 via-indigo-900 to-blue-900 text-white shadow-md flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
                        <Gift size={28} className="text-amber-300" />
                    </div>
                    <div>
                        <h4 className="text-lg font-bold text-white">
                            Refer Friends & Earn ₹100 Directly to Your Wallet!
                        </h4>
                        <p className="text-xs text-purple-200 mt-1 max-w-xl">
                            Share your referral code with your batchmates and Telegram groups. When they buy any test series or course, you receive instant wallet cash.
                        </p>
                    </div>
                </div>

                <Link
                    href="/student/refer"
                    className="shrink-0 px-6 py-3 bg-white text-indigo-900 hover:bg-indigo-50 font-extrabold text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5"
                >
                    Open Refer & Earn
                    <ChevronRight size={16} />
                </Link>
            </div>

            {/* Passbook / Transaction History */}
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
                    <div>
                        <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                            <Clock size={20} className="text-slate-500" />
                            Passbook & Transaction History
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Real-time record of all recharges, rewards, and purchases.
                        </p>
                    </div>

                    {/* Filter Tabs */}
                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl self-start sm:self-auto text-xs font-semibold">
                        <button
                            onClick={() => setTxFilter('all')}
                            className={`px-3 py-1.5 rounded-lg transition-all ${txFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
                        >
                            All
                        </button>
                        <button
                            onClick={() => setTxFilter('credit')}
                            className={`px-3 py-1.5 rounded-lg transition-all ${txFilter === 'credit' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
                        >
                            Credits (+)
                        </button>
                        <button
                            onClick={() => setTxFilter('debit')}
                            className={`px-3 py-1.5 rounded-lg transition-all ${txFilter === 'debit' ? 'bg-white text-rose-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
                        >
                            Debits (-)
                        </button>
                    </div>
                </div>

                {/* List */}
                <div className="mt-4 divide-y divide-slate-100">
                    {filteredTransactions.length === 0 ? (
                        <div className="py-12 text-center text-slate-400">
                            <Wallet size={36} className="mx-auto mb-2 opacity-40" />
                            <p className="text-sm font-semibold">No transactions found</p>
                            <p className="text-xs mt-0.5">Recharge your wallet or refer friends to see transactions here.</p>
                        </div>
                    ) : (
                        filteredTransactions.map((tx) => {
                            const isCredit = tx.type === 'CREDIT';
                            return (
                                <div key={tx.id} className="py-3.5 flex items-center justify-between gap-4">
                                    <div className="flex items-center gap-3">
                                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                            isCredit ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
                                        }`}>
                                            {isCredit ? <ArrowDownLeft size={20} /> : <ArrowUpRight size={20} />}
                                        </div>
                                        <div>
                                            <div className="text-sm font-bold text-slate-900">{tx.description}</div>
                                            <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                                                <span>{new Date(tx.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                                                <span>•</span>
                                                <span className="uppercase text-[10px] font-semibold tracking-wider text-slate-500">
                                                    {tx.balanceType} BALANCE
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="text-right">
                                        <div className={`text-base font-extrabold ${isCredit ? 'text-emerald-600' : 'text-slate-900'}`}>
                                            {isCredit ? '+' : '-'}₹{tx.amount.toFixed(2)}
                                        </div>
                                        <div className="text-[11px] text-slate-400 mt-0.5">
                                            Balance: ₹{tx.balanceAfter.toFixed(2)}
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
}
