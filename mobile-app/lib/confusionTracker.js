import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';

const STORAGE_KEY = '@google_search_confusion_v1';
const WINDOW_MS = 48 * 60 * 60 * 1000; // 48 hours
const REPEAT_THRESHOLD = 2; // 2+ taps on the same topic within 48h

function normalizeTopicLabel({ topic, subject, fallbackText }) {
    const raw = (topic || subject || fallbackText || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!raw) return null;
    return raw.slice(0, 70);
}

/**
 * Tracks taps on the "G Google" button by topic within a 48h window.
 * When repeated taps indicate confusion, schedules a local notification
 * that opens Ask AI pre-filled with that topic.
 */
export async function trackGoogleTopicTap({ topic, subject, fallbackText, questionId } = {}) {
    try {
        const label = normalizeTopicLabel({ topic, subject, fallbackText });
        if (!label) return;

        const key = label.toLowerCase();
        const now = Date.now();
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        const store = raw ? JSON.parse(raw) : {};

        const entry = store[key] || { label, taps: [], lastNotifiedAt: 0 };
        const recentTaps = (entry.taps || []).filter((ts) => now - ts <= WINDOW_MS);
        recentTaps.push(now);

        let shouldNotify = false;
        if (recentTaps.length >= REPEAT_THRESHOLD && now - (entry.lastNotifiedAt || 0) > WINDOW_MS) {
            shouldNotify = true;
            entry.lastNotifiedAt = now;
        }

        entry.taps = recentTaps;
        entry.label = label;
        store[key] = entry;

        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(store));

        const isExpoGo = Constants.appOwnership === 'expo';
        if (shouldNotify && !isExpoGo) {
            await Notifications.scheduleNotificationAsync({
                content: {
                    title: `Still stuck on ${label}?`,
                    body: 'Tap to open Ask AI pre-filled with this topic for a quick step-by-step explanation.',
                    sound: true,
                    data: {
                        type: 'topic_confusion',
                        topic: label,
                        questionId: questionId || null,
                    },
                },
                trigger: { seconds: 8 },
            });
        }
    } catch {
        // Non-blocking analytics/nudge
    }
}
