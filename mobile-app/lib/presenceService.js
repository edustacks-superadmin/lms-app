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

function inferMobileActivity(pathname, params) {
    const path = pathname || '/';
    const routeId = params?.id ? parseInt(Array.isArray(params.id) ? params.id[0] : params.id, 10) : null;
    const validId = Number.isFinite(routeId) && routeId > 0 ? routeId : null;

    if (/^\/course\/content\//.test(path) && validId) {
        return {
            activityType: 'browsing',
            contentId: validId,
            screenPath: path
        };
    }

    if (/^\/courses?\//.test(path) && validId) {
        return {
            activityType: 'course',
            courseId: validId,
            screenPath: path
        };
    }

    if (/^\/exam\/.+\/take/.test(path) && validId) {
        return {
            activityType: 'exam',
            examId: validId,
            screenPath: path
        };
    }

    if (/^\/exam\/.+\/review/.test(path) && validId) {
        return {
            activityType: 'exam_review',
            examId: validId,
            screenPath: path
        };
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

        lastSentSignature = signature;
        lastSentAt = now;

        const baseUrl = getApiUrl();
        if (!baseUrl) return;

        await fetch(`${baseUrl}/api/student/presence`, {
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
    } catch {
        // Presence calls must never disrupt mobile navigation or UX
    }
}

export function MobilePresenceMonitor() {
    const pathname = usePathname();
    const params = useGlobalSearchParams();
    const [override, setOverride] = useState(currentOverride);
    const [appState, setAppState] = useState(AppState.currentState || 'active');

    useEffect(() => {
        listeners.add(setOverride);
        return () => listeners.delete(setOverride);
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
    }, [pathname, params?.id, override, appState]);

    return null;
}
