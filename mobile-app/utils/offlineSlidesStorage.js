import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

const OFFLINE_INDEX_KEY = '@offline_slide_lectures_v1';
const VAULT_SECRET_KEY = '@offline_vault_secret_v1';
const MAGIC = [0x4d, 0x49, 0x45, 0x4e, 0x43, 0x31]; // "MIENC1"
const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_REV = new Uint8Array(256);
for (let i = 0; i < B64_CHARS.length; i++) B64_REV[B64_CHARS.charCodeAt(i)] = i;

function bytesToBase64(bytes) {
    let out = '';
    const len = bytes.length;
    for (let i = 0; i < len; i += 3) {
        const b0 = bytes[i];
        const b1 = i + 1 < len ? bytes[i + 1] : 0;
        const b2 = i + 2 < len ? bytes[i + 2] : 0;
        const triplet = (b0 << 16) | (b1 << 8) | b2;
        out += B64_CHARS[(triplet >> 18) & 63];
        out += B64_CHARS[(triplet >> 12) & 63];
        out += i + 1 < len ? B64_CHARS[(triplet >> 6) & 63] : '=';
        out += i + 2 < len ? B64_CHARS[triplet & 63] : '=';
    }
    return out;
}

function base64ToBytes(b64) {
    const clean = b64.replace(/[^A-Za-z0-9+/=]/g, '');
    const len = clean.length;
    let pad = 0;
    if (clean.endsWith('==')) pad = 2;
    else if (clean.endsWith('=')) pad = 1;
    const out = new Uint8Array((len * 3) / 4 - pad);
    let p = 0;
    for (let i = 0; i < len; i += 4) {
        const c0 = B64_REV[clean.charCodeAt(i)];
        const c1 = B64_REV[clean.charCodeAt(i + 1)];
        const c2 = B64_REV[clean.charCodeAt(i + 2)];
        const c3 = B64_REV[clean.charCodeAt(i + 3)];
        const triplet = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
        if (p < out.length) out[p++] = (triplet >> 16) & 0xff;
        if (p < out.length) out[p++] = (triplet >> 8) & 0xff;
        if (p < out.length) out[p++] = triplet & 0xff;
    }
    return out;
}

async function getVaultSecret() {
    let secret = await AsyncStorage.getItem(VAULT_SECRET_KEY).catch(() => null);
    if (!secret) {
        secret = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
        await AsyncStorage.setItem(VAULT_SECRET_KEY, secret).catch(() => {});
    }
    return secret;
}

async function buildCipherKey(ivBytes, memberId) {
    const secret = await getVaultSecret();
    const rawStr = `${secret}|${memberId || 'student'}|mahesh-ies-offline`;
    const key = new Uint8Array(rawStr.length + ivBytes.length);
    for (let i = 0; i < rawStr.length; i++) key[i] = rawStr.charCodeAt(i) & 0xff;
    for (let i = 0; i < ivBytes.length; i++) key[rawStr.length + i] = ivBytes[i];
    return key;
}

function xorStreamCipher(dataBytes, keyBytes, offset = 0, length = dataBytes.length) {
    const S = new Uint8Array(256);
    for (let i = 0; i < 256; i++) S[i] = i;
    let j = 0;
    for (let i = 0; i < 256; i++) {
        j = (j + S[i] + keyBytes[i % keyBytes.length]) & 0xff;
        const tmp = S[i]; S[i] = S[j]; S[j] = tmp;
    }
    // Drop first 256 keystream bytes (RC4-drop256)
    let a = 0, b = 0;
    for (let k = 0; k < 256; k++) {
        a = (a + 1) & 0xff;
        b = (b + S[a]) & 0xff;
        const tmp = S[a]; S[a] = S[b]; S[b] = tmp;
    }
    const out = new Uint8Array(length);
    for (let k = 0; k < length; k++) {
        a = (a + 1) & 0xff;
        b = (b + S[a]) & 0xff;
        const tmp = S[a]; S[a] = S[b]; S[b] = tmp;
        out[k] = dataBytes[offset + k] ^ S[(S[a] + S[b]) & 0xff];
    }
    return out;
}

export async function encryptAndSaveAudioFile(tempMp3Path, encDestPath, memberId) {
    const b64 = await FileSystem.readAsStringAsync(tempMp3Path, { encoding: FileSystem.EncodingType.Base64 });
    const plainBytes = base64ToBytes(b64);
    const iv = new Uint8Array(16);
    for (let i = 0; i < 16; i++) iv[i] = Math.floor(Math.random() * 256);
    const key = await buildCipherKey(iv, memberId);
    const cipherBytes = xorStreamCipher(plainBytes, key);

    const out = new Uint8Array(MAGIC.length + iv.length + cipherBytes.length);
    out.set(MAGIC, 0);
    out.set(iv, MAGIC.length);
    out.set(cipherBytes, MAGIC.length + iv.length);

    await FileSystem.writeAsStringAsync(encDestPath, bytesToBase64(out), { encoding: FileSystem.EncodingType.Base64 });
    await FileSystem.deleteAsync(tempMp3Path, { idempotent: true }).catch(() => {});
    return { size: out.length };
}

export async function decryptAudioToTempFile(encPath, tempDestPath, memberId) {
    const b64 = await FileSystem.readAsStringAsync(encPath, { encoding: FileSystem.EncodingType.Base64 });
    const allBytes = base64ToBytes(b64);
    for (let i = 0; i < MAGIC.length; i++) {
        if (allBytes[i] !== MAGIC[i]) {
            throw new Error('Invalid encrypted offline audio header');
        }
    }
    const iv = allBytes.slice(MAGIC.length, MAGIC.length + 16);
    const key = await buildCipherKey(iv, memberId);
    const plainBytes = xorStreamCipher(allBytes, key, MAGIC.length + 16, allBytes.length - (MAGIC.length + 16));
    await FileSystem.writeAsStringAsync(tempDestPath, bytesToBase64(plainBytes), { encoding: FileSystem.EncodingType.Base64 });
    return tempDestPath;
}

export async function listOfflineLectures(memberId = null) {
    try {
        const raw = await AsyncStorage.getItem(OFFLINE_INDEX_KEY);
        const list = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(list)) return [];
        const filtered = memberId
            ? list.filter((item) => !item.memberId || String(item.memberId) === String(memberId))
            : list;
        return filtered.sort((a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0));
    } catch {
        return [];
    }
}

export async function saveOfflineLectureIndex(entry) {
    if (!entry?.id) return;
    try {
        const raw = await AsyncStorage.getItem(OFFLINE_INDEX_KEY);
        const existing = raw ? JSON.parse(raw) : [];
        const list = Array.isArray(existing) ? existing : [];
        const filtered = list.filter((item) => String(item.id) !== String(entry.id));
        const next = [
            {
                id: entry.id,
                title: entry.title || 'Untitled Lecture',
                courseId: entry.courseId || null,
                memberId: entry.memberId || null,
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
        const raw = await AsyncStorage.getItem(OFFLINE_INDEX_KEY);
        const existing = raw ? JSON.parse(raw) : [];
        const next = (Array.isArray(existing) ? existing : []).filter((item) => String(item.id) !== String(contentId));
        await AsyncStorage.setItem(OFFLINE_INDEX_KEY, JSON.stringify(next));
    } catch {
        // Ignore storage errors
    }
}

export async function clearAllOfflineLectures() {
    try {
        const dir = `${FileSystem.documentDirectory}slide_audio/`;
        await FileSystem.deleteAsync(dir, { idempotent: true }).catch(() => {});
        await AsyncStorage.removeItem(OFFLINE_INDEX_KEY).catch(() => {});
    } catch {
        // Ignore storage errors
    }
}

export function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return '0 KB';
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
