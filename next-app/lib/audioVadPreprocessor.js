/**
 * Browser Audio VAD & 16kHz Resampling Preprocessor for TinyASR.
 * Uses the compiled Rust/WASM module (`/wasm/audio-vad/rust_audio_wasm.js`) when present,
 * with a transparent pure-JS Float32Array fallback so voice input always works.
 */

let wasmMod = null;
let wasmInitAttempted = false;

async function tryLoadWasm() {
    if (wasmMod) return wasmMod;
    if (wasmInitAttempted || typeof window === 'undefined') return null;
    wasmInitAttempted = true;
    try {
        const mod = await import(/* webpackIgnore: true */ '/wasm/audio-vad/rust_audio_wasm.js');
        if (typeof mod.default === 'function') {
            await mod.default();
        }
        wasmMod = mod;
        return wasmMod;
    } catch {
        return null;
    }
}

export function resamplePcmJs(samples, srcRate, targetRate = 16000) {
    if (!samples?.length || !srcRate) return new Float32Array(0);
    if (srcRate === targetRate) return samples instanceof Float32Array ? samples : new Float32Array(samples);
    const ratio = srcRate / targetRate;
    const outLen = Math.floor(samples.length / ratio);
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
        const pos = i * ratio;
        const idx = Math.floor(pos);
        const frac = pos - idx;
        const s0 = samples[idx];
        const s1 = idx + 1 < samples.length ? samples[idx + 1] : s0;
        out[i] = s0 + (s1 - s0) * frac;
    }
    return out;
}

export function trimSilenceVadJs(samples, sampleRate = 16000, rmsThreshold = 0.012) {
    if (!samples?.length) return new Float32Array(0);
    const frameLen = Math.max(1, Math.floor((sampleRate * 20) / 1000));
    const hangoverFrames = 12; // ~240ms
    const ranges = [];
    let inSpeech = false;
    let start = 0;
    let silence = 0;

    for (let pos = 0; pos < samples.length; pos += frameLen) {
        const end = Math.min(samples.length, pos + frameLen);
        let sq = 0;
        for (let i = pos; i < end; i++) sq += samples[i] * samples[i];
        const rms = Math.sqrt(sq / (end - pos));

        if (rms >= rmsThreshold) {
            if (!inSpeech) {
                inSpeech = true;
                start = Math.max(0, pos - frameLen);
            }
            silence = 0;
        } else if (inSpeech) {
            silence += 1;
            if (silence >= hangoverFrames) {
                ranges.push([start, end]);
                inSpeech = false;
                silence = 0;
            }
        }
    }
    if (inSpeech) ranges.push([start, samples.length]);
    if (!ranges.length) return new Float32Array(0);

    let total = 0;
    for (const [s, e] of ranges) total += e - s;
    const out = new Float32Array(total);
    let offset = 0;
    for (const [s, e] of ranges) {
        out.set(samples.subarray(s, e), offset);
        offset += e - s;
    }
    return out;
}

export async function preprocessAudioForTinyAsr(rawPcm, srcSampleRate, rmsThreshold = 0.012) {
    const wasm = await tryLoadWasm();
    if (wasm && typeof wasm.preprocess_for_tinyasr === 'function') {
        return wasm.preprocess_for_tinyasr(rawPcm, srcSampleRate, rmsThreshold);
    }
    const resampled = resamplePcmJs(rawPcm, srcSampleRate, 16000);
    return trimSilenceVadJs(resampled, 16000, rmsThreshold);
}
