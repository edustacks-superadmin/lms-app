import { NextResponse } from 'next/server';
import crypto from 'crypto';
import Razorpay from 'razorpay';
import prisma from '@/lib/prisma';
import { supabaseAdmin } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function fulfillRazorpayOrders({ orders, paymentId, razorpayOrderId, secret }) {
    const signature = crypto
        .createHmac('sha256', secret)
        .update(`${razorpayOrderId}|${paymentId}`)
        .digest('hex');

    const orderIds = orders.map((o) => o.id);
    const { data: updatedOrders, error: updateError } = await supabaseAdmin
        .from('orders')
        .update({
            status: 'completed',
            razorpay_payment_id: paymentId,
            razorpay_signature: signature,
            payment_verified_at: new Date().toISOString(),
        })
        .in('id', orderIds)
        .select('*, products(*)');

    if (updateError) throw updateError;
    if (!updatedOrders || updatedOrders.length === 0) return [];

    const userEmail = updatedOrders[0].user_email;
    let member = null;
    if (updatedOrders[0].member_id) {
        const { data: byId } = await supabaseAdmin
            .from('members')
            .select('*')
            .eq('id', updatedOrders[0].member_id)
            .maybeSingle();
        member = byId;
    }
    if (!member && userEmail) {
        const { data: byEmail } = await supabaseAdmin
            .from('members')
            .select('*')
            .ilike('email', userEmail)
            .maybeSingle();
        member = byEmail;
    }

    if (member) {
        for (const order of updatedOrders) {
            const { data: linkedCourses } = await supabaseAdmin
                .from('courses')
                .select('id')
                .contains('allowed_products', [order.product_id]);

            const { data: product } = await supabaseAdmin
                .from('products')
                .select('validity_type, validity')
                .eq('id', order.product_id)
                .maybeSingle();

            let expiresAt = null;
            if (product?.validity_type === 'Fixed (calendar date)' && product.validity) {
                expiresAt = new Date(`${product.validity}T23:59:59.999Z`).toISOString();
            } else if (product?.validity_type === 'Relative (in days)' && product.validity) {
                const days = parseInt(product.validity, 10);
                if (!isNaN(days) && days > 0) {
                    expiresAt = new Date(Date.now() + days * 86400000).toISOString();
                }
            }

            for (const course of linkedCourses || []) {
                const { data: existing } = await supabaseAdmin
                    .from('enrollments')
                    .select('id, cycle_number')
                    .eq('member_id', member.id)
                    .eq('course_id', course.id)
                    .maybeSingle();

                if (!existing) {
                    await supabaseAdmin.from('enrollments').insert({
                        member_id: member.id,
                        course_id: course.id,
                        status: 'active',
                        progress: 0,
                        enrolled_at: new Date().toISOString(),
                        expires_at: expiresAt,
                        cycle_number: 1,
                    });
                } else {
                    await supabaseAdmin
                        .from('enrollments')
                        .update({
                            status: 'active',
                            enrolled_at: new Date().toISOString(),
                            expires_at: expiresAt,
                            cycle_number: (existing.cycle_number || 1) + 1,
                        })
                        .eq('id', existing.id);
                }
            }
        }
    }

    return updatedOrders;
}

export async function POST(request) {
    try {
        const body = await request.json().catch(() => ({}));
        const instituteId = Number(body?.instituteId) || 10;
        const paymentIdInput = String(body?.paymentId || '').trim();

        const instituteSettings = await prisma.institute_settings.findUnique({
            where: { id: instituteId },
            select: { razorpay_key_id: true, razorpay_key_secret: true },
        });

        if (!instituteSettings?.razorpay_key_id || !instituteSettings?.razorpay_key_secret) {
            return NextResponse.json(
                { success: false, error: 'Razorpay credentials not configured for this institute.' },
                { status: 500 }
            );
        }

        const razorpay = new Razorpay({
            key_id: instituteSettings.razorpay_key_id,
            key_secret: instituteSettings.razorpay_key_secret,
        });

        // Mode 1: Verify & activate a specific Razorpay Payment ID (e.g., pay_U9r8evp6SsTErj)
        if (paymentIdInput) {
            const payment = await razorpay.payments.fetch(paymentIdInput);
            if (!payment) {
                return NextResponse.json({ success: false, error: 'Payment not found in Razorpay.' }, { status: 404 });
            }
            if (payment.status !== 'captured' && payment.status !== 'authorized') {
                return NextResponse.json({
                    success: false,
                    error: `Payment status in Razorpay is "${payment.status}" (not captured).`,
                }, { status: 400 });
            }

            const rzpOrderId = payment.order_id;
            let matchedOrders = [];

            if (rzpOrderId) {
                const { data } = await supabaseAdmin
                    .from('orders')
                    .select('*')
                    .eq('razorpay_order_id', rzpOrderId);
                matchedOrders = data || [];
            }

            // Fallback: match by email + pending status + amount if razorpay_order_id wasn't linked
            if (matchedOrders.length === 0 && payment.email) {
                const amtRupees = Math.round(Number(payment.amount || 0) / 100);
                const { data } = await supabaseAdmin
                    .from('orders')
                    .select('*')
                    .ilike('user_email', payment.email)
                    .eq('status', 'pending')
                    .eq('amount', amtRupees)
                    .order('created_at', { ascending: false })
                    .limit(1);
                matchedOrders = data || [];
            }

            if (matchedOrders.length === 0) {
                return NextResponse.json({
                    success: false,
                    error: `Payment ${payment.id} (${payment.email || 'no email'}, ₹${Number(payment.amount) / 100}) is captured in Razorpay, but no matching order was found in the database.`,
                }, { status: 404 });
            }

            const pendingOnly = matchedOrders.filter((o) => o.status !== 'completed');
            if (pendingOnly.length === 0) {
                return NextResponse.json({
                    success: true,
                    alreadyCompleted: true,
                    activatedCount: 0,
                    message: `Order #${matchedOrders[0].id} (${matchedOrders[0].user_email}) is already completed.`,
                });
            }

            const updated = await fulfillRazorpayOrders({
                orders: pendingOnly,
                paymentId: payment.id,
                razorpayOrderId: rzpOrderId || pendingOnly[0].razorpay_order_id || payment.id,
                secret: instituteSettings.razorpay_key_secret,
            });

            return NextResponse.json({
                success: true,
                activatedCount: updated.length,
                activatedOrders: updated.map((o) => ({
                    id: o.id,
                    email: o.user_email,
                    amount: o.amount,
                    product: o.products?.title || 'Course',
                })),
                message: `Activated ${updated.length} order(s) for ${updated[0]?.user_email || payment.email}.`,
            });
        }

        // Mode 2: Scan all pending Razorpay orders from the last 14 days
        const cutoff = new Date(Date.now() - 14 * 86400000).toISOString();
        const { data: pendingOrders, error: pendingErr } = await supabaseAdmin
            .from('orders')
            .select('*')
            .eq('institute_id', instituteId)
            .eq('status', 'pending')
            .eq('payment_method', 'razorpay')
            .not('razorpay_order_id', 'is', null)
            .gte('created_at', cutoff)
            .order('created_at', { ascending: false })
            .limit(50);

        if (pendingErr) throw pendingErr;

        // Group pending orders by razorpay_order_id
        const byRzpOrder = new Map();
        for (const o of pendingOrders || []) {
            if (!byRzpOrder.has(o.razorpay_order_id)) {
                byRzpOrder.set(o.razorpay_order_id, []);
            }
            byRzpOrder.get(o.razorpay_order_id).push(o);
        }

        const activatedOrders = [];
        for (const [rzpOrderId, group] of byRzpOrder.entries()) {
            try {
                const payments = await razorpay.orders.fetchPayments(rzpOrderId);
                const captured = (payments?.items || []).find(
                    (p) => p.status === 'captured' || p.status === 'authorized'
                );
                if (!captured) continue;

                const updated = await fulfillRazorpayOrders({
                    orders: group,
                    paymentId: captured.id,
                    razorpayOrderId: rzpOrderId,
                    secret: instituteSettings.razorpay_key_secret,
                });
                activatedOrders.push(...updated);
            } catch (err) {
                console.warn(`Reconcile check skipped for ${rzpOrderId}:`, err?.message);
            }
        }

        return NextResponse.json({
            success: true,
            checkedCount: byRzpOrder.size,
            activatedCount: activatedOrders.length,
            activatedOrders: activatedOrders.map((o) => ({
                id: o.id,
                email: o.user_email,
                amount: o.amount,
                product: o.products?.title || 'Course',
            })),
            message:
                activatedOrders.length > 0
                    ? `Checked ${byRzpOrder.size} pending Razorpay order(s) and activated ${activatedOrders.length} captured order(s)!`
                    : `Checked ${byRzpOrder.size} pending Razorpay order(s). No missing captured payments found.`,
        });
    } catch (error) {
        console.error('Razorpay reconcile error:', error);
        return NextResponse.json(
            { success: false, error: error?.message || 'Failed to reconcile Razorpay payments.' },
            { status: 500 }
        );
    }
}
