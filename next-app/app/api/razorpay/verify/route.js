import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { supabaseAdmin } from '../../../../lib/supabase';
import { sendEmail } from '@/lib/emailHelper';
import { sendWhatsAppMessage, getActiveWhatsAppTemplate, renderWhatsAppTemplate } from '@/lib/whatsapp';

export const runtime = 'nodejs';

export async function POST(request) {
    try {
        const body = await request.json();
        const orderId = body.orderId || body.razorpay_order_id || body.order_id;
        const paymentId = body.paymentId || body.razorpay_payment_id || body.payment_id;
        const signature = body.signature || body.razorpay_signature;
        const dbOrderId = body.dbOrderId || body.order_id;

        if (!orderId || !paymentId || !signature) {
            return NextResponse.json(
                { success: false, error: 'Missing required payment details' },
                { status: 400 }
            );
        }

        // Use Prisma for easier data fetching
        const { default: prisma } = await import('../../../../lib/prisma');
        const { supabaseAdmin } = await import('../../../../lib/supabase');

        // Get Razorpay secret from database
        const instituteSettings = await prisma.institute_settings.findUnique({
            where: { id: 10 },
            select: { razorpay_key_secret: true }
        });

        if (!instituteSettings?.razorpay_key_secret) {
            return NextResponse.json(
                { success: false, error: 'Razorpay configuration not found' },
                { status: 500 }
            );
        }

        // Verify signature
        const text = orderId + '|' + paymentId;
        const generatedSignature = crypto
            .createHmac('sha256', instituteSettings.razorpay_key_secret)
            .update(text)
            .digest('hex');

        const isValid = generatedSignature === signature;

        if (isValid) {
            // Update ALL orders associated with this Razorpay Order ID
            const { data: updatedOrders, error: updateError } = await supabaseAdmin
                .from('orders')
                .update({
                    status: 'completed',
                    razorpay_payment_id: paymentId,
                    razorpay_signature: signature,
                    payment_verified_at: new Date().toISOString()
                })
                .eq('razorpay_order_id', orderId)
                .select('*, products(*)');

            if (updateError) {
                console.error('Error updating orders:', updateError);
            }

            if (updatedOrders && updatedOrders.length > 0) {
                const userEmail = updatedOrders[0].user_email;
                // Get member (using email from the first order)
                const { data: member } = await supabaseAdmin
                    .from('members')
                    .select('*')
                    .ilike('email', userEmail)
                    .maybeSingle();

                const productNames = updatedOrders.map(o => o.products?.title || 'Course').join(', ');
                const totalAmount = updatedOrders.reduce((sum, o) => sum + parseFloat(o.amount || o.total_amount || 0), 0);
                const memberName = member
                    ? ([member.first_name, member.last_name].filter(Boolean).join(' ') || member.display_name || member.username || 'Student')
                    : (updatedOrders[0]?.billing_name || updatedOrders[0]?.name || userEmail?.split('@')[0] || 'Student');
                const studentEmail = member?.email || userEmail || 'N/A';
                const studentPhone = member?.phone_number || updatedOrders[0]?.phone || updatedOrders[0]?.billing_phone || '';
                const displayOrderId = updatedOrders[0]?.id || orderId;

                if (member) {
                    // Trigger referral reward check if referee makes qualifying purchase
                    try {
                        const { rewardReferralOnPurchase } = await import('@/lib/server/referralService');
                        const totalSpent = updatedOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
                        await rewardReferralOnPurchase({
                            refereeMemberId: member.id,
                            orderId: orderId,
                            orderAmount: totalSpent
                        });
                    } catch (refErr) {
                        console.error('Referral reward trigger failed:', refErr);
                    }

                    // Process each order for enrollment
                    const enrollmentPromises = updatedOrders.map(async (order) => {
                        // Find courses linked to this product
                        const { data: linkedCourses } = await supabaseAdmin
                            .from('courses')
                            .select('id')
                            .contains('allowed_products', [order.product_id]);

                        // Fetch product validity details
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

                        if (linkedCourses && linkedCourses.length > 0) {
                            for (const course of linkedCourses) {
                                const { data: existing } = await supabaseAdmin
                                    .from('enrollments')
                                    .select('id, cycle_number')
                                    .eq('member_id', member.id)
                                    .eq('course_id', course.id)
                                    .maybeSingle();

                                if (!existing) {
                                    const { error: enrollError } = await supabaseAdmin
                                        .from('enrollments')
                                        .insert({
                                            member_id: member.id,
                                            course_id: course.id,
                                            status: 'active',
                                            progress: 0,
                                            enrolled_at: new Date().toISOString(),
                                            expires_at: expiresAt,
                                            cycle_number: 1
                                        });

                                    if (enrollError && enrollError.code !== '23505') {
                                        console.error(`Enrollment error for product ${order.product_id}:`, enrollError);
                                    }
                                } else {
                                    // Repurchase renewal
                                    await supabaseAdmin
                                        .from('enrollments')
                                        .update({
                                            status: 'active',
                                            enrolled_at: new Date().toISOString(),
                                            expires_at: expiresAt,
                                            cycle_number: (existing.cycle_number || 1) + 1
                                        })
                                        .eq('id', existing.id);
                                }
                            }
                        }
                    });

                    await Promise.all(enrollmentPromises);

                    // --- Send Order Confirmation Email ---
                    try {
                        await sendEmail({
                            to: member.email,
                            instituteId: updatedOrders[0]?.institute_id || 10,
                            templateName: 'Order Confirmation',
                            variables: {
                                '{{student_name}}': memberName,
                                '{{order_id}}': orderId,
                                '{{order_amount}}': totalAmount.toFixed(2),
                                '{{course_name}}': productNames,
                                '{{purchase_date}}': new Date().toLocaleDateString(),
                            },
                            subject: `Order Confirmation - ${orderId}`,
                            html: `<p>Thank you for your purchase of: <strong>${productNames}</strong>.</p><p>Total Paid: ₹${totalAmount.toFixed(2)}</p>`
                        });
                    } catch (emailErr) {
                        console.error('Email notification failed:', emailErr);
                    }

                    // --- Send Order Confirmation WhatsApp (Dynamic Template) ---
                    try {
                        const tplConfig = await getActiveWhatsAppTemplate('order_confirmation');
                        if (tplConfig?.enabled !== false && studentPhone) {
                            const waMessage = renderWhatsAppTemplate(tplConfig.template, {
                                student_name: memberName,
                                product_name: productNames,
                                order_id: orderId,
                                amount: totalAmount.toFixed(2),
                                dashboard_url: `${process.env.NEXT_PUBLIC_APP_URL || 'https://maheshiesacademy.edustacks.co.in'}/student/dashboard`
                            });
                            await sendWhatsAppMessage({
                                to: studentPhone,
                                message: waMessage
                            });
                        }
                    } catch (waErr) {
                        console.error('WhatsApp notification failed:', waErr);
                    }
                }

                // --- Send Admin Telegram Order Alert ---
                try {
                    const { notifyTelegramNewOrder } = await import('@/lib/telegram-admin');
                    await notifyTelegramNewOrder({
                        orderId: displayOrderId,
                        amount: totalAmount,
                        productName: productNames,
                        userEmail: studentEmail,
                        userName: memberName,
                        userPhone: studentPhone,
                        paymentMethod: 'Razorpay',
                        instituteId: updatedOrders[0]?.institute_id || 10
                    });
                } catch (tgErr) {
                    console.error('Telegram admin order alert failed:', tgErr);
                }
            }
        }

        return NextResponse.json({
            success: true,
            verified: isValid
        });

    } catch (error) {
        console.error('Payment verification error:', error);
        return NextResponse.json(
            { success: false, error: error.message },
            { status: 500 }
        );
    }
}
