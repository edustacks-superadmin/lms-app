import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/server/auth';

function formatPersonName(name) {
    if (!name || typeof name !== 'string') return name;
    if (name.includes('@')) return name;
    const trimmed = name.trim();
    if (!trimmed) return name;

    return trimmed
        .split(/\s+/)
        .map(word => {
            if (word.includes('.')) {
                return word
                    .split('.')
                    .map(part => {
                        if (!part) return '';
                        if (part.length === 1) return part.toUpperCase();
                        return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
                    })
                    .join('.');
            }
            if (word.length === 1) return word.toUpperCase();
            if (/^(II|III|IV|VI|VII|VIII)$/i.test(word)) return word.toUpperCase();
            return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
        })
        .join(' ');
}

// GET: Fetch list of all courses for multi-select dropdown
export async function GET(request) {
    try {
        const courses = await prisma.courses.findMany({
            where: {
                OR: [
                    { is_archived: false },
                    { is_archived: null }
                ]
            },
            select: {
                id: true,
                title: true,
                category: true,
                allowed_batches: true,
                allowed_products: true
            },
            orderBy: {
                title: 'asc'
            }
        });

        const formatted = courses.map(c => ({
            id: c.id,
            value: c.id.toString(),
            label: c.title,
            category: c.category || 'General'
        }));

        return NextResponse.json({ courses: formatted });
    } catch (error) {
        console.error('Error fetching courses for CRM:', error);
        return NextResponse.json({ error: 'Failed to fetch courses' }, { status: 500 });
    }
}

// POST: Filter members linked to selected courses via Batches or Products
export async function POST(request) {
    try {
        const auth = await getAuthenticatedUser();
        // Allow in development or if user is admin
        if (!auth.isAdmin && process.env.NODE_ENV !== 'development') {
            return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
        }

        const body = await request.json();
        const courseIds = (body.courseIds || []).map(id => parseInt(id)).filter(id => !isNaN(id));

        if (courseIds.length === 0) {
            return NextResponse.json({ members: [], totalCount: 0 });
        }

        // 1. Fetch courses
        const courses = await prisma.courses.findMany({
            where: { id: { in: courseIds } },
            select: { id: true, title: true, allowed_batches: true, allowed_products: true }
        });

        // 2. Fetch batch_courses junction entries
        const batchCourses = await prisma.batch_courses.findMany({
            where: { course_id: { in: courseIds } },
            select: {
                course_id: true,
                batch_id: true,
                batches: { select: { id: true, name: true } },
                courses: { select: { id: true, title: true } }
            }
        });

        // Map each course to its allowed batch IDs and product IDs for accurate owned vs missing calculation
        const courseBatchMap = new Map();
        const courseProductMap = new Map();

        courses.forEach(c => {
            const batches = new Set(Array.isArray(c.allowed_batches) ? c.allowed_batches : []);
            const products = new Set(Array.isArray(c.allowed_products) ? c.allowed_products : []);
            courseBatchMap.set(c.id, batches);
            courseProductMap.set(c.id, products);
        });

        batchCourses.forEach(bc => {
            if (courseBatchMap.has(bc.course_id)) {
                courseBatchMap.get(bc.course_id).add(bc.batch_id);
            }
        });

        // Combine all linked batch IDs
        let allBatchIds = [];
        courses.forEach(c => {
            if (Array.isArray(c.allowed_batches)) allBatchIds.push(...c.allowed_batches);
        });
        batchCourses.forEach(bc => allBatchIds.push(bc.batch_id));
        allBatchIds = [...new Set(allBatchIds)];

        // Combine all linked product IDs
        let allProductIds = [];
        courses.forEach(c => {
            if (Array.isArray(c.allowed_products)) allProductIds.push(...c.allowed_products);
        });
        allProductIds = [...new Set(allProductIds)];

        // 3. Find direct enrollments for the selected courses
        const directEnrollments = await prisma.enrollments.findMany({
            where: {
                course_id: { in: courseIds },
                status: { in: ['active', 'completed'] }
            },
            select: {
                member_id: true,
                course_id: true,
                courses: { select: { id: true, title: true } }
            }
        });

        // 4. Find batch_members
        const batchMembers = await prisma.batch_members.findMany({
            where: { batch_id: { in: allBatchIds } },
            select: {
                member_id: true,
                batch_id: true,
                batches: { select: { id: true, name: true } }
            }
        });

        // 5. Find active subscriptions for linked batches
        const todayStr = new Date();
        todayStr.setHours(0, 0, 0, 0);
        const subscriptions = await prisma.subscriptions.findMany({
            where: {
                batch_id: { in: allBatchIds },
                status: { not: 'Inactive' },
                OR: [
                    { expires_on: null },
                    { expires_on: { gte: todayStr } }
                ]
            },
            select: {
                member_id: true,
                batch_id: true,
                batches: { select: { id: true, name: true } }
            }
        });

        // 6. Find orders
        const orders = await prisma.orders.findMany({
            where: { product_id: { in: allProductIds } },
            select: {
                member_id: true,
                product_id: true,
                products: { select: { id: true, title: true } }
            }
        });

        // Map member linkages across direct enrollments, batches, subscriptions, and orders
        const memberLinkMap = new Map();
        const memberEnrolledCourseIdsMap = new Map();
        const memberBatchIdsMap = new Map();

        const getOrCreateMemberLink = (memberId) => {
            if (!memberLinkMap.has(memberId)) {
                memberLinkMap.set(memberId, {
                    courses: new Set(),
                    batches: new Set(),
                    products: new Set()
                });
            }
            return memberLinkMap.get(memberId);
        };

        directEnrollments.forEach(e => {
            if (e.member_id) {
                if (!memberEnrolledCourseIdsMap.has(e.member_id)) {
                    memberEnrolledCourseIdsMap.set(e.member_id, new Set());
                }
                memberEnrolledCourseIdsMap.get(e.member_id).add(e.course_id);

                if (e.courses?.title) {
                    getOrCreateMemberLink(e.member_id).courses.add(e.courses.title);
                }
            }
        });

        batchMembers.forEach(bm => {
            if (bm.member_id) {
                if (!memberBatchIdsMap.has(bm.member_id)) {
                    memberBatchIdsMap.set(bm.member_id, new Set());
                }
                memberBatchIdsMap.get(bm.member_id).add(bm.batch_id);

                if (bm.batches?.name) {
                    getOrCreateMemberLink(bm.member_id).batches.add(bm.batches.name);
                }
            }
        });

        subscriptions.forEach(s => {
            if (s.member_id) {
                if (s.batch_id) {
                    if (!memberBatchIdsMap.has(s.member_id)) {
                        memberBatchIdsMap.set(s.member_id, new Set());
                    }
                    memberBatchIdsMap.get(s.member_id).add(s.batch_id);
                }

                if (s.batches?.name) {
                    getOrCreateMemberLink(s.member_id).batches.add(s.batches.name);
                }
            }
        });

        orders.forEach(o => {
            if (o.member_id && o.products?.title) {
                getOrCreateMemberLink(o.member_id).products.add(o.products.title);
            }
        });

        const uniqueMemberIds = Array.from(memberLinkMap.keys());

        if (uniqueMemberIds.length === 0) {
            return NextResponse.json({ members: [], totalCount: 0 });
        }

        // 5. Fetch Member Details
        const membersData = await prisma.members.findMany({
            where: { id: { in: uniqueMemberIds } },
            select: {
                id: true,
                first_name: true,
                last_name: true,
                display_name: true,
                phone_number: true,
                email: true,
                created_at: true,
                is_active: true
            },
            orderBy: {
                created_at: 'desc'
            }
        });

        // 6. Fetch Orders (to detect Cart Drops / pending checkouts & completed product purchases)
        const allMemberOrders = await prisma.orders.findMany({
            where: { member_id: { in: uniqueMemberIds } },
            select: {
                id: true,
                member_id: true,
                status: true,
                amount: true,
                created_at: true,
                products: { select: { id: true, title: true } }
            },
            orderBy: {
                created_at: 'desc'
            }
        });

        const memberOrdersMap = new Map();
        allMemberOrders.forEach(o => {
            if (!memberOrdersMap.has(o.member_id)) {
                memberOrdersMap.set(o.member_id, []);
            }
            memberOrdersMap.get(o.member_id).push(o);
        });

        // 7. Fetch Subscriptions for complete product/batch ownership
        const allMemberSubs = await prisma.subscriptions.findMany({
            where: { member_id: { in: uniqueMemberIds } },
            select: {
                member_id: true,
                batches: { select: { id: true, name: true } }
            }
        });

        const memberSubsMap = new Map();
        allMemberSubs.forEach(s => {
            if (!memberSubsMap.has(s.member_id)) {
                memberSubsMap.set(s.member_id, []);
            }
            if (s.batches?.name) {
                memberSubsMap.get(s.member_id).push(s.batches.name);
            }
        });

        const formattedMembers = membersData.map(m => {
            const rawName = m.display_name || `${m.first_name || ''} ${m.last_name || ''}`.trim() || 'Student Aspirant';
            const links = memberLinkMap.get(m.id) || { courses: new Set(), batches: new Set(), products: new Set() };
            const linkedVia = [...new Set([
                ...Array.from(links.courses).map(c => `Product: ${c}`),
                ...Array.from(links.batches).map(b => `Batch: ${b}`),
                ...Array.from(links.products).map(p => `Product: ${p}`)
            ])];

            const memberOrders = memberOrdersMap.get(m.id) || [];
            const memberSubs = memberSubsMap.get(m.id) || [];

            // Detect tool ownership across courses, batches, subscriptions, and completed orders
            const owned = new Set();
            const allItems = [
                ...Array.from(links.courses),
                ...Array.from(links.batches),
                ...Array.from(links.products),
                ...memberSubs,
                ...memberOrders.filter(o => o.status === 'completed').map(o => o.products?.title).filter(Boolean)
            ];

            allItems.forEach(item => {
                const lower = item.toLowerCase();
                if (lower.includes('test') || lower.includes('mock') || lower.includes('exam')) owned.add('test_series');
                if (lower.includes('note')) owned.add('enotes');
                if (lower.includes('pyq') || lower.includes('previous year') || lower.includes('question')) owned.add('pyqs');
                if (lower.includes('chart') || lower.includes('revision') || lower.includes('formula')) owned.add('chart');
                if (lower.includes('combo') || lower.includes('all-in-one') || lower.includes('prep kit')) {
                    owned.add('test_series');
                    owned.add('enotes');
                    owned.add('pyqs');
                    owned.add('chart');
                }
            });

            // Calculate exact owned vs missing courses from the filtered course set
            const enrolledCourseIds = memberEnrolledCourseIdsMap.get(m.id) || new Set();
            const memberBatchIdSet = memberBatchIdsMap.get(m.id) || new Set();
            const memberPurchasedProductSet = new Set(
                memberOrders.filter(o => o.status === 'completed').map(o => o.product_id).filter(Boolean)
            );

            const ownedCourseList = [];
            const missingCourseList = [];

            courses.forEach(c => {
                const batches = courseBatchMap.get(c.id) || new Set();
                const products = courseProductMap.get(c.id) || new Set();

                const hasEnroll = enrolledCourseIds.has(c.id);
                const hasBatch = Array.from(batches).some(bId => memberBatchIdSet.has(bId));
                const hasProduct = Array.from(products).some(pId => memberPurchasedProductSet.has(pId));

                // Get direct single product id for purchasing (excluding combos if single product exists)
                const singleProductId = Array.isArray(c.allowed_products) && c.allowed_products.length > 0
                    ? c.allowed_products[0]
                    : null;

                if (hasEnroll || hasBatch || hasProduct) {
                    ownedCourseList.push({ id: c.id, title: c.title, productId: singleProductId });
                } else {
                    missingCourseList.push({ id: c.id, title: c.title, productId: singleProductId });
                }
            });

            // Check for pending / abandoned checkout orders
            const pendingOrders = memberOrders.filter(o => o.status === 'pending');
            let cartItem = null;
            let stage = 'hot';
            let leadScore = 80;

            if (pendingOrders.length > 0) {
                const latest = pendingOrders[0];
                const itemTitle = latest.products?.title || 'Course Package';
                const amt = latest.amount ? Number(latest.amount) : 0;
                cartItem = `${itemTitle}${amt ? ` (₹${amt})` : ''}`;
                stage = 'abandoned_cart';
                leadScore = 85;
            } else if (owned.size === 1) {
                stage = 'single_buyer';
                leadScore = 70;
            } else if (owned.size >= 2) {
                stage = 'hot';
                leadScore = 90;
            }

            let notes = `Enrolled via: ${linkedVia.slice(0, 2).join(' | ')}`;
            if (pendingOrders.length > 0) {
                notes = `⚠️ ${pendingOrders.length} pending order attempt(s). Dropped: ${cartItem}. Ready for WhatsApp checkout recovery.`;
            } else if (missingCourseList.length > 0) {
                notes = `🎯 Missing ${missingCourseList.length} course(s): ${missingCourseList.map(c => c.title).join(', ')}. Target for cross-sell.`;
            }

            return {
                id: m.id.toString(),
                name: formatPersonName(rawName),
                phone: m.phone_number || '',
                email: m.email || '',
                target_exam: 'Enrolled Course',
                stage,
                lead_score: leadScore,
                created_at: m.created_at?.toISOString() || new Date().toISOString(),
                last_active: new Date().toISOString(),
                owned_products: Array.from(owned),
                owned_courses: ownedCourseList,
                missing_courses: missingCourseList,
                cart_item: cartItem,
                last_test_score: null,
                linked_via: linkedVia,
                notes
            };
        });

        return NextResponse.json({
            members: formattedMembers,
            totalCount: formattedMembers.length,
            selectedCourseCount: courseIds.length
        });
    } catch (error) {
        console.error('Error filtering members by courses:', error);
        return NextResponse.json({ error: 'Failed to filter members by courses' }, { status: 500 });
    }
}
