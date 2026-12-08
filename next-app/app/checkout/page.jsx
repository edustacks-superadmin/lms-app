'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Script from 'next/script';
import Link from 'next/link';
import {
    CreditCard,
    ShoppingCart,
    CheckCircle2,
    ArrowLeft,
    ShieldCheck,
    Ticket,
    Loader2,
    Package,
    User,
    Mail,
    Phone
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useTransactions } from '../../context/TransactionContext';
import { useToast } from '../../context/ToastContext';
import { useInstitute } from '../../context/InstituteContext';
import { supabase } from '../../supabaseClient';

function GuestCheckoutContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { user, loading: authLoading } = useAuth();
    const { cartItems, cartTotal, clearCart, initialized } = useCart();
    const { createRazorpayOrder, verifyRazorpayPayment, validateCoupon } = useTransactions();
    const { showToast } = useToast();
    const { institute } = useInstitute();

    const [checkoutItems, setCheckoutItems] = useState([]);
    const [loadingProduct, setLoadingProduct] = useState(true);
    const [subtotal, setSubtotal] = useState(0);

    // Guest details
    const [guestName, setGuestName] = useState('');
    const [guestEmail, setGuestEmail] = useState('');
    const [guestPhone, setGuestPhone] = useState('');

    // Coupon & payment state
    const [couponCode, setCouponCode] = useState('');
    const [discountDetails, setDiscountDetails] = useState(null);
    const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);
    const [isProcessing, setIsProcessing] = useState(false);
    const [razorpayLoaded, setRazorpayLoaded] = useState(false);
    const [orderComplete, setOrderComplete] = useState(false);
    const [autoLoggedIn, setAutoLoggedIn] = useState(false);

    // Redirect logged-in users to the full student checkout (with wallet support)
    useEffect(() => {
        if (authLoading || orderComplete) return;
        if (user) {
            const query = searchParams ? searchParams.toString() : '';
            const queryString = query ? `?${query}` : '';
            router.replace(`/student/checkout${queryString}`);
        }
    }, [user, authLoading, orderComplete, router, searchParams]);

    // Load product(s) to purchase
    useEffect(() => {
        if (!initialized) return;

        const singleProductId = searchParams.get('product_id') || searchParams.get('productId');
        if (singleProductId) {
            const pId = parseInt(singleProductId, 10);
            const item = cartItems.find(i => (i.product_id || i.id) === pId);
            if (item) {
                setCheckoutItems([item]);
                setSubtotal(parseFloat(item.price || 0));
                setLoadingProduct(false);
            } else {
                supabase
                    .from('products')
                    .select('id, title, price, strikethrough_price, image, slug')
                    .eq('id', pId)
                    .single()
                    .then(({ data, error }) => {
                        if (data && !error) {
                            setCheckoutItems([{
                                id: data.id,
                                product_id: data.id,
                                title: data.title,
                                price: data.price,
                                strikethrough_price: data.strikethrough_price,
                                image: data.image,
                                slug: data.slug
                            }]);
                            setSubtotal(parseFloat(data.price || 0));
                        } else {
                            setCheckoutItems(cartItems);
                            setSubtotal(cartTotal);
                        }
                    })
                    .catch(() => {
                        setCheckoutItems(cartItems);
                        setSubtotal(cartTotal);
                    })
                    .finally(() => setLoadingProduct(false));
            }
        } else {
            setCheckoutItems(cartItems);
            setSubtotal(cartTotal);
            setLoadingProduct(false);
        }
    }, [initialized, cartItems, cartTotal, searchParams]);

    const handleApplyCoupon = async () => {
        if (!couponCode.trim()) return;
        setIsValidatingCoupon(true);
        try {
            const productIds = checkoutItems.map(item => item.product_id || item.id);
            const res = await validateCoupon(couponCode, null, subtotal, productIds);
            if (res.valid) {
                setDiscountDetails(res);
                showToast(`Coupon applied! Saved ₹${res.discountAmount}`, 'success');
            } else {
                showToast(res.message || 'Invalid coupon code', 'error');
                setDiscountDetails(null);
            }
        } catch {
            showToast('Failed to validate coupon', 'error');
        } finally {
            setIsValidatingCoupon(false);
        }
    };

    const handleGuestPay = async (e) => {
        e.preventDefault();

        const trimmedName = guestName.trim();
        const trimmedEmail = guestEmail.trim().toLowerCase();
        const cleanPhone = guestPhone.replace(/\D/g, '');

        if (!trimmedName) {
            showToast('Please enter your full name', 'error');
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
            showToast('Please enter a valid email address', 'error');
            return;
        }
        if (cleanPhone.length < 10) {
            showToast('Please enter a valid 10-digit mobile / WhatsApp number', 'error');
            return;
        }
        if (!window.Razorpay) {
            showToast('Payment gateway is loading. Please try again in a moment.', 'error');
            return;
        }

        setIsProcessing(true);
        try {
            const productIds = checkoutItems.map(item => item.product_id || item.id);
            const res = await createRazorpayOrder({
                productIds,
                userName: trimmedName,
                userEmail: trimmedEmail,
                userPhone: cleanPhone,
                couponCode: discountDetails?.valid ? couponCode : null
            });

            if (!res.success) {
                throw new Error(res.error || 'Failed to initiate payment');
            }

            const options = {
                key: res.keyId,
                amount: res.amount,
                currency: res.currency,
                name: institute?.name || 'Mahesh IES Academy',
                description: checkoutItems.length === 1
                    ? checkoutItems[0].title
                    : `Payment for ${checkoutItems.length} items`,
                order_id: res.orderId,
                handler: async (response) => {
                    const verifyRes = await verifyRazorpayPayment({
                        orderId: response.razorpay_order_id,
                        paymentId: response.razorpay_payment_id,
                        signature: response.razorpay_signature,
                        dbOrderId: res.dbOrderId,
                        userName: trimmedName,
                        userEmail: trimmedEmail,
                        userPhone: cleanPhone
                    });

                    if (verifyRes.success) {
                        if (verifyRes.autoLoginToken) {
                            try {
                                const { error: otpError } = await supabase.auth.verifyOtp({
                                    token_hash: verifyRes.autoLoginToken,
                                    type: 'magiclink'
                                });
                                if (!otpError) {
                                    setAutoLoggedIn(true);
                                }
                            } catch (otpErr) {
                                console.error('Auto-login failed:', otpErr);
                            }
                        }
                        setOrderComplete(true);
                        clearCart();
                        showToast('Payment successful! Courses activated.', 'success');
                    } else {
                        showToast(verifyRes.error || 'Payment verification failed', 'error');
                    }
                    setIsProcessing(false);
                },
                prefill: {
                    name: trimmedName,
                    email: trimmedEmail,
                    contact: cleanPhone
                },
                theme: {
                    color: '#2563eb'
                },
                modal: {
                    ondismiss: () => setIsProcessing(false)
                }
            };

            const rzp = new window.Razorpay(options);
            rzp.open();
        } catch (err) {
            showToast(err.message || 'Payment failed', 'error');
            setIsProcessing(false);
        }
    };

    if (authLoading || (user && !orderComplete) || loadingProduct) {
        return (
            <div className="min-h-[70vh] bg-slate-50 flex items-center justify-center">
                <div className="text-center">
                    <Loader2 className="w-10 h-10 text-blue-600 animate-spin mx-auto mb-3" />
                    <p className="text-slate-500 font-medium">Loading checkout...</p>
                </div>
            </div>
        );
    }

    if (orderComplete) {
        return (
            <div className="min-h-[75vh] bg-slate-50 flex items-center justify-center p-4">
                <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-2xl shadow-slate-200">
                    <div className="w-20 h-20 bg-emerald-50 text-emerald-500 rounded-full flex items-center justify-center mx-auto mb-6">
                        <CheckCircle2 size={40} />
                    </div>
                    <h1 className="text-3xl font-black text-slate-900 mb-2">Order Confirmed!</h1>
                    <p className="text-slate-600 text-sm mb-6 leading-relaxed">
                        Your courses are now active for <strong>{guestEmail}</strong>.
                        {autoLoggedIn
                            ? ' You are signed in and ready to start learning immediately!'
                            : ' Please log in with your email to access your courses (we have also sent your confirmation on Email & WhatsApp).'}
                    </p>
                    <div className="space-y-3">
                        {autoLoggedIn ? (
                            <button
                                onClick={() => router.push('/student/courses')}
                                className="w-full bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-xl font-bold transition-all active:scale-95 cursor-pointer"
                            >
                                Go to My Courses
                            </button>
                        ) : (
                            <button
                                onClick={() => router.push(`/login?redirect=${encodeURIComponent('/student/courses')}`)}
                                className="w-full bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-xl font-bold transition-all active:scale-95 cursor-pointer"
                            >
                                Login to Access Courses
                            </button>
                        )}
                        <button
                            onClick={() => router.push('/store')}
                            className="w-full bg-white border border-slate-200 text-slate-600 py-4 rounded-xl font-bold hover:bg-slate-50 transition-all cursor-pointer"
                        >
                            Back to Store
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    if (checkoutItems.length === 0) {
        return (
            <div className="min-h-[70vh] bg-slate-50 flex items-center justify-center p-4">
                <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 text-center">
                    <ShoppingCart className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                    <h2 className="text-xl font-bold text-slate-900 mb-2">No items selected</h2>
                    <p className="text-slate-500 text-sm mb-6">Browse our courses and test series to get started.</p>
                    <Link
                        href="/store"
                        className="inline-block px-6 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-colors"
                    >
                        Browse Store
                    </Link>
                </div>
            </div>
        );
    }

    const finalPrice = discountDetails ? discountDetails.finalPrice : subtotal;

    return (
        <>
            <Script
                src="https://checkout.razorpay.com/v1/checkout.js"
                onLoad={() => setRazorpayLoaded(true)}
                onError={() => showToast('Failed to load payment gateway', 'error')}
            />
            <div className="min-h-screen bg-slate-50 py-8 px-4 md:px-8">
                <div className="max-w-6xl mx-auto">
                    <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
                        <div className="flex items-center gap-4">
                            <button
                                onClick={() => router.back()}
                                className="p-2 bg-white rounded-xl border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer"
                            >
                                <ArrowLeft size={20} className="text-slate-600" />
                            </button>
                            <div>
                                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Express Checkout</h1>
                                <p className="text-slate-500 text-sm">Instant access — no account signup required before paying</p>
                            </div>
                        </div>
                        <Link
                            href={`/login?redirect=${encodeURIComponent(`/student/checkout${searchParams.toString() ? `?${searchParams.toString()}` : ''}`)}`}
                            className="text-sm font-semibold text-blue-600 hover:text-blue-700"
                        >
                            Already have an account? Login →
                        </Link>
                    </div>

                    <form onSubmit={handleGuestPay} className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        {/* Left Column: Guest Details + Items */}
                        <div className="lg:col-span-2 space-y-6">
                            <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden">
                                <div className="p-6 border-b border-slate-100 bg-slate-50/50">
                                    <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                                        <User size={20} className="text-blue-600" />
                                        Your Details (For Course Access & Receipt)
                                    </h2>
                                </div>
                                <div className="p-6 space-y-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                                            Full Name *
                                        </label>
                                        <div className="relative">
                                            <User size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                            <input
                                                type="text"
                                                required
                                                value={guestName}
                                                onChange={(e) => setGuestName(e.target.value)}
                                                placeholder="Enter your full name"
                                                className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition-all text-slate-900"
                                            />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                                                Email Address *
                                            </label>
                                            <div className="relative">
                                                <Mail size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                                <input
                                                    type="email"
                                                    required
                                                    value={guestEmail}
                                                    onChange={(e) => setGuestEmail(e.target.value)}
                                                    placeholder="you@example.com"
                                                    className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition-all text-slate-900"
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                                                WhatsApp / Mobile Number *
                                            </label>
                                            <div className="relative">
                                                <Phone size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                                <input
                                                    type="tel"
                                                    required
                                                    value={guestPhone}
                                                    onChange={(e) => setGuestPhone(e.target.value)}
                                                    placeholder="10-digit mobile number"
                                                    className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition-all text-slate-900"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden">
                                <div className="p-6 border-b border-slate-100 bg-slate-50/50">
                                    <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                                        <ShoppingCart size={20} className="text-blue-600" />
                                        Order Items ({checkoutItems.length})
                                    </h2>
                                </div>
                                <div className="p-6 space-y-4">
                                    {checkoutItems.map((item) => (
                                        <div key={item.product_id || item.id} className="flex gap-4 items-center p-3 rounded-2xl bg-slate-50/60">
                                            <div className="w-24 h-16 bg-slate-100 rounded-xl overflow-hidden flex-shrink-0 border border-slate-200">
                                                {item.image ? (
                                                    <img src={item.image} alt={item.title} className="w-full h-full object-cover" />
                                                ) : (
                                                    <div className="w-full h-full flex items-center justify-center text-slate-300">
                                                        <Package size={24} />
                                                    </div>
                                                )}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <h3 className="font-bold text-slate-800 text-sm sm:text-base line-clamp-2 mb-1">{item.title}</h3>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-blue-600 font-black text-base sm:text-lg">₹{item.price}</span>
                                                    {item.strikethrough_price > item.price && (
                                                        <span className="text-slate-400 line-through text-xs">₹{item.strikethrough_price}</span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Right Column: Payment Summary */}
                        <div className="lg:col-span-1">
                            <div className="bg-white rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/50 sticky top-24 overflow-hidden">
                                <div className="p-6 border-b border-slate-100">
                                    <h2 className="text-xl font-bold text-slate-900">Payment Summary</h2>
                                </div>
                                <div className="p-6 space-y-4">
                                    <div className="pb-4 border-b border-slate-100">
                                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Have a Coupon Code?</label>
                                        <div className="flex gap-2">
                                            <div className="relative flex-1">
                                                <Ticket className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                                                <input
                                                    type="text"
                                                    value={couponCode}
                                                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                                                    placeholder="ENTER CODE"
                                                    disabled={!!discountDetails}
                                                    className="w-full pl-9 pr-4 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-blue-500 transition-all font-bold uppercase tracking-widest placeholder:text-slate-300"
                                                />
                                            </div>
                                            {discountDetails ? (
                                                <button
                                                    type="button"
                                                    onClick={() => { setDiscountDetails(null); setCouponCode(''); }}
                                                    className="text-xs font-bold text-red-500 hover:text-red-600 px-2 cursor-pointer"
                                                >
                                                    Remove
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={handleApplyCoupon}
                                                    disabled={isValidatingCoupon || !couponCode}
                                                    className="px-4 py-2 bg-slate-900 text-white rounded-xl font-bold text-sm hover:bg-slate-800 disabled:opacity-50 transition-all flex items-center justify-center min-w-[80px] cursor-pointer"
                                                >
                                                    {isValidatingCoupon ? <Loader2 size={16} className="animate-spin" /> : 'Apply'}
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    <div className="space-y-3">
                                        <div className="flex justify-between text-slate-600 text-sm">
                                            <span>Subtotal</span>
                                            <span>₹{subtotal}</span>
                                        </div>
                                        {discountDetails && (
                                            <div className="flex justify-between text-emerald-600 text-sm font-bold">
                                                <span>Coupon Discount</span>
                                                <span>-₹{discountDetails.discountAmount}</span>
                                            </div>
                                        )}
                                        <div className="flex justify-between text-slate-600 text-sm">
                                            <span>Tax & Fees</span>
                                            <span className="text-xs uppercase font-bold text-slate-400 italic">Included</span>
                                        </div>
                                        <div className="pt-4 border-t border-slate-100 flex justify-between items-baseline">
                                            <span className="font-bold text-slate-900">Total Amount</span>
                                            <span className="text-3xl font-black text-blue-600">₹{finalPrice}</span>
                                        </div>
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={isProcessing || !razorpayLoaded}
                                        className="w-full bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-2xl font-black text-lg shadow-lg shadow-blue-200 transition-all active:scale-95 flex items-center justify-center gap-2 mt-4 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
                                    >
                                        {isProcessing ? (
                                            <Loader2 size={24} className="animate-spin" />
                                        ) : !razorpayLoaded ? (
                                            <>
                                                <Loader2 size={22} className="animate-spin" />
                                                Loading Gateway...
                                            </>
                                        ) : (
                                            <>
                                                <ShieldCheck size={22} />
                                                Pay ₹{finalPrice} Now
                                            </>
                                        )}
                                    </button>

                                    <div className="flex items-center justify-center gap-2 text-xs text-slate-500 pt-2">
                                        <CreditCard size={14} />
                                        <span>UPI, GPay, PhonePe, Cards & NetBanking</span>
                                    </div>

                                    <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                                        <p className="text-[11px] text-slate-500 leading-relaxed text-center">
                                            Instant activation upon payment. Your account & receipt will be sent to your email and WhatsApp.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </form>
                </div>
            </div>
        </>
    );
}

export default function CheckoutPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-slate-50 flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-600"></div>
            </div>
        }>
            <GuestCheckoutContent />
        </Suspense>
    );
}
