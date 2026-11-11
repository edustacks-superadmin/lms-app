'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import {
    reportWebPresence,
    sendWebOfflineSignal,
    subscribePresenceDetail
} from '../lib/presenceClient';

const HEARTBEAT_INTERVAL_MS = 45000;

function inferActivityFromPath(pathname) {
    if (!pathname) return null;

    // Skip tracking pure admin/management routes
    if (
        pathname === '/admin' ||
        pathname.startsWith('/admin/') ||
        pathname.startsWith('/questions') ||
        pathname.startsWith('/settings') ||
        pathname.startsWith('/members') ||
        pathname.startsWith('/batches') ||
        pathname.startsWith('/courses/') ||
        pathname === '/courses' ||
        pathname.startsWith('/exams/') ||
        pathname === '/exams'
    ) {
        return null;
    }

    // /student/course/[courseId]/chapter/[chapterId]
    let m = pathname.match(/^\/student\/course\/(\d+)\/chapter\/(\d+)/);
    if (m) {
        return {
            activityType: 'course',
            courseId: Number(m[1]),
            chapterId: Number(m[2]),
            screenPath: pathname
        };
    }

    // /student/course/[courseId]
    m = pathname.match(/^\/student\/course\/(\d+)/);
    if (m) {
        return {
            activityType: 'course',
            courseId: Number(m[1]),
            screenPath: pathname
        };
    }

    // /student/exam/[examId]/take
    m = pathname.match(/^\/student\/exam\/(\d+)\/take/);
    if (m) {
        return {
            activityType: 'exam',
            examId: Number(m[1]),
            screenPath: pathname
        };
    }

    // /student/exam/[examId]/results
    m = pathname.match(/^\/student\/exam\/(\d+)\/results/);
    if (m) {
        return {
            activityType: 'exam_review',
            examId: Number(m[1]),
            screenPath: pathname
        };
    }

    // /enotes/[contentId]
    m = pathname.match(/^\/enotes\/(\d+)/);
    if (m) {
        return {
            activityType: 'enotes',
            contentId: Number(m[1]),
            screenPath: pathname
        };
    }

    // /course/content/[contentId]
    m = pathname.match(/^\/course\/content\/(\d+)/);
    if (m) {
        return {
            activityType: 'browsing',
            contentId: Number(m[1]),
            screenPath: pathname
        };
    }

    return {
        activityType: 'browsing',
        screenPath: pathname
    };
}

export default function StudentPresenceTracker() {
    const pathname = usePathname();
    const { user, role } = useAuth();
    const [detail, setDetail] = useState(null);

    useEffect(() => {
        return subscribePresenceDetail(setDetail);
    }, []);

    useEffect(() => {
        if (!user?.email) return;

        // Allow student routes or authenticated students browsing storefront/home
        const inferred = inferActivityFromPath(pathname);
        if (!inferred) return;

        const isStudentArea =
            pathname.startsWith('/student') ||
            pathname.startsWith('/enotes') ||
            pathname.startsWith('/course/content');

        // Wait if definitely an admin outside student content views
        if (role && role !== 'student' && !isStudentArea) {
            return;
        }

        const buildPayload = () => ({
            ...inferred,
            ...(detail || {}),
            screenPath: detail?.screenPath || pathname
        });

        // Initial ping on route/detail change
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
            reportWebPresence(buildPayload(), true);
        }

        const timer = setInterval(() => {
            if (typeof document === 'undefined' || document.visibilityState === 'visible') {
                reportWebPresence(buildPayload(), true);
            }
        }, HEARTBEAT_INTERVAL_MS);

        const handleVisibility = () => {
            if (document.visibilityState === 'visible') {
                reportWebPresence(buildPayload(), true);
            }
        };

        const handlePageHide = () => {
            sendWebOfflineSignal();
        };

        document.addEventListener('visibilitychange', handleVisibility);
        window.addEventListener('pagehide', handlePageHide);

        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', handleVisibility);
            window.removeEventListener('pagehide', handlePageHide);
        };
    }, [pathname, user?.email, role, detail]);

    return null;
}
