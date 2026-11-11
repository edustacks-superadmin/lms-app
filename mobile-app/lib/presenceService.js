import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { usePathname, useGlobalSearchParams } from 'expo-router';
import { supabase } from './supabase';
import { getApiUrl } from '../config/organization';

const HEARTBEAT_INTERVAL_MS = 45000;

const listeners = new Set();
let currentOverride = null;
let lastSentSignature = '';
let lastSentAt = 0;

export function setMobilePresenceOverride(detail) {
    currentOverride = detail ? { ...detail } : null;
    listeners.forEach((fn) => {
        try {
            fn(currentOverride);
        } catch {}
    });
}

export function clearMobilePresenceOverride(matchSource) {
    if (matchSource && currentOverride?.source && currentOverride.source !== matchSource) {
        return;
    }
    setMobilePresenceOverride(null);
}

function extractNumericId(matchVal, params) {
    if (matchVal) {
        const parsed = parseInt(matchVal, 10);
        if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    const rawParam = Array.isArray(params?.id) ? params.id[0] : params?.id;
    const routeId = rawParam ? parseInt(rawParam, 10) : null;
    return Number.isFinite(routeId) && routeId > 0 ? routeId : null;
}

function inferMobileActivity(pathname, params) {
    const path = pathname || '/';

    let match = path.match(/^\/course\/content\/(\d+)/);
    if (match || /^\/course\/content\//.test(path)) {
        const contentId = extractNumericId(match?.[1], params);
        if (contentId) {
            return {
                activityType: 'browsing',
                contentId,
                screenPath: path
            };
        }
    }

    match = path.match(/^\/courses?\/(\d+)/);
    if (match || /^\/courses?\//.test(path)) {
        const courseId = extractNumericId(match?.[1], params);
        if (courseId) {
            return {
                activityType: 'course',
                courseId,
                screenPath: path
            };
        }
    }

    match = path.match(/^\/exam\/(\d+)\/take/);
    if (match || /^\/exam\/.+\/take/.test(path)) {
        const examId = extractNumericId(match?.[1], params);
        if (examId) {
            return {
                activityType: 'exam',
                examId,
                screenPath: path
            };
        }
    }

    match = path.match(/^\/exam\/(\d+)\/review/);
    if (match || /^\/exam\/.+\/review/.test(path)) {
        const examId = extractNumericId(match?.[1], params);
        if (examId) {
            return {
                activityType: 'exam_review',
                examId,
                screenPath: path
            };
        }
    }

    return {
        activityType: 'browsing',
        screenPath: path
    };
}

export async function reportMobilePresence(payload, force = false) {
    try {
        const signature = JSON.stringify({
            offline: Boolean(payload?.offline),
            activityType: payload?.activityType || 'browsing',
            courseId: payload?.courseId || null,
            chapterId: payload?.chapterId || null,
            contentId: payload?.contentId || null,
            examId: payload?.examId || null,
            screenPath: payload?.screenPath || null
        });

        const now = Date.now();
        if (!force && signature === lastSentSignature && now - lastSentAt < 35000) {
            return;
        }

        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return;

        const endpoint = getApiUrl('/api/student/presence');
        if (!endpoint) return;

        const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${session.access_token}`
            },
            body: JSON.stringify({
                platform: Platform.OS === 'ios' ? 'ios' : 'android',
                ...payload
            })
        });

        if (res.ok) {
            lastSentSignature = signature;
            lastSentAt = now;
        }
    } catch {
        // Presence calls must never disrupt mobile navigation or UX
    }
}

export function MobilePresenceMonitor() {
    const pathname = usePathname();
    const params = useGlobalSearchParams();
    const [override, setOverride] = useState(currentOverride);
    const [appState, setAppState] = useState(AppState.currentState || 'active');
    const [authTick, setAuthTick] = useState(0);

    useEffect(() => {
        listeners.add(setOverride);
        return () => listeners.delete(setOverride);
    }, []);

    useEffect(() => {
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
            if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') {
                setAuthTick((n) => n + 1);
            }
        });
        return () => subscription?.unsubscribe();
    }, []);

    useEffect(() => {
        const sub = AppState.addEventListener('change', (nextState) => {
            setAppState(nextState);
            if (nextState !== 'active') {
                reportMobilePresence({ offline: true }, true);
            }
        });
        return () => sub.remove();
    }, []);

    useEffect(() => {
        if (appState !== 'active') return;

        const inferred = inferMobileActivity(pathname, params);
        const payload = {
            ...inferred,
            ...(override || {}),
            screenPath: override?.screenPath || inferred.screenPath
        };

        reportMobilePresence(payload, true);

        const timer = setInterval(() => {
            reportMobilePresence(payload, true);
        }, HEARTBEAT_INTERVAL_MS);

        return () => clearInterval(timer);
    }, [pathname, params?.id, override, appState, authTick]);

    return null;
}
