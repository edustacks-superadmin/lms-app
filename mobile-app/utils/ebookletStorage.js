import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

const CACHE_DIR = `${FileSystem.documentDirectory}ebooklet_cache/`;
const BOOKMARKS_PREFIX = 'ebooklet_bookmarks_';
const STATE_PREFIX = 'ebooklet_mobile_state_v1_';

const memoryCache = new Map();

async function ensureCacheDir() {
    try {
        const info = await FileSystem.getInfoAsync(CACHE_DIR);
        if (!info.exists) {
            await FileSystem.makeDirectoryAsync(CACHE_DIR, { intermediates: true });
        }
    } catch {}
}

export async function loadCachedEBooklet(contentId) {
    const key = String(contentId);
    if (memoryCache.has(key)) {
        return memoryCache.get(key);
    }
    try {
        const filePath = `${CACHE_DIR}eb_${key}.json`;
        const info = await FileSystem.getInfoAsync(filePath);
        if (!info.exists) return null;
        const raw = await FileSystem.readAsStringAsync(filePath);
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed) memoryCache.set(key, parsed);
        return parsed;
    } catch {
        return null;
    }
}

export async function saveCachedEBooklet(contentId, data) {
    const key = String(contentId);
    const entry = { data, cachedAt: Date.now() };
    memoryCache.set(key, entry);
    try {
        await ensureCacheDir();
        const filePath = `${CACHE_DIR}eb_${key}.json`;
        await FileSystem.writeAsStringAsync(filePath, JSON.stringify(entry));
    } catch {
        // Ignore storage errors
    }
}

export async function loadLocalEBookletBookmarks(contentId) {
    try {
        const raw = await AsyncStorage.getItem(`${BOOKMARKS_PREFIX}${contentId || 'all'}`);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

export async function saveLocalEBookletBookmarks(contentId, ids) {
    try {
        await AsyncStorage.setItem(`${BOOKMARKS_PREFIX}${contentId || 'all'}`, JSON.stringify(ids));
    } catch {
        // Ignore storage errors
    }
}

export async function loadEBookletViewState(contentId) {
    try {
        const raw = await AsyncStorage.getItem(`${STATE_PREFIX}${contentId}`);
        return raw ? JSON.parse(raw) : { lastIndex: 0, showSolutions: true };
    } catch {
        return { lastIndex: 0, showSolutions: true };
    }
}

export async function saveEBookletViewState(contentId, state) {
    try {
        await AsyncStorage.setItem(`${STATE_PREFIX}${contentId}`, JSON.stringify(state));
    } catch {
        // Ignore storage errors
    }
}
