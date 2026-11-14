'use server';

import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { sendWhatsAppMessage, getActiveWhatsAppTemplate, renderWhatsAppTemplate, DEFAULT_WHATSAPP_TEMPLATES } from '@/lib/whatsapp';
import { sendEmail } from '@/lib/emailHelper';

/**
 * Real-time member search for cash payment recording
 */
export async function searchMembersForPayment({ search, instituteId = 10 }) {
    try {
        if (!search || search.trim().length < 2) {
            return { success: true, data: [] };
        }

        const term = search.trim();
        const targetInstituteId = instituteId ? BigInt(instituteId) : BigInt(10);

        const members = await prisma.members.findMany({
            where: {
                institute_id: targetInstituteId,
                OR: [
                    { email: { contains: term, mode: 'insensitive' } },
                    { display_name: { contains: term, mode: 'insensitive' } },
                    { first_name: { contains: term, mode: 'insensitive' } },
                    { last_name: { contains: term, mode: 'insensitive' } },
                    { phone_number: { contains: term, mode: 'insensitive' } },
                    { username: { contains: term, mode: 'insensitive' } }
                ]
            },
            select: {
                id: true,
                email: true,
                phone_number: true,
                first_name: true,
                last_name: true,
                display_name: true,
                username: true,
                auth_user_id: true
            },
            take: 15
        });

        const formatted = members.map(m => {
            const fullName = `${m.first_name || ''} ${m.last_name || ''}`.trim();
            const displayName = m.display_name || fullName || m.username || m.email || 'No Name';
            return {
                id: m.id,
                email: m.email || '',
                phone: m.phone_number || '',
                displayName: displayName,
                auth_user_id: m.auth_user_id || null
            };
        });

        return { success: true, data: formatted };
    } catch (error) {
        console.error('Error searching members for payment:', error);
        return { success: false, error: error.message, data: [] };
    }
}

export async function recordCashPayment(data) {
    try {
        const {
            productId,
            memberId,
            amount,
            notes,
            productName,
            userEmail,
            userId, // Auth user ID or integer member ID
            instituteId = 10 // Default to 10 as per schema defaults
        } = data;

        const pId = parseInt(productId);
        const mId = parseInt(memberId);
        const instId = BigInt(instituteId || 10);

        // 1. Create order record
        const order = await prisma.orders.create({
            data: {
                product_id: pId,
                member_id: mId,
                amount: parseFloat(amount),
                status: 'completed', // Standardized status
                payment_method: 'cash',
                payment_verified_at: new Date(),
                user_id: userId && !isNaN(parseInt(userId)) ? parseInt(userId) : mId,
                user_email: userEmail,
                payment_notes: notes,
                institute_id: instId
            }
        });

        // 2. Automatically enroll member in courses linked to this product
        try {
            const linkedCourses = await prisma.courses.findMany({
                where: {
                    allowed_products: {
                        has: pId
                    }
                },
                select: { id: true }
            });

            for (const course of linkedCourses) {
                const existingEnrollment = await prisma.enrollments.findFirst({
                    where: {
                        member_id: mId,
                        course_id: course.id
                    }
                });

                if (!existingEnrollment) {
                    await prisma.enrollments.create({
                        data: {
                            member_id: mId,
                            course_id: course.id,
                            status: 'active',
                            progress: 0,
                            enrolled_at: new Date(),
                            institute_id: instId
                        }
                    });
                }
            }
        } catch (enrollErr) {
            console.error('Non-critical error enrolling member in linked courses:', enrollErr);
        }

        // 3. Send WhatsApp & Email Order Confirmation
        try {
            const member = await prisma.members.findUnique({
                where: { id: mId },
                select: { id: true, phone_number: true, display_name: true, first_name: true, last_name: true, email: true }
            });

            const studentPhone = member?.phone_number;
            const memberName = member?.display_name || [member?.first_name, member?.last_name].filter(Boolean).join(' ') || 'Student';
            const productTitle = productName || `Package #${productId}`;
            const formattedAmount = parseFloat(amount).toFixed(2);
            const orderIdStr = `MAHESH${order.id}`;

            if (studentPhone) {
                const tplConfig = await getActiveWhatsAppTemplate('order_confirmation');
                const tplText = tplConfig?.template || DEFAULT_WHATSAPP_TEMPLATES.order_confirmation.template;

                if (tplConfig?.enabled !== false) {
                    const waMessage = renderWhatsAppTemplate(tplText, {
                        student_name: memberName,
                        product_name: productTitle,
                        order_id: orderIdStr,
                        amount: formattedAmount,
                        dashboard_url: `${process.env.NEXT_PUBLIC_APP_URL || 'https://maheshiesacademy.edustacks.co.in'}/student/dashboard`
                    });

                    await sendWhatsAppMessage({
                        to: studentPhone,
                        message: waMessage
                    });
                }
            }

            if (member?.email) {
                try {
                    await sendEmail({
                        to: member.email,
                        instituteId: Number(instId),
                        templateName: 'Order Confirmation',
                        variables: {
                            '{{student_name}}': memberName,
                            '{{order_id}}': orderIdStr,
                            '{{order_amount}}': formattedAmount,
                            '{{course_name}}': productTitle,
                            '{{purchase_date}}': new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }),
                        },
                        subject: `Order Confirmation - ${orderIdStr}`,
                        html: `<p>Dear ${memberName},</p><p>Thank you for your purchase of: <strong>${productTitle}</strong>.</p><p>Total Paid: ₹${formattedAmount} (Cash Payment)</p><p>Your course access is now active!</p>`
                    });
                } catch (emailErr) {
                    console.error('Email notification error for cash order:', emailErr);
                }
            }

            // 4. Send Admin Telegram Order Alert
            try {
                const { notifyTelegramNewOrder } = await import('@/lib/telegram-admin');
                await notifyTelegramNewOrder({
                    orderId: order.id,
                    amount: parseFloat(amount),
                    productName: productTitle,
                    userEmail: member?.email || userEmail,
                    userName: memberName,
                    userPhone: studentPhone || '',
                    paymentMethod: 'Cash Admission',
                    instituteId: Number(instId)
                });
            } catch (tgErr) {
                console.error('Telegram alert for cash order failed:', tgErr);
            }
        } catch (notifErr) {
            console.error('Notification error for cash order:', notifErr);
        }

        revalidatePath(`/admin/store/product/${productId}`);
        revalidatePath(`/store/product/${productId}`);
        revalidatePath('/admin/store');
        revalidatePath('/store');
        revalidatePath('/settings/sales');

        return { success: true, data: { id: order.id } };
    } catch (error) {
        console.error('Error recording cash payment:', error);
        return { success: false, error: error.message };
    }
}
