import { supabaseAdmin } from '@/lib/supabase';

const COMPLETED_STATUSES = ['completed', 'COMPLETED', 'success', 'SUCCESS', 'paid', 'PAID'];

/**
 * Computes eligible Course Upgrade Credit options for a student.
 * Automatically detects smaller owned packs whose linked courses are a subset
 * of a larger active Combo/Course product, and credits the actual amount paid.
 */
export async function getUpgradeOptionsForMember({
    memberId = null,
    email = null,
    userId = null,
    courseId = null,
    targetProductId = null,
    instituteId = 10,
}) {
    let resolvedMemberId = memberId ? Number(memberId) : null;
    if (!resolvedMemberId && email) {
        const { data: m } = await supabaseAdmin
            .from('members')
            .select('id')
            .ilike('email', String(email).trim())
            .maybeSingle();
        if (m?.id) resolvedMemberId = m.id;
    }
    if (!resolvedMemberId && userId) {
        const { data: m } = await supabaseAdmin
            .from('members')
            .select('id')
            .eq('auth_user_id', userId)
            .maybeSingle();
        if (m?.id) resolvedMemberId = m.id;
    }

    if (!resolvedMemberId) {
        return { memberId: null, bestUpgrade: null, upgrades: [] };
    }

    const [{ data: orders }, { data: products }, { data: courses }] = await Promise.all([
        supabaseAdmin
            .from('orders')
            .select('product_id, amount, total_amount, status')
            .eq('member_id', resolvedMemberId)
            .in('status', COMPLETED_STATUSES)
            .not('product_id', 'is', null),
        supabaseAdmin
            .from('products')
            .select('id, title, price, strikethrough_price, image, slug, category_id, validity_type, validity')
            .eq('institute_id', instituteId)
            .eq('is_active', true)
            .gt('price', 0),
        supabaseAdmin
            .from('courses')
            .select('id, title, allowed_products')
            .not('allowed_products', 'is', null),
    ]);

    if (!orders?.length || !products?.length || !courses?.length) {
        return { memberId: resolvedMemberId, bestUpgrade: null, upgrades: [] };
    }

    const ownedPaidByProduct = new Map();
    for (const o of orders) {
        const pid = Number(o.product_id);
        const amt = Number(o.amount || 0);
        const tot = Number(o.total_amount || 0);
        const paid = amt > 0 ? amt : tot;
        if (!pid || paid <= 0) continue;
        if (!ownedPaidByProduct.has(pid) || paid > ownedPaidByProduct.get(pid)) {
            ownedPaidByProduct.set(pid, paid);
        }
    }

    if (ownedPaidByProduct.size === 0) {
        return { memberId: resolvedMemberId, bestUpgrade: null, upgrades: [] };
    }

    const ownedCategoryIds = new Set();
    for (const p of products) {
        if (ownedPaidByProduct.has(Number(p.id)) && p.category_id) {
            ownedCategoryIds.add(Number(p.category_id));
        }
    }

    const courseSetByProduct = new Map();
    for (const c of courses) {
        const pids = Array.isArray(c.allowed_products) ? c.allowed_products : [];
        for (const rawPid of pids) {
            const pid = Number(rawPid);
            if (!pid) continue;
            if (!courseSetByProduct.has(pid)) courseSetByProduct.set(pid, new Set());
            courseSetByProduct.get(pid).add(c.id);
        }
    }

    const alreadyOwnedCourseIds = new Set();
    for (const ownedPid of ownedPaidByProduct.keys()) {
        const s = courseSetByProduct.get(ownedPid);
        if (s) s.forEach((cid) => alreadyOwnedCourseIds.add(cid));
    }

    const parsedCourseId = courseId ? Number(courseId) : null;
    const parsedTargetPid = targetProductId ? Number(targetProductId) : null;

    const upgrades = [];

    for (const target of products) {
        const tid = Number(target.id);
        if (parsedTargetPid && tid !== parsedTargetPid) continue;
        if (ownedPaidByProduct.has(tid)) continue;

        const targetCourses = courseSetByProduct.get(tid);
        if (!targetCourses || targetCourses.size === 0) continue;
        if (parsedCourseId && !targetCourses.has(parsedCourseId)) continue;

        const qualifyingOwned = [];
        let totalCredit = 0;

        for (const [ownedPid, paidAmount] of ownedPaidByProduct.entries()) {
            if (paidAmount <= 0) continue;
            const ownedCourses = courseSetByProduct.get(ownedPid);
            if (!ownedCourses || ownedCourses.size === 0) continue;

            let isSubset = true;
            for (const cid of ownedCourses) {
                if (!targetCourses.has(cid)) {
                    isSubset = false;
                    break;
                }
            }

            if (isSubset && targetCourses.size > ownedCourses.size) {
                qualifyingOwned.push({ productId: ownedPid, paidAmount });
                totalCredit += paidAmount;
            }
        }

        if (qualifyingOwned.length === 0 || totalCredit <= 0) continue;

        const targetPrice = Number(target.price || 0);
        const cappedCredit = Math.min(Math.round(totalCredit), Math.max(0, Math.round(targetPrice) - 49));
        if (cappedCredit <= 0) continue;

        let newCoursesCount = 0;
        for (const cid of targetCourses) {
            if (!alreadyOwnedCourseIds.has(cid)) newCoursesCount++;
        }
        if (newCoursesCount === 0) continue;

        const upgradePrice = Math.max(49, Math.round(targetPrice - cappedCredit));

        upgrades.push({
            product: {
                id: target.id,
                title: target.title,
                price: targetPrice,
                strikethrough_price: target.strikethrough_price ? Number(target.strikethrough_price) : null,
                image: target.image,
                slug: target.slug,
                category_id: target.category_id,
            },
            creditAmount: cappedCredit,
            upgradePrice,
            totalCoursesCount: targetCourses.size,
            newCoursesCount,
            qualifyingOwned,
            _sameCategory: target.category_id ? ownedCategoryIds.has(Number(target.category_id)) : false,
        });
    }

    // Prioritize: (1) same category as owned product, (2) highest creditAmount, (3) lowest upgradePrice
    upgrades.sort((a, b) => {
        if (a._sameCategory !== b._sameCategory) return a._sameCategory ? -1 : 1;
        if (a.creditAmount !== b.creditAmount) return b.creditAmount - a.creditAmount;
        return a.upgradePrice - b.upgradePrice;
    });

    const cleanedUpgrades = upgrades.map(({ _sameCategory, ...rest }) => rest);

    return {
        memberId: resolvedMemberId,
        bestUpgrade: cleanedUpgrades[0] || null,
        upgrades: cleanedUpgrades,
    };
}
