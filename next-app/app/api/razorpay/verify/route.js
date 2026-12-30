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
        const bodyUserName = body.userName || '';
        const bodyUserPhone = body.userPhone || '';

        let autoLoginToken = null;
        let isNewAccount = false;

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
                // Auto-close any older pending attempts for the same student + product so they don't show as abandoned leads
                try {
                    const completedProductIds = [...new Set(updatedOrders.map((o) => o.product_id).filter(Boolean))];
                    const completedIds = updatedOrders.map((o) => o.id);
                    if (completedProductIds.length > 0 && (userEmail || updatedOrders[0].member_id)) {
                        let supersedeQ = supabaseAdmin
                            .from('orders')
                            .update({
                                status: 'cancelled',
                                recovery_sent: true,
                                payment_notes: `Superseded by completed order #${completedIds[0]}`,
                            })
                            .eq('status', 'pending')
                            .in('product_id', completedProductIds)
                            .not('id', 'in', `(${completedIds.join(',')})`);
                        if (userEmail) supersedeQ = supersedeQ.ilike('user_email', userEmail);
                        else supersedeQ = supersedeQ.eq('member_id', updatedOrders[0].member_id);
                        await supersedeQ;
                    }
                } catch (supErr) {
                    console.warn('Non-fatal supersede pending error:', supErr?.message);
                }
                let guestMeta = {};
                try {
                    if (updatedOrders[0].payment_notes) {
                        guestMeta = JSON.parse(updatedOrders[0].payment_notes);
                    }
                } catch (_) {}
                const guestName = (bodyUserName || guestMeta.guest_name || userEmail?.split('@')[0] || 'Student').trim();
                const guestPhone = (bodyUserPhone || guestMeta.guest_phone || '').trim();

                // Get member (using email from the first order)
                let { data: member } = await supabaseAdmin
                    .from('members')
                    .select('*')
                    .ilike('email', userEmail)
                    .maybeSingle();

                // Auto-create member & auth user for guest checkout
                if (!member && userEmail) {
                    try {
                        const cleanEmail = userEmail.trim().toLowerCase();
                        const tempPassword = crypto.randomBytes(12).toString('base64url');
                        let authUserId = null;

                        const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
                            email: cleanEmail,
                            password: tempPassword,
                            email_confirm: true,
                            user_metadata: {
                                full_name: guestName,
                                phone_number: guestPhone
                            }
                        });

                        if (!authErr && authData?.user) {
                            authUserId = authData.user.id;
                        }

                        const nameParts = guestName.split(/\s+/);
                        const firstName = nameParts[0] || guestName;
                        const lastName = nameParts.slice(1).join(' ') || '';

                        // Supabase auth trigger may auto-create the members row right after createUser()
                        let { data: triggeredMember } = await supabaseAdmin
                            .from('members')
                            .select('*')
                            .ilike('email', cleanEmail)
                            .maybeSingle();

                        if (triggeredMember) {
                            const { data: updatedMember } = await supabaseAdmin
                                .from('members')
                                .update({
                                    display_name: guestName,
                                    first_name: firstName,
                                    last_name: lastName,
                                    phone_number: guestPhone || triggeredMember.phone_number || null,
                                    auth_user_id: triggeredMember.auth_user_id || authUserId,
                                    status: 'active',
                                    is_active: true
                                })
                                .eq('id', triggeredMember.id)
                                .select('*')
                                .single();
                            member = updatedMember || triggeredMember;
                            isNewAccount = true;
                        } else {
                            const { data: newMember, error: memberErr } = await supabaseAdmin
                                .from('members')
                                .insert({
                                    email: cleanEmail,
                                    display_name: guestName,
                                    first_name: firstName,
                                    last_name: lastName,
                                    phone_number: guestPhone || null,
                                    username: `${cleanEmail.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '')}_${Math.floor(1000 + Math.random() * 9000)}`,
                                    role: 'student',
                                    status: 'active',
                                    is_active: true,
                                    institute_id: updatedOrders[0]?.institute_id || 10,
                                    auth_user_id: authUserId
                                })
                                .select('*')
                                .single();

                            if (!memberErr && newMember) {
                                member = newMember;
                                isNewAccount = true;
                            } else if (memberErr) {
                                console.error('Guest member creation failed, retrying lookup:', memberErr);
                                const { data: fallbackMember } = await supabaseAdmin
                                    .from('members')
                                    .select('*')
                                    .ilike('email', cleanEmail)
                                    .maybeSingle();
                                if (fallbackMember) {
                                    member = fallbackMember;
                                    isNewAccount = true;
                                }
                            }
                        }

                        if (member) {
                            await supabaseAdmin
                                .from('orders')
                                .update({ member_id: member.id, user_id: member.id })
                                .eq('razorpay_order_id', orderId);

                            // Generate one-time magiclink token for instant browser sign-in
                            const { data: linkData } = await supabaseAdmin.auth.admin.generateLink({
                                type: 'magiclink',
                                email: cleanEmail
                            });
                            autoLoginToken = linkData?.properties?.hashed_token || null;
                        }
                    } catch (guestErr) {
                        console.error('Guest account auto-provisioning failed:', guestErr);
                    }
                }

                const productNames = updatedOrders.map(o => o.products?.title || 'Course').join(', ');
                const totalAmount = updatedOrders.reduce((sum, o) => sum + parseFloat(o.amount || o.total_amount || 0), 0);
                const memberName = member
                    ? ([member.first_name, member.last_name].filter(Boolean).join(' ') || member.display_name || member.username || 'Student')
                    : guestName;
                const studentEmail = member?.email || userEmail || 'N/A';
                const studentPhone = member?.phone_number || guestPhone || '';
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
            verified: isValid,
            autoLoginToken,
            isNewAccount
        });

    } catch (error) {
        console.error('Payment verification error:', error);
        return NextResponse.json(
            { success: false, error: error.message },
            { status: 500 }
        );
    }
}
