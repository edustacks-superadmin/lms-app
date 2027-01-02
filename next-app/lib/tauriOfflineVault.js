/**
 * Thin frontend bridge for Tauri v2 Rust Offline Vault commands
 * (tantivy PYQ search, AES-256-GCM E-Notes encryption, lopdf PDF watermarking).
 */

export function isTauriDesktop() {
    if (typeof window === 'undefined') return false;
    return Boolean(window.__TAURI_INTERNALS__ || window.__TAURI__);
}

async function invokeTauri(cmd, args = {}) {
    if (!isTauriDesktop()) {
        throw new Error('Offline Rust vault is only available inside the Mahesh IES Desktop App.');
    }
    const core = window.__TAURI_INTERNALS__;
    if (core && typeof core.invoke === 'function') {
        return core.invoke(cmd, args);
    }
    if (window.__TAURI__?.core?.invoke) {
        return window.__TAURI__.core.invoke(cmd, args);
    }
    throw new Error('Tauri invoke API not found.');
}

export async function indexPyqsOffline(pyqs) {
    return invokeTauri('index_pyqs', { pyqs });
}

export async function searchPyqsOffline(query, limit = 20) {
    return invokeTauri('search_pyqs_offline', { query, limit });
}

export async function encryptEnoteOffline(plaintextBytes, passphrase) {
    return invokeTauri('encrypt_enote_bytes', {
        plaintext: Array.from(plaintextBytes),
        passphrase,
    });
}

export async function decryptEnoteOffline(encoded, passphrase) {
    const arr = await invokeTauri('decrypt_enote_bytes', { encoded, passphrase });
    return new Uint8Array(arr);
}

export async function watermarkPdfOffline(pdfBytes, watermarkText) {
    const arr = await invokeTauri('watermark_pdf_bytes', {
        pdfBytes: Array.from(pdfBytes),
        watermarkText,
    });
    return new Uint8Array(arr);
}
