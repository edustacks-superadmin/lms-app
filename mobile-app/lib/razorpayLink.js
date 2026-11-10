import { supabase } from './supabase';

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

let cachedAuth = null;

export async function getRazorpayAuth() {
    if (cachedAuth) return cachedAuth;
    const { data: settings, error } = await supabase
        .from('institute_settings')
        .select('razorpay_key_id, razorpay_key_secret')
        .eq('id', 10)
        .single();

    if (error || !settings?.razorpay_key_id || !settings?.razorpay_key_secret) {
        throw new Error('Razorpay credentials not found in settings');
    }

    // React Native global btoa
    const credentials = `${settings.razorpay_key_id}:${settings.razorpay_key_secret}`;
    const base64 = typeof btoa !== 'undefined' 
        ? btoa(credentials) 
        : Buffer.from(credentials).toString('base64');

    cachedAuth = {
        keyId: settings.razorpay_key_id,
        authHeader: `Basic ${base64}`
    };
    return cachedAuth;
}

/**
 * Creates an official Razorpay Standard Order for direct in-app checkout.
 */
export async function createRazorpayStandardOrder({
    amount, // in Rupees (e.g. 99)
    receipt,
    notes = {}
}) {
    const auth = await getRazorpayAuth();
    const amountInPaise = Math.round(Number(amount) * 100);

    const res = await fetch(`${RAZORPAY_API_BASE}/orders`, {
        method: 'POST',
        headers: {
            'Authorization': auth.authHeader,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            amount: amountInPaise,
            currency: 'INR',
            receipt: receipt || `rcpt_${Date.now()}`,
            notes
        })
    });

    if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.description || 'Failed to initialize payment order');
    }

    const data = await res.json();
    return {
        orderId: data.id,
        amount: data.amount,
        currency: data.currency,
        keyId: auth.keyId
    };
}

/**
 * Creates an official Razorpay Payment Link for remote parent payment.
 */
export async function createRazorpayPaymentLink({
    amount, // in Rupees (e.g. 199)
    description,
    userName,
    userEmail,
    userPhone,
    orderId,
    dbOrderId
}) {
    const auth = await getRazorpayAuth();
    const amountInPaise = Math.round(Number(amount) * 100);

    const res = await fetch(`${RAZORPAY_API_BASE}/payment_links`, {
        method: 'POST',
        headers: {
            'Authorization': auth.authHeader,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            amount: amountInPaise,
            currency: 'INR',
            accept_partial: false,
            description: description || 'Mahesh IES Academy Course Fee',
            customer: {
                name: userName || 'Student Aspirant',
                email: userEmail || 'student@maheshiesacademy.com',
                contact: userPhone || ''
            },
            notify: {
                sms: false,
                email: false
            },
            reminder_enable: false,
            notes: {
                source: 'mobile_parent_pay',
                order_id: orderId || '',
                db_order_id: String(dbOrderId || '')
            }
        })
    });

    if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.description || 'Failed to generate Razorpay Payment Link');
    }

    const data = await res.json();
    const shareMessage = `🎯 *Mahesh IES Academy — Student Fee Payment*\n\nHi Dad / Mom, please complete my course fee of *₹${amount}* using this official secure link:\n\n👉 ${data.short_url}\n\n(You can pay directly via Google Pay, PhonePe, Paytm, or Debit Card)`;

    return {
        paymentLinkId: data.id,
        shortUrl: data.short_url,
        amount: Number(amount),
        shareMessage,
        whatsappUrl: `https://api.whatsapp.com/send?text=${encodeURIComponent(shareMessage)}`
    };
}

/**
 * Checks the real-time status of a Razorpay Payment Link.
 * Returns { isPaid: true/false, paymentId: '...', orderId: '...' }
 */
export async function checkPaymentLinkStatus(paymentLinkId) {
    if (!paymentLinkId) return { isPaid: false };
    const auth = await getRazorpayAuth();

    const res = await fetch(`${RAZORPAY_API_BASE}/payment_links/${paymentLinkId}`, {
        method: 'GET',
        headers: {
            'Authorization': auth.authHeader
        }
    });

    if (!res.ok) return { isPaid: false };
    const data = await res.json();

    if (data.status === 'paid') {
        const firstPayment = (data.payments && data.payments.length > 0) ? data.payments[0] : null;
        return {
            isPaid: true,
            paymentId: firstPayment?.payment_id || `plink_pay_${data.id}`,
            orderId: data.order_id || `plink_order_${data.id}`
        };
    }

    return { isPaid: false, status: data.status };
}
