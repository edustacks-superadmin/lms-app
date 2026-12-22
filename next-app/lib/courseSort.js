const DAY_MS = 24 * 60 * 60 * 1000;

export function isRecentlyPublic(course, days = 14) {
    if (!course?.is_public) return false;
    const refDate = course.updated_at || course.created_at;
    if (!refDate) return false;
    const ts = new Date(refDate).getTime();
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts <= days * DAY_MS;
}

function toMs(val) {
    if (!val) return 0;
    const ts = new Date(val).getTime();
    return Number.isFinite(ts) ? ts : 0;
}

export function getSmartScore(enrollment, nowMs = Date.now()) {
    if (enrollment.isExpired) return -1;

    const c = enrollment.courses || enrollment;
    const lastOpenedMs = toMs(enrollment.last_opened_at);
    const openCount = Number(enrollment.open_count || 0);
    const progress = Number(enrollment.progress || 0);
    const enrolledMs = toMs(enrollment.enrolled_at || c?.created_at);

    // 1. Pinned by student
    if (enrollment.is_pinned) {
        return 4_000_000_000_000 + lastOpenedMs;
    }

    // 2. Recently / Frequently opened (within last 14 days)
    if (lastOpenedMs > 0 && nowMs - lastOpenedMs <= 14 * DAY_MS) {
        const freqBoost = Math.min(openCount, 100) * 3_600_000;
        return 3_000_000_000_000 + lastOpenedMs + freqBoost;
    }

    // 3. Active Paid / Enrolled / Batch / Product courses
    const isPublicOnly = enrollment.source === 'public' || (c?.is_public && enrollment.source !== 'manual' && enrollment.source !== 'batch' && enrollment.source !== 'product' && !enrollment.id?.toString().match(/^\d+$/));
    if (!isPublicOnly) {
        const inProgressBoost = progress > 0 && progress < 100 ? 500_000_000_000 : 0;
        return 2_000_000_000_000 + inProgressBoost + enrolledMs;
    }

    // 4. Newly shared Public courses (last 14 days) above older public courses
    if (isRecentlyPublic(c, 14)) {
        return 1_500_000_000_000 + enrolledMs;
    }

    // 5. Evergreen Public courses
    return 1_000_000_000_000 + enrolledMs;
}

export function sortStudentCourses(list, sortBy = 'smart') {
    const nowMs = Date.now();
    return [...(list || [])].sort((a, b) => {
        const ca = a.courses || a;
        const cb = b.courses || b;

        if (sortBy === 'smart') {
            const diff = getSmartScore(b, nowMs) - getSmartScore(a, nowMs);
            if (diff !== 0) return diff;
            const orderA = ca?.display_order ?? 999999;
            const orderB = cb?.display_order ?? 999999;
            if (orderA !== orderB) return orderA - orderB;
            return (ca?.title || '').localeCompare(cb?.title || '');
        }
        if (sortBy === 'most_visited') {
            const countDiff = Number(b.open_count || 0) - Number(a.open_count || 0);
            if (countDiff !== 0) return countDiff;
            const lastDiff = toMs(b.last_opened_at) - toMs(a.last_opened_at);
            if (lastDiff !== 0) return lastDiff;
            return getSmartScore(b, nowMs) - getSmartScore(a, nowMs);
        }
        if (sortBy === 'newest') {
            return toMs(b.enrolled_at || cb?.created_at) - toMs(a.enrolled_at || ca?.created_at);
        }
        if (sortBy === 'oldest') {
            return toMs(a.enrolled_at || ca?.created_at) - toMs(b.enrolled_at || cb?.created_at);
        }
        if (sortBy === 'alphabetical') {
            return (ca?.title || '').localeCompare(cb?.title || '');
        }
        if (sortBy === 'progress_high') {
            return Number(b.progress || 0) - Number(a.progress || 0);
        }
        if (sortBy === 'progress_low') {
            return Number(a.progress || 0) - Number(b.progress || 0);
        }
        return 0;
    });
}

export function getContinueLearningCourses(list, limit = 3) {
    return [...(list || [])]
        .filter((item) => !item.isExpired && (item.is_pinned || Number(item.open_count || 0) > 0 || (Number(item.progress || 0) > 0 && Number(item.progress || 0) < 100)))
        .sort((a, b) => {
            if (Boolean(b.is_pinned) !== Boolean(a.is_pinned)) return b.is_pinned ? 1 : -1;
            const lastDiff = toMs(b.last_opened_at) - toMs(a.last_opened_at);
            if (lastDiff !== 0) return lastDiff;
            const openDiff = Number(b.open_count || 0) - Number(a.open_count || 0);
            if (openDiff !== 0) return openDiff;
            return Number(b.progress || 0) - Number(a.progress || 0);
        })
        .slice(0, limit);
}

export function getHighlightedPublicCourses(list, excludeIds = new Set(), days = 14, limit = 3) {
    return [...(list || [])]
        .filter((item) => {
            if (item.isExpired || excludeIds.has(item.course_id)) return false;
            const c = item.courses || item;
            return item.source === 'public' && isRecentlyPublic(c, days);
        })
        .sort((a, b) => toMs((b.courses || b)?.updated_at || (b.courses || b)?.created_at) - toMs((a.courses || a)?.updated_at || (a.courses || a)?.created_at))
        .slice(0, limit);
}
