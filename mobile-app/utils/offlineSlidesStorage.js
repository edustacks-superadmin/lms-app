import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

const OFFLINE_INDEX_KEY = '@offline_slide_lectures_v1';

export async function listOfflineLectures() {
    try {
        const raw = await AsyncStorage.getItem(OFFLINE_INDEX_KEY);
        const list = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(list)) return [];
        return list.sort((a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0));
    } catch {
        return [];
    }
}

export async function saveOfflineLectureIndex(entry) {
    if (!entry?.id) return;
    try {
        const existing = await listOfflineLectures();
        const filtered = existing.filter((item) => String(item.id) !== String(entry.id));
        const next = [
            {
                id: entry.id,
                title: entry.title || 'Untitled Lecture',
                courseId: entry.courseId || null,
                slideCount: entry.slideCount || 0,
                totalBytes: entry.totalBytes || 0,
                downloadedAt: entry.downloadedAt || Date.now(),
            },
            ...filtered,
        ];
        await AsyncStorage.setItem(OFFLINE_INDEX_KEY, JSON.stringify(next));
    } catch {
        // Ignore storage errors
    }
}

export async function removeOfflineLecture(contentId) {
    if (!contentId) return;
    try {
        const dir = `${FileSystem.documentDirectory}slide_audio/${contentId}/`;
        await FileSystem.deleteAsync(dir, { idempotent: true }).catch(() => {});
        const existing = await listOfflineLectures();
        const next = existing.filter((item) => String(item.id) !== String(contentId));
        await AsyncStorage.setItem(OFFLINE_INDEX_KEY, JSON.stringify(next));
    } catch {
        // Ignore storage errors
    }
}

export function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return '0 KB';
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
