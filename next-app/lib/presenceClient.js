import { supabase } from '../supabaseClient';

const listeners = new Set();
let currentDetail = null;
let lastSentSignature = '';
let lastSentAt = 0;

export function setPresenceDetail(detail) {
    currentDetail = detail ? { ...detail } : null;
    listeners.forEach((fn) => {
        try {
            fn(currentDetail);
        } catch {}
    });
}

export function clearPresenceDetail(matchSource) {
    if (matchSource && currentDetail?.source && currentDetail.source !== matchSource) {
        return;
    }
    setPresenceDetail(null);
}

export function subscribePresenceDetail(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

export async function reportWebPresence(payload, force = false) {
    if (typeof window === 'undefined') return;
    try {
        const signature = JSON.stringify({
            activityType: payload.activityType || 'browsing',
            courseId: payload.courseId || null,
            chapterId: payload.chapterId || null,
            contentId: payload.contentId || null,
            examId: payload.examId || null,
            screenPath: payload.screenPath || null
        });

        const now = Date.now();
        if (!force && signature === lastSentSignature && now - lastSentAt < 35000) {
            return;
        }

        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return;

        const res = await fetch('/api/student/presence', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${session.access_token}`
            },
            body: JSON.stringify({
                platform: 'web',
                ...payload
            })
        });

        if (res.ok) {
            lastSentSignature = signature;
            lastSentAt = now;
        }
    } catch {
        // Presence failures must never interrupt the student UX
    }
}

export async function sendWebOfflineSignal() {
    if (typeof window === 'undefined') return;
    try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return;

        await fetch('/api/student/presence', {
            method: 'POST',
            keepalive: true,
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${session.access_token}`
            },
            body: JSON.stringify({ offline: true })
        });
    } catch {
        // Ignore network errors during tab close
    }
}
