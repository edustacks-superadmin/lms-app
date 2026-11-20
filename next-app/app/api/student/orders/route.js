import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

async function resolveMember(request) {
    const { searchParams } = new URL(request.url);
    const mParam = searchParams.get('memberId');
    if (mParam) {
        const id = parseInt(mParam, 10);
        if (!isNaN(id) && id > 0) {
            const member = await prisma.members.findUnique({
                where: { id },
                select: { id: true, email: true, first_name: true }
            });
            if (member) return member;
        }
    }

    const email = searchParams.get('email');
    if (email) {
        const member = await prisma.members.findFirst({
            where: { email: { equals: email.trim(), mode: 'insensitive' } },
            select: { id: true, email: true, first_name: true }
        });
        if (member) return member;
    }

    const authId = searchParams.get('userId');
    if (authId) {
        const member = await prisma.members.findFirst({
            where: { auth_user_id: authId },
            select: { id: true, email: true, first_name: true }
        });
        if (member) return member;
    }

    // Try server Supabase session cookies
    try {
        const { createClient } = await import('@/lib/supabase-server');
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (user?.email) {
            const member = await prisma.members.findFirst({
                where: { email: { equals: user.email.trim(), mode: 'insensitive' } },
                select: { id: true, email: true, first_name: true }
            });
            if (member) return member;
        }
    } catch (_) {}

    return null;
}

export async function GET(request) {
    try {
        const member = await resolveMember(request);
        if (!member) {
            return NextResponse.json({ error: 'Valid member identifier required' }, { status: 400 });
        }

        const orders = await prisma.orders.findMany({
            where: {
                status: { not: 'cancelled' },
                OR: [
                    { member_id: member.id },
                    { user_id: member.id },
                    ...(member.email ? [{ user_email: { equals: member.email, mode: 'insensitive' } }] : [])
                ]
            },
            include: {
                products: {
                    select: {
                        id: true,
                        title: true,
                        image: true,
                        slug: true,
                        validity: true,
                        validity_type: true,
                        price: true,
                        strikethrough_price: true
                    }
                }
            },
            orderBy: { created_at: 'desc' }
        });

        // Enrich orders with linked course info & enrollment expiry
        const productIds = Array.from(new Set(orders.map(o => o.product_id).filter(Boolean)));
        
        let linkedCoursesByProduct = {};
        if (productIds.length > 0) {
            for (const pid of productIds) {
                const courses = await prisma.courses.findMany({
                    where: { allowed_products: { has: pid } },
                    select: { id: true, title: true }
                });
                linkedCoursesByProduct[pid] = courses;
            }
        }

        // Fetch member enrollments to attach actual expiration
        const enrollments = await prisma.enrollments.findMany({
            where: { member_id: member.id },
            select: { course_id: true, expires_at: true, progress: true, status: true }
        });
        const enrollmentMap = new Map();
        enrollments.forEach(e => enrollmentMap.set(e.course_id, e));

        const enrichedOrders = orders.map(order => {
            const linkedCourses = (order.product_id && linkedCoursesByProduct[order.product_id]) || [];
            const coursesWithEnrollment = linkedCourses.map(c => {
                const enr = enrollmentMap.get(c.id);
                return {
                    id: c.id,
                    title: c.title,
                    status: enr?.status || 'active',
                    progress: enr?.progress || 0,
                    expires_at: enr?.expires_at || null
                };
            });

            const prodPrice = Number(order.products?.price) || Number(order.products?.strikethrough_price) || 0;
            const origPrice = order.original_price ? Number(order.original_price) : prodPrice;
            const isWallet = (order.payment_method || '').toLowerCase().includes('wallet');
            let effectiveAmt = order.amount ? Number(order.amount) : 0;
            if (effectiveAmt === 0 && isWallet && origPrice > 0) {
                effectiveAmt = origPrice;
            }

            return {
                id: order.id,
                order_number: `MAHESH${order.id}`,
                product_id: order.product_id,
                product_title: order.products?.title || (order.product_id ? `Product #${order.product_id}` : 'Course / Test Series'),
                product_image: order.products?.image || null,
                product_slug: order.products?.slug || null,
                validity: order.products?.validity || null,
                validity_type: order.products?.validity_type || null,
                amount: effectiveAmt,
                raw_amount: order.amount ? Number(order.amount) : 0,
                original_price: origPrice,
                is_wallet: isWallet,
                discount_amount: order.discount_amount ? Number(order.discount_amount) : 0,
                status: order.status || 'pending',
                payment_method: order.payment_method || 'Online',
                payment_notes: order.payment_notes || null,
                razorpay_payment_id: order.razorpay_payment_id || null,
                created_at: order.created_at,
                payment_verified_at: order.payment_verified_at,
                courses: coursesWithEnrollment,
                products: order.products ? {
                    id: order.products.id,
                    title: order.products.title,
                    image: order.products.image,
                    slug: order.products.slug,
                    validity: order.products.validity,
                    validity_type: order.products.validity_type,
                    price: order.products.price,
                    strikethrough_price: order.products.strikethrough_price,
                    linked_courses: coursesWithEnrollment
                } : null
            };
        });

        return NextResponse.json({
            success: true,
            member: {
                id: member.id,
                name: member.first_name,
                email: member.email
            },
            orders: enrichedOrders
        });
    } catch (error) {
        console.error('Error fetching student orders:', error);
        return NextResponse.json({ error: error.message || 'Failed to fetch orders' }, { status: 500 });
    }
}

export async function DELETE(request) {
    try {
        const member = await resolveMember(request);
        if (!member) {
            return NextResponse.json({ error: 'Valid member identifier required' }, { status: 400 });
        }
        const { searchParams } = new URL(request.url);
        const orderId = parseInt(searchParams.get('orderId'), 10);
        if (isNaN(orderId) || orderId <= 0) {
            return NextResponse.json({ error: 'Valid orderId is required' }, { status: 400 });
        }

        // Only allow dismissing pending orders owned by the student
        const order = await prisma.orders.findFirst({
            where: {
                id: orderId,
                status: 'pending',
                OR: [
                    { member_id: member.id },
                    { user_id: member.id },
                    ...(member.email ? [{ user_email: { equals: member.email, mode: 'insensitive' } }] : [])
                ]
            }
        });

        if (!order) {
            return NextResponse.json({ error: 'Pending order not found or already processed' }, { status: 404 });
        }

        await prisma.orders.update({
            where: { id: orderId },
            data: { status: 'cancelled' }
        });

        return NextResponse.json({ success: true, message: 'Order dismissed' });
    } catch (error) {
        console.error('Error dismissing order:', error);
        return NextResponse.json({ error: error.message || 'Failed to dismiss order' }, { status: 500 });
    }
}
