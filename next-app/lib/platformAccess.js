export const DESKTOP_APP_DOWNLOAD_URL =
    process.env.NEXT_PUBLIC_DESKTOP_APP_URL ||
    'https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/downloads/Mahesh-IES-Academy-Setup-latest.exe';

export const DESKTOP_MAC_DOWNLOAD_URL =
    process.env.NEXT_PUBLIC_DESKTOP_MAC_URL ||
    'https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/downloads/Mahesh-IES-Academy-latest-universal.dmg';

/**
 * Determines whether the current browser context is the Desktop App (Electron or Tauri).
 */
export function isDesktopClient() {
    if (typeof window === 'undefined') return false;
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
    return Boolean(window.desktopApp?.isDesktop || window.__TAURI_INTERNALS__ || window.__TAURI__) || ua.includes('MaheshIESDesktopApp');
}

/**
 * Checks whether a course's `platform_availability` allows access on the current client
 * (Desktop App vs. Web Browser).
 */
export function isCourseAccessibleOnClient(platformAvailability) {
    const availability =
        platformAvailability && typeof platformAvailability === 'object'
            ? platformAvailability
            : { web: true, mobile: true, desktop: true };

    if (isDesktopClient()) {
        return availability.desktop !== false;
    }
    return availability.web !== false;
}

/**
 * Resolves all course IDs linked to an exam (direct course_id, course_exams, or chapter_contents)
 * and checks whether at least one linked course is accessible on the current client.
 * Standalone exams (not linked to any course) remain accessible.
 */
export async function checkExamPlatformAccess(supabase, examId, directCourseId = null) {
    if (!supabase || !examId) {
        return { accessible: true, courseTitle: null };
    }

    const linkedCourseIds = new Set();
    if (directCourseId) linkedCourseIds.add(directCourseId);

    try {
        const [{ data: ceRows }, { data: ccRows }] = await Promise.all([
            supabase.from('course_exams').select('course_id').eq('exam_id', examId),
            supabase.from('chapter_contents').select('chapters(course_id)').eq('exam_id', examId)
        ]);

        (ceRows || []).forEach(r => {
            if (r.course_id) linkedCourseIds.add(r.course_id);
        });
        (ccRows || []).forEach(r => {
            const cId = r.chapters?.course_id;
            if (cId) linkedCourseIds.add(cId);
        });

        // If directCourseId wasn't passed, also check exams.course_id
        if (!directCourseId) {
            const { data: exRow } = await supabase
                .from('exams')
                .select('course_id')
                .eq('id', examId)
                .maybeSingle();
            if (exRow?.course_id) linkedCourseIds.add(exRow.course_id);
        }

        const courseIds = Array.from(linkedCourseIds);
        if (courseIds.length === 0) {
            return { accessible: true, courseTitle: null };
        }

        const { data: coursesData } = await supabase
            .from('courses')
            .select('id, title, platform_availability')
            .in('id', courseIds);

        const courses = coursesData || [];
        if (courses.length === 0) {
            return { accessible: true, courseTitle: null };
        }

        const anyAccessible = courses.some(c => isCourseAccessibleOnClient(c.platform_availability));
        if (anyAccessible) {
            return { accessible: true, courseTitle: null };
        }

        return {
            accessible: false,
            courseTitle: courses[0]?.title || null,
            platformAvailability: courses[0]?.platform_availability || null
        };
    } catch (err) {
        console.warn('checkExamPlatformAccess error:', err);
        return { accessible: true, courseTitle: null };
    }
}

/**
 * Given an array of exam IDs, returns a Set of exam IDs that belong exclusively
 * to courses restricted on the current client (e.g., web: false on Web Browser).
 */
export async function getRestrictedExamIds(supabase, examIds) {
    const restricted = new Set();
    const uniqueIds = Array.from(new Set((examIds || []).filter(Boolean)));
    if (!supabase || uniqueIds.length === 0) return restricted;

    try {
        const examToCourses = new Map();
        const addLink = (examId, courseId) => {
            if (!examId || !courseId) return;
            if (!examToCourses.has(examId)) examToCourses.set(examId, new Set());
            examToCourses.get(examId).add(courseId);
        };

        const chunkSize = 100;
        for (let i = 0; i < uniqueIds.length; i += chunkSize) {
            const chunk = uniqueIds.slice(i, i + chunkSize);
            const [{ data: exRows }, { data: ceRows }, { data: ccRows }] = await Promise.all([
                supabase.from('exams').select('id, course_id').in('id', chunk).not('course_id', 'is', null),
                supabase.from('course_exams').select('exam_id, course_id').in('exam_id', chunk),
                supabase.from('chapter_contents').select('exam_id, chapters(course_id)').in('exam_id', chunk)
            ]);

            (exRows || []).forEach(r => addLink(r.id, r.course_id));
            (ceRows || []).forEach(r => addLink(r.exam_id, r.course_id));
            (ccRows || []).forEach(r => addLink(r.exam_id, r.chapters?.course_id));
        }

        const allCourseIds = new Set();
        examToCourses.forEach(cSet => cSet.forEach(cid => allCourseIds.add(cid)));
        if (allCourseIds.size === 0) return restricted;

        const courseAccessMap = new Map();
        const courseArr = Array.from(allCourseIds);
        for (let i = 0; i < courseArr.length; i += chunkSize) {
            const chunk = courseArr.slice(i, i + chunkSize);
            const { data: coursesData } = await supabase
                .from('courses')
                .select('id, platform_availability')
                .in('id', chunk);

            (coursesData || []).forEach(c => {
                courseAccessMap.set(c.id, isCourseAccessibleOnClient(c.platform_availability));
            });
        }

        examToCourses.forEach((cSet, examId) => {
            const courseList = Array.from(cSet);
            if (courseList.length > 0 && courseList.every(cid => courseAccessMap.get(cid) === false)) {
                restricted.add(examId);
            }
        });
    } catch (err) {
        console.warn('getRestrictedExamIds error:', err);
    }

    return restricted;
}
